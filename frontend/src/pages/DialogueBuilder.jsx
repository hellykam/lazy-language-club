import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../lib/api'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Stack,
  TextField,
  Button,
  Alert,
  Chip,
  IconButton,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Divider,
  Paper,
} from '@mui/material'
import DeleteIcon from '@mui/icons-material/Delete'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'

const SPEAKERS = ['Speaker', 'Customer', 'Waiter', 'Person A', 'Person B', 'Teacher', 'Student']

export default function DialogueBuilder() {
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [emojis, setEmojis] = useState('')
  const [tags, setTags] = useState('')
  const [difficulty, setDifficulty] = useState(1)
  const [context, setContext] = useState('')

  const [turns, setTurns] = useState([])
  const [availablePhrases, setAvailablePhrases] = useState([])
  const [phraseSearch, setPhraseSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Load available phrases (English only for display)
  useEffect(() => {
    async function loadPhrases() {
      try {
        const resp = await api.listTemplates({ language: 'en' })

        // Group by group_id to avoid duplicates
        const grouped = {}
        resp.results?.forEach(template => {
          const gid = template.group_id
          if (!grouped[gid]) {
            grouped[gid] = []
          }
          grouped[gid].push(template)
        })

        // Get one representative per group (prefer English)
        const phrases = Object.keys(grouped).map(gid => {
          const templates = grouped[gid]
          const displayTemplate = templates[0] // already English-only

          return {
            group_id: gid,
            // Only English template loaded for display; we'll fetch all on save
            templates,
            title: displayTemplate.title || displayTemplate.template || 'Untitled',
            template_preview: displayTemplate.template || '',
            emojis: displayTemplate.emojis || '',
            tags: displayTemplate.tags || [],
          }
        })

        setAvailablePhrases(phrases)
      } catch (e) {
        setError('Failed to load phrases: ' + (e?.message || e?.data))
      }
    }
    loadPhrases()
  }, [])

  function addPhrase(phrase) {
    setTurns(prev => [
      ...prev,
      {
        id: Date.now() + Math.random(), // Temporary client ID
        phrase_group_id: phrase.group_id,
        phrase,
        speaker: 'Speaker',
        order: prev.length + 1,
      }
    ])
  }

  function removeTurn(turnId) {
    setTurns(prev => prev.filter(t => t.id !== turnId).map((t, idx) => ({ ...t, order: idx + 1 })))
  }

  function moveTurnUp(turnId) {
    setTurns(prev => {
      const idx = prev.findIndex(t => t.id === turnId)
      if (idx <= 0) return prev
      const newTurns = [...prev]
      ;[newTurns[idx - 1], newTurns[idx]] = [newTurns[idx], newTurns[idx - 1]]
      return newTurns.map((t, i) => ({ ...t, order: i + 1 }))
    })
  }

  function moveTurnDown(turnId) {
    setTurns(prev => {
      const idx = prev.findIndex(t => t.id === turnId)
      if (idx >= prev.length - 1) return prev
      const newTurns = [...prev]
      ;[newTurns[idx], newTurns[idx + 1]] = [newTurns[idx + 1], newTurns[idx]]
      return newTurns.map((t, i) => ({ ...t, order: i + 1 }))
    })
  }

  function updateSpeaker(turnId, speaker) {
    setTurns(prev => prev.map(t => t.id === turnId ? { ...t, speaker } : t))
  }

  async function handleSave() {
    if (!title.trim()) {
      setError('Please enter a title')
      return
    }
    if (turns.length === 0) {
      setError('Please add at least one phrase to the dialogue')
      return
    }

    setLoading(true)
    setError('')
    try {
      // Create dialogues across ALL available languages for the selected phrases.
      if (turns.length === 0) {
        setError('Please add at least one phrase to the dialogue')
        return
      }

      // Fetch full template sets per selected phrase group (to get all languages)
      const byGroup = {}
      for (const turn of turns) {
        const gid = turn.phrase.group_id
        if (!byGroup[gid]) {
          const resp = await api.listTemplates({ groupId: gid })
          byGroup[gid] = Array.isArray(resp.results) ? resp.results : []
        }
      }

      // Build the set of languages present across selected phrases (union)
      const allLanguages = new Set()
      Object.values(byGroup).forEach(tpls => {
        tpls.forEach(t => allLanguages.add(t.language))
      })

      if (allLanguages.size === 0) {
        setError('No languages found in selected phrases')
        return
      }

      const group_id = crypto.randomUUID()
      const tagsArray = tags.split(',').map(t => t.trim()).filter(Boolean)

      // Create a dialogue per language
      const createdByLang = {}
      for (const lang of allLanguages) {
        const dialogueData = {
          group_id,
          language: lang,
          title,
          context,
          emojis,
          tags: tagsArray,
          difficulty_level: difficulty,
        }
        const dialogue = await api.createDialogue(dialogueData)
        createdByLang[lang] = dialogue

        // Create turns for this language when a matching template exists
        for (const turn of turns) {
          const gid = turn.phrase.group_id
          const template = (byGroup[gid] || []).find(t => t.language === lang)
          if (template) {
            await api.createDialogueTurn({
              dialogue: dialogue.id,
              template: template.id,
              speaker: turn.speaker,
              order: turn.order,
              default_slots: {},
            })
          }
        }
      }

      setSuccess('Dialogue created successfully!')
      setTimeout(() => navigate('/dialogues'), 1500)
    } catch (e) {
      setError('Failed to create dialogue: ' + (e?.message || e?.data || JSON.stringify(e)))
    } finally {
      setLoading(false)
    }
  }

  const filteredPhrases = phraseSearch.trim()
    ? availablePhrases.filter(p =>
        p.title.toLowerCase().includes(phraseSearch.toLowerCase()) ||
        p.template_preview.toLowerCase().includes(phraseSearch.toLowerCase())
      )
    : availablePhrases

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto', py: 3 }}>
      <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 3 }}>
        <Button variant="outlined" onClick={() => navigate('/dialogues')}>
          ← Back
        </Button>
        <Typography variant="h5">Create Dialogue</Typography>
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}

      {/* Metadata */}
      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Stack spacing={2}>
            <TextField
              label="Title"
              value={title}
              onChange={e => setTitle(e.target.value)}
              fullWidth
              required
            />
            <Stack direction="row" spacing={2}>
              <TextField
                label="Emojis"
                value={emojis}
                onChange={e => setEmojis(e.target.value)}
                placeholder="🍽️"
                sx={{ width: 150 }}
              />
              <TextField
                label="Difficulty"
                type="number"
                value={difficulty}
                onChange={e => setDifficulty(Number(e.target.value))}
                inputProps={{ min: 1, max: 5 }}
                sx={{ width: 120 }}
              />
              <TextField
                label="Tags (comma-separated)"
                value={tags}
                onChange={e => setTags(e.target.value)}
                placeholder="food, ordering"
                fullWidth
              />
            </Stack>
            <TextField
              label="Context (optional)"
              value={context}
              onChange={e => setContext(e.target.value)}
              placeholder="Practice ordering food at a restaurant"
              multiline
              rows={2}
              fullWidth
            />
          </Stack>
        </CardContent>
      </Card>

      {/* Dialogue Turns */}
      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Dialogue Turns {turns.length > 0 && `(${turns.length})`}
          </Typography>
          {turns.length === 0 ? (
            <Typography color="text.secondary">
              No turns yet. Add phrases from the list below.
            </Typography>
          ) : (
            <Stack spacing={2}>
              {turns.map((turn, idx) => (
                <Paper key={turn.id} elevation={1} sx={{ p: 2 }}>
                  <Stack direction="row" spacing={2} alignItems="center">
                    <Typography sx={{ minWidth: 30, fontWeight: 'bold' }}>
                      {turn.order}.
                    </Typography>
                    <FormControl sx={{ minWidth: 150 }}>
                      <InputLabel size="small">Speaker</InputLabel>
                      <Select
                        size="small"
                        value={turn.speaker}
                        label="Speaker"
                        onChange={e => updateSpeaker(turn.id, e.target.value)}
                      >
                        {SPEAKERS.map(s => (
                          <MenuItem key={s} value={s}>{s}</MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <Box sx={{ flexGrow: 1 }}>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Typography sx={{ fontSize: 20 }}>{turn.phrase.emojis}</Typography>
                        <Typography>{turn.phrase.title}</Typography>
                      </Stack>
                      <Typography variant="caption" color="text.secondary">
                        {turn.phrase.template_preview}
                      </Typography>
                    </Box>
                    <Stack direction="row" spacing={0.5}>
                      <IconButton
                        size="small"
                        onClick={() => moveTurnUp(turn.id)}
                        disabled={idx === 0}
                      >
                        <ArrowUpwardIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() => moveTurnDown(turn.id)}
                        disabled={idx === turns.length - 1}
                      >
                        <ArrowDownwardIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => removeTurn(turn.id)}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Stack>
                  </Stack>
                </Paper>
              ))}
            </Stack>
          )}
        </CardContent>
      </Card>

      <Divider sx={{ my: 3 }} />

      {/* Available Phrases */}
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2}>
            <Stack direction="row" spacing={2} alignItems="center">
              <Typography variant="h6" sx={{ flexGrow: 1 }}>
                Available Phrases
              </Typography>
              <TextField
                size="small"
                placeholder="Search..."
                value={phraseSearch}
                onChange={e => setPhraseSearch(e.target.value)}
                sx={{ width: 250 }}
              />
            </Stack>

            {filteredPhrases.length === 0 ? (
              <Typography color="text.secondary">
                No phrases found. Create phrases first using Phrase Wizard.
              </Typography>
            ) : (
              <Stack spacing={1}>
                {filteredPhrases.map(phrase => (
                  <Paper
                    key={phrase.group_id}
                    elevation={0}
                    sx={{
                      p: 1.5,
                      border: '1px solid',
                      borderColor: 'divider',
                      cursor: 'pointer',
                      '&:hover': { bgcolor: 'action.hover' },
                    }}
                    onClick={() => addPhrase(phrase)}
                  >
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography sx={{ fontSize: 20 }}>{phrase.emojis || '💬'}</Typography>
                      <Box sx={{ flexGrow: 1 }}>
                        <Typography variant="body1">{phrase.title}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {phrase.template_preview}
                        </Typography>
                      </Box>
                      {phrase.tags?.length > 0 && (
                        <Stack direction="row" spacing={0.5}>
                          {phrase.tags.slice(0, 2).map(tag => (
                            <Chip key={tag} label={tag} size="small" />
                          ))}
                        </Stack>
                      )}
                    </Stack>
                  </Paper>
                ))}
              </Stack>
            )}
          </Stack>
        </CardContent>
      </Card>

      {/* Actions */}
      <Stack direction="row" spacing={2} justifyContent="flex-end" sx={{ mt: 3 }}>
        <Button variant="outlined" onClick={() => navigate('/dialogues')}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSave}
          disabled={loading || turns.length === 0}
        >
          {loading ? 'Saving...' : 'Save Dialogue'}
        </Button>
      </Stack>
    </Box>
  )
}
