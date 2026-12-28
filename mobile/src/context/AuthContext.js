import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, setUnauthorizedHandler } from '../services/api';

const AuthContext = createContext();

const TOKEN_KEY = '@primehomes_auth_token';
const USER_KEY = '@primehomes_auth_user';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearStoredSession = async () => {
    setToken(null);
    setUser(null);
    try {
      await AsyncStorage.removeItem(TOKEN_KEY);
      await AsyncStorage.removeItem(USER_KEY);
    } catch (e) {
      console.warn('Failed to clear storage:', e);
    }
  };

  const logout = useCallback(async () => {
    await clearStoredSession();
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearStoredSession();
    });
    loadStoredSession();
    return () => setUnauthorizedHandler(null);
  }, []);

  const loadStoredSession = async () => {
    try {
      const storedToken = await AsyncStorage.getItem(TOKEN_KEY);
      const storedUser = await AsyncStorage.getItem(USER_KEY);
      if (storedToken && storedUser) {
        const parsedUser = JSON.parse(storedUser);
        try {
          const freshUser = await api.getCurrentUser(storedToken);
          const normalizedUser = {
            userId: freshUser.id ?? parsedUser.userId,
            username: freshUser.username ?? parsedUser.username,
            email: freshUser.email ?? parsedUser.email,
            fullName: freshUser.fullName ?? parsedUser.fullName,
            role: freshUser.role ?? parsedUser.role,
          };
          setToken(storedToken);
          setUser(normalizedUser);
          await AsyncStorage.setItem(USER_KEY, JSON.stringify(normalizedUser));
        } catch (verifyErr) {
          if (verifyErr?.status === 401 || verifyErr?.status === 403 || verifyErr?.status === 404) {
            await clearStoredSession();
          } else {
            // Keep cached session on transient offline/network error
            setToken(storedToken);
            setUser(parsedUser);
          }
        }
      }
    } catch (e) {
      console.warn('Failed to restore session:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (usernameOrEmail, password) => {
    setIsLoading(true);
    try {
      const res = await api.login(usernameOrEmail, password);
      const authToken = res.token;
      const userData = {
        userId: res.userId,
        username: res.username,
        email: res.email,
        fullName: res.fullName,
        role: res.role,
      };
      setToken(authToken);
      setUser(userData);
      await AsyncStorage.setItem(TOKEN_KEY, authToken);
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(userData));
      return { success: true };
    } catch (error) {
      return { success: false, message: error.message || 'Login failed' };
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (username, email, password, fullName) => {
    setIsLoading(true);
    try {
      const res = await api.register(username, email, password, fullName);
      const authToken = res.token;
      const userData = {
        userId: res.userId,
        username: res.username,
        email: res.email,
        fullName: res.fullName,
        role: res.role,
      };
      setToken(authToken);
      setUser(userData);
      await AsyncStorage.setItem(TOKEN_KEY, authToken);
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(userData));
      return { success: true };
    } catch (error) {
      return { success: false, message: error.message || 'Registration failed' };
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
