import React from 'react';
import { connect } from 'react-redux';
import { toggleCollapsedNav } from '../../redux/action/Theme';
import { Link } from 'react-router-dom';
import { ArrowBarToLeft } from 'tabler-icons-react';
import { Button } from 'react-bootstrap';
import { useTheme } from '../../utils/theme-provider/theme-provider';

//Images
import simplaiIconLight from '../../assets/img/Fichier 10@3x-8x.svg';
import simplaiIconDark from '../../assets/img/Fichier 9@3x-8x.svg';


const SidebarHeader = ({ navCollapsed, toggleCollapsedNav }) => {

    const { theme } = useTheme();

    const toggleSidebar = () => {
        toggleCollapsedNav(!navCollapsed);
        document.getElementById('tggl-btn').blur();
    }
    return (
        <div className="menu-header">
            <span>
                <Link className="navbar-brand d-flex align-items-center" to="/">
                    <img className="brand-img img-fluid" src={theme === "light" ? simplaiIconLight : simplaiIconDark} alt="brand" style={{ width: '32px', height: '32px' }} />
                    {theme === "light" ? 
                        <span className="brand-img logo-light text-dark" style={{ fontFamily: "'Comfortaa', sans-serif", fontSize: '22px', fontWeight: 700, marginLeft: '10px' }}>simplai</span> : 
                        <span className="brand-img logo-dark text-white" style={{ fontFamily: "'Comfortaa', sans-serif", fontSize: '22px', fontWeight: 700, marginLeft: '10px' }}>simplai</span>
                    }
                </Link>
                <Button id="tggl-btn" variant="flush-dark" onClick={toggleSidebar} className="btn-icon btn-rounded flush-soft-hover navbar-toggle">
                    <span className="icon">
                        <span className="svg-icon fs-5">
                            <ArrowBarToLeft />
                        </span>
                    </span>
                </Button>
            </span>
        </div>
    )
}

const mapStateToProps = ({ theme }) => {
    const { navCollapsed } = theme;
    return { navCollapsed }
};

export default connect(mapStateToProps, { toggleCollapsedNav })(SidebarHeader);
