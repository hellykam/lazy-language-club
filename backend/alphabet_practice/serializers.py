from rest_framework import serializers
from .models import (
    AlphabetSyllable, AlphabetText, AlphabetToken,
    AlphabetSentence, AlphabetWord, UnlockedSyllable
)


class AlphabetSyllableSerializer(serializers.ModelSerializer):
    language_code = serializers.CharField(source='language.code', read_only=True)

    class Meta:
        model = AlphabetSyllable
        fields = [
            'id', 'language', 'language_code', 'native', 'romanized',
            'ipa', 'frequency_rank', 'notes'
        ]


class AlphabetTokenSerializer(serializers.ModelSerializer):
    """Token with syllable info for rendering"""
    native = serializers.CharField(source='syllable.native', read_only=True)
    romanized = serializers.CharField(source='syllable.romanized', read_only=True)
    syllable_id = serializers.IntegerField(source='syllable.id', read_only=True)

    class Meta:
        model = AlphabetToken
        fields = ['id', 'position', 'syllable_id', 'native', 'romanized', 'note']


class AlphabetTextSerializer(serializers.ModelSerializer):
    language_code = serializers.CharField(source='language.code', read_only=True)
    native_text = serializers.SerializerMethodField()
    romanized_text = serializers.SerializerMethodField()

    class Meta:
        model = AlphabetText
        fields = [
            'id', 'language', 'language_code', 'title', 'translation',
            'group_id', 'difficulty_level', 'created_at',
            'native_text', 'romanized_text'
        ]

    def get_native_text(self, obj):
        return obj.get_native_text()

    def get_romanized_text(self, obj):
        return obj.get_romanized_text()


class AlphabetWordSerializer(serializers.ModelSerializer):
    """Word within a sentence with translation"""
    class Meta:
        model = AlphabetWord
        fields = [
            'id', 'word', 'translation', 'romanization', 'pos',
            'start_position', 'end_position'
        ]


class AlphabetSentenceSerializer(serializers.ModelSerializer):
    """Sentence with translation and word breakdown"""
    words = AlphabetWordSerializer(many=True, read_only=True)

    class Meta:
        model = AlphabetSentence
        fields = [
            'id', 'index', 'original', 'translation',
            'start_position', 'end_position', 'words'
        ]


class AlphabetTextDetailSerializer(AlphabetTextSerializer):
    """Text with all tokens and sentences for practice view"""
    tokens = AlphabetTokenSerializer(many=True, read_only=True)
    sentences = AlphabetSentenceSerializer(many=True, read_only=True)

    class Meta(AlphabetTextSerializer.Meta):
        fields = AlphabetTextSerializer.Meta.fields + ['tokens', 'sentences']


class AlphabetTextWithProgressSerializer(serializers.ModelSerializer):
    """
    Text with tokens and user's unlock status.
    Each token shows whether it should display native or romanized.
    """
    language_code = serializers.CharField(source='language.code', read_only=True)
    tokens = serializers.SerializerMethodField()
    sentences = AlphabetSentenceSerializer(many=True, read_only=True)

    class Meta:
        model = AlphabetText
        fields = [
            'id', 'language', 'language_code', 'title', 'translation',
            'group_id', 'difficulty_level', 'created_at', 'tokens', 'sentences'
        ]

    def get_tokens(self, obj):
        user = self.context.get('request').user if self.context.get('request') else None
        unlocked_ids = set()

        if user and user.is_authenticated:
            unlocked_ids = set(
                UnlockedSyllable.objects.filter(user=user)
                .values_list('syllable_id', flat=True)
            )

        tokens = []
        for token in obj.tokens.select_related('syllable').all():
            is_unlocked = token.syllable_id in unlocked_ids
            tokens.append({
                'id': token.id,
                'position': token.position,
                'syllable_id': token.syllable_id,
                'native': token.syllable.native,
                'romanized': token.syllable.romanized,
                'display': token.syllable.native if is_unlocked else token.syllable.romanized,
                'unlocked': is_unlocked,
                'note': token.note,
            })
        return tokens


class UnlockedSyllableSerializer(serializers.ModelSerializer):
    syllable_detail = AlphabetSyllableSerializer(source='syllable', read_only=True)

    class Meta:
        model = UnlockedSyllable
        fields = ['id', 'user', 'syllable', 'syllable_detail', 'unlocked_at']
        read_only_fields = ['user', 'unlocked_at']


class UnlockSyllableRequestSerializer(serializers.Serializer):
    """Request to unlock a syllable"""
    syllable_id = serializers.IntegerField()
