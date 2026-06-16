import React, { useState, useEffect } from 'react'
import { Chip, Tooltip } from '@mui/material'
import RecordVoiceOverIcon from '@mui/icons-material/RecordVoiceOver'
import { nextVoice, getCurrentVoice, canSpeak } from '../lib/tts'

/**
 * Voice selector chip for TTS.
 * Shows current voice number and allows cycling through available voices.
 * Only renders if multiple voices are available for the language.
 *
 * @param {string} langCode - Language code (e.g., 'ja', 'ko', 'ru')
 */
export default function VoiceSelector({ langCode }) {
  const [voiceInfo, setVoiceInfo] = useState(null)

  useEffect(() => {
    if (langCode && canSpeak(langCode)) {
      setVoiceInfo(getCurrentVoice(langCode))
    } else {
      setVoiceInfo(null)
    }
  }, [langCode])

  function cycleVoice() {
    if (!langCode) return
    const info = nextVoice(langCode)
    setVoiceInfo(info)
  }

  if (!voiceInfo || voiceInfo.total <= 1) {
    return null
  }

  return (
    <Tooltip title={`Voice: ${voiceInfo.name} (${voiceInfo.index + 1}/${voiceInfo.total}) - Click to change`}>
      <Chip
        icon={<RecordVoiceOverIcon />}
        label={`${voiceInfo.index + 1}/${voiceInfo.total}`}
        onClick={cycleVoice}
        size="small"
        variant="outlined"
        sx={{ cursor: 'pointer' }}
      />
    </Tooltip>
  )
}
