from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.filters import SearchFilter, OrderingFilter
from django_filters.rest_framework import DjangoFilterBackend

from .models import (
    AlphabetSyllable, AlphabetText, AlphabetToken,
    AlphabetSentence, AlphabetWord, UnlockedSyllable
)
from .serializers import (
    AlphabetSyllableSerializer,
    AlphabetTextSerializer,
    AlphabetTextDetailSerializer,
    AlphabetTextWithProgressSerializer,
    AlphabetTokenSerializer,
    UnlockedSyllableSerializer,
    UnlockSyllableRequestSerializer,
)
from .tokenizers import tokenize_text, get_tokenizer


class AlphabetSyllableViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing alphabet syllables.
    """
    queryset = AlphabetSyllable.objects.select_related('language').all()
    serializer_class = AlphabetSyllableSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['language__code']
    search_fields = ['native', 'romanized', 'ipa']
    ordering_fields = ['frequency_rank', 'romanized']

    @action(detail=False, methods=['post'], url_path='bulk-create')
    def bulk_create(self, request):
        """
        Create multiple syllables at once.

        POST body: {
            "language_code": "ja",
            "syllables": [
                {"native": "か", "romanized": "ka", "ipa": "ka"},
                {"native": "さ", "romanized": "sa", "ipa": "sa"}
            ]
        }
        """
        from notebooks.models import Language

        language_code = request.data.get('language_code')
        syllables_data = request.data.get('syllables', [])

        if not language_code:
            return Response({'error': 'language_code is required'}, status=400)

        try:
            language = Language.objects.get(code=language_code)
        except Language.DoesNotExist:
            return Response({'error': f'Language {language_code} not found'}, status=404)

        created = []
        errors = []

        for idx, syl_data in enumerate(syllables_data):
            native = syl_data.get('native', '').strip()
            romanized = syl_data.get('romanized', '').strip()

            if not native or not romanized:
                errors.append(f"Item {idx}: native and romanized are required")
                continue

            syllable, was_created = AlphabetSyllable.objects.get_or_create(
                language=language,
                native=native,
                defaults={
                    'romanized': romanized,
                    'ipa': syl_data.get('ipa', ''),
                    'frequency_rank': syl_data.get('frequency_rank'),
                    'notes': syl_data.get('notes', ''),
                }
            )

            if was_created:
                created.append(AlphabetSyllableSerializer(syllable).data)

        return Response({
            'created_count': len(created),
            'created': created,
            'errors': errors if errors else None
        }, status=201 if created else 200)


class AlphabetTextViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing alphabet practice texts.
    """
    queryset = AlphabetText.objects.select_related('language').prefetch_related('tokens__syllable').all()
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['language__code', 'difficulty_level']
    search_fields = ['title', 'translation']
    ordering_fields = ['created_at', 'difficulty_level']

    def get_serializer_class(self):
        if self.action == 'retrieve':
            return AlphabetTextDetailSerializer
        if self.action == 'practice':
            return AlphabetTextWithProgressSerializer
        return AlphabetTextSerializer

    @action(detail=True, methods=['get'])
    def practice(self, request, pk=None):
        """
        Get text with user's unlock progress for practice mode.
        Each token shows 'display' field based on unlock status.
        """
        text = self.get_object()
        serializer = AlphabetTextWithProgressSerializer(text, context={'request': request})
        return Response(serializer.data)

    @action(detail=False, methods=['post'], url_path='process-json')
    def process_json(self, request):
        """
        Create a text from tokenized JSON.

        POST body: {
            "language_code": "ja",
            "title": "Simple greeting",
            "translation": "Hello",
            "tokens": [
                {"position": 0, "native": "か", "romanized": "ka"},
                {"position": 1, "native": "さ", "romanized": "sa"}
            ]
        }
        """
        from notebooks.models import Language

        language_code = request.data.get('language_code')
        title = request.data.get('title', 'Untitled')
        translation = request.data.get('translation', '')
        tokens_data = request.data.get('tokens', [])
        difficulty = request.data.get('difficulty_level')

        if not language_code:
            return Response({'error': 'language_code is required'}, status=400)

        if not tokens_data:
            return Response({'error': 'tokens array is required'}, status=400)

        try:
            language = Language.objects.get(code=language_code)
        except Language.DoesNotExist:
            return Response({'error': f'Language {language_code} not found'}, status=404)

        # Create text
        alphabet_text = AlphabetText.objects.create(
            language=language,
            title=title,
            translation=translation,
            difficulty_level=difficulty
        )

        # Create tokens
        errors = []
        for token_data in tokens_data:
            native = token_data.get('native', '').strip()
            romanized = token_data.get('romanized', '').strip()
            position = token_data.get('position')

            if not native or position is None:
                errors.append(f"Token missing native or position: {token_data}")
                continue

            # Get or create syllable
            syllable, _ = AlphabetSyllable.objects.get_or_create(
                language=language,
                native=native,
                defaults={
                    'romanized': romanized or native,
                    'ipa': token_data.get('ipa', ''),
                }
            )

            # Create token
            AlphabetToken.objects.create(
                text=alphabet_text,
                syllable=syllable,
                position=position,
                note=token_data.get('note', '')
            )

        serializer = AlphabetTextDetailSerializer(alphabet_text)
        return Response({
            'text': serializer.data,
            'errors': errors if errors else None
        }, status=201)

    @action(detail=False, methods=['post'])
    def tokenize(self, request):
        """
        Tokenize text using backend libraries (no GPT needed).

        POST body: {
            "language_code": "ja",
            "text": "かさ",
            "title": "Umbrella",           # optional
            "translation": "umbrella",     # optional
            "save": false                  # optional, if true saves to DB
        }

        Returns tokenized text ready for practice or for saving.
        """
        from notebooks.models import Language

        language_code = request.data.get('language_code')
        text = request.data.get('text', '').strip()
        title = request.data.get('title', '')
        translation = request.data.get('translation', '')
        save_to_db = request.data.get('save', False)
        difficulty = request.data.get('difficulty_level')

        if not language_code:
            return Response({'error': 'language_code is required'}, status=400)

        if not text:
            return Response({'error': 'text is required'}, status=400)

        # Verify language exists
        try:
            language = Language.objects.get(code=language_code)
        except Language.DoesNotExist:
            return Response({'error': f'Language {language_code} not found'}, status=404)

        # Check tokenizer support
        supported_languages = ['ja', 'ko', 'ru', 'uk', 'sr', 'ka', 'el', 'fa']
        if language_code not in supported_languages:
            return Response({
                'error': f'Tokenization not supported for {language_code}',
                'supported': supported_languages
            }, status=400)

        # Tokenize
        try:
            tokens = tokenize_text(language_code, text)
        except Exception as e:
            return Response({'error': f'Tokenization failed: {str(e)}'}, status=500)

        # Generate title if not provided
        if not title:
            # Use first 30 chars as title
            title = text[:30] + ('...' if len(text) > 30 else '')

        result = {
            'language_code': language_code,
            'title': title,
            'translation': translation,
            'tokens': tokens,
            'token_count': len(tokens),
            'native_text': ''.join(t['native'] for t in tokens),
            'romanized_text': ''.join(t['romanized'] for t in tokens),
        }

        # Optionally save to database
        if save_to_db:
            alphabet_text = AlphabetText.objects.create(
                language=language,
                title=title,
                translation=translation,
                difficulty_level=difficulty
            )

            for token_data in tokens:
                syllable, _ = AlphabetSyllable.objects.get_or_create(
                    language=language,
                    native=token_data['native'],
                    defaults={'romanized': token_data['romanized']}
                )
                AlphabetToken.objects.create(
                    text=alphabet_text,
                    syllable=syllable,
                    position=token_data['position']
                )

            result['saved'] = True
            result['text_id'] = alphabet_text.id

        return Response(result, status=201 if save_to_db else 200)

    @action(detail=False, methods=['post'], url_path='process-translations')
    def process_translations(self, request):
        """
        Process GPT JSON with sentence/word translations and tokenize.

        POST body: {
            "language_code": "ja",
            "title": "Cat and dog",
            "sentences": [
                {
                    "text": "猫が魚を食べます。",
                    "translation": "The cat eats fish.",
                    "words": [
                        {"word": "猫", "translation": "cat", "pos": "NOUN"},
                        {"word": "が", "translation": "(subject marker)", "pos": "PART"},
                        ...
                    ]
                }
            ]
        }

        Backend tokenizes the full text and maps sentences/words to token positions.
        """
        from notebooks.models import Language

        language_code = request.data.get('language_code')
        title = request.data.get('title', 'Untitled')
        sentences_data = request.data.get('sentences', [])
        difficulty = request.data.get('difficulty_level')

        if not language_code:
            return Response({'error': 'language_code is required'}, status=400)

        if not sentences_data:
            return Response({'error': 'sentences array is required'}, status=400)

        try:
            language = Language.objects.get(code=language_code)
        except Language.DoesNotExist:
            return Response({'error': f'Language {language_code} not found'}, status=404)

        # Combine all sentences into full text
        full_text = ''.join(s.get('text', '') for s in sentences_data)

        # Tokenize the full text
        try:
            tokens_data = tokenize_text(language_code, full_text)
        except Exception as e:
            return Response({'error': f'Tokenization failed: {str(e)}'}, status=500)

        # Create the text
        alphabet_text = AlphabetText.objects.create(
            language=language,
            title=title,
            translation='',  # Will be built from sentences
            difficulty_level=difficulty
        )

        # Create tokens
        for token_data in tokens_data:
            syllable, _ = AlphabetSyllable.objects.get_or_create(
                language=language,
                native=token_data['native'],
                defaults={'romanized': token_data['romanized']}
            )
            AlphabetToken.objects.create(
                text=alphabet_text,
                syllable=syllable,
                position=token_data['position']
            )

        # Create sentences and words, mapping to token positions
        current_position = 0
        for sentence_idx, sentence_data in enumerate(sentences_data):
            sentence_text = sentence_data.get('text', '')
            sentence_translation = sentence_data.get('translation', '')
            words_data = sentence_data.get('words', [])

            # Find token positions for this sentence
            sentence_start = current_position
            sentence_tokens = tokenize_text(language_code, sentence_text)
            sentence_end = current_position + len(sentence_tokens) - 1

            # Create sentence
            sentence = AlphabetSentence.objects.create(
                text=alphabet_text,
                index=sentence_idx,
                original=sentence_text,
                translation=sentence_translation,
                start_position=sentence_start,
                end_position=sentence_end
            )

            # Create words with position mapping
            for word_data in words_data:
                word_text = word_data.get('word', '')
                word_translation = word_data.get('translation', '')
                word_pos = word_data.get('pos', '')

                # Find word position in sentence by searching tokens
                word_start = None
                word_end = None

                # Try to find word in tokens
                word_tokens = tokenize_text(language_code, word_text)
                if word_tokens:
                    # Search for word start position in the sentence's token range
                    for i in range(sentence_start, sentence_end - len(word_tokens) + 2):
                        match = True
                        for j, wt in enumerate(word_tokens):
                            token_idx = i + j
                            if token_idx > sentence_end:
                                match = False
                                break
                            if token_idx < len(tokens_data):
                                if tokens_data[token_idx]['native'] != wt['native']:
                                    match = False
                                    break
                        if match:
                            word_start = i
                            word_end = i + len(word_tokens) - 1
                            break

                # Get romanization from tokenizer
                romanization = ''
                if word_tokens:
                    romanization = ''.join(t['romanized'] for t in word_tokens)

                AlphabetWord.objects.create(
                    sentence=sentence,
                    word=word_text,
                    translation=word_translation,
                    romanization=romanization,
                    pos=word_pos,
                    start_position=word_start,
                    end_position=word_end
                )

            current_position = sentence_end + 1

        # Update text translation from sentences
        alphabet_text.translation = ' '.join(
            s.get('translation', '') for s in sentences_data
        )
        alphabet_text.save()

        serializer = AlphabetTextDetailSerializer(alphabet_text)
        return Response({
            'text': serializer.data,
            'token_count': len(tokens_data),
            'sentence_count': len(sentences_data)
        }, status=201)


