import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import SpeOperatorView from './views/SpeOperatorView.jsx'
import AppShell from './components/AppShell.jsx'

export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/spe" element={<SpeOperatorView />} />
        <Route path="*" element={<Navigate to="/spe" replace />} />
      </Routes>
    </AppShell>
  )
}
