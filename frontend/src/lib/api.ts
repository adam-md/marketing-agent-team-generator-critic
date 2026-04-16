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
    return fetchWithAuth("/documents/upload", {
        method: "POST",
        body: formData,
    })
}

export async function uploadUrl(url: string) {
    return fetchWithAuth("/documents/url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url })
    })
}

export async function generateCampaign(prompt: string, provider: string = "gemini") {
    return fetchWithAuth("/campaigns/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, provider })
    })
}

export async function getCampaigns(status?: string) {
    const s = status ? `?status=${status}` : ""
    return fetchWithAuth(`/campaigns${s}`, {
        method: "GET"
    })
}

export async function updatePost(id: string, updates: { content?: string, status?: string }) {
    return fetchWithAuth(`/campaigns/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates)
    })
}

export async function getDocuments() {
    return fetchWithAuth(`/documents/list`, {
        method: "GET"
    })
}

export async function deleteDocument(title: string) {
    return fetchWithAuth(`/documents/${encodeURIComponent(title)}`, {
        method: "DELETE"
    })
}
