import React, { useState, useEffect } from 'react';
import { Package, Clock, MapPin, XCircle, Sparkles, AlertCircle, CheckCircle, CreditCard, ShieldCheck, KeyRound, Camera, AlertTriangle } from 'lucide-react';
import { api, getStoredUser } from '../utils/api';
import { startPaystackPayment } from '../utils/paystackCheckout';
import { PaystackCheckoutModal } from './PaystackCheckoutModal';

export const OrdersList = ({ onNavigateToChat }) => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [activePaystackModal, setActivePaystackModal] = useState(null);
  const [pinInputs, setPinInputs] = useState({});
  const [disputeOrderTarget, setDisputeOrderTarget] = useState(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputePhoto, setDisputePhoto] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);
  const currentUser = getStoredUser();

  const fetchOrders = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getOrders();
      setOrders(data || []);
    } catch (err) {
      setError(err.message || 'Failed to fetch your orders.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleCancelOrder = async (orderId) => {
    if (!window.confirm('Are you sure you want to cancel this order?')) return;
    try {
      await api.cancelOrder(orderId);
      setActionMessage('Order was cancelled successfully.');
      setTimeout(() => setActionMessage(''), 4000);
      fetchOrders();
    } catch (err) {
      alert(`Could not cancel order: ${err.message}`);
    }
  };

  const handlePayWithPaystack = (order) => {
    startPaystackPayment({
      order,
      user: currentUser,
      setModalState: setActivePaystackModal,
      onSuccess: (verifyRes) => {
        setActivePaystackModal(null);
        setActionMessage(`Payment of ₦${order.totalAmount.toLocaleString()} confirmed via Paystack! Funds held safely in Escrow until Delivery PIN verification.`);
        setTimeout(() => setActionMessage(''), 6000);
        fetchOrders();
      },
      onError: (err) => {
        alert(`Payment error: ${err.message}`);
      },
      onClose: () => {
        setActivePaystackModal(null);
      }
    });
  };

  const handleConfirmDeliveryPin = async (orderId, defaultPin = '') => {
    const pin = (pinInputs[orderId] ?? defaultPin).trim();
    if (!pin) {
      alert('Please enter your 4-digit Delivery PIN.');
      return;
    }
    setSubmittingAction(true);
    try {
      const res = await api.confirmOrderDelivery(orderId, pin);
      setActionMessage(res.message || 'Delivery confirmed & Escrow released!');
      setTimeout(() => setActionMessage(''), 6000);
      fetchOrders();
    } catch (err) {
      alert(err.message || 'PIN verification failed.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleMismatchDecision = async (orderId, approveSubstitution) => {
    setSubmittingAction(true);
    try {
      const res = await api.approveOrderMismatch(orderId, {
        approveSubstitution,
        customerNote: approveSubstitution ? 'Buyer approved vendor substitution' : 'Buyer rejected mismatch'
      });
      setActionMessage(res.message);
      setTimeout(() => setActionMessage(''), 6000);
      fetchOrders();
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleDisputePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) setDisputePhoto(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitDispute = async (e) => {
    e.preventDefault();
    if (!disputeOrderTarget || !disputeReason.trim() || !disputePhoto) {
      alert('Please upload an arrival photo and describe what differs from your order.');
      return;
    }
    setSubmittingAction(true);
    try {
      const res = await api.disputeOrder(disputeOrderTarget.id, {
        photoBase64: disputePhoto,
        reason: disputeReason.trim()
      });
      setActionMessage(res.verdict || 'AI Dispute Audit completed.');
      setDisputeOrderTarget(null);
      setDisputeReason('');
      setDisputePhoto('');
      fetchOrders();
    } catch (err) {
      alert(err.message || 'Could not submit dispute.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const parseItemSpecs = (specsJson) => {
    if (!specsJson) return {};
    try {
      return JSON.parse(specsJson);
    } catch {
      return {};
    }
  };

  const getVerificationMeta = (status) => {
    switch (status) {
      case 'Passed':
      case 'BuyerApproved':
        return { label: 'AI Proof-of-Pack Verified', color: '#10b981', bg: 'rgba(16, 185, 129, 0.14)' };
      case 'FlaggedMismatch':
        return { label: '⚠️ AI Flagged Pre-Dispatch Mismatch', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.16)' };
      case 'DeliveryConfirmed':
        return { label: '✓ Exact Item Delivered', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)' };
      case 'Disputed':
        return { label: 'Dispute Audited by AI', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.15)' };
      default:
        return { label: 'Awaiting Vendor Proof-of-Pack', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.14)' };
    }
  };

  const getStatusClass = (status) => {
    const s = (status || '').toLowerCase();
    if (s.includes('confirm')) return 'confirmed';
    if (s.includes('cancel')) return 'cancelled';
    if (s.includes('process')) return 'processing';
    return 'confirmed';
  };

  return (
    <div className="orders-container">
      <div className="orders-header">
        <div>
          <h1>My <span className="gradient-text">Orders</span></h1>
          <p style={{ color: 'var(--text-muted)' }}>Review orders, property reservations, and services placed through the AI Concierge.</p>
        </div>

        <button className="btn-secondary" onClick={fetchOrders} style={{ fontSize: '0.85rem' }}>
          <span>Refresh</span>
        </button>
      </div>

      {actionMessage && (
        <div style={{ marginBottom: 18, padding: '12px 16px', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.28)', borderRadius: 10, color: 'var(--accent-emerald)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle size={18} />
          <span>{actionMessage}</span>
        </div>
      )}

      {error && (
        <div className="alert-box" style={{ marginBottom: 20 }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
          <Sparkles size={28} className="gradient-text" style={{ animation: 'spin 2s linear infinite', margin: '0 auto 12px auto', display: 'block' }} />
          <p>Retrieving your order history...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--text-muted)' }}>
          <Package size={40} style={{ margin: '0 auto 16px auto', opacity: 0.5 }} />
          <h2>No orders placed yet</h2>
          <p style={{ marginTop: 8, fontSize: '0.95rem' }}>You haven't ordered anything yet. You can chat with our AI concierge to request items, schedule reservations, or order smart home equipment.</p>
          <button
            className="btn-primary"
            onClick={onNavigateToChat}
            style={{ marginTop: 20 }}
          >
            <Sparkles size={16} />
            <span>Chat with AI to Place an Order</span>
          </button>
        </div>
      ) : (
        <div>
          {orders.map((order) => (
            <div key={order.id} className="order-item-card glass-panel">
              <div className="order-top-bar">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Package size={22} color="var(--accent-primary)" />
                  <div>
                    <span style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--text-main)', display: 'block' }}>
                      Order #{order.orderNumber}
                    </span>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={12} />
                      {new Date(order.createdAt).toLocaleString(undefined, {
                        dateStyle: 'medium',
                        timeStyle: 'short'
                      })}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {order.paymentStatus === 'Paid' ? (
                    <span className="status-chip paid" title="Paid via Paystack">
                      <ShieldCheck size={13} />
                      <span>Paid via Paystack</span>
                    </span>
                  ) : order.status !== 'Cancelled' ? (
                    <>
                      <span className="status-chip unpaid">
                        Pending Payment
                      </span>
                      <button
                        className="btn-paystack"
                        onClick={() => handlePayWithPaystack(order)}
                        title="Complete payment with Paystack"
                      >
                        <CreditCard size={14} />
                        <span>Pay with Paystack</span>
                      </button>
                    </>
                  ) : null}

                  <span className={`status-chip ${getStatusClass(order.status)}`}>
                    {order.status}
                  </span>

                  {order.status !== 'Cancelled' && (
                    <button
                      className="btn-outline-danger"
                      onClick={() => handleCancelOrder(order.id)}
                      title="Cancel this order"
                    >
                      <XCircle size={14} />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Items Table */}
              <table className="order-table">
                <thead>
                  <tr>
                    <th>Item Description</th>
                    <th>Qty</th>
                    <th>Unit Price</th>
                    <th style={{ textAlign: 'right' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items?.map((item) => {
                    const specs = parseItemSpecs(item.specificationsJson);
                    return (
                      <tr key={item.id}>
                        <td style={{ color: 'var(--text-main)', fontWeight: 500 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            {item.referenceImageUrl && (
                              <img
                                src={item.referenceImageUrl}
                                alt={item.itemName}
                                style={{ width: 38, height: 38, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--border-subtle)' }}
                              />
                            )}
                            <div>
                              <div>{item.itemName}</div>
                              {Object.keys(specs).length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                                  {Object.entries(specs).map(([k, v]) => (
                                    <span key={k} style={{ fontSize: '0.68rem', padding: '2px 6px', borderRadius: 6, background: 'rgba(255,255,255,0.06)', color: 'var(--text-muted)' }}>
                                      {k}: {v}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>{item.quantity}</td>
                        <td>₦{item.unitPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--accent-emerald)' }}>
                          ₦{item.totalPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Zero-Surprise AI Verification & Escrow Panel */}
              {(() => {
                const vMeta = getVerificationMeta(order.verificationStatus);
                return (
                  <div style={{ margin: '12px 0', padding: '12px 14px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <span style={{ fontSize: '0.76rem', fontWeight: 700, padding: '4px 10px', borderRadius: 9999, background: vMeta.bg, color: vMeta.color }}>
                        {vMeta.label}
                      </span>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        Escrow: <strong style={{ color: 'var(--text-main)' }}>{order.escrowStatus || 'Pending'}</strong>
                      </span>
                    </div>

                    {order.preDispatchAiNotes && (
                      <div style={{ marginTop: 8, fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                        <strong style={{ color: 'var(--text-main)' }}>AI Packing Audit:</strong> {order.preDispatchAiNotes}
                      </div>
                    )}

                    {order.disputeAiVerdict && (
                      <div style={{ marginTop: 8, padding: 8, borderRadius: 8, background: 'rgba(239, 68, 68, 0.1)', fontSize: '0.8rem', color: '#fca5a5' }}>
                        <strong>AI Dispute Verdict:</strong> {order.disputeAiVerdict}
                      </div>
                    )}

                    {/* Flagged Mismatch Controls */}
                    {order.verificationStatus === 'FlaggedMismatch' && (
                      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                        <button
                          className="btn-primary"
                          disabled={submittingAction}
                          onClick={() => handleMismatchDecision(order.id, true)}
                          style={{ fontSize: '0.78rem', padding: '6px 12px' }}
                        >
                          <CheckCircle size={14} />
                          <span>Approve Substitution & Ship</span>
                        </button>
                        <button
                          className="btn-outline-danger"
                          disabled={submittingAction}
                          onClick={() => handleMismatchDecision(order.id, false)}
                          style={{ fontSize: '0.78rem', padding: '6px 12px' }}
                        >
                          <XCircle size={14} />
                          <span>Reject & Refund</span>
                        </button>
                      </div>
                    )}

                    {/* Delivery PIN Handover & Dispute Controls */}
                    {order.status !== 'Cancelled' && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
                        {order.deliveryPin && order.verificationStatus !== 'DeliveryConfirmed' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.78rem', color: 'var(--accent-emerald)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                              <KeyRound size={13} /> PIN: {order.deliveryPin}
                            </span>
                            <input
                              type="text"
                              className="form-input"
                              placeholder="Enter PIN"
                              value={pinInputs[order.id] ?? ''}
                              onChange={(e) => setPinInputs(prev => ({ ...prev, [order.id]: e.target.value }))}
                              style={{ width: 100, padding: '5px 8px', fontSize: '0.78rem' }}
                            />
                            <button
                              className="btn-primary"
                              disabled={submittingAction}
                              onClick={() => handleConfirmDeliveryPin(order.id, order.deliveryPin)}
                              style={{ fontSize: '0.76rem', padding: '6px 12px' }}
                            >
                              Confirm Exact Delivery
                            </button>
                          </div>
                        )}

                        {order.verificationStatus !== 'Disputed' && (
                          <button
                            className="btn-secondary"
                            onClick={() => {
                              setDisputeOrderTarget(order);
                              setDisputeReason('');
                              setDisputePhoto('');
                            }}
                            style={{ fontSize: '0.76rem', padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 5 }}
                          >
                            <Camera size={13} />
                            <span>Wrong Item? AI Photo Dispute</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Meta & Total */}
              <div className="order-meta">
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  {order.pickupAddress && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, color: 'var(--accent-primary)', fontWeight: 600 }}>
                      <span>🏪</span>
                      <span>Ordered From: {order.pickupAddress}</span>
                    </div>
                  )}
                  {order.deliveryAddress && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                      <MapPin size={13} color="#38bdf8" />
                      <span>Destination: {order.deliveryAddress}</span>
                    </div>
                  )}
                  {order.distanceKm && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, color: 'var(--accent-emerald)', fontWeight: 600 }}>
                      <span>🚗</span>
                      <span>Courier Transit Distance: {order.distanceKm.toFixed(1)} km</span>
                    </div>
                  )}
                  {order.notes && (
                    <div style={{ marginTop: 4 }}>Instructions: {order.notes}</div>
                  )}
                </div>

                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Grand Total</span>
                  <span style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', fontFamily: 'var(--font-heading)' }}>
                    ₦{order.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Interactive Paystack Checkout Modal */}
      {activePaystackModal && (
        <PaystackCheckoutModal
          paymentData={activePaystackModal.paymentData}
          order={activePaystackModal.order}
          user={activePaystackModal.user}
          onSuccess={(verifyRes) => {
            setActivePaystackModal(null);
            setActionMessage(`Payment of ₦${activePaystackModal.order.totalAmount.toLocaleString()} confirmed via Paystack! Order status is now Processing.`);
            setTimeout(() => setActionMessage(''), 6000);
            fetchOrders();
          }}
          onClose={() => setActivePaystackModal(null)}
        />
      )}

      {/* AI Unboxing / Wrong-Item Dispute Modal */}
      {disputeOrderTarget && (
        <div className="modal-overlay" onClick={() => setDisputeOrderTarget(null)}>
          <div className="modal-content glass-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480, width: '92%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <AlertTriangle size={20} color="#f59e0b" />
              <h3 style={{ margin: 0 }}>Report Wrong / Damaged Item (#{disputeOrderTarget.orderNumber})</h3>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 14 }}>
              Upload a photo of what arrived. PrimeHomes AI compares your arrival photo against the locked order specifications and the vendor&apos;s pre-dispatch Proof-of-Pack photo.
            </p>
            <form onSubmit={handleSubmitDispute}>
              <div className="form-group">
                <label className="form-label">Photo of Received Item *</label>
                <input type="file" accept="image/*" onChange={handleDisputePhotoSelect} className="form-input" required />
                {disputePhoto && (
                  <img src={disputePhoto} alt="Dispute preview" style={{ width: '100%', maxHeight: 160, objectFit: 'cover', borderRadius: 8, marginTop: 8 }} />
                )}
              </div>
              <div className="form-group" style={{ marginTop: 10 }}>
                <label className="form-label">What differs from your order? *</label>
                <textarea
                  className="form-input"
                  rows={3}
                  placeholder="e.g. Ordered 256GB Natural Titanium, received 128GB Black / cracked screen"
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
                <button type="button" className="btn-secondary" onClick={() => setDisputeOrderTarget(null)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={submittingAction}>
                  {submittingAction ? 'Running AI Audit...' : 'Submit for AI Audit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
