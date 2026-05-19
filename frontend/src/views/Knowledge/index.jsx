import React, { useState, useEffect, useRef } from 'react';
import { Card, Button, Form, Container, Row, Col, Spinner, Alert, ListGroup } from 'react-bootstrap';
import { uploadPdf, uploadUrl, getDocuments, deleteDocument } from '../../lib/api';
import { FileText, Link, Trash2 } from 'react-feather';

const Knowledge = () => {
    const [docs, setDocs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [urlInput, setUrlInput] = useState('');
    const fileRef = useRef();

    const loadDocs = () => {
        setLoading(true);
        getDocuments()
            .then(res => setDocs(res.documents || []))
            .catch(console.error)
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        loadDocs();
    }, []);

    const handleFileUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploading(true);
        try {
            await uploadPdf(file);
            loadDocs();
        } catch (err) {
            alert('Upload failed: ' + err.message);
        }
        setUploading(false);
        if (fileRef.current) fileRef.current.value = '';
    };

    const handleUrlUpload = async (e) => {
        e.preventDefault();
        if (!urlInput) return;
        setUploading(true);
        try {
            await uploadUrl(urlInput);
            setUrlInput('');
            loadDocs();
        } catch (err) {
            alert('Upload failed: ' + err.message);
        }
        setUploading(false);
    };

    const handleDelete = async (title) => {
        if (!window.confirm('Delete this document?')) return;
        try {
            await deleteDocument(title);
            loadDocs();
        } catch (err) {
            alert('Delete failed: ' + err.message);
        }
    };

    return (
        <Container className="mt-4">
            <div className="hk-pg-header">
                <h1 className="pg-title">Knowledge Base</h1>
                <p>Upload PDFs or add URLs to provide context for your AI Agent.</p>
            </div>

            <Row>
                <Col md={5}>
                    <Card className="card-border mb-4">
                        <Card.Header>
                            <h5 className="mb-0">Add Document</h5>
                        </Card.Header>
                        <Card.Body>
                            <div className="mb-4">
                                <h6><FileText size={16} className="me-2" />Upload PDF</h6>
                                <Form.Control 
                                    type="file" 
                                    accept=".pdf"
                                    onChange={handleFileUpload}
                                    disabled={uploading}
                                    ref={fileRef}
                                />
                            </div>

                            <hr />

                            <div className="mt-4">
                                <h6><Link size={16} className="me-2" />Add Website URL</h6>
                                <Form onSubmit={handleUrlUpload} className="d-flex gap-2">
                                    <Form.Control 
                                        type="url" 
                                        placeholder="https://example.com"
                                        value={urlInput}
                                        onChange={e => setUrlInput(e.target.value)}
                                        disabled={uploading}
                                    />
                                    <Button type="submit" disabled={uploading || !urlInput}>Add</Button>
                                </Form>
                            </div>

                            {uploading && (
                                <div className="mt-3 text-primary d-flex align-items-center">
                                    <Spinner size="sm" className="me-2" animation="border" /> Processing...
                                </div>
                            )}
                        </Card.Body>
                    </Card>
                </Col>

                <Col md={7}>
                    <Card className="card-border">
                        <Card.Header>
                            <h5 className="mb-0">Stored Documents</h5>
                        </Card.Header>
                        <Card.Body>
                            {loading ? (
                                <Spinner animation="border" />
                            ) : docs.length === 0 ? (
                                <Alert variant="light">No documents found. Add some to get started!</Alert>
                            ) : (
                                <ListGroup variant="flush">
                                    {docs.map(doc => (
                                        <ListGroup.Item key={doc.title} className="d-flex justify-content-between align-items-center px-0">
                                            <div className="d-flex align-items-center">
                                                {doc.source_type === 'pdf' ? <FileText size={18} className="text-primary me-3"/> : <Link size={18} className="text-success me-3"/>}
                                                <span className="text-truncate" style={{ maxWidth: '300px' }}>{doc.title}</span>
                                            </div>
                                            <Button variant="flush-dark" size="sm" onClick={() => handleDelete(doc.title)} className="text-danger p-0 border-0">
                                                <Trash2 size={16} />
                                            </Button>
                                        </ListGroup.Item>
                                    ))}
                                </ListGroup>
                            )}
                        </Card.Body>
                    </Card>
                </Col>
            </Row>
        </Container>
    );
};

export default Knowledge;