class UnlockedSyllableViewSet(viewsets.ModelViewSet):
    """
    ViewSet for user's unlocked syllables.

    Supports `for_user` parameter to manage another club member's progress.
    """
    serializer_class = UnlockedSyllableSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_fields = ['syllable__language__code']
    ordering_fields = ['unlocked_at']

    def get_target_user(self):
        """
        Get the target user for operations.
        If for_user param is provided and valid (same club), return that user.
        Otherwise return the requesting user.
        """
        from accounts.models import ClubMembership
        from django.contrib.auth import get_user_model
        User = get_user_model()

        for_user_id = self.request.query_params.get('for_user') or self.request.data.get('for_user')

        if not for_user_id:
            return self.request.user

        try:
            for_user_id = int(for_user_id)
        except (ValueError, TypeError):
            return self.request.user

        if for_user_id == self.request.user.id:
            return self.request.user

        # Check if both users share a club
        my_clubs = set(ClubMembership.objects.filter(
            user=self.request.user
        ).values_list('club_id', flat=True))

        target_in_my_club = ClubMembership.objects.filter(
            user_id=for_user_id,
            club_id__in=my_clubs
        ).exists()

        if target_in_my_club:
            try:
                return User.objects.get(id=for_user_id)
            except User.DoesNotExist:
                pass

        return self.request.user

    def get_queryset(self):
        target_user = self.get_target_user()
        return UnlockedSyllable.objects.filter(
            user=target_user
        ).select_related('syllable', 'syllable__language')

    def perform_create(self, serializer):
        target_user = self.get_target_user()
        serializer.save(user=target_user)

    @action(detail=False, methods=['post'])
    def unlock(self, request):
        """
        Unlock a syllable for the target user.

        POST body: {"syllable_id": 123, "for_user": 456}
        """
        serializer = UnlockSyllableRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        syllable_id = serializer.validated_data['syllable_id']
        target_user = self.get_target_user()

        try:
            syllable = AlphabetSyllable.objects.get(id=syllable_id)
        except AlphabetSyllable.DoesNotExist:
            return Response({'error': 'Syllable not found'}, status=404)

        unlocked, created = UnlockedSyllable.objects.get_or_create(
            user=target_user,
            syllable=syllable
        )

        return Response({
            'unlocked': UnlockedSyllableSerializer(unlocked).data,
            'was_new': created
        }, status=201 if created else 200)

    @action(detail=False, methods=['post'])
    def lock(self, request):
        """
        Lock (re-hide) a syllable for the target user.

        POST body: {"syllable_id": 123, "for_user": 456}
        """
        syllable_id = request.data.get('syllable_id')
        if not syllable_id:
            return Response({'error': 'syllable_id is required'}, status=400)

        target_user = self.get_target_user()

        deleted, _ = UnlockedSyllable.objects.filter(
            user=target_user,
            syllable_id=syllable_id
        ).delete()

        return Response({
            'locked': True,
            'was_unlocked': deleted > 0
        })

    @action(detail=False, methods=['post'], url_path='unlock-multiple')
    def unlock_multiple(self, request):
        """
        Unlock multiple syllables at once.

        POST body: {"syllable_ids": [123, 124, 125], "for_user": 456}
        """
        syllable_ids = request.data.get('syllable_ids', [])

        if not syllable_ids:
            return Response({'error': 'syllable_ids array is required'}, status=400)

        target_user = self.get_target_user()
        syllables = AlphabetSyllable.objects.filter(id__in=syllable_ids)
        existing_ids = set(syllables.values_list('id', flat=True))

        unlocked = []
        for syllable in syllables:
            obj, created = UnlockedSyllable.objects.get_or_create(
                user=target_user,
                syllable=syllable
            )
            unlocked.append({
                'syllable_id': syllable.id,
                'native': syllable.native,
                'was_new': created
            })

        return Response({
            'unlocked': unlocked,
            'not_found': [sid for sid in syllable_ids if sid not in existing_ids]
        })

    @action(detail=False, methods=['get'])
    def progress(self, request):
        """
        Get user's overall progress per language.
        Supports for_user query param for club members.
        """
        from django.db.models import Count

        language_code = request.query_params.get('language')
        target_user = self.get_target_user()

        # Count total syllables per language
        total_query = AlphabetSyllable.objects.values('language__code').annotate(
            total=Count('id')
        )

        # Count unlocked per language for target user
        unlocked_query = UnlockedSyllable.objects.filter(
            user=target_user
        ).values('syllable__language__code').annotate(
            unlocked=Count('id')
        )

        # Build progress dict
        totals = {item['language__code']: item['total'] for item in total_query}
        unlocked = {item['syllable__language__code']: item['unlocked'] for item in unlocked_query}

        progress = []
        for lang_code, total in totals.items():
            if language_code and lang_code != language_code:
                continue
            progress.append({
                'language': lang_code,
                'total': total,
                'unlocked': unlocked.get(lang_code, 0),
                'percentage': round(100 * unlocked.get(lang_code, 0) / total, 1) if total > 0 else 0
            })

        return Response({'progress': progress})
