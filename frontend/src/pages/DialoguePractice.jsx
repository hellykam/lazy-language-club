import React, { useState, useEffect } from 'react'
import { useParams, Link as RouterLink } from 'react-router-dom'
import {
  Box,
  Card,
  CardContent,
  Typography,
  CircularProgress,
  Alert,
  Button,
  Chip,
  Stack,
  Select,
  MenuItem,
  FormControl,
  Tabs,
  Tab,
  TextField,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import StopIcon from '@mui/icons-material/Stop'
import { api } from '../lib/api'
import { speak, canSpeak } from '../lib/tts'
import VoiceSelector from '../components/VoiceSelector'

export default function DialoguePractice() {
  const { dialogueId } = useParams()
  const [dialogue, setDialogue] = useState(null)
  const [groupDialogues, setGroupDialogues] = useState([]) // Other languages in same group
  const [selectedLanguage, setSelectedLanguage] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Track current slot values for each turn (turn.id -> {slotName: formId})
  const [turnSlotValues, setTurnSlotValues] = useState({})

  // Track rendered text for each turn (turn.id -> text)
  const [turnRenderedText, setTurnRenderedText] = useState({})

  // Track currently playing turn
  const [playingTurnId, setPlayingTurnId] = useState(null)
  // Vocabulary filters
  const [vocabPosFilter, setVocabPosFilter] = useState('')
  const [vocabSearch, setVocabSearch] = useState('')

  const FLAGS = {
    en: '🇬🇧', de: '🇩🇪', nl: '🇳🇱',
    es: '🇪🇸', fr: '🇫🇷', it: '🇮🇹', 'pt-br': '🇧🇷', ro: '🇷🇴',
    ru: '🇷🇺', uk: '🇺🇦', sr: '🇷🇸',
    tr: '🇹🇷', tt: '🇷🇺',
    ja: '🇯🇵', ko: '🇰🇷',
    ka: '🇬🇪', eo: '🟢', el: '🇬🇷', fa: '🇮🇷',
  }

  useEffect(() => {
    loadDialogue()
  }, [dialogueId])

  // Cleanup: stop audio when component unmounts
  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel()
    }
  }, [])

  const loadDialogue = async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await api.getDialogue(dialogueId)
      setDialogue(data)
      setSelectedLanguage(data.language)

      // Load other dialogues from the same group to allow language switching
      try {
        const siblings = await api.listDialogues({ groupId: data.group_id })
        setGroupDialogues(Array.isArray(siblings.results) ? siblings.results : [])
      } catch (e) {
        // non-fatal
        console.warn('Failed to load sibling dialogues for language switcher', e)
      }

      // Initialize slot values and rendered text with defaults
      const initialSlotValues = {}
      const initialRenderedText = {}

      for (const turn of data.turns) {
        if (turn.is_template_based) {
          const slotOptions = turn.template_detail?.slot_options_detail || {}
          const defaults = { ...(turn.default_slots || {}) }
          // If no defaults, pick first option per slot
          for (const [slotName, cfg] of Object.entries(slotOptions)) {
            if (!defaults[slotName] && Array.isArray(cfg.options) && cfg.options.length > 0) {
              defaults[slotName] = cfg.options[0].id
            }
          }
          initialSlotValues[turn.id] = defaults
          try {
            const rendered = await api.renderTurn(turn.id, defaults)
            initialRenderedText[turn.id] = rendered.text
          } catch (_) {
            initialRenderedText[turn.id] = turn.text
          }
        } else {
          initialRenderedText[turn.id] = turn.text
        }
      }

      setTurnSlotValues(initialSlotValues)
      setTurnRenderedText(initialRenderedText)
    } catch (err) {
      console.error('Error loading dialogue:', err)
      setError(err.message || 'Failed to load dialogue')
    } finally {
      setLoading(false)
    }
  }

  const handleSlotChange = async (turnId, slotName, newFormId) => {
    // Stop audio if this turn is currently playing
    if (playingTurnId === turnId) {
      window.speechSynthesis?.cancel()
      setPlayingTurnId(null)
    }

    // Update slot values
    const newSlotValues = {
      ...turnSlotValues[turnId],
      [slotName]: newFormId
    }
    setTurnSlotValues({
      ...turnSlotValues,
      [turnId]: newSlotValues
    })

    // Call render endpoint to get new text
    try {
      const result = await api.renderTurn(turnId, newSlotValues)
      setTurnRenderedText({
        ...turnRenderedText,
        [turnId]: result.text
      })
    } catch (err) {
      console.error('Error rendering turn:', err)
    }
  }

  const handlePlayAudio = async (turn) => {
    // If already playing this turn, stop it
    if (playingTurnId === turn.id) {
      window.speechSynthesis?.cancel()
      setPlayingTurnId(null)
      return
    }

    // Stop any currently playing audio
    window.speechSynthesis?.cancel()

    // Ensure we speak the fully rendered text for the current slot values
    let textToSpeak = turnRenderedText[turn.id] || turn.text
    if (turn.is_template_based) {
      try {
        const currentValues = turnSlotValues[turn.id] || {}
        const result = await api.renderTurn(turn.id, currentValues)
        if (result?.text) textToSpeak = result.text
      } catch (_) {}
    }

    if (!textToSpeak) {
      console.warn('No text to speak for turn', turn.id)
      return
    }

    // Check if TTS is available for this language
    const langCode = dialogue?.language
    if (!canSpeak(langCode)) {
      alert(`Text-to-speech is not available for language: ${langCode}`)
      return
    }

    try {
      setPlayingTurnId(turn.id)
      await speak(textToSpeak, langCode)
      setPlayingTurnId(null)
    } catch (err) {
      console.error('Error playing audio:', err)
      setPlayingTurnId(null)
      alert('Failed to play audio')
    }
  }

  const getAllVocabulary = () => {
    if (!dialogue || !dialogue.turns) return []

    const vocabMap = new Map()

    dialogue.turns.forEach(turn => {
      if (turn.template_detail && turn.template_detail.slot_options_detail) {
        Object.values(turn.template_detail.slot_options_detail).forEach(slotConfig => {
          slotConfig.options.forEach(option => {
            vocabMap.set(option.id, option)
          })
        })
      }
    })

    let items = Array.from(vocabMap.values())
    // Apply POS filter
    if (vocabPosFilter) {
      items = items.filter(v => (v.word_pos || '').toLowerCase() === vocabPosFilter.toLowerCase())
    }
    // Apply search filter (by surface text or lemma)
    if (vocabSearch.trim()) {
      const q = vocabSearch.toLowerCase()
      items = items.filter(v =>
        (v.text || '').toLowerCase().includes(q) ||
        (v.word_lemma || '').toLowerCase().includes(q)
      )
    }
    return items
  }

  const renderTurnContent = (turn) => {
    if (!turn.is_template_based) {
      // Free text turn - just show the text
      return <Typography variant="h6">{turn.text}</Typography>
    }

    // Template-based turn - render with dropdowns
    const template = turn.template_detail?.template || turn.text
    const slotOptions = turn.template_detail?.slot_options_detail || {}
    const currentValues = turnSlotValues[turn.id] || turn.default_slots || {}

    // Parse template and replace {slot} with dropdowns
    const parts = []
    let lastIndex = 0
    const slotRegex = /\{(\w+)\}/g
    let match

    while ((match = slotRegex.exec(template)) !== null) {
      const slotName = match[1]
      const slotConfig = slotOptions[slotName]

      // Add text before slot
      if (match.index > lastIndex) {
        parts.push({
          type: 'text',
          content: template.substring(lastIndex, match.index)
        })
      }

      // Add dropdown for slot when options exist; otherwise, show a visible placeholder
      if (slotConfig && Array.isArray(slotConfig.options) && slotConfig.options.length > 0) {
        parts.push({
          type: 'dropdown',
          slotName,
          options: slotConfig.options,
          value: currentValues[slotName] || slotConfig.options[0]?.id
        })
      } else {
        parts.push({
          type: 'missing-slot',
          slotName,
        })
      }

      lastIndex = match.index + match[0].length
    }

    // Add remaining text
    if (lastIndex < template.length) {
      parts.push({
        type: 'text',
        content: template.substring(lastIndex)
      })
    }

    return (
      <Box display="flex" flexWrap="wrap" alignItems="center" gap={1}>
        {parts.map((part, idx) => {
          if (part.type === 'text') {
            return (
              <Typography key={idx} variant="h6" component="span">
                {part.content}
              </Typography>
            )
          } else if (part.type === 'dropdown') {
            return (
              <FormControl key={idx} size="small" sx={{ minWidth: 120 }}>
                <Select
                  value={part.value}
                  onChange={(e) => handleSlotChange(turn.id, part.slotName, e.target.value)}
                  sx={{ fontSize: '1.25rem', fontWeight: 500 }}
                >
                  {part.options.map(option => (
                    <MenuItem key={option.id} value={option.id}>
                      {option.text}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )
          } else {
            // missing-slot: show a disabled placeholder so the slot doesn't vanish
            return (
              <FormControl key={idx} size="small" sx={{ minWidth: 120 }} disabled>
                <Select
                  value=""
                  displayEmpty
                  sx={{ fontSize: '1.25rem', fontWeight: 500, opacity: 0.7 }}
                  renderValue={() => `{${part.slotName}}`}
                >
                  <MenuItem value="">No options</MenuItem>
                </Select>
              </FormControl>
            )
          }
        })}
      </Box>
    )
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    )
  }

  if (error) {
    return (
      <Box>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
        <Button component={RouterLink} to="/" variant="outlined">
          Back to Home
        </Button>
      </Box>
    )
  }

  if (!dialogue) {
    return (
      <Alert severity="warning">Dialogue not found</Alert>
    )
  }

  const vocabulary = getAllVocabulary()

  return (
    <Box>
      {/* Header */}
      <Box display="flex" alignItems="center" gap={2} mb={3}>
        <Button
          component={RouterLink}
          to="/"
          startIcon={<ArrowBackIcon />}
          variant="outlined"
          size="small"
        >
          Back
        </Button>
        <Typography variant="h4">
          {dialogue.emojis && <span style={{ marginRight: 8 }}>{dialogue.emojis}</span>}
          {dialogue.title}
        </Typography>
        {/* Language tabs (fallback to single if only one) */}
        <Box sx={{ ml: 2 }}>
          <Tabs
            value={selectedLanguage}
            onChange={(_, lang) => {
              setSelectedLanguage(lang)
              const arr = [dialogue, ...groupDialogues.filter(d => d.id !== dialogue.id)]
              const match = arr.find(d => d.language === lang)
              if (match) window.location.href = `/practice/${match.id}`
            }}
            variant="scrollable"
            scrollButtons="auto"
          >
            {([dialogue, ...groupDialogues.filter(d => d.id !== dialogue.id)]).map(d => (
              <Tab
                key={d.id}
                value={d.language}
                label={`${FLAGS[d.language] || '🌐'} ${d.language}`}
              />
            ))}
          </Tabs>
        </Box>
        <VoiceSelector langCode={dialogue?.language} />
      </Box>

      {/* Context */}
      {dialogue.context && (
        <Alert severity="info" sx={{ mb: 3 }}>
          {dialogue.context}
        </Alert>
      )}

      {/* Vocabulary available */}
      {vocabulary.length > 0 && (
        <Card sx={{ mb: 3, bgcolor: 'grey.50' }}>
          <CardContent>
            <Typography variant="subtitle2" color="text.secondary" gutterBottom>
              Vocabulary for this dialogue:
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'stretch', sm: 'center' }} sx={{ mb: 1 }}>
              {/* POS filter from current list */}
              <FormControl size="small" sx={{ minWidth: 140 }}>
                <Select
                  value={vocabPosFilter}
                  displayEmpty
                  onChange={(e) => setVocabPosFilter(e.target.value)}
                >
                  <MenuItem value=""><em>All POS</em></MenuItem>
                  {Array.from(new Set(getAllVocabulary().map(v => v.word_pos))).filter(Boolean).map(pos => (
                    <MenuItem key={pos} value={pos}>{pos}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                size="small"
                placeholder="Search vocab..."
                value={vocabSearch}
                onChange={(e) => setVocabSearch(e.target.value)}
                sx={{ maxWidth: 240 }}
              />
              {(vocabPosFilter || vocabSearch) && (
                <Button size="small" onClick={() => { setVocabPosFilter(''); setVocabSearch('') }}>Clear</Button>
              )}
            </Stack>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {vocabulary.map(word => (
                <Chip
                  key={word.id}
                  label={word.text}
                  size="small"
                  variant="outlined"
                  title={`${word.word_lemma} (${word.word_pos})`}
                  onClick={async () => {
                    try {
                      if (!canSpeak(dialogue?.language)) return
                      await speak(word.text, dialogue?.language)
                    } catch (_) {}
                  }}
                />
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}

      {/* Dialogue Turns */}
      <Stack spacing={2}>
        {dialogue.turns && dialogue.turns.length > 0 ? (
          dialogue.turns.map((turn) => (
            <Card key={turn.id} variant="outlined">
              <CardContent>
                <Typography variant="subtitle2" color="primary" gutterBottom>
                  👤 {turn.speaker}
                </Typography>

                {renderTurnContent(turn)}

                {/* Audio button */}
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={playingTurnId === turn.id ? <StopIcon /> : <PlayArrowIcon />}
                  sx={{ mt: 2 }}
                  onClick={() => handlePlayAudio(turn)}
                  disabled={playingTurnId !== null && playingTurnId !== turn.id}
                >
                  {playingTurnId === turn.id ? 'Stop' : 'Play'}
                </Button>
              </CardContent>
            </Card>
          ))
        ) : (
          <Alert severity="warning">No turns in this dialogue</Alert>
        )}
      </Stack>

      {/* Actions */}
      <Box display="flex" gap={2} mt={3}>
        <Button variant="outlined" onClick={loadDialogue}>
          🔄 Reset to defaults
        </Button>
      </Box>
    </Box>
  )
}
