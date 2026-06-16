import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import api, { absoluteUrl } from '../lib/api'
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
  Chip,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  IconButton,
  Box,
  Divider,
  Tooltip,
  Switch,
  FormControlLabel,
  Autocomplete,
} from '@mui/material'
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh'
import EditIcon from '@mui/icons-material/Edit'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import DeleteIcon from '@mui/icons-material/Delete'
// Removed download button per request
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import { DataGrid, GridToolbar } from '@mui/x-data-grid'
import Picker from '@emoji-mart/react'
import emojiData from '@emoji-mart/data'
import { canSpeak, speak } from '../lib/tts'
import { VOCABULARY_INSTRUCTIONS } from '../lib/gpt/vocabularyInstructions'

const DEFAULT_GPT_URL = import.meta.env.VITE_GPT_URL || 'https://chatgpt.com/g/g-6907a1dc32048191889a661cc8b8a223-lazy-language-club-tasks'

export default function WordWizard() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [word, setWord] = useState('')
  const [jsonText, setJsonText] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [step, setStep] = useState(1)
  const [successMessage, setSuccessMessage] = useState('')
  const [emojiDialogOpen, setEmojiDialogOpen] = useState(false)
  const [emojiInput, setEmojiInput] = useState('')
  const [savingEmojis, setSavingEmojis] = useState(false)
  // Recording state
  const [recordTargetId, setRecordTargetId] = useState(null)
  const [recording, setRecording] = useState(false)
  const [recordSeconds, setRecordSeconds] = useState(0)
  const [recordError, setRecordError] = useState('')
  const mediaRecorderRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const chunksRef = useRef([])
  const uploadOnStopRef = useRef(false)
  const timerRef = useRef(null)
  // Variant creation dialog
  const [variantOpen, setVariantOpen] = useState(false)
  const [variantBase, setVariantBase] = useState(null)
  const [variantText, setVariantText] = useState('')
  const [variantFeaturesText, setVariantFeaturesText] = useState('')
  const [variantError, setVariantError] = useState('')
  const [groupByLemma, setGroupByLemma] = useState(true)
  // Delete confirmation dialog
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  // Tags
  const [availableTags, setAvailableTags] = useState([])
  const [groupTags, setGroupTags] = useState([])
  const [savingTags, setSavingTags] = useState(false)
  // Word exists warning
  const [wordExistsOpen, setWordExistsOpen] = useState(false)
  const [existingGroup, setExistingGroup] = useState(null)

  const featuresShort = React.useCallback((f) => {
    try {
      if (!f) return ''
      const obj = typeof f === 'string' ? JSON.parse(f) : f
      if (!obj || typeof obj !== 'object') return ''
      const pick = []
      const pushIf = (k) => { if (obj[k]) pick.push(`${k}=${obj[k]}`) }
      ;['Gender','Number','Case','Person','Tense','VerbForm'].forEach(pushIf)
      return pick.slice(0, 2).join(', ')
    } catch (_) { return '' }
  }, [])

  const groupedRows = React.useMemo(() => {
    if (!groupByLemma || !result?.translations?.length) return []
    const map = new Map()
    for (const t of result.translations) {
      const key = [t.language, t.lemma || t.text || '', t.pos || '-'].join('|')
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          language: t.language,
          language_display: t.language_name ? `${t.language_name} (${t.language})` : t.language,
          lemma: t.lemma || t.text || '',
          pos: t.pos || '-',
          forms: [],
        })
      }
      const g = map.get(key)
      g.forms.push({
        id: t.id,
        text: t.text,
        features: t.features,
        effective_audio_url: t.effective_audio_url || t.audio_url,
        audio_status: t.audio_status,
        audio_source: t.audio_source,
        romanization: t.romanization,
        ipa: t.ipa,
      })
    }
    const arr = Array.from(map.values())
    arr.forEach(g => { g.count = g.forms?.length || 0 })
    return arr
  }, [groupByLemma, result])

  // Split emojis into grapheme clusters to avoid breaking multi-codepoint emojis
  const splitGraphemes = React.useCallback((s) => {
    try {
      if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
        return Array.from(seg.segment(s), x => x.segment)
      }
    } catch (_) { /* fallback below */ }
    // Fallback: code point split (handles surrogate pairs)
    return Array.from(s)
  }, [])

  const EMOJI_CATEGORIES = React.useMemo(() => ([
    { name: 'Faces', items: splitGraphemes('😀😁😂🤣😊😇🙂😉😍😘😜🤪🤩🥳🤔😴🤓🥲😭😡🤗') },
    { name: 'Gestures', items: splitGraphemes('👍👎👌🤌👏🙏🤝👋✌️🤞🤟🫶') },
    { name: 'Objects', items: splitGraphemes('🎧🎵🎶📚📝✏️🖊️💡🔊🔔⏰📦🧩🧠') },
    { name: 'Animals', items: splitGraphemes('🐶🐱🐭🐹🐰🦊🐻🐼🐨🐯🦁🐮🐷') },
    { name: 'Food', items: splitGraphemes('🍎🍊🍋🍌🍉🍇🍓🍒🍑🥭🍍🥝🍅🥕🍞🍫☕️') },
    { name: 'Symbols', items: splitGraphemes('❤️🧡💛💚💙💜🖤🤍⭐️✨🔥🎯✅❌❗️❓') },
  ]), [splitGraphemes])

  const command = useMemo(() => `/translateWord ${word || ''}`.trim(), [word])

  async function handleProcessWithGPT() {
    if (!word.trim()) {
      setError('Please enter a word first!')
      return
    }

    // Check if word already exists
    try {
      setBusy(true)
      const checkResult = await api.checkWordExists(word.trim())
      if (checkResult.exists) {
        // Word exists, show warning dialog
        setExistingGroup(checkResult)
        setWordExistsOpen(true)
        setBusy(false)
        return
      }
    } catch (e) {
      console.error('Failed to check if word exists:', e)
      // Continue anyway if check fails
    } finally {
      setBusy(false)
    }

    // Word doesn't exist, proceed with GPT
    proceedWithGPT()
  }

  function proceedWithGPT() {
    // Copy instructions + command to clipboard
    ;(async () => {
      try {
        const fullPrompt = `${VOCABULARY_INSTRUCTIONS}\n\n${command}`
        await navigator.clipboard.writeText(fullPrompt)
        setSuccessMessage('Instructions + command copied to clipboard')
      } catch (_e) {
        setError('Failed to copy to clipboard. Copy it manually below.')
      }
      window.open(DEFAULT_GPT_URL, '_blank', 'noopener,noreferrer')
      setTimeout(() => setStep(2), 300)
    })()
  }

  function viewExistingGroup() {
    if (!existingGroup?.group_id) return
    setWordExistsOpen(false)
    // Navigate to the existing group
    navigate(`/notebooks?group=${existingGroup.group_id}`)
  }

  // Load available tags on mount
  useEffect(() => {
    ;(async () => {
      try {
        const tagsResp = await api.listTags()
        console.log('Tags response:', tagsResp)
        const tags = tagsResp.results || tagsResp || []
        setAvailableTags(tags.map(t => t.name || t))
      } catch (e) {
        console.error('Failed to load tags:', e)
      }
    })()
  }, [])

  // Support /notebooks?group=<group_id> preloading
  useEffect(() => {
    const groupId = searchParams.get('group')
    if (!groupId) return
    ;(async () => {
      try {
        const groupData = await api.getGroup(groupId)
        if (groupData) {
          // Transform group data to match the expected result structure
          const entries = groupData.entries || []
          setResult({
            message: `Group loaded successfully!`,
            group_id: groupData.group_id,
            emojis: groupData.emojis || '',
            translations: entries.flatMap(entry =>
              (entry.forms || []).map(form => ({
                id: form.id,
                language: entry.language,
                language_name: entry.language_display || entry.language,
                text: form.text,
                lemma: entry.lemma,
                pos: entry.pos,
                features: form.features,
                romanization: form.romanization,
                ipa: form.ipa,
                cyrillic: form.cyrillic,
                audio_url: form.audio_url,
                effective_audio_url: form.effective_audio_url,
                audio_status: form.audio_status,
                audio_source: form.audio_source,
              }))
            ),
          })
          // Load group tags
          setGroupTags(groupData.tags || [])
          setError(null)
          setSuccessMessage(`Group loaded successfully!`)
          setStep(3)
        }
      } catch (_e) {}
    })()
  }, [searchParams])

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

  async function handleProcessJson() {
    setBusy(true)
    setError(null)
    try {
      let payload
      try {
        payload = parseMultipleJSONs(jsonText)
      } catch (_e) {
        setError('Invalid JSON format. Paste either a single JSON object or multiple JSON objects separated by whitespace.')
        setBusy(false)
        return
      }

      // Call the new createGroup API
      const groupData = await api.createGroup(payload)

      // Transform the response to match the expected result structure
      const entries = groupData.entries || []
      setResult({
        message: `Successfully created group with ${entries.length} entries!`,
        group_id: groupData.group_id,
        emojis: groupData.emojis || '',
        translations: entries.flatMap(entry =>
          (entry.forms || []).map(form => ({
            id: form.id,
            language: entry.language,
            language_name: entry.language_display || entry.language,
            text: form.text,
            lemma: entry.lemma,
            pos: entry.pos,
            features: form.features,
            romanization: form.romanization,
            ipa: form.ipa,
            cyrillic: form.cyrillic,
            audio_url: form.audio_url,
            effective_audio_url: form.effective_audio_url,
            audio_status: form.audio_status,
            audio_source: form.audio_source,
          }))
        ),
      })
      const formsCount = entries.reduce((sum, e) => sum + (e.forms?.length || 0), 0)
      const isMultiple = Array.isArray(payload)
      setSuccessMessage(
        isMultiple
          ? `Successfully merged ${payload.length} JSON objects into group with ${entries.length} entries and ${formsCount} forms!`
          : `Successfully created group with ${entries.length} entries and ${formsCount} forms!`
      )
      setStep(3)
    } catch (e) {
      setError(e?.data || e?.message || 'Error')
    } finally {
      setBusy(false)
    }
  }

  function startOver() {
    setWord('')
    setJsonText('')
    setResult(null)
    setError(null)
    setSuccessMessage('')
    setStep(1)
  }

  async function handleDeleteEntry() {
    if (!result?.group_id) return
    try {
      setBusy(true)
      setError(null)
      await api.deleteGroup(result.group_id)
      setDeleteConfirmOpen(false)
      // Navigate to entries page to show updated list
      navigate('/', { state: { message: 'Group deleted successfully' } })
    } catch (e) {
      setError(e?.data?.error || e?.message || 'Failed to delete group')
      setDeleteConfirmOpen(false)
    } finally {
      setBusy(false)
    }
  }

  function openEmojiDialog() {
    if (!result?.group_id) return
    setEmojiInput(result?.emojis || '')
    setEmojiDialogOpen(true)
  }

  async function saveEmojis() {
    if (!result?.group_id) return
    try {
      setSavingEmojis(true)
      await api.updateGroup(result.group_id, { emojis: emojiInput })
      setResult(prev => (prev ? { ...prev, emojis: emojiInput } : prev))
      setEmojiDialogOpen(false)
      setSuccessMessage('Emojis updated')
    } catch (_e) {
      setError('Failed to update emojis')
    } finally {
      setSavingEmojis(false)
    }
  }

  async function saveTags(newTags) {
    if (!result?.group_id) return
    try {
      setSavingTags(true)
      await api.updateGroup(result.group_id, { tags: newTags })
      setGroupTags(newTags)
      setSuccessMessage('Tags updated')
    } catch (_e) {
      setError('Failed to update tags')
    } finally {
      setSavingTags(false)
    }
  }

  async function generateAllAudio() {
    if (!result?.translations?.length || !result?.group_id) return
    try {
      setBusy(true)
      // Generate audio for all forms
      for (const t of result.translations) {
        if (t.id) {
          await api.generateFormAudio(t.id)
        }
      }
      // Refresh the group data
      const groupData = await api.getGroup(result.group_id)
      const entries = groupData.entries || []
      setResult(prev => ({
        ...prev,
        translations: entries.flatMap(entry =>
          (entry.forms || []).map(form => ({
            id: form.id,
            language: entry.language,
            language_name: entry.language_display || entry.language,
            text: form.text,
            lemma: entry.lemma,
            pos: entry.pos,
            features: form.features,
            romanization: form.romanization,
            ipa: form.ipa,
            cyrillic: form.cyrillic,
            audio_url: form.audio_url,
            effective_audio_url: form.effective_audio_url,
            audio_status: form.audio_status,
            audio_source: form.audio_source,
          }))
        ),
      }))
    } catch (_e) {
      setError('Failed to generate audio')
    } finally {
      setBusy(false)
    }
  }

  // Download removed

  function openRecordFor(translationId) {
    setRecordError('')
    setRecordSeconds(0)
    setRecordTargetId(translationId)
  }

  function cleanupRecording() {
    try { if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null } } catch (_) {}
    try { mediaRecorderRef.current = null } catch (_) {}
    try {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(t => t.stop())
        mediaStreamRef.current = null
      }
    } catch (_) {}
    chunksRef.current = []
    setRecording(false)
  }

  async function startRecording() {
    try {
      setRecordError('')
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream
      const preferredTypes = ['audio/ogg', 'audio/webm']
      const mimeType = preferredTypes.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || ''
      const mr = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      mediaRecorderRef.current = mr
      chunksRef.current = []
      mr.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunksRef.current.push(e.data) }
      mr.onstop = async () => {
        try {
          const blobType = mr.mimeType || 'audio/ogg'
          const blob = new Blob(chunksRef.current, { type: blobType })
          if (uploadOnStopRef.current && recordTargetId && result?.group_id) {
            setBusy(true)
            const file = new File([blob], 'recording.ogg', { type: blob.type })
            await api.uploadFormAudio(recordTargetId, file, { source: 'recorded' })
            // Refresh the group data
            const groupData = await api.getGroup(result.group_id)
            const entries = groupData.entries || []
            setResult(prev => ({
              ...prev,
              translations: entries.flatMap(entry =>
                (entry.forms || []).map(form => ({
                  id: form.id,
                  language: entry.language,
                  language_name: entry.language_display || entry.language,
                  text: form.text,
                  lemma: entry.lemma,
                  pos: entry.pos,
                  features: form.features,
                  romanization: form.romanization,
                  ipa: form.ipa,
                  cyrillic: form.cyrillic,
                  audio_url: form.audio_url,
                  effective_audio_url: form.effective_audio_url,
                  audio_status: form.audio_status,
                  audio_source: form.audio_source,
                }))
              ),
            }))
            setSuccessMessage('Audio recorded')
          }
        } catch (err) {
          setError(err?.data || err?.message || 'Recording failed')
        } finally {
          setBusy(false)
          setRecordTargetId(null)
          cleanupRecording()
        }
      }
      mr.start()
      setRecording(true)
      setRecordSeconds(0)
      timerRef.current = setInterval(() => setRecordSeconds(prev => prev + 1), 1000)
    } catch (err) {
      setRecordError('Microphone access denied or unavailable')
      cleanupRecording()
    }
  }

  function stopRecordingAndSave() {
    uploadOnStopRef.current = true
    try { if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') mediaRecorderRef.current.stop() } catch (_) {}
    try { if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null } } catch (_) {}
  }

  function cancelRecording() {
    uploadOnStopRef.current = false
    try { if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') mediaRecorderRef.current.stop() } catch (_) {}
    cleanupRecording()
    setRecordTargetId(null)
  }

  return (
    <section style={{ maxWidth: 1100, margin: '0 auto' }}>
      <Typography variant="h4" sx={{ mb: 2, fontWeight: 700 }}>
        Word Wizard
      </Typography>

      {/* Step 1 */}
      <div className={`step step-1 ${step === 1 ? 'active' : ''}`} style={{ display: step === 1 ? 'block' : 'none', marginTop: 16 }}>
        <Card variant="outlined">
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="h6">What word would you like to add?</Typography>
              <TextField
                value={word}
                onChange={e => setWord(e.target.value)}
                placeholder="Enter a word (e.g., apple)"
                autoFocus
                label="Word"
                sx={{ maxWidth: 420 }}
                autoComplete="off"
                name="llc_word"
                spellCheck={false}
              />
              <Stack direction="row" spacing={1}>
                <Button loading={false} onClick={handleProcessWithGPT} startIcon={<ContentCopyIcon />}>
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
                    1. Full GPT instructions ({Math.round(VOCABULARY_INSTRUCTIONS.length / 1000)}KB of context)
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
                minRows={10}
                value={jsonText}
                onChange={e => setJsonText(e.target.value)}
                multiline
                fullWidth
                InputProps={{ sx: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, monospace' } }}
                autoComplete="off"
                name="llc_json"
                spellCheck={false}
              />
              <Stack direction="row" spacing={1}>
                <Button loading={busy} disabled={!jsonText.trim()} onClick={handleProcessJson}>
                  Process JSON
                </Button>
                <Button variant="text" onClick={() => setStep(1)}>Back</Button>
              </Stack>
              {error && <Alert severity="error">{typeof error === 'string' ? error : JSON.stringify(error)}</Alert>}
            </Stack>
          </CardContent>
        </Card>
      </div>

      {/* Step 3 */}
      <div className={`step step-3 ${step === 3 ? 'active' : ''}`} style={{ display: step === 3 ? 'block' : 'none', marginTop: 16 }}>
        <Typography variant="h6" sx={{ mb: 1 }}>Translation Results</Typography>
        {successMessage && <Alert severity="success" sx={{ mb: 2 }}>{successMessage}</Alert>}
        {result && (
          <Card variant="outlined">
            <CardContent>
              <Stack spacing={2}>
                <Stack direction="row" alignItems="center" spacing={1}>
                  <Typography variant="subtitle1" fontWeight={600}>Word Emojis</Typography>
                  <Typography variant="body2" color="text.secondary">(click to edit)</Typography>
                  <Button size="small" variant="outlined" startIcon={<EditIcon />} onClick={openEmojiDialog}>
                    Picker
                  </Button>
                </Stack>
                <Paper variant="outlined" onClick={openEmojiDialog} sx={{ minHeight: 40, display: 'flex', alignItems: 'center', px: 1.5, cursor: 'pointer', borderStyle: 'dashed' }}>
                  <Typography>{result.emojis || 'Click to add emojis! 😊'}</Typography>
                </Paper>

                <Divider sx={{ my: 1 }} />

                <Stack direction="row" alignItems="center" spacing={1}>
                  <Typography variant="subtitle1" fontWeight={600}>Tags</Typography>
                  <Typography variant="body2" color="text.secondary">(for filtering in phrases)</Typography>
                </Stack>
                <Autocomplete
                  multiple
                  options={availableTags}
                  value={groupTags}
                  onChange={(_, newValue) => saveTags(newValue)}
                  disabled={savingTags}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      variant="outlined"
                      size="small"
                      placeholder={groupTags.length === 0 ? "Select tags..." : ""}
                      helperText="Manage tags in Django admin"
                    />
                  )}
                  sx={{ maxWidth: 500 }}
                />

                {groupByLemma && Array.isArray(groupedRows) && groupedRows.length > 0 && (
                  <Paper variant="outlined" sx={{ width: '100%', height: 560 }}>
                    <DataGrid
                      rows={groupedRows}
                      columns={[
                        { field: 'language_display', headerName: 'Language', flex: 1, minWidth: 160 },
                        { field: 'lemma', headerName: 'Lemma', flex: 1.2, minWidth: 160 },
                        { field: 'pos', headerName: 'POS', width: 110 },
                        {
                          field: 'forms', headerName: 'Forms', flex: 2, minWidth: 320, sortable: false, filterable: false,
                          renderCell: (params) => (
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                              {params.row.forms.map((f, idx) => {
                                const canDevice = !f.effective_audio_url && canSpeak(params.row.language)
                                return (
                                  <Stack key={`${f.id}-${idx}`} direction="row" spacing={0.5} alignItems="center">
                                    <Chip
                                      label={`${f.text}${featuresShort(f.features) ? ' • ' + featuresShort(f.features) : ''}`}
                                      variant="outlined"
                                      size="small"
                                      onClick={async () => {
                                        if (f.effective_audio_url) {
                                          try { new Audio(absoluteUrl(f.effective_audio_url)).play() } catch (e) { console.error('Audio play failed', e) }
                                        } else if (canDevice) {
                                          try { await speak(f.text, params.row.language) } catch (e) { console.error('Device TTS failed', e) }
                                        }
                                      }}
                                    />
                                    {!f.effective_audio_url && !canDevice && (
                                      <Button size="small" variant="outlined" onClick={async () => {
                                        if (!result?.group_id) return
                                        try {
                                          await api.generateFormAudio(f.id)
                                          const groupData = await api.getGroup(result.group_id)
                                          const entries = groupData.entries || []
                                          setResult(prev => ({
                                            ...prev,
                                            translations: entries.flatMap(entry =>
                                              (entry.forms || []).map(form => ({
                                                id: form.id,
                                                language: entry.language,
                                                language_name: entry.language_display || entry.language,
                                                text: form.text,
                                                lemma: entry.lemma,
                                                pos: entry.pos,
                                                features: form.features,
                                                romanization: form.romanization,
                                                ipa: form.ipa,
                                                cyrillic: form.cyrillic,
                                                audio_url: form.audio_url,
                                                effective_audio_url: form.effective_audio_url,
                                                audio_status: form.audio_status,
                                                audio_source: form.audio_source,
                                              }))
                                            ),
                                          }))
                                        } catch (e) { setError(e?.data?.error || 'Failed generating audio') }
                                      }}>Google TTS</Button>
                                    )}
                                  </Stack>
                                )
                              })}
                            </Box>
                          )
                        },
                        { field: 'count', headerName: '#', width: 70 },
                      ]}
                      density="compact"
                      disableRowSelectionOnClick
                      slots={{ toolbar: GridToolbar }}
                    />
                  </Paper>
                )}

                {!groupByLemma && Array.isArray(result.translations) && result.translations.length > 0 && (
                  <Paper variant="outlined" sx={{ width: '100%', height: 520 }}>
                    <DataGrid
                      rows={result.translations.map((t, idx) => ({
                        id: t.id ?? idx,
                        language_display: t.language_name ? `${t.language_name} (${t.language})` : t.language,
                        language: t.language,
                        text: t.text,
                        pos: t.pos || '-',
                        features_display: (() => {
                          try {
                            if (!t.features) return '-'
                            const obj = typeof t.features === 'string' ? JSON.parse(t.features) : t.features
                            if (!obj || typeof obj !== 'object') return '-'
                            const entries = Array.isArray(obj) ? obj : Object.entries(obj)
                            if (!entries || entries.length === 0) return '-'
                            if (Array.isArray(entries)) {
                              if (entries.length > 0 && Array.isArray(entries[0])) {
                                return entries.map(([k, v]) => `${k}=${v}`).join(', ')
                              }
                              return entries.join(', ')
                            }
                            return '-'
                          } catch (_) { return '-' }
                        })(),
                        romanization: t.romanization || '-',
                        cyrillic: t.cyrillic || '-',
                        ipa: t.ipa || '-',
                        gender: t.gender || '-',
                        audio_status: t.audio_status,
                        audio_source: t.audio_source,
                        display_source: (t.audio_status === 'ready' && (t.effective_audio_url || t.audio_url)) ? (t.audio_source || '-') : '-',
                        effective_audio_url: t.effective_audio_url || t.audio_url,
                        raw: t,
                      }))}
                      columns={[
                        { field: 'language_display', headerName: 'Language', flex: 1, minWidth: 160 },
                        { field: 'text', headerName: 'Text', flex: 1.2, minWidth: 180 },
                        { field: 'pos', headerName: 'POS', width: 100 },
                        { field: 'features_display', headerName: 'Features', flex: 1.2, minWidth: 200 },
                        { field: 'romanization', headerName: 'Romanization', flex: 1, minWidth: 140 },
                        { field: 'cyrillic', headerName: 'Cyrillic', flex: 0.8, minWidth: 120 },
                        { field: 'ipa', headerName: 'IPA', flex: 0.8, minWidth: 120 },
                        { field: 'gender', headerName: 'Gender', width: 110 },
                        { field: 'display_source', headerName: 'Source', width: 110 },
                        {
                          field: 'play',
                          headerName: 'Play',
                          width: 100,
                          sortable: false,
                          filterable: false,
                          renderCell: (params) => {
                            const hasAudio = !!params.row.effective_audio_url
                            const langCode = params.row.language || params.row.raw?.language
                            const canTTS = !hasAudio && canSpeak(langCode)
                            const tooltip = hasAudio ? 'Play audio' : (canTTS ? 'Play (device TTS)' : 'No audio (TTS unavailable)')
                            return (
                              <Tooltip title={tooltip}>
                                <span>
                                  <IconButton size="small" disabled={!hasAudio && !canTTS} onClick={async () => {
                                    const url = params.row.effective_audio_url
                                    if (url) {
                                      try { new Audio(absoluteUrl(url)).play() } catch (e) { console.error('Audio play failed', e) }
                                      return
                                    }
                                    try { await speak(params.row.text, langCode) } catch (e) { console.error('Device TTS failed', e) }
                                  }}>
                                    <PlayArrowIcon fontSize="small" />
                                  </IconButton>
                                </span>
                              </Tooltip>
                            )
                          },
                        },
                        {
                          field: 'audio',
                          headerName: 'Audio',
                          width: 220,
                          sortable: false,
                          filterable: false,
                          renderCell: (params) => (
                            <Stack direction="row" spacing={1}>
                              {(() => {
                                const src = params.row.raw.audio_source
                                const hasReady = params.row.audio_status === 'ready' && !!params.row.effective_audio_url
                                const shouldShowGenerate = !hasReady || src !== 'tts'
                                if (!shouldShowGenerate) return null
                                const title = hasReady && src !== 'tts' ? 'Replace with TTS' : 'Generate TTS'
                                return (
                                  <Tooltip title={title}>
                                    <span>
                                      <IconButton size="small" color="primary"
                                        onClick={async () => {
                                          if (!result?.group_id) return
                                          if (hasReady && src !== 'tts') {
                                            const ok = window.confirm('This will replace the current recording with TTS. Proceed?')
                                            if (!ok) return
                                          }
                                          try {
                                            await api.generateFormAudio(params.row.raw.id)
                                            const groupData = await api.getGroup(result.group_id)
                                            const entries = groupData.entries || []
                                            setResult(prev => ({
                                              ...prev,
                                              translations: entries.flatMap(entry =>
                                                (entry.forms || []).map(form => ({
                                                  id: form.id,
                                                  language: entry.language,
                                                  language_name: entry.language_display || entry.language,
                                                  text: form.text,
                                                  lemma: entry.lemma,
                                                  pos: entry.pos,
                                                  features: form.features,
                                                  romanization: form.romanization,
                                                  ipa: form.ipa,
                                                  cyrillic: form.cyrillic,
                                                  audio_url: form.audio_url,
                                                  effective_audio_url: form.effective_audio_url,
                                                  audio_status: form.audio_status,
                                                  audio_source: form.audio_source,
                                                }))
                                              ),
                                            }))
                                          } catch (e) {
                                            setError(e?.data?.error || 'Failed generating audio')
                                          }
                                        }}
                                      >
                                        <AutoFixHighIcon fontSize="small" />
                                      </IconButton>
                                    </span>
                                  </Tooltip>
                                )
                              })()}
                              <Tooltip title="Record audio">
                                <span>
                                  <IconButton size="small" onClick={() => openRecordFor(params.row.raw.id)}>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                                      <path d="M12 14a3 3 0 0 0 3-3V7a3 3 0 1 0-6 0v4a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 14 0h-2zM11 19.93V22h2v-2.07A8.001 8.001 0 0 0 20 12h-2a6 6 0 1 1-12 0H4a8.001 8.001 0 0 0 7 7.93z" />
                                    </svg>
                                  </IconButton>
                                </span>
                              </Tooltip>
                              {(() => {
                                const hasAudio = !!params.row.effective_audio_url
                                const langCode = params.row.language || params.row.raw?.language
                                const canTTS = canSpeak(langCode)
                                if (hasAudio || canTTS) return null
                                return (
                                  <Button size="small" variant="outlined" onClick={async () => {
                                    if (!result?.group_id) return
                                    try {
                                      const id = params.row.raw.id
                                      await api.generateFormAudio(id)
                                      const groupData = await api.getGroup(result.group_id)
                                      const entries = groupData.entries || []
                                      setResult(prev => ({
                                        ...prev,
                                        translations: entries.flatMap(entry =>
                                          (entry.forms || []).map(form => ({
                                            id: form.id,
                                            language: entry.language,
                                            language_name: entry.language_display || entry.language,
                                            text: form.text,
                                            lemma: entry.lemma,
                                            pos: entry.pos,
                                            features: form.features,
                                            romanization: form.romanization,
                                            ipa: form.ipa,
                                            cyrillic: form.cyrillic,
                                            audio_url: form.audio_url,
                                            effective_audio_url: form.effective_audio_url,
                                            audio_status: form.audio_status,
                                            audio_source: form.audio_source,
                                          }))
                                        ),
                                      }))
                                    } catch (e) {
                                      setError(e?.data?.error || 'Failed generating audio')
                                    }
                                  }}>Download (Google TTS)</Button>
                                )
                              })()}
                              {/* TODO: Add form functionality needs backend API endpoint to create Forms for existing Entries */}
                              {/* <Button size="small" variant="outlined" title="Create a new translation (form) for this entry and language" onClick={() => {
                                const base = params.row.raw
                                setVariantBase(base)
                                setVariantText(base.text || '')
                                setVariantFeaturesText(() => {
                                  try {
                                    const f = base.features
                                    if (!f) return ''
                                    return typeof f === 'string' ? f : JSON.stringify(f)
                                  } catch { return '' }
                                })
                                setVariantError('')
                                setVariantOpen(true)
                              }}>Add form</Button> */}
                            </Stack>
                          ),
                        },
                        { field: 'audio_status', headerName: 'Status', width: 120 },
                      ]}
                      density="compact"
                      disableRowSelectionOnClick
                      slots={{ toolbar: GridToolbar }}
                    />
                  </Paper>
                )}

                <Stack direction="row" spacing={1} alignItems="center">
                  <FormControlLabel control={<Switch checked={groupByLemma} onChange={(_, v) => setGroupByLemma(v)} />} label="Group by lemma" />
                  <Button loading={busy} onClick={generateAllAudio} startIcon={<AutoFixHighIcon />}>
                    Generate all audio files
                  </Button>
                  <Box sx={{ flexGrow: 1 }} />
                  <Button
                    variant="outlined"
                    color="error"
                    startIcon={<DeleteIcon />}
                    onClick={() => setDeleteConfirmOpen(true)}
                  >
                    Delete Group
                  </Button>
                  <Button variant="text" onClick={() => setStep(2)}>Back to JSON</Button>
                  <Button variant="outlined" onClick={startOver}>Start Over</Button>
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  Tips: ▶ Play • 🔊 Generate TTS • ⬆ Upload
                </Typography>
              </Stack>
            </CardContent>
          </Card>
        )}
      </div>

      <Snackbar
        open={Boolean(successMessage)}
        autoHideDuration={4000}
        onClose={() => setSuccessMessage('')}
        message={successMessage}
      />

      {/* Record audio dialog */}
      <Dialog open={Boolean(recordTargetId)} onClose={cancelRecording} maxWidth="xs" fullWidth>
        <DialogTitle>Record audio</DialogTitle>
        <DialogContent>
          <Stack spacing={1}>
            {recordError && <Alert severity="error">{recordError}</Alert>}
            <Typography variant="body2" color="text.secondary">
              {recording ? `Recording… ${recordSeconds}s` : 'Click start to record with your microphone.'}
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          {!recording ? (
            <Button onClick={startRecording} variant="contained">Start</Button>
          ) : (
            <Button onClick={stopRecordingAndSave} color="primary" variant="contained">Stop & Save</Button>
          )}
          <Button onClick={cancelRecording}>Cancel</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={emojiDialogOpen} onClose={() => setEmojiDialogOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Edit emojis</DialogTitle>
        <DialogContent>
          <Box sx={{ mb: 2, display: 'flex', justifyContent: 'center' }}>
            <Box sx={{ width: 360, maxWidth: '100%' }}>
              <Picker
                data={emojiData}
                navPosition="top"
                previewPosition="none"
                skinTonePosition="none"
                onEmojiSelect={(em) => setEmojiInput(prev => (prev ? prev + em.native : em.native))}
              />
            </Box>
          </Box>
          <TextField
            // keep focus behavior on picker; don't steal focus here
            margin="dense"
            label="Emojis"
            fullWidth
            value={emojiInput}
            onChange={(e) => setEmojiInput(e.target.value)}
            helperText="Add one or more emojis"
            autoComplete="off"
            name="llc_emojis"
            spellCheck={false}
          />
          <Box sx={{ mt: 1, p: 1, borderRadius: 1, bgcolor: 'background.default', border: '1px dashed', borderColor: 'divider' }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
              <Typography variant="subtitle2">Selected</Typography>
              <Stack direction="row" spacing={1} alignItems="center">
                <Typography variant="caption" color={emojiInput.length > 50 ? 'error' : 'text.secondary'}>{emojiInput.length}/50</Typography>
                <Button size="small" variant="text" onClick={() => setEmojiInput('')}>Clear</Button>
              </Stack>
            </Stack>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
              {splitGraphemes(emojiInput).length > 0 ? (
                splitGraphemes(emojiInput).map((em, idx) => (
                  <Chip
                    key={`${em}-${idx}`}
                    label={<span style={{ fontSize: 18, lineHeight: 1 }}>{em}</span>}
                    onDelete={() => {
                      const parts = splitGraphemes(emojiInput)
                      parts.splice(idx, 1)
                      setEmojiInput(parts.join(''))
                    }}
                    variant="outlined"
                    size="small"
                  />
                ))
              ) : (
                <Typography variant="body2">No emojis selected yet</Typography>
              )}
            </Box>
          </Box>
          <Divider sx={{ my: 2 }} />
          <Stack spacing={1}>
            {EMOJI_CATEGORIES.map(cat => (
              <Box key={cat.name}>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>{cat.name}</Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 0.5 }}>
                  {cat.items.map((em) => (
                    <Button key={em} size="small" variant="text" onClick={() => setEmojiInput(prev => (prev ? prev + em : em))}>
                      <span style={{ fontSize: 20, lineHeight: 1 }}>{em}</span>
                    </Button>
                  ))}
                </Box>
              </Box>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEmojiDialogOpen(false)}>Cancel</Button>
          <Button onClick={saveEmojis} disabled={savingEmojis || (result?.emojis ?? '') === emojiInput || emojiInput.length > 50}>
            {savingEmojis ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add form dialog */}
      <Dialog open={variantOpen} onClose={() => setVariantOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Add form</DialogTitle>
        <DialogContent>
          <Stack spacing={1} sx={{ mt: 1 }}>
            {variantError && <Alert severity="error">{variantError}</Alert>}
            <Typography variant="body2" color="text.secondary">
              {variantBase ? `lemma=${variantBase.lemma || '-'} • pos=${variantBase.pos || '-'} • language=${variantBase.language || '-'}` : ''}
            </Typography>
            <TextField label="Text (surface)" value={variantText} onChange={e => setVariantText(e.target.value)} fullWidth />
            <TextField label="Features (JSON, optional)" value={variantFeaturesText} onChange={e => setVariantFeaturesText(e.target.value)} fullWidth multiline minRows={3}
              placeholder='{"Gender":"Masc","Number":"Plur"}' />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setVariantOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={async () => {
            if (!result?.entry_id || !variantBase) return
            try {
              setBusy(true)
              setVariantError('')
              let parsedFeatures = undefined
              if (variantFeaturesText && variantFeaturesText.trim()) {
                try { parsedFeatures = JSON.parse(variantFeaturesText) } catch (e) {
                  setVariantError('Invalid JSON in features')
                  setBusy(false)
                  return
                }
              }
              const langCode = variantBase.language || variantBase.raw?.language || variantBase.raw?.language_code
              if (!langCode) {
                setVariantError('Missing language code')
                setBusy(false)
                return
              }
              await api.createTranslation({
                entry: result.entry_id,
                language: langCode,
                text: variantText || '',
                lemma: variantBase.lemma || '',
                pos: variantBase.pos || '',
                features: parsedFeatures || variantBase.features || null,
                romanization: variantBase.romanization || '',
                cyrillic: variantBase.cyrillic || '',
                ipa: variantBase.ipa || '',
              })
              const fresh = await api.getEntryTranslations(result.entry_id)
              setResult(prev => (prev ? { ...prev, translations: fresh } : prev))
              setVariantOpen(false)
              setSuccessMessage('Form added')
            } catch (err) {
              setVariantError(err?.data || err?.message || 'Failed to add variant')
            } finally {
              setBusy(false)
            }
          }}>Create</Button>
        </DialogActions>
      </Dialog>

      {/* Delete confirmation dialog */}
      <Dialog open={deleteConfirmOpen} onClose={() => setDeleteConfirmOpen(false)}>
        <DialogTitle>Delete Group?</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete this translation group?
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            This will permanently delete all entries in this group and all {result?.translations?.length || 0} forms.
            This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteConfirmOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleDeleteEntry}
            disabled={busy}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Word exists warning dialog */}
      <Dialog open={wordExistsOpen} onClose={() => setWordExistsOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Word Already Exists</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <Alert severity="warning">
              The word "{word}" already exists in the database.
            </Alert>
            <Typography variant="body2">
              This word is already part of a group with {existingGroup?.entries?.length || 0} translations.
            </Typography>
            {existingGroup?.emojis && (
              <Box>
                <Typography variant="subtitle2" gutterBottom>Emojis:</Typography>
                <Typography sx={{ fontSize: 24 }}>{existingGroup.emojis}</Typography>
              </Box>
            )}
            {existingGroup?.tags && existingGroup.tags.length > 0 && (
              <Box>
                <Typography variant="subtitle2" gutterBottom>Tags:</Typography>
                <Stack direction="row" spacing={0.5} flexWrap="wrap">
                  {existingGroup.tags.map(tag => (
                    <Chip key={tag} label={tag} size="small" variant="outlined" />
                  ))}
                </Stack>
              </Box>
            )}
            <Typography variant="body2" color="text.secondary">
              What would you like to do?
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setWordExistsOpen(false)}>Cancel</Button>
          <Button onClick={viewExistingGroup} variant="outlined">
            View Existing Group
          </Button>
          <Button
            onClick={() => {
              setWordExistsOpen(false)
              proceedWithGPT()
            }}
            variant="contained"
            color="warning"
          >
            Create Anyway
          </Button>
        </DialogActions>
      </Dialog>
    </section>
  )
}
