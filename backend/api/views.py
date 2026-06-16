from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticatedOrReadOnly, AllowAny, IsAuthenticated
from rest_framework.parsers import JSONParser, FormParser, MultiPartParser
from rest_framework.filters import SearchFilter, OrderingFilter
from django_filters.rest_framework import DjangoFilterBackend, FilterSet, filters as df_filters

from notebooks.models import WordEntry, Language, Form, PhraseTemplate, Dialogue, DialogueTurn
from .serializers import (
    GroupSerializer, LanguageSerializer, FormSerializer, TagSerializer, WordEntrySerializer,
    PhraseTemplateSerializer, DialogueSerializer, DialogueTurnSerializer
)
from django.db import models
from django.conf import settings
from django.contrib.contenttypes.models import ContentType
from django.db.models import Count, Subquery, OuterRef, IntegerField, Q
from django.db.models.functions import Coalesce
from taggit.models import Tag, TaggedItem
import uuid


class LanguageViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Language.objects.all().order_by('name')
    serializer_class = LanguageSerializer
    lookup_field = 'code'
    permission_classes = [AllowAny]  # Public endpoint for home page
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ['name', 'code']
    ordering_fields = ['name', 'code']


class GroupViewSet(viewsets.ViewSet):
    """
    ViewSet for managing groups of translations.
    A group represents the same word/phrase/concept across all languages.
    """
    permission_classes = [IsAuthenticated]

    def list(self, request):
        """List all groups (one representative word entry per group)"""
        from django.db.models import Subquery, OuterRef, Exists

        # Subquery to check if English entry exists for this group
        has_english = WordEntry.objects.filter(
            group_id=OuterRef('group_id'),
            language__code='en'
        )

        # Get one entry per group, preferring English
        distinct_groups = WordEntry.objects.values('group_id').annotate(
            has_en=Exists(has_english),
            en_id=Subquery(
                WordEntry.objects.filter(
                    group_id=OuterRef('group_id'),
                    language__code='en'
                ).values('id')[:1]
            ),
            fallback_id=models.Min('id')
        )

        # Get representative IDs (English if exists, otherwise first entry)
        representative_ids = []
        for group in distinct_groups:
            if group['en_id']:
                representative_ids.append(group['en_id'])
            else:
                representative_ids.append(group['fallback_id'])

        representative_entries = WordEntry.objects.filter(
            id__in=representative_ids
        ).prefetch_related('forms').order_by('-created_at')

        # Search filter
        search = request.query_params.get('q', '').strip()
        if search:
            representative_entries = representative_entries.filter(
                Q(lemma__icontains=search) |
                Q(forms__text__icontains=search) |
                Q(emojis__icontains=search) |
                Q(tags__name__icontains=search)
            ).distinct()

        # Paginate
        from rest_framework.pagination import PageNumberPagination
        paginator = PageNumberPagination()
        paginator.page_size = 20
        page = paginator.paginate_queryset(representative_entries, request)

        # Build response with full group data
        results = []
        for entry in page:
            group_entries = WordEntry.objects.filter(
                group_id=entry.group_id
            ).prefetch_related('forms').order_by('language__name')

            results.append({
                'group_id': str(entry.group_id),
                'emojis': entry.emojis,
                'tags': list(entry.tags.names()),
                'difficulty_level': entry.difficulty_level,
                'entries': WordEntrySerializer(group_entries, many=True).data,
                'created_at': entry.created_at,
                'updated_at': entry.updated_at,
            })

        return paginator.get_paginated_response(results)

    def retrieve(self, request, pk=None):
        """Get a specific group by group_id"""
        try:
            group_id = uuid.UUID(pk)
        except (ValueError, AttributeError):
            return Response({'error': 'Invalid group_id'}, status=400)

        entries = WordEntry.objects.filter(
            group_id=group_id
        ).prefetch_related('forms').order_by('language__name')

        if not entries.exists():
            return Response({'error': 'Group not found'}, status=404)

        first_entry = entries.first()
        return Response({
            'group_id': str(group_id),
            'emojis': first_entry.emojis,
            'tags': list(first_entry.tags.names()),
            'difficulty_level': first_entry.difficulty_level,
            'entries': WordEntrySerializer(entries, many=True).data,
            'created_at': first_entry.created_at,
            'updated_at': first_entry.updated_at,
        })

    def create(self, request):
        """
        Create a new group from JSON (process-json).

        Accepts either:
        1. Single object with 'entries' array
        2. Array of objects (for linguistic families) - all share same group_id
        """
        import json
        payload = request.data

        # Handle wrapped JSON string
        if isinstance(payload, dict) and 'json_data' in payload and isinstance(payload['json_data'], str):
            try:
                payload = json.loads(payload['json_data'])
            except json.JSONDecodeError as e:
                return Response({'error': f'Invalid JSON: {str(e)}'}, status=400)

        # Detect if payload is an array of objects or a single object
        if isinstance(payload, list):
            # Array of objects - process all with same group_id
            payloads = payload
        else:
            # Single object - wrap in array for uniform processing
            payloads = [payload]

        # Generate a single group_id for all entries across all payloads
        group_id = uuid.uuid4()

        # Merge global metadata from all payloads
        all_emojis = []
        all_tags = []
        difficulty = None

        for payload_obj in payloads:
            # Collect emojis
            payload_emojis = payload_obj.get('emojis', '').strip()
            if payload_emojis:
                all_emojis.append(payload_emojis)

            # Collect tags
            payload_tags = payload_obj.get('tags', [])
            if payload_tags:
                all_tags.extend(payload_tags)

            # Use difficulty from first payload that has it
            if difficulty is None and payload_obj.get('difficulty_level') is not None:
                difficulty = payload_obj.get('difficulty_level')

        # Merge emojis (concatenate unique)
        emojis = ''.join(all_emojis)

        # Merge tags (unique only)
        tags = list(set(all_tags))

        created_entries = []

        # Process each payload
        for payload_obj in payloads:
            entries_data = payload_obj.get('entries', [])
            if not entries_data:
                continue

            for entry_data in entries_data:
                lang_code = entry_data.get('language', '').strip()
                if not lang_code:
                    continue

                # Get or create language
                language, _ = Language.objects.get_or_create(
                    code=lang_code,
                    defaults={'name': lang_code.upper()}
                )

                lemma = entry_data.get('lemma', '').strip()
                if not lemma:
                    continue

                pos = entry_data.get('pos', '').strip()

                # Create or update entry
                entry, created = WordEntry.objects.get_or_create(
                    lemma=lemma,
                    language=language,
                    pos=pos,
                    defaults={
                        'group_id': group_id,
                        'emojis': emojis,
                        'notes': entry_data.get('notes', ''),
                        'difficulty_level': difficulty,
                    }
                )

                # If entry already existed, update its group_id
                if not created:
                    entry.group_id = group_id
                    if emojis:
                        entry.emojis = emojis
                    if difficulty is not None:
                        entry.difficulty_level = difficulty
                    entry.save()

                # Set tags
                if tags:
                    entry.tags.set(tags)

                # Process forms
                forms_data = entry_data.get('forms', [])
                for form_data in forms_data:
                    text = form_data.get('text', '').strip()
                    if not text:
                        continue

                    Form.objects.update_or_create(
                        word=entry,
                        text=text,
                        defaults={
                            'features': form_data.get('features'),
                            'ipa': form_data.get('ipa', ''),
                            'romanization': form_data.get('romanization', ''),
                            'cyrillic': form_data.get('cyrillic', ''),
                            'usage_context': form_data.get('usage_context', ''),
                            'usage_notes': form_data.get('usage_notes', ''),
                        }
                    )

                created_entries.append(entry)

        if not created_entries:
            return Response({'error': 'No valid entries were created'}, status=400)

        # Return the full group
        return Response({
            'group_id': str(group_id),
            'emojis': emojis,
            'tags': tags,
            'difficulty_level': difficulty,
            'entries': WordEntrySerializer(created_entries, many=True).data,
            'created_at': created_entries[0].created_at,
            'updated_at': created_entries[0].updated_at,
            'message': f'Created group with {len(created_entries)} entries from {len(payloads)} JSON object(s)'
        }, status=status.HTTP_201_CREATED)

    def update(self, request, pk=None):
        """Update group metadata (emojis, tags, difficulty)"""
        try:
            group_id = uuid.UUID(pk)
        except (ValueError, AttributeError):
            return Response({'error': 'Invalid group_id'}, status=400)

        entries = WordEntry.objects.filter(group_id=group_id)
        if not entries.exists():
            return Response({'error': 'Group not found'}, status=404)

        emojis = request.data.get('emojis')
        tags = request.data.get('tags')
        difficulty = request.data.get('difficulty_level')

        for entry in entries:
            if emojis is not None:
                entry.emojis = emojis
            if difficulty is not None:
                entry.difficulty_level = difficulty
            entry.save()
            if tags is not None:
                entry.tags.set(tags)

        return self.retrieve(request, pk)

    def destroy(self, request, pk=None):
        """Delete entire group"""
        try:
            group_id = uuid.UUID(pk)
        except (ValueError, AttributeError):
            return Response({'error': 'Invalid group_id'}, status=400)

        entries = WordEntry.objects.filter(group_id=group_id)
        if not entries.exists():
            return Response({'error': 'Group not found'}, status=404)

        count = entries.count()
        entries.delete()

        return Response({
            'success': True,
            'message': f'Deleted group with {count} entries'
        }, status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=['get'], url_path='check-word')
    def check_word(self, request):
        """
        Check if a word already exists in the database.
        Query params: word (required)
        Returns: { exists: bool, group_id?: str, entries?: [...] }
        """
        word = request.query_params.get('word', '').strip()
        if not word:
            return Response({'error': 'word parameter is required'}, status=400)

        # Search for the word in lemmas or forms
        # We'll search in English entries first, then all languages
        word_lower = word.lower()

        # First try to find in English lemmas (most common case)
        en_entries = WordEntry.objects.filter(
            language__code='en',
            lemma__iexact=word_lower
        ).first()

        if en_entries:
            group_id = en_entries.group_id
            group_entries = WordEntry.objects.filter(
                group_id=group_id
            ).prefetch_related('forms').order_by('language__name')

            return Response({
                'exists': True,
                'group_id': str(group_id),
                'emojis': en_entries.emojis,
                'tags': list(en_entries.tags.names()),
                'entries': WordEntrySerializer(group_entries, many=True).data,
            })

        # If not found in English lemmas, search in all forms
        matching_form = Form.objects.filter(
            text__iexact=word_lower
        ).select_related('word').first()

        if matching_form:
            group_id = matching_form.word.group_id
            group_entries = WordEntry.objects.filter(
                group_id=group_id
            ).prefetch_related('forms').order_by('language__name')

            first_entry = group_entries.first()
            return Response({
                'exists': True,
                'group_id': str(group_id),
                'emojis': first_entry.emojis,
                'tags': list(first_entry.tags.names()),
                'entries': WordEntrySerializer(group_entries, many=True).data,
            })

        # Not found
        return Response({'exists': False})


