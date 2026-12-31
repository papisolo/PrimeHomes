import React, { useState, useEffect, useRef } from 'react';
import { 
  Send, Bot, User, Sparkles, CheckCircle2, Package, MapPin, Store,
  Trash2, ArrowRight, ShoppingCart, SlidersHorizontal, AlertCircle,
  ExternalLink, Globe, Navigation, Compass, CreditCard, ShieldCheck, Phone,
  Camera, X, Wrench, Armchair, Image as ImageIcon
} from 'lucide-react';
import { api } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { InteractiveProductMap } from './InteractiveProductMap';
import { startPaystackPayment } from '../utils/paystackCheckout';
import { PaystackCheckoutModal } from './PaystackCheckoutModal';

export const ChatAssistant = ({ onNavigateToOrders, onOpenAuth, onOpenVendorRegister, initialPrompt = '' }) => {
  const { user, isAuthenticated } = useAuth();

  const renderFormattedContent = (text) => {
    if (!text) return null;
    const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return <strong key={idx}>{part.slice(2, -2)}</strong>;
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState(initialPrompt);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [showDeliveryOptions, setShowDeliveryOptions] = useState(false);
  const [hoveredProduct, setHoveredProduct] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activePaystackModal, setActivePaystackModal] = useState(null);
  const [directVendorOrder, setDirectVendorOrder] = useState(null);
  const [placingVendorOrder, setPlacingVendorOrder] = useState(false);
  const [vendorOrderError, setVendorOrderError] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);
  const [visualMode, setVisualMode] = useState('auto'); // 'auto' | 'interior_furniture' | 'gadget_repair'
  const [aiProviderInfo, setAiProviderInfo] = useState({ provider: 'Gemini', model: 'gemini-3.5-flash-lite' });
  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    api.getAiProvider()
      .then((info) => {
        if (info?.provider) setAiProviderInfo(info);
      })
      .catch(() => {});
  }, []);

  // Suggested prompt pills localized with store locations & ordering from address
  const quickPrompts = [
    { 
      label: "🍽️ Order Food Bowl (Rice 200, Beans 500, Beef 500)", 
      text: "Order rice 200, beans 500, beef 500 from Mama Put" 
    },
    { 
      label: "🛋️ Furniture & Interior Match", 
      text: "Analyze room photo to match furniture aesthetic and Nordic lounge chairs" 
    },
    { 
      label: "📱 Gadget Repair (Computer Village)", 
      text: "Diagnose cracked phone screen and find replacement parts in Computer Village" 
    },
    { 
      label: "🏪 Find Phone Vendors in Surulere", 
      text: "Find phone vendors in Surulere" 
    },
    { 
      label: "📱 Order Phone from Surulere", 
      text: "I want to order phone from Surulere" 
    },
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
          content: `Hello ${user?.fullName ? user.fullName.split(' ')[0] : 'there'}! I am your **SendAI Smart Concierge**. 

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

  const handleImageFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Please upload an image file (JPG, PNG, WebP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setSelectedImage(event.target?.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSendVisualAnalysis = async () => {
    if (!selectedImage || loading) return;
    setLoading(true);

    const defaultPrompt = visualMode === 'gadget_repair' 
      ? 'Diagnose damaged tech device & find replacement parts in Computer Village / Surulere' 
      : visualMode === 'interior_furniture' 
        ? 'Analyze living room aesthetic and match vendor furniture pieces' 
        : 'Analyze photo to match items and find vendors';

    const promptText = input.trim() || defaultPrompt;

    const userMsg = {
      role: 'user',
      content: promptText,
      image: selectedImage,
      createdAt: new Date().toISOString()
    };

    setMessages(prev => [...prev, userMsg]);
    const imgToSend = selectedImage;
    const modeToSend = visualMode;
    setSelectedImage(null);
    setInput('');

    try {
      const response = await api.analyzeVisualSearch({
        imageBase64: imgToSend,
        mode: modeToSend,
        userPrompt: promptText,
        deliveryAddress: deliveryAddress.trim() || undefined
      });

      const assistantMsg = {
        role: 'assistant',
        content: response.summaryMessage,
        visualSearchResult: response,
        matchedVendors: response.matchedVendors,
        suggestedProducts: response.suggestedProducts,
        actionType: 'visual_analysis',
        createdAt: new Date().toISOString()
      };

      setMessages(prev => [...prev, assistantMsg]);
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: `⚠️ Error during visual analysis: ${err.message}`,
          actionType: 'error',
          createdAt: new Date().toISOString()
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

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
        pendingOrderConfirmation: response.pendingOrderConfirmation,
        suggestedProducts: response.suggestedProducts,
        location: response.location,
        pickupLocation: response.pickupLocation,
        webProducts: response.webProducts,
        matchedVendors: response.matchedVendors,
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

  const parseStorePrice = (rawPrice) => {
    if (typeof rawPrice === 'number' && Number.isFinite(rawPrice)) return rawPrice;
    if (!rawPrice) return 0;
    const numeric = parseFloat(String(rawPrice).replace(/[^0-9.]/g, ''));
    return Number.isFinite(numeric) ? numeric : 0;
  };

  const handleOrderFromStoreOption = (item) => {
    const storeName = item.source || 'Retail Store';
    const targetStore = item.storeLocation || storeName;
    handleOpenVendorOrderModal({
      id: null,
      productId: null,
      storeName,
      productName: item.title,
      productDescription: item.snippet || '',
      address: targetStore,
      price: parseStorePrice(item.price) || 185,
      imageUrl: item.imageUrl || null,
    });
  };

  const handleConfirmExactOrder = async (pending) => {
    if (!pending || loading) return;
    setLoading(true);
    setMessages(prev => [
      ...prev,
      {
        role: 'user',
        content: `✓ Lock exact specs & confirm order: ${pending.itemName}${pending.storeName ? ` from ${pending.storeName}` : ''}`,
        createdAt: new Date().toISOString()
      }
    ]);

    try {
      const response = await api.chat({
        message: pending.confirmPrompt || `Order ${pending.itemName}`,
        deliveryAddress: pending.deliveryAddress || deliveryAddress.trim() || undefined,
        pickupAddress: pending.pickupAddress || pickupAddress.trim() || undefined,
        notes: notes.trim() || undefined,
        confirmOrder: true,
        selectedVendorId: pending.vendorId || null,
        confirmedSpecifications: pending.lockedSpecifications || null
      });

      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: response.message,
          placedOrder: response.placedOrder,
          pendingOrderConfirmation: response.pendingOrderConfirmation,
          suggestedProducts: response.suggestedProducts,
          location: response.location,
          pickupLocation: response.pickupLocation,
          webProducts: response.webProducts,
          matchedVendors: response.matchedVendors,
          actionType: response.actionType,
          createdAt: new Date().toISOString()
        }
      ]);
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: `⚠️ Error confirming exact order: ${err.message}`,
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

  const handleOpenVendorOrderModal = (vendor) => {
    if (!isAuthenticated) {
      if (onOpenAuth) onOpenAuth();
      return;
    }
    setVendorOrderError('');
    setDirectVendorOrder({
      vendor,
      quantity: 1,
      deliveryAddress: deliveryAddress.trim() || 'Plot 14 Admiralty Way, Lekki Phase 1, Lagos',
      notes: notes.trim() || '',
    });
  };

  const handleConfirmDirectVendorOrder = async (e) => {
    e.preventDefault();
    if (!directVendorOrder || placingVendorOrder) return;
    const { vendor, quantity, deliveryAddress: destAddr, notes: orderNote } = directVendorOrder;
    setPlacingVendorOrder(true);
    setVendorOrderError('');

    try {
      const createdOrder = await api.createOrder({
        deliveryAddress: destAddr.trim() || 'Plot 14 Admiralty Way, Lekki Phase 1, Lagos',
        pickupAddress: vendor.address || '',
        contactPhone: '',
        notes: orderNote.trim() || `Direct order from ${vendor.storeName}`,
        items: [
          {
            productId: vendor.productId || null,
            vendorId: vendor.id || null,
            itemName: vendor.productName,
            unitPrice: Number(vendor.price || 100),
            quantity,
          },
        ],
      });

      setDirectVendorOrder(null);
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: `Direct order **#${createdOrder.orderNumber}** placed with **${vendor.storeName}**! Checkout is ready below.`,
          placedOrder: createdOrder,
          actionType: 'order_placed',
          createdAt: new Date().toISOString()
        }
      ]);

      handlePayWithPaystack(createdOrder);
    } catch (err) {
      setVendorOrderError(err.message || 'Could not place order.');
    } finally {
      setPlacingVendorOrder(false);
    }
  };

  const handlePayWithPaystack = (order) => {
    startPaystackPayment({
      order,
      user,
      setModalState: setActivePaystackModal,
      onSuccess: (verifyRes) => {
        setActivePaystackModal(null);
        // Mark local order paid in messages state
        setMessages(prev => prev.map(m => {
          if (m.placedOrder && m.placedOrder.id === order.id) {
            return {
              ...m,
              placedOrder: {
                ...m.placedOrder,
                paymentStatus: 'Paid',
                status: 'Processing',
                paymentReference: verifyRes.reference,
              }
            };
          }
          return m;
        }));

        // Append assistant confirmation
        setMessages(prev => [
          ...prev,
          {
            role: 'assistant',
            content: `🎉 **Payment Verified with Paystack!** ₦${order.totalAmount?.toLocaleString()} was successfully paid for **Order #${order.orderNumber}**.\n\nYour order is now in **Processing** and queued for immediate dispatch.`,
            actionType: 'payment_confirmed',
            createdAt: new Date().toISOString()
          }
        ]);
      },
      onError: (err) => {
        alert(`Paystack payment failed: ${err.message}`);
      },
      onClose: () => {
        setActivePaystackModal(null);
      }
    });
  };

  return (
    <div className="chat-layout">
      {/* Top Banner with Luxury Robotic Concierge Showcase */}
      <div className="chat-banner glass-panel">
        <div className="banner-robot-hero">
          <div className="banner-robot-image-container">
            <img 
              src="/robot-concierge.jpg" 
              alt="SendAI Autonomous Robotic Concierge" 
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
            <span>{aiProviderInfo.model} Online</span>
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
                <span>SendAI Concierge</span>
                <span className="ai-badge">{(aiProviderInfo.provider || 'GEMINI').toUpperCase()}</span>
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
                {msg.image && (
                  <div style={{ marginBottom: 10, borderRadius: 10, overflow: 'hidden', maxWidth: 300, border: '1px solid var(--border-subtle)' }}>
                    <img src={msg.image} alt="Visual query" style={{ width: '100%', height: 'auto', display: 'block' }} />
                  </div>
                )}
                <div style={{ whiteSpace: 'pre-line' }}>{renderFormattedContent(msg.content)}</div>

                {/* Visual Search Result Card */}
                {msg.visualSearchResult && (
                  <div className="visual-analysis-card glass-panel" style={{ marginTop: 14, borderRadius: 12, padding: 16, border: '1px solid rgba(16, 185, 129, 0.35)', background: 'rgba(16, 185, 129, 0.05)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ 
                          fontSize: '0.75rem', 
                          fontWeight: 700, 
                          padding: '4px 10px', 
                          borderRadius: 9999, 
                          background: msg.visualSearchResult.category?.includes('Furniture') ? 'rgba(56, 189, 248, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                          color: msg.visualSearchResult.category?.includes('Furniture') ? '#38bdf8' : '#f59e0b',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4
                        }}>
                          {msg.visualSearchResult.category?.includes('Furniture') ? <Armchair size={13} /> : <Wrench size={13} />}
                          <span>{msg.visualSearchResult.category}</span>
                        </span>
                        <span style={{ fontSize: '0.75rem', color: 'var(--accent-emerald)', fontWeight: 600 }}>
                          ✓ {(msg.visualSearchResult.confidenceScore * 100).toFixed(0)}% Confidence Match
                        </span>
                      </div>
                      {msg.visualSearchResult.estimatedPrice && (
                        <span style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--accent-gold)' }}>
                          Est: ₦{Number(msg.visualSearchResult.estimatedPrice).toLocaleString()}
                        </span>
                      )}
                    </div>

                    <h4 style={{ margin: '0 0 6px 0', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)' }}>
                      {msg.visualSearchResult.detectedItemOrStyle}
                    </h4>

                    <p style={{ margin: '0 0 12px 0', fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                      {msg.visualSearchResult.diagnosisOrAesthetic}
                    </p>

                    {/* Key attributes breakdown */}
                    {msg.visualSearchResult.analysisDetails && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8, marginBottom: 14, background: 'rgba(255,255,255,0.03)', padding: 10, borderRadius: 8 }}>
                        {Object.entries(msg.visualSearchResult.analysisDetails).map(([key, val]) => (
                          <div key={key} style={{ fontSize: '0.78rem' }}>
                            <span style={{ color: 'var(--text-dim)', display: 'block', fontSize: '0.72rem' }}>{key}</span>
                            <span style={{ color: 'var(--text-main)', fontWeight: 500 }}>{val}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* One-click Action Prompt */}
                    {msg.visualSearchResult.suggestedOrderPrompt && (
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => handleSendMessage(msg.visualSearchResult.suggestedOrderPrompt)}
                        style={{ width: '100%', justifyContent: 'center', padding: '10px 16px', fontSize: '0.88rem', fontWeight: 600, gap: 8 }}
                      >
                        <ShoppingCart size={16} />
                        <span>{msg.visualSearchResult.category?.includes('Furniture') ? 'Order Matching Furniture Pieces' : 'Order Replacement Screen / Parts Now'}</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Spec-Lock Confirmation Card (Stops Ambiguity Before Ordering) */}
                {msg.pendingOrderConfirmation && (
                  <div className="glass-panel" style={{ marginTop: 14, padding: 16, borderRadius: 12, border: '1px solid rgba(16, 185, 129, 0.45)', background: 'rgba(16, 185, 129, 0.06)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--accent-emerald)', fontSize: '0.92rem' }}>
                        <ShieldCheck size={17} />
                        <span>Zero-Surprise Spec Lock</span>
                      </div>
                      {msg.pendingOrderConfirmation.exactMatchRate != null && (
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '3px 9px', borderRadius: 9999, background: 'rgba(16, 185, 129, 0.16)', color: 'var(--accent-emerald)' }}>
                          ✓ {Number(msg.pendingOrderConfirmation.exactMatchRate).toFixed(1)}% Exact-Match Vendor
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
                      {msg.pendingOrderConfirmation.referenceImageUrl && (
                        <img
                          src={msg.pendingOrderConfirmation.referenceImageUrl}
                          alt={msg.pendingOrderConfirmation.itemName}
                          style={{ width: 64, height: 64, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border-subtle)' }}
                        />
                      )}
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-main)' }}>
                          {msg.pendingOrderConfirmation.itemName} (×{msg.pendingOrderConfirmation.quantity})
                        </div>
                        {msg.pendingOrderConfirmation.storeName && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>
                            Store: <strong>{msg.pendingOrderConfirmation.storeName}</strong> — {msg.pendingOrderConfirmation.pickupAddress}
                          </div>
                        )}
                        <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--accent-gold)', marginTop: 4 }}>
                          ₦{Number(msg.pendingOrderConfirmation.totalAmount).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    {msg.pendingOrderConfirmation.lockedSpecifications && Object.keys(msg.pendingOrderConfirmation.lockedSpecifications).length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                        {Object.entries(msg.pendingOrderConfirmation.lockedSpecifications).map(([k, v]) => (
                          <span key={k} style={{ fontSize: '0.74rem', padding: '4px 9px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-subtle)', color: 'var(--text-main)' }}>
                            <strong style={{ color: 'var(--text-muted)' }}>{k}:</strong> {v}
                          </span>
                        ))}
                      </div>
                    )}

                    {msg.pendingOrderConfirmation.missingClarifications && msg.pendingOrderConfirmation.missingClarifications.length > 0 && (
                      <div style={{ fontSize: '0.78rem', color: '#fbbf24', marginBottom: 10, padding: '8px 10px', borderRadius: 8, background: 'rgba(245, 158, 11, 0.1)' }}>
                        <strong>Optional details to double-check:</strong> {msg.pendingOrderConfirmation.missingClarifications.join(' • ')}
                      </div>
                    )}

                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => handleConfirmExactOrder(msg.pendingOrderConfirmation)}
                      style={{ width: '100%', justifyContent: 'center', padding: '10px 16px', fontWeight: 700 }}
                    >
                      <CheckCircle2 size={16} />
                      <span>Lock Exact Specs & Place Protected Order</span>
                    </button>
                  </div>
                )}

                {/* If AI Placed an Order: Live Order Card Preview */}
                {msg.placedOrder && (
                  <div className="order-card-preview">
                    <div className="order-card-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <CheckCircle2 size={18} color="var(--accent-emerald)" />
                        <span className="order-number">Order #{msg.placedOrder.orderNumber}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {msg.placedOrder.paymentStatus === 'Paid' ? (
                          <span className="status-chip paid" style={{ fontSize: '0.72rem', padding: '2px 8px' }}>
                            <ShieldCheck size={11} /> Paid via Paystack
                          </span>
                        ) : (
                          <span className="status-chip unpaid" style={{ fontSize: '0.72rem', padding: '2px 8px' }}>
                            Pending Payment
                          </span>
                        )}
                        <span className="order-badge">{msg.placedOrder.status}</span>
                      </div>
                    </div>

                    <div style={{ margin: '10px 0' }}>
                      {msg.placedOrder.items?.map((item, i) => (
                        <div key={i} className="order-item-line">
                          <span>{item.itemName} × {item.quantity}</span>
                          <span style={{ fontWeight: 600 }}>₦{item.totalPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                      ))}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 8, padding: '6px 10px', borderRadius: 8, background: 'rgba(16, 185, 129, 0.08)', fontSize: '0.76rem' }}>
                      <span style={{ color: 'var(--accent-emerald)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
                        <ShieldCheck size={13} />
                        AI Protection: {msg.placedOrder.verificationStatus || 'PendingProof'}
                      </span>
                      {msg.placedOrder.deliveryPin && (
                        <span style={{ color: 'var(--text-main)', fontWeight: 700 }}>
                          Delivery PIN: {msg.placedOrder.deliveryPin}
                        </span>
                      )}
                    </div>

                    <div className="order-total-line">
                      <span>Total Placed:</span>
                      <span style={{ color: 'var(--accent-emerald)', fontWeight: 700 }}>₦{msg.placedOrder.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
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

                    <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                      {msg.placedOrder.paymentStatus !== 'Paid' && (
                        <button
                          className="btn-paystack"
                          onClick={() => handlePayWithPaystack(msg.placedOrder)}
                          style={{ flex: 1, minWidth: 160, justifyContent: 'center', fontSize: '0.85rem', padding: '8px 14px' }}
                        >
                          <CreditCard size={15} />
                          <span>Pay with Paystack (₦{msg.placedOrder.totalAmount?.toLocaleString()})</span>
                        </button>
                      )}

                      <button
                        className="btn-primary"
                        onClick={onNavigateToOrders}
                        style={{ flex: msg.placedOrder.paymentStatus !== 'Paid' ? 'none' : 1, minWidth: 140, justifyContent: 'center', fontSize: '0.85rem', padding: '8px 14px' }}
                      >
                        <Package size={15} />
                        <span>View Orders</span>
                      </button>
                    </div>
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

                {/* Matched Lagos Registered Vendors */}
                {msg.matchedVendors && msg.matchedVendors.length > 0 && (
                  <div className="matched-vendors-box">
                    <div className="matched-vendors-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Store size={16} color="var(--accent-emerald)" />
                        <span>Registered Lagos Vendors & Live Inventory</span>
                      </div>
                      <span className="matched-vendors-count">
                        {msg.matchedVendors.length} Verified Store{msg.matchedVendors.length > 1 ? 's' : ''}
                      </span>
                    </div>

                    <div className="matched-vendors-grid">
                      {msg.matchedVendors.map((vendor, vIdx) => (
                        <div key={vIdx} className="matched-vendor-card">
                          <div className="vendor-card-header">
                            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                              {vendor.imageUrl && (
                                <img
                                  src={vendor.imageUrl}
                                  alt={vendor.productName}
                                  style={{ width: 42, height: 42, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--border-subtle)' }}
                                />
                              )}
                              <div>
                                <div className="vendor-card-store">{vendor.storeName}</div>
                                <div className="vendor-card-owner">Vendor: {vendor.vendorName}</div>
                              </div>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                              <span className="vendor-type-tag">{vendor.productType || 'Product'}</span>
                              <span style={{ fontSize: '0.7rem', color: 'var(--accent-emerald)', fontWeight: 700 }}>
                                ✓ {(vendor.exactMatchRate ?? 100).toFixed(0)}% Exact Match
                              </span>
                            </div>
                          </div>

                          <div className="vendor-card-product">
                            <div className="vendor-product-title">{vendor.productName}</div>
                            <div className="vendor-product-desc">{vendor.productDescription}</div>
                          </div>

                          <div className="vendor-card-details">
                            <div className="vendor-detail-row">
                              <MapPin size={13} color="var(--accent-emerald)" />
                              <span>{vendor.address}</span>
                            </div>
                          </div>

                          <div className="vendor-card-footer">
                            <div className="vendor-price">
                              {vendor.price != null ? `₦${Number(vendor.price).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : 'Inquire Store'}
                            </div>
                            <button
                              type="button"
                              className="btn-order-vendor"
                              onClick={() => handleOpenVendorOrderModal(vendor)}
                              title={`Order ${vendor.productName} directly from ${vendor.storeName}`}
                            >
                              <ShoppingCart size={13} />
                              <span>Order from Vendor</span>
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
                          onClick={() =>
                            handleOpenVendorOrderModal({
                              id: null,
                              productId: prod.id,
                              storeName: 'SendAI Catalog',
                              productName: prod.name,
                              productDescription: prod.description || '',
                              address: 'SendAI Warehouse / Direct Dispatch',
                              price: prod.price,
                              imageUrl: prod.imageUrl,
                            })
                          }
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
          {onOpenVendorRegister && (
            <button
              type="button"
              className="quick-pill vendor-pill"
              onClick={onOpenVendorRegister}
              title="Register your store & products on SendAI"
            >
              <Store size={13} style={{ marginRight: 4 }} />
              <span>+ Become a Vendor</span>
            </button>
          )}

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
          <form className="chat-form" onSubmit={(e) => { 
            e.preventDefault(); 
            if (selectedImage) {
              handleSendVisualAnalysis();
            } else {
              handleSendMessage(); 
            }
          }}>
            {/* Delivery address & Store address expandable bar */}
            {showDeliveryOptions && (
              <div className="delivery-options-bar">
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

            {/* Selected Image Preview & Mode Selector */}
            {selectedImage && (
              <div className="image-preview-banner glass-panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: 10, margin: '8px 12px', border: '1px solid rgba(16, 185, 129, 0.4)', background: 'rgba(16, 185, 129, 0.08)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <img src={selectedImage} alt="Uploaded thumbnail" style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border-subtle)' }} />
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Sparkles size={14} color="var(--accent-emerald)" />
                      <span>Visual AI Match Ready — Choose Mode:</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className={`quick-pill ${visualMode === 'interior_furniture' ? 'active' : ''}`}
                        onClick={() => setVisualMode('interior_furniture')}
                        style={{ fontSize: '0.72rem', padding: '2px 8px', background: visualMode === 'interior_furniture' ? 'var(--accent-primary)' : undefined, color: visualMode === 'interior_furniture' ? '#fff' : undefined }}
                      >
                        🛋️ Living Room / Furniture Match
                      </button>
                      <button
                        type="button"
                        className={`quick-pill ${visualMode === 'gadget_repair' ? 'active' : ''}`}
                        onClick={() => setVisualMode('gadget_repair')}
                        style={{ fontSize: '0.72rem', padding: '2px 8px', background: visualMode === 'gadget_repair' ? 'var(--accent-primary)' : undefined, color: visualMode === 'gadget_repair' ? '#fff' : undefined }}
                      >
                        📱 Gadget Repair (Computer Village)
                      </button>
                      <button
                        type="button"
                        className={`quick-pill ${visualMode === 'auto' ? 'active' : ''}`}
                        onClick={() => setVisualMode('auto')}
                        style={{ fontSize: '0.72rem', padding: '2px 8px', background: visualMode === 'auto' ? 'var(--accent-primary)' : undefined, color: visualMode === 'auto' ? '#fff' : undefined }}
                      >
                        ⚡ Auto
                      </button>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={handleSendVisualAnalysis}
                    disabled={loading}
                    style={{ padding: '6px 14px', fontSize: '0.8rem', fontWeight: 600 }}
                  >
                    <span>Analyze Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedImage(null)}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}
                    title="Remove photo"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            )}

            <div className="chat-input-row">
              <button
                type="button"
                className="btn-secondary chat-tool-btn"
                onClick={() => setShowDeliveryOptions(!showDeliveryOptions)}
                title="Specify custom delivery address or order-from address"
              >
                <SlidersHorizontal size={14} />
                <span className="hide-mobile">{showDeliveryOptions ? 'Hide Addresses' : 'Addresses'}</span>
              </button>

              {/* Photo Upload Button */}
              <button
                type="button"
                className={`btn-secondary chat-tool-btn ${selectedImage ? 'active' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  borderColor: selectedImage ? 'var(--accent-emerald)' : undefined,
                  background: selectedImage ? 'rgba(16, 185, 129, 0.15)' : undefined
                }}
                title="Take/upload photo for Furniture Match or Gadget Repair AI"
                id="chat-photo-btn"
              >
                <Camera size={15} color={selectedImage ? 'var(--accent-emerald)' : 'var(--text-main)'} />
                <span className="hide-mobile">{selectedImage ? 'Photo Ready' : 'Photo AI'}</span>
              </button>
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handleImageFileChange}
              />

              <input
                type="text"
                className="chat-input"
                placeholder={selectedImage ? "Add optional prompt or instructions..." : (isAuthenticated ? "Ask for any item, or say 'Order [item] from [address]'..." : "Ask for any item, or describe an order...")}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={loading}
                id="chat-query-input"
              />

              <button
                type="submit"
                className="chat-send-btn"
                disabled={(!input.trim() && !selectedImage) || loading}
                id="chat-send-btn"
                aria-label="Send message to AI"
              >
                <Send size={18} />
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Direct Vendor Order Modal (No AI Re-Prompt) */}
      {directVendorOrder && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(6px)',
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <form
            onSubmit={handleConfirmDirectVendorOrder}
            className="glass-panel"
            style={{ width: '100%', maxWidth: 460, padding: 24, borderRadius: 16, border: '1px solid var(--border-accent)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '1.05rem' }}>
                <Store size={18} color="var(--accent-emerald)" />
                <span>
                  {directVendorOrder.vendor.id
                    ? 'Direct Vendor Order'
                    : directVendorOrder.vendor.productId
                      ? 'Direct Catalog Order'
                      : 'Direct Store Order'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => !placingVendorOrder && setDirectVendorOrder(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-subtle)', marginBottom: 14 }}>
              {directVendorOrder.vendor.imageUrl && (
                <img
                  src={directVendorOrder.vendor.imageUrl}
                  alt={directVendorOrder.vendor.productName}
                  style={{ width: 72, height: 72, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border-subtle)', flexShrink: 0 }}
                />
              )}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--accent-emerald)' }}>
                  {directVendorOrder.vendor.storeName}
                </div>
                <div style={{ fontSize: '0.98rem', fontWeight: 700, marginTop: 2 }}>
                  {directVendorOrder.vendor.productName}
                </div>
                {directVendorOrder.vendor.productDescription && (
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: 3 }}>
                    {directVendorOrder.vendor.productDescription}
                  </div>
                )}
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
                  Pickup: {directVendorOrder.vendor.address}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>Quantity</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '4px 10px' }}
                  onClick={() => setDirectVendorOrder(d => ({ ...d, quantity: Math.max(1, d.quantity - 1) }))}
                >
                  -
                </button>
                <span style={{ fontWeight: 700, minWidth: 20, textAlign: 'center' }}>{directVendorOrder.quantity}</span>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '4px 10px' }}
                  onClick={() => setDirectVendorOrder(d => ({ ...d, quantity: d.quantity + 1 }))}
                >
                  +
                </button>
              </div>
            </div>

            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                Delivery Destination
              </label>
              <input
                type="text"
                className="delivery-input"
                style={{ width: '100%' }}
                value={directVendorOrder.deliveryAddress}
                onChange={(e) => setDirectVendorOrder(d => ({ ...d, deliveryAddress: e.target.value }))}
                placeholder="Enter delivery address"
                required
              />
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                Exact Spec / Note (Optional)
              </label>
              <input
                type="text"
                className="delivery-input"
                style={{ width: '100%' }}
                value={directVendorOrder.notes}
                onChange={(e) => setDirectVendorOrder(d => ({ ...d, notes: e.target.value }))}
                placeholder="Color, size, or delivery instructions"
              />
            </div>

            {vendorOrderError && (
              <div style={{ color: '#f87171', fontSize: '0.8rem', marginBottom: 10 }}>{vendorOrderError}</div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>Total</span>
              <span style={{ color: 'var(--accent-emerald)', fontWeight: 800, fontSize: '1.1rem' }}>
                ₦{(Number(directVendorOrder.vendor.price || 0) * directVendorOrder.quantity).toLocaleString()}
              </span>
            </div>

            <button
              type="submit"
              className="btn-primary"
              disabled={placingVendorOrder}
              style={{ width: '100%', justifyContent: 'center', padding: '10px 16px', fontWeight: 700 }}
            >
              <CreditCard size={16} />
              <span>{placingVendorOrder ? 'Placing Order...' : 'Place Order & Pay with Paystack'}</span>
            </button>
          </form>
        </div>
      )}

      {/* Paystack Checkout Modal */}
      {activePaystackModal && (
        <PaystackCheckoutModal
          paymentData={activePaystackModal.paymentData}
          order={activePaystackModal.order}
          user={activePaystackModal.user}
          onSuccess={(verifyRes) => {
            const currentModal = activePaystackModal;
            setActivePaystackModal(null);
            setMessages(prev => prev.map(m => {
              if (m.placedOrder && m.placedOrder.id === currentModal.order.id) {
                return {
                  ...m,
                  placedOrder: {
                    ...m.placedOrder,
                    paymentStatus: 'Paid',
                    status: 'Processing',
                    paymentReference: verifyRes.reference,
                  }
                };
              }
              return m;
            }));

            setMessages(prev => [
              ...prev,
              {
                role: 'assistant',
                content: `🎉 **Payment Verified with Paystack!** ₦${currentModal.order.totalAmount?.toLocaleString()} was successfully paid for **Order #${currentModal.order.orderNumber}**.\n\nYour order is now in **Processing** and queued for immediate dispatch.`,
                actionType: 'payment_confirmed',
                createdAt: new Date().toISOString()
              }
            ]);
          }}
          onClose={() => setActivePaystackModal(null)}
        />
      )}
    </div>
  );
};
