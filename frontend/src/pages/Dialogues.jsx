import React from 'react'
import { useSearchParams, Link as RouterLink, useNavigate } from 'react-router-dom'
import api from '../lib/api'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Stack,
  Chip,
  TextField,
  Button,
  Pagination,
  Alert,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogContentText,
} from '@mui/material'
import EditIcon from '@mui/icons-material/Edit'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import DeleteIcon from '@mui/icons-material/Delete'

export default function Dialogues() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [page, setPage] = React.useState(Number(searchParams.get('page') || '1'))
  const [q, setQ] = React.useState(searchParams.get('q') || '')
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState(null)
  const [data, setData] = React.useState({ count: 0, results: [] })
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false)
  const [dialogueToDelete, setDialogueToDelete] = React.useState(null)

  React.useEffect(() => {
    loadDialogues()
  }, [page, q])

  async function loadDialogues() {
    setBusy(true)
    setError(null)
    try {
      // Load only English dialogues for default listing
      const resp = await api.listDialogues({ page, language: 'en' })

      // Group dialogues by group_id (should be one per group when filtering language=en)
      const grouped = {}
      resp.results?.forEach(dialogue => {
        const gid = dialogue.group_id
        if (!grouped[gid]) {
          grouped[gid] = []
        }
        grouped[gid].push(dialogue)
      })

      // Convert to array and get representative data
      const groups = Object.keys(grouped).map(gid => {
        const dialogues = grouped[gid]
        const first = dialogues[0]
        // Try to find English dialogue for display
        const englishDialogue = dialogues.find(d => d.language === 'en')
        const displayDialogue = englishDialogue || first

        return {
          group_id: gid,
          dialogues,
          id: displayDialogue.id, // Prefer English for Practice navigation
          title: displayDialogue.title || 'Untitled Dialogue',
          context: displayDialogue.context || '',
          turn_count: displayDialogue.turns?.length || 0,
          language_count: dialogues.length,
          emojis: first.emojis || '',
          tags: first.tags || [],
          difficulty_level: first.difficulty_level,
          created_at: first.created_at,
        }
      })

      // Filter by search query
      let filtered = groups
      if (q.trim()) {
        const lowerQ = q.toLowerCase()
        filtered = groups.filter(g =>
          g.title.toLowerCase().includes(lowerQ) ||
          g.context.toLowerCase().includes(lowerQ) ||
          g.tags.some(tag => tag.toLowerCase().includes(lowerQ))
        )
      }

      setData({
        count: filtered.length,
        results: filtered,
      })
      setSearchParams(prev => {
        const obj = new URLSearchParams(prev)
        obj.set('page', String(page))
        if (q) obj.set('q', q); else obj.delete('q')
        return obj
      })
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to load dialogues')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(groupId) {
    setBusy(true)
    try {
      // Delete all dialogues in the group
      const group = data.results.find(g => g.group_id === groupId)
      for (const dialogue of group.dialogues) {
        await api.deleteDialogue(dialogue.id)
      }
      setDeleteDialogOpen(false)
      setDialogueToDelete(null)
      await loadDialogues() // Reload list
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to delete dialogue')
    } finally {
      setBusy(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil((data.count || 0) / 10))

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ xs: 'stretch', sm: 'center' }} sx={{ mb: 2 }}>
        <Typography variant="h5" sx={{ flexGrow: 1 }}>Dialogues</Typography>
        <TextField
          size="small"
          placeholder="Search dialogues..."
          value={q}
          onChange={(e) => { setPage(1); setQ(e.target.value) }}
          autoComplete="off"
          name="dialogue_search"
          spellCheck={false}
        />
        <Button component={RouterLink} to="/dialogues/new" variant="contained">+ Create Dialogue</Button>
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {typeof error === 'string' ? error : JSON.stringify(error)}
        </Alert>
      )}

      {busy && <Typography>Loading...</Typography>}

      <Stack spacing={2}>
        {data.results?.map(group => (
          <Card key={group.group_id} variant="outlined">
            <CardContent>
              <Stack spacing={1}>
                <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" sx={{ flexGrow: 1 }}>
                    <Typography sx={{ fontSize: 28 }}>{group.emojis || '💬'}</Typography>
                    <Typography variant="h6">{group.title}</Typography>
                    {group.tags?.length > 0 && (
                      <Stack direction="row" spacing={0.5}>
                        {group.tags.map(tag => (
                          <Chip key={tag} label={tag} size="small" variant="filled" />
                        ))}
                      </Stack>
                    )}
                  </Stack>
                  <Stack direction="row" spacing={1}>
                    <IconButton
                      size="small"
                      color="primary"
                      onClick={() => navigate(`/practice/${group.id}`)}
                      title="Practice"
                    >
                      <PlayArrowIcon />
                    </IconButton>
                    <IconButton
                      size="small"
                      onClick={() => navigate(`/dialogues/${group.group_id}/edit`)}
                      title="Edit"
                    >
                      <EditIcon />
                    </IconButton>
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => {
                        setDialogueToDelete(group)
                        setDeleteDialogOpen(true)
                      }}
                      title="Delete"
                    >
                      <DeleteIcon />
                    </IconButton>
                  </Stack>
                </Stack>
                {group.context && (
                  <Typography variant="body2" color="text.secondary">
                    {group.context}
                  </Typography>
                )}
                <Stack direction="row" spacing={2} alignItems="center">
                  <Typography variant="caption" color="text.secondary">
                    👥 {group.turn_count} turn{group.turn_count !== 1 ? 's' : ''}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    🌍 {group.language_count} language{group.language_count !== 1 ? 's' : ''}
                  </Typography>
                  {group.difficulty_level && (
                    <Chip label={`Level ${group.difficulty_level}`} size="small" variant="outlined" />
                  )}
                  <Typography variant="caption" color="text.secondary">
                    📅 {new Date(group.created_at).toLocaleDateString()}
                  </Typography>
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        ))}
      </Stack>

      {data.results?.length === 0 && !busy && (
        <Card variant="outlined">
          <CardContent>
            <Typography color="text.secondary">
              No dialogues found. {q ? 'Try a different search.' : 'Create your first dialogue!'}
            </Typography>
          </CardContent>
        </Card>
      )}

      {totalPages > 1 && (
        <Stack alignItems="center" sx={{ mt: 2 }}>
          <Pagination count={totalPages} page={page} onChange={(_, p) => setPage(p)} disabled={busy} />
        </Stack>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Delete Dialogue?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete "{dialogueToDelete?.title}"? This will remove it from all languages.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button onClick={() => handleDelete(dialogueToDelete?.group_id)} color="error" variant="contained">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
