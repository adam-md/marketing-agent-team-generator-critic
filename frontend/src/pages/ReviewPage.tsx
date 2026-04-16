import React, { useEffect, useState } from 'react'
import { getCampaigns, updatePost } from '../lib/api'

export default function ReviewPage() {
    const [posts, setPosts] = useState<any[]>([])
    const [loading, setLoading] = useState(true)

    const fetchPosts = async () => {
        try {
            const res = await getCampaigns()
            setPosts(res.posts)
        } catch (e) {
            console.error(e)
        }
        setLoading(false)
    }

    useEffect(() => { fetchPosts() }, [])

    const handleUpdate = async (id: string, updates: any) => {
        try {
            await updatePost(id, updates)
            fetchPosts()
        } catch (e) {
            alert(e)
        }
    }

    if (loading) return <div className="flex items-center justify-center h-64 text-gray-500">Loading posts...</div>

    const columns = [
        { id: 'draft', title: 'Drafts', color: 'bg-yellow-500' },
        { id: 'approved', title: 'Approved', color: 'bg-green-500' },
        { id: 'rejected', title: 'Rejected', color: 'bg-red-500' },
        { id: 'ready_to_publish', title: 'Ready to Publish', color: 'bg-purple-500' }
    ]

    return (
        <div className="h-full flex flex-col fade-in">
            <header className="mb-8">
                <h1 className="text-3xl font-bold mb-2">Content Review</h1>
                <p className="text-gray-500">Edit and approve generated social media posts.</p>
            </header>

            <div className="flex flex-1 gap-6 overflow-x-auto pb-4">
                {columns.map(col => (
                    <div key={col.id} className="flex-1 min-w-[320px] bg-gray-50 rounded-3xl p-4 shadow-sm border border-gray-100 flex flex-col">
                        <div className="flex items-center gap-2 mb-4 px-2">
                            <span className={`w-3 h-3 rounded-full ${col.color}`}></span>
                            <h2 className="font-bold text-gray-700 uppercase tracking-wide text-sm">{col.title}</h2>
                        </div>
                        <div className="flex-1 space-y-4 overflow-y-auto pr-2 custom-scrollbar">
                            {posts.filter(p => p.status === col.id).map(post => (
                                <div key={post.id} className="bg-white p-5 rounded-2xl shadow-md ring-1 ring-black/5 hover:shadow-lg transition-all group">
                                    <div className="flex justify-between items-center mb-3">
                                        <span className="text-xs font-bold px-3 py-1 bg-gray-100 text-gray-600 rounded-full uppercase tracking-wider">{post.platform}</span>
                                        <span className="text-xs text-gray-400 font-mono">{post.id.slice(0,8)}</span>
                                    </div>
                                    <textarea 
                                        defaultValue={post.content} 
                                        onBlur={e => handleUpdate(post.id, { content: e.target.value })}
                                        className="w-full text-sm p-3 bg-gray-50/50 border border-transparent hover:border-gray-200 focus:bg-white focus:border-blue-400 rounded-xl transition-colors outline-none resize-none mb-4"
                                        rows={4}
                                    />
                                    <div className="flex flex-wrap gap-2 mt-2">
                                        {post.status === 'draft' && (
                                            <>
                                                <button onClick={() => handleUpdate(post.id, { status: 'approved' })} className="flex-1 bg-emerald-50 text-emerald-700 py-2 rounded-xl text-sm font-semibold hover:bg-emerald-100 transition-colors">Approve</button>
                                                <button onClick={() => handleUpdate(post.id, { status: 'rejected' })} className="flex-1 bg-rose-50 text-rose-700 py-2 rounded-xl text-sm font-semibold hover:bg-rose-100 transition-colors">Reject</button>
                                            </>
                                        )}
                                        {post.status === 'approved' && (
                                            <button onClick={() => handleUpdate(post.id, { status: 'ready_to_publish' })} className="w-full bg-purple-600 text-white py-2.5 rounded-xl text-sm font-bold shadow-md hover:bg-purple-700 transition-colors">Queue to Publish</button>
                                        )}
                                        {(post.status === 'rejected' || post.status === 'approved') && (
                                            <button onClick={() => handleUpdate(post.id, { status: 'draft' })} className="w-full bg-gray-100 text-gray-600 py-2 rounded-xl text-sm font-semibold hover:bg-gray-200 transition-colors">Back to Draft</button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}
