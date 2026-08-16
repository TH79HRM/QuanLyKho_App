import api from './api';

export interface BackendUser {
  _id: string;
  username: string;
  email: string;
  fullName: string;
  phone?: string;
  role: string;
  avatarUrl?: string;
  branchId?: any;
  permissions?: string[];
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
  _id?: string;
  name: string;
  email: string;
  role: string;
  phone?: string;
  avatarUrl?: string;
  branchId?: any;
  permissions?: string[];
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
        phone: user.phone,
        avatarUrl: user.avatarUrl,
        branchId: user.branchId,
        permissions: user.permissions || [],
      },
      accessToken: token,
      refreshToken: token, // Backend uses a single token, map it to both
    };
  } catch (error: any) {
    // Propagate the server error message if available, or the network error message
    const errMsg = error?.response?.data?.message || error?.message || 'Lỗi kết nối máy chủ';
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
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      branchId: user.branchId,
      permissions: user.permissions || [],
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
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    branchId: user.branchId,
    permissions: user.permissions || [],
  };
}

/**
 * Request password reset OTP email.
 */
export async function forgotPasswordRequest(email: string): Promise<string> {
  try {
    const response = await api.post<{ status: string; message: string }>('/auth/forgot-password', {
      email,
    });
    return response.data.message || 'Mã OTP đã được gửi đến email của bạn';
  } catch (error: any) {
    const errMsg = error?.response?.data?.message || error?.message || 'Không thể yêu cầu đặt lại mật khẩu';
    throw new Error(errMsg);
  }
}

/**
 * Submit OTP and new password to reset it.
 */
export async function resetPasswordRequest(email: string, otp: string, newPassword: string): Promise<string> {
  try {
    const response = await api.post<{ status: string; message: string }>('/auth/reset-password', {
      email,
      otp,
      newPassword,
    });
    return response.data.message || 'Đặt lại mật khẩu thành công';
  } catch (error: any) {
    const errMsg = error?.response?.data?.message || error?.message || 'Không thể đặt lại mật khẩu';
    throw new Error(errMsg);
  }
}
