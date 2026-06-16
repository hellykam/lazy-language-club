import React, { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../lib/api'
import {
  Typography,
  TextField,
  Button,
  Card,
  CardContent,
  Stack,
  Alert,
  Snackbar,
  Paper,
  Box,
} from '@mui/material'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import { PHRASE_INSTRUCTIONS } from '../lib/gpt/phraseInstructions'

const DEFAULT_GPT_URL = import.meta.env.VITE_GPT_URL || 'https://chatgpt.com/g/g-6907a1dc32048191889a661cc8b8a223-lazy-language-club-tasks'

export default function PhraseWizard() {
  const navigate = useNavigate()
  const [phrase, setPhrase] = useState('')
  const [jsonText, setJsonText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [step, setStep] = useState(1)

  const command = useMemo(() => `/createPhrase ${phrase || ''}`.trim(), [phrase])

  async function handleProcessWithGPT() {
    if (!phrase.trim()) {
      setError('Please enter a phrase first!')
      return
    }
    try {
      // Copy instructions + command to clipboard
      const fullPrompt = `${PHRASE_INSTRUCTIONS}\n\n${command}`
      await navigator.clipboard.writeText(fullPrompt)
      setSuccessMessage('Instructions + command copied to clipboard')
    } catch (_e) {
      setError('Failed to copy to clipboard. Copy it manually below.')
    }
    window.open(DEFAULT_GPT_URL, '_blank', 'noopener,noreferrer')
    setTimeout(() => setStep(2), 300)
  }

  // Helper function to parse single JSON or multiple JSONs
  function parseMultipleJSONs(text) {
    // First try to parse as-is (handles single object or array)
    try {
      return JSON.parse(text)
    } catch (firstError) {
      // Try to detect multiple objects separated by whitespace
      const cleaned = text.trim()
      const objects = []
      let depth = 0
      let currentObj = ''

      for (let i = 0; i < cleaned.length; i++) {
        const char = cleaned[i]
        currentObj += char

        if (char === '{') depth++
        else if (char === '}') {
          depth--
          if (depth === 0) {
            // End of an object
            try {
              objects.push(JSON.parse(currentObj.trim()))
              currentObj = ''
            } catch (e) {
              // Continue accumulating
            }
          }
        }
      }

      if (objects.length > 1) {
        return objects
      }

      // If we couldn't parse multiple, throw the original error
      throw firstError
    }
  }

  async function handleProcessJSON() {
    if (!jsonText.trim()) {
      setError('Please paste JSON first')
      return
    }

    setBusy(true)
    setError('')

    try {
      // Parse JSON to validate (handles single or multiple)
      const data = parseMultipleJSONs(jsonText)

      // Send to backend
      const result = await api.processPhraseJSON(data)

      const isMultiple = Array.isArray(data)
      setSuccessMessage(
        isMultiple
          ? `✓ Merged ${data.length} JSON objects! Created ${result.created_count || 0} phrases across languages!`
          : `✓ Created ${result.created_count || 0} phrases across languages!`
      )

      // Clear form after 2 seconds
      setTimeout(() => {
        setPhrase('')
        setJsonText('')
        setStep(1)
        setSuccessMessage('')
      }, 2000)
    } catch (err) {
      console.error('Error processing JSON:', err)
      if (err instanceof SyntaxError) {
        setError('Invalid JSON format. Paste either a single JSON object or multiple JSON objects separated by whitespace.')
      } else {
        setError(err.data?.error || err.message || 'Failed to process JSON')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Box sx={{ maxWidth: 900, mx: 'auto', py: 3 }}>
      <Typography variant="h4" gutterBottom>
        Phrase Wizard
      </Typography>
      <Typography variant="body1" color="text.secondary" paragraph>
        Create interactive phrase templates with vocabulary slots across 16 languages.
      </Typography>

      {/* Step 1 */}
      <div className={`step step-1 ${step === 1 ? 'active' : ''}`} style={{ display: step === 1 ? 'block' : 'none' }}>
        <Card variant="outlined">
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="h6">Enter a phrase to translate</Typography>
              <TextField
                label="Phrase"
                placeholder="e.g., I want pizza"
                value={phrase}
                onChange={e => setPhrase(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleProcessWithGPT()
                  }
                }}
                fullWidth
                autoFocus
                multiline
                rows={2}
                helperText="Enter an example phrase in English"
              />
              <Stack direction="row" spacing={1}>
                <Button onClick={handleProcessWithGPT} startIcon={<ContentCopyIcon />}>
                  Process with ChatGPT
                </Button>
                <Button variant="text" size="small" onClick={() => window.open(DEFAULT_GPT_URL, '_blank', 'noopener,noreferrer')} endIcon={<OpenInNewIcon />}>
                  Open GPT
                </Button>
              </Stack>
              <Typography variant="body2" color="text.secondary">
                Clicking the button copies GPT instructions + command and opens ChatGPT in a new tab.
              </Typography>
              <Paper variant="outlined" sx={{ p: 2, bgcolor: 'background.default' }}>
                <Typography variant="subtitle2" gutterBottom>
                  What gets copied
                </Typography>
                <Stack spacing={1}>
                  <Typography variant="caption" color="text.secondary">
                    1. Full GPT instructions ({Math.round(PHRASE_INSTRUCTIONS.length / 1000)}KB of context)
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    2. Command: <code>{command}</code>
                  </Typography>
                </Stack>
              </Paper>
            </Stack>
          </CardContent>
        </Card>
      </div>

      {/* Step 2 */}
      <div className={`step step-2 ${step === 2 ? 'active' : ''}`} style={{ display: step === 2 ? 'block' : 'none', marginTop: 16 }}>
        <Card variant="outlined">
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="h6">Paste the JSON response from ChatGPT</Typography>
              <Typography variant="body2" color="text.secondary">
                You can paste a single JSON object or multiple JSON objects separated by whitespace (useful for linguistic families).
              </Typography>
              <TextField
                placeholder="Paste the JSON response here..."
                multiline
                minRows={10}
                value={jsonText}
                onChange={e => setJsonText(e.target.value)}
                fullWidth
              />
              <Stack direction="row" spacing={2}>
                <Button variant="contained" onClick={handleProcessJSON} disabled={busy || !jsonText.trim()}>
                  {busy ? 'Processing...' : 'Create Phrases'}
                </Button>
                <Button variant="outlined" onClick={() => setStep(1)}>
                  Back
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      </div>

      {/* Snackbars */}
      <Snackbar
        open={!!error}
        autoHideDuration={6000}
        onClose={() => setError('')}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert onClose={() => setError('')} severity="error" sx={{ width: '100%' }}>
          {error}
        </Alert>
      </Snackbar>

      <Snackbar
        open={!!successMessage}
        autoHideDuration={4000}
        onClose={() => setSuccessMessage('')}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert onClose={() => setSuccessMessage('')} severity="success" sx={{ width: '100%' }}>
          {successMessage}
        </Alert>
      </Snackbar>
    </Box>
  )
}
