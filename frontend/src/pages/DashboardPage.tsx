import React, { useEffect, useState } from 'react'
import { getV2Campaigns, V2Campaign } from '../lib/api'

interface Metric {
  label: string
  value: number | string
  color: string
  icon: string
}

function MetricCard({ label, value, color, icon }: Metric) {
  return (
    <div className={`bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex items-center gap-5 hover:shadow-md transition-shadow`}>
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl ${color}`}>{icon}</div>
      <div>
        <p className="text-3xl font-bold text-gray-800">{value}</p>
        <p className="text-sm text-gray-500 mt-0.5">{label}</p>
      </div>
    </div>
  )
}

const STATUS_META: Record<string, { label: string; dot: string }> = {
  pending:  { label: 'Pending',  dot: 'bg-yellow-400' },
  approved: { label: 'Approved', dot: 'bg-emerald-500' },
  posted:   { label: 'Posted',   dot: 'bg-purple-500' },
  rejected: { label: 'Rejected', dot: 'bg-red-400' },
  failed:   { label: 'Failed',   dot: 'bg-gray-400' },
}

const PLATFORM_ICONS: Record<string, string> = {
  linkedin: '💼', x: '𝕏', twitter: '𝕏', facebook: '📘', instagram: '📸',
}

export default function DashboardPage() {
  const [campaigns, setCampaigns] = useState<V2Campaign[]>([])
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState('')

  useEffect(() => {
    getV2Campaigns({ limit: 50 })
      .then(data => setCampaigns(Array.isArray(data) ? data : []))
      .catch(e  => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const count = (status: string) => campaigns.filter(c => c.status === status).length

  const metrics: Metric[] = [
    { label: 'Total Campaigns',   value: campaigns.length, color: 'bg-blue-100 text-blue-600',    icon: '📊' },
    { label: 'Pending Approval',  value: count('pending'),  color: 'bg-yellow-100 text-yellow-600', icon: '⏳' },
    { label: 'Approved',          value: count('approved'), color: 'bg-emerald-100 text-emerald-600', icon: '✅' },
    { label: 'Posted',            value: count('posted'),   color: 'bg-purple-100 text-purple-600', icon: '🚀' },
  ]

  const recent = [...campaigns].slice(0, 8)

  return (
    <div className="fade-in space-y-8 max-w-5xl mx-auto">
      <header>
        <h1 className="text-3xl font-bold text-gray-800">Dashboard</h1>
        <p className="text-gray-500 mt-1">Overview of your AI-generated campaigns.</p>
      </header>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-28 bg-gray-100 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {metrics.map(m => <MetricCard key={m.label} {...m} />)}
        </div>
      )}

      {error && (
        <div className="bg-red-50 text-red-700 rounded-xl p-4 text-sm">{error}</div>
      )}

      <section>
        <h2 className="text-lg font-semibold text-gray-700 mb-4">Recent Activity</h2>
        {loading ? (
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => <div key={i} className="h-16 bg-gray-100 rounded-xl animate-pulse" />)}
          </div>
        ) : recent.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-4xl mb-3">📭</p>
            <p>No campaigns yet. Generate your first one!</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 divide-y divide-gray-50 overflow-hidden">
            {recent.map(c => {
              const s = STATUS_META[c.status] ?? { label: c.status, dot: 'bg-gray-300' }
              return (
                <div key={c.task_id} className="flex items-center gap-4 px-6 py-4 hover:bg-gray-50 transition-colors">
                  <span className="text-xl">{PLATFORM_ICONS[c.platform.toLowerCase()] ?? '📢'}</span>
                  <p className="flex-1 text-sm text-gray-700 truncate">{c.content}</p>
                  <span className="flex items-center gap-1.5 text-xs font-medium text-gray-500 shrink-0">
                    <span className={`w-2 h-2 rounded-full ${s.dot}`} />
                    {s.label}
                  </span>
                  <span className="text-xs text-gray-400 shrink-0 hidden md:block">
                    {c.created_at ? new Date(c.created_at).toLocaleDateString() : '—'}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
