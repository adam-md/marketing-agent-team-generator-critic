import React, { useCallback, useEffect, useState } from 'react'
import { getV2Campaigns, updateV2Campaign, regenerateCampaign, deleteV2Campaign, V2Campaign, executeComposioPost } from '../lib/api'

// ---------------------------------------------------------------------------
// Types & constants
// ---------------------------------------------------------------------------

type Status = V2Campaign['status']

const COLUMNS: { id: Status; label: string; accent: string; bg: string }[] = [
  { id: 'pending',  label: 'Pending Review', accent: 'bg-yellow-400', bg: 'bg-yellow-50' },
  { id: 'approved', label: 'Approved',       accent: 'bg-emerald-500', bg: 'bg-emerald-50' },
  { id: 'rejected', label: 'Rejected',       accent: 'bg-red-400',    bg: 'bg-red-50' },
  { id: 'posted',   label: 'Posted',         accent: 'bg-purple-500', bg: 'bg-purple-50' },
]

const PLATFORM_ICONS: Record<string, string> = {
  linkedin: '💼', x: '𝕏', twitter: '𝕏', facebook: '📘', instagram: '📸',
}

// ---------------------------------------------------------------------------
// PostCard — single campaign card
// ---------------------------------------------------------------------------

interface CardProps {
  post: V2Campaign
  onUpdate: (id: string, updates: { content?: string; status?: string }) => Promise<void>
  onRegenerate: (id: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onPost: (id: string, platform: string) => Promise<void>
}

function PostCard({ post, onUpdate, onRegenerate, onDelete, onPost }: CardProps) {
  const [content, setContent]         = useState(post.content)
  const [saving, setSaving]           = useState(false)
  const [regenerating, setRegenerating] = useState(false)
  const [posting, setPosting] = useState(false)
  const [error, setError]             = useState('')

  const handleBlur = async () => {
    if (content === post.content) return
    setSaving(true)
    try { await onUpdate(post.task_id, { content }) }
    catch (e: any) { setError(e.message) }
    finally { setSaving(false) }
  }

  const handleRegenerate = async () => {
    setRegenerating(true)
    setError('')
    try { await onRegenerate(post.task_id) }
    catch (e: any) { setError(e.message) }
    finally { setRegenerating(false) }
  }

  const handlePost = async () => {
    setPosting(true)
    setError('')
    try { await onPost(post.task_id, post.platform) }
    catch (e: any) { setError(e.message) }
    finally { setPosting(false) }
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm ring-1 ring-black/5 p-5 hover:shadow-md transition-all">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-base">{PLATFORM_ICONS[post.platform?.toLowerCase()] ?? '📢'}</span>
          <span className="text-xs font-bold uppercase tracking-wide text-gray-500">{post.platform}</span>
        </div>
        <span className="text-xs text-gray-300 font-mono">{post.task_id.slice(0, 8)}</span>
      </div>

      {/* Editable content */}
      <textarea
        value={content}
        onChange={e => setContent(e.target.value)}
        onBlur={handleBlur}
        rows={4}
        className="w-full text-sm p-3 bg-gray-50 border border-transparent hover:border-gray-200 focus:bg-white focus:border-blue-400 rounded-xl transition-colors outline-none resize-none"
      />
      {saving && <p className="text-xs text-blue-500 mt-1">Saving…</p>}
      {error  && <p className="text-xs text-red-500 mt-1">{error}</p>}

      {/* Action row */}
      <div className="flex flex-wrap gap-2 mt-3">
        {post.status === 'pending' && (
          <>
            <button
              onClick={() => onUpdate(post.task_id, { status: 'approved' })}
              className="flex-1 bg-emerald-50 text-emerald-700 py-2 rounded-xl text-sm font-semibold hover:bg-emerald-100 transition-colors"
            >Approve</button>
            <button
              onClick={() => onUpdate(post.task_id, { status: 'rejected' })}
              className="flex-1 bg-rose-50 text-rose-700 py-2 rounded-xl text-sm font-semibold hover:bg-rose-100 transition-colors"
            >Reject</button>
          </>
        )}
        {post.status === 'approved' && (
          <button
            onClick={handlePost}
            disabled={posting}
            className="flex items-center justify-center gap-1.5 flex-1 bg-purple-600 text-white py-2.5 rounded-xl text-sm font-bold shadow-sm hover:bg-purple-700 disabled:opacity-60 transition-colors"
          >
            {posting ? (
                <>
                  <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                  </svg>
                  Posting…
                </>
              ) : (
                <>Post to {post.platform}</>
              )}
          </button>
        )}

        {/* Regenerate — shown on pending & rejected */}
        {(post.status === 'pending' || post.status === 'rejected') && (
          <button
            onClick={handleRegenerate}
            disabled={regenerating}
            className="flex items-center justify-center gap-1.5 w-full bg-blue-50 text-blue-700 py-2 rounded-xl text-sm font-semibold hover:bg-blue-100 disabled:opacity-60 transition-colors"
          >
            {regenerating ? (
              <>
                <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                </svg>
                Regenerating…
              </>
            ) : (
              <>↺ Regenerate</>
            )}
          </button>
        )}

        {/* Delete */}
        <button
          onClick={() => onDelete(post.task_id)}
          className="text-xs text-gray-400 hover:text-red-500 transition-colors px-2 py-1 rounded-lg hover:bg-red-50 w-full text-center"
        >Remove</button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// PostReviewPage
// ---------------------------------------------------------------------------

export default function PostReviewPage() {
  const [posts, setPosts]   = useState<V2Campaign[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError]   = useState('')

  const fetchPosts = useCallback(async () => {
    setError('')
    try {
      const data = await getV2Campaigns({ limit: 100 })
      setPosts(Array.isArray(data) ? data : [])
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchPosts() }, [fetchPosts])

  const handleUpdate = async (id: string, updates: { content?: string; status?: string }) => {
    await updateV2Campaign(id, updates)
    // Optimistic update
    setPosts(prev => prev.map(p =>
      p.task_id === id ? { ...p, ...updates, status: (updates.status ?? p.status) as Status } : p
    ))
  }

  const handleRegenerate = async (id: string) => {
    const updated = await regenerateCampaign(id)
    setPosts(prev => prev.map(p => p.task_id === id ? updated : p))
  }

  const handleDelete = async (id: string) => {
    await deleteV2Campaign(id)
    setPosts(prev => prev.filter(p => p.task_id !== id))
  }

  const handleComposioPost = async (id: string, platform: string) => {
    await executeComposioPost(id)
    // Optimistic update
    setPosts(prev => prev.map(p =>
      p.task_id === id ? { ...p, status: 'posted' } : p
    ))
  }

  if (loading) {
    return (
      <div className="flex gap-6">
        {COLUMNS.map(col => (
          <div key={col.id} className="flex-1 min-w-[260px] space-y-3">
            <div className="h-6 bg-gray-200 rounded-lg animate-pulse w-32" />
            {[...Array(2)].map((_, i) => <div key={i} className="h-40 bg-gray-100 rounded-2xl animate-pulse" />)}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="fade-in flex flex-col h-full">
      <header className="mb-6 shrink-0">
        <h1 className="text-3xl font-bold text-gray-800">Post Review</h1>
        <p className="text-gray-500 mt-1">Review, edit, approve or regenerate AI-drafted campaigns.</p>
      </header>

      {error && (
        <div className="mb-4 bg-red-50 text-red-700 rounded-xl p-4 text-sm">{error}</div>
      )}

      {/* Kanban board */}
      <div className="flex flex-1 gap-5 overflow-x-auto pb-4">
        {COLUMNS.map(col => {
          const colPosts = posts.filter(p => p.status === col.id)
          return (
            <div key={col.id} className="flex-1 min-w-[270px] flex flex-col">
              {/* Column header */}
              <div className="flex items-center gap-2 mb-3">
                <span className={`w-2.5 h-2.5 rounded-full ${col.accent}`} />
                <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide">{col.label}</h2>
                <span className="ml-auto text-xs bg-gray-100 text-gray-500 font-semibold px-2 py-0.5 rounded-full">
                  {colPosts.length}
                </span>
              </div>

              {/* Cards */}
              <div className={`flex-1 ${col.bg} rounded-2xl p-3 space-y-3 overflow-y-auto custom-scrollbar min-h-[120px]`}>
                {colPosts.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center pt-6">No posts here</p>
                ) : (
                  colPosts.map(post => (
                    <PostCard
                      key={post.task_id}
                      post={post}
                      onUpdate={handleUpdate}
                      onRegenerate={handleRegenerate}
                      onDelete={handleDelete}
                      onPost={handleComposioPost}
                    />
                  ))
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
