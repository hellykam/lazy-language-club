// Lightweight client-side TTS helper using Web Speech API
// Exposes: getVoices, getVoicesForLang, canSpeak, speak, mapLang

let cachedVoices = []
// Track selected voice index per language (persisted in localStorage)
const voiceIndexKey = 'tts_voice_index'

function refreshVoices() {
  try {
    const list = window.speechSynthesis?.getVoices?.() || []
    if (Array.isArray(list) && list.length) cachedVoices = list
  } catch (_) {}
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  try {
    refreshVoices()
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices)
  } catch (_) {}
}

export function getVoices() {
  refreshVoices()
  return cachedVoices
}

// Get all voices matching a language code
export function getVoicesForLang(langCode) {
  const voices = getVoices()
  const candidates = mapLang(langCode)
  return voices.filter(v =>
    candidates.some(c => (v.lang || '').toLowerCase().startsWith(c.toLowerCase()))
  )
}

// Get/set selected voice index for a language
function getVoiceIndex(langCode) {
  try {
    const stored = JSON.parse(localStorage.getItem(voiceIndexKey) || '{}')
    return stored[langCode] || 0
  } catch { return 0 }
}

function setVoiceIndex(langCode, index) {
  try {
    const stored = JSON.parse(localStorage.getItem(voiceIndexKey) || '{}')
    stored[langCode] = index
    localStorage.setItem(voiceIndexKey, JSON.stringify(stored))
  } catch {}
}

// Cycle to next voice for a language, returns the new voice info
export function nextVoice(langCode) {
  const voices = getVoicesForLang(langCode)
  if (voices.length === 0) return null
  const currentIndex = getVoiceIndex(langCode)
  const nextIndex = (currentIndex + 1) % voices.length
  setVoiceIndex(langCode, nextIndex)
  const voice = voices[nextIndex]
  return {
    index: nextIndex,
    total: voices.length,
    name: voice.name,
    lang: voice.lang
  }
}

// Get current voice info
export function getCurrentVoice(langCode) {
  const voices = getVoicesForLang(langCode)
  if (voices.length === 0) return null
  const index = getVoiceIndex(langCode)
  const voice = voices[index % voices.length]
  return {
    index: index % voices.length,
    total: voices.length,
    name: voice.name,
    lang: voice.lang
  }
}

// Set voice by index
export function setVoice(langCode, index) {
  const voices = getVoicesForLang(langCode)
  if (voices.length === 0) return null
  const safeIndex = Math.max(0, Math.min(index, voices.length - 1))
  setVoiceIndex(langCode, safeIndex)
  const voice = voices[safeIndex]
  return {
    index: safeIndex,
    total: voices.length,
    name: voice.name,
    lang: voice.lang
  }
}

export function mapLang(code) {
  if (!code) return []
  const c = String(code).toLowerCase()
  switch (c) {
    case 'en': return ['en-US', 'en-GB', 'en']
    case 'es': return ['es-ES', 'es-MX', 'es']
    case 'fr': return ['fr-FR', 'fr-CA', 'fr']
    case 'de': return ['de-DE', 'de']
    case 'it': return ['it-IT', 'it']
    case 'pt-br': return ['pt-BR', 'pt-PT', 'pt']
    case 'nl': return ['nl-NL', 'nl-BE', 'nl']
    case 'ro': return ['ro-RO', 'ro']
    case 'ru': return ['ru-RU', 'ru']
    case 'uk': return ['uk-UA', 'uk']
    case 'el': return ['el-GR', 'el']
    case 'tr': return ['tr-TR', 'tr']
    case 'ja': return ['ja-JP', 'ja']
    case 'ko': return ['ko-KR', 'ko']
    case 'fa': return ['fa-IR', 'fa']
    case 'sr': return ['sr-RS', 'sr']
    case 'tt': return ['tt-RU', 'tt']
    case 'ka': return ['ka-GE', 'ka']
    case 'eo': return ['eo']
    default: return [c]
  }
}

export function canSpeak(langCode) {
  try {
    if (!('speechSynthesis' in window)) return false
    const voices = getVoices()
    if (!voices.length) return false
    const candidates = mapLang(langCode)
    return voices.some(v => candidates.some(c => (v.lang || '').toLowerCase().startsWith(c.toLowerCase())))
  } catch (_) { return false }
}

export function speak(text, langCode, opts = {}) {
  return new Promise((resolve, reject) => {
    try {
      if (!text || !('speechSynthesis' in window)) return reject(new Error('TTS unavailable'))
      const utter = new SpeechSynthesisUtterance(text)
      // Use selected voice for this language
      const voices = getVoicesForLang(langCode)
      const index = getVoiceIndex(langCode)
      const voice = voices[index % voices.length] || voices[0]
      if (voice) utter.voice = voice
      utter.lang = voice?.lang || mapLang(langCode)[0] || 'en-US'
      if (typeof opts.rate === 'number') utter.rate = opts.rate
      if (typeof opts.pitch === 'number') utter.pitch = opts.pitch
      if (typeof opts.volume === 'number') utter.volume = opts.volume
      utter.onend = () => resolve()
      utter.onerror = (e) => reject(e?.error || new Error('TTS speak error'))
      window.speechSynthesis.cancel()
      window.speechSynthesis.speak(utter)
    } catch (e) { reject(e) }
  })
}

