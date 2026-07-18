import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

const ACCESS_TOKEN_KEY = 'auth_access_token';
const REFRESH_TOKEN_KEY = 'auth_refresh_token';

/**
 * Save access and refresh tokens to secure storage with AsyncStorage fallback.
 */
export async function saveToken(accessToken: string, refreshToken: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
  } catch (error) {
    console.warn('SecureStore failed, falling back to AsyncStorage:', error);
    try {
      await AsyncStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
      await AsyncStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    } catch (fallbackError) {
      console.error('AsyncStorage failed as well:', fallbackError);
      throw fallbackError;
    }
  }
}

/**
 * Retrieve tokens from secure storage with AsyncStorage fallback.
 */
export async function getToken(): Promise<{ accessToken: string | null; refreshToken: string | null }> {
  try {
    let accessToken = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
    let refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    if (!accessToken) {
      accessToken = await AsyncStorage.getItem(ACCESS_TOKEN_KEY);
    }
    if (!refreshToken) {
      refreshToken = await AsyncStorage.getItem(REFRESH_TOKEN_KEY);
    }
    return { accessToken, refreshToken };
  } catch (error) {
    console.warn('SecureStore failed getting tokens, trying AsyncStorage:', error);
    try {
      const accessToken = await AsyncStorage.getItem(ACCESS_TOKEN_KEY);
      const refreshToken = await AsyncStorage.getItem(REFRESH_TOKEN_KEY);
      return { accessToken, refreshToken };
    } catch (fallbackError) {
      console.error('AsyncStorage failed getting tokens:', fallbackError);
      return { accessToken: null, refreshToken: null };
    }
  }
}

/**
 * Remove both tokens from storage.
 */
export async function removeToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  } catch (error) {
    console.warn('SecureStore deletion failed, trying AsyncStorage:', error);
  } finally {
    try {
      await AsyncStorage.removeItem(ACCESS_TOKEN_KEY);
      await AsyncStorage.removeItem(REFRESH_TOKEN_KEY);
    } catch (fallbackError) {
      console.error('AsyncStorage deletion failed:', fallbackError);
      throw fallbackError;
    }
  }
}
