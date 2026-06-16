from django.db import models
from django.utils import timezone
from taggit.managers import TaggableManager
import uuid


class Language(models.Model):
    """Supported languages in the system"""
    code = models.CharField(max_length=10, unique=True)
    name = models.CharField(max_length=100)

    def __str__(self):
        return self.name

    def get_flag_code(self):
        """Map language codes to country codes for flag emojis"""
        flag_mapping = {
            'en': 'gb',
            'es': 'es',
            'fr': 'fr',
            'de': 'de',
            'it': 'it',
            'pt-br': 'br',
            'ja': 'jp',
            'ko': 'kr',
            'ru': 'ru',
            'tr': 'tr',
            'uk': 'ua',
            'nl': 'nl',
            'ro': 'ro',
            'sr': 'rs',
            'ka': 'ge',
            'el': 'gr',
            'fa': 'ir',
            'eo': 'eo',
            'tt': 'tt',
        }
        return flag_mapping.get(self.code, 'un')


class TranslatableContent(models.Model):
    """
    Abstract base for content that can be translated across languages.
    Items with the same group_id are translations of each other.

    This is NOT a semantic hierarchy (words/phrases/dialogues are NOT the same thing),
    but a pragmatic base to avoid duplicating common fields.
    """
    language = models.ForeignKey(Language, on_delete=models.PROTECT)
    group_id = models.UUIDField(
        default=uuid.uuid4,
        db_index=True,
        help_text="All items with same group_id are translations of each other"
    )

    # Pedagogical metadata
    emojis = models.CharField(max_length=100, blank=True, help_text="Related emojis (e.g., 🍎🌳)")
    notes = models.TextField(blank=True, help_text="Usage notes, context, examples")
    tags = TaggableManager(blank=True)
    difficulty_level = models.IntegerField(
        null=True,
        blank=True,
        help_text="1-10 or CEFR level"
    )

    # Timestamps
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class WordEntry(TranslatableContent):
    """
    A word with linguistic properties and inflections.
    The fundamental atomic unit of the lexicon.
    """
    lemma = models.CharField(max_length=255, help_text="Base/dictionary form (e.g., 'apple', 'be', 'un')")
    pos = models.CharField(
        max_length=20,
        help_text="Part of speech (UPOS tag: NOUN, VERB, DET, ADJ, ADP, ADV, etc.)"
    )

    class Meta:
        verbose_name = "Word"
        verbose_name_plural = "Words"
        # A lemma can have multiple entries if POS differs (e.g., "like" as VERB vs NOUN)
        unique_together = ('lemma', 'language', 'pos')
        indexes = [
            models.Index(fields=['language', 'lemma']),
            models.Index(fields=['pos']),
        ]

    def __str__(self):
        emoji_str = f"{self.emojis} " if self.emojis else ""
        return f"{emoji_str}{self.lemma} ({self.pos}) [{self.language.code}]"

    def get_translations(self):
        """Get all translation words (same group_id, different word)"""
        return WordEntry.objects.filter(group_id=self.group_id).exclude(id=self.id)


