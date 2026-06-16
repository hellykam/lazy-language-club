import React, { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Stack,
  IconButton,
  Chip,
  Tooltip,
  Alert,
  Select,
  MenuItem,
  FormControl,
} from '@mui/material'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import {
  getVoicesForLang,
  getCurrentVoice,
  setVoice,
  speak,
  canSpeak,
} from '../lib/tts'

// Languages supported by the app with longer sample sentences for better voice evaluation
const LANGUAGES = [
  { code: 'ja', name: 'Japanese', flag: '🇯🇵', sample: 'こんにちは、私の名前は田中です。今日はとてもいい天気ですね。' },
  { code: 'ko', name: 'Korean', flag: '🇰🇷', sample: '안녕하세요, 제 이름은 김민수입니다. 오늘 날씨가 정말 좋네요.' },
  { code: 'ru', name: 'Russian', flag: '🇷🇺', sample: 'Привет, меня зовут Анна. Сегодня прекрасная погода.' },
  { code: 'uk', name: 'Ukrainian', flag: '🇺🇦', sample: 'Привіт, мене звати Олена. Сьогодні чудова погода.' },
  { code: 'sr', name: 'Serbian', flag: '🇷🇸', sample: 'Здраво, ја сам Марко. Данас је лепо време.' },
  { code: 'ka', name: 'Georgian', flag: '🇬🇪', sample: 'გამარჯობა, მე ვარ ნინო. დღეს კარგი ამინდია.' },
  { code: 'el', name: 'Greek', flag: '🇬🇷', sample: 'Γεια σου, με λένε Μαρία. Σήμερα έχει πολύ ωραίο καιρό.' },
  { code: 'fa', name: 'Persian', flag: '🇮🇷', sample: 'سلام، اسم من علی است. امروز هوا خیلی خوب است.' },
  { code: 'de', name: 'German', flag: '🇩🇪', sample: 'Hallo, ich heiße Thomas. Heute ist das Wetter sehr schön.' },
  { code: 'nl', name: 'Dutch', flag: '🇳🇱', sample: 'Hallo, ik heet Jan. Het weer is vandaag erg mooi.' },
  { code: 'es', name: 'Spanish', flag: '🇪🇸', sample: 'Hola, me llamo Carlos. Hoy hace muy buen tiempo.' },
  { code: 'fr', name: 'French', flag: '🇫🇷', sample: 'Bonjour, je m\'appelle Marie. Il fait très beau aujourd\'hui.' },
  { code: 'it', name: 'Italian', flag: '🇮🇹', sample: 'Ciao, mi chiamo Marco. Oggi il tempo è molto bello.' },
  { code: 'pt-br', name: 'Portuguese', flag: '🇧🇷', sample: 'Olá, meu nome é João. Hoje o tempo está muito bom.' },
  { code: 'ro', name: 'Romanian', flag: '🇷🇴', sample: 'Bună, mă numesc Ana. Astăzi vremea este foarte frumoasă.' },
  { code: 'tr', name: 'Turkish', flag: '🇹🇷', sample: 'Merhaba, benim adım Ahmet. Bugün hava çok güzel.' },
  { code: 'en', name: 'English', flag: '🇺🇸', sample: 'Hello, my name is John. The weather is very nice today.' },
]

export default function Settings() {
  const [voiceInfos, setVoiceInfos] = useState({})
  const [playing, setPlaying] = useState(null)

  useEffect(() => {
    // Load current voice info for all languages
    const infos = {}
    for (const lang of LANGUAGES) {
      if (canSpeak(lang.code)) {
        infos[lang.code] = getCurrentVoice(lang.code)
      }
    }
    setVoiceInfos(infos)
  }, [])

  function handleVoiceChange(langCode, index) {
    const info = setVoice(langCode, index)
    setVoiceInfos((prev) => ({ ...prev, [langCode]: info }))
  }

  async function handlePlay(langCode, sample) {
    if (playing) {
      window.speechSynthesis?.cancel()
      setPlaying(null)
      return
    }
    setPlaying(langCode)
    try {
      await speak(sample, langCode, { rate: 0.9 })
    } catch (e) {
      console.error('TTS error:', e)
    } finally {
      setPlaying(null)
    }
  }

  const availableLangs = LANGUAGES.filter((l) => canSpeak(l.code))
  const unavailableLangs = LANGUAGES.filter((l) => !canSpeak(l.code))

  return (
    <Box sx={{ maxWidth: 800, mx: 'auto' }}>
      <Typography variant="h4" sx={{ mb: 3 }}>
        Settings
      </Typography>

      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 2 }}>
            Text-to-Speech Voices
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            Select which voice to use for each language. Use the dropdown to choose a voice
            and the play button to preview it.
          </Typography>

          <Stack spacing={2}>
            {availableLangs.map((lang) => {
              const info = voiceInfos[lang.code]
              const isPlaying = playing === lang.code

              return (
                <Box
                  key={lang.code}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 2,
                    p: 1.5,
                    borderRadius: 1,
                    bgcolor: 'grey.50',
                  }}
                >
                  <Typography sx={{ fontSize: 24, width: 40 }}>{lang.flag}</Typography>
                  <Box sx={{ minWidth: 120 }}>
                    <Typography variant="body1" fontWeight="medium">
                      {lang.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {lang.code}
                    </Typography>
                  </Box>

                  <Box sx={{ flex: 1 }}>
                    <FormControl size="small" sx={{ minWidth: 250 }}>
                      <Select
                        value={info?.index ?? 0}
                        onChange={(e) => handleVoiceChange(lang.code, e.target.value)}
                        disabled={!info || info.total <= 1}
                      >
                        {getVoicesForLang(lang.code).map((voice, idx) => (
                          <MenuItem key={idx} value={idx}>
                            {voice.name}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Box>

                  <Tooltip title={isPlaying ? 'Stop' : 'Preview voice'}>
                    <IconButton
                      size="small"
                      onClick={() => handlePlay(lang.code, lang.sample)}
                      color={isPlaying ? 'error' : 'primary'}
                    >
                      <PlayArrowIcon />
                    </IconButton>
                  </Tooltip>
                </Box>
              )
            })}
          </Stack>

          {unavailableLangs.length > 0 && (
            <Box sx={{ mt: 3 }}>
              <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                Unavailable languages (no TTS voices installed):
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {unavailableLangs.map((lang) => (
                  <Chip
                    key={lang.code}
                    label={`${lang.flag} ${lang.name}`}
                    size="small"
                    variant="outlined"
                    color="default"
                    sx={{ opacity: 0.6 }}
                  />
                ))}
              </Box>
              <Alert severity="info" sx={{ mt: 2 }}>
                To add more voices on macOS: System Preferences → Accessibility → Spoken Content → System Voice → Manage Voices
              </Alert>
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  )
}
