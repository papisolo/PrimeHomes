import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const PORT = '5022';
const DEFAULT_FALLBACK_IP = '192.168.100.24';

/**
 * Dynamically resolves the best API base URL:
 * 1. Web: Uses window.location.hostname (e.g. localhost or 10.128.59.115)
 * 2. Expo Go / Physical Device: Extracts the host machine IP from Constants.expoConfig.hostUri
 * 3. Android Emulator: 10.0.2.2 or host machine IP
 * 4. Fallback: 10.128.59.115:5022/api
 */
export const getDefaultApiBase = () => {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl && envUrl.trim()) {
    const clean = envUrl.trim().replace(/\/+$/, '');
    return clean.endsWith('/api') ? clean : `${clean}/api`;
  }

  // If running in browser (mobile web preview)
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
    const host = window.location.hostname || 'localhost';
    return `http://${host}:${PORT}/api`;
  }

  // If running in Expo Go or native build, extract dev machine IP automatically
  const hostUri = Constants.expoConfig?.hostUri || Constants.manifest?.debuggerHost || '';
  if (hostUri) {
    const hostIp = hostUri.split(':')[0];
    if (hostIp && hostIp !== 'localhost' && hostIp !== '127.0.0.1') {
      return `http://${hostIp}:${PORT}/api`;
    }
  }

  if (Platform.OS === 'android') {
    // Android emulator fallback
    return `http://10.0.2.2:${PORT}/api`;
  }

  // Physical device / iOS fallback
  return `http://${DEFAULT_FALLBACK_IP}:${PORT}/api`;
};

export const getLanApiBase = () => `http://${DEFAULT_FALLBACK_IP}:${PORT}/api`;

const API_BASE_KEY = '@primehomes_api_base_url';

export const getStoredApiBase = async () => {
  try {
    const custom = await AsyncStorage.getItem(API_BASE_KEY);
    if (custom) return custom;
  } catch (e) {
    console.warn('Error reading stored API base URL:', e);
  }
  return getDefaultApiBase();
};

export const setStoredApiBase = async (url) => {
  try {
    await AsyncStorage.setItem(API_BASE_KEY, url.trim().replace(/\/$/, ''));
  } catch (e) {
    console.warn('Error saving stored API base URL:', e);
  }
};
