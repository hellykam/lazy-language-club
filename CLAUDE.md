# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Lazy Language Club** is a multilingual lexicon and phrase-building platform for polyglots with two main components:
- **Backend**: Django REST API with PostgreSQL
- **Frontend**: React web application with Vite

The system manages a central lexicon of words with linguistic metadata (lemma, POS, UD features) across 18 languages, with plans for phrase templates, dialogues, and interactive UI for language learning.

### Supported Languages (18)
`ko`, `ja`, `ka`, `de`, `nl`, `ro`, `eo`, `es`, `pt-br`, `it`, `fr`, `tr`, `tt`, `sr`, `ru`, `uk`, `el`, `fa`

## Development Commands

### Backend (Django)
```bash
cd backend
source ../.venv/bin/activate         # Activate virtual environment
python manage.py runserver           # Development server
python manage.py test                # Run tests
python manage.py migrate             # Apply migrations
python manage.py makemigrations      # Create migrations
python manage.py shell               # Django shell
```

### Frontend (React)
```bash
cd frontend
npm install                          # Install dependencies
npm run dev                          # Development server (Vite)
npm run build                        # Production build
npm run lint                         # ESLint
```

### Full Stack (VS Code Tasks)
The project includes VS Code tasks (`.vscode/tasks.json`):
- "Run Backend" - Start Django server
- "Run Frontend" - Start Vite dev server
- "Run Full Project" - Start both in parallel

## Core Architecture

### Authentication System
JWT token-based authentication:
- **Token endpoints**: `/api/token/` (login), `/api/token/refresh/` (refresh)
- **Frontend**: AuthContext manages auth state, api.js handles token refresh automatically
- **Protected routes**: Most API endpoints require authentication

Key files:
- Backend: `backend/api/auth/` (if exists), settings in `backend/lazy_language_club/settings.py`
- Frontend: `frontend/src/lib/auth.js`, `frontend/src/lib/api.js`

### Lexicon & Translation System

Core models in `backend/notebooks/models.py`:
- **Entry**: Main word/phrase entity (text, emojis, tags)
- **Language**: Supported languages (code, name, flag mapping)
- **Translation**: Word form in specific language with linguistic metadata:
  - `text`: Surface form
  - `pos`: UPOS tag (spaCy standard: NOUN, VERB, DET, ADJ, etc.)
  - `lemma`: Dictionary/base form
  - `features`: JSON field with Universal Dependencies features
    - Examples: `{"Gender":"Fem", "Number":"Plur", "Case":"Acc"}`
  - `romanization`, `cyrillic`, `ipa`: Script variants
  - Audio fields: `audio_url`, `manual_audio_url`, `audio_source`, `audio_status`

Key workflows:
1. Create Entry → Add translations for each language
2. GPT generates JSON → process_json endpoint → Create/update translations
3. Edit inline → Update individual fields
4. Generate audio → TTS or manual recording
5. "Add form" dialog → Create inflected variants with same lemma/pos

### Linguistic Standards
The project follows **spaCy** and **Universal Dependencies** standards:
- **POS tags**: UPOS (uppercase): NOUN, VERB, ADJ, DET, PRON, etc.
- **Features**: UD morphological features as JSON
  - Gender, Number, Case, Person, Tense, VerbForm, Mood, Definite, PronType, etc.
- **Lemma**: Base form for grouping inflected variants

### Audio System
Three audio sources:
1. **TTS (Text-to-Speech)**: Backend generates audio via Google TTS
2. **Manual Upload**: User uploads audio file
3. **Recorded**: User records via browser MediaRecorder API
4. **Device TTS**: Client-side fallback using Web Speech API (`frontend/src/lib/tts.js`)

Audio stored in S3 with presigned URLs for access.

### API Endpoints
Key endpoints in `backend/api/views.py`:
- `GET /api/entries/exists/?word=<word>` - Check if word exists, return translations
- `POST /api/entries/process-json/` - Process GPT JSON output, create/update entry
- `GET /api/entries/{id}/translations/` - Get all translations for entry
- `POST /api/translations/` - Create new translation directly
- `POST /api/translations/{id}/generate-audio/` - Generate TTS audio
- `POST /api/translations/{id}/upload-audio/` - Upload manual audio
- `POST /api/translations/{id}/field/` - Update single field (text, romanization, etc.)

