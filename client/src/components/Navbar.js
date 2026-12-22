import React, { useContext, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';

const Navbar = () => {
  const { user, logout } = useContext(AuthContext);
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const isActive = (path) => location.pathname === path;

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  return (
    <header className="sp-nav">
      <div className="sp-nav-inner">
        <Link to="/" className="sp-brand" onClick={() => setMenuOpen(false)}>
          <span className="sp-brand-icon" aria-hidden="true">⚡</span>
          <span>WebCheck Pro</span>
        </Link>

        <button
          className="sp-mobile-toggle"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Toggle navigation menu"
        >
          {menuOpen ? '✕' : '☰'}
        </button>

        <nav className={`sp-nav-links ${menuOpen ? 'open' : ''}`}>
          <Link to="/" className={`sp-nav-link ${isActive('/') ? 'active' : ''}`} onClick={() => setMenuOpen(false)}>
            Overview
          </Link>
          <Link to="/analyze" className={`sp-nav-link ${isActive('/analyze') ? 'active' : ''}`} onClick={() => setMenuOpen(false)}>
            Analyze URL
          </Link>
          {user && (
            <Link to="/my-analyses" className={`sp-nav-link ${isActive('/my-analyses') ? 'active' : ''}`} onClick={() => setMenuOpen(false)}>
              My Reports
            </Link>
          )}
        </nav>

        <div className={`sp-nav-actions ${menuOpen ? 'open' : ''}`}>
          {user ? (
            <>
              <span className="sp-user-chip">
                <span className="sp-user-avatar">{(user.name || 'U').charAt(0).toUpperCase()}</span>
                <span>{user.name}</span>
              </span>
              <button onClick={handleLogout} className="btn btn-secondary btn-sm">
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm" onClick={() => setMenuOpen(false)}>
                Sign in
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm" onClick={() => setMenuOpen(false)}>
                Get Started Free
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

export default Navbar;
