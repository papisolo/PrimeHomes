import React, { useState } from 'react';
import { CreditCard, CheckCircle2, ShieldCheck, X, Building2, Smartphone, Loader2, Sparkles } from 'lucide-react';
import { api } from '../utils/api';

export const PaystackCheckoutModal = ({ paymentData, order, user, onSuccess, onClose }) => {
  const [selectedChannel, setSelectedChannel] = useState('card');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [cardNumber, setCardNumber] = useState('4084 0800 0000 4081');
  const [cardExpiry, setCardExpiry] = useState('12/28');
  const [cardCvv, setCardCvv] = useState('408');

  if (!paymentData || !order) return null;

  const handleSimulatePayment = async () => {
    setProcessing(true);
    setError('');
    try {
      // Complete payment verification with backend
      const verifyRes = await api.verifyPayment(paymentData.reference);
      if (verifyRes.success) {
        if (onSuccess) onSuccess(verifyRes);
      } else {
        setError(verifyRes.message || 'Payment verification could not be validated.');
      }
    } catch (err) {
      setError(err.message || 'Error communicating with payment verification server.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="paystack-modal-backdrop" onClick={onClose}>
      <div className="paystack-modal-dialog" onClick={(e) => e.stopPropagation()}>
        {/* Paystack Branded Header */}
        <div className="paystack-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="paystack-logo-badge">
              <span>P</span>
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1rem', color: '#fff', letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>paystack</span>
                <span className="paystack-test-pill">TEST MODE</span>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.7)' }}>
                Secured by Paystack Payments
              </div>
            </div>
          </div>

          <button className="paystack-modal-close" onClick={onClose} aria-label="Close payment modal">
            <X size={18} />
          </button>
        </div>

        {/* Order Summary Ribbon */}
        <div className="paystack-summary-ribbon">
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Order #{order.orderNumber}
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-main)', fontWeight: 600 }}>
              {user?.email || paymentData.email || 'customer@primehomes.com'}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Amount to Pay</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--accent-emerald)', fontFamily: 'var(--font-heading)' }}>
              ₦{order.totalAmount?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        {/* Channels Selector */}
        <div className="paystack-channels-tab">
          <button
            className={`paystack-channel-btn ${selectedChannel === 'card' ? 'active' : ''}`}
            onClick={() => setSelectedChannel('card')}
          >
            <CreditCard size={15} />
            <span>Card</span>
          </button>
          <button
            className={`paystack-channel-btn ${selectedChannel === 'bank' ? 'active' : ''}`}
            onClick={() => setSelectedChannel('bank')}
          >
            <Building2 size={15} />
            <span>Bank Transfer</span>
          </button>
          <button
            className={`paystack-channel-btn ${selectedChannel === 'ussd' ? 'active' : ''}`}
            onClick={() => setSelectedChannel('ussd')}
          >
            <Smartphone size={15} />
            <span>USSD</span>
          </button>
        </div>

        {/* Channel Body */}
        <div className="paystack-channel-body">
          {error && (
            <div className="paystack-error-banner">
              <span>{error}</span>
            </div>
          )}

          {selectedChannel === 'card' && (
            <div className="paystack-card-form">
              <label className="paystack-label">
                <span>Card Number</span>
                <input
                  type="text"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  className="paystack-input"
                  placeholder="0000 0000 0000 0000"
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 10 }}>
                <label className="paystack-label">
                  <span>Valid Thru</span>
                  <input
                    type="text"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                    className="paystack-input"
                    placeholder="MM/YY"
                  />
                </label>
                <label className="paystack-label">
                  <span>CVV</span>
                  <input
                    type="password"
                    maxLength={3}
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value)}
                    className="paystack-input"
                    placeholder="123"
                  />
                </label>
              </div>

              <div className="paystack-info-hint">
                <Sparkles size={14} color="var(--accent-primary)" />
                <span>Test Card preloaded. Click below to verify and complete payment.</span>
              </div>
            </div>
          )}

          {selectedChannel === 'bank' && (
            <div className="paystack-transfer-box">
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 8 }}>
                Transfer to Paystack Virtual Account:
              </div>
              <div className="paystack-bank-details">
                <div className="bank-row">
                  <span>Bank Name:</span>
                  <strong>Titan Paystack Bank</strong>
                </div>
                <div className="bank-row">
                  <span>Account Number:</span>
                  <strong style={{ fontSize: '1.1rem', letterSpacing: '0.05em', color: 'var(--accent-primary)' }}>9988224411</strong>
                </div>
                <div className="bank-row">
                  <span>Beneficiary:</span>
                  <strong>PrimeHomes Orders / {order.orderNumber}</strong>
                </div>
              </div>
            </div>
          )}

          {selectedChannel === 'ussd' && (
            <div className="paystack-ussd-box">
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 8 }}>
                Dial the USSD code below from your registered mobile phone:
              </div>
              <div className="paystack-ussd-code">
                *737*50*₦{Math.round(order.totalAmount)}*152#
              </div>
            </div>
          )}

          {/* Action Button */}
          <button
            className="paystack-submit-btn"
            onClick={handleSimulatePayment}
            disabled={processing}
          >
            {processing ? (
              <>
                <Loader2 size={16} className="spin" />
                <span>Verifying with Paystack...</span>
              </>
            ) : (
              <>
                <ShieldCheck size={16} />
                <span>Pay ₦{order.totalAmount?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </>
            )}
          </button>

          <div style={{ textAlign: 'center', marginTop: 12, fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <ShieldCheck size={12} color="#10b981" />
            <span>256-bit SSL Encrypted &bull; PCI-DSS Level 1 Certified</span>
          </div>
        </div>
      </div>
    </div>
  );
};
