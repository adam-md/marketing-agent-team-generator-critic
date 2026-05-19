import React from 'react'
import { Link, useLocation } from 'react-router-dom'

export default function Sidebar() {
    const location = useLocation()
    const links = [
        // ── New views ──
        { path: "/dashboard",   label: "Dashboard",     icon: "📊" },
        { path: "/chat",        label: "Chat",          icon: "💬" },
        { path: "/post-review", label: "Post Review",   icon: "🗂️" },
        // ── Legacy views ──
        { path: "/campaigns",   label: "Create Campaign", icon: "✏️" },
        { path: "/knowledge",   label: "Knowledge Base", icon: "📚" },
    ]
    
    return (
        <div className="w-64 bg-gray-900 text-white min-h-screen p-4 flex flex-col gap-2 shadow-xl border-r border-gray-800">
            <h2 className="text-xl font-bold p-2 mb-6 text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500">Marketing Agent</h2>
            {links.map(link => (
                <Link key={link.path} to={link.path} className={`flex items-center gap-2.5 p-3 rounded-lg transition-colors font-medium border-l-4 ${location.pathname === link.path ? "bg-gray-800 text-blue-400 border-blue-500" : "hover:bg-gray-800 text-gray-400 border-transparent"}`}>
                    <span className="text-base leading-none">{link.icon}</span>
                    {link.label}
                </Link>
            ))}
        </div>
    )
}
