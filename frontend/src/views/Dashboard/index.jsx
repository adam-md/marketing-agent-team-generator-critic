import React, { useEffect, useState } from 'react';
import { Container, Row, Col, Card, Spinner } from 'react-bootstrap';
import { Briefcase, CheckCircle, Clock, BookOpen, Share2 } from 'react-feather';
import CampaignTable from './CampaignTable';
import { connect } from 'react-redux';
import { toggleCollapsedNav } from '../../redux/action/Theme';
import { getV2Campaigns, getDocuments } from '../../lib/api';

const Dashboard = ({ navCollapsed, toggleCollapsedNav }) => {
    const [stats, setStats] = useState({
        totalCampaigns: 0,
        approvedCampaigns: 0,
        pendingCampaigns: 0,
        totalDocuments: 0,
        platforms: {}
    });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        toggleCollapsedNav(false);
        
        Promise.all([
            getV2Campaigns({ limit: 100 }),
            getDocuments()
        ]).then(([campaigns, docsRes]) => {
            const approved = campaigns.filter(c => c.status === 'approved' || c.status === 'posted').length;
            const pending = campaigns.filter(c => c.status === 'pending').length;
            const docs = docsRes.documents ? docsRes.documents.length : 0;
            
            // Calculate platform counts
            const platforms = {};
            campaigns.forEach(c => {
                const plat = c.platform ? c.platform.toLowerCase() : 'unknown';
                platforms[plat] = (platforms[plat] || 0) + 1;
            });
            
            setStats({
                totalCampaigns: campaigns.length,
                approvedCampaigns: approved,
                pendingCampaigns: pending,
                totalDocuments: docs,
                platforms
            });
            setLoading(false);
        }).catch(err => {
            console.error("Failed to fetch dashboard stats", err);
            setLoading(false);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    return (
        <>
            <style>{`
                .kpi-card {
                    transition: transform 0.3s ease, box-shadow 0.3s ease;
                    border-radius: 12px;
                }
                .kpi-card:hover {
                    transform: translateY(-5px);
                    box-shadow: 0 10px 20px rgba(0, 0, 0, 0.08) !important;
                }
                .icon-container {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 48px;
                    height: 48px;
                    border-radius: 12px;
                }
            `}</style>
            <Container>
                {/* Page Header */}
                <div className="hk-pg-header pt-7 pb-4">
                    <div className="d-flex">
                        <div className="d-flex flex-wrap justify-content-between flex-1">
                            <div className="mb-lg-0 mb-2 me-8">
                                <h1 className="pg-title">Welcome back to Marketing Agent</h1>
                                <p>Manage your AI generated social media posts and campaigns.</p>
                            </div>
                        </div>
                    </div>
                </div>
                {/* /Page Header */}
                
                {/* Page Body */}
                <div className="hk-pg-body">
                    {loading ? (
                        <div className="text-center py-5">
                            <Spinner animation="border" variant="primary" />
                            <p className="mt-2 text-muted">Loading your dashboard insights...</p>
                        </div>
                    ) : (
                        <>
                            {/* KPI Grid */}
                            <Row className="mb-4">
                                <Col lg={3} sm={6} className="mb-lg-0 mb-3">
                                    <Card className="kpi-card card-border shadow-sm" style={{ background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.08) 0%, rgba(168, 85, 247, 0.03) 100%)', border: '1px solid rgba(99, 102, 241, 0.15)' }}>
                                        <Card.Body className="d-flex align-items-center">
                                            <div className="icon-container me-3" style={{ backgroundColor: 'rgba(99, 102, 241, 0.15)', color: '#6366f1' }}>
                                                <Briefcase size={22} />
                                            </div>
                                            <div>
                                                <h3 className="mb-0 fw-bold">{stats.totalCampaigns}</h3>
                                                <span className="text-muted fs-7 fw-medium">Total Campaigns</span>
                                            </div>
                                        </Card.Body>
                                    </Card>
                                </Col>
                                <Col lg={3} sm={6} className="mb-lg-0 mb-3">
                                    <Card className="kpi-card card-border shadow-sm" style={{ background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(5, 150, 105, 0.03) 100%)', border: '1px solid rgba(16, 185, 129, 0.15)' }}>
                                        <Card.Body className="d-flex align-items-center">
                                            <div className="icon-container me-3" style={{ backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
                                                <CheckCircle size={22} />
                                            </div>
                                            <div>
                                                <h3 className="mb-0 fw-bold">{stats.approvedCampaigns}</h3>
                                                <span className="text-muted fs-7 fw-medium">Approved Posts</span>
                                            </div>
                                        </Card.Body>
                                    </Card>
                                </Col>
                                <Col lg={3} sm={6} className="mb-lg-0 mb-3">
                                    <Card className="kpi-card card-border shadow-sm" style={{ background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.08) 0%, rgba(217, 119, 6, 0.03) 100%)', border: '1px solid rgba(245, 158, 11, 0.15)' }}>
                                        <Card.Body className="d-flex align-items-center">
                                            <div className="icon-container me-3" style={{ backgroundColor: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
                                                <Clock size={22} />
                                            </div>
                                            <div>
                                                <h3 className="mb-0 fw-bold">{stats.pendingCampaigns}</h3>
                                                <span className="text-muted fs-7 fw-medium">Pending Review</span>
                                            </div>
                                        </Card.Body>
                                    </Card>
                                </Col>
                                <Col lg={3} sm={6} className="mb-lg-0 mb-3">
                                    <Card className="kpi-card card-border shadow-sm" style={{ background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.08) 0%, rgba(96, 165, 250, 0.03) 100%)', border: '1px solid rgba(59, 130, 246, 0.15)' }}>
                                        <Card.Body className="d-flex align-items-center">
                                            <div className="icon-container me-3" style={{ backgroundColor: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6' }}>
                                                <BookOpen size={22} />
                                            </div>
                                            <div>
                                                <h3 className="mb-0 fw-bold">{stats.totalDocuments}</h3>
                                                <span className="text-muted fs-7 fw-medium">Knowledge Docs</span>
                                            </div>
                                        </Card.Body>
                                    </Card>
                                </Col>
                            </Row>

                            {/* Main Content Split */}
                            <Row>
                                <Col lg={8} className="mb-lg-0 mb-4">
                                    <CampaignTable />
                                </Col>
                                <Col lg={4}>
                                    <Card className="card-border h-100 shadow-sm">
                                        <Card.Header className="card-header-action py-3">
                                            <div className="d-flex align-items-center">
                                                <Share2 className="text-primary me-2" size={18} />
                                                <h6 className="mb-0">Platform Distribution</h6>
                                            </div>
                                        </Card.Header>
                                        <Card.Body className="pt-4">
                                            {Object.keys(stats.platforms).length === 0 ? (
                                                <div className="text-center py-5 text-muted">
                                                    No platforms generated yet
                                                </div>
                                            ) : (
                                                Object.entries(stats.platforms).map(([platform, count]) => {
                                                    const pct = stats.totalCampaigns ? Math.round((count / stats.totalCampaigns) * 100) : 0;
                                                    let color = 'primary';
                                                    if (platform === 'linkedin') color = 'primary';
                                                    if (platform === 'x' || platform === 'twitter' || platform === 'x.com') color = 'secondary';
                                                    if (platform === 'facebook') color = 'info';
                                                    if (platform === 'instagram') color = 'danger';
                                                    
                                                    return (
                                                        <div key={platform} className="mb-4">
                                                            <div className="d-flex justify-content-between mb-2">
                                                                <span className="text-capitalize fw-bold text-dark fs-7">{platform}</span>
                                                                <span className="text-muted fw-medium fs-7">{count} posts ({pct}%)</span>
                                                            </div>
                                                            <div className="progress" style={{ height: '8px', borderRadius: '4px', backgroundColor: 'rgba(0,0,0,0.05)' }}>
                                                                <div 
                                                                    className={`progress-bar bg-${color}`} 
                                                                    role="progressbar" 
                                                                    style={{ width: `${pct}%`, borderRadius: '4px' }} 
                                                                    aria-valuenow={pct} 
                                                                    aria-valuemin="0" 
                                                                    aria-valuemax="100"
                                                                ></div>
                                                            </div>
                                                        </div>
                                                    );
                                                })
                                            )}
                                        </Card.Body>
                                    </Card>
                                </Col>
                            </Row>
                        </>
                    )}
                </div>
                {/* /Page Body */}
            </Container>
        </>
    )
}

const mapStateToProps = ({ theme }) => {
    const { navCollapsed } = theme;
    return { navCollapsed }
};

export default connect(mapStateToProps, { toggleCollapsedNav })(Dashboard);