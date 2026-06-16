const API_BASE_INPUT = import.meta.env.VITE_API_BASE || 'http://localhost:8000/api'
// Normalize to absolute base (supports relative like "/api")
let API_ROOT
try {
  API_ROOT = new URL(API_BASE_INPUT, window.location.origin).toString().replace(/\/$/, '')
} catch {
  API_ROOT = 'http://localhost:8000/api'
}
const API_ORIGIN = (() => {
  try { return new URL(API_ROOT).origin } catch { return window.location.origin }
})()

export function absoluteUrl(u) {
  if (!u) return u
  try {
    return new URL(u, API_ORIGIN).toString()
  } catch {
    return u
  }
}

import { getAccessToken, getRefreshToken, refreshWithToken } from './auth'

async function request(path, { method = 'GET', json, headers, _retry, ...rest } = {}) {
  const opts = { method, headers: { ...(headers || {}) }, credentials: 'include', ...rest }
  if (json !== undefined) {
    opts.headers['Content-Type'] = 'application/json'
    opts.body = JSON.stringify(json)
  }
  const access = getAccessToken()
  if (access) {
    opts.headers['Authorization'] = `Bearer ${access}`
  }
  const res = await fetch(`${API_ROOT}${path}`, opts)
  const isJSON = res.headers.get('content-type')?.includes('application/json')
  const data = isJSON ? await res.json() : await res.text()
  if (!res.ok) {
    // Try one-time refresh on 401
    if (res.status === 401 && !_retry) {
      const refresh = getRefreshToken()
      if (refresh) {
        try {
          await refreshWithToken(refresh)
          return request(path, { method, json, headers, _retry: true, ...rest })
        } catch (e) {
          // fallthrough to throw below
        }
      }
    }
    const error = new Error('API error')
    error.status = res.status
    error.data = data
    throw error
  }
  return data
}

