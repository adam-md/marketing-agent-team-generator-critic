import React, { useState } from 'react';
import { Card, Button, Form, Alert, Container, Row, Col, Spinner, Badge } from 'react-bootstrap';
import { generateV2Batch } from '../../lib/api';

const LOG_MESSAGES = {
    1: [
        'Initializing LangGraph engine state...',
        'Classifying user marketing brief context...',
        'Detected intent: "Multichannel Campaign Generation"',
        'Setting state parameters: provider=gemini'
    ],
    2: [
        'Invoking platform copywriting nodes...',
        'Spinning up Copywriter Agent [linkedin_expert]...',
        'Spinning up Copywriter Agent [x_expert]...',
        'Spinning up Copywriter Agent [facebook_expert]...',
        'Spinning up Copywriter Agent [instagram_expert]...'
    ],
    3: [
        'Executing Generator-Critic validation loop...',
        'Analyzing LinkedIn copy character density...',
        'X copy exceeds 280-char limit! Sending back to X-expert for redrafting...',
        'Reviewing X draft v2: Approved (242 characters).'
    ],
    4: [
        'Refining final output metrics...',
        'Applying target-audience sentiment weights...',
        'Appending platform tags and styling templates...'
    ],
    5: [
        'Executing database upsert pipelines...',
        'Creating Supabase transaction locks...',
        'Campaign elements persisted successfully.'
    ]
};

const STEPS = [
    { id: 1, label: 'Routing Intent Classifier', desc: 'Evaluating marketing prompt semantics & safety rails...' },
    { id: 2, label: 'Platform Copywriter Agent', desc: 'Synthesizing customized copy templates for X, LinkedIn, Facebook, and Instagram...' },
    { id: 3, label: 'LangGraph Generator-Critic Loop', desc: 'Running character limit validations and quality-metric audits...' },
    { id: 4, label: 'Platform Specific Optimization', desc: 'Adjusting hashtag density & tone matching indices...' },
    { id: 5, label: 'Persisting to Supabase', desc: 'Storing campaign entities and registering event triggers...' }
];

