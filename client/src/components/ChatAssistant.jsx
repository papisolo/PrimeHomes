import React, { useState, useEffect, useRef } from 'react';
import { 
  Send, Bot, User, Sparkles, CheckCircle2, Package, MapPin, Store,
  Trash2, ArrowRight, ShoppingCart, SlidersHorizontal, AlertCircle,
  ExternalLink, Globe, Navigation, Compass
} from 'lucide-react';
import { api } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { InteractiveProductMap } from './InteractiveProductMap';

export const ChatAssistant = ({ onNavigateToOrders, onOpenAuth, initialPrompt = '' }) => {
  const { user, isAuthenticated } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState(initialPrompt);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [showDeliveryOptions, setShowDeliveryOptions] = useState(false);
  const [hoveredProduct, setHoveredProduct] = useState(null);
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  // Suggested prompt pills localized with store locations & ordering from address
  const quickPrompts = [
    { 
      label: "🏪 Order from Slot Ikeja (25 Medical Rd)", 
      text: "Order Apex Smart Home Hub 4K from Slot Systems at 25 Medical Road, Ikeja to Plot 14 Admiralty Way, Lekki Phase 1" 
    },
    { 
      label: "📍 Order from Plot 14 Admiralty Way, Lekki", 
      text: "Order from Plot 14 Admiralty Way, Lekki Phase 1: buy 2 Nordic Velvet Sculptural Lounge Chairs" 
    },
    { 
      label: "🌐 Find related robot vacuums with store map", 
      text: "Find related smart robot vacuum cleaners and show store options on map in Nigeria" 
    },
    { 
      label: "🔍 Where to buy Dyson vacuum in Nigeria", 
      text: "Where can I buy a Dyson V15 vacuum cleaner in Nigeria with store map locations?" 
    },
    { 
      label: "🏡 Book Skyline Penthouse", 
      text: "I want to reserve the Skyline Luxury Penthouse" 
    }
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

You can:
1. **Provide an item** you want to order — I'll explore the web for options, similar items, and show their **exact store locations on an interactive map**.
2. **Provide an address** and tell me to order from that specific address (e.g. *"Order a laptop from 25 Medical Road, Ikeja"*).
3. **Specify your delivery destination** for door-to-door courier dispatch and distance calculation!

What can I assist you with today?`,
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
        pickupAddress: pickupAddress.trim() || undefined,
        notes: notes.trim() || undefined
      });

      const assistantMsg = {
        role: 'assistant',
        content: response.message,
        placedOrder: response.placedOrder,
        suggestedProducts: response.suggestedProducts,
        location: response.location,
        pickupLocation: response.pickupLocation,
        webProducts: response.webProducts,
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

  const handleOrderFromStoreOption = (item) => {
    const targetStore = item.storeLocation || item.source;
    const dest = deliveryAddress ? ` to ${deliveryAddress}` : '';
    handleSendMessage(`Order ${item.title} from ${item.source} at ${targetStore}${dest}`);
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
      {/* Top Banner with Luxury Robotic Concierge Showcase */}
      <div className="chat-banner glass-panel">
        <div className="banner-robot-hero">
          <div className="banner-robot-image-container">
            <img 
              src="/robot-concierge.jpg" 
              alt="PrimeHomes Autonomous Robotic Concierge" 
              className="banner-robot-img"
            />
            <div className="robot-badge-overlay">
              <span className="status-dot"></span>
              <span>AI Butler Online</span>
            </div>
          </div>

          <div className="banner-content">
            <div className="banner-eyebrow">
              <Sparkles size={14} color="var(--accent-primary)" />
              <span>Autonomous Living Companion</span>
            </div>
            <h2>Meet Your Luxury <span className="gradient-text">AI Concierge</span></h2>
            <p>
              Search the net for product options, view store locations on the map, or tell your butler to order 
              directly from any merchant address with doorstep courier dispatch.
            </p>
            <div className="banner-feature-pills">
              <span className="banner-pill">⚡ Direct AI Procurement</span>
              <span className="banner-pill">🗺️ Interactive Store Map</span>
              <span className="banner-pill">📍 Order from Any Address</span>
            </div>
          </div>
        </div>

        <div className="banner-aside">
          <div className="status-indicator">
            <span className="status-dot"></span>
            <span>qwen2.5 Online</span>
          </div>
        </div>
      </div>

      {/* Main Chat Window */}
      <div className="chat-window glass-panel">
        {/* Chat Header */}
        <div className="chat-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="chat-header-robot-frame">
              <img 
                src="/robot-concierge.jpg" 
                alt="AI Butler" 
                className="chat-header-avatar" 
              />
              <span className="robot-online-indicator"></span>
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>PrimeHomes AI Concierge</span>
                <span className="ai-badge">OLLAMA</span>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Item search &bull; Store map locations &bull; Address procurement
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {isAuthenticated && (
              <button 
                className="btn-icon" 
                onClick={handleClearHistory}
                title="Clear conversation history"
                aria-label="Clear conversation history"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Messages Body */}
        <div className="chat-messages">
          {messages.map((msg, index) => (
            <div key={index} className={`message-row ${msg.role}`}>
              <div className="message-avatar">
                {msg.role === 'assistant' ? (
                  <img 
                    src="/robot-concierge.jpg" 
                    alt="AI Concierge" 
                    className="avatar-robot-img" 
                  />
                ) : (
                  <div className="user-avatar-circle">
                    {user?.fullName ? user.fullName[0].toUpperCase() : 'U'}
                  </div>
                )}
              </div>

              <div className="message-bubble">
                <div style={{ whiteSpace: 'pre-line' }}>{msg.content}</div>

                {/* If AI Placed an Order: Live Order Card Preview */}
                {msg.placedOrder && (
                  <div className="order-card-preview">
                    <div className="order-card-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <CheckCircle2 size={18} color="var(--accent-emerald)" />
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
                      <span style={{ color: 'var(--accent-emerald)' }}>${msg.placedOrder.totalAmount.toFixed(2)}</span>
                    </div>

                    {/* Dual Location Grid (Ordered From & Delivered To) */}
                    <div className="dual-location-grid">
                      {msg.placedOrder.pickupAddress && (
                        <div className="location-box pickup">
                          <div className="location-box-label">
                            <Store size={12} />
                            <span>Ordered From (Store)</span>
                          </div>
                          <div className="location-box-value">{msg.placedOrder.pickupAddress}</div>
                        </div>
                      )}

                      {msg.placedOrder.deliveryAddress && (
                        <div className="location-box delivery">
                          <div className="location-box-label">
                            <MapPin size={12} />
                            <span>Delivering To</span>
                          </div>
                          <div className="location-box-value">{msg.placedOrder.deliveryAddress}</div>
                        </div>
                      )}
                    </div>

                    {msg.placedOrder.distanceKm && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--accent-emerald)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                        <Navigation size={13} />
                        <span>Courier Route Distance: {msg.placedOrder.distanceKm.toFixed(1)} km</span>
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

                {/* Interactive Leaflet Map for Locations & Store Pins */}
                {((msg.webProducts && msg.webProducts.length > 0) || 
                  (msg.location && msg.location.isFound) || 
                  (msg.pickupLocation && msg.pickupLocation.isFound)) && (
                  <InteractiveProductMap
                    deliveryLocation={msg.location}
                    pickupLocation={msg.pickupLocation}
                    webProducts={msg.webProducts || []}
                    routeDistanceKm={msg.placedOrder?.distanceKm}
                    activeProduct={hoveredProduct}
                    onSelectStore={handleOrderFromStoreOption}
                  />
                )}

                {/* Web Products Options Surfed from the Internet */}
                {msg.webProducts && msg.webProducts.length > 0 && (
                  <div className="web-products-box">
                    <div className="web-products-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Globe size={16} color="var(--accent-primary)" />
                        <span>Product Options & Store Locations</span>
                      </div>
                      <span className="web-products-count">{msg.webProducts.length} Retailers Found</span>
                    </div>

                    <div className="web-products-grid">
                      {msg.webProducts.map((item, idx) => (
                        <div 
                          key={idx} 
                          className="web-product-card"
                          onMouseEnter={() => setHoveredProduct(item)}
                        >
                          <div>
                            <div className="web-product-top">
                              <span className="web-product-retailer">{item.source}</span>
                              {item.price && <span className="web-product-price">{item.price}</span>}
                            </div>

                            <div className="web-product-title" title={item.title}>
                              {item.title}
                            </div>

                            {item.storeLocation && (
                              <div style={{ fontSize: '0.74rem', color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 4, fontWeight: 500 }}>
                                <Store size={12} />
                                <span>{item.storeLocation}</span>
                              </div>
                            )}

                            {item.distanceKm && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--accent-emerald)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2, fontWeight: 600 }}>
                                <Navigation size={11} />
                                <span>{item.distanceKm.toFixed(1)} km from your location</span>
                              </div>
                            )}

                            {item.snippet && (
                              <div className="web-product-snippet" style={{ marginTop: 6 }}>
                                {item.snippet}
                              </div>
                            )}
                          </div>

                          <div className="web-product-actions" style={{ marginTop: 10 }}>
                            <button
                              type="button"
                              className="btn-web-store"
                              onClick={() => setHoveredProduct(item)}
                              title="Highlight on map"
                            >
                              <Compass size={12} />
                              <span>Focus Pin</span>
                            </button>

                            <button
                              type="button"
                              className="btn-web-order"
                              onClick={() => handleOrderFromStoreOption(item)}
                              title="Order directly from this store address"
                            >
                              <ShoppingCart size={13} />
                              <span>Order from Store</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* If Auth is required to order */}
                {msg.actionType === 'auth_required' && !isAuthenticated && (
                  <div style={{ marginTop: 12, padding: 12, background: 'rgba(197, 155, 78, 0.08)', borderRadius: 8, border: '1px solid var(--border-accent)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', color: 'var(--text-main)', marginBottom: 10 }}>
                      <AlertCircle size={16} color="var(--accent-primary)" />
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
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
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
                          <ShoppingCart size={14} color="var(--accent-primary)" />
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
                <img 
                  src="/robot-concierge.jpg" 
                  alt="AI Concierge" 
                  className="avatar-robot-img" 
                />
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
            {/* Delivery address & Store address expandable bar */}
            {showDeliveryOptions && (
              <div className="delivery-options-bar" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, padding: '10px 14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MapPin size={14} color="#38bdf8" />
                  <input
                    type="text"
                    className="delivery-input"
                    placeholder="Deliver To (Destination Address)"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Store size={14} color="var(--accent-primary)" />
                  <input
                    type="text"
                    className="delivery-input"
                    placeholder="Order From (Store / Merchant Address)"
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                  />
                </div>

                <input
                  type="text"
                  className="delivery-input"
                  placeholder="Special instructions or notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            )}

            <div className="chat-input-row">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowDeliveryOptions(!showDeliveryOptions)}
                style={{ padding: '10px 14px', borderRadius: '9999px', fontSize: '0.8rem' }}
                title="Specify custom delivery address or order-from address"
              >
                <SlidersHorizontal size={14} />
                <span>{showDeliveryOptions ? 'Hide Addresses' : 'Set Addresses'}</span>
              </button>

              <input
                type="text"
                className="chat-input"
                placeholder={isAuthenticated ? "Ask for any item, or say 'Order [item] from [address]'..." : "Ask for any item, or describe an order..."}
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
