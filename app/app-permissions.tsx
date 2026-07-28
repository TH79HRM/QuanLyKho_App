import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
  ActivityIndicator,
  Modal,
  TextInput,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import BaseText from '../components/ui/BaseText';
import BaseCard from '../components/ui/BaseCard';
import NoPermissionGuard from '../components/ui/NoPermissionGuard';
import api from '../services/api';

interface PermissionItem {
  code: string;
  name: string;
  group: string;
  desc?: string;
}

interface RolePerm {
  role: string;
  permissions: string[];
}

const ROLE_GROUPS = [
  { key: 'ALL', label: 'Tất cả (12)' },
  { key: 'MANAGEMENT', label: 'Ban Giám Đốc (3)' },
  { key: 'SALES', label: 'Kinh Doanh (6)' },
  { key: 'WAREHOUSE', label: 'Kho Hàng (2)' },
  { key: 'ACCOUNTING', label: 'Kế Toán (1)' },
];

const ROLES_LIST = [
  { key: 'SUPER_ADMIN', label: 'Super Admin', desc: 'Quản trị viên hệ thống', group: 'MANAGEMENT', icon: 'shield-checkmark', fullAccess: true },
  { key: 'DIRECTOR', label: 'Director', desc: 'Giám đốc công ty', group: 'MANAGEMENT', icon: 'ribbon', fullAccess: true },
  { key: 'CEO', label: 'CEO', desc: 'Giám đốc điều hành', group: 'MANAGEMENT', icon: 'briefcase', fullAccess: false },
  
  { key: 'ASM', label: 'ASM', desc: 'Quản lý khu vực (ASM)', group: 'SALES', icon: 'map', fullAccess: false },
  { key: 'RSM', label: 'RSM', desc: 'Giám đốc vùng (RSM)', group: 'SALES', icon: 'navigate', fullAccess: false },
  { key: 'SS', label: 'SS', desc: 'Giám sát bán hàng (SS)', group: 'SALES', icon: 'people', fullAccess: false },
  { key: 'SALES', label: 'Sales', desc: 'Nhân viên kinh doanh', group: 'SALES', icon: 'trending-up', fullAccess: false },
  { key: 'SR', label: 'SR', desc: 'Đại diện bán hàng', group: 'SALES', icon: 'walk', fullAccess: false },
  { key: 'PG', label: 'PG', desc: 'Nhân viên tiếp thị', group: 'SALES', icon: 'megaphone', fullAccess: false },
  
  { key: 'WAREHOUSE_MANAGER', label: 'Quản lý kho', desc: 'Trưởng kho / Quản lý kho', group: 'WAREHOUSE', icon: 'cube', fullAccess: false },
  { key: 'WAREHOUSE_STAFF', label: 'Nhân viên kho', desc: 'Thủ kho / Nhân viên kho', group: 'WAREHOUSE', icon: 'archive', fullAccess: false },
  
  { key: 'ACCOUNTANT', label: 'Kế toán', desc: 'Nhân viên kế toán', group: 'ACCOUNTING', icon: 'calculator', fullAccess: false },
];

