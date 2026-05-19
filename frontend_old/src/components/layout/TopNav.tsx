import React from 'react'
import { useAuth } from '../AuthProvider'
import { supabase } from '../../lib/supabase'

export default function TopNav() {
    const { user } = useAuth()
    return (
        <div className="h-16 flex items-center justify-between px-8 bg-white/90 shadow-sm border-b sticky top-0 z-10 backdrop-blur-sm">
            <div className="text-lg font-semibold text-gray-700">Workspace</div>
            <div className="flex items-center gap-6">
                <span className="text-sm text-gray-600 font-medium">{user?.email}</span>
                <button 
                  onClick={() => supabase.auth.signOut()} 
                  className="text-sm bg-red-50 text-red-600 px-4 py-2 rounded-full font-medium hover:bg-red-100 transition-colors"
                >
                    Sign Out
                </button>
            </div>
        </div>
    )
}
