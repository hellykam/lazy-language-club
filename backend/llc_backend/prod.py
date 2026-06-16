from .settings import *  # noqa
import os
from pathlib import Path
import dj_database_url


# Production overrides
DEBUG = False

# Require explicit hosts in production (include Fly and Render by default)
ALLOWED_HOSTS = os.environ.get('ALLOWED_HOSTS', 'localhost,127.0.0.1,.fly.dev,.onrender.com').split(',')

# Secret key must be provided via env in prod
SECRET_KEY = os.environ.get('SECRET_KEY')
if not SECRET_KEY:
    raise RuntimeError('SECRET_KEY must be set in production environment')

# Optional: CSRF trusted origins (comma-separated)
CSRF_TRUSTED_ORIGINS = os.environ.get('CSRF_TRUSTED_ORIGINS', 'https://*.onrender.com').split(',') if os.environ.get('CSRF_TRUSTED_ORIGINS') else ['https://*.onrender.com']

# Database: base settings already use DATABASE_URL or individual env vars.
DATABASES = {
    'default': dj_database_url.config(conn_max_age=600)
}

# Serve static files in production (collectstatic target)
STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'

# Include the built frontend assets (produced by the Docker build into
# backend/frontend_static) so collectstatic gathers them and WhiteNoise serves
# them at /static/. Only added when the directory exists (i.e. in the image).
_frontend_static = BASE_DIR / 'frontend_static'
if _frontend_static.exists():
    STATICFILES_DIRS = list(globals().get('STATICFILES_DIRS', [])) + [_frontend_static]

# Use the compressed (but NOT hashed/manifest) WhiteNoise storage. The Vite
# bundle is already content-hashed in its filename and index.html references it
# by that exact name, so a manifest pass is unnecessary and can fail on large
# minified bundles. This keeps the original filenames intact.
STORAGES = {
    **globals().get('STORAGES', {}),
    'staticfiles': {
        'BACKEND': 'whitenoise.storage.CompressedStaticFilesStorage',
    },
}

# Security and proxy headers (Fly.io runs behind a proxy)
USE_X_FORWARDED_HOST = True
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

# Enforce HTTPS/cookie security in prod
SECURE_SSL_REDIRECT = os.environ.get('SECURE_SSL_REDIRECT', 'true').lower() == 'true'
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SESSION_COOKIE_SAMESITE = 'None'
CSRF_COOKIE_SAMESITE = 'None'

# Optional cookie domains (for custom domains)
if os.environ.get('SESSION_COOKIE_DOMAIN'):
    SESSION_COOKIE_DOMAIN = os.environ['SESSION_COOKIE_DOMAIN']
if os.environ.get('CSRF_COOKIE_DOMAIN'):
    CSRF_COOKIE_DOMAIN = os.environ['CSRF_COOKIE_DOMAIN']

# Optionally override CORS for production via env (comma-separated origins)
_cors = os.environ.get('CORS_ALLOWED_ORIGINS')
if _cors is not None:
    CORS_ALLOWED_ORIGINS = [o for o in _cors.split(',') if o]

# WhiteNoise for static files
try:
    # Insert WhiteNoise right after SecurityMiddleware (recommended order)
    if 'whitenoise.middleware.WhiteNoiseMiddleware' not in MIDDLEWARE:
        if 'django.middleware.security.SecurityMiddleware' in MIDDLEWARE:
            idx = MIDDLEWARE.index('django.middleware.security.SecurityMiddleware')
            MIDDLEWARE.insert(idx + 1, 'whitenoise.middleware.WhiteNoiseMiddleware')
        else:
            MIDDLEWARE.insert(0, 'whitenoise.middleware.WhiteNoiseMiddleware')
    # NOTE: static file storage is configured via STORAGES above
    # (CompressedStaticFilesStorage). Do not also set the legacy
    # STATICFILES_STORAGE here — Django forbids setting both.
except Exception:
    pass

# Optional: allow providing Google TTS service account via env content
# Accepts either GOOGLE_APPLICATION_CREDENTIALS_JSON or GOOGLE_TTS_SERVICE_ACCOUNT_JSON
_sa_json = os.environ.get('GOOGLE_APPLICATION_CREDENTIALS_JSON') or os.environ.get('GOOGLE_TTS_SERVICE_ACCOUNT_JSON')
if _sa_json and not os.environ.get('GOOGLE_TTS_SERVICE_ACCOUNT_FILE'):
    _config_dir = Path(BASE_DIR) / 'config'
    try:
        _config_dir.mkdir(parents=True, exist_ok=True)
        _sa_path = _config_dir / 'service-account.json'
        _sa_path.write_text(_sa_json)
        GOOGLE_TTS_SERVICE_ACCOUNT_FILE = str(_sa_path)
        # Also set GOOGLE_APPLICATION_CREDENTIALS for libraries that use it
        os.environ['GOOGLE_APPLICATION_CREDENTIALS'] = str(_sa_path)
    except Exception:
        # If writing fails, leave unset; API will respond with an error
        pass

# Expose AWS S3 configuration from environment to Django settings so application code
# can read them via django.conf.settings.* (the API currently checks settings.*).
AWS_ACCESS_KEY_ID = os.environ.get('AWS_ACCESS_KEY_ID')
AWS_SECRET_ACCESS_KEY = os.environ.get('AWS_SECRET_ACCESS_KEY')
AWS_S3_REGION_NAME = os.environ.get('AWS_S3_REGION_NAME')
AWS_STORAGE_BUCKET_NAME = os.environ.get('AWS_STORAGE_BUCKET_NAME')

# Optional: allow overriding MEDIA settings via env in production
MEDIA_URL = os.environ.get('MEDIA_URL', MEDIA_URL)
MEDIA_ROOT = os.environ.get('MEDIA_ROOT', str(MEDIA_ROOT))
