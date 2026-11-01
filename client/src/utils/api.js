const API_BASE = '/api';

export const getStoredToken = () => localStorage.getItem('primehomes_token');
export const setStoredToken = (token) => {
  if (token) {
    localStorage.setItem('primehomes_token', token);
  } else {
    localStorage.removeItem('primehomes_token');
  }
};

export const getStoredUser = () => {
  try {
    const raw = localStorage.getItem('primehomes_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setStoredUser = (user) => {
  if (user) {
    localStorage.setItem('primehomes_user', JSON.stringify(user));
  } else {
    localStorage.removeItem('primehomes_user');
  }
};

async function request(endpoint, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type');
  let data = null;
  if (contentType && contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    const errorMessage = data?.message || (typeof data === 'string' ? data : `Request failed with status ${response.status}`);
    throw new Error(errorMessage);
  }

  return data;
}

export const api = {
  // Auth
  login: async (usernameOrEmail, password) => {
    const data = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ usernameOrEmail, password }),
    });
    setStoredToken(data.token);
    setStoredUser({
      id: data.userId,
      username: data.username,
      email: data.email,
      fullName: data.fullName,
      role: data.role,
    });
    return data;
  },

  register: async ({ username, email, password, fullName }) => {
    const data = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password, fullName }),
    });
    setStoredToken(data.token);
    setStoredUser({
      id: data.userId,
      username: data.username,
      email: data.email,
      fullName: data.fullName,
      role: data.role,
    });
    return data;
  },

  getCurrentUser: async () => {
    return request('/auth/me');
  },

  logout: () => {
    setStoredToken(null);
    setStoredUser(null);
  },

  // Products
  getProducts: async (category = '', search = '') => {
    const params = new URLSearchParams();
    if (category && category !== 'All') params.append('category', category);
    if (search) params.append('search', search);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    return request(`/products${queryString}`);
  },

  getProduct: async (id) => {
    return request(`/products/${id}`);
  },

  getCategories: async () => {
    return request('/products/categories');
  },

  // AI Chat & Ordering
  chat: async ({ message, deliveryAddress, pickupAddress, contactPhone, notes }) => {
    return request('/chat', {
      method: 'POST',
      body: JSON.stringify({ message, deliveryAddress, pickupAddress, contactPhone, notes }),
    });
  },

  getChatHistory: async () => {
    return request('/chat/history');
  },

  clearChatHistory: async () => {
    return request('/chat/history', { method: 'DELETE' });
  },

  // Orders
  getOrders: async () => {
    return request('/orders');
  },

  getOrder: async (id) => {
    return request(`/orders/${id}`);
  },

  createOrder: async ({ items, deliveryAddress, pickupAddress, contactPhone, notes }) => {
    return request('/orders', {
      method: 'POST',
      body: JSON.stringify({ items, deliveryAddress, pickupAddress, contactPhone, notes }),
    });
  },


  cancelOrder: async (id) => {
    return request(`/orders/${id}/cancel`, { method: 'PUT' });
  },
};
