import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import api from './api'
import { isAuthenticated } from './auth'

const ProfileContext = createContext(null)

export function ProfileProvider({ children }) {
  const [clubs, setClubs] = useState([])
  const [activeClub, setActiveClub] = useState(null)
  const [activeProfile, setActiveProfile] = useState(null) // null = self
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [currentUser, setCurrentUser] = useState(null)

  // Load clubs on mount
  useEffect(() => {
    if (!isAuthenticated()) {
      setLoading(false)
      return
    }
    loadClubs()
  }, [])

  // Load members when active club changes
  useEffect(() => {
    if (activeClub) {
      loadMembers(activeClub.id)
      // Persist active club
      localStorage.setItem('activeClubId', activeClub.id)
    } else {
      setMembers([])
      setActiveProfile(null)
    }
  }, [activeClub])

  const loadClubs = useCallback(async () => {
    setLoading(true)
    try {
      const resp = await api.listClubs()
      const clubList = resp.results || resp || []
      setClubs(clubList)

      // Restore active club from localStorage or use first club
      const savedClubId = localStorage.getItem('activeClubId')
      const savedClub = clubList.find(c => c.id === parseInt(savedClubId))
      if (savedClub) {
        setActiveClub(savedClub)
      } else if (clubList.length > 0) {
        setActiveClub(clubList[0])
      }
    } catch (e) {
      console.error('Failed to load clubs:', e)
    } finally {
      setLoading(false)
    }
  }, [])

  const loadMembers = useCallback(async (clubId) => {
    try {
      const memberList = await api.getClubMembers(clubId)
      setMembers(memberList || [])

      // Find current user in members (they should be there)
      // The first member or the one matching request user
      if (memberList?.length > 0) {
        // Restore active profile from localStorage
        const savedProfileId = localStorage.getItem('activeProfileId')
        const savedProfile = memberList.find(m => m.id === parseInt(savedProfileId))
        if (savedProfile) {
          setActiveProfile(savedProfile)
          setCurrentUser(savedProfile) // Assume first load is current user
        } else {
          setCurrentUser(memberList[0])
        }
      }
    } catch (e) {
      console.error('Failed to load members:', e)
    }
  }, [])

  const switchProfile = useCallback((member) => {
    setActiveProfile(member)
    if (member) {
      localStorage.setItem('activeProfileId', member.id)
    } else {
      localStorage.removeItem('activeProfileId')
    }
  }, [])

  const switchClub = useCallback((club) => {
    setActiveClub(club)
    setActiveProfile(null)
    localStorage.removeItem('activeProfileId')
  }, [])

  const createClub = useCallback(async (name, description = '') => {
    const club = await api.createClub({ name, description })
    await loadClubs()
    return club
  }, [loadClubs])

  const addMember = useCallback(async (username) => {
    if (!activeClub) return
    await api.addClubMember(activeClub.id, username)
    await loadMembers(activeClub.id)
  }, [activeClub, loadMembers])

  // The user ID to use for API calls (for_user parameter)
  const forUserId = activeProfile?.id || null

  const value = {
    clubs,
    activeClub,
    activeProfile,
    members,
    currentUser,
    loading,
    forUserId,
    switchProfile,
    switchClub,
    createClub,
    addMember,
    loadClubs,
  }

  return (
    <ProfileContext.Provider value={value}>
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile() {
  const context = useContext(ProfileContext)
  if (!context) {
    throw new Error('useProfile must be used within a ProfileProvider')
  }
  return context
}

export default ProfileContext
