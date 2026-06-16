from rest_framework import serializers
from notebooks.models import WordEntry, Language, Form, PhraseTemplate, Dialogue, DialogueTurn, DialogueTurnWord
from django.conf import settings

def _presign_if_s3(url: str) -> str:
    """Return a presigned URL for S3 objects when possible; otherwise the original URL."""
    try:
        if not url:
            return url
        bucket = getattr(settings, 'AWS_STORAGE_BUCKET_NAME', None)
        region = getattr(settings, 'AWS_S3_REGION_NAME', None)
        key = None
        if not bucket:
            return url
        prefix1 = f"https://{bucket}.s3."
        prefix2 = f"https://{bucket}.s3.amazonaws.com/"
        if url.startswith(prefix1):
            after_host = url.split('.amazonaws.com/', 1)
            if len(after_host) == 2:
                key = after_host[1]
        elif url.startswith(prefix2):
            key = url[len(prefix2):]
        if not key:
            return url
        import boto3
        s3 = boto3.client(
            's3',
            aws_access_key_id=getattr(settings, 'AWS_ACCESS_KEY_ID', None),
            aws_secret_access_key=getattr(settings, 'AWS_SECRET_ACCESS_KEY', None),
            region_name=region,
        )
        signed = s3.generate_presigned_url(
            'get_object',
            Params={'Bucket': bucket, 'Key': key},
            ExpiresIn=int(getattr(settings, 'AWS_SIGNED_URL_TTL', 3600)),
        )
        return signed or url
    except Exception:
        return url

from taggit.models import Tag
from taggit.serializers import TagListSerializerField, TaggitSerializer


class LanguageSerializer(serializers.ModelSerializer):
    flag_code = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Language
        fields = ['id', 'code', 'name', 'flag_code']
        read_only_fields = ['id', 'flag_code']

    def get_flag_code(self, obj: Language) -> str:
        return obj.get_flag_code() if hasattr(obj, 'get_flag_code') else ''


class FormSerializer(serializers.ModelSerializer):
    effective_audio_url = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Form
        fields = [
            'id', 'text', 'features', 'usage_context', 'usage_notes',
            'ipa', 'romanization', 'cyrillic',
            'audio_url', 'manual_audio_url', 'audio_source', 'audio_status',
            'created_at', 'effective_audio_url'
        ]
        read_only_fields = ['id', 'created_at', 'effective_audio_url']

    def get_effective_audio_url(self, obj: Form) -> str:
        url = None
        try:
            url = obj.get_audio_url()
        except Exception:
            url = obj.audio_url
        return _presign_if_s3(url)


class WordEntrySerializer(serializers.ModelSerializer):
    """Serializer for word entries within a group"""
    language = serializers.SlugRelatedField(
        slug_field='code', queryset=Language.objects.all()
    )
    forms = FormSerializer(many=True, read_only=True)

    class Meta:
        model = WordEntry
        fields = [
            'id', 'lemma', 'language', 'pos',
            'notes', 'forms', 'created_at'
        ]
        read_only_fields = ['id', 'created_at', 'forms']


# Alias for backwards compatibility
EntrySerializer = WordEntrySerializer


class GroupSerializer(serializers.Serializer):
    """Serializer for a group of word translations"""
    group_id = serializers.UUIDField(read_only=True)
    emojis = serializers.CharField(max_length=100, required=False, allow_blank=True)
    tags = serializers.ListField(child=serializers.CharField(), required=False)
    difficulty_level = serializers.IntegerField(required=False, allow_null=True)
    entries = WordEntrySerializer(many=True, read_only=True)
    created_at = serializers.DateTimeField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)

    def update(self, instance, validated_data):
        """Update emojis, tags, difficulty_level for all word entries in group"""
        # instance is a queryset of WordEntry objects with same group_id
        emojis = validated_data.get('emojis')
        tags = validated_data.get('tags')
        difficulty = validated_data.get('difficulty_level')

        for entry in instance:
            if emojis is not None:
                entry.emojis = emojis
            if difficulty is not None:
                entry.difficulty_level = difficulty
            entry.save()
            if tags is not None:
                entry.tags.set(tags)

        return instance


class TagSerializer(serializers.ModelSerializer):
    count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Tag
        fields = ['id', 'name', 'slug', 'count']


