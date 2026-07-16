import api from './api';

export interface BackendUser {
  _id: string;
  username: string;
  email: string;
  fullName: string;
  phone?: string;
  role: string;
}

export interface BackendAuthResponse {
  status: string;
  message?: string;
  data: {
    user: BackendUser;
    token: string;
  };
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

/**
 * Sends a login request to the server or uses fallback mock data.
 */
export async function loginRequest(email: string, password: string): Promise<AuthResponse> {
  try {
    // Backend expects 'username' (which accepts either username or email)
    const response = await api.post<BackendAuthResponse>('/auth/login', {
      username: email,
      password,
    });

    const { user, token } = response.data.data;

    return {
      user: {
        id: user._id,
        name: user.fullName,
        email: user.email,
        role: user.role,
      },
      accessToken: token,
      refreshToken: token, // Backend uses a single token, map it to both
    };
  } catch (error: any) {
    console.warn('Network login call failed, falling back to mock authentication', error);
    
    // Check if the user is entering the default admin login
    if (email === 'admin@gmail.com' && password === '123456') {
      return {
        user: {
          id: 'mock-admin-id',
          name: 'Nguyễn Văn Admin',
          email: 'admin@gmail.com',
          role: 'SUPER_ADMIN',
        },
        accessToken: 'mock_access_token_12345',
        refreshToken: 'mock_refresh_token_12345',
      };
    }
    
    // Propagate the server error message if available
    const errMsg = error?.response?.data?.message || 'Sai tài khoản hoặc mật khẩu (Sử dụng admin@gmail.com / 123456 để thử)';
    throw new Error(errMsg);
  }
}

/**
 * Sends a registration request to the server or resolves mock success.
 */
export async function registerRequest(name: string, email: string, password: string): Promise<User> {
  try {
    const username = email.split('@')[0] || `user_${Date.now()}`;
    const response = await api.post<BackendAuthResponse>('/auth/register', {
      username,
      email,
      password,
      fullName: name,
      role: 'WAREHOUSE_STAFF', // Default register role
    });

    const { user } = response.data.data;

    return {
      id: user._id,
      name: user.fullName,
      email: user.email,
      role: user.role,
    };
  } catch (error: any) {
    console.warn('Network registration call failed, falling back to mock registration', error);
    
    const errMsg = error?.response?.data?.message || 'Đã xảy ra lỗi khi đăng ký';
    throw new Error(errMsg);
  }
}

/**
 * Fetches the current logged in user profile from backend.
 */
export async function getMeRequest(): Promise<User> {
  const response = await api.get<{ status: string; data: { user: BackendUser } }>('/auth/me');
  const { user } = response.data.data;
  return {
    id: user._id,
    name: user.fullName,
    email: user.email,
    role: user.role,
  };
}
