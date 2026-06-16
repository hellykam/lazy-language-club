from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views import (
    LanguageViewSet, GroupViewSet, FormViewSet, TagViewSet,
    PhraseTemplateViewSet, DialogueViewSet, DialogueTurnViewSet,
    ClubViewSet
)

router = DefaultRouter()
router.register(r'languages', LanguageViewSet, basename='language')
router.register(r'groups', GroupViewSet, basename='group')
router.register(r'forms', FormViewSet, basename='form')
router.register(r'tags', TagViewSet, basename='tag')
router.register(r'phrase-templates', PhraseTemplateViewSet, basename='phrasetemplate')
router.register(r'dialogues', DialogueViewSet, basename='dialogue')
router.register(r'dialogue-turns', DialogueTurnViewSet, basename='dialogueturn')
router.register(r'clubs', ClubViewSet, basename='club')

urlpatterns = [
    path('', include(router.urls)),
    path('alphabet/', include('alphabet_practice.urls')),
]
