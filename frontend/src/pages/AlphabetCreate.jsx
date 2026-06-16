import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Box,
  Card,
  CardContent,
  Typography,
  TextField,
  Button,
  Stack,
  Alert,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  CircularProgress,
  Chip,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import api from '../lib/api'
import { ALPHABET_TRANSLATE_INSTRUCTIONS } from '../lib/gpt/alphabetTranslateInstructions'

const DEFAULT_GPT_URL = import.meta.env.VITE_GPT_URL || 'https://chatgpt.com/g/g-6907a1dc32048191889a661cc8b8a223-lazy-language-club-tasks'

const LANGUAGES = [
  { code: 'ja', name: 'Japanese', flag: '🇯🇵' },
  { code: 'ko', name: 'Korean', flag: '🇰🇷' },
  { code: 'ru', name: 'Russian', flag: '🇷🇺' },
  { code: 'uk', name: 'Ukrainian', flag: '🇺🇦' },
  { code: 'sr', name: 'Serbian', flag: '🇷🇸' },
  { code: 'ka', name: 'Georgian', flag: '🇬🇪' },
  { code: 'el', name: 'Greek', flag: '🇬🇷' },
  { code: 'fa', name: 'Persian', flag: '🇮🇷' },
]

export default function AlphabetCreate() {
  const navigate = useNavigate()
  const [mode, setMode] = useState('simple') // 'simple' or 'translations'
  const [language, setLanguage] = useState('ja')
  const [inputText, setInputText] = useState('')
  const [title, setTitle] = useState('')
  const [jsonInput, setJsonInput] = useState('')
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [tokenizeResult, setTokenizeResult] = useState(null)

  // Simple mode: tokenize without translations
  async function handleTokenize() {
    if (!inputText.trim()) {
      setError('Enter text to tokenize')
      return
    }

    setError(null)
    setLoading(true)
    setTokenizeResult(null)

    try {
      const result = await api.tokenizeAlphabetText({
        language_code: language,
        text: inputText.trim(),
        title: title.trim() || undefined,
        save: false,
      })
      setTokenizeResult(result)
      if (!title.trim() && result.title) {
        setTitle(result.title)
      }
    } catch (e) {
      setError(e?.data?.error || e?.message || 'Tokenization failed')
    } finally {
      setLoading(false)
    }
  }

  async function handleSaveSimple() {
    if (!tokenizeResult) {
      setError('Tokenize the text first')
      return
    }

    setError(null)
    setSaving(true)

    try {
      const result = await api.tokenizeAlphabetText({
        language_code: language,
        text: inputText.trim(),
        title: title.trim() || tokenizeResult.title,
        save: true,
      })
      setSuccess('Text created successfully!')
      setTimeout(() => navigate(`/alphabet/${result.text_id}`), 500)
    } catch (e) {
      setError(e?.data?.error || e?.message || 'Failed to save text')
    } finally {
      setSaving(false)
    }
  }

  // Translations mode: use GPT for sentence/word translations
  async function handleProcessWithGPT() {
    if (!inputText.trim()) {
      setError('Enter text first')
      return
    }

    const command = `/translateText ${language}\n\n\`\`\`\n${inputText.trim()}\n\`\`\``
    const fullPrompt = `${ALPHABET_TRANSLATE_INSTRUCTIONS}\n\n${command}`

    try {
      await navigator.clipboard.writeText(fullPrompt)
      setSuccess('Instructions + text copied to clipboard')
    } catch (_e) {
      setError('Failed to copy to clipboard')
      return
    }

    window.open(DEFAULT_GPT_URL, '_blank', 'noopener,noreferrer')
  }

  async function handleSaveWithTranslations() {
    if (!jsonInput.trim()) {
      setError('Paste the JSON from GPT')
      return
    }

    setError(null)
    setSaving(true)

    try {
      let jsonStr = jsonInput.trim()
      const match = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/)
      if (match) {
        jsonStr = match[1].trim()
      }

      const payload = JSON.parse(jsonStr)

      if (!payload.language_code || !payload.sentences || !Array.isArray(payload.sentences)) {
        throw new Error('Invalid JSON: must have language_code and sentences array')
      }

      // Override title if user provided one
      if (title.trim()) {
        payload.title = title.trim()
      }

      const result = await api.processAlphabetTranslations(payload)
      setSuccess(`Text created with ${result.sentence_count} sentences!`)
      setTimeout(() => navigate(`/alphabet/${result.text.id}`), 500)
    } catch (e) {
      if (e instanceof SyntaxError) {
        setError('Invalid JSON format')
      } else {
        setError(e?.data?.error || e?.message || 'Failed to create text')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Box sx={{ maxWidth: 800, mx: 'auto' }}>
      <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 3 }}>
        <Button
          variant="outlined"
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/alphabet')}
        >
          Back
        </Button>
        <Typography variant="h5">Add Alphabet Text</Typography>
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')}>
          {success}
        </Alert>
      )}

      {/* Mode selector */}
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'center' }}>
        <ToggleButtonGroup
          value={mode}
          exclusive
          onChange={(_, v) => v && setMode(v)}
          size="small"
        >
          <ToggleButton value="simple">Simple (tokenize only)</ToggleButton>
          <ToggleButton value="translations">With Translations (GPT)</ToggleButton>
        </ToggleButtonGroup>
      </Box>

      {/* Input */}
      <Card variant="outlined" sx={{ mb: 2 }}>
        <CardContent>
          <Typography variant="subtitle1" fontWeight={500} sx={{ mb: 2 }}>
            1. Enter Text
          </Typography>

          <Stack spacing={2}>
            <FormControl fullWidth size="small">
              <InputLabel>Language</InputLabel>
              <Select
                value={language}
                label="Language"
                onChange={(e) => {
                  setLanguage(e.target.value)
                  setTokenizeResult(null)
                }}
              >
                {LANGUAGES.map((lang) => (
                  <MenuItem key={lang.code} value={lang.code}>
                    {lang.flag} {lang.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              fullWidth
              multiline
              rows={4}
              label="Text in native script"
              placeholder="e.g., 猫が魚を食べます。犬は寝ています。"
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value)
                setTokenizeResult(null)
              }}
            />

            <TextField
              fullWidth
              size="small"
              label="Title (optional)"
              placeholder="e.g., Cat and dog activities"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Stack>
        </CardContent>
      </Card>

      {/* Simple mode */}
      {mode === 'simple' && (
        <>
          <Card variant="outlined" sx={{ mb: 2 }}>
            <CardContent>
              <Typography variant="subtitle1" fontWeight={500} sx={{ mb: 2 }}>
                2. Tokenize
              </Typography>
              <Button
                variant="contained"
                onClick={handleTokenize}
                disabled={!inputText.trim() || loading}
                startIcon={loading && <CircularProgress size={20} />}
              >
                {loading ? 'Tokenizing...' : 'Tokenize'}
              </Button>
            </CardContent>
          </Card>

          {tokenizeResult && (
            <Card variant="outlined" sx={{ mb: 2 }}>
              <CardContent>
                <Typography variant="subtitle1" fontWeight={500} sx={{ mb: 2 }}>
                  3. Preview ({tokenizeResult.token_count} tokens)
                </Typography>

                <Stack spacing={2}>
                  <Box>
                    <Typography variant="caption" color="text.secondary">Native:</Typography>
                    <Typography variant="h6" sx={{ fontFamily: 'serif' }}>
                      {tokenizeResult.native_text}
                    </Typography>
                  </Box>

                  <Box>
                    <Typography variant="caption" color="text.secondary">Romanized:</Typography>
                    <Typography variant="body1">{tokenizeResult.romanized_text}</Typography>
                  </Box>

                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                      Tokens:
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {tokenizeResult.tokens.slice(0, 50).map((token, idx) => (
                        <Chip
                          key={idx}
                          label={token.native === ' ' ? '[ ]' : `${token.native} → ${token.romanized}`}
                          size="small"
                          variant="outlined"
                          sx={{ fontFamily: 'monospace', opacity: token.native === ' ' ? 0.5 : 1 }}
                        />
                      ))}
                      {tokenizeResult.tokens.length > 50 && (
                        <Chip label={`+${tokenizeResult.tokens.length - 50} more`} size="small" />
                      )}
                    </Box>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          )}

          <Button
            variant="contained"
            size="large"
            fullWidth
            onClick={handleSaveSimple}
            disabled={saving || !tokenizeResult}
            startIcon={saving && <CircularProgress size={20} />}
          >
            {saving ? 'Saving...' : 'Save Text (without translations)'}
          </Button>
        </>
      )}

      {/* Translations mode */}
      {mode === 'translations' && (
        <>
          <Card variant="outlined" sx={{ mb: 2 }}>
            <CardContent>
              <Typography variant="subtitle1" fontWeight={500} sx={{ mb: 2 }}>
                2. Get Translations from GPT
              </Typography>
              <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
                <Button
                  variant="contained"
                  onClick={handleProcessWithGPT}
                  startIcon={<ContentCopyIcon />}
                  disabled={!inputText.trim()}
                >
                  Copy & Open GPT
                </Button>
                <Button
                  variant="text"
                  size="small"
                  onClick={() => window.open(DEFAULT_GPT_URL, '_blank', 'noopener,noreferrer')}
                  endIcon={<OpenInNewIcon />}
                >
                  Open GPT
                </Button>
              </Stack>
              <Typography variant="body2" color="text.secondary">
                Copies instructions + text, then paste in GPT. Copy the JSON response back here.
              </Typography>
            </CardContent>
          </Card>

          <Card variant="outlined" sx={{ mb: 2 }}>
            <CardContent>
              <Typography variant="subtitle1" fontWeight={500} sx={{ mb: 2 }}>
                3. Paste GPT Response
              </Typography>
              <TextField
                fullWidth
                multiline
                rows={10}
                label="JSON from GPT"
                placeholder='Paste the JSON response here...'
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                sx={{ fontFamily: 'monospace', '& textarea': { fontFamily: 'monospace' } }}
              />
            </CardContent>
          </Card>

          <Button
            variant="contained"
            size="large"
            fullWidth
            onClick={handleSaveWithTranslations}
            disabled={saving || !jsonInput.trim()}
            startIcon={saving && <CircularProgress size={20} />}
          >
            {saving ? 'Processing...' : 'Save with Translations'}
          </Button>
        </>
      )}
    </Box>
  )
}
