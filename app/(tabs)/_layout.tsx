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
} from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import Toast from 'react-native-toast-message';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../hooks/useAuth';
import BaseText from '../../components/ui/BaseText';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_WIDTH = SCREEN_WIDTH * 0.82; // Premium width matching mockup style

export default function TabLayout() {
  const { t } = useTranslation();
  const { colors, colorTheme, toggleColorTheme, spacing, borderRadius } = useTheme();
  const { user, logout } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  
  const [moreVisible, setMoreVisible] = useState(false);
  const slideAnim = useRef(new Animated.Value(SCREEN_WIDTH)).current; // Start off-screen right
  const fadeAnim = useRef(new Animated.Value(0)).current; // Backdrop opacity

  const openDrawer = () => {
    setMoreVisible(true);
  };

  useEffect(() => {
    if (moreVisible) {
      // Animate sliding in and fading backdrop in parallel
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 300,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [moreVisible]);

  const closeDrawer = (callback?: () => void) => {
    setMoreVisible(false);
    // Reset animation values to their default states
    slideAnim.setValue(SCREEN_WIDTH);
    fadeAnim.setValue(0);
    if (callback) callback();
  };

  const handleLogout = async () => {
    closeDrawer(async () => {
      await logout();
      router.replace('/(auth)/login');
    });
  };

  const navigateTo = (path: string) => {
    closeDrawer(() => {
      router.push(path as any);
    });
  };

  const switchTab = (tabName: string) => {
    closeDrawer(() => {
      router.push(`/(tabs)/${tabName}` as any);
    });
  };

  const handleFeaturePress = (title: string) => {
    Toast.show({
      type: 'info',
      text1: 'Tính năng demo',
      text2: `Màn hình "${title}" đang được phát triển`,
      position: 'bottom',
    });
  };

  // Drawer list sections matching user mockup groups
  const renderSectionHeader = (title: string) => (
    <View style={[styles.sectionHeader, { marginTop: spacing.md, marginBottom: spacing.xs }]}>
      <BaseText variant="caption" style={styles.sectionTitle}>
        {title}
      </BaseText>
    </View>
  );

  const renderItemRow = (icon: any, title: string, onPress: () => void, isDestructive = false) => (
    <TouchableOpacity
      style={[styles.menuItemRow, { borderBottomColor: '#F0F0F0' }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={[styles.iconBox, { backgroundColor: isDestructive ? '#FFEBEE' : '#F5F5F5' }]}>
        <Ionicons name={icon} size={18} color={isDestructive ? '#D32F2F' : colors.textSecondary} />
      </View>
      <BaseText variant="body" style={[styles.menuItemLabel, isDestructive && { color: '#D32F2F' }]}>
        {title}
      </BaseText>
      <Ionicons name="chevron-forward" size={16} color="#D0D0D0" />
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
            height: 60 + (insets.bottom > 0 ? insets.bottom - 4 : 0),
            paddingBottom: 8 + (insets.bottom > 0 ? insets.bottom - 4 : 0),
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
            title: t('tabs.more', 'Thêm'),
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
            {/* Header: User account section */}
            <View style={[styles.drawerHeader, { borderBottomColor: colors.border, padding: spacing.md }]}>
              <View style={styles.profileRow}>
                <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
                  <BaseText variant="h2" style={{ color: '#FFFFFF', fontWeight: 'bold' }}>
                    {user?.name?.charAt(0).toUpperCase() || 'A'}
                  </BaseText>
                </View>
                <View style={styles.profileInfo}>
                  <BaseText variant="h3" style={styles.userName}>
                    {user?.name || 'Nguyễn Văn Admin'}
                  </BaseText>
                  <BaseText variant="caption" color="textSecondary">
                    {user?.email || 'admin@gmail.com'}
                  </BaseText>
                </View>
              </View>

              {/* Quick actions (Theme switcher & logout) */}
              <View style={[styles.quickActions, { marginTop: spacing.md, alignItems: 'center' }]}>
                {/* Theme Toggle Custom Switch (Label removed and size reduced) */}
                <TouchableOpacity
                  style={[
                    styles.switchContainer,
                    {
                      backgroundColor: colorTheme === 'green' ? '#E8F5E9' : '#FFEBEE',
                      borderColor: colorTheme === 'green' ? '#81C784' : '#E57373',
                    },
                  ]}
                  onPress={() => toggleColorTheme()}
                  activeOpacity={0.8}
                >
                  <View style={styles.switchLabels}>
                    <Ionicons name="leaf" size={10} color={colorTheme === 'green' ? '#1B5E20' : '#B0B0B0'} />
                    <Ionicons name="flame" size={10} color={colorTheme === 'red' ? '#C62828' : '#B0B0B0'} />
                  </View>
                  <View
                    style={[
                      styles.switchKnob,
                      {
                        backgroundColor: colorTheme === 'green' ? '#1B5E20' : '#C62828',
                        left: colorTheme === 'green' ? 2 : 26,
                      },
                    ]}
                  />
                </TouchableOpacity>

                {/* Logout Button */}
                <TouchableOpacity
                  style={[
                    styles.logoutActionBtn,
                    {
                      borderColor: '#FFCDD2',
                      backgroundColor: '#FFEBEE',
                      borderRadius: borderRadius.sm,
                    },
                  ]}
                  onPress={handleLogout}
                >
                  <Ionicons name="log-out-outline" size={16} color="#D32F2F" style={{ marginRight: 4 }} />
                  <BaseText variant="caption" style={{ fontWeight: '700', color: '#D32F2F' }}>
                    Đăng xuất
                  </BaseText>
                </TouchableOpacity>
              </View>
            </View>

            {/* Scrollable list items grouped matching mockup */}
            <ScrollView contentContainerStyle={[styles.drawerScroll, { paddingBottom: 48 + insets.bottom }]} showsVerticalScrollIndicator={false}>
              {/* KHO VẬN (WMS) */}
              {renderSectionHeader('KHO VẬN (WMS)')}
              {renderItemRow('cube-outline', 'Sản phẩm & SKU', () => navigateTo('/inventory'))}

              {/* KINH DOANH */}
              {renderSectionHeader('KINH DOANH')}
              {renderItemRow('ribbon-outline', 'KPI Sale', () => navigateTo('/customers'))}
              {renderItemRow('receipt-outline', 'Đơn hàng', () => switchTab('orders'))}
              {renderItemRow('bar-chart-outline', 'Báo cáo', () => switchTab('reports'))}

              {/* PHÂN PHỐI (DMS) */}
              {renderSectionHeader('PHÂN PHỐI (DMS)')}
              {renderItemRow('finger-print-outline', 'Chấm công & Lịch sử', () => switchTab('attendance'))}
              {renderItemRow('navigate-outline', 'Tuyến bán hàng & GPS', () => navigateTo('/sales-route'))}
              {renderItemRow('calendar-outline', 'Đơn nghỉ phép', () => navigateTo('/leave'))}

              {/* TÀI KHOẢN */}
              {renderSectionHeader('TÀI KHOẢN')}
              {renderItemRow('person-outline', 'Hồ sơ cá nhân', () => navigateTo('/profile'))}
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
    paddingTop: 48,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: {
    marginLeft: 12,
    flex: 1,
  },
  userName: {
    fontWeight: 'bold',
    fontSize: 15,
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  themeToggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 0.47,
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  switchContainer: {
    width: 48,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    position: 'relative',
  },
  switchKnob: {
    width: 18,
    height: 18,
    borderRadius: 9,
    position: 'absolute',
    top: 1.5,
  },
  switchLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    width: '100%',
    position: 'absolute',
  },
  logoutActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flex: 0.47,
    justifyContent: 'center',
  },
  drawerScroll: {
    paddingHorizontal: 16,
    paddingBottom: 48,
  },
  sectionHeader: {
    borderBottomWidth: 1.5,
    borderBottomColor: '#F5F5F5',
    paddingVertical: 4,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#9E9E9E',
    letterSpacing: 0.5,
  },
  menuItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  menuItemLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#424242',
  },
});