class PhraseTemplateSerializer(TaggitSerializer, serializers.ModelSerializer):
    """Serializer for phrase templates with interactive slots"""
    language = serializers.SlugRelatedField(
        slug_field='code', queryset=Language.objects.all()
    )
    tags = TagListSerializerField(required=False)

    # Method field to include slot options with Form details
    slot_options_detail = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = PhraseTemplate
        fields = [
            'id', 'group_id', 'language', 'template', 'slots',
            'emojis', 'notes', 'difficulty_level', 'tags',
            'slot_options_detail', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'group_id', 'created_at', 'updated_at', 'slot_options_detail']

    def get_slot_options_detail(self, obj):
        """
        Enrich slot options with Form details for UI dropdowns.

        Returns:
        {
            "noun": {
                "pos": "NOUN",
                "options": [
                    {"id": 123, "text": "pizza", "features": {...}},
                    {"id": 456, "text": "coffee", "features": {...}}
                ]
            }
        }
        """
        if not obj.slots:
            return {}

        enriched_slots = {}
        for slot_name, slot_config in obj.slots.items():
            enriched_slots[slot_name] = {
                'pos': slot_config.get('pos'),
                'features': slot_config.get('features', {}),
                'options': []
            }

            # Load Form details for each option ID
            option_ids = slot_config.get('options', [])
            if option_ids:
                forms = Form.objects.filter(id__in=option_ids).select_related('word')
                for form in forms:
                    enriched_slots[slot_name]['options'].append({
                        'id': form.id,
                        'text': form.text,
                        'features': form.features or {},
                        'word_lemma': form.word.lemma,
                        'word_pos': form.word.pos
                    })

        return enriched_slots


class DialogueTurnWordSerializer(serializers.ModelSerializer):
    """Serializer for word links within a dialogue turn"""
    word = WordEntrySerializer(read_only=True)
    word_id = serializers.PrimaryKeyRelatedField(
        source='word', queryset=WordEntry.objects.all(), write_only=True
    )

    class Meta:
        model = DialogueTurnWord
        fields = ['id', 'word', 'word_id', 'position', 'is_highlighted', 'notes']
        read_only_fields = ['id']


class DialogueTurnSerializer(serializers.ModelSerializer):
    """
    Serializer for dialogue turns.

    Supports both template-based and free-text modes:
    - Template mode: template + default_slots (interactive practice)
    - Free text mode: free_text (fixed phrases)
    """
    effective_audio_url = serializers.SerializerMethodField(read_only=True)
    words = DialogueTurnWordSerializer(many=True, read_only=True)

    # Link to parent dialogue (write-only id)
    dialogue = serializers.PrimaryKeyRelatedField(
        queryset=Dialogue.objects.all(), write_only=True, required=True
    )

    # Nested template details for read
    template_detail = PhraseTemplateSerializer(source='template', read_only=True)

    # For write operations, use template ID
    template_id = serializers.PrimaryKeyRelatedField(
        source='template',
        queryset=PhraseTemplate.objects.all(),
        write_only=True,
        required=False,
        allow_null=True
    )

    # Computed field for UI
    is_template_based = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = DialogueTurn
        fields = [
            'id', 'dialogue', 'speaker', 'order',
            'template', 'template_id', 'template_detail', 'default_slots',
            'free_text', 'text', 'is_template_based',
            'audio_url', 'manual_audio_url', 'audio_source', 'audio_status',
            'effective_audio_url', 'words'
        ]
        read_only_fields = ['id', 'text', 'is_template_based', 'effective_audio_url', 'words', 'template_detail']

    def get_is_template_based(self, obj: DialogueTurn) -> bool:
        return obj.is_template_based()

    def get_effective_audio_url(self, obj: DialogueTurn) -> str:
        url = None
        try:
            url = obj.get_audio_url()
        except Exception:
            url = obj.audio_url
        return _presign_if_s3(url)


class DialogueSerializer(TaggitSerializer, serializers.ModelSerializer):
    """Serializer for dialogues"""
    language = serializers.SlugRelatedField(
        slug_field='code', queryset=Language.objects.all()
    )
    turns = DialogueTurnSerializer(many=True, read_only=True)
    tags = TagListSerializerField(required=False)

    class Meta:
        model = Dialogue
        fields = [
            'id', 'group_id', 'language', 'title', 'context',
            'emojis', 'notes', 'difficulty_level', 'tags',
            'turns', 'created_at', 'updated_at'
        ]
        # Allow writing group_id so client-side creators (e.g., DialogueBuilder)
        # can group translations under the same UUID across languages.
        read_only_fields = ['id', 'created_at', 'updated_at', 'turns']


# Club serializers
from accounts.models import Club, ClubMembership
from django.contrib.auth import get_user_model

User = get_user_model()


class ClubMemberSerializer(serializers.ModelSerializer):
    """Serializer for club members (simplified user info)"""
    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name']


class ClubMembershipSerializer(serializers.ModelSerializer):
    """Serializer for club memberships"""
    user = ClubMemberSerializer(read_only=True)
    
    class Meta:
        model = ClubMembership
        fields = ['id', 'user', 'joined_at', 'is_admin']


class ClubSerializer(serializers.ModelSerializer):
    """Serializer for clubs"""
    members = serializers.SerializerMethodField()
    member_count = serializers.SerializerMethodField()
    
    class Meta:
        model = Club
        fields = ['id', 'name', 'description', 'created_by', 'created_at', 'members', 'member_count']
        read_only_fields = ['id', 'created_by', 'created_at']
    
    def get_members(self, obj):
        memberships = obj.memberships.select_related('user').all()
        return ClubMembershipSerializer(memberships, many=True).data
    
    def get_member_count(self, obj):
        return obj.memberships.count()
