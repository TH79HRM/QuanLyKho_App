import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Animated,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Platform,
  Image,
  Dimensions,
  Modal,
  FlatList,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path, Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import Toast from 'react-native-toast-message';

import BaseText from '../../components/ui/BaseText';
import BaseCard from '../../components/ui/BaseCard';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { API_URL } from '../../src/config/env';

const { width: WINDOW_WIDTH } = Dimensions.get('window');
const CHART_WIDTH = WINDOW_WIDTH - 72;

interface MetricData {
  revenue: string;
  paid: string;
  debt: string;
  target: string;
  percent: number;
  orders: number;
  successRate: string;
  newStores: number;
  avgTime: string;
  commission: string;
  weeklyHeights: number[];
  weeklyRevenue: string[];
  statusCounts: {
    completed: number;
    shipping: number;
    pending: number;
    cancelled: number;
  };
  statusPercents: {
    completed: number;
    shipping: number;
    pending: number;
    cancelled: number;
  };
}

const getFullAvatarUrl = (path: string | null | undefined) => {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  const cleanBase = API_URL.replace(/\/api\/?$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
};

import { getRoleLabel } from '../../utils/roleHelper';

// Smooth Bezier Curve Path Generator
const getCurvePath = (points: { x: number; y: number }[]) => {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const cp1x = curr.x + (next.x - curr.x) / 3;
    const cp1y = curr.y;
    const cp2x = curr.x + 2 * (next.x - curr.x) / 3;
    const cp2y = next.y;
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${next.x} ${next.y}`;
  }
  return d;
};

import NoPermissionGuard from '../../components/ui/NoPermissionGuard';
import { useAppPermissions } from '../../hooks/useAppPermissions';

export default function HomeScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, spacing, borderRadius } = useTheme();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { hasPermission, loadingPermissions } = useAppPermissions();

  const [activeFilter, setActiveFilter] = useState<'this_month' | 'last_month' | 'today'>('this_month');
  const [ordersList, setOrdersList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Commission and KPI API stats states
  const [thisMonthCommStats, setThisMonthCommStats] = useState<any>(null);
  const [lastMonthCommStats, setLastMonthCommStats] = useState<any>(null);
  const [thisMonthCommLogs, setThisMonthCommLogs] = useState<any[]>([]);
  const [lastMonthCommLogs, setLastMonthCommLogs] = useState<any[]>([]);

  // Notifications State
  const [notifications, setNotifications] = useState<any[]>([]);
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [selectedNotifForAlert, setSelectedNotifForAlert] = useState<any>(null);

  const avatarUrl = getFullAvatarUrl(user?.avatarUrl);

  // Chart Reflow Animations
  const progressAnim = useRef(new Animated.Value(0)).current;
  const bar1 = useRef(new Animated.Value(0)).current;
  const bar2 = useRef(new Animated.Value(0)).current;
  const bar3 = useRef(new Animated.Value(0)).current;
  const bar4 = useRef(new Animated.Value(0)).current;

  const unreadCount = notifications.filter(n => n.unread || !n.read).length;

  // Mark all notifications as read
  const markAllNotifsAsRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications(prev => prev.map(n => ({ ...n, unread: false, read: true })));
      Toast.show({
        type: 'success',
        text1: 'Thông báo',
        text2: 'Đã đánh dấu tất cả thông báo là đã đọc',
      });
    } catch (err) {
      console.warn('Lỗi đánh dấu đã đọc tất cả:', err);
    }
  };

  // Smart Click Action Handler when a notification item is tapped
  const handleNotificationClick = async (item: any) => {
    // 1. Mark as read immediately
    if (item.unread || !item.read) {
      setNotifications(prev => prev.map(n => n._id === item._id ? { ...n, unread: false, read: true } : n));
      try {
        await api.patch(`/notifications/${item._id}/read`);
      } catch (err) {
        console.warn('Lỗi đánh dấu đã đọc:', err);
      }
    }

    // 2. Close notification list modal
    setNotifModalVisible(false);

    const titleLower = (item.title || '').toLowerCase();
    const messageLower = (item.message || item.content || '').toLowerCase();
    const fullText = `${titleLower} ${messageLower}`;

    // 3. Intelligent navigation based on topic
    if (fullText.includes('chấm công') || fullText.includes('check-in') || fullText.includes('check-out')) {
      router.push('/(tabs)/attendance' as any);
    } else if (fullText.includes('đơn hàng') || fullText.includes('ord-') || fullText.includes('đơn đặt hàng')) {
      router.push('/(tabs)/orders' as any);
    } else if (fullText.includes('báo cáo cuối ngày') || fullText.includes('báo cáo giữa ngày') || fullText.includes('kế hoạch')) {
      router.push('/daily-plan' as any);
    } else if (fullText.includes('nghỉ phép')) {
      router.push('/leave' as any);
    } else {
      // General alert: open detail modal
      setSelectedNotifForAlert(item);
    }
  };

  // Helpers for Notif Card visual design
  const getNotifIconName = (item: any) => {
    const fullText = ((item.title || '') + ' ' + (item.message || item.content || '')).toLowerCase();
    if (fullText.includes('chấm công') || fullText.includes('check-in') || fullText.includes('check-out')) {
      return 'finger-print-outline';
    }
    if (fullText.includes('đơn hàng') || fullText.includes('ord-') || fullText.includes('đơn đặt hàng')) {
      return 'receipt-outline';
    }
    if (fullText.includes('báo cáo') || fullText.includes('kế hoạch')) {
      return 'document-text-outline';
    }
    if (fullText.includes('nghỉ phép')) {
      return 'calendar-outline';
    }
    return 'notifications-outline';
  };

  const getNotifIconColor = (item: any, isUnread: boolean) => {
    const fullText = ((item.title || '') + ' ' + (item.message || item.content || '')).toLowerCase();
    if (fullText.includes('chấm công') || fullText.includes('check-in') || fullText.includes('check-out')) {
      return '#D97706';
    }
    if (fullText.includes('đơn hàng') || fullText.includes('ord-')) {
      return '#059669';
    }
    if (fullText.includes('báo cáo')) {
      return '#2563EB';
    }
    return '#7C3AED';
  };

  const getNotifBgColor = (item: any, isUnread: boolean) => {
    const fullText = ((item.title || '') + ' ' + (item.message || item.content || '')).toLowerCase();
    if (fullText.includes('chấm công') || fullText.includes('check-in') || fullText.includes('check-out')) {
      return '#FEF3C7';
    }
    if (fullText.includes('đơn hàng') || fullText.includes('ord-')) {
      return '#DCFCE7';
    }
    if (fullText.includes('báo cáo')) {
      return '#DBEAFE';
    }
    return '#F3E8FF';
  };

  const getNotifActionText = (item: any) => {
    const fullText = ((item.title || '') + ' ' + (item.message || item.content || '')).toLowerCase();
    if (fullText.includes('chấm công') || fullText.includes('check-in') || fullText.includes('check-out')) {
      return 'Chấm công ngay';
    }
    if (fullText.includes('đơn hàng') || fullText.includes('ord-')) {
      return 'Xem đơn hàng';
    }
    if (fullText.includes('báo cáo')) {
      return 'Mở báo cáo';
    }
    return 'Xem chi tiết';
  };

  const formatNotifDate = (dateStr: string | undefined) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
      const dateFormatted = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
      return `${timeStr}, ${dateFormatted}`;
    } catch {
      return dateStr;
    }
  };

  // Clean real-time data sources
  const getOrdersSource = () => {
    return ordersList;
  };

  const getCommissionLogsSource = () => {
    return thisMonthCommLogs;
  };

  // Calculate stats based on orders list and selected filter
  const calculateMetrics = (allOrders: any[], filter: 'this_month' | 'last_month' | 'today'): MetricData => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const filteredOrders = allOrders.filter(o => {
      const date = new Date(o.createdAt);
      if (isNaN(date.getTime())) return false;

      if (filter === 'today') {
        return date.getDate() === now.getDate() &&
          date.getMonth() === currentMonth &&
          date.getFullYear() === currentYear;
      } else if (filter === 'this_month') {
        return date.getMonth() === currentMonth &&
          date.getFullYear() === currentYear;
      } else if (filter === 'last_month') {
        const lastMonth = currentMonth === 0 ? 11 : currentMonth - 1;
        const lastMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;
        return date.getMonth() === lastMonth &&
          date.getFullYear() === lastMonthYear;
      }
      return false;
    });

    const revenueSum = filteredOrders
      .filter(o => o.status !== 'CANCELLED')
      .reduce((sum, o) => sum + (o.finalAmount || 0), 0);

    const paidSum = filteredOrders
      .filter(o => o.status !== 'CANCELLED')
      .reduce((sum, o) => sum + (o.paidAmount || 0), 0);

    const debtSum = Math.max(0, revenueSum - paidSum);

    let targetNum = 150000000;
    let achievedNum = revenueSum;

    if (filter === 'this_month') {
      const statsObj = thisMonthCommStats;
      targetNum = statsObj?.kpi?.revenueTarget || 150000000;
      achievedNum = statsObj?.kpi?.revenueAchieved !== undefined ? statsObj.kpi.revenueAchieved : revenueSum;
    } else if (filter === 'last_month') {
      const statsObj = lastMonthCommStats;
      targetNum = statsObj?.kpi?.revenueTarget || 130000000;
      achievedNum = statsObj?.kpi?.revenueAchieved !== undefined ? statsObj.kpi.revenueAchieved : revenueSum;
    } else if (filter === 'today') {
      const statsObj = thisMonthCommStats;
      targetNum = (statsObj?.kpi?.revenueTarget || 150000000) / 30;
      achievedNum = revenueSum;
    }

    if (achievedNum > targetNum) {
      targetNum = Math.ceil(achievedNum / 50000000) * 50000000;
    }

    const percent = targetNum > 0 ? achievedNum / targetNum : 0;

    const nonCancelled = filteredOrders.filter(o => o.status !== 'CANCELLED').length;
    const completed = filteredOrders.filter(o => o.status === 'COMPLETED').length;
    const successRate = nonCancelled > 0
      ? `${Math.round((completed / nonCancelled) * 1000) / 10}%`
      : '100%';

    const storeIds = new Set(filteredOrders.map(o => o.customerId?._id || o.customerId).filter(Boolean));
    const newStoresCount = storeIds.size;

    let commissionVal = 0;
    if (filter === 'this_month') {
      const statsObj = thisMonthCommStats;
      commissionVal = statsObj?.stats?.netCommission !== undefined ? statsObj.stats.netCommission : Math.round(revenueSum * 0.03);
    } else if (filter === 'last_month') {
      const statsObj = lastMonthCommStats;
      commissionVal = statsObj?.stats?.netCommission !== undefined ? statsObj.stats.netCommission : Math.round(revenueSum * 0.03);
    } else if (filter === 'today') {
      const logsSrc = thisMonthCommLogs;
      const todayDate = new Date();
      const todayLogs = logsSrc.filter(log => {
        const d = new Date(log.createdAt);
        return d.getDate() === todayDate.getDate() &&
          d.getMonth() === todayDate.getMonth() &&
          d.getFullYear() === todayDate.getFullYear();
      });
      commissionVal = todayLogs.reduce((sum, log) => sum + (log.totalCommission || 0), 0);
    }

    const weeklySums = [0, 0, 0, 0];
    filteredOrders
      .filter(o => o.status !== 'CANCELLED')
      .forEach(o => {
        const date = new Date(o.createdAt);
        const day = date.getDate();
        if (day <= 7) weeklySums[0] += o.finalAmount || 0;
        else if (day <= 14) weeklySums[1] += o.finalAmount || 0;
        else if (day <= 21) weeklySums[2] += o.finalAmount || 0;
        else weeklySums[3] += o.finalAmount || 0;
      });

    const maxWeekly = Math.max(...weeklySums, 1);
    const weeklyHeights = weeklySums.map(sum => sum / maxWeekly);

    const formatShortVnd = (num: number) => {
      if (num >= 1000000) return `${(num / 1000000).toFixed(1).replace('.0', '')}M`;
      if (num >= 1000) return `${(num / 1000).toFixed(0)}k`;
      return num.toString() + 'đ';
    };

    const weeklyRevenueLabels = weeklySums.map(formatShortVnd);
    const avgTimeLabel = filter === 'today' ? '15 phút' : filter === 'this_month' ? '22 phút' : '24 phút';

    const completedCount = filteredOrders.filter(o => o.status === 'COMPLETED').length;
    const shippingCount = filteredOrders.filter(o => o.status === 'SHIPPING' || o.status === 'APPROVED' || o.status === 'PICKING' || o.status === 'PACKING' || o.status === 'DELIVERED').length;
    const pendingCount = filteredOrders.filter(o => o.status === 'PENDING' || o.status === 'DRAFT').length;
    const cancelledCount = filteredOrders.filter(o => o.status === 'CANCELLED').length;

    const totalOrders = filteredOrders.length;
    const getPercent = (count: number) => {
      if (totalOrders === 0) return 0;
      return Math.round((count / totalOrders) * 100);
    };

    return {
      revenue: (achievedNum !== undefined ? achievedNum : revenueSum).toLocaleString('vi-VN') + ' đ',
      paid: paidSum.toLocaleString('vi-VN') + ' đ',
      debt: debtSum.toLocaleString('vi-VN') + ' đ',
      target: targetNum.toLocaleString('vi-VN') + ' đ',
      percent,
      orders: totalOrders,
      successRate,
      newStores: newStoresCount,
      avgTime: avgTimeLabel,
      commission: commissionVal.toLocaleString('vi-VN') + ' đ',
      weeklyHeights,
      weeklyRevenue: weeklyRevenueLabels,
      statusCounts: {
        completed: completedCount,
        shipping: shippingCount,
        pending: pendingCount,
        cancelled: cancelledCount,
      },
      statusPercents: {
        completed: getPercent(completedCount),
        shipping: getPercent(shippingCount),
        pending: getPercent(pendingCount),
        cancelled: getPercent(cancelledCount),
      },
    };
  };

  const fetchReportsData = async (showLoadingIndicator = true) => {
    if (showLoadingIndicator) setLoading(true);
    try {
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth();

      const thisMonthPeriod = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
      const lastMonth = currentMonth === 0 ? 11 : currentMonth - 1;
      const lastMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;
      const lastMonthPeriod = `${lastMonthYear}-${String(lastMonth + 1).padStart(2, '0')}`;

      const [
        ordersRes,
        thisMonthStatsRes,
        lastMonthStatsRes,
        thisMonthLogsRes,
        lastMonthLogsRes,
        notifRes
      ] = await Promise.all([
        api.get('/orders', { params: { limit: 100 } }),
        api.get('/commissions/stats', { params: { period: thisMonthPeriod } }).catch(() => null),
        api.get('/commissions/stats', { params: { period: lastMonthPeriod } }).catch(() => null),
        api.get('/commissions', { params: { period: thisMonthPeriod, limit: 100 } }).catch(() => null),
        api.get('/commissions', { params: { period: lastMonthPeriod, limit: 100 } }).catch(() => null),
        api.get('/notifications').catch(() => null),
      ]);

      const fetchedOrders = ordersRes.data?.data?.orders || [];
      setOrdersList(fetchedOrders);

      if (thisMonthStatsRes?.data?.status === 'success') {
        setThisMonthCommStats(thisMonthStatsRes.data.data);
      }
      if (lastMonthStatsRes?.data?.status === 'success') {
        setLastMonthCommStats(lastMonthStatsRes.data.data);
      }
      if (thisMonthLogsRes?.data?.status === 'success') {
        setThisMonthCommLogs(thisMonthLogsRes.data.data?.logs || []);
      }
      if (lastMonthLogsRes?.data?.status === 'success') {
        setLastMonthCommLogs(lastMonthLogsRes.data.data?.logs || []);
      }
      if (notifRes?.data?.status === 'success') {
        setNotifications(notifRes.data.data || []);
      }

      const initialData = calculateMetrics(fetchedOrders, activeFilter);
      animateChart(initialData);

    } catch (error) {
      console.warn('Lỗi tải dữ liệu báo cáo từ server:', error);
    } finally {
      if (showLoadingIndicator) setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchReportsData(false);
    }, [])
  );

  const animateChart = (data: MetricData) => {
    Animated.parallel([
      Animated.timing(progressAnim, {
        toValue: data.percent > 1.3 ? 1.3 : data.percent,
        duration: 750,
        useNativeDriver: false,
      }),
      Animated.timing(bar1, { toValue: data.weeklyHeights[0], duration: 600, useNativeDriver: false }),
      Animated.timing(bar2, { toValue: data.weeklyHeights[1], duration: 600, useNativeDriver: false }),
      Animated.timing(bar3, { toValue: data.weeklyHeights[2], duration: 600, useNativeDriver: false }),
      Animated.timing(bar4, { toValue: data.weeklyHeights[3], duration: 600, useNativeDriver: false }),
    ]).start();
  };

  const handleFilterChange = (filter: 'this_month' | 'last_month' | 'today') => {
    setActiveFilter(filter);
    const data = calculateMetrics(ordersList, filter);
    animateChart(data);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchReportsData(false);
    setRefreshing(false);
  };

  const sourceData = ordersList.length > 0 ? ordersList : getOrdersSource();
  const currentData = calculateMetrics(sourceData, activeFilter);

  const svgHeight = 140;
  const paddingX = 34;
  const chartHeightLimit = 95;

  const points = currentData.weeklyHeights.map((h, idx) => {
    const x = paddingX + ((CHART_WIDTH - paddingX * 2) / 3) * idx;
    const y = svgHeight - 15 - h * chartHeightLimit;
    return { x, y };
  });

  const curvePath = getCurvePath(points);
  const fillPath = points.length > 0
    ? `${curvePath} L ${points[points.length - 1].x} ${svgHeight} L ${points[0].x} ${svgHeight} Z`
    : '';

  return (
    <View style={[styles.container, { backgroundColor: '#F8FAFC' }]}>

      {/* Top Header Banner with Bell Notification Icon */}
      <View style={[
        styles.headerBanner,
        {
          backgroundColor: colors.primary,
          paddingTop: Math.max(insets.top, 12),
          paddingBottom: 22,
          borderBottomLeftRadius: 16,
          borderBottomRightRadius: 16,
        }
      ]}>
        <View style={styles.headerProfileRow}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.headerAvatarImage} />
          ) : (
            <View style={[styles.headerAvatarCircle, { backgroundColor: 'rgba(255, 255, 255, 0.2)' }]}>
              <BaseText style={styles.headerAvatarText}>
                {user?.name?.charAt(0).toUpperCase() || 'N'}
              </BaseText>
            </View>
          )}
          <View style={styles.headerProfileTexts}>
            <BaseText style={styles.headerTitle}>Hệ thống T&H 79</BaseText>
            <BaseText style={styles.headerSubtitle}>
              {user?.name || 'Nhật Anh'} • {getRoleLabel(user?.role)}
            </BaseText>
          </View>
          
          {/* Notification Bell Button with Red Badge Count */}
          <TouchableOpacity onPress={() => setNotifModalVisible(true)} style={styles.notifBtn} activeOpacity={0.75}>
            <Ionicons name="notifications-outline" size={24} color="#FFFFFF" />
            {unreadCount > 0 && (
              <View style={styles.notifBadge}>
                <BaseText style={styles.notifBadgeText}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </BaseText>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Segmented Filter Control */}
      <View style={styles.filterContainer}>
        <View style={styles.filterPillWrapper}>
          <TouchableOpacity
            style={[styles.filterTab, activeFilter === 'this_month' && { backgroundColor: colors.primary }]}
            onPress={() => handleFilterChange('this_month')}
            activeOpacity={0.8}
          >
            <BaseText style={[styles.filterTabText, activeFilter === 'this_month' && styles.activeTabText]}>
              Tháng này
            </BaseText>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterTab, activeFilter === 'last_month' && { backgroundColor: colors.primary }]}
            onPress={() => handleFilterChange('last_month')}
            activeOpacity={0.8}
          >
            <BaseText style={[styles.filterTabText, activeFilter === 'last_month' && styles.activeTabText]}>
              Tháng trước
            </BaseText>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterTab, activeFilter === 'today' && { backgroundColor: colors.primary }]}
            onPress={() => handleFilterChange('today')}
            activeOpacity={0.8}
          >
            <BaseText style={[styles.filterTabText, activeFilter === 'today' && styles.activeTabText]}>
              Hôm nay
            </BaseText>
          </TouchableOpacity>
        </View>
      </View>

      {/* Scrollable Content with RefreshControl (Vuốt từ trên xuống để reload) */}
      {loading ? (
        <View style={styles.centerLoader}>
          <ActivityIndicator size="large" color={colors.primary} />
          <BaseText style={{ marginTop: 12, color: '#64748B', fontWeight: '600' }}>Đang tải thống kê...</BaseText>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1, zIndex: 10 }}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
        >
          <View>

            {/* Card 1: Sales Results */}
            <BaseCard style={styles.cardLayout}>
              <View style={styles.cardHeaderRow}>
                <BaseText variant="h3" style={styles.cardHeaderTitle}>Kết quả doanh thu</BaseText>
                <Ionicons name="bar-chart-outline" size={16} color={colors.primary} />
              </View>

              <View style={{ marginTop: 8 }}>
                <BaseText variant="caption" color="textSecondary" style={styles.cardSubtitle}>
                  TỔNG DOANH SỐ ĐÃ BÁN
                </BaseText>
                <BaseText style={[styles.revenueText, { color: colors.primary }]}>
                  {currentData.revenue}
                </BaseText>
              </View>

              <View style={styles.dividerLight} />

              {/* Two Column details: Paid vs Debt */}
              <View style={styles.revenueSplitRow}>
                <View style={styles.revenueSplitCol}>
                  <BaseText variant="caption" color="textSecondary" style={{ fontWeight: '700' }}>
                    TIỀN THỰC THU
                  </BaseText>
                  <BaseText style={styles.revenueSplitCollected}>
                    {currentData.paid}
                  </BaseText>
                </View>

                <View style={styles.revenueSplitCol}>
                  <BaseText variant="caption" color="textSecondary" style={{ fontWeight: '700' }}>
                    CÔNG NỢ KHÁCH HÀNG
                  </BaseText>
                  <BaseText style={styles.revenueSplitDebt}>
                    {currentData.debt}
                  </BaseText>
                </View>
              </View>

              {/* Target Progress Bar */}
              <View style={styles.progressBarContainer}>
                <View style={styles.progressBarTrack}>
                  <Animated.View
                    style={[
                      styles.progressBarFill,
                      {
                        backgroundColor: colors.primary,
                        width: progressAnim.interpolate({
                          inputRange: [0, 1.3],
                          outputRange: ['0%', '100%'],
                        }),
                      },
                    ]}
                  />
                </View>
              </View>

              <View style={styles.progressBarLabelRow}>
                <BaseText variant="caption" style={{ fontWeight: '600', color: '#475569' }}>
                  Đạt {Math.round(currentData.percent * 100)}% chỉ tiêu
                </BaseText>
                <BaseText variant="caption" color="textSecondary">
                  Mục tiêu: {currentData.target}
                </BaseText>
              </View>
            </BaseCard>

            {/* Card 2: Animated Weekly Bezier Line Chart */}
            <BaseCard style={styles.cardLayout}>
              <View style={styles.chartTitleHeader}>
                <BaseText variant="h3" style={{ fontWeight: '800', color: '#1E293B' }}>
                  Biểu đồ doanh số tuần
                </BaseText>
                <Ionicons name="trending-up" size={18} color={colors.primary} />
              </View>

              {/* Graph Visual Area */}
              <View style={styles.chartCanvas}>
                {/* Horizontal Grid lines */}
                <View style={[styles.gridLine, { bottom: 35 }]} />
                <View style={[styles.gridLine, { bottom: 70 }]} />
                <View style={[styles.gridLine, { bottom: 105 }]} />
                <View style={[styles.gridLine, { bottom: 140 }]} />

                {/* SVG Curve Chart */}
                <Svg width={CHART_WIDTH} height={svgHeight} style={StyleSheet.absoluteFill}>
                  <Defs>
                    <LinearGradient id="grad" x1="0%" y1="0%" x2="0%" y2="100%">
                      <Stop offset="0%" stopColor={colors.primary} stopOpacity={0.4} />
                      <Stop offset="100%" stopColor={colors.primary} stopOpacity={0.01} />
                    </LinearGradient>
                  </Defs>

                  {/* Gradient Area Fill under Curve */}
                  {fillPath ? <Path d={fillPath} fill="url(#grad)" /> : null}

                  {/* Bezier Line Stroke */}
                  {curvePath ? <Path d={curvePath} fill="none" stroke={colors.primary} strokeWidth={3.5} /> : null}

                  {/* Glowing dots at data points */}
                  {points.map((pt, idx) => (
                    <Circle
                      key={idx}
                      cx={pt.x}
                      cy={pt.y}
                      r={5}
                      fill={colors.primary}
                      stroke="#FFF"
                      strokeWidth={2}
                    />
                  ))}
                </Svg>

                {/* Labels strictly positioned underneath dots */}
                <View style={[styles.chartLabelsRow, { width: CHART_WIDTH }]}>
                  {points.map((pt, idx) => (
                    <View key={idx} style={[styles.chartLabelWrapper, { left: pt.x - 25 }]}>
                      <BaseText style={styles.barLabel}>{currentData.weeklyRevenue[idx]}</BaseText>
                      <BaseText variant="caption" style={styles.barWeeks}>Tuần {idx + 1}</BaseText>
                    </View>
                  ))}
                </View>
              </View>
            </BaseCard>

            {/* Card 3: Business KPI Statistics Grid */}
            <BaseCard style={styles.cardLayout}>
              <BaseText variant="h3" style={{ fontWeight: '800', color: '#1E293B', marginBottom: 16 }}>
                Chỉ số hiệu suất
              </BaseText>

              <View style={styles.gridContainer}>
                {/* Row 1 */}
                <View style={styles.gridRow}>
                  <View style={styles.gridCell}>
                    <View style={[styles.iconBox, { backgroundColor: '#EFF6FF' }]}>
                      <Ionicons name="receipt-outline" size={18} color="#2563EB" />
                    </View>
                    <BaseText variant="caption" color="textSecondary" style={styles.cellLabel}>Đơn phát sinh</BaseText>
                    <BaseText style={styles.cellValue}>{currentData.orders} đơn</BaseText>
                  </View>

                  <View style={styles.gridCell}>
                    <View style={[styles.iconBox, { backgroundColor: '#ECFDF5' }]}>
                      <Ionicons name="checkmark-circle-outline" size={18} color="#059669" />
                    </View>
                    <BaseText variant="caption" color="textSecondary" style={styles.cellLabel}>Tỷ lệ hoàn thành</BaseText>
                    <BaseText style={[styles.cellValue, { color: '#059669' }]}>{currentData.successRate}</BaseText>
                  </View>
                </View>

                {/* Row 2 */}
                <View style={styles.gridRow}>
                  <View style={styles.gridCell}>
                    <View style={[styles.iconBox, { backgroundColor: '#FFF7ED' }]}>
                      <Ionicons name="location-outline" size={18} color="#EA580C" />
                    </View>
                    <BaseText variant="caption" color="textSecondary" style={styles.cellLabel}>Điểm bán đặt đơn</BaseText>
                    <BaseText style={styles.cellValue}>{currentData.newStores} CH</BaseText>
                  </View>

                  <View style={styles.gridCell}>
                    <View style={[styles.iconBox, { backgroundColor: '#F5F3FF' }]}>
                      <Ionicons name="time-outline" size={18} color="#7C3AED" />
                    </View>
                    <BaseText variant="caption" color="textSecondary" style={styles.cellLabel}>Thời gian viếng thăm</BaseText>
                    <BaseText style={styles.cellValue}>{currentData.avgTime}</BaseText>
                  </View>
                </View>
              </View>
            </BaseCard>

            {/* Card 4: Order Status Breakdown */}
            <BaseCard style={styles.cardLayout}>
              <BaseText variant="h3" style={{ fontWeight: '800', color: '#1E293B', marginBottom: 14 }}>
                Trạng thái đơn hàng
              </BaseText>

              {/* Status Row: Completed */}
              <View style={styles.statusProgressRow}>
                <View style={styles.statusProgressLabels}>
                  <BaseText style={styles.statusName}>Đã hoàn thành</BaseText>
                  <BaseText style={styles.statusValue}>{currentData.statusCounts.completed} đơn</BaseText>
                </View>
                <View style={styles.statusTrack}>
                  <View style={[styles.statusFill, { backgroundColor: '#10B981', width: `${currentData.statusPercents.completed}%` }]} />
                </View>
              </View>

              {/* Status Row: Shipping */}
              <View style={styles.statusProgressRow}>
                <View style={styles.statusProgressLabels}>
                  <BaseText style={styles.statusName}>Đang vận chuyển</BaseText>
                  <BaseText style={styles.statusValue}>{currentData.statusCounts.shipping} đơn</BaseText>
                </View>
                <View style={styles.statusTrack}>
                  <View style={[styles.statusFill, { backgroundColor: '#3B82F6', width: `${currentData.statusPercents.shipping}%` }]} />
                </View>
              </View>

              {/* Status Row: Pending */}
              <View style={styles.statusProgressRow}>
                <View style={styles.statusProgressLabels}>
                  <BaseText style={styles.statusName}>Chờ duyệt / Nháp</BaseText>
                  <BaseText style={styles.statusValue}>{currentData.statusCounts.pending} đơn</BaseText>
                </View>
                <View style={styles.statusTrack}>
                  <View style={[styles.statusFill, { backgroundColor: '#F59E0B', width: `${currentData.statusPercents.pending}%` }]} />
                </View>
              </View>

              {/* Status Row: Cancelled */}
              <View style={[styles.statusProgressRow, { marginBottom: 0 }]}>
                <View style={styles.statusProgressLabels}>
                  <BaseText style={styles.statusName}>Đã hủy đơn</BaseText>
                  <BaseText style={styles.statusValue}>{currentData.statusCounts.cancelled} đơn</BaseText>
                </View>
                <View style={styles.statusTrack}>
                  <View style={[styles.statusFill, { backgroundColor: '#EF4444', width: `${currentData.statusPercents.cancelled}%` }]} />
                </View>
              </View>
            </BaseCard>

            {/* Card 5: Commissions tracker */}
            <BaseCard style={[styles.cardLayout, { borderLeftWidth: 4, borderLeftColor: colors.primary, marginBottom: 8 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <BaseText variant="caption" color="textSecondary" style={styles.cardSubtitle}>
                    HOA HỒNG TẠM TÍNH
                  </BaseText>
                  <BaseText style={[styles.commissionText, { color: colors.primary }]}>
                    {currentData.commission}
                  </BaseText>
                </View>
                <View style={[styles.commissionBadge, { backgroundColor: colors.primary + '1A' }]}>
                  <Ionicons name="wallet-outline" size={20} color={colors.primary} />
                </View>
              </View>
              <BaseText variant="caption" style={{ color: '#64748B', marginTop: 8 }}>
                * Được đối chiếu chuẩn xác theo từng mặt hàng và doanh số thực đạt của riêng bạn từ hệ thống.
              </BaseText>
            </BaseCard>

          </View>
        </ScrollView>
      )}

      {/* MODAL: Notifications List (Sleek Modern Bottom Sheet) */}
      <Modal
        visible={notifModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setNotifModalVisible(false)}
      >
        <View style={styles.notifModalOverlay}>
          <View style={[
            styles.notifModalContainer,
            { paddingBottom: 20 + Math.max(insets.bottom, Platform.OS === 'android' ? 24 : 0) }
          ]}>
            {/* Grab Bar Handle */}
            <View style={styles.notifModalGrabBar} />

            {/* Modal Header */}
            <View style={styles.notifModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#ECFDF5', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="notifications" size={22} color={colors.primary} />
                </View>
                <View>
                  <BaseText style={styles.notifModalTitle}>Thông báo hệ thống</BaseText>
                  {unreadCount > 0 ? (
                    <BaseText style={{ fontSize: 11.5, color: '#059669', fontWeight: '700' }}>
                      Có {unreadCount} thông báo chưa đọc
                    </BaseText>
                  ) : (
                    <BaseText style={{ fontSize: 11.5, color: '#94A3B8', fontWeight: '500' }}>
                      Đã đọc tất cả thông báo
                    </BaseText>
                  )}
                </View>
              </View>
              <TouchableOpacity onPress={() => setNotifModalVisible(false)} style={{ padding: 4 }}>
                <Ionicons name="close-circle-outline" size={26} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            {/* Action Bar */}
            <View style={styles.notifActionBar}>
              <TouchableOpacity onPress={markAllNotifsAsRead} style={styles.markReadBtn} activeOpacity={0.75}>
                <Ionicons name="checkmark-done-outline" size={16} color={colors.primary} />
                <BaseText style={[styles.markReadText, { color: colors.primary }]}>Đánh dấu đã đọc tất cả</BaseText>
              </TouchableOpacity>
            </View>

            {/* Notifications List */}
            <FlatList
              data={notifications}
              keyExtractor={(item, idx) => item._id || String(idx)}
              contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 }}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <View style={styles.emptyNotifBox}>
                  <Ionicons name="notifications-off-outline" size={46} color="#CBD5E1" />
                  <BaseText style={styles.emptyNotifText}>Chưa có thông báo nào</BaseText>
                </View>
              }
              renderItem={({ item }) => {
                const isUnread = item.unread || !item.read;
                return (
                  <TouchableOpacity
                    style={[
                      styles.notifItemCard,
                      isUnread ? styles.notifItemUnread : styles.notifItemRead
                    ]}
                    onPress={() => handleNotificationClick(item)}
                    activeOpacity={0.8}
                  >
                    {/* Dynamic Styled Icon Circle */}
                    <View style={[styles.notifIconCircle, { backgroundColor: getNotifBgColor(item, isUnread) }]}>
                      <Ionicons
                        name={getNotifIconName(item)}
                        size={22}
                        color={getNotifIconColor(item, isUnread)}
                      />
                    </View>

                    {/* Main Content Info */}
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                        <BaseText style={[styles.notifTitle, isUnread && styles.notifTitleUnread]} numberOfLines={2}>
                          {item.title || 'Thông báo mới'}
                        </BaseText>
                        {isUnread && <View style={styles.unreadDot} />}
                      </View>

                      {item.message || item.content ? (
                        <BaseText style={styles.notifMessage} numberOfLines={2}>
                          {item.message || item.content}
                        </BaseText>
                      ) : null}

                      {/* Footer Row: Timestamp & Smart Action Hint */}
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                        <BaseText style={styles.notifTime}>
                          {formatNotifDate(item.createdAt)}
                        </BaseText>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                          <BaseText style={{ fontSize: 11.5, fontWeight: '700', color: colors.primary }}>
                            {getNotifActionText(item)}
                          </BaseText>
                          <Ionicons name="chevron-forward" size={13} color={colors.primary} />
                        </View>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
      </Modal>

      {/* MODAL: Selected Notification Detail */}
      <Modal
        visible={!!selectedNotifForAlert}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setSelectedNotifForAlert(null)}
      >
        <View style={styles.alertOverlay}>
          <View style={styles.alertCard}>
            <View style={[styles.alertHeader, { backgroundColor: colors.primary + '14' }]}>
              <Ionicons name="notifications-circle" size={32} color={colors.primary} />
              <BaseText style={styles.alertTitle}>{selectedNotifForAlert?.title || 'Chi tiết thông báo'}</BaseText>
            </View>
            <ScrollView style={{ maxHeight: 220, padding: 16 }}>
              <BaseText style={styles.alertBodyText}>
                {selectedNotifForAlert?.message || selectedNotifForAlert?.content || ''}
              </BaseText>
              {selectedNotifForAlert?.createdAt && (
                <BaseText style={{ fontSize: 11.5, color: '#94A3B8', marginTop: 14, fontWeight: '600' }}>
                  Thời gian: {formatNotifDate(selectedNotifForAlert.createdAt)}
                </BaseText>
              )}
            </ScrollView>
            <View style={styles.alertFooter}>
              <TouchableOpacity
                style={[styles.alertCloseBtn, { backgroundColor: colors.primary }]}
                onPress={() => setSelectedNotifForAlert(null)}
              >
                <BaseText style={{ color: '#FFF', fontWeight: '700', fontSize: 14 }}>Đóng</BaseText>
              </TouchableOpacity>
            </View>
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
  headerBanner: {
    paddingHorizontal: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 5,
  },
  notifBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: '#EF4444',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#059669',
  },
  notifBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  headerProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 4,
  },
  headerAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFF',
  },
  headerAvatarImage: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#FFF',
    resizeMode: 'cover',
  },
  headerAvatarText: {
    fontSize: 18,
    color: '#FFF',
    fontWeight: 'bold',
  },
  headerProfileTexts: {
    marginLeft: 12,
    flex: 1,
  },
  headerTitle: {
    fontSize: 17.5,
    fontWeight: '800',
    color: '#FFF',
  },
  headerSubtitle: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.85)',
    fontWeight: '600',
    marginTop: 2,
  },
  filterContainer: {
    paddingHorizontal: 16,
    marginTop: 14,
    marginBottom: 10,
    zIndex: 20,
  },
  filterPillWrapper: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 25,
    padding: 3,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  filterTabText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748B',
  },
  activeTabText: {
    color: '#FFFFFF',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 8,
  },
  centerLoader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  cardLayout: {
    marginBottom: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardHeaderTitle: {
    fontWeight: '800',
    color: '#1E293B',
  },
  cardSubtitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  revenueText: {
    fontSize: 26,
    fontWeight: '900',
    marginTop: 4,
  },
  dividerLight: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
  },
  revenueSplitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  revenueSplitCol: {
    flex: 1,
  },
  revenueSplitCollected: {
    fontSize: 15,
    fontWeight: '800',
    color: '#059669',
    marginTop: 2,
  },
  revenueSplitDebt: {
    fontSize: 15,
    fontWeight: '800',
    color: '#DC2626',
    marginTop: 2,
  },
  progressBarContainer: {
    marginTop: 6,
  },
  progressBarTrack: {
    height: 9,
    borderRadius: 5,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 5,
  },
  progressBarLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  chartTitleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  chartCanvas: {
    height: 160,
    width: '100%',
    position: 'relative',
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    borderBottomWidth: 0.5,
    borderBottomColor: '#F1F5F9',
  },
  barLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    marginTop: 5,
  },
  barWeeks: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '600',
    marginTop: 2,
  },
  chartLabelsRow: {
    position: 'absolute',
    bottom: 0,
    height: 35,
  },
  chartLabelWrapper: {
    position: 'absolute',
    width: 50,
    alignItems: 'center',
    bottom: 0,
  },
  gridContainer: {
    marginTop: 4,
  },
  gridRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  gridCell: {
    width: '48%',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  cellLabel: {
    fontWeight: '600',
    fontSize: 11.5,
  },
  cellValue: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#1E293B',
    marginTop: 3,
  },
  statusProgressRow: {
    marginBottom: 12,
  },
  statusProgressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  statusName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  statusValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  statusTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  statusFill: {
    height: '100%',
    borderRadius: 3,
  },
  commissionText: {
    fontSize: 22,
    fontWeight: '900',
    marginTop: 4,
  },
  commissionBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Notifications Modal Styles */
  notifModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  notifModalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    paddingBottom: 20,
  },
  notifModalGrabBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 2,
  },
  notifModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  notifModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  notifActionBar: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
    alignItems: 'flex-end',
  },
  markReadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  markReadText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  notifItemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
  },
  notifItemUnread: {
    backgroundColor: '#F0FDF4',
    borderColor: '#DCFCE7',
  },
  notifItemRead: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
  },
  notifIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#334155',
    lineHeight: 20,
  },
  notifTitleUnread: {
    fontWeight: '800',
    color: '#0F172A',
  },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#EF4444',
    marginLeft: 6,
    marginTop: 4,
  },
  notifMessage: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 18,
  },
  notifTime: {
    fontSize: 11.5,
    color: '#94A3B8',
    fontWeight: '500',
  },
  emptyNotifBox: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyNotifText: {
    fontSize: 14,
    color: '#94A3B8',
    fontWeight: '600',
    marginTop: 10,
  },

  /* Alert Detail Modal */
  alertOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  alertCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 8,
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 16,
  },
  alertTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
  },
  alertBodyText: {
    fontSize: 13.5,
    color: '#334155',
    lineHeight: 20,
  },
  alertFooter: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    alignItems: 'flex-end',
  },
  alertCloseBtn: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
  },
});
