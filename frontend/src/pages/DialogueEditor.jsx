import React, { useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate, Link as RouterLink } from 'react-router-dom'
import api from '../lib/api'
import {
  Box,
  Stack,
  Typography,
  Alert,
  Button,
  Card,
  CardContent,
  TextField,
  Chip,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Divider,
  Paper,
  IconButton,
  Checkbox,
  FormControlLabel,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import DeleteIcon from '@mui/icons-material/Delete'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'

const SPEAKERS = ['Speaker', 'Customer', 'Waiter', 'Person A', 'Person B', 'Teacher', 'Student']

export default function DialogueEditor() {
  const { groupId } = useParams()
  const navigate = useNavigate()

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [dialogues, setDialogues] = useState([])
  const [selectedLanguage, setSelectedLanguage] = useState('en')

  // Metadata (for selected language dialogue)
  const [title, setTitle] = useState('')
  const [context, setContext] = useState('')
  const [emojis, setEmojis] = useState('')
  const [tags, setTags] = useState('')
  const [difficulty, setDifficulty] = useState(1)
  // Only non-translatable metadata is editable (emojis, tags, difficulty)

  // Turns (for selected language dialogue)
  const [turns, setTurns] = useState([])

  // Phrase picker (English only)
  const [phraseSearch, setPhraseSearch] = useState('')
  const [availablePhrases, setAvailablePhrases] = useState([])

  const selectedDialogue = useMemo(() => {
    if (!dialogues?.length) return null
    const en = dialogues.find(d => d.language === selectedLanguage)
    return en || dialogues[0]
  }, [dialogues, selectedLanguage])

  useEffect(() => {
    loadGroup()
    loadPhrases()
  }, [groupId])

  useEffect(() => {
    if (!selectedDialogue) return
    setTitle(selectedDialogue.title || '')
    setContext(selectedDialogue.context || '')
    setEmojis(selectedDialogue.emojis || '')
    setDifficulty(selectedDialogue.difficulty_level || 1)
    setTags((selectedDialogue.tags || []).join(', '))
    const sortedTurns = [...(selectedDialogue.turns || [])].sort((a,b) => (a.order||0)-(b.order||0))
    setTurns(sortedTurns)
  }, [selectedDialogue])

  async function loadGroup() {
    setBusy(true)
    setError('')
    try {
      const resp = await api.listDialogues({ groupId })
      const results = Array.isArray(resp.results) ? resp.results : []
      // Prefer English by default
      setSelectedLanguage(results.some(d => d.language === 'en') ? 'en' : (results[0]?.language || 'en'))
      setDialogues(results)
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to load dialogues')
    } finally {
      setBusy(false)
    }
  }

  async function loadPhrases() {
    try {
      const resp = await api.listTemplates({ language: 'en' })
      const grouped = {}
      resp.results?.forEach(t => {
        const gid = t.group_id
        if (!grouped[gid]) grouped[gid] = []
        grouped[gid].push(t)
      })
      const items = Object.keys(grouped).map(gid => {
        const templates = grouped[gid]
        const en = templates.find(t => t.language === 'en') || templates[0]
        return {
          group_id: gid,
          templates,
          id: en.id,
          title: en.title || en.template || 'Untitled',
          template_preview: en.template || '',
          emojis: en.emojis || '',
          tags: en.tags || [],
        }
      })
      setAvailablePhrases(items)
    } catch (e) {
      // non-fatal
      console.warn('Failed to load phrases', e)
    }
  }

  const filteredPhrases = useMemo(() => {
    const q = phraseSearch.trim().toLowerCase()
    if (!q) return availablePhrases
    return availablePhrases.filter(p => (
      p.title.toLowerCase().includes(q) ||
      p.template_preview.toLowerCase().includes(q) ||
      p.tags.some(t => t.toLowerCase().includes(q))
    ))
  }, [phraseSearch, availablePhrases])

  function moveTurn(turnId, dir) {
    setTurns(prev => {
      const idx = prev.findIndex(t => t.id === turnId)
      if (idx < 0) return prev
      const j = dir === 'up' ? idx - 1 : idx + 1
      if (j < 0 || j >= prev.length) return prev
      const next = [...prev]
      ;[next[idx], next[j]] = [next[j], next[idx]]
      return next.map((t, i) => ({ ...t, order: i + 1 }))
    })
  }

  function updateSpeaker(turnId, speaker) {
    setTurns(prev => prev.map(t => t.id === turnId ? { ...t, speaker } : t))
  }

  async function saveTurnOrderAndSpeakers() {
    // Propagate order and speakers across ALL languages automatically
    if (!selectedDialogue) return
    setBusy(true)
    setSuccess('')
    setError('')
    try {
      // Build canonical sequence from selected language using template group IDs
      const sequence = turns.map(t => ({
        tplGroupId: t.template_detail?.group_id || null,
        speaker: t.speaker,
        order: t.order,
      }))

      // Update selected language turns first
      for (const t of turns) {
        await api.updateDialogueTurn(t.id, { order: t.order, speaker: t.speaker })
      }

      // Apply to all other languages by matching on template group_id
      for (const d of dialogues) {
        if (d.id === selectedDialogue.id) continue
        const dTurns = (d.turns || [])
        for (const item of sequence) {
          if (!item.tplGroupId) continue
          const match = dTurns.find(x => x.template_detail?.group_id === item.tplGroupId)
          if (match) {
            await api.updateDialogueTurn(match.id, { order: item.order, speaker: item.speaker })
          }
        }
      }

      await loadGroup()
      setSuccess('Turns updated and propagated to all languages')
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to update turns')
    } finally {
      setBusy(false)
    }
  }

  async function deleteTurn(turnId) {
    // Delete matching turn across ALL languages by template group id, and re-sequence orders
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const target = turns.find(t => t.id === turnId)
      const tplGroupId = target?.template_detail?.group_id
      if (!tplGroupId) {
        await api.deleteDialogueTurn(turnId)
        setTurns(prev => prev.filter(t => t.id !== turnId).map((t, i) => ({ ...t, order: i + 1 })))
        setSuccess('Turn deleted (current language)')
        return
      }

      // Delete in every language
      for (const d of dialogues) {
        const dTurns = (d.turns || [])
        const match = dTurns.find(x => x.template_detail?.group_id === tplGroupId)
        if (match) {
          await api.deleteDialogueTurn(match.id)
        }
      }

      // Resequence orders consistently following the current selection minus deleted
      const remaining = turns.filter(t => t.id !== turnId)
      const canonical = remaining.map((t, idx) => ({
        tplGroupId: t.template_detail?.group_id || null,
        speaker: t.speaker,
        order: idx + 1,
      }))

      // Apply resequencing to all languages
      for (const d of dialogues) {
        const dTurns = (d.turns || [])
        for (const item of canonical) {
          if (!item.tplGroupId) continue
          const match = dTurns.find(x => x.template_detail?.group_id === item.tplGroupId)
          if (match) {
            await api.updateDialogueTurn(match.id, { order: item.order, speaker: item.speaker })
          }
        }
      }

      await loadGroup()
      setSuccess('Turn deleted and synchronized across languages')
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to delete turn')
    } finally {
      setBusy(false)
    }
  }

  async function addPhraseAsTurn(phrase) {
    // Add this phrase as a new turn across ALL languages in the group when possible
    if (!selectedDialogue) return
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      // Fetch all templates for this phrase group to map language -> template
      const tplResp = await api.listTemplates({ groupId: phrase.group_id })
      const tplByLang = {}
      ;(tplResp.results || []).forEach(t => { tplByLang[t.language] = t })

      let added = 0
      const skipped = []

      // Determine the new order based on the selected dialogue's next position
      const nextOrder = (turns.reduce((m, t) => Math.max(m, t.order || 0), 0) || 0) + 1

      for (const d of dialogues) {
        const tpl = tplByLang[d.language]
        if (!tpl) {
          skipped.push(d.language)
          continue
        }
        await api.createDialogueTurn({
          dialogue: d.id,
          template: tpl.id,
          speaker: 'Speaker',
          order: nextOrder,
          default_slots: {},
        })
        added++
      }

      // Refresh current selection
      await loadGroup()
      setSuccess(`Turn added in ${added} language(s)` + (skipped.length ? `; missing: ${skipped.join(', ')}` : ''))
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to add turn')
    } finally {
      setBusy(false)
    }
  }

  async function saveMetadata() {
    // Save only non-translatable fields and propagate to all languages
    if (!selectedDialogue) return
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const perPayload = {
        emojis,
        difficulty_level: difficulty,
        tags: tags.split(',').map(t => t.trim()).filter(Boolean),
      }
      for (const d of dialogues) {
        await api.updateDialogue(d.id, perPayload)
      }
      await loadGroup()
      setSuccess('Metadata saved (emojis/tags/difficulty)')
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to save metadata')
    } finally {
      setBusy(false)
    }
  }

  if (!dialogues || dialogues.length === 0) {
    return (
      <Box>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Typography>No dialogues found for this group.</Typography>
        <Button variant="outlined" component={RouterLink} to="/dialogues" sx={{ mt: 2 }}>Back to Dialogues</Button>
      </Box>
    )
  }

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto', py: 2 }}>
      <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 2 }}>
        <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/dialogues')}>Back</Button>
        <Typography variant="h5">Edit Dialogue</Typography>
        <Box sx={{ flexGrow: 1 }} />
        <Button variant="contained" startIcon={<PlayArrowIcon />} onClick={() => navigate(`/practice/${selectedDialogue.id}`)}>Practice</Button>
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')}>{success}</Alert>}

      {/* Language selector */}
      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }}>
        <FormControl size="small" sx={{ minWidth: 200 }}>
          <InputLabel>Language</InputLabel>
          <Select label="Language" value={selectedLanguage} onChange={e => setSelectedLanguage(e.target.value)}>
            {dialogues.map(d => (
              <MenuItem key={d.id} value={d.language}>{d.language}</MenuItem>
            ))}
          </Select>
        </FormControl>
        <Chip label={`Total languages: ${dialogues.length}`} size="small" />
      </Stack>

      {/* Metadata */}
      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>Metadata (non-translatable)</Typography>
          <Stack spacing={2}>
            {/* Read-only, translated fields */}
            <Box>
              <Typography variant="subtitle2" color="text.secondary">Title (per-language)</Typography>
              <Typography variant="body1">{title || 'Untitled'}</Typography>
            </Box>
            <Box>
              <Typography variant="subtitle2" color="text.secondary">Context (per-language)</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                {context || 'No context'}
              </Typography>
            </Box>
            <Stack direction="row" spacing={2}>
              <TextField label="Emojis" value={emojis} onChange={e => setEmojis(e.target.value)} sx={{ width: 160 }} />
              <TextField label="Difficulty" type="number" inputProps={{ min: 1, max: 5 }} value={difficulty} onChange={e => setDifficulty(Number(e.target.value))} sx={{ width: 140 }} />
              <TextField label="Tags (comma-separated)" value={tags} onChange={e => setTags(e.target.value)} fullWidth />
            </Stack>
            <Stack direction="row" spacing={2} justifyContent="flex-end">
              <Button onClick={saveMetadata} variant="contained" disabled={busy}>Save Metadata</Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {/* Turns */}
      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>Turns ({selectedLanguage})</Typography>
          {turns.length === 0 ? (
            <Typography color="text.secondary">No turns yet.</Typography>
          ) : (
            <Stack spacing={1}>
              {turns.map((t, idx) => (
                <Paper key={t.id} variant="outlined" sx={{ p: 1.5 }}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography sx={{ width: 28, textAlign: 'right', fontWeight: 600 }}>{t.order}.</Typography>
                    <FormControl size="small" sx={{ minWidth: 160 }}>
                      <InputLabel>Speaker</InputLabel>
                      <Select label="Speaker" value={t.speaker} onChange={e => updateSpeaker(t.id, e.target.value)}>
                        {SPEAKERS.map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                      </Select>
                    </FormControl>
                    <Box sx={{ flexGrow: 1 }}>
                      <Typography>{t.template_detail?.template || t.free_text || t.text}</Typography>
                    </Box>
                    <IconButton size="small" onClick={() => moveTurn(t.id, 'up')} disabled={idx === 0}><ArrowUpwardIcon /></IconButton>
                    <IconButton size="small" onClick={() => moveTurn(t.id, 'down')} disabled={idx === turns.length - 1}><ArrowDownwardIcon /></IconButton>
                    <IconButton size="small" color="error" onClick={() => deleteTurn(t.id)}><DeleteIcon /></IconButton>
                  </Stack>
                </Paper>
              ))}
            </Stack>
          )}
          <Stack direction="row" spacing={2} justifyContent="flex-end" sx={{ mt: 2 }}>
            <Button onClick={saveTurnOrderAndSpeakers} variant="contained" disabled={busy || turns.length === 0}>Save Turns</Button>
          </Stack>
        </CardContent>
      </Card>

      {/* Add phrase as new turn (English or selected language) */}
      <Card variant="outlined">
        <CardContent>
          <Typography variant="h6" gutterBottom>Add Turn from Phrase</Typography>
          <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }}>
            <TextField size="small" value={phraseSearch} onChange={e => setPhraseSearch(e.target.value)} placeholder="Search phrases..." sx={{ width: 300 }} />
          </Stack>
          <Stack spacing={1}>
            {filteredPhrases.map(p => (
              <Paper key={p.group_id} variant="outlined" sx={{ p: 1.25, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }} onClick={() => addPhraseAsTurn(p)}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography sx={{ fontSize: 20 }}>{p.emojis || '💬'}</Typography>
                  <Box sx={{ flexGrow: 1 }}>
                    <Typography>{p.title}</Typography>
                    <Typography variant="caption" color="text.secondary">{p.template_preview}</Typography>
                  </Box>
                  {p.tags?.length > 0 && (
                    <Stack direction="row" spacing={0.5}>
                      {p.tags.slice(0, 3).map(tag => <Chip key={tag} size="small" label={tag} />)}
                    </Stack>
                  )}
                </Stack>
              </Paper>
            ))}
          </Stack>
        </CardContent>
      </Card>
    </Box>
  )
}
