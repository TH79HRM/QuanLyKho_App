import { create } from 'zustand';
import { User, loginRequest, registerRequest, getMeRequest } from '../services/auth.service';
import { saveToken, getToken, removeToken } from '../utils/storage';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  registerUser: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const response = await loginRequest(email, password);
      await saveToken(response.accessToken, response.refreshToken);
      set({ user: response.user, isAuthenticated: true, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },
  registerUser: async (name, email, password) => {
    set({ isLoading: true });
    try {
      await registerRequest(name, email, password);
      set({ isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },
  logout: async () => {
    set({ isLoading: true });
    try {
      await removeToken();
      set({ user: null, isAuthenticated: false, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },
  checkAuth: async () => {
    set({ isLoading: true });
    try {
      const { accessToken } = await getToken();
      if (accessToken) {
        // Fetch real user info from backend (/api/auth/me) to verify token
        const user = await getMeRequest();
        set({ user, isAuthenticated: true, isLoading: false });
      } else {
        set({ user: null, isAuthenticated: false, isLoading: false });
      }
    } catch (error: any) {
      // Chỉ xóa token và đăng xuất khi nhận phản hồi lỗi xác thực 401 rõ ràng
      const isAuthError = error.response && error.response.status === 401;
      
      if (isAuthError) {
        console.warn('Authentication validation check failed (401), clearing token:', error);
        await removeToken();
        set({ user: null, isAuthenticated: false, isLoading: false });
      } else {
        console.warn('Authentication check encountered a connection error. Retaining local session:', error.message);
        // Nếu lỗi kết nối mạng nhưng vẫn còn token cục bộ, giữ trạng thái đăng nhập để tránh văng ra ngoài
        const { accessToken } = await getToken();
        if (accessToken) {
          set({ isAuthenticated: true, isLoading: false });
        } else {
          set({ user: null, isAuthenticated: false, isLoading: false });
        }
      }
    }
  },
}));