class Form(models.Model):
    """
    A concrete form/inflection of a word.
    Examples:
    - WordEntry(lemma="un") → Forms: "un", "una", "unos", "unas"
    - WordEntry(lemma="a") → Forms: "a", "an"
    - WordEntry(lemma="be") → Forms: "am", "is", "are", "was", "were", "been"
    """
    word = models.ForeignKey(WordEntry, on_delete=models.CASCADE, related_name='forms')

    # The concrete form
    text = models.CharField(max_length=500, help_text="The actual word/phrase text")

    # Morphological features (Universal Dependencies)
    features = models.JSONField(
        blank=True,
        null=True,
        help_text='UD morphological features, e.g., {"Gender": "Masc", "Number": "Sing"}'
    )

    # Pronunciation
    ipa = models.CharField(max_length=200, blank=True, help_text="IPA transcription")
    romanization = models.CharField(max_length=255, blank=True, help_text="Romanization (for non-Latin scripts)")
    cyrillic = models.CharField(max_length=255, blank=True, help_text="Cyrillic script version")

    # Usage context
    usage_context = models.CharField(
        max_length=100,
        blank=True,
        help_text='Context where this form is used (e.g., "before vowel", "formal", "colloquial")'
    )
    usage_notes = models.TextField(blank=True, help_text="Additional usage information")

    # Audio
    audio_url = models.URLField(blank=True, help_text="TTS-generated audio URL")
    manual_audio_url = models.URLField(blank=True, help_text="Manually uploaded audio URL")
    audio_source = models.CharField(
        max_length=20,
        choices=[
            ('tts', 'Text-to-Speech'),
            ('manual', 'Manual Upload'),
            ('recorded', 'Recorded'),
            ('native', 'Native Speaker'),
        ],
        default='tts',
        blank=True
    )
    audio_status = models.CharField(
        max_length=20,
        choices=[
            ('pending', 'Pending'),
            ('ready', 'Ready'),
            ('error', 'Error'),
        ],
        default='pending'
    )

    # Metadata
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Form"
        verbose_name_plural = "Forms"
        indexes = [
            models.Index(fields=['word', 'text']),
            models.Index(fields=['text']),
        ]
        # Allow multiple forms with same text but different features
        # e.g., "el" can be DET or PRON with different features

    def get_audio_url(self):
        """Return the appropriate audio URL based on source"""
        if self.manual_audio_url and self.audio_source in ['manual', 'recorded', 'native']:
            return self.manual_audio_url
        return self.audio_url

    def __str__(self):
        ctx = f" [{self.usage_context}]" if self.usage_context else ""
        return f"{self.text}{ctx} (form of {self.word.lemma})"


# Keep Entry as alias for backwards compatibility during migration
Entry = WordEntry


class PhraseTemplate(TranslatableContent):
    """
    A reusable phrase template with placeholders for vocabulary slots.

    Example:
        template: "Is this a {noun}?"
        slots: {
            "noun": {
                "pos": "NOUN",
                "options": [123, 456, 789]  // Form IDs
            }
        }

    When used in practice, slots are filled with actual Forms from the lexicon,
    allowing users to practice the same structure with different vocabulary.
    """
    template = models.TextField(
        help_text='Template text with {slot_name} placeholders, e.g., "Is this a {noun}?"'
    )
    slots = models.JSONField(
        default=dict,
        help_text="""
        Slot definitions with available options.
        Format: {
            "slot_name": {
                "pos": "NOUN",
                "features": {"Number": "Sing"},  // optional constraints
                "options": [123, 456, 789]  // Form IDs available for this slot
            }
        }
        """
    )

    class Meta:
        verbose_name = "Phrase Template"
        verbose_name_plural = "Phrase Templates"
        indexes = [
            models.Index(fields=['language']),
        ]

    def __str__(self):
        emoji_str = f"{self.emojis} " if self.emojis else ""
        preview = self.template[:60] + "..." if len(self.template) > 60 else self.template
        return f"{emoji_str}{preview} [{self.language.code}]"

    def get_translations(self):
        """Get all translation templates (same group_id, different language)"""
        return PhraseTemplate.objects.filter(group_id=self.group_id).exclude(id=self.id)

    def render(self, filled_slots):
        """
        Render the template with given slot values.

        Args:
            filled_slots: dict mapping slot names to Form instances or text

        Returns:
            Rendered text string
        """
        text = self.template
        for slot_name, value in filled_slots.items():
            placeholder = f"{{{slot_name}}}"
            replacement = value.text if hasattr(value, 'text') else str(value)
            text = text.replace(placeholder, replacement)
        return text


class Dialogue(TranslatableContent):
    """
    A conversation with multiple turns between speakers.
    Used for teaching conversational language in context.
    """
    title = models.CharField(max_length=200, help_text="Dialogue title (e.g., 'At the market')")
    context = models.TextField(
        blank=True,
        help_text="Context/scenario for the dialogue"
    )

    class Meta:
        verbose_name = "Dialogue"
        verbose_name_plural = "Dialogues"
        indexes = [
            models.Index(fields=['language', 'title']),
        ]

    def __str__(self):
        emoji_str = f"{self.emojis} " if self.emojis else ""
        return f"{emoji_str}{self.title} [{self.language.code}]"

    def get_translations(self):
        """Get all translation dialogues (same group_id, different dialogue)"""
        return Dialogue.objects.filter(group_id=self.group_id).exclude(id=self.id)


