import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
// @ts-ignore
import CryptoJS from 'crypto-js';
import Toast from 'react-native-toast-message';
import { API_URL } from '../src/config/env';
import { getToken, saveToken, removeToken } from '../utils/storage';

// API Decryption Secret Key (matches Backend process.env.API_ENCRYPTION_KEY || 'SecretXinXo123')
const SECRET_KEY = 'SecretXinXo123';

// Helper to ensure base URL ends with '/api' for backend compatibility
const getBaseURL = (url: string) => {
  let targetUrl = (url && url.trim() !== '') ? url.trim() : 'https://serverqlkhohcm.daututh79.com/api';
  // Failsafe: If running standalone build (!__DEV__) and URL is localhost, fallback to official production server
  if (!__DEV__ && (targetUrl.includes('localhost') || targetUrl.includes('127.0.0.1'))) {
    targetUrl = 'https://serverqlkhohcm.daututh79.com/api';
  }
  const cleanedUrl = targetUrl.replace(/\/+$/, '');
  return cleanedUrl.endsWith('/api') ? cleanedUrl : `${cleanedUrl}/api`;
};

// Helper to decrypt AES-256 payload from backend
const decryptPayload = (ciphertext: string): any => {
  try {
    const bytes = CryptoJS.AES.decrypt(ciphertext, SECRET_KEY);
    const decryptedText = bytes.toString(CryptoJS.enc.Utf8);
    if (!decryptedText) {
      console.warn('Decryption returned empty text');
      return null;
    }
    return JSON.parse(decryptedText);
  } catch (error) {
    console.error('Failed to decrypt response payload:', error);
    return null;
  }
};

// Create custom axios instance
const api = axios.create({
  baseURL: getBaseURL(API_URL),
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: attach accessToken and request encrypted payloads
api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const { accessToken } = await getToken();
    if (accessToken && config.headers) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    // Request backend to encrypt response payload
    if (config.headers) {
      config.headers['x-decrypt-payload'] = 'true';
      config.headers['ngrok-skip-browser-warning'] = 'true';
      config.headers['bypass-tunnel-reminder'] = 'true'; // Bypasses localtunnel warning screen
      config.headers['x-client-platform'] = 'mobile_app';
    }
    if (__DEV__ && !config.url?.endsWith('/auth/me')) {
      console.log(`[API REQUEST] ${config.method?.toUpperCase()} ${config.url}`);
    }
    return config;
  },
  (error: AxiosError) => {
    if (__DEV__) {
      console.error(`[API REQUEST ERROR]`, error.message);
    }
    return Promise.reject(error);
  }
);

// Response interceptor: automatically decrypt if encrypted, handle token refreshes
api.interceptors.response.use(
  (response) => {
    if (__DEV__ && !response.config.url?.endsWith('/auth/me')) {
      console.log(`[API RESPONSE SUCCESS] ${response.status} from ${response.config.url}`);
    }
    // Automatically decrypt payload if backend returned encrypted payload
    if (response.data && response.data.isEncrypted && typeof response.data.payload === 'string') {
      const decrypted = decryptPayload(response.data.payload);
      if (decrypted) {
        response.data = decrypted;
      }
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // Handle 401 Unauthorized errors (token expired or invalidated by newer session)
    if (error.response?.status === 401) {
      if (__DEV__) {
        console.warn('Session invalidated or token expired, logging out user...');
      }
      await removeToken();

      // Hiển thị thông báo hết hạn phiên
      Toast.show({
        type: 'error',
        text1: 'Phiên đăng nhập hết hạn',
        text2: 'Tài khoản đã đăng nhập ở thiết bị khác hoặc phiên hết hạn.',
        visibilityTime: 4000
      });

      try {
        const { useAuthStore } = require('../store/auth.store');
        useAuthStore.setState({ user: null, isAuthenticated: false });
      } catch (err) {
        if (__DEV__) {
          console.error('Failed to update auth store:', err);
        }
      }
      return Promise.reject(error);
    }

    if (__DEV__) {
      console.error(`[API RESPONSE ERROR] Status ${error.response?.status} from ${originalRequest?.url}`, error.message);
    }

    return Promise.reject(error);
  }
);

export default api;
