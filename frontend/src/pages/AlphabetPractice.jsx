import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Stack,
  Alert,
  CircularProgress,
  Chip,
  Tooltip,
  IconButton,
  Drawer,
  Fab,
  useMediaQuery,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import VolumeUpIcon from '@mui/icons-material/VolumeUp'
import api from '../lib/api'
import { speak, canSpeak } from '../lib/tts'
import VoiceSelector from '../components/VoiceSelector'
import { useProfile } from '../lib/ProfileContext'

// Stop any ongoing speech
function stopSpeaking() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel()
  }
}

const FLAGS = {
  ja: '🇯🇵',
  ko: '🇰🇷',
  ru: '🇷🇺',
  uk: '🇺🇦',
  sr: '🇷🇸',
  ka: '🇬🇪',
  el: '🇬🇷',
  fa: '🇮🇷',
}

export default function AlphabetPractice() {
  const { textId } = useParams()
  const navigate = useNavigate()
  const { forUserId, activeProfile } = useProfile()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [text, setText] = useState(null)
  const [activeSyllables, setActiveSyllables] = useState(new Set())
  const [hoveredWord, setHoveredWord] = useState(null)
  const [speaking, setSpeaking] = useState(false)
  const [ttsAvailable, setTtsAvailable] = useState(false)
  const [symbolsOpen, setSymbolsOpen] = useState(false)
  const isDesktop = useMediaQuery('(min-width:600px)')

  useEffect(() => {
    loadData()
  }, [textId, forUserId])

  useEffect(() => {
    if (text?.language_code) {
      setTtsAvailable(canSpeak(text.language_code))
    }
  }, [text?.language_code])

  async function loadData() {
    setLoading(true)
    setError(null)
    try {
      const textData = await api.getAlphabetTextPractice(textId)
      setText(textData)

      const unlockedResp = await api.getUnlockedSyllables({
        language: textData.language_code,
        forUser: forUserId,
      })
      const unlockedIds = new Set(
        (unlockedResp.results || []).map((u) => u.syllable)
      )
      setActiveSyllables(unlockedIds)
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to load')
    } finally {
      setLoading(false)
    }
  }

  async function toggleSyllable(syllableId) {
    const newActive = new Set(activeSyllables)
    if (newActive.has(syllableId)) {
      newActive.delete(syllableId)
      try {
        await api.lockSyllable(syllableId, forUserId)
      } catch (e) {
        console.error('Failed to lock:', e)
      }
    } else {
      newActive.add(syllableId)
      try {
        await api.unlockSyllable(syllableId, forUserId)
      } catch (e) {
        console.error('Failed to unlock:', e)
      }
    }
    setActiveSyllables(newActive)
  }

  // TTS functions
  const speakText = useCallback(async (textToSpeak) => {
    if (!textToSpeak) return
    if (speaking) {
      stopSpeaking()
      setSpeaking(false)
      return
    }
    setSpeaking(true)
    try {
      await speak(textToSpeak, text?.language_code, { rate: 0.9 })
    } catch (e) {
      console.error('TTS error:', e)
    } finally {
      setSpeaking(false)
    }
  }, [text?.language_code, speaking])

  // Removed legacy TTS helpers (full text / word-by-word) and stop handler

  // Keyboard shortcut to toggle Symbols drawer/bottom sheet
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 's' || e.key === 'S') setSymbolsOpen(prev => !prev)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Check if a token position is part of the hovered word
  function isTokenHighlighted(position) {
    if (!hoveredWord) return false
    return position >= hoveredWord.start && position <= hoveredWord.end
  }

  // Find word info for a token position
  function findWordAtPosition(position) {
    if (!text?.sentences) return null
    for (const sentence of text.sentences) {
      if (!sentence.words) continue
      for (const word of sentence.words) {
        if (
          word.start_position !== null &&
          word.end_position !== null &&
          position >= word.start_position &&
          position <= word.end_position
        ) {
          return word
        }
      }
    }
    return null
  }

  // Render a single token inline (no chip), with subtle romanization color (Option 1)
  function renderTokenInline(token, key) {
    if (token.native === ' ') return <span key={key}> </span>
    const isActive = activeSyllables.has(token.syllable_id)
    const display = isActive ? token.native : token.romanized
    return (
      <Box key={key} component="span" sx={{ color: isActive ? 'text.primary' : 'text.secondary' }}>
        {display}
      </Box>
    )
  }

  // Get tokens for a specific sentence
  function getTokensForSentence(sentence) {
    if (!text?.tokens) return []
    return text.tokens.filter(
      (t) => t.position >= sentence.start_position && t.position <= sentence.end_position
    )
  }

  // Get native text for a sentence from tokens
  function getSentenceNativeText(sentence) {
    const tokens = getTokensForSentence(sentence)
    return tokens.map(t => t.native).join('')
  }

  // Build segments to group tokens by words for hover/click and tooltip (translation only)
  function buildSentenceSegments(sentence) {
    const tokens = getTokensForSentence(sentence)
    const segments = []
    let i = 0
    while (i < tokens.length) {
      const token = tokens[i]
      const w = findWordAtPosition(token.position)
      if (w && w.start_position === token.position) {
        const end = w.end_position
        const group = []
        while (i < tokens.length && tokens[i].position <= end) {
          group.push(tokens[i])
          i++
        }
        segments.push({ type: 'word', word: w, tokens: group })
      } else {
        segments.push({ type: 'token', token })
        i++
      }
    }
    return segments
  }

  // Extract unique syllables directly from tokens (more reliable than API)
  const syllablesInText = useMemo(() => {
    if (!text?.tokens) return []
    const seen = new Map()
    for (const token of text.tokens) {
      if (!seen.has(token.syllable_id) && token.native.trim()) {
        seen.set(token.syllable_id, {
          id: token.syllable_id,
          native: token.native,
          romanized: token.romanized,
        })
      }
    }
    return Array.from(seen.values())
  }, [text])

  const progress = useMemo(() => {
    if (!text?.tokens) return { total: 0, active: 0, percentage: 0 }
    const uniqueInText = new Set(text.tokens.map((t) => t.syllable_id))
    const activeInText = [...uniqueInText].filter((id) => activeSyllables.has(id))
    return {
      total: uniqueInText.size,
      active: activeInText.length,
      percentage: uniqueInText.size > 0
        ? Math.round((100 * activeInText.length) / uniqueInText.size)
        : 0,
    }
  }, [text, activeSyllables])

  const hasSentences = text?.sentences && text.sentences.length > 0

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
        <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>
        <Button variant="outlined" onClick={() => navigate('/alphabet')}>Back</Button>
      </Box>
    )
  }

  return (
    <Box sx={{ maxWidth: 900, mx: 'auto' }}>
      {/* Header */}
      <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 2 }}>
        <Button
          variant="outlined"
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/alphabet')}
        >
          Back
        </Button>
        <Typography variant="h5">
          {FLAGS[text?.language_code] || '🌐'} {text?.title}
        </Typography>
        <Chip
          label={`${progress.percentage}%`}
          color={progress.percentage === 100 ? 'success' : 'default'}
          variant="outlined"
        />
        {ttsAvailable && <VoiceSelector langCode={text?.language_code} />}
      </Stack>

      {/* Sentence by sentence view */}
      {hasSentences && (
        <Stack spacing={2} sx={{ mb: 3 }}>
          {text.sentences.map((sentence, sentenceIdx) => (
            <Card key={sentence.id || sentenceIdx} variant="outlined">
              <CardContent>
                {/* TTS buttons + Sentence */}
                <Stack direction="row" alignItems="flex-start" spacing={1} sx={{ mb: 1 }}>
                  {ttsAvailable && (
                    <Stack direction="row" spacing={0.5} sx={{ pt: 0.5 }}>
                      <Tooltip title="Play sentence">
                        <IconButton
                          size="small"
                          onClick={() => speakText(getSentenceNativeText(sentence))}
                          disabled={speaking}
                        >
                          <VolumeUpIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  )}
                  <Box
                    sx={{
                      display: 'block',
                      whiteSpace: 'normal',
                      fontSize: '1.4rem',
                      lineHeight: 2,
                    }}
                  >
                    {buildSentenceSegments(sentence).map((seg, i) => {
                      if (seg.type === 'word') {
                        const isHovered =
                          hoveredWord &&
                          seg.word.start_position === hoveredWord.start &&
                          seg.word.end_position === hoveredWord.end
                        const content = (
                          <Box
                            component="span"
                            onMouseEnter={() => setHoveredWord({ start: seg.word.start_position, end: seg.word.end_position })}
                            onMouseLeave={() => setHoveredWord(null)}
                            onClick={() => speakText(seg.word.word)}
                            sx={{
                              cursor: ttsAvailable ? 'pointer' : 'default',
                              transition: 'background-color 0.15s ease',
                              backgroundColor: isHovered ? 'rgba(0,0,0,0.06)' : 'transparent',
                              borderRadius: 0.5,
                            }}
                          >
                            {seg.tokens.map((t, j) => renderTokenInline(t, `${sentenceIdx}-${i}-${j}`))}
                          </Box>
                        )
                        const title = seg.word.translation || ''
                        return title ? (
                          <Tooltip key={`${sentenceIdx}-w-${i}`} title={title} arrow>
                            {content}
                          </Tooltip>
                        ) : (
                          <React.Fragment key={`${sentenceIdx}-w-${i}`}>{content}</React.Fragment>
                        )
                      }
                      return renderTokenInline(seg.token, `${sentenceIdx}-t-${i}`)
                    })}
                  </Box>
                </Stack>

                {/* Translation */}
                {sentence.translation && (
                  <Typography
                    variant="h6"
                    color="text.secondary"
                    sx={{ fontStyle: 'italic', fontWeight: 'normal', mb: 1, ml: ttsAvailable ? 9 : 0 }}
                  >
                    {sentence.translation}
                  </Typography>
                )}

                {/* Removed redundant word chips under sentence */}
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}

      {/* Symbols FAB + responsive Drawer/Bottom Sheet */}
      <Fab
        color="primary"
        variant="extended"
        onClick={() => setSymbolsOpen(true)}
        sx={{ position: 'fixed', bottom: 24, right: 24 }}
      >
        Símbolos
      </Fab>
      <Drawer anchor={isDesktop ? 'right' : 'bottom'} open={symbolsOpen} onClose={() => setSymbolsOpen(false)}>
        <Box sx={{ width: isDesktop ? 320 : '100vw', p: 2 }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
            <Typography variant="subtitle1">Símbolos ({syllablesInText.length})</Typography>
            <Button size="small" onClick={() => setSymbolsOpen(false)}>Cerrar</Button>
          </Stack>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {syllablesInText.map((syllable) => {
              const isActive = activeSyllables.has(syllable.id)
              return (
                <Chip
                  key={syllable.id}
                  label={
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <span style={{ fontSize: '1.1rem' }}>{syllable.native}</span>
                      <span style={{ fontSize: '0.75rem', opacity: 0.7 }}>{syllable.romanized}</span>
                    </Stack>
                  }
                  onClick={() => toggleSyllable(syllable.id)}
                  color={isActive ? 'success' : 'default'}
                  variant={isActive ? 'filled' : 'outlined'}
                  sx={{ cursor: 'pointer' }}
                />
              )
            })}
          </Box>
        </Box>
      </Drawer>
    </Box>
  )
}
