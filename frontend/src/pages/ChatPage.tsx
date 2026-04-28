import React, { useEffect, useRef, useState } from 'react'
import {
  sendChatMessage,
  getChatThreads,
  getChatMessages,
  deleteChatThread,
  uploadThreadFile,
  ChatThread,
  ChatMessage
} from '../lib/api'

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------

function MessageBubble({ msg }: { msg: { role: string; content: string } }) {
  const isUser = msg.role === 'human' || msg.role === 'user'
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} gap-3`}>
      {!isUser && (
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white text-[10px] font-bold shrink-0 shadow-sm border border-white/20">AI</div>
      )}
      <div className={`max-w-[85%] ${isUser ? 'order-first' : ''}`}>
        <div className={`px-4 py-3 rounded-2xl text-[14px] shadow-sm leading-relaxed ${isUser
            ? 'bg-indigo-600 text-white rounded-tr-none shadow-indigo-100'
            : 'bg-white border border-slate-100 text-slate-700 rounded-tl-none'
          }`}>
          {msg.content}
        </div>
      </div>
    </div>
  )
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-3">
      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white text-[10px] font-bold">AI</div>
      <div className="bg-white border border-slate-100 shadow-sm px-4 py-3 rounded-2xl rounded-tl-none flex gap-1.5 items-center">
        {[0, 1, 2].map(i => (
          <span key={i} className="w-1.5 h-1.5 bg-slate-200 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main Chat Page
// ---------------------------------------------------------------------------

export default function ChatPage() {
  const [threads, setThreads] = useState<ChatThread[]>([])
  const [currentThread, setCurrentThread] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [threadsLoading, setThreadsLoading] = useState(true)

  // Advanced controls
  const [provider, setProvider] = useState('gemini')
  const [useWebSearch, setUseWebSearch] = useState(false)
  const [uploading, setUploading] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    refreshThreads()
  }, [])

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  const refreshThreads = async () => {
    try {
      const data = await getChatThreads()
      setThreads(data)
    } finally {
      setThreadsLoading(false)
    }
  }

  const loadThread = async (id: string) => {
    setCurrentThread(id)
    setLoading(true)
    try {
      const history = await getChatMessages(id)
      setMessages(history)
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteThread = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    if (!window.confirm("Delete this conversation and all associated files?")) return
    try {
      await deleteChatThread(id)
      if (currentThread === id) {
        setCurrentThread(null)
        setMessages([])
      }
      refreshThreads()
    } catch (err) {
      alert("Failed to delete thread")
    }
  }

  const startNewChat = () => {
    setCurrentThread(null)
    setMessages([])
  }

  const onSend = async () => {
    const text = input.trim()
    if (!text || loading) return

    setInput('')
    const tempMsg: ChatMessage = { role: 'human', content: text, created_at: new Date().toISOString() }
    setMessages(prev => [...prev, tempMsg])
    setLoading(true)

    try {
      const res = await sendChatMessage({
        message: text,
        threadId: currentThread || undefined,
        provider,
        useWebSearch
      })

      if (!res.ok) {
        const errText = await res.text()
        throw new Error(errText || "Request failed")
      }
      if (!res.body) throw new Error("No response body")

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let done = false
      let isFirstChunk = true
      let currentAiMsg = ""

      while (!done) {
        const { value, done: readerDone } = await reader.read()
        done = readerDone
        if (value) {
          const chunk = decoder.decode(value, { stream: true })
          const lines = chunk.split('\n')
          
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6))
                
                if (data.thread_id && !currentThread) {
                  setCurrentThread(data.thread_id)
                  refreshThreads()
                }

                if (data.chunk) {
                  if (isFirstChunk) {
                    setLoading(false)
                    isFirstChunk = false
                  }
                  currentAiMsg += data.chunk
                  setMessages(prev => {
                    const newMessages = [...prev]
                    if (newMessages[newMessages.length - 1].role === 'ai') {
                        newMessages[newMessages.length - 1].content = currentAiMsg
                    } else {
                        newMessages.push({ role: 'ai', content: currentAiMsg, created_at: new Date().toISOString() })
                    }
                    return newMessages
                  })
                }
              } catch (e) {
                // Ignore partial JSON parse errors
              }
            }
          }
        }
      }
    } catch (e: any) {
      setMessages(prev => [...prev, {
        role: 'ai',
        content: `Error: ${e.message}`,
        created_at: new Date().toISOString()
      }])
    } finally {
      setLoading(false)
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // We need a thread first to attach files to
    let threadId = currentThread
    setUploading(true)

    try {
      if (!threadId) {
        // Create an empty thread if none exists
        const res = await sendChatMessage({ message: "[Initial upload]", provider, useWebSearch: false })
        if (!res.ok) throw new Error("Failed to initialize thread")
        
        const reader = res.body?.getReader()
        const decoder = new TextDecoder()
        if (reader) {
          while (true) {
            const { value, done } = await reader.read()
            if (done) break
            const chunk = decoder.decode(value, { stream: true })
            const match = chunk.match(/"thread_id":\s*"([^"]+)"/)
            if (match) {
              threadId = match[1]
              reader.cancel()
              break
            }
          }
        }
        if (threadId) {
            setCurrentThread(threadId)
            refreshThreads()
        }
      }

      await uploadThreadFile(threadId, file)
      setMessages(prev => [...prev, {
        role: 'ai',
        content: `📎 File "${file.name}" uploaded and indexed for this conversation.`,
        created_at: new Date().toISOString()
      }])
    } catch (err: any) {
      alert("Upload failed: " + err.message)
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  return (
    <div className="fade-in flex h-[calc(100vh-10rem)] bg-white rounded-3xl shadow-xl overflow-hidden border border-slate-100">

      {/* Sidebar: History */}
      <aside className="w-72 bg-slate-50 border-r border-slate-100 flex flex-col">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-white/50 backdrop-blur-sm sticky top-0">
          <h2 className="font-bold text-slate-800 text-sm flex items-center gap-2">
            <span className="text-indigo-500">💬</span> Chats
          </h2>
          <button
            onClick={startNewChat}
            className="w-8 h-8 flex items-center justify-center bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 transition-colors"
            title="New Chat"
          >
            +
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">
          {threadsLoading ? (
            [...Array(5)].map((_, i) => <div key={i} className="h-14 bg-slate-100 animate-pulse rounded-xl" />)
          ) : threads.length === 0 ? (
            <div className="text-center py-12 px-4 text-slate-400 text-xs italic">
              No previous chats found.
            </div>
          ) : (
            threads.map(t => (
              <div
                key={t.id}
                onClick={() => loadThread(t.id)}
                className={`group relative w-full text-left px-4 py-3 rounded-xl transition-all border cursor-pointer ${currentThread === t.id
                    ? 'bg-white border-indigo-100 shadow-sm text-indigo-600 font-semibold'
                    : 'border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                  }`}
              >
                <p className="text-[10px] font-mono opacity-50 mb-0.5">{new Date(t.created_at).toLocaleDateString()}</p>
                <p className="text-xs truncate pr-6">{t.title || 'Untitled Chat'}</p>
                <button
                  onClick={(e) => handleDeleteThread(e, t.id)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 p-1.5 hover:bg-red-50 hover:text-red-500 rounded-md transition-all text-xs"
                  title="Delete thread"
                >
                  🗑️
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main: Chat Area */}
      <main className="flex-1 flex flex-col relative bg-white">

        {/* Top Controls Bar */}
        <div className="h-14 border-b border-slate-50 px-6 flex items-center justify-between shrink-0 bg-white z-10">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold text-slate-400 tracking-wider">MODEL</span>
              <select
                value={provider}
                onChange={e => setProvider(e.target.value)}
                className="bg-slate-50 text-xs font-semibold px-3 py-1.5 rounded-lg border-none outline-none focus:ring-1 focus:ring-indigo-200"
              >
                <option value="gemini">Gemini Pro</option>
                <option value="groq">Llama 3 70B</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Deep Search</span>
              <button
                onClick={() => setUseWebSearch(!useWebSearch)}
                className={`w-9 h-5 rounded-full transition-colors relative ${useWebSearch ? 'bg-indigo-600' : 'bg-slate-200'}`}
              >
                <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-all ${useWebSearch ? 'left-5' : 'left-1'}`} />
              </button>
            </div>
          </div>

          {currentThread && (
            <span className="text-[10px] text-slate-300 font-mono hidden md:block">{currentThread}</span>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 md:px-20 space-y-6 custom-scrollbar">
          {messages.length === 0 && !loading && (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto space-y-6">
              <div className="w-20 h-20 bg-indigo-50 rounded-3xl rotate-3 flex items-center justify-center text-4xl shadow-sm">🧠</div>
              <div>
                <h3 className="text-xl font-bold text-slate-800">Simplai Marketing Agent</h3>
                <p className="text-slate-400 text-xs mt-2 leading-relaxed">
                  Start an enlightened conversation. Upload files or search the web in real-time.
                </p>
              </div>
            </div>
          )}

          {messages.map((m, i) => <MessageBubble key={i} msg={m} />)}
          {loading && <TypingIndicator />}
          <div ref={scrollRef} />
        </div>

        {/* Input area */}
        <div className="p-6 md:px-20 border-t border-slate-50 bg-white">
          <div className="max-w-4xl mx-auto flex items-end gap-3 bg-slate-50 rounded-2xl p-2.5 border border-slate-100 focus-within:border-indigo-200 transition-all shadow-inner">

            <input type="file" ref={fileInputRef} onChange={handleFileUpload} hidden />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className={`w-10 h-10 flex items-center justify-center rounded-xl text-slate-400 hover:bg-white hover:text-indigo-600 transition-all ${uploading ? 'animate-pulse' : ''}`}
              title="Upload file (KB scoped to this chat)"
            >
              {uploading ? '...' : '📎'}
            </button>

            <textarea
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend() } }}
              placeholder={useWebSearch ? "Search and analyze..." : "Message Marketing Assistant..."}
              rows={1}
              className="flex-1 bg-transparent border-none outline-none p-3 text-sm text-slate-700 placeholder-slate-400 resize-none max-h-48"
            />

            <button
              onClick={onSend}
              disabled={!input.trim() || loading}
              className="h-10 w-10 flex items-center justify-center bg-indigo-600 text-white rounded-xl shadow-lg shadow-indigo-200 hover:bg-indigo-700 disabled:opacity-50 transition-all shrink-0"
              title="Send Message"
            >
              <span className="text-lg">➔</span>
            </button>
          </div>
          <div className="flex justify-center items-center gap-4 mt-2">
            <span className="text-[10px] text-slate-300 font-medium">Model: {provider === 'gemini' ? 'Gemini Pro' : 'Llama 3'}</span>
            <span className={`text-[10px] font-medium ${useWebSearch ? 'text-indigo-500' : 'text-slate-300'}`}>Web Search: {useWebSearch ? 'ON' : 'OFF'}</span>
          </div>
        </div>
      </main>
    </div>
  )
}
