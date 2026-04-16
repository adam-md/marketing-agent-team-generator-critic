import React, { useState, useEffect } from 'react'
import { uploadPdf, uploadUrl, getDocuments, deleteDocument } from '../lib/api'

export default function KnowledgeBasePage() {
    const [file, setFile] = useState<File | null>(null)
    const [url, setUrl] = useState('')
    const [loading, setLoading] = useState(false)
    const [msg, setMsg] = useState('')
    const [error, setError] = useState(false)
    const [docs, setDocs] = useState<any[]>([])

    const fetchDocs = async () => {
        try {
            const res = await getDocuments()
            setDocs(res.documents)
        } catch (e) {
            console.error(e)
        }
    }

    useEffect(() => { fetchDocs() }, [])

    const notify = (m: string, isErr = false) => {
        setMsg(m)
        setError(isErr)
    }

    const handlePdfSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!file) return
        setLoading(true)
        try {
            const res = await uploadPdf(file)
            notify(`Success! Added ${res.chunk_count} chunks.`)
            fetchDocs()
            setFile(null)
        } catch (err: any) {
            notify(err.message, true)
        }
        setLoading(false)
    }

    const handleUrlSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!url) return
        setLoading(true)
        try {
            const res = await uploadUrl(url)
            notify(`Success! Added ${res.chunk_count} chunks.`)
            fetchDocs()
            setUrl('')
        } catch (err: any) {
            notify(err.message, true)
        }
        setLoading(false)
    }

    const handleDelete = async (title: string) => {
        if (!confirm(`Are you sure you want to delete context file: ${title}?`)) return
        try {
            await deleteDocument(title)
            fetchDocs()
        } catch (err: any) {
            notify(err.message, true)
        }
    }

    return (
        <div className="max-w-4xl mx-auto space-y-8 fade-in pb-12">
            <header className="mb-4">
                <h1 className="text-3xl font-bold mb-2">Knowledge Base</h1>
                <p className="text-gray-500">Upload documents or link URLs to give the AI context about your brand.</p>
            </header>

            {msg && (
                <div className={`p-4 rounded-xl shadow-sm ${error ? 'bg-red-50 text-red-800 border border-red-200' : 'bg-green-50 text-green-800 border border-green-200'} transition-all`}>
                    {msg}
                </div>
            )}

            <div className="grid md:grid-cols-2 gap-8 mb-8">
                <div className="p-8 bg-white border border-gray-100 rounded-3xl shadow-lg ring-1 ring-black/5 hover:shadow-xl transition-shadow">
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                        <svg className="w-5 h-5 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                        Upload PDF
                    </h2>
                    <form onSubmit={handlePdfSubmit} className="space-y-6">
                        <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-blue-200 rounded-2xl cursor-pointer bg-blue-50 hover:bg-blue-100 transition-colors">
                            <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                <svg className="w-8 h-8 mb-3 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg>
                                <p className="mb-2 text-sm text-blue-800"><span className="font-semibold">Click to upload</span></p>
                                <p className="text-xs text-blue-600 truncate max-w-[200px]">{file ? file.name : "PDF files only"}</p>
                            </div>
                            <input type="file" className="hidden" accept=".pdf" onChange={e => setFile(e.target.files?.[0] || null)} />
                        </label>
                        <button disabled={loading || !file} type="submit" className="w-full bg-blue-600 text-white p-3 rounded-xl font-semibold hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-md">
                            {loading ? "Processing..." : "Ingest PDF"}
                        </button>
                    </form>
                </div>

                <div className="p-8 bg-white border border-gray-100 rounded-3xl shadow-lg ring-1 ring-black/5 hover:shadow-xl transition-shadow">
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                        <svg className="w-5 h-5 text-purple-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg>
                        Add from URL
                    </h2>
                    <form onSubmit={handleUrlSubmit} className="space-y-6">
                        <div>
                            <input 
                                type="url" 
                                value={url} 
                                onChange={e => setUrl(e.target.value)} 
                                placeholder="https://example.com" 
                                className="w-full p-4 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-all outline-none" 
                                required
                            />
                        </div>
                        <button disabled={loading || !url} type="submit" className="w-full bg-purple-600 text-white p-3 rounded-xl font-semibold hover:bg-purple-700 disabled:opacity-50 transition-colors shadow-md mt-[22px]">
                            {loading ? "Fetching..." : "Scrape & Ingest"}
                        </button>
                    </form>
                </div>
            </div>

            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
                    <h3 className="font-bold text-gray-700 flex items-center gap-2">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path></svg>
                        Ingested Knowledge ({docs.length})
                    </h3>
                </div>
                <div className="divide-y divide-gray-50">
                    {docs.length === 0 ? (
                        <div className="p-8 text-center text-gray-500">No documents saved yet. Upload something above!</div>
                    ) : (
                        docs.map((doc, idx) => (
                            <div key={idx} className="flex items-center justify-between p-4 hover:bg-gray-50 transition-colors group">
                                <div className="flex items-center gap-4 overflow-hidden">
                                    <span className="p-2 bg-gray-100 rounded-lg text-gray-500">
                                        {doc.source_type === 'pdf' ? (
                                            <svg className="w-5 h-5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 6H7a2 2 0 00-2 2v11a2 2 0 002 2z"></path></svg>
                                        ) : (
                                            <svg className="w-5 h-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"></path></svg>
                                        )}
                                    </span>
                                    <span className="font-medium text-gray-700 truncate max-w-sm">{doc.title}</span>
                                </div>
                                <button onClick={() => handleDelete(doc.title)} className="text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all p-2 focus:opacity-100 outline-none">
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                                </button>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    )
}
