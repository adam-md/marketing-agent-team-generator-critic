import React, { useEffect } from 'react';
import { Container, Row, Col } from 'react-bootstrap';
import CampaignTable from './CampaignTable';
import { connect } from 'react-redux';
import { toggleCollapsedNav } from '../../redux/action/Theme';

const Dashboard = ({ navCollapsed, toggleCollapsedNav }) => {

    useEffect(() => {
        toggleCollapsedNav(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
    return (
        <>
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
                    <Row>
                        <Col md={12} className="mb-md-4 mb-3">
                            <CampaignTable />
                        </Col>
                    </Row>
                </div>
                {/* /Page Body */}
            </Container>
        </>
    )
}

// export default Dashboard
const mapStateToProps = ({ theme }) => {
    const { navCollapsed } = theme;
    return { navCollapsed }
};

export default connect(mapStateToProps, { toggleCollapsedNav })(Dashboard);