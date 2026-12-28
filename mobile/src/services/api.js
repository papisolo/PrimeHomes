import { getStoredApiBase } from '../config/apiConfig';

let unauthorizedHandler = null;

export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = handler;
};

const request = async (endpoint, options = {}, token = null) => {
  const base = await getStoredApiBase();
  const url = `${base}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  let data = null;
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    if (response.status === 401 && token && unauthorizedHandler) {
      unauthorizedHandler();
    }
    const rawMsg = (data && data.message) || (typeof data === 'string' && data) || `Request failed with ${response.status}`;
    const errorMsg = response.status === 401
      ? 'Your session has expired. Please sign in again.'
      : rawMsg;
    const error = new Error(errorMsg);
    error.status = response.status;
    throw error;
  }

  return data;
};

export const api = {
  // Auth
  login: async (usernameOrEmail, password) => {
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ UsernameOrEmail: usernameOrEmail, Password: password }),
    });
  },

  register: async (username, email, password, fullName) => {
    return request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password, fullName }),
    });
  },

  getCurrentUser: async (token) => {
    return request('/auth/me', { method: 'GET' }, token);
  },

  // Products & Properties
  getProducts: async (category = '', search = '') => {
    const params = new URLSearchParams();
    if (category && category !== 'All') params.append('category', category);
    if (search) params.append('search', search);
    const query = params.toString() ? `?${params.toString()}` : '';
    return request(`/products${query}`, { method: 'GET' });
  },

  getProductById: async (id) => {
    return request(`/products/${id}`, { method: 'GET' });
  },

  // Orders
  getOrders: async (token) => {
    return request('/orders', { method: 'GET' }, token);
  },

  getOrderById: async (id, token) => {
    return request(`/orders/${id}`, { method: 'GET' }, token);
  },

  createOrder: async (orderData, token) => {
    return request('/orders', {
      method: 'POST',
      body: JSON.stringify(orderData),
    }, token);
  },

  // AI Chat Assistant
  getAiProvider: async () => {
    return request('/chat/provider', { method: 'GET' });
  },

  sendChatMessage: async (message, conversationId = null, userLocation = 'Lagos, Nigeria', token = null, extraOptions = {}) => {
    return request('/chat', {
      method: 'POST',
      body: JSON.stringify({
        message,
        conversationId,
        deliveryAddress: extraOptions.deliveryAddress || undefined,
        pickupAddress: extraOptions.pickupAddress || undefined,
        notes: extraOptions.notes || undefined,
        confirmOrder: Boolean(extraOptions.confirmOrder),
        selectedVendorId: extraOptions.selectedVendorId || null,
        confirmedSpecifications: extraOptions.confirmedSpecifications || null,
        userLocation: userLocation || 'Lagos, Nigeria',
      }),
    }, token);
  },

  // Zero-Surprise AI Order Verification & Escrow
  verifyOrderDispatch: async (orderId, { photoBase64, observedLabelOrNotes = '' }) => {
    return request(`/orders/${orderId}/verify-dispatch`, {
      method: 'POST',
      body: JSON.stringify({ photoBase64, observedLabelOrNotes }),
    });
  },

  approveOrderMismatch: async (orderId, { approveSubstitution, customerNote = '' }, token) => {
    return request(`/orders/${orderId}/approve-mismatch`, {
      method: 'POST',
      body: JSON.stringify({ approveSubstitution, customerNote }),
    }, token);
  },

  confirmOrderDelivery: async (orderId, pin, token) => {
    return request(`/orders/${orderId}/confirm-delivery`, {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }, token);
  },

  disputeOrder: async (orderId, { photoBase64, reason }, token) => {
    return request(`/orders/${orderId}/dispute`, {
      method: 'POST',
      body: JSON.stringify({ photoBase64, reason }),
    }, token);
  },

  // Paystack Payments
  getPaymentConfig: async () => {
    return request('/payment/config', { method: 'GET' });
  },

  initializePayment: async (orderId, token) => {
    return request(`/payment/initialize/${orderId}`, {
      method: 'POST',
      body: JSON.stringify({}),
    }, token);
  },

  verifyPayment: async (reference) => {
    return request(`/payment/verify/${reference}`, {
      method: 'GET',
    });
  },

  // Vendors
  registerVendor: async (vendorData) => {
    return request('/vendors/register', {
      method: 'POST',
      body: JSON.stringify(vendorData),
    });
  },

  getVendors: async (query = '', type = '') => {
    const params = new URLSearchParams();
    if (query) params.append('query', query);
    if (type && type !== 'All') params.append('type', type);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    return request(`/vendors${queryString}`, { method: 'GET' });
  },

  getVendorTypes: async () => {
    return request('/vendors/types', { method: 'GET' });
  },

  // Visual AI Multimodal Search
  analyzeVisualSearch: async ({ imageBase64, mode = 'auto', userPrompt = '', deliveryAddress = '', latitude = null, longitude = null }) => {
    return request('/visual/analyze', {
      method: 'POST',
      body: JSON.stringify({ imageBase64, mode, userPrompt, deliveryAddress, latitude, longitude }),
    });
  },

  // Vendor Dispatch Notifications
  getVendorNotifications: async (vendorId = null) => {
    if (vendorId) {
      return request(`/vendors/${vendorId}/notifications`, { method: 'GET' });
    }
    return request('/vendors/notifications', { method: 'GET' });
  },

  markVendorNotificationRead: async (notificationId) => {
    return request(`/vendors/notifications/${notificationId}/read`, {
      method: 'PUT',
    });
  },
};