class FormFilter(FilterSet):
    """Filters for Forms, including language/pos/tags/features and has_audio."""
    language = df_filters.CharFilter(field_name='word__language__code', lookup_expr='iexact')
    pos = df_filters.CharFilter(field_name='word__pos', lookup_expr='iexact')
    tag = df_filters.CharFilter(field_name='word__tags__name', lookup_expr='iexact')
    has_audio = df_filters.BooleanFilter(method='filter_has_audio')
    # features: accept JSON string (e.g., {"Number":"Sing"}) to use __contains; fallback to icontains
    features = df_filters.CharFilter(method='filter_features_contains')

    class Meta:
        model = Form
        fields = ['language', 'pos', 'tag', 'features', 'has_audio']

    def filter_has_audio(self, queryset, name, value):
        if value:
            return queryset.filter(
                Q(audio_status='ready') | ~Q(audio_url='') | ~Q(manual_audio_url='')
            ).distinct()
        return queryset

    def filter_features_contains(self, queryset, name, value):
        import json
        try:
            data = json.loads(value)
            if isinstance(data, dict):
                return queryset.filter(features__contains=data)
        except Exception:
            pass
        # Fallback substring match if not valid JSON
        return queryset.filter(models.Q(features__icontains=value))


class FormViewSet(viewsets.ModelViewSet):
    queryset = Form.objects.select_related('word', 'word__language').all().order_by('-created_at')
    serializer_class = FormSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, FormParser, MultiPartParser]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class = FormFilter
    search_fields = ['text', 'romanization', 'ipa', 'word__lemma']
    ordering_fields = ['created_at', 'text']

    @action(detail=True, methods=['post'], url_path='generate-audio')
    def generate_audio(self, request, pk=None):
        """Generate TTS audio for a form"""
        form = self.get_object()
        text = (form.text or '').strip()
        language_code = form.word.language.code

        if not text:
            return Response({'error': 'Form text is empty'}, status=400)

        # Map to Google TTS language codes
        code_to_google_tts = {
            'en': 'en-US', 'es': 'es-ES', 'fr': 'fr-FR', 'de': 'de-DE', 'it': 'it-IT',
            'pt-br': 'pt-BR', 'ja': 'ja-JP', 'ko': 'ko-KR', 'ru': 'ru-RU', 'tr': 'tr-TR',
            'uk': 'uk-UA', 'nl': 'nl-NL', 'ro': 'ro-RO', 'la': 'la', 'eo': 'eo',
            'tt': 'tt', 'sr': 'sr-RS', 'ka': 'ka-GE',
        }
        tts_language_code = code_to_google_tts.get(language_code, 'en-US')

        # Mark as pending
        form.audio_status = 'pending'
        form.audio_source = 'tts'
        form.save(update_fields=['audio_status', 'audio_source'])

        try:
            import requests
            import base64
            import os
            from google.oauth2 import service_account
            from google.auth.transport.requests import Request

            sa_path = getattr(settings, 'GOOGLE_TTS_SERVICE_ACCOUNT_FILE', None)
            if not sa_path:
                sa_path = os.path.join(settings.BASE_DIR, 'config', 'striped-weaver-437819-s3-8fa2185d0845.json')

            if not os.path.exists(sa_path):
                return Response({'error': f'Service account file not found at {sa_path}'}, status=500)

            credentials = service_account.Credentials.from_service_account_file(
                sa_path,
                scopes=['https://www.googleapis.com/auth/cloud-platform']
            )
            credentials.refresh(Request())

            url = "https://texttospeech.googleapis.com/v1/text:synthesize"
            headers = {
                'Authorization': f'Bearer {credentials.token}',
                'Content-Type': 'application/json'
            }
            payload = {
                'input': {'text': text},
                'voice': {'languageCode': tts_language_code},
                'audioConfig': {
                    'audioEncoding': 'MP3',
                    'sampleRateHertz': 22050
                }
            }

            def _do_synth(voice_code):
                body = dict(payload)
                body['voice'] = {'languageCode': voice_code}
                r = requests.post(url, headers=headers, json=body, timeout=10)
                r.raise_for_status()
                data = r.json()
                b64 = data.get('audioContent')
                if not b64:
                    raise RuntimeError('TTS API returned no audioContent')
                content = base64.b64decode(b64)
                if not content:
                    raise RuntimeError('Generated audio is empty')
                return content

            try:
                audio_content = _do_synth(tts_language_code)
            except requests.exceptions.HTTPError as he:
                if getattr(he.response, 'status_code', None) == 400 and tts_language_code != 'en-US':
                    audio_content = _do_synth('en-US')
                else:
                    raise
        except Exception as e:
            form.audio_status = 'error'
            form.save(update_fields=['audio_status'])
            return Response({'error': f'TTS failed: {str(e)}'}, status=500)

        # Upload to S3 or local
        aws_key = getattr(settings, 'AWS_ACCESS_KEY_ID', None)
        aws_secret = getattr(settings, 'AWS_SECRET_ACCESS_KEY', None)
        aws_region = getattr(settings, 'AWS_S3_REGION_NAME', None)
        bucket = getattr(settings, 'AWS_STORAGE_BUCKET_NAME', None)

        if all([aws_key, aws_secret, aws_region, bucket]):
            try:
                import boto3
                s3 = boto3.client(
                    's3',
                    aws_access_key_id=aws_key,
                    aws_secret_access_key=aws_secret,
                    region_name=aws_region
                )
                filename = f"audio/tts/{uuid.uuid4()}.mp3"
                s3.put_object(
                    Bucket=bucket,
                    Key=filename,
                    Body=audio_content,
                    ContentType='audio/mpeg'
                )
                s3_url = f"https://{bucket}.s3.{aws_region}.amazonaws.com/{filename}"
            except Exception as e:
                form.audio_status = 'error'
                form.save(update_fields=['audio_status'])
                return Response({'error': f'S3 upload failed: {str(e)}'}, status=500)
        else:
            if not getattr(settings, 'DEBUG', False):
                form.audio_status = 'error'
                form.save(update_fields=['audio_status'])
                return Response({'error': 'S3 is not configured in production'}, status=500)
            try:
                import os
                media_root = getattr(settings, 'MEDIA_ROOT', None)
                media_url = getattr(settings, 'MEDIA_URL', '/media/')
                if not media_root:
                    form.audio_status = 'error'
                    form.save(update_fields=['audio_status'])
                    return Response({'error': 'MEDIA_ROOT not configured'}, status=500)
                rel_path = f"audio/tts/{uuid.uuid4()}.mp3"
                abs_path = os.path.join(media_root, rel_path)
                os.makedirs(os.path.dirname(abs_path), exist_ok=True)
                with open(abs_path, 'wb') as f:
                    f.write(audio_content)
                s3_url = media_url.rstrip('/') + '/' + rel_path
            except Exception as e:
                form.audio_status = 'error'
                form.save(update_fields=['audio_status'])
                return Response({'error': f'Local save failed: {str(e)}'}, status=500)

        form.audio_url = s3_url
        form.audio_status = 'ready'
        form.save(update_fields=['audio_url', 'audio_status'])
        return Response({'success': True, 'audio_url': s3_url, 'audio_source': 'tts'})

    @action(detail=True, methods=['post'], url_path='upload-audio', parser_classes=[MultiPartParser, FormParser], permission_classes=[AllowAny])
    def upload_audio(self, request, pk=None):
        """Upload manual audio for a form"""
        form = self.get_object()
        audio_file = request.FILES.get('audio_file')
        if not audio_file:
            return Response({'error': 'Missing audio_file'}, status=400)
        source = request.POST.get('source', 'manual')
        if source not in ('manual', 'recorded'):
            source = 'manual'

        name = audio_file.name.lower()
        if not name.endswith(('.mp3', '.wav', '.m4a', '.ogg')):
            return Response({'error': 'Invalid audio format'}, status=400)

        aws_key = getattr(settings, 'AWS_ACCESS_KEY_ID', None)
        aws_secret = getattr(settings, 'AWS_SECRET_ACCESS_KEY', None)
        aws_region = getattr(settings, 'AWS_S3_REGION_NAME', None)
        bucket = getattr(settings, 'AWS_STORAGE_BUCKET_NAME', None)

        if all([aws_key, aws_secret, aws_region, bucket]):
            try:
                import boto3
                s3 = boto3.client(
                    's3',
                    aws_access_key_id=aws_key,
                    aws_secret_access_key=aws_secret,
                    region_name=aws_region
                )
                folder = 'audio/recorded' if source == 'recorded' else 'audio/manual'
                key = f"{folder}/{uuid.uuid4()}.mp3"
                data = audio_file.read()
                s3.put_object(
                    Bucket=bucket,
                    Key=key,
                    Body=data,
                    ContentType='audio/mpeg'
                )
                s3_url = f"https://{bucket}.s3.{aws_region}.amazonaws.com/{key}"
            except Exception as e:
                return Response({'error': f'Upload error: {str(e)}'}, status=500)
        else:
            if not getattr(settings, 'DEBUG', False):
                return Response({'error': 'S3 not configured'}, status=500)
            try:
                import os
                media_root = getattr(settings, 'MEDIA_ROOT', None)
                media_url = getattr(settings, 'MEDIA_URL', '/media/')
                if not media_root:
                    return Response({'error': 'MEDIA_ROOT not configured'}, status=500)
                folder = 'audio/recorded' if source == 'recorded' else 'audio/manual'
                rel_path = f"{folder}/{uuid.uuid4()}.mp3"
                abs_path = os.path.join(media_root, rel_path)
                os.makedirs(os.path.dirname(abs_path), exist_ok=True)
                with open(abs_path, 'wb') as f:
                    for chunk in audio_file.chunks() if hasattr(audio_file, 'chunks') else [audio_file.read()]:
                        f.write(chunk)
                s3_url = media_url.rstrip('/') + '/' + rel_path
            except Exception as e:
                return Response({'error': f'Local upload error: {str(e)}'}, status=500)

        form.manual_audio_url = s3_url
        form.audio_source = source
        form.audio_status = 'ready'
        form.save(update_fields=['manual_audio_url', 'audio_source', 'audio_status'])
        return Response({'success': True, 'audio_url': s3_url, 'audio_source': 'manual'})

    @action(detail=True, methods=['get'])
    def equivalents(self, request, pk=None):
        """
        Get equivalent forms across all languages for the same word concept.
        Uses WordEntry.group_id to find translations, then matches by features.

        Returns:
        {
            "source": {"id": 123, "text": "pizzas", "language": "en", "features": {"Number": "Plur"}},
            "equivalents": {
                "es": {"id": 456, "text": "pizzas", "features": {"Number": "Plur"}},
                "ja": {"id": 789, "text": "ピザ", "features": null},
                "de": null
            }
        }
        """
        form = self.get_object()
        word = form.word
        group_id = word.group_id
        source_features = form.features or {}

        # Find all WordEntries with the same group_id (translations)
        related_words = WordEntry.objects.filter(group_id=group_id).select_related('language')

        equivalents = {}
        for related_word in related_words:
            lang_code = related_word.language.code

            if related_word.id == word.id:
                # Skip source language, it's in "source"
                continue

            # Try to find a form with matching features
            forms = related_word.forms.all()
            matched_form = None

            if source_features:
                # First try exact feature match
                for f in forms:
                    if f.features == source_features:
                        matched_form = f
                        break

                # If no exact match, try partial match on key features like Number
                if not matched_form and 'Number' in source_features:
                    for f in forms:
                        if f.features and f.features.get('Number') == source_features.get('Number'):
                            matched_form = f
                            break

            # Fallback to first form
            if not matched_form and forms:
                matched_form = forms.first()

            if matched_form:
                equivalents[lang_code] = {
                    'id': matched_form.id,
                    'text': matched_form.text,
                    'features': matched_form.features
                }
            else:
                equivalents[lang_code] = None

        return Response({
            'source': {
                'id': form.id,
                'text': form.text,
                'language': word.language.code,
                'features': source_features
            },
            'equivalents': equivalents
        })


class TagViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = TagSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ['name', 'slug']
    ordering_fields = ['name', 'count']

    def get_queryset(self):
        ct = ContentType.objects.get_for_model(WordEntry)
        qs = Tag.objects.all()
        counts = (
            TaggedItem.objects
            .filter(tag_id=OuterRef('pk'), content_type=ct)
            .values('tag')
            .annotate(c=Count('id'))
            .values('c')[:1]
        )
        qs = qs.annotate(count=Coalesce(Subquery(counts, output_field=IntegerField()), 0))
        return qs


class PhraseTemplateViewSet(viewsets.ModelViewSet):
    """
    ViewSet for PhraseTemplate CRUD operations.

    Templates define reusable phrase structures with vocabulary slots.
    The slot_options_detail field provides enriched Form data for UI dropdowns.
    """
    queryset = PhraseTemplate.objects.all().select_related('language').order_by('-created_at')
    serializer_class = PhraseTemplateSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [SearchFilter, OrderingFilter, DjangoFilterBackend]
    search_fields = ['template', 'notes']
    ordering_fields = ['created_at', 'updated_at']
    filterset_fields = ['language__code', 'group_id']

    @action(detail=True, methods=['post'])
    def render(self, request, pk=None):
        """
        Render a template with custom slot values.

        POST body: {"slot_values": {"noun": 97, "article": 45}}
        Returns: {"text": "I want a pizza"}
        """
        template = self.get_object()
        slot_values = request.data.get('slot_values', {})

        try:
            # Load Form instances from IDs
            filled_slots = {}
            for slot_name, form_id in slot_values.items():
                try:
                    form = Form.objects.get(id=form_id)
                    filled_slots[slot_name] = form
                except Form.DoesNotExist:
                    filled_slots[slot_name] = f"[missing:{form_id}]"

            rendered_text = template.render(filled_slots)
            return Response({'text': rendered_text})
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )

    @action(detail=True, methods=['post'], url_path='refresh-options')
    def refresh_options(self, request, pk=None):
        """
        Recalcula las opciones (`options` = lista de Form IDs) para cada slot del template,
        aplicando restricciones por POS, features, tags y opcionalmente has_audio.

        Body opcional:
        {
          "slots": {
            "slot_name": { "pos": "NOUN", "features": {..}, "tags": [..], "has_audio": true }
          },
          "save": true   // si se desea persistir en el template
        }
        """
        template = self.get_object()
        payload_slots = request.data.get('slots') or template.slots or {}

        updated_slots = {}
        for slot_name, slot_cfg in payload_slots.items():
            pos = (slot_cfg or {}).get('pos')
            features = (slot_cfg or {}).get('features') or {}
            tags = (slot_cfg or {}).get('tags') or []
            only_with_audio = bool((slot_cfg or {}).get('has_audio'))

            if not pos:
                # Sin POS no podemos filtrar correctamente; mantener configuración y continuar
                updated_slots[slot_name] = {**(slot_cfg or {}), 'options': (slot_cfg or {}).get('options', [])}
                continue

            form_query = Form.objects.filter(
                word__language=template.language,
                word__pos=pos,
            )

            if tags:
                form_query = form_query.filter(word__tags__name__in=tags).distinct()

            if features:
                for k, v in features.items():
                    form_query = form_query.filter(features__contains={k: v})

            if only_with_audio:
                form_query = form_query.filter(
                    Q(audio_status='ready') | ~Q(audio_url='') | ~Q(manual_audio_url='')
                )

            form_ids = list(form_query.values_list('id', flat=True))

            updated_slots[slot_name] = {
                'pos': pos,
                'features': features,
                'tags': tags,
                'options': form_ids,
            }

        # Guardar en el template si se solicita
        if bool(request.data.get('save')):
            template.slots = updated_slots
            template.save(update_fields=['slots', 'updated_at'])

        return Response({'slots': updated_slots})

    @action(detail=False, methods=['post'], url_path='process-json')
    def process_json(self, request):
        """
        Create phrase templates from GPT-generated JSON.

        Expected JSON format (from /createPhrase command):
        {
            "title_en": "I want to eat",
            "emojis": "🍽️",
            "tags": ["food"],
            "difficulty_level": 1,
            "languages": {
                "es": {
                    "template": "Quiero comer {noun}",
                    "slots": {
                        "noun": {"pos": "NOUN", "tags": ["food"]}
                    }
                },
                "ru": { ... }
            }
        }
        """
        import json
        payload = request.data

        # Handle wrapped JSON string
        if isinstance(payload, dict) and 'json_data' in payload and isinstance(payload['json_data'], str):
            try:
                payload = json.loads(payload['json_data'])
            except json.JSONDecodeError as e:
                return Response({'error': f'Invalid JSON: {str(e)}'}, status=status.HTTP_400_BAD_REQUEST)

        languages_data = payload.get('languages', {})
        if not languages_data:
            return Response({'error': 'No languages found in JSON'}, status=status.HTTP_400_BAD_REQUEST)

        # Extract global metadata
        emojis = payload.get('emojis', '')
        tags = payload.get('tags', [])
        difficulty = payload.get('difficulty_level')

        # Generate a single group_id for all phrase templates
        group_id = uuid.uuid4()

        created_templates = []
        errors = []

        for lang_code, lang_data in languages_data.items():
            try:
                # Get or create language
                language, _ = Language.objects.get_or_create(
                    code=lang_code,
                    defaults={'name': lang_code.upper()}
                )

                template_text = lang_data.get('template', '')
                slots_data = lang_data.get('slots', {})

                if not template_text:
                    errors.append(f'{lang_code}: no template provided')
                    continue

                # Enrich slot options with Forms from database
                enriched_slots = {}
                for slot_name, slot_config in slots_data.items():
                    pos = slot_config.get('pos')
                    features = slot_config.get('features', {})
                    slot_tags = slot_config.get('tags', [])

                    if not pos:
                        enriched_slots[slot_name] = {**slot_config, 'options': []}
                        continue

                    # Find all Forms with matching POS in this language
                    form_query = Form.objects.filter(
                        word__language=language,
                        word__pos=pos
                    )

                    # Filter by features if specified
                    if features:
                        for key, value in features.items():
                            form_query = form_query.filter(
                                features__contains={key: value}
                            )

                    # Filter by tags if specified
                    if slot_tags:
                        form_query = form_query.filter(
                            word__tags__name__in=slot_tags
                        ).distinct()

                    form_ids = list(form_query.values_list('id', flat=True))

                    enriched_slots[slot_name] = {
                        'pos': pos,
                        'features': features,
                        'tags': slot_tags,
                        'options': form_ids
                    }

                # Create PhraseTemplate
                phrase_template = PhraseTemplate.objects.create(
                    group_id=group_id,
                    language=language,
                    template=template_text,
                    slots=enriched_slots,
                    emojis=emojis,
                    difficulty_level=difficulty
                )

                # Set tags
                if tags:
                    phrase_template.tags.set(tags)

                created_templates.append(phrase_template)

            except Exception as e:
                errors.append(f'{lang_code}: {str(e)}')
                continue

        if not created_templates:
            return Response({
                'error': 'No valid phrase templates were created',
                'details': errors
            }, status=status.HTTP_400_BAD_REQUEST)

        # Return summary
        serializer = PhraseTemplateSerializer(created_templates, many=True)
        return Response({
            'group_id': str(group_id),
            'created_count': len(created_templates),
            'templates': serializer.data,
            'errors': errors
        }, status=status.HTTP_201_CREATED)


