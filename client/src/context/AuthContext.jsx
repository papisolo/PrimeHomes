import React, { createContext, useContext, useState, useEffect } from 'react';
import { api, getStoredUser, getStoredToken } from '../utils/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(getStoredUser());
  const [token, setToken] = useState(getStoredToken());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const verifyUser = async () => {
      const storedToken = getStoredToken();
      if (storedToken) {
        try {
          const freshUser = await api.getCurrentUser();
          setUser(freshUser);
        } catch (err) {
          console.warn('Session expired or invalid token:', err);
          api.logout();
          setUser(null);
          setToken(null);
        }
      }
      setLoading(false);
    };

    verifyUser();
  }, []);

  const login = async (usernameOrEmail, password) => {
    const res = await api.login(usernameOrEmail, password);
    setUser({
      id: res.userId,
      username: res.username,
      email: res.email,
      fullName: res.fullName,
      role: res.role,
    });
    setToken(res.token);
    return res;
  };

  const register = async (data) => {
    const res = await api.register(data);
    setUser({
      id: res.userId,
      username: res.username,
      email: res.email,
      fullName: res.fullName,
      role: res.role,
    });
    setToken(res.token);
    return res;
  };

  const logout = () => {
    api.logout();
    setUser(null);
    setToken(null);
  };

  const quickDemoLogin = async () => {
    return login('demo', 'Demo123!');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token,
        loading,
        login,
        register,
        logout,
        quickDemoLogin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
