import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
// @ts-ignore
import CryptoJS from 'crypto-js';
import { API_URL } from '../src/config/env';
import { getToken, saveToken, removeToken } from '../utils/storage';

// API Decryption Secret Key (matches Backend process.env.API_ENCRYPTION_KEY || 'SecretXinXo123')
const SECRET_KEY = 'SecretXinXo123';

// Helper to ensure base URL ends with '/api' for backend compatibility
const getBaseURL = (url: string) => {
  if (!url) return 'http://localhost:5005/api';
  const cleanedUrl = url.replace(/\/+$/, '');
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
  timeout: 10000,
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
    }
    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

// Response interceptor: automatically decrypt if encrypted, handle token refreshes
api.interceptors.response.use(
  (response) => {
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

    // Handle 401 Unauthorized errors (token expired)
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      
      try {
        const { refreshToken } = await getToken();
        if (refreshToken) {
          const newAccessToken = 'mock_new_access_token';
          const newRefreshToken = refreshToken;

          await saveToken(newAccessToken, newRefreshToken);
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            originalRequest.headers['x-decrypt-payload'] = 'true';
          }
          return api(originalRequest);
        }
      } catch (refreshError) {
        await removeToken();
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
