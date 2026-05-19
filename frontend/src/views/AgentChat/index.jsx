import React, { useState, useEffect, useRef } from 'react';
import { Card, Form, Button, Row, Col, Spinner, InputGroup, FormCheck } from 'react-bootstrap';
import { sendChatMessage, getChatThreads, getChatMessages, uploadThreadFile } from '../../lib/api';
import { Send, Plus, User, Cpu, Paperclip, Globe, MessageSquare } from 'react-feather';
import moment from 'moment';
import { useTheme } from '../../utils/theme-provider/theme-provider';

/**
 * AgentChat View Component
 * 
 * This component provides a multi-threaded chat interface with support for:
 * 1. Multi-model selection (Gemini/Llama) via Groq/Google.
 * 2. Web Search integration for real-time information retrieval.
 * 3. File upload (PDF/TXT) for thread-based document indexing.
 * 4. Persistent conversation history.
 */
const AgentChat = () => {
    // --- State Management ---
    const [threads, setThreads] = useState([]);          // List of previous conversation threads
    const [activeThread, setActiveThread] = useState(null); // Currently selected thread ID
    const [messages, setMessages] = useState([]);        // Messages for the active thread
    const [input, setInput] = useState('');              // Current text in the input box
    const [loading, setLoading] = useState(false);       // Loading state for message sending
    const [provider, setProvider] = useState('gemini');  // Selected AI provider (gemini or groq)
    const [useWebSearch, setUseWebSearch] = useState(false); // Toggle for web search tool
    const [uploading, setUploading] = useState(false);    // Loading state for file uploads
    const { theme } = useTheme();
    const isDark = theme === 'dark';

    // --- Refs ---
    const chatEndRef = useRef(null);   // Used to auto-scroll to the latest message
    const fileInputRef = useRef(null); // Hidden file input trigger

    // --- Data Fetching ---

    /** Fetches the list of all chat threads for the current user */
    const loadThreads = () => {
        getChatThreads().then(res => setThreads(res));
    };

    // Load threads on initial component mount
    useEffect(() => {
        loadThreads();
    }, []);

    // Load messages whenever the active thread changes
    useEffect(() => {
        if (activeThread) {
            getChatMessages(activeThread).then(res => setMessages(res));
        } else {
            setMessages([]); // Clear messages for a "New Chat" session
        }
    }, [activeThread]);

    // Auto-scroll to bottom whenever the message list updates
    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    // --- Action Handlers ---

    /** Handles sending a new message to the AI */
    const handleSend = async (e) => {
        e.preventDefault();
        if (!input.trim()) return;

        const currentMsg = input;
        setInput('');

        // 1. Optimistically add human message to UI
        const newMsgs = [...messages, { role: 'human', content: currentMsg, created_at: new Date().toISOString() }];
        setMessages(newMsgs);
        setLoading(true);

        try {
            // 2. Call backend chat API
            const res = await sendChatMessage({
                message: currentMsg,
                threadId: activeThread,
                provider,
                useWebSearch
            });

            // 3. If this was a new thread, update the active thread ID and reload sidebar
            if (!activeThread) {
                setActiveThread(res.thread_id);
                loadThreads();
            }

            // 4. Add AI response to the message list
            setMessages([...newMsgs, { role: 'ai', content: res.response, created_at: new Date().toISOString() }]);
        } catch (err) {
            console.error("Chat Error:", err);
            alert('Failed to send message. Please check your connection.');
            // Optional: Rollback UI if send fails
            setMessages(prev => prev.filter(m => m.content !== currentMsg));
        }
        setLoading(false);
    };

    /** Handles file selection and upload to the current thread */
    const handleFileUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        // Requirement: A thread must exist before files can be indexed to it
        if (!activeThread) {
            alert("Please send a message to start a conversation before uploading files.");
            return;
        }

        setUploading(true);
        try {
            await uploadThreadFile(activeThread, file);
            // Notify user of successful indexing
            setMessages(prev => [...prev, {
                role: 'ai',
                content: `✅ Document **${file.name}** has been uploaded and indexed to this conversation. You can now ask questions about it.`,
                created_at: new Date().toISOString()
            }]);
        } catch (err) {
            console.error("Upload Error:", err);
            alert('Upload failed: ' + err.message);
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    /** Resets the chat interface for a new conversation */
    const newChat = () => {
        setActiveThread(null);
        setMessages([]);
    };

    return (
        <div className="d-flex w-100" style={{ height: 'calc(100vh - 65px)', position: 'relative' }}>
            
            {/* --- Sidebar: Conversation History --- */}
            <div className="d-flex flex-column border-end shadow-lg" style={{ 
                width: '300px', 
                minWidth: '300px', 
                backgroundColor: isDark ? '#162A2E' : '#f8f9fa' 
            }}>
                <div className={`p-4 d-flex align-items-center justify-content-between border-bottom ${isDark ? 'border-secondary' : 'border-light'}`}>
                    <h5 className={`mb-0 fw-bold fs-5 ${isDark ? 'text-white' : 'text-dark'}`}>Chat History</h5>
                    <Button variant={isDark ? "outline-light" : "outline-primary"} size="sm" onClick={newChat} className="btn-icon btn-rounded shadow-sm">
                        <Plus size={18} />
                    </Button>
                </div>
                
                <div className="flex-grow-1 overflow-auto py-2">
                    {threads.length === 0 ? (
                        <div className="text-center p-4 text-muted small opacity-50">No chats found.</div>
                    ) : (
                        threads.map(t => (
                            <div 
                                key={t.id} 
                                onClick={() => setActiveThread(t.id)}
                                className={`px-4 py-3 cursor-pointer transition-all mx-2 my-1 rounded ${
                                    activeThread === t.id 
                                        ? 'bg-primary text-white shadow' 
                                        : isDark ? 'text-slate-300 hover-bg-slate-700' : 'text-dark hover-bg-light'
                                }`}
                                style={{ cursor: 'pointer' }}
                            >
                                <div className="text-truncate fw-medium" style={{ fontSize: '0.9rem' }}>{t.title || 'New Conversation'}</div>
                                <div className={`small opacity-75 ${activeThread === t.id ? 'text-white' : 'text-muted'}`} style={{ fontSize: '0.75rem' }}>{moment(t.created_at).fromNow()}</div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* --- Main Area: Chat Window --- */}
            <div className="flex-grow-1 d-flex flex-column overflow-hidden" style={{ 
                backgroundColor: isDark ? '#0B1618' : '#f1f5f9' 
            }}>
                
                {/* 1. Top Navigation / Tool Bar */}
                <div className={`${isDark ? 'bg-slate-900 border-secondary' : 'bg-white border-light'} p-3 border-bottom d-flex align-items-center justify-content-between shadow-sm z-index-1`}>
                    <div className="d-flex align-items-center">
                        <div className="bg-primary-light-5 text-primary rounded-circle p-2 me-3">
                            <Cpu size={20} />
                        </div>
                        <div>
                            <h6 className={`mb-0 fw-bold ${isDark ? 'text-white' : 'text-dark'}`}>Agent Assistant</h6>
                            <div className="small text-success d-flex align-items-center fw-medium">
                                <span className="badge badge-indicator badge-success me-1"></span> Online
                            </div>
                        </div>
                    </div>

                    <div className="d-flex align-items-center gap-3">
                        {/* AI Model Selection */}
                        <Form.Select
                            size="sm"
                            value={provider}
                            onChange={e => setProvider(e.target.value)}
                            className="border-0 bg-light fw-bold rounded-pill px-3"
                            style={{ width: '130px' }}
                        >
                            <option value="gemini">Gemini AI</option>
                            <option value="groq">Llama AI</option>
                        </Form.Select>

                        {/* Web Search Toggle */}
                        <FormCheck
                            type="switch"
                            id="web-search-chat-main"
                            label={<span className="small fw-bold text-muted">Web Search</span>}
                            checked={useWebSearch}
                            onChange={e => setUseWebSearch(e.target.checked)}
                        />
                    </div>
                </div>

                {/* 2. Message Display Area */}
                <div className="flex-grow-1 overflow-auto p-4 d-flex flex-column gap-3">
                    {messages.length === 0 ? (
                        /* Welcome / Empty State */
                        <div className="m-auto text-center py-5">
                            <div className={`avatar avatar-xxl shadow-sm mb-4 mx-auto d-flex align-items-center justify-content-center rounded-circle ${isDark ? 'bg-slate-800' : 'bg-white'}`} style={{ width: '80px', height: '80px' }}>
                                <Cpu size={40} className="text-primary" />
                            </div>
                            <h3 className={`fw-bold ${isDark ? 'text-white' : 'text-dark'}`}>Intelligence at your service</h3>
                            <p className={`${isDark ? 'text-slate-300' : 'text-muted'} mx-auto`} style={{ maxWidth: '400px' }}>Start a conversation about your marketing goals or upload a document for analysis.</p>
                        </div>
                    ) : (
                        /* Render Message List */
                        messages.map((m, i) => (
                            <div key={i} className={`d-flex ${m.role === 'human' ? 'justify-content-end' : 'justify-content-start'}`}>
                                <div className={`d-flex max-w-85 ${m.role === 'human' ? 'flex-row-reverse' : 'flex-row'}`}>
                                    {/* Avatar */}
                                    <div className={`avatar avatar-sm rounded-circle d-flex align-items-center justify-content-center ${m.role === 'human' ? 'ms-2 bg-primary text-white shadow-sm' : 'me-2 bg-white border text-primary shadow-sm'}`}>
                                        {m.role === 'human' ? <User size={14} /> : <Cpu size={14} />}
                                    </div>
                                    {/* Bubble */}
                                    <div className={`p-3 shadow-sm ${m.role === 'human' ? 'bg-primary text-white' : 'bg-white border text-dark'}`} style={{ borderRadius: '18px', borderBottomRightRadius: m.role === 'human' ? '4px' : '18px', borderBottomLeftRadius: m.role === 'ai' ? '4px' : '18px' }}>
                                        <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.9rem' }}>{m.content}</div>
                                        <div className={`mt-1 small opacity-50 text-end`} style={{ fontSize: '0.65rem' }}>
                                            {moment(m.created_at).format('LT')}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}

                    {/* Bot Typing Indicator */}
                    {loading && (
                        <div className="d-flex justify-content-start">
                            <div className="avatar avatar-sm rounded-circle me-2 bg-grey border text-primary d-flex align-items-center justify-content-center shadow-sm">
                                <Cpu size={14} />
                            </div>
                            <div className="p-3 bg-white border shadow-sm" style={{ borderRadius: '18px', borderBottomLeftRadius: '4px' }}>
                                <div className="typing-indicator"><span></span><span></span><span></span></div>
                            </div>
                        </div>
                    )}
                    <div ref={chatEndRef} />
                </div>

                {/* 3. Input Controls Area */}
                <div className="p-4">
                    <Form onSubmit={handleSend} className="mx-auto" style={{ maxWidth: '900px' }}>
                        <div className={`position-relative shadow-lg rounded-pill p-2 d-flex align-items-center ${isDark ? 'bg-slate-800' : 'bg-white'}`}>
                            {/* Paperclip Button (File Upload) */}
                            <Button
                                variant="flush-dark"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={!activeThread || uploading}
                                className="btn-icon btn-rounded btn-flush-soft-hover ms-2"
                            >
                                <Paperclip size={20} className="text-muted" />
                            </Button>
                            <input type="file" ref={fileInputRef} style={{ display: 'none' }} onChange={handleFileUpload} accept=".pdf,.txt" />

                            {/* Message Text Input */}
                            <Form.Control
                                placeholder={activeThread ? "Type a message..." : "Say hello to start a new chat!"}
                                value={input}
                                onChange={e => setInput(e.target.value)}
                                className="border-0 shadow-none fs-6 px-3 bg-transparent"
                                style={{ height: '45px' }}
                            />

                            {/* Send Button */}
                            <Button type="submit" variant="primary" disabled={loading || !input.trim()} className="rounded-pill px-4 ms-2 shadow-sm d-flex align-items-center gap-2">
                                <span className="d-none d-sm-inline">Send</span> <Send size={18} />
                            </Button>
                        </div>

                        {/* File Upload Status Overlay */}
                        {uploading && (
                            <div className="text-center mt-2 small text-primary fw-bold animate-pulse">
                                <Spinner size="sm" animation="border" className="me-2" /> Indexing document content...
                            </div>
                        )}
                    </Form>
                </div>
            </div>

            {/* --- Component-Specific Styles --- */}
            <style>{`
                .text-slate-300 { color: #A4BFC2 !important; }
                .bg-slate-800 { background-color: #162A2E !important; }
                .bg-slate-900 { background-color: #0B1618 !important; }
                .hover-bg-slate-700:hover { background-color: #1B3439 !important; color: white !important; }
                .bg-primary-light-5 { background-color: rgba(0, 123, 255, 0.05); }
                .max-w-85 { max-width: 85%; }
                .cursor-pointer { cursor: pointer; }
                .transition-all { transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); }
                
                /* Pulse effect for loading indicators */
                @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
                .animate-pulse { animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite; }
                
                /* Custom Typing Animation dots */
                .typing-indicator span { height: 4px; width: 4px; background: ${isDark ? '#A4BFC2' : '#999'}; display: inline-block; border-radius: 50%; margin: 0 1px; animation: bounce 1.3s infinite; }
                .typing-indicator span:nth-child(2) { animation-delay: 0.2s; }
                .typing-indicator span:nth-child(3) { animation-delay: 0.4s; }
                @keyframes bounce { 0%, 60%, 100% { transform: translateY(0); } 30% { transform: translateY(-4px); } }
            `}</style>
        </div>
    );
};

export default AgentChat;
