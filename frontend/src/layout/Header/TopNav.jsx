import React from 'react';
import { AlignLeft } from 'react-feather';
import { Button, Container, Dropdown, Nav, Navbar } from 'react-bootstrap';
import { toggleCollapsedNav } from '../../redux/action/Theme';
import { connect } from 'react-redux';
import { Link } from 'react-router-dom';
// import CustomInput from './CustomInput';
import { ThemeSwitcher } from '../../utils/theme-provider/theme-switcher';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../components/AuthProvider';



const TopNav = ({ navCollapsed, toggleCollapsedNav }) => {
    const { session } = useAuth();
    const userEmail = session?.user?.email || 'user@example.com';
    const userName = session?.user?.user_metadata?.full_name || userEmail.split('@')[0];
    const userInitial = userName.charAt(0).toUpperCase();

    return (
        <Navbar expand="xl" className="hk-navbar navbar-light fixed-top" >
            <Container fluid>
                {/* Start Nav */}
                <div className="nav-start-wrap">
                    <Button variant="flush-dark" onClick={() => toggleCollapsedNav(!navCollapsed)} className="btn-icon btn-rounded flush-soft-hover navbar-toggle d-xl-none">
                        <span className="icon">
                            <span className="feather-icon"><AlignLeft /></span>
                        </span>
                    </Button>
                </div>
                {/* /Start Nav */}
                {/* End Nav */}
                <div className="nav-end-wrap">
                    <Nav className="navbar-nav flex-row">
                        <Nav.Item className='ms-2'>
                            <ThemeSwitcher />
                        </Nav.Item>
                        <Nav.Item>
                            <Dropdown className="ps-2">
                                <Dropdown.Toggle as={Link} to="#" className="no-caret">
                                    <div className="avatar avatar-primary avatar-rounded avatar-xs">
                                        <span className="initial-wrap">{userInitial}</span>
                                    </div>
                                </Dropdown.Toggle>
                                <Dropdown.Menu align="end">
                                    <div className="p-2">
                                        <div className="media">
                                            <div className="media-head me-2">
                                                <div className="avatar avatar-primary avatar-sm avatar-rounded">
                                                    <span className="initial-wrap">{userInitial}</span>
                                                </div>
                                            </div>
                                            <div className="media-body">
                                                <div className="d-block fw-medium text-dark">{userName}</div>
                                                <div className="fs-7 mb-2">{userEmail}</div>
                                                <Link to="#" className="d-block fs-8 link-secondary" onClick={() => supabase.auth.signOut()}>
                                                    <u>Sign Out</u>
                                                </Link>
                                            </div>
                                        </div>
                                    </div>
                                </Dropdown.Menu>
                            </Dropdown>
                        </Nav.Item>
                    </Nav>
                </div>
                {/* /End Nav */}
            </Container>
        </Navbar>
    )
}

const mapStateToProps = ({ theme }) => {
    const { navCollapsed } = theme;
    return { navCollapsed }
};

export default connect(mapStateToProps, { toggleCollapsedNav })(TopNav);