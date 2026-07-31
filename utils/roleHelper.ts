export const getRoleLabel = (role: string | undefined): string => {
  if (!role) return 'Nhân viên hệ thống';
  switch (role.toUpperCase()) {
    case 'SUPER_ADMIN':
      return 'Super Admin';
    case 'CEO':
      return 'CEO (Giám đốc điều hành)';
    case 'DIRECTOR':
      return 'Giám đốc';
    case 'ASM':
      return 'Quản lý khu vực (ASM)';
    case 'RSM':
      return 'Giám đốc vùng (RSM)';
    case 'SS':
      return 'Giám sát bán hàng (SS)';
    case 'SALES':
      return 'Nhân viên Sales';
    case 'SR':
      return 'Đại diện bán hàng (SR)';
    case 'PG':
      return 'Nhân viên tiếp thị (PG)';
    case 'WAREHOUSE_MANAGER':
      return 'Quản lý kho';
    case 'WAREHOUSE_STAFF':
      return 'Nhân viên kho';
    case 'ACCOUNTANT':
      return 'Kế toán';
    case 'ADMIN':
      return 'Quản trị viên (Admin)';
    case 'DELIVERY':
      return 'Giao nhận';
    case 'WAREHOUSE':
      return 'Thủ kho';
    default:
      return role;
  }
};

export const getUserBranchIds = (user: any): string[] => {
  if (!user) return [];
  if (Array.isArray(user.managedBranchIds) && user.managedBranchIds.length > 0) {
    return user.managedBranchIds.map((b: any) => (typeof b === 'object' && b !== null ? b._id : b)).filter(Boolean);
  }
  if (user.branchId) {
    const id = typeof user.branchId === 'object' && user.branchId !== null ? user.branchId._id : user.branchId;
    return id ? [id] : [];
  }
  return [];
};
