# Lazy Language Club

A multilingual lexicon and phrase-building platform for polyglots. Practice multiple languages simultaneously through vocabulary drills, phrase construction, dialogues, and alphabet/character recognition exercises.

## Table of Contents

- [Overview](#overview)
- [Supported Languages](#supported-languages)
- [Architecture](#architecture)
- [Apps & Models](#apps--models)
- [Key Features](#key-features)
- [GPT Integration](#gpt-integration)
- [Alphabet Practice](#alphabet-practice)
- [Development](#development)
- [Future Development](#future-development)

---

## Overview

**Lazy Language Club** consists of:
- **Backend**: Django REST API with PostgreSQL
- **Frontend**: React web application with Vite

The system manages a central lexicon of words with linguistic metadata (lemma, POS, Universal Dependencies features) across 18 languages, with phrase templates, dialogues, and interactive alphabet practice for character-based scripts.

---

## Supported Languages

18 languages across 6 linguistic families:

| Family | Languages |
|--------|-----------|
| Germanic | `en`, `de`, `nl` |
| Romance | `es`, `fr`, `it`, `pt-br`, `ro` |
| Slavic | `ru`, `uk`, `sr` |
| Turkic | `tr`, `tt` |
| East-Asian | `ja`, `ko` |
| Other | `ka` (Georgian), `el` (Greek), `fa` (Farsi), `eo` (Esperanto) |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                         FRONTEND                            │
│                    React + Vite + MUI                       │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ WordWizard  │  │  Dialogues  │  │  AlphabetPractice   │  │
│  │  (Lexicon)  │  │  (Practice) │  │  (Character Learn)  │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└────────────────────────────┬────────────────────────────────┘
                             │ REST API (JWT Auth)
┌────────────────────────────▼────────────────────────────────┐
│                         BACKEND                             │
│                   Django REST Framework                     │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │  notebooks  │  │  alphabet   │  │      accounts       │  │
│  │  (Lexicon)  │  │  _practice  │  │   (Users/Clubs)     │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└────────────────────────────┬────────────────────────────────┘
                             │
              ┌──────────────┴──────────────┐
              ▼                             ▼
        PostgreSQL                    S3 (Audio)
```

---

## Apps & Models

### 1. Notebooks App (Core Lexicon)

The central lexicon system managing words, forms, phrases, and dialogues.

#### WordEntry
Atomic lexicon unit representing a word concept in one language.

```python
WordEntry:
  - language: FK → Language
  - lemma: str          # Base/dictionary form (e.g., "apple", "correr")
  - pos: str            # UPOS tag (NOUN, VERB, ADJ, DET, etc.)
  - group_id: UUID      # Links translations across languages
  - emojis: str         # Visual representation (🍎)
  - tags: [str]         # Categories (food, animal, color)
  - notes: str          # Usage notes

  Unique: (lemma, language, pos)
```

#### Form
Concrete inflected form of a WordEntry.

```python
Form:
  - word: FK → WordEntry
  - text: str                    # Surface form ("apples", "corriendo")
  - features: JSON               # UD morphological features
  - ipa: str                     # IPA transcription
  - romanization: str            # For non-Latin scripts
  - cyrillic: str                # Cyrillic variant (for tt, sr)
  - usage_context: str           # "before vowel", "formal"
  - audio_url: str               # TTS-generated audio
  - manual_audio_url: str        # User-uploaded audio
  - audio_source: choice         # tts | manual | recorded | native
```

**Features JSON** follows Universal Dependencies format:
```json
{
  "Gender": "Fem",
  "Number": "Plur",
  "Case": "Acc",
  "Person": "3",
  "Tense": "Pres",
  "VerbForm": "Inf",
  "Mood": "Ind"
}
```

#### PhraseTemplate
Reusable sentence structure with vocabulary slots.

```python
PhraseTemplate:
  - language: FK → Language
  - template: str        # "Is this a {noun}?"
  - slots: JSON          # Slot definitions with options
  - group_id: UUID       # Links translations across languages
  - tags: [str]
```

**Slots JSON**:
```json
{
  "noun": {
    "pos": "NOUN",
    "tags": ["food"],
    "features": {"Number": "Sing"},
    "options": [123, 456, 789]  // Form IDs
  }
}
```

#### Dialogue & DialogueTurn
Multi-turn conversations for practice.

```python
Dialogue:
  - language: FK → Language
  - title: str
  - context: str         # Scenario description
  - group_id: UUID

DialogueTurn:
  - dialogue: FK → Dialogue
  - speaker: str         # "Customer", "Maria"
  - order: int           # Turn sequence
  # Template-based (interactive):
  - template: FK → PhraseTemplate (optional)
  - default_slots: JSON
  # Free-text (fixed):
  - free_text: str (optional)
```

### 2. Alphabet Practice App

Interactive character/syllable learning for non-Latin scripts.

#### AlphabetSyllable
Character inventory per language.

```python
AlphabetSyllable:
  - language: FK → Language
  - native: str          # か, ㄱ, а
  - romanized: str       # ka, g, a
  - ipa: str             # IPA transcription
  - frequency_rank: int  # 1 = most common
```

#### AlphabetText & Tokens
Practice texts broken into tokens.

```python
AlphabetText:
  - language: FK → Language
  - title: str
  - translation: str     # Full text translation
  - group_id: UUID

AlphabetToken:
  - text: FK → AlphabetText
  - syllable: FK → AlphabetSyllable
  - position: int        # 0-indexed position

AlphabetSentence:
  - text: FK → AlphabetText
  - original: str        # Sentence in native script
  - translation: str     # English translation
  - start_position: int
  - end_position: int

AlphabetWord:
  - sentence: FK → AlphabetSentence
  - word: str
  - translation: str
  - romanization: str
  - pos: str             # UPOS tag
```

#### UnlockedSyllable
Tracks user progress - which characters they've learned.

```python
UnlockedSyllable:
  - user: FK → User
  - syllable: FK → AlphabetSyllable
  - unlocked_at: datetime
```

### 3. Accounts App

User authentication and club management.

```python
CustomUser:
  - (extends AbstractUser)

Club:
  - name: str
  - description: str
  - created_by: FK → User

ClubMembership:
  - club: FK → Club
  - user: FK → User
  - is_admin: bool
```

---

## Key Features

### Linguistic Standards

- **POS Tags**: UPOS (Universal Part-of-Speech) uppercase format
- **Features**: Universal Dependencies morphological features as JSON
- **Lemma**: Base/dictionary form for grouping inflections
- **IPA**: International Phonetic Alphabet transcriptions
- **Romanization**: For non-Latin scripts (Japanese, Korean, Russian, etc.)

### Translation Grouping

All content uses `group_id` (UUID) to link translations across languages:

```
WordEntry (en): "apple"  ─┐
WordEntry (es): "manzana" ├── group_id: abc-123
WordEntry (ja): "りんご"  ─┘
```

### Audio System

Three audio sources supported:
1. **TTS**: Google Cloud Text-to-Speech (backend generated)
2. **Manual**: User-uploaded audio files
3. **Device TTS**: Browser Web Speech API fallback

---

## GPT Integration

The system uses a specialized GPT for generating multilingual lexicon data.

### Architecture

```
backend/docs/                    ← SOURCE OF TRUTH
├── gpt-config.md               ← Base GPT configuration
├── gpt-vocabulary-instructions.md  ← /translateWord command
├── gpt-phrase-instructions.md      ← /createPhrase command
└── gpt-instructions.md             ← Architecture docs

frontend/src/lib/gpt/           ← Imports from backend/docs
├── vocabularyInstructions.js   ← Exports VOCABULARY_INSTRUCTIONS
└── phraseInstructions.js       ← Exports PHRASE_INSTRUCTIONS
```

### Workflow: /translateWord

**Input**: `/translateWord apple`

**Output**: JSON with entries for all 18 languages:
```json
{
  "entries": [
    {
      "language": "en",
      "lemma": "apple",
      "pos": "NOUN",
      "forms": [
        {"text": "apple", "features": {"Number": "Sing"}, "ipa": "/ˈæp.əl/"},
        {"text": "apples", "features": {"Number": "Plur"}, "ipa": "/ˈæp.əlz/"}
      ]
    },
    {
      "language": "es",
      "lemma": "manzana",
      "pos": "NOUN",
      "forms": [
        {"text": "manzana", "features": {"Gender": "Fem", "Number": "Sing"}},
        {"text": "manzanas", "features": {"Gender": "Fem", "Number": "Plur"}}
      ]
    }
  ],
  "emojis": "🍎",
  "tags": ["fruit", "food"]
}
```

**Processing**: `POST /api/groups/` creates WordEntry + Forms for all languages.

### Language Families

Generate by family to reduce GPT workload:
- `--family germanic`: en, de, nl
- `--family romance`: es, fr, it, pt-br, ro
- `--family slavic`: ru, uk, sr
- `--family turkic`: tr, tt
- `--family east-asian`: ja, ko
- `--family other`: ka, eo, el, fa

---

## Alphabet Practice

Interactive character learning system for non-Latin scripts.

### How It Works

1. **Text Tokenization**: Backend breaks text into individual characters/syllables
2. **Progressive Unlock**: Users start seeing romanized text, unlock native characters as they learn
3. **Word Hover**: Hover over words to see translations and romanization
4. **Sentence Mode**: Practice sentence by sentence with translations

### Supported Tokenization

Language-specific tokenizers for: `ja`, `ko`, `ru`, `uk`, `sr`, `ka`, `el`, `fa`

### Practice Flow

```
Initial view (all locked):
  "ko n ni chi wa"  →  User clicks か

After unlocking か:
  "ko n ni chi wa"  becomes  "ko n ni chi わ"
                                        ↑ native
```

---

## Development

### Backend

```bash
cd backend
source ../.venv/bin/activate
python manage.py runserver       # Dev server
python manage.py test            # Tests
python manage.py migrate         # Apply migrations
```

### Frontend

```bash
cd frontend
npm install
npm run dev                      # Dev server (Vite)
npm run build                    # Production build
```

### API Documentation

OpenAPI/Swagger available at `/api/schema/swagger-ui/`

---

## Future Development

### Vision: Linguistic LEGO System

The long-term goal is to build a "linguistic LEGO" system where:
- Users compose phrases with semantic blocks: **intention** (want, have) + **roles** (I, food) + **modifiers** (negation, tense, politeness)
- Each language has an **adapter** that produces grammatically correct output with proper word order and morphology
- Multiple **games** can be built from the same linguistic act

### Current Limitations

The GPT-based phrase generation has friction:
- Results can be arbitrary and inconsistent
- Limited grammatical control across languages
- Dependent on existing lexicon data for slot options
- Morphological features (case, gender agreement) not always handled correctly

### Research: Linguistic Tools

We are investigating tools that could improve grammatical correctness:

#### Grammatical Framework (GF)

**What it is**: A programming language for multilingual grammars.

**What it does well**:
- **Deterministic generation**: `WantEat Pizza` → always produces correct output
- **Automatic morphology**: Define a word once, GF conjugates/declines based on context
- **Word order rules**: Each language follows its own syntax patterns

**What it doesn't do**:
- No extensive vocabulary (only grammar rules)
- You must define gender, declension class, etc.

**Role in our system**: Engine that transforms `intention + roles + lexicon` → grammatically correct phrase

```
Input:  { intent: "want_neg", food: "pizza" }
GF:     WantNeg Pizza
Output: "I don't want pizza" / "no quiero pizza" / "я не хочу пиццу"
```

**Resources**:
- [GF Website](https://www.grammaticalframework.org/)
- [Resource Grammar Library (RGL)](https://github.com/GrammaticalFramework/gf-rgl) - 30+ languages
- [Python bindings](https://pypi.org/project/pgf/) - `pip install pgf`

#### UniMorph

**What it is**: Database of morphological paradigms (conjugation/declension tables).

**What it contains**:
```
# Spanish verb "comer"
comer    V;NFIN
como     V;PRS;1;SG
comes    V;PRS;2;SG
comiendo V;V.PTCP;PRS

# Russian noun "пицца"
пицца    N;NOM;SG
пиццу    N;ACC;SG
пиццы    N;GEN;SG
```

**What it does well**:
- Massive coverage: 160+ languages, millions of forms
- Standardized format (similar to our UD features)
- Linguistically verified data

**What it doesn't do**:
- Doesn't generate phrases, only isolated words
- No translations (doesn't know "pizza" = "пицца")

**Role in our system**: Data source to populate `Form` records with all inflections

**Resources**:
- [UniMorph Website](https://unimorph.github.io/)
- [GitHub](https://github.com/unimorph)

#### Wiktionary

**What it is**: Collaborative multilingual dictionary.

**What it contains**:
- Translations between languages
- Grammatical gender
- IPA pronunciations
- Some conjugated forms
- Etymology, usage examples

**What it does well**:
- Connects words across languages (what we need for `WordEntry` groups)
- Has gender information that GF needs for agreement
- IPA for pronunciation field

**What it doesn't do**:
- Inconsistent data (collaborative editing)
- Incomplete inflection tables (less thorough than UniMorph)
- No phrase generation

**Role in our system**: Data source for creating `WordEntry` + translations + metadata

**Resources**:
- [Wiktionary](https://www.wiktionary.org/)
- [Wiktextract](https://github.com/tatuylonen/wiktextract) - Extract structured data

### How They Fit Together

```
┌─────────────────────────────────────────────────────────────┐
│                    CURRENT SYSTEM                           │
│                                                             │
│  Wiktionary ──→ WordEntry (translations, gender, IPA)       │
│                    │                                        │
│  UniMorph ────→ Form (all inflected forms)                  │
│                    │                                        │
│                    ▼                                        │
│  GPT ─────────→ Phrase generation (inconsistent)            │
└─────────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                    WITH GF INTEGRATED                       │
│                                                             │
│  Wiktionary ──→ WordEntry (base lexicon + translations)     │
│                    │                                        │
│  UniMorph ────→ Form (complete inflections)                 │
│                    │                                        │
│                    ▼                                        │
│  GF + RGL ────→ Deterministic phrase generation             │
│                 using WordEntry/Form as vocabulary          │
│                 + RGL for grammar rules                     │
└─────────────────────────────────────────────────────────────┘
```

| Tool | Provides | Populates |
|------|----------|-----------|
| **Wiktionary** | Translations, gender, IPA | `WordEntry`, `Form.ipa` |
| **UniMorph** | All conjugated/declined forms | `Form` with features |
| **GF** | Grammatically correct phrases | Replaces GPT for generation |

### Implementation Plan

**Phase 1: GF Experimentation** (Independent)
- Set up GF development environment
- Create minimal grammar for test case: "I (don't) want to eat {food}"
- Implement for 3 languages: EN, ES, RU
- Test Python integration with `pgf` library
- Evaluate feasibility and learning curve

**Phase 2: Data Pipeline** (If GF proves viable)
- Script to import UniMorph data into `Form` records
- Script to extract Wiktionary data for `WordEntry` creation
- Map our UD features to GF/UniMorph format

**Phase 3: Integration**
- Connect GF grammars to existing lexicon
- Replace GPT phrase generation with GF for covered languages
- Keep GPT as fallback for languages without GF coverage

### Other Potential Tools

| Tool | Purpose | Relevance |
|------|---------|-----------|
| **Tatoeba** | Parallel sentence corpus | Inspiration for phrase templates |
| **FrameNet / PropBank** | Semantic role labeling | Universal representation of intentions + arguments |
| **spaCy** | NLP processing | Already using for POS/features |

---

## License

[Add license information]

## Contributing

[Add contributing guidelines]
