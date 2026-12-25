import React, { useState } from 'react';
import { X, Store, MapPin, Package, Tag, FileText, Phone, Mail, DollarSign, CheckCircle2, Sparkles, Navigation, Camera } from 'lucide-react';
import { api } from '../utils/api';

const PRODUCT_TYPES = ['Phone', 'Smart Tech', 'Furniture', 'Food & Dining', 'Electronics', 'Services', 'Accessories'];

const LAGOS_PRESETS = [
  { label: 'Surulere', address: 'Adeniran Ogunsanya St, Surulere, Lagos' },
  { label: 'Computer Village', address: 'Otigba Street, Computer Village, Ikeja, Lagos' },
  { label: 'Lekki Phase 1', address: 'Admiralty Way, Lekki Phase 1, Lagos' },
  { label: 'Victoria Island', address: 'Adeola Odeku Street, Victoria Island, Lagos' },
];

export const VendorRegisterModal = ({ isOpen, onClose, onVendorRegistered }) => {
  if (!isOpen) return null;

  const [vendorName, setVendorName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [address, setAddress] = useState('');
  const [productName, setProductName] = useState('');
  const [productType, setProductType] = useState('Phone');
  const [productDescription, setProductDescription] = useState('');
  const [price, setPrice] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [registeredVendor, setRegisteredVendor] = useState(null);

  const resetForm = () => {
    setVendorName('');
    setStoreName('');
    setAddress('');
    setProductName('');
    setProductType('Phone');
    setProductDescription('');
    setPrice('');
    setPhoneNumber('');
    setEmail('');
    setImageUrl('');
    setError('');
    setRegisteredVendor(null);
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) setImageUrl(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!vendorName.trim()) {
      setError('Please provide the vendor owner name.');
      return;
    }
    if (!storeName.trim()) {
      setError('Please provide the store / business name.');
      return;
    }
    if (!address.trim()) {
      setError('Please provide your physical store address in Lagos.');
      return;
    }
    if (!productName.trim()) {
      setError('Please provide the main product name.');
      return;
    }
    if (!productDescription.trim()) {
      setError('Please provide a description of the product.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        vendorName: vendorName.trim(),
        storeName: storeName.trim(),
        address: address.trim(),
        productName: productName.trim(),
        productType: productType.trim(),
        productDescription: productDescription.trim(),
        price: price ? parseFloat(price) : null,
        phoneNumber: phoneNumber.trim() || null,
        email: email.trim() || null,
        imageUrl: imageUrl.trim() || null,
      };

      const result = await api.registerVendor(payload);
      setRegisteredVendor(result);

      if (onVendorRegistered) {
        onVendorRegistered(result);
      }
    } catch (err) {
      setError(err.message || 'Vendor registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <div 
        className="vendor-modal glass-panel" 
        onClick={(e) => e.stopPropagation()} 
        style={{ maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto' }}
      >
        <button className="modal-close-btn" onClick={handleClose} aria-label="Close modal">
          <X size={20} />
        </button>

        {/* Modal Header */}
        <div className="vendor-modal-header">
          <div className="vendor-icon-circle">
            <Store size={22} color="var(--accent-emerald)" />
          </div>
          <div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
              Vendor Registration & Inventory
            </h2>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Register your physical store and inventory. AI Concierge automatically indexes items for customer order matching and dispatch.
            </p>
          </div>
        </div>

        {error && <div className="alert-box" style={{ margin: '14px 0' }}>{error}</div>}

        {registeredVendor ? (
          <div className="vendor-success-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <CheckCircle2 size={24} color="var(--accent-emerald)" />
              <h3 style={{ margin: 0, color: 'var(--text-main)', fontSize: '1.1rem' }}>
                Store & Product Registered Successfully!
              </h3>
            </div>

            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', lineHeight: 1.5, marginBottom: 16 }}>
              <strong>{registeredVendor.storeName}</strong> owned by <strong>{registeredVendor.vendorName}</strong> is now live on PrimeHomes. Your store location has been geocoded and indexed in the Lagos delivery network.
            </p>

            <div className="registered-summary-box">
              <div className="summary-row">
                <span className="summary-label">Product:</span>
                <span className="summary-val">{registeredVendor.productName} ({registeredVendor.productType})</span>
              </div>
              <div className="summary-row">
                <span className="summary-label">Store Address:</span>
                <span className="summary-val">{registeredVendor.address}</span>
              </div>
              {registeredVendor.price && (
                <div className="summary-row">
                  <span className="summary-label">Price:</span>
                  <span className="summary-val" style={{ color: 'var(--accent-emerald)', fontWeight: 700 }}>
                    ₦{Number(registeredVendor.price).toLocaleString()}
                  </span>
                </div>
              )}
              {registeredVendor.latitude && registeredVendor.longitude && (
                <div className="summary-row">
                  <span className="summary-label">Geocoded Coordinates:</span>
                  <span className="summary-val" style={{ fontSize: '0.75rem', fontFamily: 'monospace' }}>
                    {registeredVendor.latitude.toFixed(4)}° N, {registeredVendor.longitude.toFixed(4)}° E
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button
                className="btn-primary"
                onClick={handleClose}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <span>Done / Go to Chat</span>
              </button>
              <button
                className="btn-secondary"
                onClick={resetForm}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <span>Register Another Item</span>
              </button>
            </div>
          </div>
        ) : (
          <form className="vendor-form" onSubmit={handleSubmit} style={{ marginTop: 14 }}>
            {/* Owner & Store Information */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Store size={14} color="var(--accent-primary)" />
                  <span>Vendor / Owner Name *</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Babatunde Alabi"
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Store size={14} color="var(--accent-primary)" />
                  <span>Store / Business Name *</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Slot Phones & Gadgets Surulere"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Address with Quick Lagos Presets */}
            <div className="form-group" style={{ marginTop: 10 }}>
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <MapPin size={14} color="var(--accent-emerald)" />
                <span>Physical Store Address (Lagos, Nigeria) *</span>
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. 56 Adeniran Ogunsanya St, Surulere, Lagos"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
              />

              {/* Lagos Location Presets */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: 600 }}>Quick Fill:</span>
                {LAGOS_PRESETS.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="location-chip-btn"
                    onClick={() => setAddress(preset.address)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                <Navigation size={12} color="var(--accent-emerald)" />
                <span>Address will be automatically geocoded for real-time courier pickup and route calculation.</span>
              </div>
            </div>

            {/* Product & Type */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginTop: 10 }}>
              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Package size={14} color="var(--accent-primary)" />
                  <span>Product Name *</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. iPhone 15 Pro Max 256GB"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Tag size={14} color="var(--accent-primary)" />
                  <span>Product Type *</span>
                </label>
                <select
                  className="form-input"
                  value={productType}
                  onChange={(e) => setProductType(e.target.value)}
                  style={{ cursor: 'pointer' }}
                >
                  {PRODUCT_TYPES.map((type) => (
                    <option key={type} value={type} style={{ background: 'var(--bg-secondary)', color: 'var(--text-main)' }}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Product Description */}
            <div className="form-group" style={{ marginTop: 10 }}>
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <FileText size={14} color="var(--accent-primary)" />
                <span>Product Description *</span>
              </label>
              <textarea
                className="form-input"
                rows={3}
                placeholder="e.g. Brand new sealed unit, 1-year official warranty, available for instant pickup or dispatch across Lagos."
                value={productDescription}
                onChange={(e) => setProductDescription(e.target.value)}
                required
                style={{ resize: 'vertical' }}
              />
            </div>

            {/* Price & Contact Info */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginTop: 10 }}>
              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <DollarSign size={14} color="var(--accent-emerald)" />
                  <span>Price (₦ NGN)</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  className="form-input"
                  placeholder="e.g. 1850000"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Phone size={14} color="var(--accent-primary)" />
                  <span>Contact Phone</span>
                </label>
                <input
                  type="tel"
                  className="form-input"
                  placeholder="e.g. +234 803 123 4567"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Mail size={14} color="var(--accent-primary)" />
                  <span>Email (Optional)</span>
                </label>
                <input
                  type="email"
                  className="form-input"
                  placeholder="store@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            {/* Product Reference Photo (Prevents Item Mismatch) */}
            <div className="form-group" style={{ marginTop: 10 }}>
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Camera size={14} color="var(--accent-emerald)" />
                <span>Product Reference Photo (Recommended for Exact-Match Verification)</span>
              </label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="url"
                  className="form-input"
                  placeholder="Paste product image URL or upload photo ->"
                  value={imageUrl.startsWith('data:') ? 'Uploaded local stock photo ready' : imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  style={{ flex: 1, minWidth: 200 }}
                />
                <label className="btn-secondary" style={{ cursor: 'pointer', padding: '8px 12px', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                  <span>Upload Photo</span>
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} style={{ display: 'none' }} />
                </label>
              </div>
              {imageUrl && (
                <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img src={imageUrl} alt="Product preview" style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border-subtle)' }} />
                  <span style={{ fontSize: '0.74rem', color: 'var(--accent-emerald)' }}>✓ Buyers & AI Proof-of-Pack will match against this visual reference.</span>
                </div>
              )}
            </div>

            {/* Submit Action */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleClose}
                disabled={loading}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={loading}
                style={{ padding: '10px 24px' }}
              >
                {loading ? (
                  <span>Registering & Geocoding...</span>
                ) : (
                  <>
                    <Sparkles size={16} />
                    <span>Register Store & Inventory</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

