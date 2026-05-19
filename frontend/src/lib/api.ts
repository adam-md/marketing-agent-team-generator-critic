import { supabase } from './supabase'

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"

async function fetchWithAuth(url: string, options: RequestInit = {}) {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) throw new Error("Not logged in")
    
    const headers = new Headers(options.headers || {})
    headers.set("Authorization", `Bearer ${session.access_token}`)
    
    const res = await fetch(`${API_BASE}${url}`, { ...options, headers })
    if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: res.statusText }))
        throw new Error(err.detail || "API Request Failed")
    }
    return res.json()
}

export async function uploadPdf(file: File) {
    const formData = new FormData()
    formData.append("file", file)
    return fetchWithAuth("/api/documents/upload", {
        method: "POST",
        body: formData,
    })
}

export async function uploadUrl(url: string) {
    return fetchWithAuth("/api/documents/url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url })
    })
}

export async function generateCampaign(prompt: string, provider: string = "gemini") {
    return fetchWithAuth("/api/v1/campaigns/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, provider })
    })
}

export async function getCampaigns(status?: string) {
    const s = status ? `?status=${status}` : ""
    return fetchWithAuth(`/api/v1/campaigns${s}`, {
        method: "GET"
    })
}

export async function updatePost(id: string, updates: { content?: string, status?: string }) {
    return fetchWithAuth(`/api/v1/campaigns/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates)
    })
}

export async function getDocuments() {
    return fetchWithAuth(`/api/documents/list`, {
        method: "GET"
    })
}

export async function deleteDocument(title: string) {
    return fetchWithAuth(`/api/documents/${encodeURIComponent(title)}`, {
        method: "DELETE"
    })
}

// ---------------------------------------------------------------------------
// v2 Campaign API (new campaigns table via /v2/campaigns)
// ---------------------------------------------------------------------------

export interface V2Campaign {
    task_id: string
    platform: string
    content: string
    status: 'pending' | 'approved' | 'posted' | 'rejected' | 'failed'
    scheduled_time?: string
    session_id?: string
    user_id?: string
    created_at?: string
    updated_at?: string
}

export async function generateV2Campaign(payload: {
    prompt: string
    platform: string
    provider?: string
    session_id?: string
}): Promise<V2Campaign> {
    return fetchWithAuth('/api/v2/campaigns/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    })
}

export async function getV2Campaigns(params?: {
    status?: string
    platform?: string
    limit?: number
}): Promise<V2Campaign[]> {
    const q = new URLSearchParams()
    if (params?.status)   q.set('status', params.status)
    if (params?.platform) q.set('platform', params.platform)
    if (params?.limit)    q.set('limit', String(params.limit))
    const qs = q.toString() ? `?${q.toString()}` : ''
    return fetchWithAuth(`/api/v2/campaigns${qs}`, { method: 'GET' })
}

export async function getV2Campaign(taskId: string): Promise<V2Campaign> {
    return fetchWithAuth(`/api/v2/campaigns/${taskId}`, { method: 'GET' })
}

export async function updateV2Campaign(
    taskId: string,
    updates: { content?: string; status?: string }
): Promise<V2Campaign> {
    return fetchWithAuth(`/api/v2/campaigns/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
    })
}

export async function regenerateCampaign(taskId: string, provider: string = "groq"): Promise<V2Campaign> {
    return fetchWithAuth(`/api/v2/campaigns/${taskId}/regenerate?provider=${provider}`, { method: 'POST' })
}

export async function deleteV2Campaign(taskId: string): Promise<{ status: string }> {
    return fetchWithAuth(`/api/v2/campaigns/${taskId}`, { method: 'DELETE' })
}

export async function generateV2Batch(params: {
    prompt: string,
    provider?: string,
    platforms?: string[]
}): Promise<V2Campaign[]> {
    return fetchWithAuth('/api/v2/campaigns/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
    })
}

// ---------------------------------------------------------------------------
// v2 Generic Chat API
// ---------------------------------------------------------------------------

export interface ChatThread {
    id: string
    title: string
    created_at: string
}

export interface ChatMessage {
    role: 'human' | 'ai'
    content: string
    created_at: string
}

export async function sendChatMessage(params: {
    message: string, 
    threadId?: string,
    provider?: string,
    useWebSearch?: boolean
}): Promise<{ thread_id: string, response: string }> {
    return fetchWithAuth('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
            message: params.message, 
            thread_id: params.threadId,
            provider: params.provider || 'gemini',
            use_web_search: params.useWebSearch || false
        }),
    })
}

export async function getChatThreads(): Promise<ChatThread[]> {
    return fetchWithAuth('/api/chat/threads', { method: 'GET' })
}

export async function getChatMessages(threadId: string): Promise<ChatMessage[]> {
    return fetchWithAuth(`/api/chat/messages/${threadId}`, { method: 'GET' })
}

export async function deleteChatThread(threadId: string): Promise<{ status: string }> {
    return fetchWithAuth(`/api/chat/threads/${threadId}`, { method: 'DELETE' })
}

export async function uploadThreadFile(threadId: string, file: File): Promise<{ status: string }> {
    const formData = new FormData()
    formData.append('file', file)
    return fetchWithAuth(`/api/chat/threads/${threadId}/upload`, {
        method: 'POST',
        body: formData,
    })
}

/** Returns the raw Response so callers can read a streaming body. */
export async function fetchWithAuthRaw(url: string, options: RequestInit = {}): Promise<Response> {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) throw new Error('Not logged in')
    const headers = new Headers(options.headers || {})
    headers.set('Authorization', `Bearer ${session.access_token}`)
    return fetch(`${API_BASE}${url}`, { ...options, headers })
}
