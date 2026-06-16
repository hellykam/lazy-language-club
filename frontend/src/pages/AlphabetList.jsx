import React, { useState, useEffect } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import {
  Box,
  Card,
  CardContent,
  CardActionArea,
  Typography,
  Stack,
  Button,
  Alert,
  Pagination,
  IconButton,
  Tooltip,
  Chip,
} from '@mui/material'
import DeleteIcon from '@mui/icons-material/Delete'
import api from '../lib/api'

const FLAGS = {
  ja: '🇯🇵',
  ko: '🇰🇷',
  ru: '🇷🇺',
  uk: '🇺🇦',
  sr: '🇷🇸',
  ka: '🇬🇪',
  el: '🇬🇷',
  fa: '🇮🇷',
}

export default function AlphabetList() {
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const [data, setData] = useState({ count: 0, results: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [deleting, setDeleting] = useState(null)

  useEffect(() => {
    loadTexts()
  }, [page])

  async function loadTexts() {
    setLoading(true)
    setError(null)
    try {
      const resp = await api.listAlphabetTexts({ page })
      setData(resp)
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to load texts')
    } finally {
      setLoading(false)
    }
  }

  async function handleDelete(text, e) {
    e.stopPropagation()
    if (!window.confirm(`Delete "${text.title}"?`)) return

    setDeleting(text.id)
    try {
      await api.deleteAlphabetText(text.id)
      setData((prev) => ({
        ...prev,
        results: prev.results.filter((t) => t.id !== text.id),
        count: prev.count - 1,
      }))
    } catch (e) {
      setError(e?.data || e?.message || 'Failed to delete')
    } finally {
      setDeleting(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil((data.count || 0) / 50))

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        alignItems={{ xs: 'stretch', sm: 'center' }}
        sx={{ mb: 2 }}
      >
        <Typography variant="h5" sx={{ flexGrow: 1 }}>
          Alphabet Practice
        </Typography>
        <Button component={RouterLink} to="/alphabet/new" variant="contained">
          + Add Text
        </Button>
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {typeof error === 'string' ? error : JSON.stringify(error)}
        </Alert>
      )}

      {loading && <Typography>Loading...</Typography>}

      <Stack spacing={2}>
        {data.results?.map((text) => (
          <Card key={text.id} variant="outlined">
            <Stack direction="row" alignItems="stretch">
              <CardActionArea
                onClick={() => navigate(`/alphabet/${text.id}`)}
                sx={{ flex: 1, minWidth: 0 }}
              >
                <CardContent>
                  <Stack spacing={1}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography sx={{ fontSize: 24 }}>
                        {FLAGS[text.language_code] || '🌐'}
                      </Typography>
                      <Typography variant="h6">{text.title}</Typography>
                      <Chip
                        label={text.language_code}
                        size="small"
                        variant="outlined"
                      />
                    </Stack>
                    <Typography
                      variant="body1"
                      sx={{
                        fontFamily: 'serif',
                        fontSize: '1.1rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                      }}
                    >
                      {text.native_text}
                    </Typography>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        display: '-webkit-box',
                        WebkitLineClamp: 1,
                        WebkitBoxOrient: 'vertical',
                      }}
                    >
                      {text.romanized_text}
                    </Typography>
                    {text.translation && (
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{
                          fontStyle: 'italic',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                        }}
                      >
                        {text.translation}
                      </Typography>
                    )}
                  </Stack>
                </CardContent>
              </CardActionArea>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  px: 0.5,
                }}
              >
                <Tooltip title="Delete">
                  <IconButton
                    color="error"
                    onClick={(e) => handleDelete(text, e)}
                    disabled={deleting === text.id}
                  >
                    <DeleteIcon />
                  </IconButton>
                </Tooltip>
              </Box>
            </Stack>
          </Card>
        ))}
      </Stack>

      {data.results?.length === 0 && !loading && (
        <Card variant="outlined">
          <CardContent>
            <Typography color="text.secondary">
              No texts yet. Create your first text to start practicing!
            </Typography>
          </CardContent>
        </Card>
      )}

      {totalPages > 1 && (
        <Stack alignItems="center" sx={{ mt: 2 }}>
          <Pagination
            count={totalPages}
            page={page}
            onChange={(_, p) => setPage(p)}
            disabled={loading}
          />
        </Stack>
      )}
    </Box>
  )
}
