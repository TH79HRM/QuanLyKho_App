import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  Animated,
  Dimensions,
  Easing,
  Image,
  Platform,
} from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../hooks/useAuth';
import { useAppPermissions } from '../../hooks/useAppPermissions';
import BaseText from '../../components/ui/BaseText';
import { API_URL } from '../../src/config/env';

const getFullAvatarUrl = (path: string | null | undefined) => {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  const cleanBase = API_URL.replace(/\/api\/?$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
};

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_WIDTH = SCREEN_WIDTH * 0.80; // Sleek modern drawer width

export default function TabLayout() {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius } = useTheme();
  const { user } = useAuth();
  const { hasPermission } = useAppPermissions();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isSuperAdminOrDirector = user?.role === 'SUPER_ADMIN' || user?.role === 'DIRECTOR';

  const [moreVisible, setMoreVisible] = useState(false);
  const slideAnim = useRef(new Animated.Value(SCREEN_WIDTH)).current; // Start off-screen right
  const fadeAnim = useRef(new Animated.Value(0)).current; // Backdrop opacity

  const openDrawer = () => {
    setMoreVisible(true);
  };

  useEffect(() => {
    if (moreVisible) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 250,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [moreVisible]);

  const closeDrawer = (callback?: () => void) => {
    setMoreVisible(false);
    slideAnim.setValue(SCREEN_WIDTH);
    fadeAnim.setValue(0);
    if (callback) callback();
  };

  const navigateTo = (path: string) => {
    closeDrawer(() => {
      router.push(path as any);
    });
  };

  // Drawer section header matching layout groups
  const renderSectionHeader = (title: string) => (
    <View style={styles.sectionHeader}>
      <BaseText variant="caption" style={styles.sectionTitle}>
        {title}
      </BaseText>
    </View>
  );

  // Styled capsule row item
  const renderItemRow = (icon: any, title: string, onPress: () => void) => (
    <TouchableOpacity
      style={styles.menuItemRow}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <View style={[styles.iconBox, { backgroundColor: colors.surface }]}>
        <Ionicons name={icon} size={18} color={colors.primary} />
      </View>
      <BaseText variant="body" style={styles.menuItemLabel}>
        {title}
      </BaseText>
      <Ionicons name="chevron-forward" size={15} color="#CBD5E1" />
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textSecondary,
          tabBarStyle: {
            backgroundColor: colors.background,
            borderTopColor: colors.border,
            height: 60 + Math.max(insets.bottom, Platform.OS === 'android' ? 14 : 0),
            paddingBottom: 8 + Math.max(insets.bottom, Platform.OS === 'android' ? 14 : 0),
            paddingTop: 8,
          },
          tabBarLabelStyle: {
            fontSize: 12,
            fontWeight: '600',
          },
          headerShown: false,
        }}
      >
        <Tabs.Screen
          name="home"
          options={{
            title: t('tabs.home', 'Trang chủ'),
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'home' : 'home-outline'} size={22} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="attendance"
          options={{
            title: 'Chấm công',
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'finger-print' : 'finger-print-outline'} size={22} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="orders"
          options={{
            title: t('tabs.orders', 'Đơn hàng'),
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'receipt' : 'receipt-outline'} size={22} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="reports"
          options={{
            title: t('tabs.reports', 'Báo cáo'),
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'bar-chart' : 'bar-chart-outline'} size={22} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="more"
          options={{
            title: t('tabs.more', 'Xem thêm'),
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'ellipsis-horizontal' : 'ellipsis-horizontal-outline'} size={22} color={color} />
            ),
          }}
          listeners={{
            tabPress: (e) => {
              e.preventDefault();
              openDrawer();
            },
          }}
        />
      </Tabs>

      {/* Side-sliding Drawer from the Right (Modal Overlay) */}
      <Modal
        visible={moreVisible}
        transparent={true}
        animationType="none"
        onRequestClose={() => closeDrawer()}
      >
        <View style={styles.modalOverlay}>
          {/* Backdrop (press to close) */}
          <TouchableWithoutFeedback onPress={() => closeDrawer()}>
            <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]} />
          </TouchableWithoutFeedback>

          {/* Drawer container (sliding from right) */}
          <Animated.View
            style={[
              styles.drawerPanel,
              {
                backgroundColor: colors.background,
                transform: [{ translateX: slideAnim }],
              },
            ]}
          >
            {/* Header: User account details with soft colored background tint */}
            <View style={[styles.drawerHeader, { borderBottomColor: colors.border, backgroundColor: colors.primary + '0A' }]}>
              <View style={styles.profileRow}>
                {getFullAvatarUrl(user?.avatarUrl) ? (
                  <Image source={{ uri: getFullAvatarUrl(user?.avatarUrl)! }} style={styles.avatarImage} />
                ) : (
                  <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
                    <BaseText variant="h2" style={{ color: '#FFFFFF', fontWeight: 'bold' }}>
                      {user?.name?.charAt(0).toUpperCase() || 'N'}
                    </BaseText>
                  </View>
                )}
                <View style={styles.profileInfo}>
                  <BaseText variant="h3" style={styles.userName}>
                    {user?.name || 'Nhật Anh'}
                  </BaseText>
                  <BaseText variant="caption" style={{ color: '#64748B', marginTop: 2 }}>
                    {user?.email || 'nhatanh@gmail.com'}
                  </BaseText>
                </View>
              </View>
            </View>

            {/* Scrollable list items grouped logically */}
            <ScrollView contentContainerStyle={[styles.drawerScroll, { paddingBottom: 48 + insets.bottom }]} showsVerticalScrollIndicator={false}>

              {/* QUẢN LÝ KINH DOANH */}
              {renderSectionHeader('QUẢN LÝ KINH DOANH')}
              {hasPermission('kpi:view') && renderItemRow('ribbon-outline', 'KPI & Hoa hồng', () => navigateTo('/customers'))}
              {hasPermission('sales_route:view') && renderItemRow('navigate-outline', 'Tuyến bán hàng & GPS', () => navigateTo('/sales-route'))}
              {hasPermission('leave:view_list') && renderItemRow('calendar-outline', 'Đơn nghỉ phép', () => navigateTo('/leave'))}

              {/* QUẢN LÝ KHO */}
              {renderSectionHeader('QUẢN LÝ KHO')}
              {hasPermission('stocktake:view_list') && renderItemRow('list-outline', 'Danh sách phiếu kiểm kê', () => navigateTo('/stocktake-list'))}
              {hasPermission('stocktake:create') && renderItemRow('clipboard-outline', 'Tạo phiếu kiểm kê mới', () => navigateTo('/stocktake'))}
              {hasPermission('transfer:view_list') && renderItemRow('swap-horizontal-outline', 'Luân chuyển kho nội bộ', () => navigateTo('/transfers'))}
              {hasPermission('inventory:view') && renderItemRow('cube-outline', 'Xem tồn kho', () => navigateTo('/inventory'))}
              {hasPermission('barcode:scan') && renderItemRow('barcode-outline', 'Quét Barcode Kho', () => navigateTo('/barcode-scan'))}

              {/* CÁ NHÂN & HỆ THỐNG */}
              {renderSectionHeader('CÁ NHÂN & HỆ THỐNG')}
              {renderItemRow('settings-outline', 'Cài đặt tài khoản', () => navigateTo('/profile'))}
              {isSuperAdminOrDirector && renderItemRow('shield-checkmark-outline', 'Phân quyền ứng dụng di động', () => navigateTo('/app-permissions'))}

            </ScrollView>
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

// Simple helper component to intercept background presses
const TouchableWithoutFeedback = ({ children, onPress }: { children: React.ReactNode; onPress: () => void }) => {
  return (
    <TouchableOpacity activeOpacity={1} style={StyleSheet.absoluteFill} onPress={onPress}>
      {children}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  drawerPanel: {
    width: DRAWER_WIDTH,
    height: '100%',
    shadowColor: '#000',
    shadowOffset: { width: -3, height: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 20,
  },
  drawerHeader: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingTop: 54,
    paddingBottom: 20,
    paddingHorizontal: 16,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 46,
    height: 46,
    borderRadius: 23,
    resizeMode: 'cover',
  },
  profileInfo: {
    marginLeft: 12,
    flex: 1,
  },
  userName: {
    fontWeight: 'bold',
    fontSize: 15.5,
    color: '#0F172A',
  },
  drawerScroll: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 48,
  },
  sectionHeader: {
    marginTop: 20,
    marginBottom: 6,
    paddingLeft: 4,
  },
  sectionTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.8,
  },
  menuItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    marginVertical: 4,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  menuItemLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
});
