import React, { useState } from 'react';
import { Card, Button, Form, Alert, Container, Row, Col } from 'react-bootstrap';
import { generateV2Batch } from '../../lib/api';

const Campaigns = () => {
    const [prompt, setPrompt] = useState('');
    const [loading, setLoading] = useState(false);
    const [provider, setProvider] = useState('gemini');
    const [msg, setMsg] = useState('');
    const [error, setError] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!prompt) return;
        setLoading(true);
        setMsg('');
        setError(false);
        try {
            await generateV2Batch({ prompt, provider });
            setMsg('Campaign generated successfully!');
            setTimeout(() => {
                window.location.href = '/post-review';
            }, 1500);
        } catch (err) {
            setMsg(err.message);
            setError(true);
        }
        setLoading(false);
    };

    return (
        <Container className="mt-4">
            <Row>
                <Col md={{ span: 8, offset: 2 }}>
                    <div className="hk-pg-header">
                        <h1 className="pg-title">Create Campaign</h1>
                        <p>Provide an instruction to generate posts across four platforms.</p>
                    </div>

                    {msg && (
                        <Alert variant={error ? 'danger' : 'success'}>
                            {msg}
                        </Alert>
                    )}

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
                                        {loading ? 'Generating...' : 'Generate Posts'}
                                    </Button>
                                </div>
                            </Form>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>
        </Container>
    );
};

export default Campaigns;
