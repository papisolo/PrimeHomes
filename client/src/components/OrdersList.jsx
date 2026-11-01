import React, { useState, useEffect } from 'react';
import { Package, Clock, MapPin, XCircle, Sparkles, AlertCircle, CheckCircle } from 'lucide-react';
import { api } from '../utils/api';

export const OrdersList = ({ onNavigateToChat }) => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');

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

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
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
                  {order.items?.map((item) => (
                    <tr key={item.id}>
                      <td style={{ color: 'var(--text-main)', fontWeight: 500 }}>
                        {item.itemName}
                      </td>
                      <td>{item.quantity}</td>
                      <td>${item.unitPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--accent-emerald)' }}>
                        ${item.totalPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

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
                    ${order.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
