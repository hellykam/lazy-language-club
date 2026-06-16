API overview for Lazy Language Club (DRF)

Base URL
- Local: `/api/`

Auth
- Uses DRF Session/Basic auth. Write actions require authentication (`IsAuthenticatedOrReadOnly`).

Languages
- List: `GET /api/languages/?q=spa&ordering=name`
- Retrieve: `GET /api/languages/{code}/` (e.g., `/api/languages/es/`)

Entries
- List: `GET /api/entries/?q=apple&language=es&tag=core&has_audio=true&ordering=-id`
- Create: `POST /api/entries/`
  Body JSON: `{ "text": "apple", "emojis": "🍎", "tags": ["core"] }`
- Retrieve: `GET /api/entries/{id}/`
- Update: `PATCH /api/entries/{id}/` (partial fields: `text`, `emojis`, `tags`)
- Delete: `DELETE /api/entries/{id}/`
- Exists: `GET /api/entries/exists/?word=apple` or `?entry_id=123`
- Process JSON (Word Wizard): `POST /api/entries/process-json/`
  - JSON: `{ "word": "apple", "translations": [{"language_code": "es", "text": "manzana"}] }`
  - Or form-like: `{ "json_data": "<the JSON string above>" }`
- Entry translations: `GET /api/entries/{id}/translations/`

Translations
- List: `GET /api/translations/?entry=1&language=es&audio_status=ready&audio_source=manual&q=roma&ordering=-created_at`
- Retrieve: `GET /api/translations/{id}/`
- Update: `PATCH /api/translations/{id}/` (partial fields: `text`, `romanization`, `cyrillic`, `ipa`, `gender`, `audio_*`, etc.)
- Inline field update: `POST /api/translations/{id}/field/`
  - Body JSON: `{ "field": "text", "value": "bonjour" }`
- Generate audio (Google TTS -> S3): `POST /api/translations/{id}/generate-audio/`
  - Response: `{ "success": true, "audio_url": "https://...", "audio_source": "tts" }`
- Upload manual audio (multipart -> S3): `POST /api/translations/{id}/upload-audio/`
  - Form field: `audio_file` (mp3/wav/m4a/ogg)
  - Response: `{ "success": true, "audio_url": "https://...", "audio_source": "manual" }`

Tags
- List: `GET /api/tags/?q=core&ordering=-count`
  - Each item: `{ id, name, slug, count }` (count = usage in Entry)

Search/Filter/Ordering (declarative via django-filter/DRF)
- Entries
  - Search (`q`): `text`, `translations__text`, `tags__name`
  - Filters: `language` (code), `tag` (name), `has_audio` (bool)
  - Ordering fields: `id`, `text`
- Translations
  - Search (`q`): `text`, `romanization`, `ipa`
  - Filters: `entry` (id), `language` (code), `audio_status`, `audio_source`
  - Ordering fields: `created_at`, `language__code`
- Languages
  - Search (`q`): `name`, `code`
  - Ordering fields: `name`, `code`

Serialization
- Entry
  - `tags` is a list of strings for read/write.
  - `translations` is nested, read-only (use Translation endpoints to modify).
- Translation
  - `language` is referenced by `code` (e.g., "es").
  - `effective_audio_url` reflects `manual_audio_url` when source is manual/recorded, otherwise `audio_url`.
- Language
  - Includes derived `flag_code` for frontend display.

Required settings/env
- Google TTS
  - `GOOGLE_TTS_SERVICE_ACCOUNT_FILE` -> path to service account JSON.
  - If not set, fallback: `BASE_DIR/config/striped-weaver-437819-s3-8fa2185d0845.json`.
- AWS S3
  - `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_REGION_NAME`, `AWS_STORAGE_BUCKET_NAME`.

Dependencies
- `django-taggit`, `django-filter`, `boto3`, `google-auth` (and friends).
- Run migrations for taggit: `python manage.py migrate`.

