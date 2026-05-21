import React from 'react';
import { Col, Container, Row } from 'react-bootstrap';
const Footer = () => {

    return (
        <div className="hk-footer border-0 bg-transparent">
            <Container as="footer" className="footer">
                <Row>
                    <Col xl={8} className="text-center">
                        <p className="footer-text pb-0">
                            <span className="copy-text text-white opacity-55">Simplai © {new Date().getFullYear()} All rights reserved.</span>
                        </p>
                    </Col>
                </Row>
            </Container>
        </div>
    )
}

export default Footer
