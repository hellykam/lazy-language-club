import React from 'react'
import { useSearchParams, Link as RouterLink, useLocation } from 'react-router-dom'
import api, { absoluteUrl } from '../lib/api'
import { canSpeak, speak } from '../lib/tts'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Stack,
  Chip,
  IconButton,
  TextField,
  Button,
  Pagination,
  Link,
  Tooltip,
  Snackbar,
  Alert,
} from '@mui/material'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
// Removed download button per request

function playAudio(url) {
  if (!url) return
  const abs = absoluteUrl(url)
  try { new Audio(abs).play() } catch (e) { console.error('Audio play failed', e) }
}

// Download removed

export default function Entries() {
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const [page, setPage] = React.useState(Number(searchParams.get('page') || '1'))
  const [q, setQ] = React.useState(searchParams.get('q') || '')
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState(null)
  const [data, setData] = React.useState({ count: 0, results: [] })
  const [successMessage, setSuccessMessage] = React.useState('')

  // Show success message from navigation state
  React.useEffect(() => {
    if (location.state?.message) {
      setSuccessMessage(location.state.message)
      // Clear the state so message doesn't show again on refresh
      window.history.replaceState({}, document.title)
    }
  }, [location])

  React.useEffect(() => {
    let ignore = false
    async function load() {
      setBusy(true)
      setError(null)
      try {
        const resp = await api.listGroups({ page, q: q || undefined })
        if (!ignore) setData(resp)
      } catch (e) {
        if (!ignore) {
          // If page is invalid, reset to page 1
          if (e?.status === 404 && e?.data?.detail?.includes('Invalid page')) {
            setPage(1)
            setError(null)
          } else {
            setError(e?.data || e?.message || 'Failed to load groups')
          }
        }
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

  const PAGE_SIZE = 20 // Must match backend page_size
  const totalPages = Math.max(1, Math.ceil((data.count || 0) / PAGE_SIZE))

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ xs: 'stretch', sm: 'center' }} sx={{ mb: 2 }}>
        <Typography variant="h5" sx={{ flexGrow: 1 }}>Vocabulary Groups</Typography>
        <TextField
          size="small"
          placeholder="Search groups..."
          value={q}
          onChange={(e) => { setPage(1); setQ(e.target.value) }}
          autoComplete="off"
          name="llc_search"
          spellCheck={false}
        />
        <Button component={RouterLink} to="/notebooks" variant="contained">🧙‍♂️ Add Word</Button>
      </Stack>

      {error && (
        <Card variant="outlined"><CardContent>
          <Typography color="error" variant="body2">{typeof error === 'string' ? error : JSON.stringify(error)}</Typography>
          <Typography variant="caption">Check your API base: {import.meta.env.VITE_API_BASE || 'http://localhost:8000/api'}</Typography>
        </CardContent></Card>
      )}

      <Stack spacing={2}>
        {data.results?.map(group => {
          // Prefer English entry for display, fallback to first available
          const englishEntry = group.entries?.find(e => e.language === 'en')
          const displayEntry = englishEntry || group.entries?.[0]
          const displayForm = displayEntry?.forms?.[0]
          const displayText = displayForm?.text || displayEntry?.lemma || 'Untitled'

          return (
            <Card key={group.group_id} variant="outlined">
              <CardContent>
                <Stack spacing={1}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography sx={{ fontSize: 28 }}>{group.emojis || '📝'}</Typography>
                    <Typography variant="h6">{displayText}</Typography>
                    {group.tags?.length > 0 && (
                      <Stack direction="row" spacing={0.5}>
                        {group.tags.map(tag => (
                          <Chip key={tag} label={tag} size="small" variant="filled" />
                        ))}
                      </Stack>
                    )}
                    <Box sx={{ flexGrow: 1 }} />
                    <Link component={RouterLink} to={`/notebooks?group=${group.group_id}`} underline="hover">View</Link>
                  </Stack>
                  <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                    {(() => {
                      // Only skip articles if there are non-article entries in the group
                      const hasNonArticles = group.entries?.some(e => e.pos !== 'DET')
                      const entriesToShow = hasNonArticles
                        ? group.entries?.filter(entry => entry.pos !== 'DET')
                        : group.entries

                      return entriesToShow?.map(entry => {
                        // Show the form that matches the lemma (the canonical form)
                        const lemmaForm = entry.forms?.find(f => f.text === entry.lemma)
                        const form = lemmaForm || entry.forms?.[0] // Fallback to first if no match
                        if (!form) return null

                        const audioUrl = form.effective_audio_url || form.audio_url
                        const langCode = entry.language
                        return (
                          <Stack key={entry.id} direction="row" spacing={0.5} alignItems="center">
                            <Tooltip
                              title={
                                <Box>
                                  <div><strong>{form.text}</strong></div>
                                  <div>Lemma: {entry.lemma}</div>
                                  {entry.pos && <div>POS: {entry.pos}</div>}
                                  {form.romanization && <div>Rom: {form.romanization}</div>}
                                  {form.cyrillic && <div>Cyr: {form.cyrillic}</div>}
                                  {form.ipa && <div>IPA: {form.ipa}</div>}
                                </Box>
                              }
                            >
                              <Chip label={`${langCode}: ${form.text}`} variant="outlined" />
                            </Tooltip>
                            <Tooltip title={audioUrl ? 'Play audio' : (canSpeak(langCode) ? 'Play (device TTS)' : 'No audio (TTS unavailable)')}>
                              <span>
                                <IconButton size="small" disabled={!audioUrl && !canSpeak(langCode)} onClick={async () => {
                                  if (audioUrl) return playAudio(audioUrl)
                                  try { await speak(form.text, langCode) } catch (e) { console.error('Device TTS failed', e) }
                                }}>
                                  <PlayArrowIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                            {/* Download button removed */}
                          </Stack>
                        )
                      })
                    })()}
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          )
        })}
      </Stack>

      {totalPages > 1 && (
        <Stack alignItems="center" sx={{ mt: 2 }}>
          <Pagination count={totalPages} page={page} onChange={(_, p) => setPage(p)} disabled={busy} />
        </Stack>
      )}

      <Snackbar
        open={Boolean(successMessage)}
        autoHideDuration={4000}
        onClose={() => setSuccessMessage('')}
      >
        <Alert severity="success" onClose={() => setSuccessMessage('')}>
          {successMessage}
        </Alert>
      </Snackbar>
    </Box>
  )
}
