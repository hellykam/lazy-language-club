from django_filters import rest_framework as filters
from notebooks.models import Entry, Translation


class EntryFilter(filters.FilterSet):
    language = filters.CharFilter(field_name='translations__language__code', lookup_expr='iexact')
    tag = filters.CharFilter(field_name='tags__name', lookup_expr='iexact')
    has_audio = filters.BooleanFilter(method='filter_has_audio')

    class Meta:
        model = Entry
        fields = ['language', 'tag']

    def filter_has_audio(self, queryset, name, value):
        if value:
            return queryset.filter(translations__audio_status='ready').distinct()
        return queryset


class TranslationFilter(filters.FilterSet):
    entry = filters.NumberFilter(field_name='entry_id')
    language = filters.CharFilter(field_name='language__code', lookup_expr='iexact')
    pos = filters.CharFilter(field_name='pos', lookup_expr='iexact')
    audio_status = filters.CharFilter(field_name='audio_status', lookup_expr='iexact')
    audio_source = filters.CharFilter(field_name='audio_source', lookup_expr='iexact')

    class Meta:
        model = Translation
        fields = ['entry', 'language', 'pos', 'audio_status', 'audio_source']
