from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register(r'syllables', views.AlphabetSyllableViewSet, basename='alphabet-syllable')
router.register(r'texts', views.AlphabetTextViewSet, basename='alphabet-text')
router.register(r'unlocked', views.UnlockedSyllableViewSet, basename='unlocked-syllable')

urlpatterns = [
    path('', include(router.urls)),
]
