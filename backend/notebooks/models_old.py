from django.db import models
from django.utils import timezone
from taggit.managers import TaggableManager

# Create your models here.

class Entry(models.Model):
    text = models.CharField(max_length=255)
    emojis = models.CharField(max_length=50, blank=True, help_text="Related emojis (e.g., 🍎🌳)")
    tags = TaggableManager(blank=True)

    def __str__(self):
        return f"{self.emojis} {self.text}" if self.emojis else self.text

class Language(models.Model):
    code = models.CharField(max_length=10, unique=True)
    name = models.CharField(max_length=100)

    def __str__(self):
        return self.name
    
    def get_flag_code(self):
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
        }
        return flag_mapping.get(self.code, 'un')

class Translation(models.Model):
    entry = models.ForeignKey(Entry, on_delete=models.CASCADE, related_name='translations')
    language = models.ForeignKey(Language, on_delete=models.CASCADE)
    text = models.CharField(max_length=255)
    # Linguistic metadata (spaCy/UD aligned)
    pos = models.CharField(max_length=20, blank=True, null=True)  # UPOS (e.g., NOUN, VERB, DET)
    lemma = models.CharField(max_length=255, blank=True, null=True)
    features = models.JSONField(blank=True, null=True)  # UD features (e.g., {"Gender":"Fem","Number":"Plur"})
    romanization = models.CharField(max_length=255, blank=True)
    cyrillic = models.CharField(max_length=255, blank=True)
    ipa = models.CharField(max_length=255, blank=True)
    audio_url = models.URLField(blank=True)  # S3 URL for audio file
    manual_audio_url = models.URLField(blank=True)  # Manual uploaded audio
    audio_source = models.CharField(max_length=10, choices=[
        ('tts', 'Text-to-Speech'),
        ('manual', 'Manual Upload'),
        ('recorded', 'Recorded'),
    ], default='tts')
    raw_data = models.JSONField(blank=True, null=True)
    audio_status = models.CharField(max_length=20, choices=[
        ('pending', 'Pending'),
        ('ready', 'Ready'),
        ('error', 'Error'),
    ], default='pending')
    created_at = models.DateTimeField(default=timezone.now)

    def get_audio_url(self):
        """Return the appropriate audio URL based on source"""
        if self.manual_audio_url and self.audio_source in ['manual', 'recorded']:
            return self.manual_audio_url
        return self.audio_url
    
    def __str__(self):
        return f"{self.entry.text} ({self.language.code})"
