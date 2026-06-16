from django.contrib import admin
from .models import AlphabetSyllable, AlphabetText, AlphabetToken, UnlockedSyllable


@admin.register(AlphabetSyllable)
class AlphabetSyllableAdmin(admin.ModelAdmin):
    list_display = ['native', 'romanized', 'language', 'ipa', 'frequency_rank']
    list_filter = ['language']
    search_fields = ['native', 'romanized', 'ipa']
    ordering = ['language', 'frequency_rank', 'romanized']


class AlphabetTokenInline(admin.TabularInline):
    model = AlphabetToken
    extra = 1
    ordering = ['position']
    autocomplete_fields = ['syllable']


@admin.register(AlphabetText)
class AlphabetTextAdmin(admin.ModelAdmin):
    list_display = ['title', 'language', 'difficulty_level', 'created_at', 'token_count']
    list_filter = ['language', 'difficulty_level']
    search_fields = ['title', 'translation']
    readonly_fields = ['group_id', 'native_preview', 'romanized_preview']
    inlines = [AlphabetTokenInline]

    def token_count(self, obj):
        return obj.tokens.count()
    token_count.short_description = 'Tokens'

    def native_preview(self, obj):
        return obj.get_native_text()
    native_preview.short_description = 'Native Text'

    def romanized_preview(self, obj):
        return obj.get_romanized_text()
    romanized_preview.short_description = 'Romanized Text'


@admin.register(AlphabetToken)
class AlphabetTokenAdmin(admin.ModelAdmin):
    list_display = ['text', 'position', 'syllable', 'get_native', 'get_romanized']
    list_filter = ['text__language', 'text']
    search_fields = ['syllable__native', 'syllable__romanized', 'text__title']
    ordering = ['text', 'position']
    autocomplete_fields = ['text', 'syllable']

    def get_native(self, obj):
        return obj.syllable.native
    get_native.short_description = 'Native'

    def get_romanized(self, obj):
        return obj.syllable.romanized
    get_romanized.short_description = 'Romanized'


@admin.register(UnlockedSyllable)
class UnlockedSyllableAdmin(admin.ModelAdmin):
    list_display = ['user', 'syllable', 'get_language', 'unlocked_at']
    list_filter = ['syllable__language', 'unlocked_at']
    search_fields = ['user__username', 'syllable__native', 'syllable__romanized']
    readonly_fields = ['unlocked_at']

    def get_language(self, obj):
        return obj.syllable.language.code
    get_language.short_description = 'Language'
