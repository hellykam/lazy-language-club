from django.db import models
from django.conf import settings
from django.utils import timezone
import uuid

from notebooks.models import Language


class AlphabetSyllable(models.Model):
    """
    Inventory of syllables/characters per language.
    Examples: か→ka, さ→sa, ㄱ→g, а→a
    """
    language = models.ForeignKey(
        Language,
        on_delete=models.CASCADE,
        related_name='alphabet_syllables'
    )
    native = models.CharField(max_length=50, help_text="Native script character or compound (e.g., か, ㄱ, 源氏物語)")
    romanized = models.CharField(max_length=100, help_text="Romanized form (e.g., ka, g, genjimogatari)")
    ipa = models.CharField(max_length=20, blank=True, help_text="IPA transcription")
    frequency_rank = models.IntegerField(
        null=True,
        blank=True,
        help_text="Rank by frequency (1 = most common)"
    )
    notes = models.TextField(blank=True, help_text="Usage notes, pronunciation tips")

    class Meta:
        unique_together = ('language', 'native')
        ordering = ['language', 'frequency_rank', 'romanized']
        verbose_name = "Alphabet Syllable"
        verbose_name_plural = "Alphabet Syllables"

    def __str__(self):
        return f"{self.native} ({self.romanized}) [{self.language.code}]"


class AlphabetText(models.Model):
    """
    A text (paragraph, story, fragment) for alphabet practice.
    """
    language = models.ForeignKey(
        Language,
        on_delete=models.CASCADE,
        related_name='alphabet_texts'
    )
    title = models.CharField(max_length=200)
    translation = models.TextField(blank=True, help_text="Translation to user's native language")
    group_id = models.UUIDField(
        default=uuid.uuid4,
        db_index=True,
        help_text="Group ID for translations of the same text"
    )
    difficulty_level = models.IntegerField(
        null=True,
        blank=True,
        help_text="1-10 difficulty level"
    )
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ['-created_at']
        verbose_name = "Alphabet Text"
        verbose_name_plural = "Alphabet Texts"

    def __str__(self):
        return f"{self.title} [{self.language.code}]"

    def get_native_text(self):
        """Return the full text in native script"""
        return ''.join(token.syllable.native for token in self.tokens.all())

    def get_romanized_text(self):
        """Return the full text in romanized form"""
        return ''.join(token.syllable.romanized for token in self.tokens.all())


class AlphabetToken(models.Model):
    """
    A sequential instance of a symbol in a text.
    Each token represents one syllable/character at a specific position.
    """
    text = models.ForeignKey(
        AlphabetText,
        on_delete=models.CASCADE,
        related_name='tokens'
    )
    syllable = models.ForeignKey(
        AlphabetSyllable,
        on_delete=models.CASCADE,
        related_name='tokens'
    )
    position = models.IntegerField(help_text="Position in the text (0-indexed)")
    note = models.TextField(blank=True, help_text="Context-specific note for this instance")

    class Meta:
        ordering = ['text', 'position']
        unique_together = ('text', 'position')
        verbose_name = "Alphabet Token"
        verbose_name_plural = "Alphabet Tokens"

    def __str__(self):
        return f"{self.syllable.native} @{self.position} in '{self.text.title}'"


class AlphabetSentence(models.Model):
    """
    A sentence within a text, with its translation.
    Used for sentence-by-sentence view mode.
    """
    text = models.ForeignKey(
        AlphabetText,
        on_delete=models.CASCADE,
        related_name='sentences'
    )
    index = models.IntegerField(help_text="Sentence order (0-indexed)")
    original = models.TextField(help_text="Original sentence in native script")
    translation = models.TextField(blank=True, help_text="English translation")
    start_position = models.IntegerField(help_text="Start token position (inclusive)")
    end_position = models.IntegerField(help_text="End token position (inclusive)")

    class Meta:
        ordering = ['text', 'index']
        unique_together = ('text', 'index')
        verbose_name = "Alphabet Sentence"
        verbose_name_plural = "Alphabet Sentences"

    def __str__(self):
        preview = self.original[:30] + '...' if len(self.original) > 30 else self.original
        return f"[{self.index}] {preview}"


class AlphabetWord(models.Model):
    """
    A word within a sentence, with its translation.
    Used for word-by-word hover translations.
    """
    sentence = models.ForeignKey(
        AlphabetSentence,
        on_delete=models.CASCADE,
        related_name='words'
    )
    word = models.CharField(max_length=100, help_text="Word in native script")
    translation = models.CharField(max_length=200, help_text="English translation")
    romanization = models.CharField(max_length=100, blank=True, help_text="Romanized form")
    pos = models.CharField(max_length=20, blank=True, help_text="Part of speech (UPOS)")
    start_position = models.IntegerField(
        null=True, blank=True,
        help_text="Start token position within text (for highlighting)"
    )
    end_position = models.IntegerField(
        null=True, blank=True,
        help_text="End token position within text (for highlighting)"
    )

    class Meta:
        ordering = ['sentence', 'start_position']
        verbose_name = "Alphabet Word"
        verbose_name_plural = "Alphabet Words"

    def __str__(self):
        return f"{self.word} → {self.translation}"


class UnlockedSyllable(models.Model):
    """
    Tracks which syllables a user has unlocked.
    Unlocked syllables are displayed in native script instead of romanized.
    """
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='unlocked_syllables'
    )
    syllable = models.ForeignKey(
        AlphabetSyllable,
        on_delete=models.CASCADE,
        related_name='unlocked_by'
    )
    unlocked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'syllable')
        ordering = ['-unlocked_at']
        verbose_name = "Unlocked Syllable"
        verbose_name_plural = "Unlocked Syllables"

    def __str__(self):
        return f"{self.user} unlocked {self.syllable.native}"