export default function AppPermissionsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedRole, setSelectedRole] = useState<string>('WAREHOUSE_MANAGER');
  
  // Role Picker Modal state
  const [roleModalVisible, setRoleModalVisible] = useState(false);
  const [roleSearch, setRoleSearch] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<{ [groupName: string]: boolean }>({});

  const [allPermissions, setAllPermissions] = useState<PermissionItem[]>([]);
  const [rolePermissionsMap, setRolePermissionsMap] = useState<{ [role: string]: string[] }>({});
  const [initialRolePermissionsMap, setInitialRolePermissionsMap] = useState<{ [role: string]: string[] }>({});

  const fetchPermissionsData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/app-permissions');
      if (res.data?.status === 'success') {
        const { allPermissions: allPerms, rolePermissions: rolePerms } = res.data.data;
        setAllPermissions(allPerms || []);

        const map: { [role: string]: string[] } = {};
        (rolePerms || []).forEach((item: RolePerm) => {
          map[item.role] = item.permissions || [];
        });
        setRolePermissionsMap(map);
        setInitialRolePermissionsMap(map);
      }
    } catch (err: any) {
      console.error('Lỗi tải danh sách phân quyền App:', err);
      Toast.show({
        type: 'error',
        text1: 'Lỗi',
        text2: err.response?.data?.message || 'Không thể tải dữ liệu phân quyền ứng dụng',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPermissionsData();
  }, [fetchPermissionsData]);

  // Active role info
  const currentRoleInfo = useMemo(() => {
    return ROLES_LIST.find((r) => r.key === selectedRole) || ROLES_LIST[0];
  }, [selectedRole]);


  // Filtered roles in modal by search
  const filteredModalRoles = useMemo(() => {
    if (!roleSearch.trim()) return ROLES_LIST;
    const q = roleSearch.toLowerCase();
    return ROLES_LIST.filter(
      (r) =>
        r.label.toLowerCase().includes(q) ||
        r.key.toLowerCase().includes(q) ||
        r.desc.toLowerCase().includes(q)
    );
  }, [roleSearch]);

  const isSuperAdminOrDirector = user?.role === 'SUPER_ADMIN' || user?.role === 'DIRECTOR';

  if (!isSuperAdminOrDirector) {
    return (
      <NoPermissionGuard
        title="Phân quyền ứng dụng"
        message="Tài khoản của bạn không được cấp quyền truy cập màn hình Phân quyền ứng dụng di động. Chỉ Quản trị viên (SUPER_ADMIN) và Giám đốc (DIRECTOR) mới có quyền sử dụng."
      />
    );
  }

  // Check if current selected role has unsaved permission changes
  const hasChanges = useMemo(() => {
    const initialList = initialRolePermissionsMap[selectedRole] || [];
    const currentList = rolePermissionsMap[selectedRole] || [];

    if (initialList.length !== currentList.length) return true;
    const initialSet = new Set(initialList);
    return currentList.some((code) => !initialSet.has(code));
  }, [initialRolePermissionsMap, rolePermissionsMap, selectedRole]);

  // Current checked permissions for selected role
  const activePermissions = useMemo(() => {
    if (currentRoleInfo.fullAccess) {
      return allPermissions.map((p) => p.code);
    }
    return rolePermissionsMap[selectedRole] || [];
  }, [selectedRole, rolePermissionsMap, currentRoleInfo, allPermissions]);

  // Group permissions by category
  const groupedPermissions = useMemo(() => {
    const groups: { [groupName: string]: PermissionItem[] } = {};
    allPermissions.forEach((item) => {
      if (!groups[item.group]) {
        groups[item.group] = [];
      }
      groups[item.group].push(item);
    });
    return groups;
  }, [allPermissions]);

  // Toggle single permission switch
  const handleTogglePermission = (code: string) => {
    if (currentRoleInfo.fullAccess) return;

    setRolePermissionsMap((prev) => {
      const currentList = prev[selectedRole] || [];
      const exists = currentList.includes(code);
      const newList = exists ? currentList.filter((c) => c !== code) : [...currentList, code];
      return {
        ...prev,
        [selectedRole]: newList,
      };
    });
  };

  // Select All for active role
  const handleSelectAll = () => {
    if (currentRoleInfo.fullAccess) return;
    const allCodes = allPermissions.map((p) => p.code);
    setRolePermissionsMap((prev) => ({
      ...prev,
      [selectedRole]: allCodes,
    }));
  };

  // Deselect All for active role
  const handleDeselectAll = () => {
    if (currentRoleInfo.fullAccess) return;
    setRolePermissionsMap((prev) => ({
      ...prev,
      [selectedRole]: [],
    }));
  };

  // Expand/Collapse Group Card actions
  const toggleGroupExpand = (groupName: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [groupName]: !prev[groupName],
    }));
  };

  const handleExpandAll = () => {
    const nextState: { [key: string]: boolean } = {};
    Object.keys(groupedPermissions).forEach((g) => {
      nextState[g] = true;
    });
    setExpandedGroups(nextState);
  };

  const handleCollapseAll = () => {
    setExpandedGroups({});
  };

  // Save changes for selected role
  const handleSavePermissions = async () => {
    if (currentRoleInfo.fullAccess) {
      Toast.show({
        type: 'info',
        text1: 'Thông báo',
        text2: 'Vai trò này có toàn quyền hệ thống mặc định.',
      });
      return;
    }

    try {
      setSaving(true);
      const permissionsToSave = rolePermissionsMap[selectedRole] || [];
      const res = await api.put(`/app-permissions/${selectedRole}`, {
        permissions: permissionsToSave,
      });
      if (res.data?.status === 'success') {
        setInitialRolePermissionsMap((prev) => ({
          ...prev,
          [selectedRole]: permissionsToSave,
        }));

        Toast.show({
          type: 'success',
          text1: 'Thành công 🎉',
          text2: `Đã cập nhật phân quyền App cho vai trò ${currentRoleInfo.label}!`,
        });
      }
    } catch (err: any) {
      console.error('Lỗi lưu phân quyền App:', err);
      Toast.show({
        type: 'error',
        text1: 'Thất bại',
        text2: err.response?.data?.message || 'Không thể lưu thay đổi phân quyền',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: '#F8FAFC' }]}>
      {/* Curved Header Bar */}
      <View
        style={[
          styles.headerTop,
          {
            backgroundColor: colors.primary,
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: 14,
            borderBottomLeftRadius: 16,
            borderBottomRightRadius: 16,
          },
        ]}
      >
        <TouchableOpacity activeOpacity={0.8} onPress={() => router.back()} style={styles.navBtn}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <BaseText variant="h2" style={styles.headerTitle}>
          Phân quyền ứng dụng di động
        </BaseText>
        <TouchableOpacity activeOpacity={0.8} onPress={() => setRoleModalVisible(true)} style={styles.navBtn}>
          <Ionicons name="options-outline" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Selected Role Banner Card */}
      <View style={styles.summaryCardWrapper}>
        <BaseCard style={styles.summaryCard}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setRoleModalVisible(true)}
            style={styles.summaryHeader}
          >
            <View style={[styles.roleIconCircle, { backgroundColor: colors.primary + '18' }]}>
              <Ionicons name={currentRoleInfo.icon as any} size={18} color={colors.primary} />
            </View>

            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <BaseText variant="h3" style={styles.roleTitle}>
                  {currentRoleInfo.label} ({currentRoleInfo.key})
                </BaseText>
                {currentRoleInfo.fullAccess && (
                  <View style={styles.fullBadge}>
                    <BaseText variant="caption" style={styles.fullBadgeText}>Toàn quyền</BaseText>
                  </View>
                )}
              </View>
              <BaseText variant="caption" style={{ color: '#64748B', marginTop: 2 }}>
                {currentRoleInfo.desc}
              </BaseText>
            </View>

            <View style={styles.changeRoleBtn}>
              <BaseText variant="caption" style={{ color: colors.primary, fontWeight: '700', fontSize: 11.5 }}>
                Đổi vai trò
              </BaseText>
              <Ionicons name="chevron-down" size={14} color={colors.primary} />
            </View>
          </TouchableOpacity>
        </BaseCard>
      </View>

      {/* Main Content List */}
      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <BaseText variant="body" style={{ marginTop: 12, color: '#64748B' }}>
            Đang tải dữ liệu cấu hình phân quyền...
          </BaseText>
        </View>
      ) : (
        <ScrollView
          style={styles.scrollFlex}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 90 }]}
          showsVerticalScrollIndicator={false}
        >
          {currentRoleInfo.fullAccess ? (
            <View style={styles.fullAccessBox}>
              <Ionicons name="sparkles" size={40} color="#059669" />
              <BaseText variant="h3" style={styles.fullAccessTitle}>
                Toàn quyền truy cập hệ thống
              </BaseText>
              <BaseText variant="body" style={styles.fullAccessDesc}>
                Vai trò {currentRoleInfo.label} có đặc quyền quản trị cao nhất trên App di động và tự động mở khóa tất cả màn hình cũng như chức năng.
              </BaseText>
            </View>
          ) : (
            <>
              {/* Quick Actions Header Section */}
              <View style={styles.actionsContainer}>
                <View style={styles.actionsRow}>
                  <BaseText variant="caption" style={styles.activeCountText}>
                    Đã mở: <BaseText variant="caption" style={{ fontWeight: '800', color: colors.primary }}>{activePermissions.length} / {allPermissions.length}</BaseText> chức năng
                  </BaseText>
                  <View style={styles.actionBtnsGroup}>
                    <TouchableOpacity activeOpacity={0.7} style={styles.actionLinkBtn} onPress={handleSelectAll}>
                      <Ionicons name="checkmark-done" size={13} color={colors.primary} style={{ marginRight: 3 }} />
                      <BaseText variant="caption" style={[styles.actionLinkText, { color: colors.primary }]}>Chọn tất cả</BaseText>
                    </TouchableOpacity>
                    <TouchableOpacity activeOpacity={0.7} style={styles.actionLinkBtn} onPress={handleDeselectAll}>
                      <Ionicons name="close-circle-outline" size={13} color="#EF4444" style={{ marginRight: 3 }} />
                      <BaseText variant="caption" style={[styles.actionLinkText, { color: '#EF4444' }]}>Bỏ chọn</BaseText>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.actionsSubRow}>
                  <TouchableOpacity activeOpacity={0.7} style={styles.cardToggleChip} onPress={handleExpandAll}>
                    <Ionicons name="resize-outline" size={12} color="#475569" style={{ marginRight: 4 }} />
                    <BaseText variant="caption" style={styles.cardToggleChipText}>Mở tất cả thẻ</BaseText>
                  </TouchableOpacity>
                  <TouchableOpacity activeOpacity={0.7} style={styles.cardToggleChip} onPress={handleCollapseAll}>
                    <Ionicons name="contract-outline" size={12} color="#475569" style={{ marginRight: 4 }} />
                    <BaseText variant="caption" style={styles.cardToggleChipText}>Thu gọn thẻ</BaseText>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Grouped Permission Switches */}
              {Object.keys(groupedPermissions).map((groupName) => {
                const groupItems = groupedPermissions[groupName];
                const isExpanded = !!expandedGroups[groupName];
                const activeInGroup = groupItems.filter((item) => activePermissions.includes(item.code)).length;

                return (
                  <View key={groupName} style={styles.groupCard}>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => toggleGroupExpand(groupName)}
                      style={[
                        styles.groupHeader,
                        isExpanded ? styles.groupHeaderExpanded : styles.groupHeaderCollapsed
                      ]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                        <Ionicons
                          name={
                            groupName.includes('Tổng quan') ? 'pie-chart-outline' :
                            groupName.includes('Kho') ? 'archive-outline' :
                            groupName.includes('Kinh doanh') ? 'briefcase-outline' : 'settings-outline'
                          }
                          size={16}
                          color={colors.primary}
                          style={{ marginRight: 6 }}
                        />
                        <BaseText variant="caption" style={styles.groupTitleText}>{groupName.toUpperCase()}</BaseText>
                      </View>

                      <View style={[styles.groupBadge, activeInGroup > 0 && { backgroundColor: colors.primary + '15' }]}>
                        <BaseText
                          variant="caption"
                          style={[styles.groupBadgeText, activeInGroup > 0 && { color: colors.primary, fontWeight: '700' }]}
                        >
                          {activeInGroup} / {groupItems.length}
                        </BaseText>
                      </View>

                      <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color="#64748B"
                        style={{ marginLeft: 8 }}
                      />
                    </TouchableOpacity>

                    {isExpanded && groupItems.map((item, idx) => {
                      const isChecked = activePermissions.includes(item.code);
                      return (
                        <TouchableOpacity
                          key={item.code}
                          activeOpacity={0.8}
                          onPress={() => handleTogglePermission(item.code)}
                          style={[
                            styles.permRow,
                            idx < groupItems.length - 1 && styles.permRowBorder,
                          ]}
                        >
                          <View style={{ flex: 1, paddingRight: 12 }}>
                            <BaseText variant="body" style={styles.permNameText}>
                              {item.name}
                            </BaseText>
                            {!!item.desc && (
                              <BaseText variant="caption" style={styles.permDescText}>
                                {item.desc}
                              </BaseText>
                            )}
                          </View>

                          <Switch
                            value={isChecked}
                            onValueChange={() => handleTogglePermission(item.code)}
                            trackColor={{ false: '#E2E8F0', true: colors.primary + '60' }}
                            thumbColor={isChecked ? colors.primary : '#94A3B8'}
                          />
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                );
              })}
            </>
          )}
        </ScrollView>
      )}

      {/* Fixed Bottom Save Button */}
      {!loading && !currentRoleInfo.fullAccess && (
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom + 8, 16) }]}>
          <TouchableOpacity
            activeOpacity={hasChanges ? 0.85 : 1}
            disabled={!hasChanges || saving}
            onPress={handleSavePermissions}
            style={[
              styles.saveBtn,
              hasChanges
                ? { backgroundColor: colors.primary, elevation: 3, shadowColor: colors.primary, shadowOpacity: 0.25 }
                : { backgroundColor: '#E2E8F0', borderWidth: 1, borderColor: '#CBD5E1' },
            ]}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : hasChanges ? (
              <>
                <Ionicons name="save-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                <BaseText variant="body" style={styles.saveBtnText}>
                  LƯU CẤU HÌNH PHÂN QUYỀN
                </BaseText>
              </>
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={18} color="#64748B" style={{ marginRight: 6 }} />
                <BaseText variant="body" style={[styles.saveBtnText, { color: '#64748B', fontWeight: '600' }]}>
                  CHƯA CÓ THAY ĐỔI
                </BaseText>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Role Search & Selection Modal */}
      <Modal
        visible={roleModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setRoleModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <BaseText variant="h3" style={{ fontWeight: '700', color: '#0F172A' }}>
                Chọn vai trò để phân quyền
              </BaseText>
              <TouchableOpacity onPress={() => setRoleModalVisible(false)} style={{ padding: 4 }}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* Search Input */}
            <View style={styles.modalSearchBox}>
              <Ionicons name="search-outline" size={16} color="#94A3B8" style={{ marginRight: 6 }} />
              <TextInput
                placeholder="Tìm vai trò (VD: Sales, Quản lý kho...)"
                placeholderTextColor="#94A3B8"
                style={styles.modalSearchInput}
                value={roleSearch}
                onChangeText={setRoleSearch}
              />
              {roleSearch ? (
                <TouchableOpacity onPress={() => setRoleSearch('')}>
                  <Ionicons name="close-circle" size={16} color="#94A3B8" />
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Roles List */}
            <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
              {filteredModalRoles.map((r) => {
                const isSelected = selectedRole === r.key;
                return (
                  <TouchableOpacity
                    key={r.key}
                    activeOpacity={0.8}
                    onPress={() => {
                      setSelectedRole(r.key);
                      setRoleModalVisible(false);
                    }}
                    style={[styles.roleModalItem, isSelected && { backgroundColor: colors.primary + '10', borderColor: colors.primary }]}
                  >
                    <View style={[styles.roleModalIcon, { backgroundColor: isSelected ? colors.primary : '#F1F5F9' }]}>
                      <Ionicons name={r.icon as any} size={16} color={isSelected ? '#FFFFFF' : '#475569'} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <BaseText variant="body" style={[styles.roleModalTitle, isSelected && { color: colors.primary, fontWeight: '700' }]}>
                          {r.label}
                        </BaseText>
                        <BaseText variant="caption" style={{ color: '#94A3B8', fontSize: 11 }}>({r.key})</BaseText>
                        {r.fullAccess && (
                          <View style={styles.fullBadge}>
                            <BaseText variant="caption" style={styles.fullBadgeText}>Toàn quyền</BaseText>
                          </View>
                        )}
                      </View>
                      <BaseText variant="caption" style={{ color: '#64748B', marginTop: 1 }}>
                        {r.desc}
                      </BaseText>
                    </View>
                    {isSelected && (
                      <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 5,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { color: '#FFFFFF', fontWeight: '800', fontSize: 18 },
  groupBar: {
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  groupScroll: {
    paddingHorizontal: 16,
    gap: 6,
  },
  groupChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  groupChipText: {
    fontSize: 11.5,
    color: '#475569',
    fontWeight: '600',
  },
  roleSubBar: {
    paddingVertical: 8,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  roleScroll: {
    paddingHorizontal: 16,
    gap: 6,
  },
  roleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  roleChipText: {
    fontSize: 11.5,
    color: '#334155',
    fontWeight: '600',
  },
  summaryCardWrapper: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 2,
  },
  summaryCard: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  roleIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  roleTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  fullBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  fullBadgeText: {
    color: '#15803D',
    fontSize: 10,
    fontWeight: '700',
  },
  changeRoleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DCFCE7',
    gap: 2,
  },
  scrollFlex: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  loadingBox: {
    paddingTop: 80,
    alignItems: 'center',
  },
  fullAccessBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginTop: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  fullAccessTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#059669',
    marginTop: 12,
  },
  fullAccessDesc: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  actionsContainer: {
    marginBottom: 12,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginBottom: 6,
  },
  actionsSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 2,
  },
  activeCountText: {
    fontSize: 12,
    color: '#475569',
  },
  actionBtnsGroup: {
    flexDirection: 'row',
    gap: 12,
  },
  actionLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionLinkText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cardToggleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardToggleChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  groupCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 2,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  groupHeaderExpanded: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 4,
  },
  groupHeaderCollapsed: {
    borderBottomWidth: 0,
    marginBottom: 0,
  },
  groupTitleText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.3,
  },
  groupBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  groupBadgeText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  permRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  permNameText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 18,
  },
  permDescText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 15,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
  },
  saveBtn: {
    flexDirection: 'row',
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    paddingBottom: 30,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 38,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
  },
  roleModalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  roleModalIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  roleModalTitle: {
    fontSize: 13,
    color: '#0F172A',
  },
});
