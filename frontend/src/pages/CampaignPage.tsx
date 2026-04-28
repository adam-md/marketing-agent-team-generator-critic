import React, { useState } from 'react'
import { generateV2Batch } from '../lib/api'
import { useNavigate } from 'react-router-dom'

export default function CampaignPage() {
    const [prompt, setPrompt] = useState('')
    const [loading, setLoading] = useState(false)
    const [provider, setProvider] = useState('gemini')
    const [msg, setMsg] = useState('')
    const [error, setError] = useState(false)
    const navigate = useNavigate()

    const notify = (m: string, isErr = false) => {
        setMsg(m)
        setError(isErr)
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!prompt) return
        setLoading(true)
        notify('')
        try {
            await generateV2Batch({ prompt, provider })
            notify('Campaign generated successfully! Redirecting to review...')
            setTimeout(() => navigate('/post-review'), 1500)
        } catch (err: any) {
            notify(err.message, true)
        }
        setLoading(false)
    }

    return (
        <div className="max-w-3xl mx-auto fade-in">
            <header className="mb-8">
                <h1 className="text-3xl font-bold mb-2">Create Campaign</h1>
                <p className="text-gray-500">Provide an instruction to generate posts across four platforms.</p>
            </header>

            {msg && (
                <div className={`mb-6 p-4 rounded-xl shadow-sm ${error ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800'} transition-all`}>
                    {msg}
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6 bg-white p-8 rounded-3xl shadow-lg border border-gray-100 relative overflow-hidden">
                <div className="absolute top-0 left-0 w-2 h-full bg-blue-500"></div>
                
                <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">AI Model Selection</label>
                    <select 
                        value={provider} 
                        onChange={e => setProvider(e.target.value)} 
                        className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none text-gray-700"
                    >
                        <option value="gemini">Google Gemini 2.0 Flash</option>
                        <option value="groq">Llama 3 70B (Groq)</option>
                    </select>
                </div>

                <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">What is the campaign about?</label>
                    <textarea 
                        value={prompt} 
                        onChange={e => setPrompt(e.target.value)} 
                        rows={6}
                        placeholder="E.g., Announce our new AI feature launching today..." 
                        className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none resize-none" 
                        required
                    />
                </div>
                <button disabled={loading || !prompt} type="submit" className="flex items-center justify-center gap-2 w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white p-4 rounded-2xl font-bold hover:shadow-lg hover:from-blue-500 hover:to-indigo-500 disabled:opacity-70 transition-all text-lg">
                    {loading ? (
                        <><svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path></svg> Generating...</>
                    ) : "Generate Posts"}
                </button>
            </form>
        </div>
    )
}
