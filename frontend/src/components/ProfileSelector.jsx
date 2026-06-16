import React, { useState } from 'react'
import {
  Box,
  Button,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Divider,
  Typography,
  Chip,
} from '@mui/material'
import PersonIcon from '@mui/icons-material/Person'
import GroupIcon from '@mui/icons-material/Group'
import CheckIcon from '@mui/icons-material/Check'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import { useProfile } from '../lib/ProfileContext'

export default function ProfileSelector() {
  const {
    clubs,
    activeClub,
    activeProfile,
    members,
    loading,
    switchProfile,
    switchClub,
  } = useProfile()

  const [anchorEl, setAnchorEl] = useState(null)
  const open = Boolean(anchorEl)

  if (loading || clubs.length === 0) {
    return null
  }

  const handleClick = (event) => {
    setAnchorEl(event.currentTarget)
  }

  const handleClose = () => {
    setAnchorEl(null)
  }

  const handleSelectProfile = (member) => {
    switchProfile(member)
    handleClose()
  }

  const handleSelectClub = (club) => {
    switchClub(club)
    handleClose()
  }

  const displayName = activeProfile
    ? activeProfile.first_name || activeProfile.username
    : 'Me'

  return (
    <Box>
      <Button
        onClick={handleClick}
        endIcon={<KeyboardArrowDownIcon />}
        sx={{
          color: 'inherit',
          textTransform: 'none',
          minWidth: 120,
        }}
      >
        <PersonIcon sx={{ mr: 0.5, fontSize: 20 }} />
        <Typography variant="body2" noWrap sx={{ maxWidth: 100 }}>
          {displayName}
        </Typography>
        {activeProfile && (
          <Chip
            label="proxy"
            size="small"
            sx={{ ml: 0.5, height: 18, fontSize: '0.65rem' }}
            color="secondary"
          />
        )}
      </Button>

      <Menu
        anchorEl={anchorEl}
        open={open}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {/* Club selector (if multiple clubs) */}
        {clubs.length > 1 && (
          <>
            <Typography variant="caption" sx={{ px: 2, py: 0.5, color: 'text.secondary' }}>
              Club
            </Typography>
            {clubs.map((club) => (
              <MenuItem
                key={club.id}
                onClick={() => handleSelectClub(club)}
                selected={activeClub?.id === club.id}
              >
                <ListItemIcon>
                  {activeClub?.id === club.id ? <CheckIcon fontSize="small" /> : <GroupIcon fontSize="small" />}
                </ListItemIcon>
                <ListItemText>{club.name}</ListItemText>
              </MenuItem>
            ))}
            <Divider />
          </>
        )}

        {/* Profile selector */}
        <Typography variant="caption" sx={{ px: 2, py: 0.5, color: 'text.secondary' }}>
          Practicing as
        </Typography>

        {/* Self option */}
        <MenuItem
          onClick={() => handleSelectProfile(null)}
          selected={!activeProfile}
        >
          <ListItemIcon>
            {!activeProfile ? <CheckIcon fontSize="small" /> : <PersonIcon fontSize="small" />}
          </ListItemIcon>
          <ListItemText>Me (my progress)</ListItemText>
        </MenuItem>

        {/* Club members */}
        {members.map((member) => (
          <MenuItem
            key={member.id}
            onClick={() => handleSelectProfile(member)}
            selected={activeProfile?.id === member.id}
          >
            <ListItemIcon>
              {activeProfile?.id === member.id ? <CheckIcon fontSize="small" /> : <PersonIcon fontSize="small" />}
            </ListItemIcon>
            <ListItemText>
              {member.first_name || member.username}
              {member.first_name && (
                <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                  @{member.username}
                </Typography>
              )}
            </ListItemText>
          </MenuItem>
        ))}
      </Menu>
    </Box>
  )
}