class DialogueViewSet(viewsets.ModelViewSet):
    """
    ViewSet for Dialogue CRUD operations.

    Dialogues contain multiple turns and can be practiced with different
    vocabulary combinations when using template-based turns.
    """
    queryset = Dialogue.objects.all().select_related('language').prefetch_related('turns').order_by('-created_at')
    serializer_class = DialogueSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [SearchFilter, OrderingFilter, DjangoFilterBackend]
    search_fields = ['title', 'context', 'notes']
    ordering_fields = ['created_at', 'updated_at', 'title']
    filterset_fields = ['language__code', 'group_id']

    @action(detail=False, methods=['post'], url_path='process-json')
    def process_json(self, request):
        """
        Create dialogues from GPT-generated JSON structure.

        Accepts either:
        1. Single object with 'languages' dict
        2. Array of objects (for linguistic families) - all share same group_id

        Expected JSON format:
        {
            "title_en": "At the restaurant",
            "context_en": "Practice ordering food",
            "emojis": "🍽️",
            "tags": ["food", "ordering"],
            "difficulty_level": 1,
            "languages": {
                "es": {
                    "title": "En el restaurante",
                    "context": "Practicar pedir comida",
                    "turns": [
                        {
                            "speaker": "Customer",
                            "order": 1,
                            "template": "Quiero {verb} {article} {noun}",
                            "slots": {
                                "verb": {"pos": "VERB"},
                                "article": {"pos": "DET"},
                                "noun": {"pos": "NOUN"}
                            }
                        },
                        {
                            "speaker": "Waiter",
                            "order": 2,
                            "free_text": "Perfecto, aquí tiene"
                        }
                    ]
                },
                "ko": { ... }
            }
        }
        """
        import json
        payload = request.data

        # Handle wrapped JSON string
        if isinstance(payload, dict) and 'json_data' in payload and isinstance(payload['json_data'], str):
            try:
                payload = json.loads(payload['json_data'])
            except json.JSONDecodeError as e:
                return Response({'error': f'Invalid JSON: {str(e)}'}, status=400)

        # Detect if payload is an array of objects or a single object
        if isinstance(payload, list):
            payloads = payload
        else:
            payloads = [payload]

        # Merge global metadata from all payloads
        all_emojis = []
        all_tags = []
        difficulty = None
        merged_languages_data = {}

        for payload_obj in payloads:
            # Collect emojis
            payload_emojis = payload_obj.get('emojis', '').strip()
            if payload_emojis:
                all_emojis.append(payload_emojis)

            # Collect tags
            payload_tags = payload_obj.get('tags', [])
            if payload_tags:
                all_tags.extend(payload_tags)

            # Use difficulty from first payload that has it
            if difficulty is None and payload_obj.get('difficulty_level') is not None:
                difficulty = payload_obj.get('difficulty_level')

            # Merge languages data
            languages_data = payload_obj.get('languages', {})
            merged_languages_data.update(languages_data)

        if not merged_languages_data:
            return Response({'error': 'No languages found in JSON'}, status=400)

        # Merge emojis (concatenate)
        emojis = ''.join(all_emojis)

        # Merge tags (unique only)
        tags = list(set(all_tags))

        # Generate a single group_id for all dialogues
        group_id = uuid.uuid4()

        created_dialogues = []
        errors = []

        languages_data = merged_languages_data

        # Pre-generate group_ids for each turn (by order) so all languages share same group_id
        # This ensures PhraseTemplates of the same phrase across languages are grouped together
        turn_group_ids = {}
        for lang_data in languages_data.values():
            for turn_data in lang_data.get('turns', []):
                order = turn_data.get('order', 0)
                if order not in turn_group_ids:
                    turn_group_ids[order] = uuid.uuid4()

        for lang_code, lang_data in languages_data.items():
            try:
                # Get or create language
                language, _ = Language.objects.get_or_create(
                    code=lang_code,
                    defaults={'name': lang_code.upper()}
                )

                # Create dialogue
                dialogue = Dialogue.objects.create(
                    group_id=group_id,
                    language=language,
                    title=lang_data.get('title', payload.get('title_en', '')),
                    context=lang_data.get('context', payload.get('context_en', '')),
                    emojis=emojis,
                    difficulty_level=difficulty
                )

                # Set tags
                if tags:
                    dialogue.tags.set(tags)

                # Process turns
                turns_data = lang_data.get('turns', [])
                for turn_data in turns_data:
                    speaker = turn_data.get('speaker', 'Speaker')
                    order = turn_data.get('order', 0)
                    template_text = turn_data.get('template')
                    slots_data = turn_data.get('slots', {})
                    free_text = turn_data.get('free_text')

                    # Determine if template-based or free-text
                    if template_text and slots_data:
                        # Template-based turn: create PhraseTemplate first

                        # Auto-populate slot options with all Forms matching POS
                        enriched_slots = {}
                        default_slots = {}

                        for slot_name, slot_config in slots_data.items():
                            pos = slot_config.get('pos')
                            features = slot_config.get('features', {})
                            slot_tags = slot_config.get('tags', [])

                            # Find all Forms with matching POS in this language
                            form_query = Form.objects.filter(
                                word__language=language,
                                word__pos=pos
                            )

                            # Optionally filter by tags if specified
                            if slot_tags:
                                form_query = form_query.filter(
                                    word__tags__name__in=slot_tags
                                ).distinct()

                            # Optionally filter by features if specified
                            if features:
                                for key, value in features.items():
                                    form_query = form_query.filter(
                                        features__contains={key: value}
                                    )

                            form_ids = list(form_query.values_list('id', flat=True))

                            enriched_slots[slot_name] = {
                                'pos': pos,
                                'tags': slot_tags,
                                'features': features,
                                'options': form_ids
                            }

                            # Set first form as default
                            if form_ids:
                                default_slots[slot_name] = form_ids[0]

                        # Create PhraseTemplate
                        phrase_template = PhraseTemplate.objects.create(
                            group_id=turn_group_ids.get(order, uuid.uuid4()),
                            language=language,
                            template=template_text,
                            slots=enriched_slots,
                            emojis=emojis,
                            difficulty_level=difficulty
                        )

                        # Create DialogueTurn with template
                        DialogueTurn.objects.create(
                            dialogue=dialogue,
                            speaker=speaker,
                            order=order,
                            template=phrase_template,
                            default_slots=default_slots
                        )
                    else:
                        # Free-text turn
                        DialogueTurn.objects.create(
                            dialogue=dialogue,
                            speaker=speaker,
                            order=order,
                            free_text=free_text or template_text or ''
                        )

                created_dialogues.append(dialogue)

            except Exception as e:
                errors.append(f'{lang_code}: {str(e)}')
                continue

        if not created_dialogues:
            return Response({
                'error': 'No valid dialogues were created',
                'details': errors
            }, status=400)

        # Return summary
        return Response({
            'group_id': str(group_id),
            'emojis': emojis,
            'tags': tags,
            'difficulty_level': difficulty,
            'dialogues': DialogueSerializer(created_dialogues, many=True).data,
            'created_count': len(created_dialogues),
            'errors': errors if errors else None,
            'message': f'Created {len(created_dialogues)} dialogues across languages'
        }, status=status.HTTP_201_CREATED)