class DialogueTurn(models.Model):
    """
    A single line/turn in a dialogue.
    Each turn is spoken by one speaker.

    A turn can be either:
    1. Template-based: Uses a PhraseTemplate with filled slots (interactive practice)
    2. Free text: Simple text string (for fixed phrases or greetings)
    """
    dialogue = models.ForeignKey(Dialogue, on_delete=models.CASCADE, related_name='turns')
    speaker = models.CharField(max_length=100, help_text="Speaker name or role (e.g., 'Customer', 'Maria')")
    order = models.IntegerField(help_text="Order of this turn in the dialogue")

    # Template-based turn (option 1)
    template = models.ForeignKey(
        PhraseTemplate,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='dialogue_uses',
        help_text="Template used for this turn (with interactive slots)"
    )
    default_slots = models.JSONField(
        null=True,
        blank=True,
        help_text="""
        Default slot values (Form IDs) for this turn.
        Format: {"noun": 123, "adj": 456}
        These are the initial values shown when opening the dialogue.
        """
    )

    # Free text turn (option 2)
    free_text = models.TextField(
        blank=True,
        help_text="Free text for this turn (if not using template)"
    )

    # Rendered text (auto-generated from template+slots OR copied from free_text)
    text = models.TextField(
        help_text="Final rendered text (auto-generated or from free_text)"
    )

    # Audio for this turn
    audio_url = models.URLField(blank=True, help_text="TTS-generated audio URL")
    manual_audio_url = models.URLField(blank=True, help_text="Manually uploaded audio URL")
    audio_source = models.CharField(
        max_length=20,
        choices=[
            ('tts', 'Text-to-Speech'),
            ('manual', 'Manual Upload'),
            ('recorded', 'Recorded'),
            ('native', 'Native Speaker'),
        ],
        default='tts',
        blank=True
    )
    audio_status = models.CharField(
        max_length=20,
        choices=[
            ('pending', 'Pending'),
            ('ready', 'Ready'),
            ('error', 'Error'),
        ],
        default='pending'
    )

    class Meta:
        verbose_name = "Dialogue Turn"
        verbose_name_plural = "Dialogue Turns"
        unique_together = ('dialogue', 'order')
        ordering = ['order']

    def __str__(self):
        preview = self.text[:40] + "..." if len(self.text) > 40 else self.text
        return f"{self.speaker}: {preview}"

    def is_template_based(self):
        """Check if this turn uses a template"""
        return self.template is not None

    def render_with_slots(self, slot_values=None):
        """
        Render the turn text with given slot values.

        Args:
            slot_values: dict of {slot_name: Form.id} or None to use defaults

        Returns:
            Rendered text string
        """
        if not self.is_template_based():
            return self.free_text

        if slot_values is None:
            slot_values = self.default_slots or {}

        # Load Form instances from IDs
        filled_slots = {}
        for slot_name, form_id in slot_values.items():
            try:
                form = Form.objects.get(id=form_id)
                filled_slots[slot_name] = form
            except Form.DoesNotExist:
                filled_slots[slot_name] = f"[missing:{form_id}]"

        return self.template.render(filled_slots)

    def save(self, *args, **kwargs):
        """Auto-generate text field from template or free_text"""
        if self.is_template_based():
            # Render with default slots
            self.text = self.render_with_slots()
        else:
            # Copy from free_text
            self.text = self.free_text
        super().save(*args, **kwargs)

    def get_audio_url(self):
        """Return the appropriate audio URL based on source"""
        if self.manual_audio_url and self.audio_source in ['manual', 'recorded', 'native']:
            return self.manual_audio_url
        return self.audio_url


class DialogueTurnWord(models.Model):
    """
    Links words highlighted in a dialogue turn (for vocabulary learning).
    Shows which words from the lexicon are featured in this turn.
    """
    turn = models.ForeignKey(DialogueTurn, on_delete=models.CASCADE, related_name='words')
    word = models.ForeignKey(WordEntry, on_delete=models.CASCADE, related_name='dialogue_appearances')
    position = models.IntegerField(help_text="Position in the turn text (0-indexed)")
    is_highlighted = models.BooleanField(
        default=True,
        help_text="Whether to highlight this word for learning"
    )
    notes = models.TextField(blank=True, help_text="Why this word is important in this context")

    class Meta:
        verbose_name = "Dialogue Turn-Word Link"
        verbose_name_plural = "Dialogue Turn-Word Links"
        unique_together = ('turn', 'word', 'position')
        ordering = ['position']

    def __str__(self):
        return f"{self.word.lemma} in turn by {self.turn.speaker}"
