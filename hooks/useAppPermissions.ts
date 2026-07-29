import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './useAuth';
import api from '../services/api';

export function useAppPermissions() {
  const { user, isAuthenticated } = useAuth();
  const [permissions, setPermissions] = useState<string[]>([]);
  const [isFullAccess, setIsFullAccess] = useState<boolean>(false);
  const [loadingPermissions, setLoadingPermissions] = useState<boolean>(false);

  const fetchMyPermissions = useCallback(async () => {
    if (!isAuthenticated || !user) {
      setPermissions([]);
      setIsFullAccess(false);
      return;
    }

    // SUPER_ADMIN, CEO và DIRECTOR có toàn quyền mặc định
    if (user.role === 'SUPER_ADMIN' || user.role === 'CEO' || user.role === 'DIRECTOR') {
      setIsFullAccess(true);
      setPermissions(['*']);
      return;
    }

    try {
      setLoadingPermissions(true);
      const res = await api.get('/app-permissions/my-permissions');
      if (res.data?.status === 'success') {
        const { permissions: permList, isFullAccess: full } = res.data.data;
        setPermissions(permList || []);
        setIsFullAccess(full || false);
      }
    } catch (err) {
      console.error('Lỗi lấy phân quyền di động của tôi:', err);
    } finally {
      setLoadingPermissions(false);
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    fetchMyPermissions();
  }, [fetchMyPermissions]);

  const hasPermission = useCallback(
    (code: string) => {
      if (!user) return false;
      if (user.role === 'SUPER_ADMIN' || user.role === 'CEO' || user.role === 'DIRECTOR' || isFullAccess) {
        return true;
      }
      return permissions.includes(code) || permissions.includes('*');
    },
    [user, isFullAccess, permissions]
  );

  return {
    permissions,
    isFullAccess,
    loadingPermissions,
    hasPermission,
    refreshPermissions: fetchMyPermissions,
  };
}
