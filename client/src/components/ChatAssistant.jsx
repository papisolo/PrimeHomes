import React, { useState, useEffect, useRef } from 'react';
import { 
  Send, Bot, User, Sparkles, CheckCircle2, Package, MapPin, 
  Trash2, ArrowRight, ShoppingCart, SlidersHorizontal, AlertCircle 
} from 'lucide-react';
import { api } from '../utils/api';
import { useAuth } from '../context/AuthContext';

export const ChatAssistant = ({ onNavigateToOrders, onOpenAuth, initialPrompt = '' }) => {
  const { user, isAuthenticated } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState(initialPrompt);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [showDeliveryOptions, setShowDeliveryOptions] = useState(false);
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  // Suggested prompt pills
  const quickPrompts = [
    { label: "⚡ Order Apex Smart Hub", text: "Order the Apex Smart Home Hub 4K to my address" },
    { label: "🏡 Book Skyline Penthouse", text: "I want to reserve the Skyline Luxury Penthouse" },
    { label: "🛋️ Order Nordic Velvet Chair", text: "Please place an order for the Nordic Velvet Lounge Chair" },
    { label: "🎨 Request Design Consultation", text: "Order the Complete Architectural & Interior Design Consultation" },
    { label: "📦 Custom Item Order", text: "I want to order 4 Custom Solar Inverter Packs for my home" }
  ];

  // Load history on mount or auth change
  useEffect(() => {
    const loadHistory = async () => {
      if (isAuthenticated) {
        try {
          const history = await api.getChatHistory();
          if (history && history.length > 0) {
            setMessages(history.map(m => ({
              role: m.role,
              content: m.content,
              actionType: m.actionType,
              createdAt: m.createdAt,
            })));
            return;
          }
        } catch (err) {
          console.warn('Could not load chat history:', err);
        }
      }

      // Default welcome message if no history
      setMessages([
        {
          role: 'assistant',
          content: `Hello ${user?.fullName ? user.fullName.split(' ')[0] : 'there'}! I am your **PrimeHomes AI Smart Concierge**. 

You can ask me questions, explore property reservations, smart home tech, designer furniture, or simply say **"Order [any item]"** to purchase directly through our AI backend. What can I get started for you today?`,
          actionType: 'welcome',
          createdAt: new Date().toISOString()
        }
      ]);
    };

    loadHistory();
  }, [isAuthenticated, user]);

  // Handle external initial prompt if passed
  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
    }
  }, [initialPrompt]);

  // Scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  const handleSendMessage = async (textToSend = input) => {
    const messageContent = (typeof textToSend === 'string' ? textToSend : input).trim();
    if (!messageContent || loading) return;

    // Optimistically add user message
    const userMsg = {
      role: 'user',
      content: messageContent,
      createdAt: new Date().toISOString()
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const response = await api.chat({
        message: messageContent,
        deliveryAddress: deliveryAddress.trim() || undefined,
        notes: notes.trim() || undefined
      });

      const assistantMsg = {
        role: 'assistant',
        content: response.message,
        placedOrder: response.placedOrder,
        suggestedProducts: response.suggestedProducts,
        actionType: response.actionType,
        createdAt: new Date().toISOString()
      };

      setMessages(prev => [...prev, assistantMsg]);
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: `⚠️ Error contacting the AI backend: ${err.message}. Please verify the backend is running.`,
          actionType: 'error',
          createdAt: new Date().toISOString()
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleClearHistory = async () => {
    if (isAuthenticated) {
      try {
        await api.clearChatHistory();
      } catch (err) {
        console.warn('Failed to clear history:', err);
      }
    }
    setMessages([
      {
        role: 'assistant',
        content: 'Conversation history cleared. How may I assist you with your orders or inquiries today?',
        actionType: 'welcome',
        createdAt: new Date().toISOString()
      }
    ]);
  };

  return (
    <div className="chat-layout">
      {/* Top Banner */}
      <div className="chat-banner glass-panel">
        <div className="banner-content">
          <h2>Talk to Order Anything with <span className="gradient-text">Ollama AI</span></h2>
          <p>Tell the AI what you want to order, request smart home equipment, or book luxury property reservations in natural conversation.</p>
        </div>
        <div className="status-indicator">
          <span className="status-dot"></span>
          <span>AI Online (qwen2.5)</span>
        </div>
      </div>

      {/* Main Chat Window */}
      <div className="chat-window glass-panel">
        {/* Chat Header */}
        <div className="chat-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sparkles size={18} color="#6366f1" />
            <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>AI Order Assistant</span>
          </div>
          <button
            className="btn-secondary"
            onClick={handleClearHistory}
            style={{ padding: '6px 12px', fontSize: '0.8rem' }}
            title="Clear conversation"
            id="clear-chat-btn"
          >
            <Trash2 size={14} />
            <span>Clear Chat</span>
          </button>
        </div>

        {/* Message Stream */}
        <div className="chat-messages">
          {messages.map((msg, index) => (
            <div key={index} className={`message-row ${msg.role}`}>
              <div className="message-avatar">
                {msg.role === 'user' ? <User size={18} /> : <Bot size={20} />}
              </div>

              <div className="message-bubble">
                <div style={{ whiteSpace: 'pre-line' }}>{msg.content}</div>

                {/* If AI Placed an Order: Live Order Card Preview */}
                {msg.placedOrder && (
                  <div className="order-card-preview">
                    <div className="order-card-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <CheckCircle2 size={18} color="#34d399" />
                        <span className="order-number">Order #{msg.placedOrder.orderNumber}</span>
                      </div>
                      <span className="order-badge">{msg.placedOrder.status}</span>
                    </div>

                    <div style={{ margin: '10px 0' }}>
                      {msg.placedOrder.items?.map((item, i) => (
                        <div key={i} className="order-item-line">
                          <span>{item.itemName} × {item.quantity}</span>
                          <span style={{ fontWeight: 600 }}>${item.totalPrice.toFixed(2)}</span>
                        </div>
                      ))}
                    </div>

                    <div className="order-total-line">
                      <span>Total Placed:</span>
                      <span style={{ color: '#34d399' }}>${msg.placedOrder.totalAmount.toFixed(2)}</span>
                    </div>

                    {msg.placedOrder.deliveryAddress && (
                      <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <MapPin size={12} />
                        <span>Delivering to: {msg.placedOrder.deliveryAddress}</span>
                      </div>
                    )}

                    <button
                      className="btn-primary"
                      onClick={onNavigateToOrders}
                      style={{ marginTop: 12, width: '100%', justifyContent: 'center', fontSize: '0.85rem', padding: '8px 14px' }}
                    >
                      <Package size={15} />
                      <span>View in My Orders</span>
                    </button>
                  </div>
                )}

                {/* If Auth is required to order */}
                {msg.actionType === 'auth_required' && !isAuthenticated && (
                  <div style={{ marginTop: 12, padding: 12, background: 'rgba(99, 102, 241, 0.1)', borderRadius: 8, border: '1px solid rgba(99, 102, 241, 0.3)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', color: '#cbd5e1', marginBottom: 10 }}>
                      <AlertCircle size={16} color="#818cf8" />
                      <span>Sign in or create a free account to complete this order.</span>
                    </div>
                    <button
                      className="btn-primary"
                      onClick={onOpenAuth}
                      style={{ padding: '6px 14px', fontSize: '0.85rem' }}
                    >
                      <span>Sign In / Register</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                )}

                {/* Suggested Products from catalog */}
                {msg.suggestedProducts && msg.suggestedProducts.length > 0 && (
                  <div className="chat-suggestions-box">
                    <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase' }}>
                      Recommended Catalog Matches:
                    </span>
                    <div className="chat-suggestions-grid">
                      {msg.suggestedProducts.map(prod => (
                        <div
                          key={prod.id}
                          className="suggestion-card"
                          onClick={() => handleSendMessage(`I would like to order the ${prod.name}`)}
                          title={`Click to order ${prod.name}`}
                        >
                          <img src={prod.imageUrl} alt={prod.name} className="suggestion-thumb" />
                          <div className="suggestion-info">
                            <div className="suggestion-name">{prod.name}</div>
                            <div className="suggestion-price">${prod.price.toLocaleString()}</div>
                          </div>
                          <ShoppingCart size={14} color="#6366f1" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Typing Indicator */}
          {loading && (
            <div className="message-row assistant">
              <div className="message-avatar">
                <Bot size={20} />
              </div>
              <div className="message-bubble typing-bubble">
                <span className="typing-dot"></span>
                <span className="typing-dot"></span>
                <span className="typing-dot"></span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick prompt suggestions */}
        <div className="quick-prompts">
          {quickPrompts.map((qp, idx) => (
            <button
              key={idx}
              className="quick-pill"
              onClick={() => handleSendMessage(qp.text)}
            >
              {qp.label}
            </button>
          ))}
        </div>

        {/* Input Bar */}
        <div className="chat-input-container">
          <form className="chat-form" onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }}>
            {/* Delivery address & notes expandable */}
            {showDeliveryOptions && (
              <div className="delivery-options-bar">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1 }}>
                  <MapPin size={14} color="#94a3b8" />
                  <input
                    type="text"
                    className="delivery-input"
                    placeholder="Delivery destination (e.g. 124 Sunset Blvd, Apt 4)"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                  />
                </div>
                <input
                  type="text"
                  className="delivery-input"
                  placeholder="Special instructions or notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  style={{ maxWidth: '240px' }}
                />
              </div>
            )}

            <div className="chat-input-row">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowDeliveryOptions(!showDeliveryOptions)}
                style={{ padding: '10px 14px', borderRadius: '9999px', fontSize: '0.8rem' }}
                title="Add custom delivery destination or order notes"
              >
                <SlidersHorizontal size={14} />
                <span>{showDeliveryOptions ? 'Hide Details' : 'Add Details'}</span>
              </button>

              <input
                type="text"
                className="chat-input"
                placeholder={isAuthenticated ? "Ask anything or say 'Order [item name]'..." : "Ask questions or describe an order..."}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={loading}
                id="chat-query-input"
              />

              <button
                type="submit"
                className="chat-send-btn"
                disabled={!input.trim() || loading}
                id="chat-send-btn"
                aria-label="Send message to AI"
              >
                <Send size={18} />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
