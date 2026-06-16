import { useEffect, useState } from 'react'
import { Routes, Route } from 'react-router-dom'
import Home from './pages/Home'
import WordWizard from './pages/WordWizard'
import PhraseWizard from './pages/PhraseWizard'
import Entries from './pages/Entries'
import Phrases from './pages/Phrases'
import PhraseDetail from './pages/PhraseDetail'
import Dialogues from './pages/Dialogues'
import DialogueBuilder from './pages/DialogueBuilder'
import DialogueEditor from './pages/DialogueEditor'
import Login from './pages/Login'
import DialoguePractice from './pages/DialoguePractice'
import AlphabetList from './pages/AlphabetList'
import AlphabetCreate from './pages/AlphabetCreate'
import AlphabetPractice from './pages/AlphabetPractice'
import Settings from './pages/Settings'
import { Box } from '@mui/material'
import { isAuthenticated, logout, onAuthChange } from './lib/auth'
import ProtectedRoute from './components/ProtectedRoute'
import { ProfileProvider } from './lib/ProfileContext'
import Layout from './components/Layout'
import Navbar from './components/Navbar'

export default function App() {
  const [authed, setAuthed] = useState(isAuthenticated())
  useEffect(() => {
    const off = onAuthChange(() => setAuthed(isAuthenticated()))
    return () => off()
  }, [])

  const handleLogout = () => logout()

  return (
    <ProfileProvider>
      <Box sx={{ minHeight: '100vh', bgcolor: '#fff' }}>
        <Navbar authed={authed} onLogout={handleLogout} />

        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/notebooks" element={<Layout><ProtectedRoute element={<WordWizard />} /></Layout>} />
          <Route path="/phrases" element={<Layout><ProtectedRoute element={<Phrases />} /></Layout>} />
          <Route path="/phrases/:groupId" element={<Layout><ProtectedRoute element={<PhraseDetail />} /></Layout>} />
          <Route path="/phrase-wizard" element={<Layout><ProtectedRoute element={<PhraseWizard />} /></Layout>} />
          <Route path="/entries" element={<Layout><ProtectedRoute element={<Entries />} /></Layout>} />
          <Route path="/dialogues" element={<Layout><ProtectedRoute element={<Dialogues />} /></Layout>} />
          <Route path="/dialogues/new" element={<Layout><ProtectedRoute element={<DialogueBuilder />} /></Layout>} />
          <Route path="/dialogues/:groupId/edit" element={<Layout><ProtectedRoute element={<DialogueEditor />} /></Layout>} />
          <Route path="/practice/:dialogueId" element={<Layout><ProtectedRoute element={<DialoguePractice />} /></Layout>} />
          <Route path="/alphabet" element={<Layout><ProtectedRoute element={<AlphabetList />} /></Layout>} />
          <Route path="/alphabet/new" element={<Layout><ProtectedRoute element={<AlphabetCreate />} /></Layout>} />
          <Route path="/alphabet/:textId" element={<Layout><ProtectedRoute element={<AlphabetPractice />} /></Layout>} />
          <Route path="/settings" element={<Layout><Settings /></Layout>} />
        </Routes>
      </Box>
    </ProfileProvider>
  )
}
