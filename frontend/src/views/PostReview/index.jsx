import React, { useEffect, useState } from 'react';
import { Card, Button, Form, Container, Row, Col, Badge, Spinner, Alert } from 'react-bootstrap';
import { getV2Campaigns, updateV2Campaign, regenerateCampaign, deleteV2Campaign } from '../../lib/api';
import moment from 'moment';
import { Edit2, RefreshCw, Trash2, CheckCircle } from 'react-feather';

const PostReview = () => {
    const [campaigns, setCampaigns] = useState([]);
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState({}); // { [id]: boolean }

    const loadCampaigns = () => {
        setLoading(true);
        getV2Campaigns({ limit: 100 })
            .then(res => setCampaigns(res))
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        loadCampaigns();
    }, []);

    const setPostLoading = (id, isLoading) => {
        setActionLoading(prev => ({ ...prev, [id]: isLoading }));
    };

    const handleUpdate = async (id, updates) => {
        setPostLoading(id, true);
        try {
            const updated = await updateV2Campaign(id, updates);
            setCampaigns(prev => prev.map(c => c.task_id === id ? { ...c, ...updated } : c));
        } catch(e) {
            alert('Update failed');
        } finally {
            setPostLoading(id, false);
        }
    }

    const handleRegenerate = async (id) => {
        setPostLoading(id, true);
        try {
            const updated = await regenerateCampaign(id, 'groq'); // Use Llama (groq)
            setCampaigns(prev => prev.map(c => c.task_id === id ? { ...c, ...updated } : c));
        } catch(e) {
            alert('Regenerate failed');
        } finally {
            setPostLoading(id, false);
        }
    }

    const handleDelete = async (id) => {
        if (!window.confirm("Are you sure you want to delete this post?")) return;
        setPostLoading(id, true);
        try {
            await deleteV2Campaign(id);
            setCampaigns(prev => prev.filter(c => c.task_id !== id));
        } catch(e) {
            alert('Delete failed');
        } finally {
            setPostLoading(id, false);
        }
    }

    if (loading) return <Container className="mt-5 text-center"><Spinner animation="border" /></Container>;

    const grouped = campaigns.reduce((acc, curr) => {
        if (!acc[curr.platform]) acc[curr.platform] = [];
        acc[curr.platform].push(curr);
        return acc;
    }, {});

    return (
        <Container className="mt-4">
            <div className="hk-pg-header d-flex justify-content-between align-items-center">
                <div>
                    <h1 className="pg-title">Post Review</h1>
                    <p>Review, edit, and approve your generated social media posts.</p>
                </div>
                <Button variant="outline-secondary" size="sm" onClick={loadCampaigns}>
                    <RefreshCw size={14} className="me-1"/> Refresh All
                </Button>
            </div>

            {Object.keys(grouped).length === 0 ? (
                <Alert variant="info">No campaigns found. Generate some posts first!</Alert>
            ) : (
                <Row>
                    {Object.entries(grouped).map(([platform, posts]) => (
                        <Col md={6} key={platform} className="mb-4">
                            <Card className="card-border h-100">
                                <Card.Header className="bg-light d-flex justify-content-between align-items-center">
                                    <h5 className="mb-0 text-capitalize">{platform}</h5>
                                    <Badge bg="secondary" pill>{posts.length}</Badge>
                                </Card.Header>
                                <Card.Body>
                                    {posts.map(post => (
                                        <div key={post.task_id} className="mb-4 pb-3 border-bottom position-relative">
                                            {actionLoading[post.task_id] && (
                                                <div className="position-absolute w-100 h-100 bg-white opacity-75 d-flex align-items-center justify-content-center" style={{ zIndex: 1, top: 0, left: 0 }}>
                                                    <Spinner animation="border" size="sm" />
                                                </div>
                                            )}
                                            <div className="d-flex justify-content-between mb-2">
                                                <small className="text-muted">{moment(post.created_at).fromNow()}</small>
                                                <Badge bg={
                                                    post.status === 'approved' ? 'success' : 
                                                    post.status === 'pending' ? 'warning' : 'secondary'
                                                }>{post.status}</Badge>
                                            </div>
                                            
                                            <Form.Control 
                                                as="textarea"
                                                rows={4}
                                                defaultValue={post.content}
                                                onBlur={(e) => {
                                                    if (e.target.value !== post.content) {
                                                        handleUpdate(post.task_id, { content: e.target.value })
                                                    }
                                                }}
                                                className="mb-3 bg-light"
                                                disabled={post.status === 'approved'}
                                            />

                                            <div className="d-flex justify-content-between">
                                                <Button 
                                                    variant="flush-dark" 
                                                    size="sm" 
                                                    onClick={() => handleDelete(post.task_id)}
                                                    className="btn-icon btn-rounded flush-soft-hover text-danger"
                                                >
                                                    <Trash2 size={16}/>
                                                </Button>

                                                <div className="d-flex gap-2">
                                                    {post.status !== 'approved' && (
                                                        <Button variant="outline-primary" size="sm" onClick={() => handleRegenerate(post.task_id)}>
                                                            <RefreshCw size={14} className="me-1"/> Regenerate (Llama)
                                                        </Button>
                                                    )}
                                                    {post.status !== 'approved' && (
                                                        <Button variant="success" size="sm" onClick={() => handleUpdate(post.task_id, { status: 'approved' })}>
                                                            <CheckCircle size={14} className="me-1"/> Approve
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </Card.Body>
                            </Card>
                        </Col>
                    ))}
                </Row>
            )}
        </Container>
    );
};

export default PostReview;
