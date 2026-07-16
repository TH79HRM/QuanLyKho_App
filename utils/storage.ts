import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'auth_access_token';
const REFRESH_TOKEN_KEY = 'auth_refresh_token';

/**
 * Save access and refresh tokens to secure storage.
 */
export async function saveToken(accessToken: string, refreshToken: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
  } catch (error) {
    console.error('Error saving tokens to SecureStore:', error);
    throw error;
  }
}

/**
 * Retrieve tokens from secure storage.
 */
export async function getToken(): Promise<{ accessToken: string | null; refreshToken: string | null }> {
  try {
    const accessToken = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
    const refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    return { accessToken, refreshToken };
  } catch (error) {
    console.error('Error getting tokens from SecureStore:', error);
    return { accessToken: null, refreshToken: null };
  }
}

/**
 * Remove both tokens from secure storage.
 */
export async function removeToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  } catch (error) {
    console.error('Error removing tokens from SecureStore:', error);
    throw error;
  }
}
