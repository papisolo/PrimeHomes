import React, { useState, useEffect } from 'react';
import { Bell, Check, MapPin, Store, Package, Clock, ExternalLink, X, RefreshCw, Camera, ShieldCheck, AlertTriangle } from 'lucide-react';
import { api } from '../utils/api';

export const VendorNotificationsModal = ({ isOpen, onClose }) => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filterStore, setFilterStore] = useState('All');
  const [proofPhotos, setProofPhotos] = useState({});
  const [proofNotes, setProofNotes] = useState({});
  const [verifyingOrderId, setVerifyingOrderId] = useState(null);
  const [verificationResults, setVerificationResults] = useState({});

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const data = await api.getVendorNotifications();
      if (Array.isArray(data)) {
        setNotifications(data);
      }
    } catch (err) {
      console.warn('Failed to fetch vendor notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
      const interval = setInterval(fetchNotifications, 10000);
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleMarkAsRead = async (id) => {
    try {
      await api.markVendorNotificationRead(id);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
    } catch (err) {
      console.error('Failed to mark read:', err);
    }
  };

  const handleProofFileChange = (orderId, e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) {
        setProofPhotos(prev => ({ ...prev, [orderId]: ev.target.result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunDispatchVerify = async (orderId) => {
    const photoBase64 = proofPhotos[orderId];
    if (!photoBase64) {
      alert('Please select a packing photo first.');
      return;
    }
    setVerifyingOrderId(orderId);
    try {
      const res = await api.verifyOrderDispatch(orderId, {
        photoBase64,
        observedLabelOrNotes: proofNotes[orderId] || ''
      });
      setVerificationResults(prev => ({ ...prev, [orderId]: res }));
      fetchNotifications();
    } catch (err) {
      alert(err.message || 'Verification failed.');
    } finally {
      setVerifyingOrderId(null);
    }
  };

  const stores = ['All', ...new Set(notifications.map(n => n.vendor?.storeName).filter(Boolean))];
  const filteredNotifications = filterStore === 'All' 
    ? notifications 
    : notifications.filter(n => n.vendor?.storeName === filterStore);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div 
        className="modal-content glass-panel" 
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '680px', width: '90%', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}
      >
        <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '16px', borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Bell size={20} color="var(--accent-emerald)" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 600 }}>Vendor Dispatch Notifications</h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Real-time alerts sent to merchant stores upon customer checkout
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button 
              className="btn-secondary" 
              onClick={fetchNotifications} 
              disabled={loading}
              title="Refresh notifications"
              style={{ padding: '6px 10px', fontSize: '0.8rem' }}
            >
              <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
            </button>
            <button className="modal-close-btn" onClick={onClose} aria-label="Close modal">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Store Filter Tabs */}
        {stores.length > 2 && (
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', padding: '12px 0', borderBottom: '1px solid var(--border-subtle)' }}>
            {stores.map(st => (
              <button
                key={st}
                className={`quick-pill ${filterStore === st ? 'active' : ''}`}
                onClick={() => setFilterStore(st)}
                style={{ 
                  fontSize: '0.75rem', 
                  padding: '4px 10px',
                  background: filterStore === st ? 'var(--accent-primary)' : 'rgba(255,255,255,0.06)',
                  color: filterStore === st ? '#fff' : 'var(--text-main)',
                  whiteSpace: 'nowrap'
                }}
              >
                {st}
              </button>
            ))}
          </div>
        )}

        {/* Notifications List */}
        <div style={{ overflowY: 'auto', flex: 1, padding: '16px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filteredNotifications.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
              <Package size={36} style={{ margin: '0 auto 12px auto', opacity: 0.5 }} />
              <p style={{ fontSize: '0.95rem' }}>No vendor order notifications yet.</p>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>
                When customers order products supplied by registered vendors (like Computer Village or Surulere stores), dispatch alerts will appear here instantly!
              </p>
            </div>
          ) : (
            filteredNotifications.map(notif => (
              <div 
                key={notif.id}
                className="glass-panel"
                style={{
                  padding: '14px 16px',
                  borderRadius: '12px',
                  borderLeft: notif.isRead ? '3px solid var(--border-subtle)' : '3px solid var(--accent-emerald)',
                  background: notif.isRead ? 'rgba(255,255,255,0.02)' : 'rgba(16, 185, 129, 0.05)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span 
                      style={{ 
                        fontSize: '0.72rem', 
                        padding: '2px 8px', 
                        borderRadius: '9999px', 
                        background: notif.isRead ? 'rgba(255,255,255,0.1)' : 'rgba(16, 185, 129, 0.2)',
                        color: notif.isRead ? 'var(--text-muted)' : 'var(--accent-emerald)',
                        fontWeight: 600 
                      }}
                    >
                      {notif.isRead ? 'Seen' : '● New Order Dispatch'}
                    </span>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)' }}>
                      {notif.title}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                    <Clock size={12} />
                    <span>{new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                  {notif.message}
                </p>

                {/* Vendor & Transit Meta */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 4, fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                  {notif.vendor && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Store size={13} color="var(--accent-primary)" />
                      <span><strong>{notif.vendor.storeName}</strong> ({notif.vendor.address})</span>
                    </div>
                  )}

                  {notif.customerDestination && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <MapPin size={13} color="#38bdf8" />
                      <span>Deliver to: <strong>{notif.customerDestination}</strong></span>
                    </div>
                  )}

                  {notif.transitDistanceKm && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ color: 'var(--accent-gold)' }}>🛣️ {notif.transitDistanceKm.toFixed(1)} km transit</span>
                    </div>
                  )}
                </div>

                {/* AI Pre-Dispatch Proof-of-Pack Panel */}
                {notif.orderId && (
                  <div style={{ marginTop: 6, padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Camera size={13} color="var(--accent-emerald)" />
                        <span>AI Proof-of-Pack Dispatch Gate</span>
                      </span>
                      {notif.order?.verificationStatus && (
                        <span style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: 9999, background: notif.order.verificationStatus === 'Passed' ? 'rgba(16,185,129,0.18)' : notif.order.verificationStatus === 'FlaggedMismatch' ? 'rgba(245,158,11,0.18)' : 'rgba(148,163,184,0.18)', color: notif.order.verificationStatus === 'Passed' ? 'var(--accent-emerald)' : notif.order.verificationStatus === 'FlaggedMismatch' ? '#fbbf24' : 'var(--text-muted)' }}>
                          {notif.order.verificationStatus}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <label className="btn-secondary" style={{ cursor: 'pointer', padding: '4px 10px', fontSize: '0.74rem' }}>
                        <span>{proofPhotos[notif.orderId] ? '✓ Photo Ready' : 'Select Packing Photo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleProofFileChange(notif.orderId, e)}
                          style={{ display: 'none' }}
                        />
                      </label>

                      <input
                        type="text"
                        className="form-input"
                        placeholder="Box label / IMEI / variant (e.g. 256GB Titanium)"
                        value={proofNotes[notif.orderId] || ''}
                        onChange={(e) => setProofNotes(prev => ({ ...prev, [notif.orderId]: e.target.value }))}
                        style={{ flex: 1, minWidth: 180, padding: '5px 8px', fontSize: '0.74rem' }}
                      />

                      <button
                        type="button"
                        className="btn-primary"
                        disabled={verifyingOrderId === notif.orderId}
                        onClick={() => handleRunDispatchVerify(notif.orderId)}
                        style={{ padding: '5px 12px', fontSize: '0.74rem' }}
                      >
                        <ShieldCheck size={13} />
                        <span>{verifyingOrderId === notif.orderId ? 'Checking...' : 'Verify & Ship'}</span>
                      </button>
                    </div>

                    {verificationResults[notif.orderId] && (
                      <div style={{ marginTop: 8, padding: 8, borderRadius: 6, fontSize: '0.74rem', background: verificationResults[notif.orderId].passed ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.12)' }}>
                        <div style={{ fontWeight: 700, color: verificationResults[notif.orderId].passed ? 'var(--accent-emerald)' : '#fbbf24', display: 'flex', alignItems: 'center', gap: 5 }}>
                          {verificationResults[notif.orderId].passed ? <ShieldCheck size={14} /> : <AlertTriangle size={14} />}
                          <span>{verificationResults[notif.orderId].summary}</span>
                        </div>
                        {verificationResults[notif.orderId].deliveryPin && (
                          <div style={{ marginTop: 4, color: 'var(--text-main)' }}>
                            <strong>Handover PIN:</strong> {verificationResults[notif.orderId].deliveryPin}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {!notif.isRead && (
                  <div style={{ alignSelf: 'flex-end', marginTop: 4 }}>
                    <button
                      className="btn-secondary"
                      onClick={() => handleMarkAsRead(notif.id)}
                      style={{ padding: '4px 10px', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: 4 }}
                    >
                      <Check size={12} />
                      <span>Acknowledge Receipt</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

