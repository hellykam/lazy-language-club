import React, { useState, useEffect, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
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
  IconButton,
  TextField,
  Divider,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import RefreshIcon from '@mui/icons-material/Refresh'
import StopIcon from '@mui/icons-material/Stop'
import EditIcon from '@mui/icons-material/Edit'
import SaveIcon from '@mui/icons-material/Save'
import CancelIcon from '@mui/icons-material/Cancel'
import { api } from '../lib/api'
import { speak, canSpeak } from '../lib/tts'

// Language families for grouping
const LANGUAGE_FAMILIES = {
  germanic: { name: 'Germanic', codes: ['en', 'de', 'nl'] },
  romance: { name: 'Romance', codes: ['es', 'fr', 'it', 'pt-br', 'ro'] },
  slavic: { name: 'Slavic', codes: ['ru', 'uk', 'sr'] },
  turkic: { name: 'Turkic', codes: ['tr', 'tt'] },
  'east-asian': { name: 'East Asian', codes: ['ja', 'ko'] },
  other: { name: 'Other', codes: ['ka', 'eo', 'el', 'fa'] },
}

// Map language code to family
function getLanguageFamily(langCode) {
  for (const [familyKey, family] of Object.entries(LANGUAGE_FAMILIES)) {
    if (family.codes.includes(langCode)) return familyKey
  }
  return 'other'
}

// Flag mapping
const FLAGS = {
  en: '🇬🇧', de: '🇩🇪', nl: '🇳🇱',
  es: '🇪🇸', fr: '🇫🇷', it: '🇮🇹', 'pt-br': '🇧🇷', ro: '🇷🇴',
  ru: '🇷🇺', uk: '🇺🇦', sr: '🇷🇸',
  tr: '🇹🇷', tt: '🇷🇺',
  ja: '🇯🇵', ko: '🇰🇷',
  ka: '🇬🇪', eo: '🟢', el: '🇬🇷', fa: '🇮🇷',
}

export default function PhraseDetail() {
  const { groupId } = useParams()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState('')
  const [templates, setTemplates] = useState([])

  // Slot values per template: { templateId: { slotName: formId } }
  const [slotValues, setSlotValues] = useState({})
  // Rendered text per template: { templateId: "rendered text" }
  const [renderedTexts, setRenderedTexts] = useState({})
  // Currently playing template
  const [playingId, setPlayingId] = useState(null)
  // Editing template
  const [editingId, setEditingId] = useState(null)
  const [editText, setEditText] = useState('')
  // Global slot values (from English template): { slotName: formId }
  const [globalSlots, setGlobalSlots] = useState({})
  // Loading state for global sync
  const [syncing, setSyncing] = useState(false)
  const [refreshingAll, setRefreshingAll] = useState(false)

  useEffect(() => {
    loadTemplates()
    return () => {
      window.speechSynthesis?.cancel()
    }
  }, [groupId])

  async function loadTemplates() {
    setLoading(true)
    setError(null)
    try {
      const resp = await api.listTemplates({ groupId, pageSize: 50 })
      const items = resp.results || []
      setTemplates(items)

      // Initialize slot values and render each template
      const initialSlots = {}
      const initialTexts = {}

      for (const tpl of items) {
        const slotOptions = tpl.slot_options_detail || {}
        const defaults = {}

        // Pick first option for each slot
        for (const [slotName, cfg] of Object.entries(slotOptions)) {
          if (Array.isArray(cfg.options) && cfg.options.length > 0) {
            defaults[slotName] = cfg.options[0].id
          }
        }

        initialSlots[tpl.id] = defaults

        // Render with defaults
        if (Object.keys(defaults).length > 0) {
          try {
            const result = await api.renderTemplate(tpl.id, defaults)
            initialTexts[tpl.id] = result.text
          } catch {
            initialTexts[tpl.id] = tpl.template
          }
        } else {
          initialTexts[tpl.id] = tpl.template
        }
      }

      setSlotValues(initialSlots)
      setRenderedTexts(initialTexts)

      // Initialize global slots from English template
      const englishTpl = items.find(t => t.language === 'en')
      if (englishTpl) {
        setGlobalSlots(initialSlots[englishTpl.id] || {})
      }
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to load templates')
    } finally {
      setLoading(false)
    }
  }

  // Group templates by language family
  const groupedTemplates = useMemo(() => {
    const groups = {}
    for (const familyKey of Object.keys(LANGUAGE_FAMILIES)) {
      groups[familyKey] = []
    }

    for (const tpl of templates) {
      const family = getLanguageFamily(tpl.language)
      groups[family].push(tpl)
    }

    // Sort within each family by language code
    for (const familyKey of Object.keys(groups)) {
      const order = LANGUAGE_FAMILIES[familyKey].codes
      groups[familyKey].sort((a, b) => order.indexOf(a.language) - order.indexOf(b.language))
    }

    return groups
  }, [templates])

  // Get representative template for header (prefer English, then other common languages)
  const representative = useMemo(() => {
    const preferredOrder = ['en', 'es', 'de', 'fr', 'it', 'pt-br']
    for (const lang of preferredOrder) {
      const found = templates.find(t => t.language === lang)
      if (found) return found
    }
    return templates[0]
  }, [templates])

  // Get global slot options from English template
  const globalSlotOptions = useMemo(() => {
    const englishTpl = templates.find(t => t.language === 'en')
    if (!englishTpl) return {}
    return englishTpl.slot_options_detail || {}
  }, [templates])

  // Handle global slot change - sync across all languages
  async function handleGlobalSlotChange(slotName, formId) {
    setSyncing(true)
    window.speechSynthesis?.cancel()
    setPlayingId(null)

    try {
      // Get equivalents for this form across all languages
      const { equivalents } = await api.getFormEquivalents(formId)

      // Update global slots
      setGlobalSlots(prev => ({ ...prev, [slotName]: formId }))

      // Update each template with equivalent form
      const newSlotValues = { ...slotValues }
      const newRenderedTexts = { ...renderedTexts }

      for (const tpl of templates) {
        const langCode = tpl.language
        let equivalentFormId = formId // default to source form

        if (langCode === representative?.language) {
          // Source language - use the selected form directly
          equivalentFormId = formId
        } else if (equivalents[langCode]) {
          // Use equivalent form for this language
          equivalentFormId = equivalents[langCode].id
        } else {
          // No equivalent found - keep current or skip
          continue
        }

        // Update slot value for this template
        newSlotValues[tpl.id] = {
          ...newSlotValues[tpl.id],
          [slotName]: equivalentFormId
        }

        // Re-render this template
        try {
          const result = await api.renderTemplate(tpl.id, newSlotValues[tpl.id])
          newRenderedTexts[tpl.id] = result.text
        } catch (e) {
          console.error(`Render failed for ${langCode}:`, e)
        }
      }

      setSlotValues(newSlotValues)
      setRenderedTexts(newRenderedTexts)
    } catch (e) {
      console.error('Global slot change failed:', e)
      setError(e?.data || e?.message || 'Failed to sync slots')
    } finally {
      setSyncing(false)
    }
  }

  async function handleSlotChange(templateId, slotName, formId) {
    // Stop audio if playing this template
    if (playingId === templateId) {
      window.speechSynthesis?.cancel()
      setPlayingId(null)
    }

    const newSlots = { ...slotValues[templateId], [slotName]: formId }
    setSlotValues({ ...slotValues, [templateId]: newSlots })

    // Re-render
    try {
      const result = await api.renderTemplate(templateId, newSlots)
      setRenderedTexts({ ...renderedTexts, [templateId]: result.text })
    } catch (e) {
      console.error('Render failed:', e)
    }
  }

  async function handlePlay(tpl) {
    if (playingId === tpl.id) {
      window.speechSynthesis?.cancel()
      setPlayingId(null)
      return
    }

    window.speechSynthesis?.cancel()

    const text = renderedTexts[tpl.id] || tpl.template
    if (!text) return

    if (!canSpeak(tpl.language)) {
      alert(`TTS not available for: ${tpl.language}`)
      return
    }

    try {
      setPlayingId(tpl.id)
      await speak(text, tpl.language)
      setPlayingId(null)
    } catch (e) {
      console.error('TTS error:', e)
      setPlayingId(null)
    }
  }

  function startEdit(tpl) {
    setEditingId(tpl.id)
    setEditText(tpl.template)
  }

  function cancelEdit() {
    setEditingId(null)
    setEditText('')
  }

  async function saveEdit(tpl) {
    try {
      await api.updateTemplate(tpl.id, { template: editText })
      setSuccess('Template updated')
      setEditingId(null)
      setEditText('')
      // Reload to get fresh data
      await loadTemplates()
      setTimeout(() => setSuccess(''), 3000)
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to save')
    }
  }

  async function handleRefreshOptions(tpl) {
    try {
      // Build a relaxed constraints payload: keep only POS per slot to widen options
      const relaxed = {}
      const sourceSlots = tpl.slots || {}
      Object.entries(sourceSlots).forEach(([name, cfg]) => {
        if (cfg && cfg.pos) relaxed[name] = { pos: cfg.pos }
      })
      await api.refreshTemplateOptions(tpl.id, { slots: relaxed, save: true })
      setSuccess('Slot options refreshed')
      await loadTemplates()
      setTimeout(() => setSuccess(''), 2500)
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to refresh options')
    }
  }

  async function handleRefreshAll() {
    if (!templates || templates.length === 0) return
    setRefreshingAll(true)
    setError('')
    setSuccess('')
    try {
      // Refresh every template with relaxed POS-only constraints
      for (const tpl of templates) {
        const relaxed = {}
        const sourceSlots = tpl.slots || {}
        Object.entries(sourceSlots).forEach(([name, cfg]) => {
          if (cfg && cfg.pos) relaxed[name] = { pos: cfg.pos }
        })
        await api.refreshTemplateOptions(tpl.id, { slots: relaxed, save: true })
      }
      await loadTemplates()
      setSuccess('All slot options refreshed')
      setTimeout(() => setSuccess(''), 2500)
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to refresh all options')
    } finally {
      setRefreshingAll(false)
    }
  }

  function renderTemplateContent(tpl) {
    const template = tpl.template || ''
    const slotOptions = tpl.slot_options_detail || {}
    const currentSlots = slotValues[tpl.id] || {}

    // Parse template and replace {slot} with dropdowns
    const parts = []
    let lastIndex = 0
    const slotRegex = /\{(\w+)\}/g
    let match

    while ((match = slotRegex.exec(template)) !== null) {
      const slotName = match[1]
      const slotConfig = slotOptions[slotName]

      // Text before slot
      if (match.index > lastIndex) {
        parts.push({ type: 'text', content: template.substring(lastIndex, match.index) })
      }

      // Dropdown or placeholder
      if (slotConfig && Array.isArray(slotConfig.options) && slotConfig.options.length > 0) {
        parts.push({
          type: 'dropdown',
          slotName,
          options: slotConfig.options,
          value: currentSlots[slotName] || slotConfig.options[0]?.id
        })
      } else {
        parts.push({ type: 'placeholder', slotName })
      }

      lastIndex = match.index + match[0].length
    }

    // Remaining text
    if (lastIndex < template.length) {
      parts.push({ type: 'text', content: template.substring(lastIndex) })
    }

    return (
      <Box display="flex" flexWrap="wrap" alignItems="center" gap={0.5}>
        {parts.map((part, idx) => {
          if (part.type === 'text') {
            return <Typography key={idx} component="span">{part.content}</Typography>
          } else if (part.type === 'dropdown') {
            return (
              <FormControl key={idx} size="small" sx={{ minWidth: 100 }}>
                <Select
                  value={part.value}
                  onChange={(e) => handleSlotChange(tpl.id, part.slotName, e.target.value)}
                  sx={{ fontSize: '0.95rem' }}
                >
                  {part.options.map(opt => (
                    <MenuItem key={opt.id} value={opt.id}>{opt.text}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            )
          } else {
            return (
              <Chip key={idx} label={`{${part.slotName}}`} size="small" color="warning" variant="outlined" />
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

  if (error && templates.length === 0) {
    return (
      <Box>
        <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>
        <Button variant="outlined" onClick={() => navigate('/phrases')}>Back to Phrases</Button>
      </Box>
    )
  }

  return (
    <Box sx={{ maxWidth: 900, mx: 'auto' }}>
      {/* Header */}
      <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 2 }}>
        <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/phrases')}>
          Back
        </Button>
        <Typography variant="h5">
          {representative?.emojis && <span style={{ marginRight: 8 }}>{representative.emojis}</span>}
          {representative?.template?.substring(0, 50) || 'Phrase Detail'}
        </Typography>
        <Box sx={{ flexGrow: 1 }} />
        <Button
          size="small"
          startIcon={<RefreshIcon />}
          onClick={handleRefreshAll}
          disabled={refreshingAll}
          variant="outlined"
        >
          {refreshingAll ? 'Refreshing…' : 'Refresh all options'}
        </Button>
      </Stack>

      {/* Tags */}
      {representative?.tags?.length > 0 && (
        <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
          {representative.tags.map(tag => (
            <Chip key={tag} label={tag} size="small" />
          ))}
        </Stack>
      )}

      {/* Global slot selectors */}
      {Object.keys(globalSlotOptions).length > 0 && (
        <Card variant="outlined" sx={{ mb: 2, bgcolor: 'action.hover' }}>
          <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
            <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap">
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
                Global:
              </Typography>
              {Object.entries(globalSlotOptions).map(([slotName, cfg]) => (
                cfg.options?.length > 0 && (
                  <Stack key={slotName} direction="row" spacing={0.5} alignItems="center">
                    <Typography variant="caption" color="text.secondary">{slotName}:</Typography>
                    <FormControl size="small" sx={{ minWidth: 120 }}>
                      <Select
                        value={globalSlots[slotName] || cfg.options[0]?.id || ''}
                        onChange={(e) => handleGlobalSlotChange(slotName, e.target.value)}
                        disabled={syncing}
                        sx={{ fontSize: '0.9rem' }}
                      >
                        {cfg.options.map(opt => (
                          <MenuItem key={opt.id} value={opt.id}>{opt.text}</MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Stack>
                )
              ))}
              {syncing && <CircularProgress size={20} />}
            </Stack>
          </CardContent>
        </Card>
      )}

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')}>{success}</Alert>}

      {/* Templates grouped by family */}
      <Stack spacing={3}>
        {Object.entries(LANGUAGE_FAMILIES).map(([familyKey, family]) => {
          const familyTemplates = groupedTemplates[familyKey] || []
          if (familyTemplates.length === 0) return null

          return (
            <Card key={familyKey} variant="outlined">
              <CardContent>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.5, textTransform: 'uppercase', letterSpacing: 1 }}>
                  {family.name}
                </Typography>
                <Stack spacing={1} divider={<Divider />}>
                  {familyTemplates.map(tpl => (
                    <Box key={tpl.id} sx={{ py: 1 }}>
                      <Stack direction="row" alignItems="center" spacing={1.5}>
                        {/* Flag + Language */}
                        <Typography sx={{ fontSize: 20, width: 28 }}>{FLAGS[tpl.language] || '🌐'}</Typography>
                        <Typography sx={{ width: 45, fontWeight: 500, color: 'text.secondary' }}>{tpl.language}</Typography>

                        {/* Template content or edit field */}
                        <Box sx={{ flexGrow: 1 }}>
                          {editingId === tpl.id ? (
                            <TextField
                              fullWidth
                              size="small"
                              value={editText}
                              onChange={(e) => setEditText(e.target.value)}
                              autoFocus
                            />
                          ) : (
                            renderTemplateContent(tpl)
                          )}
                        </Box>

                        {/* Actions */}
                        {editingId === tpl.id ? (
                          <>
                            <IconButton size="small" color="primary" onClick={() => saveEdit(tpl)}><SaveIcon /></IconButton>
                            <IconButton size="small" onClick={cancelEdit}><CancelIcon /></IconButton>
                          </>
                        ) : (
                          <>
                            <IconButton
                              size="small"
                              onClick={() => handlePlay(tpl)}
                              disabled={playingId !== null && playingId !== tpl.id}
                              color={playingId === tpl.id ? 'secondary' : 'default'}
                            >
                              {playingId === tpl.id ? <StopIcon /> : <PlayArrowIcon />}
                            </IconButton>
                            <IconButton size="small" onClick={() => handleRefreshOptions(tpl)} title="Refresh options">
                              <RefreshIcon />
                            </IconButton>
                            <IconButton size="small" onClick={() => startEdit(tpl)}><EditIcon /></IconButton>
                          </>
                        )}
                      </Stack>
                    </Box>
                  ))}
                </Stack>
              </CardContent>
            </Card>
          )
        })}
      </Stack>
    </Box>
  )
}
