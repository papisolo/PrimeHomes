import React, { useState, useEffect } from 'react';
import { Bot, Compass, PackageCheck, LogIn, LogOut, Sparkles, Sun, Moon, User as UserIcon, Store, Bell } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Navbar = ({ activeTab, setActiveTab, onOpenAuth, onOpenVendorRegister, onOpenVendorNotifications, unreadNotificationCount = 0 }) => {
  const { user, isAuthenticated, logout } = useAuth();
  const [theme, setTheme] = useState('dark');

  useEffect(() => {
    try {
      const current = document.documentElement.getAttribute('data-theme') || 'dark';
      setTheme(current);
    } catch (e) {}
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('primehomes-theme', next);
    } catch (e) {}
  };

  return (
    <nav className="navbar">
      <div className="nav-inner">
        {/* Brand */}
        <div className="brand" onClick={() => setActiveTab('chat')}>
          <div className="brand-icon-wrapper">
            <Sparkles size={22} />
          </div>
          <div>
            <div className="brand-title">Send<span className="gradient-text">AI</span></div>
            <div className="brand-subtitle">AI Smart Concierge</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="nav-links">
          <button
            className={`nav-btn ${activeTab === 'chat' ? 'active' : ''}`}
            onClick={() => setActiveTab('chat')}
            id="nav-chat-btn"
          >
            <Bot size={18} />
            <span>AI Concierge</span>
          </button>

          <button
            className={`nav-btn ${activeTab === 'catalog' ? 'active' : ''}`}
            onClick={() => setActiveTab('catalog')}
            id="nav-catalog-btn"
          >
            <Compass size={18} />
            <span>Browse Catalog</span>
          </button>

          {isAuthenticated && (
            <button
              className={`nav-btn ${activeTab === 'orders' ? 'active' : ''}`}
              onClick={() => setActiveTab('orders')}
              id="nav-orders-btn"
            >
              <PackageCheck size={18} />
              <span>My Orders</span>
            </button>
          )}
        </div>

        {/* Actions / User Profile & Theme Toggle */}
        <div className="nav-actions">
          {onOpenVendorNotifications && (
            <button
              className="btn-notification-nav"
              onClick={onOpenVendorNotifications}
              title="View Vendor Order Notifications & Dispatch Alerts"
              id="nav-notifications-btn"
            >
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <Bell size={16} />
                {unreadNotificationCount > 0 && (
                  <span className="nav-notification-badge">{unreadNotificationCount}</span>
                )}
              </div>
              <span className="hide-mobile">Vendor Alerts</span>
            </button>
          )}

          {onOpenVendorRegister && (
            <button
              className="btn-vendor-nav"
              onClick={onOpenVendorRegister}
              title="Register as a physical store / vendor on SendAI"
              id="nav-vendor-btn"
            >
              <Store size={15} color="var(--accent-emerald)" />
              <span className="hide-mobile">Become a Vendor</span>
            </button>
          )}

          <button
            className="theme-toggle-btn"
            onClick={toggleTheme}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
            aria-label="Toggle color theme"
            id="theme-toggle-btn"
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          {isAuthenticated ? (
            <>
              <div className="user-badge">
                <div className="user-avatar">
                  {user?.fullName?.charAt(0) || user?.username?.charAt(0) || 'U'}
                </div>
                <span className="user-name hide-mobile">{user?.fullName || user?.username}</span>
              </div>
              <button
                className="btn-secondary"
                onClick={logout}
                title="Log out"
                id="logout-btn"
              >
                <LogOut size={16} />
                <span className="hide-mobile">Logout</span>
              </button>
            </>
          ) : (
            <button
              className="btn-primary"
              onClick={onOpenAuth}
              id="open-auth-btn"
            >
              <LogIn size={16} />
              <span>Sign In / Register</span>
            </button>
          )}
        </div>
      </div>
    </nav>
  );
};
