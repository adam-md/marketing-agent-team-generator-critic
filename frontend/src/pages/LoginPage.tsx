import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      alert(error.message)
    } else {
      navigate('/review')
    }
    setLoading(false)
  }

  const handleSignUp = async () => {
    setLoading(true)
    const { error } = await supabase.auth.signUp({ email, password })
    if (error) alert(error.message)
    else alert('Signup successful, please login.')
    setLoading(false)
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50">
      <form onSubmit={handleLogin} className="flex flex-col gap-4 p-8 border rounded-lg shadow-lg w-96 bg-white">
        <h1 className="text-2xl font-bold mb-4">Login</h1>
        <input 
          type="email" 
          value={email} 
          onChange={(e) => setEmail(e.target.value)} 
          placeholder="Email" 
          className="p-3 border rounded focus:outline-none focus:ring-2 focus:ring-blue-500" 
          required 
        />
        <input 
          type="password" 
          value={password} 
          onChange={(e) => setPassword(e.target.value)} 
          placeholder="Password" 
          className="p-3 border rounded focus:outline-none focus:ring-2 focus:ring-blue-500" 
          required 
        />
        <button type="submit" disabled={loading} className="bg-blue-600 text-white p-3 rounded font-semibold hover:bg-blue-700 transition">
          {loading ? 'Processing...' : 'Login'}
        </button>
        <button type="button" onClick={handleSignUp} disabled={loading} className="text-blue-600 mt-2 hover:underline">
          Sign Up instead
        </button>
      </form>
    </div>
  )
}
