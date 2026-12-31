import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { ChatAssistant } from './components/ChatAssistant';
import { Catalog } from './components/Catalog';
import { OrdersList } from './components/OrdersList';
import { AuthModal } from './components/AuthModal';
import { VendorRegisterModal } from './components/VendorRegisterModal';
import { VendorNotificationsModal } from './components/VendorNotificationsModal';
import { useAuth } from './context/AuthContext';
import { api } from './utils/api';
import { Sparkles, Heart } from 'lucide-react';

export function App() {
  const { isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' | 'catalog' | 'orders'
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isVendorModalOpen, setIsVendorModalOpen] = useState(false);
  const [isVendorNotificationsOpen, setIsVendorNotificationsOpen] = useState(false);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [initialPrompt, setInitialPrompt] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  // Periodically check for vendor notifications
  const checkNotifications = async () => {
    try {
      const notifs = await api.getVendorNotifications();
      if (Array.isArray(notifs)) {
        const unread = notifs.filter(n => !n.isRead).length;
        setUnreadNotificationsCount(unread);
      }
    } catch (err) {
      // quiet catch
    }
  };

  useEffect(() => {
    checkNotifications();
    const interval = setInterval(checkNotifications, 12000);
    return () => clearInterval(interval);
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4000);
  };

  const handleOrderViaAI = (promptText) => {
    setInitialPrompt(promptText);
    setActiveTab('chat');
  };

  const handleAuthSuccess = () => {
    showToast('Successfully signed in! You can now place and track orders.');
  };

  const handleVendorRegistered = (vendor) => {
    showToast(`🎉 Store "${vendor.storeName}" registered! AI Concierge has indexed "${vendor.productName}".`);
    // Pre-fill chat with inquiry for newly registered product
    setInitialPrompt(`Find vendors for ${vendor.productName}`);
    setActiveTab('chat');
  };

  return (
    <div className="app-container">
      {/* Navigation */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenVendorRegister={() => setIsVendorModalOpen(true)}
        onOpenVendorNotifications={() => setIsVendorNotificationsOpen(true)}
        unreadNotificationCount={unreadNotificationsCount}
      />

      {/* Main View Area */}
      <main className="main-content">
        {activeTab === 'chat' && (
          <ChatAssistant
            onNavigateToOrders={() => setActiveTab('orders')}
            onOpenAuth={() => setIsAuthModalOpen(true)}
            onOpenVendorRegister={() => setIsVendorModalOpen(true)}
            initialPrompt={initialPrompt}
          />
        )}

        {activeTab === 'catalog' && (
          <Catalog onOrderViaAI={handleOrderViaAI} />
        )}

        {activeTab === 'orders' && (
          isAuthenticated ? (
            <OrdersList onNavigateToChat={() => setActiveTab('chat')} />
          ) : (
            <div className="glass-panel" style={{ textAlign: 'center', padding: '60px 20px', maxWidth: '600px', margin: '40px auto' }}>
              <Sparkles size={36} color="var(--accent-primary)" style={{ margin: '0 auto 16px auto', display: 'block' }} />
              <h2>Sign in to view your orders</h2>
              <p style={{ color: 'var(--text-muted)', margin: '10px 0 24px 0' }}>
                Your orders, delivery statuses, and receipts are linked securely to your account.
              </p>
              <button
                className="btn-primary"
                onClick={() => setIsAuthModalOpen(true)}
              >
                Sign In or Register
              </button>
            </div>
          )
        )}
      </main>

      {/* Footer */}
      <footer className="app-footer" style={{ textAlign: 'center', padding: '24px 20px', borderTop: '1px solid var(--border-subtle)', color: 'var(--text-dim)', fontSize: '0.85rem' }}>
        <p>SendAI Fullstack Platform &bull; Powered by ASP.NET Core &bull; PostgreSQL &bull; Gemini Flash-Lite &bull; React Vite</p>
      </footer>

      {/* Vendor Registration Modal */}
      <VendorRegisterModal
        isOpen={isVendorModalOpen}
        onClose={() => setIsVendorModalOpen(false)}
        onVendorRegistered={handleVendorRegistered}
      />

      {/* Vendor Notifications Modal */}
      <VendorNotificationsModal
        isOpen={isVendorNotificationsOpen}
        onClose={() => {
          setIsVendorNotificationsOpen(false);
          checkNotifications();
        }}
      />

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />

      {/* Floating Toast */}
      {toastMessage && (
        <div className="toast-banner">
          <Sparkles size={18} color="var(--accent-primary)" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default App;
