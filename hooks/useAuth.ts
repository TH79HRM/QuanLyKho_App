import { useAuthStore } from '../store/auth.store';

/**
 * Hook to access current authentication state and actions.
 */
export function useAuth() {
  const { user, isAuthenticated, isLoading, login, registerUser, logout, checkAuth } = useAuthStore();

  return {
    user,
    isAuthenticated,
    isLoading,
    login,
    registerUser,
    logout,
    checkAuth,
  };
}
