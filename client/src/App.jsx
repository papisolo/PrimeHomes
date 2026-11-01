import React, { useState } from 'react';
import { Navbar } from './components/Navbar';
import { ChatAssistant } from './components/ChatAssistant';
import { Catalog } from './components/Catalog';
import { OrdersList } from './components/OrdersList';
import { AuthModal } from './components/AuthModal';
import { useAuth } from './context/AuthContext';
import { Sparkles, Heart } from 'lucide-react';

export function App() {
  const { isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' | 'catalog' | 'orders'
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [initialPrompt, setInitialPrompt] = useState('');
  const [toastMessage, setToastMessage] = useState('');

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

  return (
    <div className="app-container">
      {/* Navigation */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenAuth={() => setIsAuthModalOpen(true)}
      />

      {/* Main View Area */}
      <main className="main-content">
        {activeTab === 'chat' && (
          <ChatAssistant
            onNavigateToOrders={() => setActiveTab('orders')}
            onOpenAuth={() => setIsAuthModalOpen(true)}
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
      <footer style={{ textAlign: 'center', padding: '24px 20px', borderTop: '1px solid var(--border-subtle)', color: 'var(--text-dim)', fontSize: '0.85rem' }}>
        <p>PrimeHomes Fullstack AI Platform &bull; Powered by ASP.NET Core &bull; PostgreSQL &bull; Ollama &bull; React Vite</p>
      </footer>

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
