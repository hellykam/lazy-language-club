from .settings import *  # noqa
import os

# Development overrides
DEBUG = True

# Allow everything by default in dev (override via env if needed)
ALLOWED_HOSTS = os.environ.get('DEV_ALLOWED_HOSTS', '*').split(',')

# Console email backend in development
EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'

# CORS permissive in development
CORS_ALLOW_ALL_ORIGINS = True
CORS_ALLOW_CREDENTIALS = True

# Disable SSL redirect in development
SECURE_SSL_REDIRECT = False

# Disable HSTS (HTTP Strict Transport Security) in development
SECURE_HSTS_SECONDS = 0
SECURE_HSTS_INCLUDE_SUBDOMAINS = False
SECURE_HSTS_PRELOAD = False

# Allow some endpoints without authentication in dev
REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.AllowAny',  # Más permisivo en dev
    ],
}

# Tip: for dev, you can set DB env vars or a DATABASE_URL.
# Base settings already read both styles.