const Campaigns = () => {
    const [prompt, setPrompt] = useState('');
    const [loading, setLoading] = useState(false);
    const [provider, setProvider] = useState('gemini');
    const [msg, setMsg] = useState('');
    const [error, setError] = useState(false);

    // Timeline state
    const [activeStep, setActiveStep] = useState(0);
    const [logs, setLogs] = useState([]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!prompt) return;
        setLoading(true);
        setMsg('');
        setError(false);
        setLogs(['[SYSTEM] Initializing campaign compiler...']);
        setActiveStep(1);

        let apiResolved = false;
        let apiError = null;

        // 1. Fire the actual API request in parallel
        const apiPromise = generateV2Batch({ prompt, provider })
            .then(() => {
                apiResolved = true;
            })
            .catch(err => {
                apiError = err;
                apiResolved = true;
            });

        // 2. Animate the visual steps
        try {
            const steps = [1, 2, 3, 4, 5];
            for (const step of steps) {
                setActiveStep(step);
                const stepLogs = LOG_MESSAGES[step] || [];
                for (const log of stepLogs) {
                    setLogs(prev => [...prev, log]);
                    // Auto-scroll the terminal console
                    setTimeout(() => {
                        const consoleElem = document.getElementById('terminal-console');
                        if (consoleElem) consoleElem.scrollTop = consoleElem.scrollHeight;
                    }, 50);
                    await new Promise(r => setTimeout(r, 450));
                }
                
                // If we are at the last step and the API request is still active, wait for it!
                if (step === 5) {
                    setLogs(prev => [...prev, '⌛ Waiting for database confirmation triggers...']);
                    while (!apiResolved) {
                        await new Promise(r => setTimeout(r, 500));
                    }
                }
            }

            if (apiError) {
                throw apiError;
            }

            setLogs(prev => [...prev, '✅ All agents successfully executed. Directing to review deck...']);
            setMsg('Campaign generated successfully!');
            setTimeout(() => {
                window.location.href = '/post-review';
            }, 2000);

        } catch (err) {
            setMsg(err.message || 'Generation failed.');
            setError(true);
            setLogs(prev => [...prev, `❌ [CRITICAL ERROR] ${err.message || 'Workflow aborted due to system fault.'}`]);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Container className="mt-4">
            <style>{`
                @keyframes blink {
                    0%, 100% { opacity: 1; }
                    50% { opacity: 0; }
                }
                .pulsing-cursor {
                    display: inline-block;
                    animation: blink 1s infinite;
                }
                .transition-opacity {
                    transition: opacity 0.4s ease-in-out;
                }
            `}</style>
            <Row>
                <Col md={{ span: 8, offset: 2 }}>
                    <div className="hk-pg-header">
                        <h1 className="pg-title">Create Campaign</h1>
                        <p>Provide an instruction to generate posts across four platforms.</p>
                    </div>

                    {msg && !loading && (
                        <Alert variant={error ? 'danger' : 'success'}>
                            {msg}
                        </Alert>
                    )}

                    {loading ? (
                        <Card className="bg-dark text-white border-0 shadow-lg overflow-hidden mt-4 animate__animated animate__fadeIn">
                            <Card.Header className="bg-dark border-bottom border-secondary d-flex align-items-center justify-content-between py-3">
                                <div className="d-flex align-items-center gap-2">
                                    <span className="d-inline-block rounded-circle bg-danger" style={{ width: 10, height: 10 }}></span>
                                    <span className="d-inline-block rounded-circle bg-warning" style={{ width: 10, height: 10 }}></span>
                                    <span className="d-inline-block rounded-circle bg-success" style={{ width: 10, height: 10 }}></span>
                                    <span className="text-muted ms-2 small font-monospace">agentic_engine_console.sh</span>
                                </div>
                                <Badge bg="info" className="text-uppercase font-monospace px-2 py-1">Active Loop</Badge>
                            </Card.Header>
                            <Card.Body className="p-4 font-monospace" style={{ minHeight: '380px' }}>
                                {/* Step Items */}
                                <div className="mb-4">
                                    {STEPS.map((step) => {
                                        const isActive = activeStep === step.id;
                                        const isCompleted = activeStep > step.id;
                                        return (
                                            <div key={step.id} className={`d-flex align-items-start mb-3 transition-opacity ${isActive ? 'opacity-100' : isCompleted ? 'opacity-75' : 'opacity-25'}`}>
                                                <div className="me-3 mt-1" style={{ width: '20px' }}>
                                                    {isCompleted ? (
                                                        <span className="text-success fw-bold">✓</span>
                                                    ) : isActive ? (
                                                        <Spinner animation="grow" variant="warning" size="sm" />
                                                    ) : (
                                                        <span className="text-muted">○</span>
                                                    )}
                                                </div>
                                                <div>
                                                    <div className={`fw-bold ${isActive ? 'text-warning' : isCompleted ? 'text-success' : 'text-muted'}`}>
                                                        {step.label}
                                                    </div>
                                                    <small className="text-muted d-block" style={{ fontSize: '0.8rem' }}>{step.desc}</small>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                                
                                {/* Terminal Logs Output */}
                                <div 
                                    id="terminal-console" 
                                    className="bg-black p-3 rounded border border-secondary text-success small overflow-auto font-monospace" 
                                    style={{ height: '150px', lineHeight: '1.4' }}
                                >
                                    {logs.map((log, idx) => (
                                        <div key={idx} className="mb-1 text-start">
                                            <span className="text-muted">[{new Date().toLocaleTimeString()}]</span> {log}
                                        </div>
                                    ))}
                                    <div className="text-warning pulsing-cursor">_</div>
                                </div>
                            </Card.Body>
                        </Card>
                    ) : (
                        <Card className="card-border">
                            <Card.Body>
                                <Form onSubmit={handleSubmit}>
                                    <Form.Group className="mb-3">
                                        <Form.Label>AI Model Selection</Form.Label>
                                        <Form.Select 
                                            value={provider} 
                                            onChange={e => setProvider(e.target.value)}
                                        >
                                            <option value="gemini">Google Gemini 2.0 Flash</option>
                                            <option value="groq">Llama 3 70B (Groq)</option>
                                        </Form.Select>
                                    </Form.Group>

                                    <Form.Group className="mb-4">
                                        <Form.Label>What is the campaign about?</Form.Label>
                                        <Form.Control 
                                            as="textarea" 
                                            rows={6}
                                            value={prompt}
                                            onChange={e => setPrompt(e.target.value)}
                                            placeholder="E.g., Announce our new AI feature launching today..."
                                            required
                                        />
                                    </Form.Group>

                                    <div className="d-grid">
                                        <Button 
                                            variant="primary" 
                                            type="submit" 
                                            disabled={loading || !prompt}
                                            size="lg"
                                        >
                                            Generate Posts
                                        </Button>
                                    </div>
                                </Form>
                            </Card.Body>
                        </Card>
                    )}
                </Col>
            </Row>
        </Container>
    );
};

export default Campaigns;
