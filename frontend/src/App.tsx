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
import DashboardPage from './pages/DashboardPage'
import ChatPage from './pages/ChatPage'
import PostReviewPage from './pages/PostReviewPage'
import ErrorBoundary from './components/ErrorBoundary'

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
              <Route path="/campaigns" element={<CampaignPage />} />
              <Route path="/knowledge" element={<KnowledgeBasePage />} />
              {/* ── New Phase 3 routes wrapped in error boundaries ── */}
              <Route path="/dashboard" element={<ErrorBoundary fallbackLabel="Dashboard failed to load"><DashboardPage /></ErrorBoundary>} />
              <Route path="/chat" element={<ErrorBoundary fallbackLabel="Chat failed to load"><ChatPage /></ErrorBoundary>} />
              <Route path="/post-review" element={<ErrorBoundary fallbackLabel="Post Review failed to load"><PostReviewPage /></ErrorBoundary>} />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
