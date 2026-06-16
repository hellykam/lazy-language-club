import React from 'react'
import { useSearchParams, Link as RouterLink, useNavigate } from 'react-router-dom'
import api from '../lib/api'
import {
  Box,
  Card,
  CardContent,
  CardActionArea,
  Typography,
  Stack,
  Chip,
  TextField,
  Button,
  Pagination,
  Alert,
  IconButton,
  Tooltip,
} from '@mui/material'
import DeleteIcon from '@mui/icons-material/Delete'

export default function Phrases() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [page, setPage] = React.useState(Number(searchParams.get('page') || '1'))
  const [q, setQ] = React.useState(searchParams.get('q') || '')
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState(null)
  const [data, setData] = React.useState({ count: 0, results: [] })
  const [deleting, setDeleting] = React.useState(null) // group_id being deleted

  async function handleDelete(group, e) {
    e.stopPropagation()
    if (!window.confirm(`Delete this phrase group and all its translations?`)) return

    setDeleting(group.group_id)
    setError(null)
    try {
      // Load ALL templates in this group (not just English)
      const allTemplates = await api.listTemplates({ groupId: group.group_id, pageSize: 50 })
      const templates = allTemplates.results || []

      // Delete all templates in this group
      for (const template of templates) {
        await api.deleteTemplate(template.id)
      }
      // Remove from local state
      setData(prev => ({
        ...prev,
        results: prev.results.filter(g => g.group_id !== group.group_id),
        count: prev.count - 1,
      }))
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to delete')
    } finally {
      setDeleting(null)
    }
  }

  React.useEffect(() => {
    let ignore = false
    async function load() {
      setBusy(true)
      setError(null)
      try {
        // Show only English phrases by default
        const resp = await api.listTemplates({ page, language: 'en' })
        if (!ignore) {
          // Group templates by group_id
          const grouped = {}
          resp.results?.forEach(template => {
            const gid = template.group_id
            if (!grouped[gid]) {
              grouped[gid] = []
            }
            grouped[gid].push(template)
          })

          // Convert to array and get representative data from first template
          const groups = Object.keys(grouped).map(gid => {
            const templates = grouped[gid]
            const first = templates[0]
            // Try to find English template for display
            const englishTemplate = templates.find(t => t.language === 'en')
            const displayTemplate = englishTemplate || first

            return {
              group_id: gid,
              templates,
              title: displayTemplate.title || displayTemplate.template || 'Untitled',
              template_preview: displayTemplate.template || '',
              language_count: templates.length,
              emojis: first.emojis || '',
              tags: first.tags || [],
              created_at: first.created_at,
            }
          })

          // Filter by search query
          let filtered = groups
          if (q.trim()) {
            const lowerQ = q.toLowerCase()
            filtered = groups.filter(g =>
              g.title.toLowerCase().includes(lowerQ) ||
              g.template_preview.toLowerCase().includes(lowerQ) ||
              g.tags.some(tag => tag.toLowerCase().includes(lowerQ))
            )
          }

          setData({
            count: filtered.length,
            results: filtered,
          })
        }
      } catch (e) {
        if (!ignore) setError(e?.data || e?.message || 'Failed to load phrases')
      } finally {
        if (!ignore) setBusy(false)
      }
    }
    load()
    setSearchParams(prev => {
      const obj = new URLSearchParams(prev)
      obj.set('page', String(page))
      if (q) obj.set('q', q); else obj.delete('q')
      return obj
    })
    return () => { ignore = true }
  }, [page, q, setSearchParams])

  const totalPages = Math.max(1, Math.ceil((data.count || 0) / 10))

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ xs: 'stretch', sm: 'center' }} sx={{ mb: 2 }}>
        <Typography variant="h5" sx={{ flexGrow: 1 }}>Phrases</Typography>
        <TextField
          size="small"
          placeholder="Search phrases..."
          value={q}
          onChange={(e) => { setPage(1); setQ(e.target.value) }}
          autoComplete="off"
          name="phrase_search"
          spellCheck={false}
        />
        <Button component={RouterLink} to="/phrase-wizard" variant="contained">+ Add Phrase</Button>
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {typeof error === 'string' ? error : JSON.stringify(error)}
        </Alert>
      )}

      {busy && <Typography>Loading...</Typography>}

      <Stack spacing={2}>
        {data.results?.map(group => (
          <Card key={group.group_id} variant="outlined">
            <Stack direction="row">
              <CardActionArea onClick={() => navigate(`/phrases/${group.group_id}`)} sx={{ flexGrow: 1 }}>
                <CardContent>
                  <Stack spacing={1}>
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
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
                    <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                      {group.template_preview}
                    </Typography>
                    <Stack direction="row" spacing={2} alignItems="center">
                      <Typography variant="caption" color="text.secondary">
                        📅 {new Date(group.created_at).toLocaleDateString()}
                      </Typography>
                    </Stack>
                  </Stack>
                </CardContent>
              </CardActionArea>
              <Box sx={{ display: 'flex', alignItems: 'center', px: 1 }}>
                <Tooltip title="Delete phrase group">
                  <IconButton
                    color="error"
                    onClick={(e) => handleDelete(group, e)}
                    disabled={deleting === group.group_id}
                  >
                    <DeleteIcon />
                  </IconButton>
                </Tooltip>
              </Box>
            </Stack>
          </Card>
        ))}
      </Stack>

      {data.results?.length === 0 && !busy && (
        <Card variant="outlined">
          <CardContent>
            <Typography color="text.secondary">
              No phrases found. {q ? 'Try a different search.' : 'Create your first phrase!'}
            </Typography>
          </CardContent>
        </Card>
      )}

      {totalPages > 1 && (
        <Stack alignItems="center" sx={{ mt: 2 }}>
          <Pagination count={totalPages} page={page} onChange={(_, p) => setPage(p)} disabled={busy} />
        </Stack>
      )}
    </Box>
  )
}
