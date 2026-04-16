import React from 'react'
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom'
import { AuthProvider } from './components/AuthProvider'
import { ProtectedRoute } from './components/ProtectedRoute'
import Sidebar from './components/layout/Sidebar'
import TopNav from './components/layout/TopNav'
import LoginPage from './pages/LoginPage'
import ReviewPage from './pages/ReviewPage'
import CampaignPage from './pages/CampaignPage'
import KnowledgeBasePage from './pages/KnowledgeBasePage'

function Layout() {
    return (
        <div className="flex bg-slate-50 min-h-screen text-slate-800">
            <Sidebar />
            <div className="flex-1 flex flex-col">
                <TopNav />
                <div className="p-8 flex-1 overflow-auto custom-scrollbar">
                    <Outlet />
                </div>
            </div>
        </div>
    )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
              <Route path="/review" element={<ReviewPage />} />
              <Route path="/campaigns" element={<CampaignPage />} />
              <Route path="/knowledge" element={<KnowledgeBasePage />} />
          </Route>
          <Route path="*" element={<Navigate to="/review" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