export const api = {
  // Languages (public)
  listLanguages() {
    return request('/languages/', { method: 'GET' })
  },

  // Groups (vocabulary entries)
  listGroups({ page = 1, q } = {}) {
    const params = new URLSearchParams()
    if (page) params.set('page', String(page))
    if (q) params.set('q', q)
    const query = params.toString() ? `?${params.toString()}` : ''
    return request(`/groups/${query}`, { method: 'GET' })
  },

  getGroup(groupId) {
    return request(`/groups/${groupId}/`, { method: 'GET' })
  },

  createGroup(payload) {
    // payload expects: { entries: [...], emojis: "", tags: [] }
    return request('/groups/', { method: 'POST', json: payload })
  },

  updateGroup(groupId, payload) {
    // payload: { emojis?, tags?, difficulty_level? }
    return request(`/groups/${groupId}/`, { method: 'PUT', json: payload })
  },

  deleteGroup(groupId) {
    return request(`/groups/${groupId}/`, { method: 'DELETE' })
  },

  checkWordExists(word) {
    const params = new URLSearchParams()
    params.set('word', word)
    return request(`/groups/check-word/?${params.toString()}`, { method: 'GET' })
  },

  // Forms (audio generation)
  generateFormAudio(formId) {
    return request(`/forms/${formId}/generate-audio/`, { method: 'POST' })
  },

  uploadFormAudio(formId, file, opts) {
    const form = new FormData()
    form.append('audio_file', file)
    if (opts && opts.source) form.append('source', opts.source)
    return request(`/forms/${formId}/upload-audio/`, { method: 'POST', body: form })
  },

  // Dialogues
  listDialogues({ page = 1, language, groupId } = {}) {
    const params = new URLSearchParams()
    if (page) params.set('page', String(page))
    if (language) params.set('language__code', language)
    if (groupId) params.set('group_id', groupId)
    const query = params.toString() ? `?${params.toString()}` : ''
    return request(`/dialogues/${query}`, { method: 'GET' })
  },

  getDialogue(dialogueId) {
    return request(`/dialogues/${dialogueId}/`, { method: 'GET' })
  },

  createDialogue(payload) {
    return request('/dialogues/', { method: 'POST', json: payload })
  },

  processDialogueJSON(payload) {
    return request('/dialogues/process-json/', { method: 'POST', json: payload })
  },

  updateDialogue(dialogueId, payload) {
    return request(`/dialogues/${dialogueId}/`, { method: 'PATCH', json: payload })
  },

  deleteDialogue(dialogueId) {
    return request(`/dialogues/${dialogueId}/`, { method: 'DELETE' })
  },

  // Dialogue Turns
  createDialogueTurn(payload) {
    return request('/dialogue-turns/', { method: 'POST', json: payload })
  },

  updateDialogueTurn(turnId, payload) {
    return request(`/dialogue-turns/${turnId}/`, { method: 'PATCH', json: payload })
  },

  deleteDialogueTurn(turnId) {
    return request(`/dialogue-turns/${turnId}/`, { method: 'DELETE' })
  },

  renderTurn(turnId, slotValues) {
    return request(`/dialogue-turns/${turnId}/render/`, {
      method: 'POST',
      json: { slot_values: slotValues }
    })
  },

  // Phrase Templates
  listTemplates({ page = 1, language, groupId, pageSize } = {}) {
    const params = new URLSearchParams()
    if (page) params.set('page', String(page))
    if (language) params.set('language__code', language)
    if (groupId) params.set('group_id', groupId)
    if (pageSize) params.set('page_size', String(pageSize))
    const query = params.toString() ? `?${params.toString()}` : ''
    return request(`/phrase-templates/${query}`, { method: 'GET' })
  },

  getTemplate(templateId) {
    return request(`/phrase-templates/${templateId}/`, { method: 'GET' })
  },

  renderTemplate(templateId, slotValues) {
    return request(`/phrase-templates/${templateId}/render/`, {
      method: 'POST',
      json: { slot_values: slotValues }
    })
  },

  refreshTemplateOptions(templateId, payload) {
    // payload example: { slots: { noun: { pos: 'NOUN', features: {...}, tags: [...], has_audio: true } }, save: true }
    return request(`/phrase-templates/${templateId}/refresh-options/`, {
      method: 'POST',
      json: payload || {}
    })
  },

  updateTemplate(templateId, payload) {
    return request(`/phrase-templates/${templateId}/`, { method: 'PATCH', json: payload })
  },

  deleteTemplate(templateId) {
    return request(`/phrase-templates/${templateId}/`, { method: 'DELETE' })
  },

  processPhraseJSON(payload) {
    return request('/phrase-templates/process-json/', { method: 'POST', json: payload })
  },

  // Tags
  listTags() {
    return request('/tags/', { method: 'GET' })
  },

  // Form equivalents across languages
  getFormEquivalents(formId) {
    return request(`/forms/${formId}/equivalents/`, { method: 'GET' })
  },

  // Alphabet Practice
  listAlphabetTexts({ page = 1, language } = {}) {
    const params = new URLSearchParams()
    if (page) params.set('page', String(page))
    if (language) params.set('language__code', language)
    const query = params.toString() ? `?${params.toString()}` : ''
    return request(`/alphabet/texts/${query}`, { method: 'GET' })
  },

  getAlphabetText(textId) {
    return request(`/alphabet/texts/${textId}/`, { method: 'GET' })
  },

  getAlphabetTextPractice(textId) {
    return request(`/alphabet/texts/${textId}/practice/`, { method: 'GET' })
  },

  createAlphabetText(payload) {
    return request('/alphabet/texts/process-json/', { method: 'POST', json: payload })
  },

  tokenizeAlphabetText(payload) {
    // payload: { language_code, text, title?, translation?, save? }
    return request('/alphabet/texts/tokenize/', { method: 'POST', json: payload })
  },

  processAlphabetTranslations(payload) {
    // payload: { language_code, title, sentences: [{text, translation, words: [...]}] }
    return request('/alphabet/texts/process-translations/', { method: 'POST', json: payload })
  },

  deleteAlphabetText(textId) {
    return request(`/alphabet/texts/${textId}/`, { method: 'DELETE' })
  },

  listAlphabetSyllables({ language } = {}) {
    const params = new URLSearchParams()
    if (language) params.set('language__code', language)
    params.set('page_size', '200') // Get all syllables
    const query = params.toString() ? `?${params.toString()}` : ''
    return request(`/alphabet/syllables/${query}`, { method: 'GET' })
  },

  unlockSyllable(syllableId, forUser) {
    const payload = { syllable_id: syllableId }
    if (forUser) payload.for_user = forUser
    return request('/alphabet/unlocked/unlock/', { method: 'POST', json: payload })
  },

  lockSyllable(syllableId, forUser) {
    const payload = { syllable_id: syllableId }
    if (forUser) payload.for_user = forUser
    return request('/alphabet/unlocked/lock/', { method: 'POST', json: payload })
  },

  unlockMultipleSyllables(syllableIds, forUser) {
    const payload = { syllable_ids: syllableIds }
    if (forUser) payload.for_user = forUser
    return request('/alphabet/unlocked/unlock-multiple/', { method: 'POST', json: payload })
  },

  getUnlockedSyllables({ language, forUser } = {}) {
    const params = new URLSearchParams()
    if (language) params.set('syllable__language__code', language)
    if (forUser) params.set('for_user', forUser)
    params.set('page_size', '200')
    const query = params.toString() ? `?${params.toString()}` : ''
    return request(`/alphabet/unlocked/${query}`, { method: 'GET' })
  },

  getAlphabetProgress(language, forUser) {
    const params = new URLSearchParams()
    if (language) params.set('language', language)
    if (forUser) params.set('for_user', forUser)
    const query = params.toString() ? `?${params.toString()}` : ''
    return request(`/alphabet/unlocked/progress/${query}`, { method: 'GET' })
  },

  // Clubs
  listClubs() {
    return request('/clubs/', { method: 'GET' })
  },

  getClub(clubId) {
    return request(`/clubs/${clubId}/`, { method: 'GET' })
  },

  createClub(payload) {
    return request('/clubs/', { method: 'POST', json: payload })
  },

  getClubMembers(clubId) {
    return request(`/clubs/${clubId}/members/`, { method: 'GET' })
  },

  addClubMember(clubId, username) {
    return request(`/clubs/${clubId}/add_member/`, { method: 'POST', json: { username } })
  },

  removeClubMember(clubId, userId) {
    return request(`/clubs/${clubId}/remove_member/`, { method: 'POST', json: { user_id: userId } })
  }
}

export default api