class DialogueTurnViewSet(viewsets.ModelViewSet):
    """
    ViewSet for DialogueTurn CRUD operations.

    Turns can be template-based (with interactive slots) or free-text.
    The text field is auto-generated on save from template+default_slots or free_text.
    """
    queryset = DialogueTurn.objects.all().select_related(
        'dialogue', 'dialogue__language', 'template'
    ).order_by('dialogue', 'order')
    serializer_class = DialogueTurnSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [SearchFilter, OrderingFilter, DjangoFilterBackend]
    search_fields = ['speaker', 'text', 'free_text']
    ordering_fields = ['order', 'dialogue']
    filterset_fields = ['dialogue', 'speaker']

    @action(detail=True, methods=['post'])
    def render(self, request, pk=None):
        """
        Render a turn with custom slot values (for practice mode).

        POST body: {"slot_values": {"noun": 97, "adj": 45}}
        Returns: {"text": "Is this coffee hot?"}
        """
        turn = self.get_object()
        slot_values = request.data.get('slot_values')

        if not turn.is_template_based():
            return Response(
                {'error': 'This turn is not template-based'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            rendered_text = turn.render_with_slots(slot_values)
            return Response({'text': rendered_text})
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )


# Club ViewSet
from accounts.models import Club, ClubMembership
from .serializers import ClubSerializer, ClubMemberSerializer


class ClubViewSet(viewsets.ModelViewSet):
    """
    ViewSet for Club CRUD operations.
    
    Users can only see clubs they are members of.
    """
    serializer_class = ClubSerializer
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        # Only return clubs the user is a member of
        return Club.objects.filter(
            memberships__user=self.request.user
        ).distinct()
    
    def perform_create(self, serializer):
        # Set created_by and add creator as admin member
        club = serializer.save(created_by=self.request.user)
        ClubMembership.objects.create(
            club=club,
            user=self.request.user,
            is_admin=True
        )
    
    @action(detail=True, methods=['get'])
    def members(self, request, pk=None):
        """Get all members of a club."""
        club = self.get_object()
        memberships = club.memberships.select_related('user').all()
        users = [m.user for m in memberships]
        return Response(ClubMemberSerializer(users, many=True).data)
    
    @action(detail=True, methods=['post'])
    def add_member(self, request, pk=None):
        """Add a user to the club by username."""
        club = self.get_object()
        username = request.data.get('username')
        
        if not username:
            return Response({'error': 'username required'}, status=status.HTTP_400_BAD_REQUEST)
        
        from django.contrib.auth import get_user_model
        User = get_user_model()
        
        try:
            user = User.objects.get(username=username)
        except User.DoesNotExist:
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)
        
        membership, created = ClubMembership.objects.get_or_create(club=club, user=user)
        
        if created:
            return Response({'message': f'{username} added to club'}, status=status.HTTP_201_CREATED)
        return Response({'message': f'{username} is already a member'})
    
    @action(detail=True, methods=['post'])
    def remove_member(self, request, pk=None):
        """Remove a user from the club."""
        club = self.get_object()
        user_id = request.data.get('user_id')
        
        if not user_id:
            return Response({'error': 'user_id required'}, status=status.HTTP_400_BAD_REQUEST)
        
        deleted, _ = ClubMembership.objects.filter(club=club, user_id=user_id).delete()
        
        if deleted:
            return Response({'message': 'Member removed'})
        return Response({'error': 'Member not found'}, status=status.HTTP_404_NOT_FOUND)
