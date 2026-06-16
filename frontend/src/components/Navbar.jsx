import { useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import {
  Container,
  Link,
  Box,
  Button,
  IconButton,
  Tooltip,
  Typography,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Divider,
} from '@mui/material'
import MenuIcon from '@mui/icons-material/Menu'
import CloseIcon from '@mui/icons-material/Close'
import SettingsIcon from '@mui/icons-material/Settings'
import ProfileSelector from './ProfileSelector'

// Framer-style colors
const colors = {
  textPrimary: '#333333',
  textSecondary: '#666666',
  accentBlue: '#5383EC',
}

export default function Navbar({ authed, onLogout }) {
  const [mobileOpen, setMobileOpen] = useState(false)

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen)
  }

  const appLinks = [
    { label: 'Entries', to: '/entries' },
    { label: 'Phrases', to: '/phrases' },
    { label: 'Dialogues', to: '/dialogues' },
    { label: 'Alphabet', to: '/alphabet' },
    { label: 'Word Wizard', to: '/notebooks' },
  ]

  return (
    <>
    <Box
      sx={{
        bgcolor: '#fff',
        borderBottom: '1px solid rgba(0, 0, 0, 0.08)',
        position: 'sticky',
        top: 0,
        zIndex: 1000,
      }}
    >
      <Container maxWidth="lg">
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            py: 1.5,
          }}
        >
          {/* Logo */}
          <Typography
            component={RouterLink}
            to="/"
            sx={{
              fontSize: { xs: '1.25rem', md: '1.5rem' },
              fontWeight: 700,
              color: colors.textPrimary,
              textDecoration: 'none',
            }}
          >
            Lazy Language Club
          </Typography>

          {/* Desktop Nav */}
          <Box
            sx={{
              display: { xs: 'none', md: 'flex' },
              alignItems: 'center',
              gap: 3,
            }}
          >
            {authed && appLinks.map((link) => (
              <Link
                key={link.label}
                component={RouterLink}
                to={link.to}
                sx={{
                  color: colors.textPrimary,
                  textDecoration: 'none',
                  fontSize: '0.875rem',
                  fontWeight: 500,
                  '&:hover': {
                    color: colors.accentBlue,
                  },
                }}
              >
                {link.label}
              </Link>
            ))}

            {authed && <ProfileSelector />}

            <Tooltip title="Settings">
              <IconButton
                component={RouterLink}
                to="/settings"
                size="small"
                sx={{ color: colors.textPrimary }}
              >
                <SettingsIcon fontSize="small" />
              </IconButton>
            </Tooltip>

            {authed ? (
              <Button
                onClick={onLogout}
                sx={{
                  color: colors.textPrimary,
                  fontSize: '0.875rem',
                  fontWeight: 500,
                }}
              >
                Logout
              </Button>
            ) : (
              <Button
                component={RouterLink}
                to="/login"
                sx={{
                  color: colors.textPrimary,
                  fontSize: '0.875rem',
                  fontWeight: 500,
                }}
              >
                Login
              </Button>
            )}
          </Box>

          {/* Mobile Menu */}
          <Box sx={{ display: { xs: 'flex', md: 'none' } }}>
            <Tooltip title="Menu">
              <IconButton size="small" sx={{ color: colors.textPrimary }} onClick={handleDrawerToggle}>
                <MenuIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
      </Container>
    </Box>

      {/* Mobile Drawer */}
      <Drawer
        anchor="right"
        open={mobileOpen}
        onClose={handleDrawerToggle}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': { width: 280 },
        }}
      >
        <Box sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              Menu
            </Typography>
            <IconButton onClick={handleDrawerToggle} size="small">
              <CloseIcon />
            </IconButton>
          </Box>
          <Divider />
          <List>
            {authed && appLinks.map((link) => (
              <ListItem key={link.label} disablePadding>
                <ListItemButton
                  component={RouterLink}
                  to={link.to}
                  onClick={handleDrawerToggle}
                >
                  <ListItemText primary={link.label} />
                </ListItemButton>
              </ListItem>
            ))}
            {authed && <Divider sx={{ my: 1 }} />}
            <ListItem disablePadding>
              <ListItemButton component={RouterLink} to="/settings" onClick={handleDrawerToggle}>
                <ListItemText primary="Settings" />
              </ListItemButton>
            </ListItem>
            {authed ? (
              <ListItem disablePadding>
                <ListItemButton
                  onClick={() => {
                    handleDrawerToggle()
                    onLogout()
                  }}
                >
                  <ListItemText primary="Logout" />
                </ListItemButton>
              </ListItem>
            ) : (
              <ListItem disablePadding>
                <ListItemButton component={RouterLink} to="/login" onClick={handleDrawerToggle}>
                  <ListItemText primary="Login" />
                </ListItemButton>
              </ListItem>
            )}
          </List>
        </Box>
      </Drawer>
    </>
  )
}
