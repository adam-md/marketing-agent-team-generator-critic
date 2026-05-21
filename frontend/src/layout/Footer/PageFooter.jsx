import React from 'react';
import { Col, Container, Row } from 'react-bootstrap';
const PageFooter = () => {
    return (
        <div className="hk-footer">
            <Container as="footer" className="footer">
                <Row>
                    <Col xl={12}>
                        <p className="footer-text">
                            <span className="copy-text">Simplai © {new Date().getFullYear()} All rights reserved.</span>
                        </p>
                    </Col>
                </Row>
            </Container>
        </div>
    )
}

export default PageFooter
