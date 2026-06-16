from django.contrib import admin
from .models import WordEntry, Language, Form, PhraseTemplate, Dialogue, DialogueTurn, DialogueTurnWord


class TemplateBasedFilter(admin.SimpleListFilter):
    """Filter to show template-based vs free-text dialogue turns"""
    title = 'content type'
    parameter_name = 'is_template'

    def lookups(self, request, model_admin):
        return (
            ('yes', 'Template-based'),
            ('no', 'Free text'),
        )

    def queryset(self, request, queryset):
        if self.value() == 'yes':
            return queryset.filter(template__isnull=False)
        if self.value() == 'no':
            return queryset.filter(template__isnull=True)
        return queryset


class FormInline(admin.TabularInline):
    """Inline editor for Forms within WordEntry admin"""
    model = Form
    extra = 1
    fields = ('text', 'features', 'usage_context', 'ipa', 'romanization', 'audio_status', 'audio_source')


@admin.register(WordEntry)
class WordEntryAdmin(admin.ModelAdmin):
    list_display = ('id', 'lemma', 'language', 'pos', 'emojis', 'group_id')
    list_filter = ('language', 'pos')
    search_fields = ('lemma', 'emojis', 'notes')
    inlines = [FormInline]
    readonly_fields = ('created_at', 'updated_at', 'group_id')


@admin.register(Language)
class LanguageAdmin(admin.ModelAdmin):
    list_display = ('code', 'name')
    search_fields = ('code', 'name')


@admin.register(Form)
class FormAdmin(admin.ModelAdmin):
    list_display = ('id', 'text', 'word', 'usage_context', 'audio_status', 'audio_source')
    list_filter = ('audio_status', 'audio_source', 'word__language')
    search_fields = ('text', 'romanization', 'ipa', 'word__lemma')
    readonly_fields = ('created_at', 'updated_at')


@admin.register(PhraseTemplate)
class PhraseTemplateAdmin(admin.ModelAdmin):
    list_display = ('id', 'template_preview', 'language', 'slot_count', 'emojis', 'group_id')
    list_filter = ('language',)
    search_fields = ('template', 'emojis', 'notes')
    readonly_fields = ('created_at', 'updated_at', 'group_id')
    fieldsets = (
        ('Template Definition', {
            'fields': ('language', 'template', 'slots')
        }),
        ('Metadata', {
            'fields': ('emojis', 'difficulty_level', 'tags', 'notes')
        }),
        ('System', {
            'fields': ('group_id', 'created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )

    def template_preview(self, obj):
        return obj.template[:60] + "..." if len(obj.template) > 60 else obj.template
    template_preview.short_description = 'Template'

    def slot_count(self, obj):
        return len(obj.slots) if obj.slots else 0
    slot_count.short_description = 'Slots'


class DialogueTurnInline(admin.TabularInline):
    """Inline editor for DialogueTurn within Dialogue admin"""
    model = DialogueTurn
    extra = 1
    fields = ('order', 'speaker', 'template', 'free_text', 'text', 'audio_status')
    readonly_fields = ('text',)
    ordering = ['order']
    autocomplete_fields = ['template']


@admin.register(Dialogue)
class DialogueAdmin(admin.ModelAdmin):
    list_display = ('id', 'title', 'language', 'emojis', 'group_id')
    list_filter = ('language',)
    search_fields = ('title', 'context', 'emojis', 'tags__name', 'group_id')
    inlines = [DialogueTurnInline]
    readonly_fields = ('created_at', 'updated_at', 'group_id')


class DialogueTurnWordInline(admin.TabularInline):
    """Inline editor for DialogueTurnWord links"""
    model = DialogueTurnWord
    extra = 1
    fields = ('word', 'position', 'is_highlighted', 'notes')
    autocomplete_fields = ['word']


@admin.register(DialogueTurn)
class DialogueTurnAdmin(admin.ModelAdmin):
    list_display = ('id', 'dialogue', 'speaker', 'text_preview', 'order', 'is_template', 'audio_status')
    list_filter = ('audio_status', 'dialogue__language', TemplateBasedFilter)
    search_fields = ('speaker', 'text', 'free_text', 'dialogue__title')
    inlines = [DialogueTurnWordInline]
    autocomplete_fields = ['template']
    readonly_fields = ('text',)
    fieldsets = (
        ('Basic Info', {
            'fields': ('dialogue', 'speaker', 'order')
        }),
        ('Content (choose one)', {
            'fields': ('template', 'default_slots', 'free_text'),
            'description': 'Use either template+default_slots OR free_text, not both'
        }),
        ('Generated', {
            'fields': ('text',),
            'description': 'Auto-generated from template or free_text'
        }),
        ('Audio', {
            'fields': ('audio_url', 'manual_audio_url', 'audio_source', 'audio_status')
        }),
    )

    def text_preview(self, obj):
        return obj.text[:40] + "..." if len(obj.text) > 40 else obj.text
    text_preview.short_description = 'Text'

    def is_template(self, obj):
        return obj.is_template_based()
    is_template.boolean = True
    is_template.short_description = 'Uses Template'
