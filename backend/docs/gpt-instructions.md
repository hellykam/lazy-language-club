# GPT Instructions — Architecture

This document describes the GPT instruction system for Lazy Language Club.

## File Structure

```
backend/docs/                              ← SOURCE FILES (committed)
├── gpt-config.md                          ← Base config for GPT Custom
├── gpt-vocabulary-instructions.md         ← /translateWord instructions
├── gpt-phrase-instructions.md             ← /createPhrase instructions
└── gpt-instructions.md                    ← This file (architecture docs)

frontend/src/lib/gpt/                      ← CODE (uses instructions)
├── vocabularyInstructions.js              ← Exports VOCABULARY_INSTRUCTIONS
└── phraseInstructions.js                  ← Exports PHRASE_INSTRUCTIONS

ignore/                                    ← TEMPORARY (not committed)
├── gpt.md                                 ← Copy for pasting to ChatGPT
├── 1.md                                   ← Copy of vocabulary instructions
└── 2.md                                   ← Copy of phrase instructions
```

## How It Works

1. **GPT Custom Configuration** (ChatGPT)
   - Copy content from `backend/docs/gpt-config.md`
   - Paste into ChatGPT Custom GPT settings
   - This is the base context the GPT always has

2. **Command-Specific Instructions** (Frontend)
   - When user clicks "Process with GPT" in the UI
   - Frontend pastes full instructions into the chat
   - Instructions come from `frontend/src/lib/gpt/*.js`

3. **Keeping in Sync**
   - Source of truth: `backend/docs/gpt-*.md`
   - Frontend files should match the backend docs
   - `ignore/` files are temporary copies for manual testing

## Commands

| Command | Mode | Source File |
|---------|------|-------------|
| `/translateWord` | Direct JSON | `gpt-vocabulary-instructions.md` |
| `/createPhrase` | Conversational | `gpt-phrase-instructions.md` |
| `/tokenize` | Direct JSON | (in base config) |

## Updating Instructions

1. **Edit source files** in `backend/docs/`
2. **Update frontend** files in `frontend/src/lib/gpt/`
3. **Update ChatGPT** with new base config
4. **Test** the changes

## Language Support

17 languages across 6 families:

| Family | Languages |
|--------|-----------|
| Germanic | en, de, nl |
| Romance | es, fr, it, pt-br, ro |
| Slavic | ru, uk, sr |
| Turkic | tr, tt |
| East-Asian | ja, ko |
| Other | ka, eo |