## File Structure

### Backend Structure
- `backend/notebooks/`: Core models (Entry, Language, Translation)
- `backend/api/`: REST API (views, serializers, filters)
- `backend/docs/`: Documentation including GPT instructions
- `backend/lazy_language_club/`: Django settings
- `backend/notebooks/migrations/`: Database migrations

### Frontend Structure
- `frontend/src/lib/`: Utilities (api.js, auth.js, tts.js)
- `frontend/src/pages/`: Main application pages
  - `WordWizard.jsx`: Main lexicon editor with:
    - DataGrid for translations with POS/Features columns
    - "Group by Lemma" view (optional)
    - "Add form" dialog for creating inflected variants
    - Inline editing, TTS generation, audio recording
  - `Entries.jsx`: Browse/search entries
- `frontend/src/components/`: Reusable UI components

## Key Configuration

### Environment Variables
Backend requires:
- `SECRET_KEY`: Django secret key
- `DEBUG`: Debug mode (True/False)
- `DATABASE_URL`: PostgreSQL connection string (or uses SQLite in dev)
- `AWS_*`: S3 credentials for audio storage
- Google TTS API credentials

Frontend uses:
- `VITE_API_BASE`: Backend API base URL (can be relative `/api` or absolute)
- `VITE_GPT_URL`: URL to external GPT for generating translations

### Database
- Development: SQLite (`db.sqlite3`)
- Production: PostgreSQL
- Migrations track schema evolution

### Dependencies
- Backend: Django 5.2, DRF, django-taggit, boto3 (S3), Google Cloud TTS
- Frontend: React 18, Vite, Material-UI (MUI), @mui/x-data-grid, axios

## GPT Integration

The project includes a specialized GPT (`backend/docs/gpt-instructions.md`) for generating multilingual lexicon data:
- **Purpose**: Data worker GPT that outputs clean JSON
- **Command**: `/translateWord <english_word>`
- **Output**: JSON with 18 translations, each with lemma/pos/features/ipa/etc.
- **Contract**: Strict JSON output in code fences, no extra commentary

This GPT is separate from general development assistance.

## Development Notes

### Migration History
- `0001_initial.py`: Base models (Entry, Language, Translation)
- `0002_populate_languages.py`: Seed 18 languages
- `0002_translation_pos_features_lemma.py`: Add linguistic metadata fields
- `0003_merge.py`: Merge parallel migration branches
- `0004_remove_gender_field.py`: Remove redundant gender field (use features.Gender instead)

### UI Features
1. **WordWizard DataGrid**:
   - POS column shows UPOS tags
   - Features column shows compact UD features (e.g., "Gender=Fem, Number=Plur")
   - Play button with device TTS fallback
   - Conditional "Download (Google TTS)" button
   - "Add form" button to create variants

2. **Group by Lemma View**:
   - Toggle to switch between flat and grouped view
   - Groups translations by (language, lemma, pos)
   - Shows chips for each form with features
   - Click chip to play audio (TTS fallback)

3. **Add Form Dialog**:
   - Pre-fills lemma/pos from selected translation
   - User adjusts text and features JSON
   - Creates new Translation entry with same lemma/pos

### Code Style
- Backend: Follow Django conventions, use type hints where helpful
- Frontend: Use functional components with hooks
- Keep linguistic standards consistent (UPOS uppercase, UD feature format)

## Commit Message Guidelines

When creating commit messages, use clear, professional descriptions that focus on the changes made. Follow the existing commit style in the repository:

**Good examples:**
```
feat(lexicon-ui): add Group by Lemma view with chips per form
refactor(models): remove redundant gender field, use features.Gender
fix(api): handle null lemma/pos in serializer
docs(gpt): update instructions for one-form-per-language output
```

**Format:**
- Use conventional commits: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`
- Scope in parentheses: `(lexicon)`, `(api)`, `(ui)`, `(models)`
- Concise summary (50 chars), detailed body if needed
- Keep commit messages focused on **what** and **why**

**Do NOT include:**
- Attribution signatures or bot markers
- Unnecessary decoration or emojis (unless project style uses them)
- Generic messages like "update files" or "fix bug"
