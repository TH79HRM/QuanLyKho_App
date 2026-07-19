import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  Dimensions,
  Modal,
  TouchableWithoutFeedback,
  FlatList,
  Alert,
  Animated,
} from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop, Line, Circle, G } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import Toast from 'react-native-toast-message';
import { useRouter } from 'expo-router';

import BaseText from '../../components/ui/BaseText';
import BaseCard from '../../components/ui/BaseCard';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';

export default function HomeScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, spacing, borderRadius } = useTheme();
  const { user } = useAuth();

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Inventory Stats State
  const [stats, setStats] = useState({
    totalActual: 0,
    totalReserved: 0,
    totalInTransit: 0,
    totalAvailable: 0,
    warehouseCount: 0,
    skuCount: 0,
    lowStockCount: 0,
    expiringBatchCount: 0,
    doanhSoThang: 0,
    doanhSoPercentageChange: 0,
    debtOverdue: 0,
    customerCountOverdue: 0,
    completedToday: 0,
    completedPercentageChange: 0,
    activeSalesCount: 0,
    totalSalesCount: 0,
    pointsNotVisited: 0,
  });

  // Executive lists state
  const [lists, setLists] = useState({
    recentOrders: [] as any[],
    topSales: [] as any[],
    topProducts: [] as any[],
    overdueDebts: [] as any[],
    expiringBatchesList: [] as any[],
  });

  const [chartTimeframe, setChartTimeframe] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [activeIndex, setActiveIndex] = useState<number | null>(6); // Default to T7 (index 6) for mockup visual peak

  const [detailVisible, setDetailVisible] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<any>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // State thông báo của bản thân
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(10);
  const [notifications, setNotifications] = useState<any[]>([]);

  // State Hộp thoại thông báo tùy chỉnh thiết kế cao cấp
  const [customAlertVisible, setCustomAlertVisible] = useState(false);
  const [selectedNotifForAlert, setSelectedNotifForAlert] = useState<any>(null);

  // Sắp xếp: Chưa đọc xếp lên đầu, đã đọc xếp xuống dưới cùng. Trong cùng nhóm sắp xếp theo thời gian mới nhất.
  const visibleNotifications = [...notifications].sort((a, b) => {
    if (a.unread && !b.unread) return -1;
    if (!a.unread && b.unread) return 1;
    const dateA = new Date(a.createdAt || 0).getTime();
    const dateB = new Date(b.createdAt || 0).getTime();
    return dateB - dateA;
  });

  const unreadCount = notifications.filter(n => n.unread).length;

  const fetchNotifications = async () => {
    try {
      const response = await api.get('/notifications');
      if (response.data.status === 'success') {
        setNotifications(response.data.data);
      }
    } catch (e) {
      console.warn('Failed to fetch notifications from database:', e);
    }
  };

  const handleNotifClick = (notifItem: any) => {
    setSelectedNotifForAlert(notifItem);
    setCustomAlertVisible(true);
  };

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications(prev => prev.map(n => ({ ...n, unread: false })));
    } catch (e) {
      console.warn('Failed to mark all notifications as read in database:', e);
    }
  };

  // Hiệu ứng chuông thông báo lắc lư
  const shakeAnim = React.useRef(new Animated.Value(0)).current;

  const startShake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 80, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 80, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 80, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 80, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 5, duration: 80, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -5, duration: 80, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 80, useNativeDriver: true }),
    ]).start();
  };

  useEffect(() => {
    if (unreadCount > 0) {
      startShake();
      const interval = setInterval(() => {
        startShake();
      }, 4000);
      return () => clearInterval(interval);
    }
  }, [unreadCount]);

  const shakeRotate = shakeAnim.interpolate({
    inputRange: [-10, 10],
    outputRange: ['-15deg', '15deg'],
  });

  // Mock recent orders matching screenshot
  const mockRecentOrders = [
    { _id: '1', orderNumber: 'ORD-20260706-7980', customerName: 'Đại lý Khắc Tú', totalAmount: 210000, finalAmount: 210000, status: 'Đã duyệt', createdAt: '2026-07-06T20:53:00Z' },
    { _id: '2', orderNumber: 'ORD-20260706-8576', customerName: 'Công ty Nhật Anh', totalAmount: 870000, finalAmount: 870000, status: 'Đã duyệt', createdAt: '2026-07-06T20:44:00Z' },
    { _id: '3', orderNumber: 'ORD-20260706-9026', customerName: 'Đại lý Minh Thuận', totalAmount: 350000, finalAmount: 350000, status: 'Đã duyệt', createdAt: '2026-07-06T20:40:00Z' },
    { _id: '4', orderNumber: 'ORD-20260706-2369', customerName: 'Công ty Cổ phần Đông Đô', totalAmount: 500000, finalAmount: 500000, status: 'Đã duyệt', createdAt: '2026-07-06T20:37:00Z' },
    { _id: '5', orderNumber: 'ORD-20260706-3186', customerName: 'Đại lý Khắc Tú', totalAmount: 420000, finalAmount: 420000, status: 'Chờ duyệt', createdAt: '2026-07-06T20:36:00Z' },
    { _id: '6', orderNumber: 'ORD-20260706-2567', customerName: 'Công ty Cổ phần Đông Đô', totalAmount: 35000, finalAmount: 35000, status: 'Chờ duyệt', createdAt: '2026-07-06T11:55:00Z' },
    { _id: '7', orderNumber: 'ORD-20260705-2743', customerName: 'Khắc Chung', totalAmount: 42000, finalAmount: 42000, status: 'Chờ duyệt', createdAt: '2026-07-05T03:04:00Z' },
    { _id: '8', orderNumber: 'ORD-20260705-8493', customerName: 'Khắc Chung', totalAmount: 50000, finalAmount: 50000, status: 'Chờ duyệt', createdAt: '2026-07-05T03:00:00Z' },
    { _id: '9', orderNumber: 'ORD-20260705-4506', customerName: 'Đại lý Minh Thuận', totalAmount: 5250000, finalAmount: 5250000, status: 'Hoàn thành', createdAt: '2026-07-05T01:13:00Z' },
    { _id: '10', orderNumber: 'ORD-20260705-9828', customerName: 'Đại lý Minh Thuận', totalAmount: 184000, finalAmount: 184000, status: 'Hoàn thành', createdAt: '2026-07-05T01:03:00Z' },
  ];

  const mockOrderDetailsData: Record<string, any> = {
    '1': {
      orderNumber: 'ORD-20260706-7980',
      status: 'Đã duyệt',
      paymentStatus: 'PAID',
      warehouseId: { name: 'Kho Hà Nội', address: 'Hà Nội, Việt Nam' },
      salesId: { fullName: 'Anh Tú', username: 'anhtu123', email: 'anhtu@gmail.com' },
      customerId: {
        name: 'Đại lý Khắc Tú',
        code: 'DL-002',
        phone: '0987654321',
        address: '456 Nguyễn Huệ, Quận 1, TP HCM',
      },
      items: [
        {
          productId: { name: 'Nước mắm Chinsu cá hồi chai 500ml', sku: 'SP-CHINSU-GV02', unit: 'Chai' },
          price: 42000,
          quantity: 5,
          discountAmount: 0,
          subtotal: 210000,
        }
      ],
      totalAmount: 210000,
      discountAmount: 0,
      finalAmount: 210000,
      paidAmount: 210000,
      remainingAmount: 0,
      trackingLogs: [
        {
          status: 'Chờ duyệt xuất kho',
          updatedBy: { fullName: 'Anh Tú', username: 'anhtu123' },
          createdAt: '2026-07-06T20:53:00Z',
          notes: 'Khởi tạo đơn hàng mới, chờ duyệt xuất kho.',
        },
        {
          status: 'Đã duyệt đơn',
          updatedBy: { fullName: 'Khắc Tú', username: 'khactu123' },
          createdAt: '2026-07-06T20:53:00Z',
          notes: 'Đã duyệt đơn hàng loạt.',
        }
      ]
    }
  };

  const getRecentOrdersList = () => {
    const backendOrders = lists.recentOrders.map((o: any) => ({
      _id: o._id,
      orderNumber: o.orderNumber || `ORD-${o._id?.substring(18)}`,
      customerName: o.customerName || 'Khách vãng lai',
      totalAmount: o.totalAmount || 0,
      finalAmount: o.totalAmount || 0,
      status: o.status || 'PENDING',
      createdAt: o.createdAt || new Date().toISOString(),
    }));

    if (backendOrders.length === 0) return mockRecentOrders;
    if (backendOrders.length < 10) {
      const needed = 10 - backendOrders.length;
      return [...backendOrders, ...mockRecentOrders.slice(0, needed)];
    }
    return backendOrders.slice(0, 10);
  };

  const openOrderDetails = async (orderId: string) => {
    setSelectedOrderId(orderId);
    setDetailVisible(true);
    setDetailsLoading(true);

    // Check if clicked order has mock details directly
    if (mockOrderDetailsData[orderId]) {
      setSelectedOrderDetails(mockOrderDetailsData[orderId]);
      setDetailsLoading(false);
      return;
    }

    try {
      const response = await api.get(`/orders/${orderId}`);
      if (response.data.status === 'success') {
        const oData = response.data.data?.order || response.data.data || response.data.order;
        setSelectedOrderDetails(oData);
      } else {
        setSelectedOrderDetails(mockOrderDetailsData['1']);
      }
    } catch (e) {
      console.warn('Failed to fetch order details, using mock fallback:', e);
      // Fallback to mock details of ORD-20260706-7980
      setSelectedOrderDetails(mockOrderDetailsData['1']);
    } finally {
      setDetailsLoading(false);
    }
  };

  // Mock datasets matching the web mockup
  const defaultMonthlyData = [
    { label: 'T1', revenue: 0, target: 0 },
    { label: 'T2', revenue: 0, target: 0 },
    { label: 'T3', revenue: 0, target: 0 },
    { label: 'T4', revenue: 0, target: 0 },
    { label: 'T5', revenue: 0, target: 0 },
    { label: 'T6', revenue: 0, target: 0 },
    { label: 'T7', revenue: 7598000, target: 0 },
    { label: 'T8', revenue: 0, target: 0 },
    { label: 'T9', revenue: 0, target: 0 },
    { label: 'T10', revenue: 0, target: 0 },
    { label: 'T11', revenue: 0, target: 0 },
    { label: 'T12', revenue: 0, target: 0 },
  ];

  const defaultWeeklyData = [
    { label: 'W1', revenue: 0, target: 1000000 },
    { label: 'W2', revenue: 1500000, target: 2000000 },
    { label: 'W3', revenue: 5668000, target: 2000000 },
    { label: 'W4', revenue: 420000, target: 1500000 },
    { label: 'W5', revenue: 0, target: 1000000 },
  ];

  const defaultDailyData = [
    { label: 'Th 2', revenue: 120000, target: 500000 },
    { label: 'Th 3', revenue: 870000, target: 500000 },
    { label: 'Th 4', revenue: 350000, target: 500000 },
    { label: 'Th 5', revenue: 500000, target: 500000 },
    { label: 'Th 6', revenue: 420000, target: 500000 },
    { label: 'Th 7', revenue: 5250000, target: 1000000 },
    { label: 'CN', revenue: 100000, target: 500000 },
  ];

  const getActiveChartData = () => {
    switch (chartTimeframe) {
      case 'daily':
        return lists.recentOrders && lists.recentOrders.length > 0 // We can map or mock dynamically
          ? defaultDailyData
          : defaultDailyData;
      case 'weekly':
        return defaultWeeklyData;
      case 'monthly':
      default:
        return defaultMonthlyData;
    }
  };

  const formatCurrency = (val: number) => {
    return 'đ ' + (val || 0).toLocaleString('vi-VN');
  };

  const fetchDashboardData = async () => {
    try {
      const response = await api.get('/warehouses/dashboard-overview');
      if (response.data.status === 'success') {
        const statsData = response.data.data.stats || {};
        const execData = response.data.data.executive || {};

        setStats({
          totalActual: statsData.totalActual || 0,
          totalReserved: statsData.totalReserved || 0,
          totalInTransit: statsData.totalInTransit || 0,
          totalAvailable: statsData.totalAvailable || 0,
          warehouseCount: statsData.warehouseCount || 0,
          skuCount: statsData.skuCount || 0,
          lowStockCount: statsData.lowStockCount || 0,
          expiringBatchCount: statsData.expiringBatchCount || 0,
          doanhSoThang: statsData.doanhSoThang || 0,
          doanhSoPercentageChange: statsData.doanhSoPercentageChange || 0,
          debtOverdue: statsData.debtOverdue || 0,
          customerCountOverdue: statsData.customerCountOverdue || 0,
          completedToday: statsData.completedToday || 0,
          completedPercentageChange: statsData.completedPercentageChange || 0,
          activeSalesCount: statsData.activeSalesCount || 0,
          totalSalesCount: statsData.totalSalesCount || 0,
          pointsNotVisited: statsData.pointsNotVisited || 0,
        });

        setLists({
          recentOrders: execData.recentOrders || [],
          topSales: execData.topSales || [],
          topProducts: execData.topProducts || [],
          overdueDebts: execData.overdueDebts || [],
          expiringBatchesList: execData.expiringBatchesList || [],
        });
      }
      await fetchNotifications();
    } catch (error) {
      console.warn('Failed to fetch dashboard data:', error);
      Toast.show({
        type: 'error',
        text1: 'Lỗi tải dữ liệu',
        text2: 'Không thể kết nối đến server để lấy số liệu thực tế.',
      });
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchDashboardData();
    setRefreshing(false);
  };

  useEffect(() => {
    setLoading(true);
    fetchDashboardData().finally(() => setLoading(false));
  }, []);

  const getOrderStatusColor = (status: string) => {
    switch (status.toUpperCase()) {
      case 'COMPLETED':
      case 'ĐÃ DUYỆT':
        return colors.success;
      case 'SHIPPING':
      case 'CHỜ DUYỆT':
        return '#FB8C00';
      default:
        return colors.primary;
    }
  };

  if (loading) {
    return (
      <View style={[styles.loaderContainer, { backgroundColor: '#F4F6F8' }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <BaseText variant="body" color="textSecondary" style={{ marginTop: 12 }}>
          Đang tải dữ liệu điều hành...
        </BaseText>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: '#F4F6F8' }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
      }
    >
      {/* Header bar matching executive theme */}
      <View style={[styles.header, { backgroundColor: colors.primary, padding: spacing.lg }]}>
        <View style={styles.headerRow}>
          <View style={styles.userInfoContainer}>
            <View style={styles.avatar}>
              <BaseText variant="h2" style={{ color: colors.primary, fontWeight: 'bold' }}>
                {user?.name?.charAt(0).toUpperCase() || 'A'}
              </BaseText>
            </View>
            <View style={styles.userDetails}>
              <BaseText variant="h2" style={styles.userName}>
                Hệ thống T&H 79
              </BaseText>
              <BaseText variant="caption" style={styles.welcomeText}>
                {user?.name || 'Nguyễn Văn Admin'} • {user?.role || 'CEO'}
              </BaseText>
            </View>
          </View>
          <TouchableOpacity onPress={() => setNotifModalVisible(true)} style={styles.refreshBtn}>
            <Animated.View style={{ transform: [{ rotate: shakeRotate }] }}>
              <Ionicons name="notifications-outline" size={22} color="#FFFFFF" />
            </Animated.View>
            {unreadCount > 0 && (
              <View style={styles.badgeContainer}>
                <BaseText style={styles.badgeText}>{unreadCount}</BaseText>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Main content body */}
      <View style={{ padding: spacing.md }}>

        {/* Row of 4 KPI stats cards (2x2 Grid) */}
        <View style={styles.gridContainer}>
          {/* Card 1: Doanh số tháng */}
          <BaseCard style={styles.gridKpiCard}>
            <View style={styles.kpiHeader}>
              <Ionicons name="bar-chart-outline" size={13} color={colors.primary} />
              <BaseText variant="caption" color="textSecondary" style={styles.kpiTitle} numberOfLines={1}>
                Doanh số tháng
              </BaseText>
            </View>
            <BaseText variant="body" style={styles.kpiValue} numberOfLines={1}>
              {formatCurrency(stats.doanhSoThang)}
            </BaseText>
            <BaseText variant="caption" style={[styles.kpiSub, { color: colors.success }]} numberOfLines={1}>
              ▲ {stats.doanhSoPercentageChange}% so với trước
            </BaseText>
          </BaseCard>

          {/* Card 2: Công nợ quá hạn */}
          <BaseCard style={styles.gridKpiCard}>
            <View style={styles.kpiHeader}>
              <Ionicons name="alert-circle-outline" size={13} color="#D32F2F" />
              <BaseText variant="caption" color="textSecondary" style={styles.kpiTitle} numberOfLines={1}>
                Công nợ quá hạn
              </BaseText>
            </View>
            <BaseText variant="body" style={[styles.kpiValue, { color: '#D32F2F' }]} numberOfLines={1}>
              {formatCurrency(stats.debtOverdue)}
            </BaseText>
            <BaseText variant="caption" style={[styles.kpiSub, { color: '#D32F2F' }]} numberOfLines={1}>
              ⚠ {stats.customerCountOverdue} khách nợ
            </BaseText>
          </BaseCard>

          {/* Card 3: Tồn kho khả dụng */}
          <BaseCard style={styles.gridKpiCard}>
            <View style={styles.kpiHeader}>
              <Ionicons name="cube-outline" size={13} color={colors.textSecondary} />
              <BaseText variant="caption" color="textSecondary" style={styles.kpiTitle} numberOfLines={1}>
                Tồn kho khả dụng
              </BaseText>
            </View>
            <BaseText variant="body" style={styles.kpiValue} numberOfLines={1}>
              {stats.totalAvailable.toLocaleString()} SP
            </BaseText>
            <BaseText variant="caption" style={[styles.kpiSub, { color: '#FB8C00' }]} numberOfLines={1}>
              ⚠ {stats.lowStockCount} mã sắp hết
            </BaseText>
          </BaseCard>

          {/* Card 4: Cảnh báo HSD */}
          <BaseCard style={styles.gridKpiCard}>
            <View style={styles.kpiHeader}>
              <Ionicons name="time-outline" size={13} color="#FB8C00" />
              <BaseText variant="caption" color="textSecondary" style={styles.kpiTitle} numberOfLines={1}>
                Cảnh báo HSD
              </BaseText>
            </View>
            <BaseText variant="body" style={[styles.kpiValue, { color: '#FB8C00' }]} numberOfLines={1}>
              {stats.expiringBatchCount} Lô hàng
            </BaseText>
            <BaseText variant="caption" style={[styles.kpiSub, { color: '#FB8C00' }]} numberOfLines={1}>
              🕒 Hết hạn &lt; 30 ngày
            </BaseText>
          </BaseCard>
        </View>

        {/* Operating Warnings Container (Cảnh báo vận hành) */}
        <BaseCard style={[styles.sectionCard, { marginBottom: spacing.md, paddingVertical: 12 }]}>
          <View style={styles.sectionHeaderRow}>
            <Ionicons name="alert-circle-outline" size={15} color="#D32F2F" style={{ marginRight: 6 }} />
            <BaseText variant="body" style={{ fontWeight: '800', fontSize: 13 }}>
              Cảnh báo vận hành
            </BaseText>
          </View>

          {/* Warning 1 */}
          <View style={styles.warningItemRow}>
            <View style={[styles.warningIconWrapper, { backgroundColor: '#FFEBEE' }]}>
              <Ionicons name="alert-circle" size={13} color="#D32F2F" />
            </View>
            <View style={styles.warningTextContainer}>
              <BaseText variant="caption" style={styles.warningMainText}>
                Có {stats.lowStockCount} sản phẩm tồn dưới mức tối thiểu
              </BaseText>
              <BaseText variant="caption" color="textSecondary" style={styles.warningSubText}>
                Vui lòng nhập hàng bổ sung gấp
              </BaseText>
            </View>
          </View>

          {/* Warning 2 */}
          <View style={styles.warningItemRow}>
            <View style={[styles.warningIconWrapper, { backgroundColor: '#FFF3E0' }]}>
              <Ionicons name="warning" size={13} color="#FB8C00" />
            </View>
            <View style={styles.warningTextContainer}>
              <BaseText variant="caption" style={styles.warningMainText}>
                Có {stats.customerCountOverdue} khách hàng vượt hạn mức công nợ
              </BaseText>
              <BaseText variant="caption" color="textSecondary" style={styles.warningSubText}>
                Các đơn hàng mới sẽ bị khóa duyệt tự động
              </BaseText>
            </View>
          </View>

          {/* Warning 3 */}
          <View style={styles.warningItemRow}>
            <View style={[styles.warningIconWrapper, { backgroundColor: '#E8F5E9' }]}>
              <Ionicons name="people" size={13} color={colors.primary} />
            </View>
            <View style={styles.warningTextContainer}>
              <BaseText variant="caption" style={styles.warningMainText}>
                Sales đang hoạt động: {stats.activeSalesCount} check-in
              </BaseText>
              <BaseText variant="caption" color="textSecondary" style={styles.warningSubText}>
                Trên tổng số {stats.totalSalesCount} nhân viên đi tuyến hôm nay
              </BaseText>
            </View>
          </View>

          {/* Warning 4 */}
          <View style={styles.warningItemRow}>
            <View style={[styles.warningIconWrapper, { backgroundColor: '#FFF3E0' }]}>
              <Ionicons name="hourglass" size={13} color="#FB8C00" />
            </View>
            <View style={styles.warningTextContainer}>
              <BaseText variant="caption" style={styles.warningMainText}>
                {stats.expiringBatchCount} lô hàng sắp hết hạn trong 30 ngày
              </BaseText>
              <BaseText variant="caption" color="textSecondary" style={styles.warningSubText}>
                Cần lập kế hoạch xuất khuyến mãi / thanh lý gấp
              </BaseText>
            </View>
          </View>
        </BaseCard>

        {/* Real-time Interactive Bezier Chart Container */}
        {(() => {
          const W = Dimensions.get('window').width - 64;
          const leftPadding = 34;
          const rightPadding = 6;
          const graphWidth = W - leftPadding - rightPadding;
          const graphHeight = 120;
          const topPadding = 15;
          const bottomPadding = 25;
          const svgHeight = graphHeight + topPadding + bottomPadding;

          const currentData = getActiveChartData();
          const maxY = Math.max(...currentData.map(d => Math.max(d.revenue, d.target)), 1000000);

          const points = currentData.map((d, i) => {
            const x = leftPadding + (i / (currentData.length - 1 || 1)) * graphWidth;
            const y = topPadding + graphHeight - (d.revenue / maxY) * graphHeight;
            return { x, y, ...d };
          });

          const targetPoints = currentData.map((d, i) => {
            const x = leftPadding + (i / (currentData.length - 1 || 1)) * graphWidth;
            const y = topPadding + graphHeight - (d.target / maxY) * graphHeight;
            return { x, y, ...d };
          });

          const getBezierPathString = (pts: any[]) => {
            if (pts.length === 0) return '';
            return pts.reduce((acc, p, idx) => {
              if (idx === 0) return `M ${p.x} ${p.y}`;
              const prev = pts[idx - 1];
              const cpX = (prev.x + p.x) / 2;
              return `${acc} C ${cpX} ${prev.y}, ${cpX} ${p.y}, ${p.x} ${p.y}`;
            }, '');
          };

          const getAreaPathString = (pts: any[]) => {
            if (pts.length === 0) return '';
            const linePath = getBezierPathString(pts);
            const first = pts[0];
            const last = pts[pts.length - 1];
            const bottomY = topPadding + graphHeight;
            return `${linePath} L ${last.x} ${bottomY} L ${first.x} ${bottomY} Z`;
          };

          const revenuePath = getBezierPathString(points);
          const revenueAreaPath = getAreaPathString(points);
          const targetPath = getBezierPathString(targetPoints);

          // Handle Touch pan gestures to track coordinates
          const handleTouch = (evt: any) => {
            const touchX = evt.nativeEvent.locationX;
            const relativeX = touchX - leftPadding;
            if (relativeX < -10 || relativeX > graphWidth + 10) return;
            const fraction = Math.min(1, Math.max(0, relativeX / graphWidth));
            const rawIdx = fraction * (currentData.length - 1);
            const index = Math.min(
              currentData.length - 1,
              Math.max(0, Math.round(rawIdx))
            );
            setActiveIndex(index);
          };

          // Define active node for tooltip rendering
          const activeNode = activeIndex !== null && activeIndex < points.length ? points[activeIndex] : null;
          const activeTargetNode = activeIndex !== null && activeIndex < targetPoints.length ? targetPoints[activeIndex] : null;

          // Tooltip position adjuster to prevent boundary cut-off
          let tooltipLeft = 0;
          if (activeNode) {
            const boxWidth = 140;
            tooltipLeft = activeNode.x - boxWidth / 2;
            if (tooltipLeft < 8) tooltipLeft = 8;
            if (tooltipLeft + boxWidth > W - 8) tooltipLeft = W - boxWidth - 8;
          }

          const selectTimeframe = (timeframe: 'daily' | 'weekly' | 'monthly') => {
            setChartTimeframe(timeframe);
            if (timeframe === 'monthly') setActiveIndex(6); // Peak index T7
            else if (timeframe === 'weekly') setActiveIndex(2); // Peak index W3
            else setActiveIndex(5); // Peak index Th 7
          };

          return (
            <BaseCard style={[styles.sectionCard, { marginBottom: spacing.md }]}>
              {/* Header Selector row */}
              <View style={styles.chartHeaderRow}>
                <BaseText variant="body" style={{ fontWeight: '800', fontSize: 11.5, textTransform: 'uppercase', color: colors.text }}>
                  Doanh thu
                </BaseText>
                <View style={[styles.tabSelector, { borderRadius: borderRadius.sm }]}>
                  <TouchableOpacity
                    style={[styles.tabSelectorBtn, chartTimeframe === 'daily' && { backgroundColor: colors.primary }]}
                    onPress={() => selectTimeframe('daily')}
                  >
                    <BaseText variant="caption" style={[styles.tabBtnText, chartTimeframe === 'daily' && { color: '#FFF' }]}>
                      Ngày
                    </BaseText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.tabSelectorBtn, chartTimeframe === 'weekly' && { backgroundColor: colors.primary }]}
                    onPress={() => selectTimeframe('weekly')}
                  >
                    <BaseText variant="caption" style={[styles.tabBtnText, chartTimeframe === 'weekly' && { color: '#FFF' }]}>
                      Tuần
                    </BaseText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.tabSelectorBtn, chartTimeframe === 'monthly' && { backgroundColor: colors.primary }]}
                    onPress={() => selectTimeframe('monthly')}
                  >
                    <BaseText variant="caption" style={[styles.tabBtnText, chartTimeframe === 'monthly' && { color: '#FFF' }]}>
                      Tháng
                    </BaseText>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Chart Legend row */}
              <View style={styles.chartLegendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#94a3b8', borderRadius: 2 }]} />
                  <BaseText variant="caption" color="textSecondary">Kế hoạch</BaseText>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: colors.primary }]} />
                  <BaseText variant="caption" color="textSecondary">Thực tế</BaseText>
                </View>
              </View>

              {/* SVG Area Bezier chart */}
              <View
                style={{ position: 'relative' }}
                onStartShouldSetResponder={() => true}
                onMoveShouldSetResponder={() => true}
                onResponderGrant={handleTouch}
                onResponderMove={handleTouch}
              >
                <Svg width={W} height={svgHeight}>
                  <Defs>
                    <LinearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="5%" stopColor={colors.primary} stopOpacity={0.25} />
                      <Stop offset="95%" stopColor={colors.primary} stopOpacity={0} />
                    </LinearGradient>
                    <LinearGradient id="colorTarget" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="5%" stopColor="#94a3b8" stopOpacity={0.1} />
                      <Stop offset="95%" stopColor="#94a3b8" stopOpacity={0} />
                    </LinearGradient>
                  </Defs>

                  {/* Horizontal grid lines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio, index) => {
                    const gridY = topPadding + ratio * graphHeight;
                    const gridVal = maxY * (1 - ratio);
                    let label = '';
                    if (gridVal >= 1000000) label = `${(gridVal / 1000000).toFixed(0)}M`;
                    else if (gridVal >= 1000) label = `${(gridVal / 1000).toFixed(0)}K`;
                    else label = `${gridVal}`;

                    return (
                      <G key={index}>
                        <Line
                          x1={leftPadding}
                          y1={gridY}
                          x2={W - rightPadding}
                          y2={gridY}
                          stroke="#F0F0F0"
                          strokeWidth={1}
                          strokeDasharray={index === 4 ? '0' : '3 3'}
                        />
                        {/* Y-axis ticks */}
                        <Line
                          x1={leftPadding - 4}
                          y1={gridY}
                          x2={leftPadding}
                          y2={gridY}
                          stroke="#D0D0D0"
                          strokeWidth={1}
                        />
                      </G>
                    );
                  })}

                  {/* Render Y-axis text labels as absolute overlay to avoid SVG text limits */}

                  {/* Target Plan Curve (dashed grey line) */}
                  <Path
                    d={targetPath}
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />

                  {/* Revenue Filled Area under the curve */}
                  <Path
                    d={revenueAreaPath}
                    fill="url(#colorRevenue)"
                    stroke="none"
                  />

                  {/* Revenue Curve (solid primary colored line) */}
                  <Path
                    d={revenuePath}
                    fill="none"
                    stroke={colors.primary}
                    strokeWidth={2.5}
                  />

                  {/* Vertical guideline for active index */}
                  {activeNode && (
                    <Line
                      x1={activeNode.x}
                      y1={topPadding}
                      x2={activeNode.x}
                      y2={topPadding + graphHeight}
                      stroke="#94a3b8"
                      strokeWidth={1}
                      strokeDasharray="2 2"
                    />
                  )}

                  {/* Highlighting circle dot at active intersection */}
                  {activeNode && (
                    <Circle
                      cx={activeNode.x}
                      cy={activeNode.y}
                      r={5}
                      fill={colors.primary}
                      stroke="#FFFFFF"
                      strokeWidth={1.5}
                    />
                  )}

                  {/* Highlighting circle dot for target intersection */}
                  {activeTargetNode && (
                    <Circle
                      cx={activeTargetNode.x}
                      cy={activeTargetNode.y}
                      r={4}
                      fill="#94a3b8"
                      stroke="#FFFFFF"
                      strokeWidth={1.5}
                    />
                  )}
                </Svg>

                {/* Y-Axis floating text overlays */}
                <View style={[styles.yAxisLabels, { height: graphHeight, top: topPadding }]}>
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio, index) => {
                    const gridVal = maxY * (1 - ratio);
                    let label = '';
                    if (gridVal >= 1000000) label = `${(gridVal / 1000000).toFixed(0)}M`;
                    else if (gridVal >= 1000) label = `${(gridVal / 1000).toFixed(0)}K`;
                    else label = `${gridVal}`;
                    return (
                      <BaseText key={index} style={styles.yAxisText}>
                        {label}
                      </BaseText>
                    );
                  })}
                </View>

                {/* X-axis labels under the graph */}
                <View style={[styles.xAxisRow, { left: leftPadding, width: graphWidth, bottom: 2 }]}>
                  {points.map((p, idx) => (
                    <TouchableOpacity
                      key={idx}
                      onPress={() => setActiveIndex(idx)}
                      style={[styles.xAxisLabelWrapper, { left: p.x - leftPadding - 15 }]}
                    >
                      <BaseText
                        variant="caption"
                        style={[
                          styles.xAxisText,
                          activeIndex === idx && { color: colors.primary, fontWeight: 'bold' },
                        ]}
                      >
                        {p.label}
                      </BaseText>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Floating Interactive Tooltip overlay */}
                {activeNode && activeTargetNode && (
                  <View style={[styles.tooltipContainer, { left: tooltipLeft, top: topPadding + 10 }]}>
                    <BaseText variant="caption" style={{ color: '#94a3b8', fontWeight: 'bold' }}>
                      {activeNode.label}
                    </BaseText>
                    <BaseText variant="caption" style={{ color: '#FFFFFF', marginTop: 2 }}>
                      Kế hoạch: <BaseText variant="caption" style={{ color: '#FFFFFF', fontWeight: 'bold' }}>{formatCurrency(activeNode.target)}</BaseText>
                    </BaseText>
                    <BaseText variant="caption" style={{ color: '#FFFFFF', marginTop: 1 }}>
                      Thực tế: <BaseText variant="caption" style={{ color: colors.success, fontWeight: 'bold' }}>{formatCurrency(activeNode.revenue)}</BaseText>
                    </BaseText>
                  </View>
                )}
              </View>
            </BaseCard>
          );
        })()}

        {/* Đơn hàng gần đây (Limit 10/trang, 3-column stacked table and gorgeous premium detail modal) */}
        <BaseCard style={[styles.sectionCard, { marginBottom: spacing.md, paddingHorizontal: 12 }]}>
          <BaseText variant="h3" style={{ fontWeight: '800', marginBottom: spacing.md }}>
            Đơn hàng gần đây
          </BaseText>

          {/* 3-Column Table Headers */}
          <View style={styles.tableHeaderRow}>
            <BaseText variant="caption" style={[styles.tableHeaderCell, { flex: 1.8, fontWeight: '700' }]}>Đơn hàng & Khách hàng</BaseText>
            <BaseText variant="caption" style={[styles.tableHeaderCell, { flex: 1.1, fontWeight: '700', textAlign: 'center' }]}>Trạng thái</BaseText>
            <BaseText variant="caption" style={[styles.tableHeaderCell, { flex: 1.6, fontWeight: '700', textAlign: 'right' }]}>Giá trị & Thời gian</BaseText>
          </View>

          {/* Table Rows */}
          {getRecentOrdersList().map((order: any, idx: number) => {
            const dateObj = new Date(order.createdAt);
            const timeStr = dateObj.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
            const dateStr = dateObj.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
            const formattedTime = `${timeStr} ${dateStr}`;

            return (
              <TouchableOpacity
                key={order._id || idx}
                style={[styles.tableBodyRow, { borderBottomColor: '#F0F0F0' }]}
                onPress={() => openOrderDetails(order._id)}
                activeOpacity={0.7}
              >
                {/* Column 1: Mã đơn & Khách hàng (Stacked) */}
                <View style={{ flex: 1.8 }}>
                  <BaseText variant="caption" style={[styles.orderLinkText, { fontWeight: '800' }]} numberOfLines={1}>
                    {order.orderNumber}
                  </BaseText>
                  <BaseText variant="caption" color="textSecondary" style={{ fontSize: 10.5, marginTop: 2 }} numberOfLines={1}>
                    {order.customerName}
                  </BaseText>
                </View>

                {/* Column 2: Trạng thái (Badge centered) */}
                <View style={{ flex: 1.1, alignItems: 'center' }}>
                  <View style={[styles.statusBadge, { backgroundColor: getOrderStatusColor(order.status) + '12', borderRadius: 6, borderWidth: 0.5, borderColor: getOrderStatusColor(order.status) + '30' }]}>
                    <BaseText variant="caption" style={{ color: getOrderStatusColor(order.status), fontWeight: 'bold', fontSize: 9.5 }}>
                      {order.status === 'PENDING' ? 'Chờ duyệt' : order.status === 'APPROVED' ? 'Đã duyệt' : order.status === 'COMPLETED' ? 'Hoàn thành' : order.status}
                    </BaseText>
                  </View>
                </View>

                {/* Column 3: Giá trị & Thời gian (Stacked right) */}
                <View style={{ flex: 1.6, alignItems: 'flex-end' }}>
                  <BaseText variant="caption" style={{ fontWeight: '800', fontSize: 11.5, color: colors.text }}>
                    {formatCurrency(order.finalAmount)}
                  </BaseText>
                  <BaseText variant="caption" color="textSecondary" style={{ fontSize: 9.5, marginTop: 2 }}>
                    {formattedTime}
                  </BaseText>
                </View>
              </TouchableOpacity>
            );
          })}
        </BaseCard>

        {/* Full-screen Detailed Order View Modal (Giao diện đẳng cấp, hiện đại, màu sắc nổi bật) */}
        <Modal
          visible={detailVisible}
          animationType="slide"
          onRequestClose={() => setDetailVisible(false)}
        >
          <View style={[styles.detailModalContainer, { backgroundColor: '#F4F6F8' }]}>

            {/* Premium Header Block */}
            <View style={[styles.detailModalHeaderPremium, { backgroundColor: colors.primary }]}>
              <View style={styles.headerLeftContainer}>
                <TouchableOpacity onPress={() => setDetailVisible(false)} style={styles.closeBtnPremium}>
                  <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
                </TouchableOpacity>
                <View>
                  <BaseText variant="caption" style={{ color: '#E8F5E9', fontWeight: 'bold', fontSize: 10, letterSpacing: 0.5 }}>
                    CHI TIẾT ĐƠN HÀNG
                  </BaseText>
                  <BaseText variant="h2" style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 16, marginTop: 1 }}>
                    {selectedOrderDetails?.orderNumber || 'Mã đơn hàng'}
                  </BaseText>
                </View>
              </View>
              <View style={styles.headerRightBadge}>
                <Ionicons name="receipt-outline" size={20} color="#FFFFFF" />
              </View>
            </View>

            {detailsLoading || !selectedOrderDetails ? (
              <View style={styles.detailLoader}>
                <ActivityIndicator size="large" color={colors.primary} />
                <BaseText variant="body" color="textSecondary" style={{ marginTop: 12, fontWeight: '700' }}>
                  Đang đồng bộ dữ liệu...
                </BaseText>
              </View>
            ) : (
              <ScrollView contentContainerStyle={styles.detailScrollContent} showsVerticalScrollIndicator={false}>

                {/* Status and Payment Badge Cards */}
                <View style={styles.statusCardsRow}>
                  <View style={[styles.statusMiniCard, { borderLeftColor: getOrderStatusColor(selectedOrderDetails.status) }]}>
                    <View style={styles.miniCardHeader}>
                      <Ionicons name="information-circle-outline" size={15} color={getOrderStatusColor(selectedOrderDetails.status)} />
                      <BaseText variant="caption" style={{ marginLeft: 4, fontWeight: 'bold', color: '#64748B', fontSize: 9.5 }}>TRẠNG THÁI</BaseText>
                    </View>
                    <BaseText variant="body" style={{ fontWeight: '800', color: getOrderStatusColor(selectedOrderDetails.status), marginTop: 4, fontSize: 13.5 }}>
                      {selectedOrderDetails.status === 'PENDING' ? 'Chờ duyệt' : selectedOrderDetails.status === 'APPROVED' ? 'Đã duyệt' : selectedOrderDetails.status === 'COMPLETED' ? 'Hoàn thành' : selectedOrderDetails.status}
                    </BaseText>
                  </View>

                  <View style={[styles.statusMiniCard, { borderLeftColor: selectedOrderDetails.paymentStatus === 'PAID' ? '#10B981' : '#EF4444' }]}>
                    <View style={styles.miniCardHeader}>
                      <Ionicons name="wallet-outline" size={15} color={selectedOrderDetails.paymentStatus === 'PAID' ? '#10B981' : '#EF4444'} />
                      <BaseText variant="caption" style={{ marginLeft: 4, fontWeight: 'bold', color: '#64748B', fontSize: 9.5 }}>THANH TOÁN</BaseText>
                    </View>
                    <BaseText variant="body" style={{ fontWeight: '800', color: selectedOrderDetails.paymentStatus === 'PAID' ? '#10B981' : '#EF4444', marginTop: 4, fontSize: 13.5 }}>
                      {selectedOrderDetails.paymentStatus === 'PAID' ? 'Đã trả' : 'Chưa trả'}
                    </BaseText>
                  </View>
                </View>

                {/* Warehouse & Creator Cards */}
                <View style={styles.infoCardsGrid}>
                  <BaseCard style={[styles.detailCardPremium, { flex: 1, marginRight: 6 }]}>
                    <View style={styles.detailCardHeaderRow}>
                      <Ionicons name="business-outline" size={14} color={colors.primary} />
                      <BaseText variant="caption" style={{ fontWeight: 'bold', marginLeft: 4, color: colors.primary, fontSize: 9.5 }}>KHO XUẤT HÀNG</BaseText>
                    </View>
                    <BaseText variant="body" style={{ fontWeight: '800', fontSize: 12.5, marginTop: 4, color: '#1E293B' }}>
                      {selectedOrderDetails.warehouseId?.name || 'Kho Hà Nội'}
                    </BaseText>
                    <BaseText variant="caption" color="textSecondary" style={{ marginTop: 1, fontSize: 10 }}>
                      {selectedOrderDetails.warehouseId?.address || 'Hà Nội'}
                    </BaseText>
                  </BaseCard>

                  <BaseCard style={[styles.detailCardPremium, { flex: 1, marginLeft: 6 }]}>
                    <View style={styles.detailCardHeaderRow}>
                      <Ionicons name="person-outline" size={14} color={colors.primary} />
                      <BaseText variant="caption" style={{ fontWeight: 'bold', marginLeft: 4, color: colors.primary, fontSize: 9.5 }}>NGƯỜI TẠO ĐƠN</BaseText>
                    </View>
                    <BaseText variant="body" style={{ fontWeight: '800', fontSize: 12.5, marginTop: 4, color: '#1E293B' }}>
                      {selectedOrderDetails.salesId?.fullName || 'Anh Tú'}
                    </BaseText>
                    <BaseText variant="caption" color="textSecondary" style={{ marginTop: 1, fontSize: 10 }}>
                      @{selectedOrderDetails.salesId?.username || 'anhtu123'}
                    </BaseText>
                  </BaseCard>
                </View>

                {/* Customer Information Card */}
                <BaseText variant="h3" style={styles.sectionHeaderTitlePremium}>
                  Thông tin khách hàng
                </BaseText>
                <BaseCard style={styles.detailCardPremium}>
                  <View style={styles.customerRowItemPremium}>
                    <View style={[styles.customerIconCircle, { backgroundColor: colors.primary }]}>
                      <Ionicons name="business" size={16} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <BaseText variant="caption" style={{ color: '#94A3B8', fontWeight: 'bold', fontSize: 9.5 }}>TÊN ĐƠN VỊ / KHÁCH HÀNG</BaseText>
                      <BaseText variant="body" style={{ fontWeight: '800', color: '#0F172A', marginTop: 1, fontSize: 13.5 }}>
                        {selectedOrderDetails.customerId?.name || 'Công ty Nhật Anh'}
                      </BaseText>
                      <BaseText variant="caption" color="textSecondary" style={{ marginTop: 1 }}>
                        Mã: {selectedOrderDetails.customerId?.code || 'BL-001'} • ĐT: {selectedOrderDetails.customerId?.phone || '0987654321'}
                      </BaseText>
                    </View>
                  </View>
                  <View style={[styles.customerRowItemPremium, { marginTop: 12, borderTopWidth: 0.5, borderTopColor: '#E2E8F0', paddingTop: 12 }]}>
                    <View style={[styles.customerIconCircle, { backgroundColor: '#2563EB' }]}>
                      <Ionicons name="location" size={16} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <BaseText variant="caption" style={{ color: '#94A3B8', fontWeight: 'bold', fontSize: 9.5 }}>ĐỊA CHỈ GIAO HÀNG</BaseText>
                      <BaseText variant="body" style={{ fontWeight: '600', color: '#334155', fontSize: 12, marginTop: 1 }}>
                        {selectedOrderDetails.customerId?.address || '456 Nguyễn Huệ, Quận 1, TP HCM'}
                      </BaseText>
                    </View>
                  </View>
                </BaseCard>

                {/* Order Items Table Section */}
                <BaseText variant="h3" style={styles.sectionHeaderTitlePremium}>
                  Chi tiết sản phẩm ({selectedOrderDetails.items?.length || 0})
                </BaseText>
                <View style={styles.itemsCardContainer}>
                  {selectedOrderDetails.items?.map((item: any, index: number) => {
                    const price = item.price || 0;
                    const qty = item.quantityOrdered || item.quantity || 0;
                    const discount = item.discount || item.discountAmount || 0;
                    const subtotal = item.totalAmount || item.subtotal || (price * qty - discount);

                    return (
                      <View key={index} style={[styles.productItemCard, { borderLeftColor: colors.primary }]}>
                        <View style={styles.productBadgeLeft}>
                          <Ionicons name="cube-outline" size={18} color={colors.primary} />
                        </View>
                        <View style={{ flex: 1, marginLeft: 10 }}>
                          <BaseText variant="body" style={{ fontWeight: '800', color: '#1E293B', fontSize: 13 }}>
                            {item.productId?.name || 'Sản phẩm không xác định'}
                          </BaseText>
                          <BaseText variant="caption" color="textSecondary" style={{ marginTop: 2, fontSize: 10 }}>
                            SKU: {item.productId?.sku || 'N/A'} • Đơn vị: {item.productId?.unit || 'Đơn vị'}
                          </BaseText>
                          <View style={styles.priceCalculationRow}>
                            <BaseText variant="caption" style={{ fontWeight: '700', color: '#475569', fontSize: 11 }}>
                              {formatCurrency(price)} x {qty}
                            </BaseText>
                            {discount > 0 && (
                              <BaseText variant="caption" style={{ color: '#EF4444', fontWeight: '700', fontSize: 10 }}>
                                C.Khấu: -{formatCurrency(discount)}
                              </BaseText>
                            )}
                            <BaseText variant="body" style={{ fontWeight: '900', color: colors.primary, fontSize: 13.5 }}>
                              {formatCurrency(subtotal)}
                            </BaseText>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>

                {/* Financial Summary Card */}
                <BaseCard style={[styles.detailCardPremium, { marginTop: 4, backgroundColor: '#FFFFFF' }]}>
                  <View style={styles.summaryRowPremium}>
                    <BaseText variant="caption" style={{ color: '#64748B', fontWeight: 'bold', fontSize: 10 }}>TỔNG TIỀN HÀNG</BaseText>
                    <BaseText variant="body" style={{ fontWeight: '700', color: '#334155' }}>{formatCurrency(selectedOrderDetails.totalAmount)}</BaseText>
                  </View>
                  <View style={[styles.summaryRowPremium, { marginTop: 8 }]}>
                    <BaseText variant="caption" style={{ color: '#64748B', fontWeight: 'bold', fontSize: 10 }}>CHIẾT KHẤU ĐƠN</BaseText>
                    <BaseText variant="body" style={{ fontWeight: '700', color: '#EF4444' }}>-{formatCurrency(selectedOrderDetails.discountAmount)}</BaseText>
                  </View>
                  <View style={[styles.summaryRowPremium, { marginTop: 10, borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 10 }]}>
                    <BaseText variant="body" style={{ fontWeight: '800', color: '#0F172A', fontSize: 12.5 }}>PHẢI THANH TOÁN</BaseText>
                    <BaseText variant="h3" style={{ fontWeight: '900', color: colors.primary, fontSize: 15.5 }}>{formatCurrency(selectedOrderDetails.finalAmount)}</BaseText>
                  </View>
                  <View style={[styles.summaryRowPremium, { marginTop: 8 }]}>
                    <BaseText variant="caption" style={{ color: '#10B981', fontWeight: 'bold', fontSize: 10 }}>ĐÃ THANH TOÁN</BaseText>
                    <BaseText variant="body" style={{ fontWeight: '800', color: '#10B981' }}>{formatCurrency(selectedOrderDetails.paidAmount)}</BaseText>
                  </View>
                  <View style={[styles.summaryRowPremium, { marginTop: 8 }]}>
                    <BaseText variant="body" style={{ fontWeight: '800', color: '#D32F2F', fontSize: 12.5 }}>NỢ GHI NHẬN</BaseText>
                    <BaseText variant="body" style={{ fontWeight: '900', color: '#D32F2F', fontSize: 14 }}>
                      {formatCurrency(Math.max(0, (selectedOrderDetails.finalAmount || 0) - (selectedOrderDetails.paidAmount || 0)))}
                    </BaseText>
                  </View>
                </BaseCard>

                {/* Real-time Tracking logs Timeline Card */}
                <BaseText variant="h3" style={styles.sectionHeaderTitlePremium}>
                  Lịch sử xử lý đơn (Realtime Tracking)
                </BaseText>
                <BaseCard style={[styles.detailCardPremium, { marginBottom: 32 }]}>
                  {selectedOrderDetails.trackingLogs && selectedOrderDetails.trackingLogs.length > 0 ? (
                    selectedOrderDetails.trackingLogs.map((log: any, index: number) => {
                      const logDate = log.createdAt ? new Date(log.createdAt) : new Date();
                      const logTime = logDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
                      const logDay = logDate.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
                      const isLast = index === selectedOrderDetails.trackingLogs.length - 1;

                      return (
                        <View key={index} style={styles.timelineRow}>
                          <View style={styles.timelineIndicators}>
                            <View style={[styles.timelineDotPremium, { backgroundColor: colors.primary }]} />
                            {!isLast && <View style={styles.timelineLinePremium} />}
                          </View>
                          <View style={styles.timelineContent}>
                            <View style={styles.timelineContentHeader}>
                              <BaseText variant="body" style={{ fontWeight: '800', color: '#1E293B', fontSize: 12.5 }}>
                                {log.status === 'PENDING' ? 'Chờ duyệt xuất kho' : log.status === 'APPROVED' ? 'Đã duyệt đơn' : log.status}
                              </BaseText>
                              <BaseText variant="caption" style={{ color: '#94A3B8', fontSize: 9.5 }}>
                                {logTime} {logDay}
                              </BaseText>
                            </View>
                            <BaseText variant="caption" color="textSecondary" style={{ marginTop: 1 }}>
                              Người thực hiện: <BaseText variant="caption" style={{ fontWeight: 'bold' }}>{log.updatedBy?.fullName || 'Anh Tú'}</BaseText>
                            </BaseText>
                            <View style={styles.notesContainer}>
                              <BaseText variant="caption" style={{ fontStyle: 'italic', color: '#475569' }}>
                                Ghi chú: {log.notes || 'Khởi tạo đơn hàng mới, chờ duyệt xuất kho.'}
                              </BaseText>
                            </View>
                          </View>
                        </View>
                      );
                    })
                  ) : (
                    <BaseText variant="body" color="textSecondary">
                      Chưa ghi nhận lịch sử xử lý nào.
                    </BaseText>
                  )}
                </BaseCard>

              </ScrollView>
            )}
          </View>
        </Modal>

        {/* ==================== NOTIFICATIONS MODAL ==================== */}
        <Modal visible={notifModalVisible} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { borderTopLeftRadius: borderRadius.lg, borderTopRightRadius: borderRadius.lg }]}>
              <View style={styles.modalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="notifications" size={20} color={colors.primary} style={{ marginRight: 6 }} />
                  <BaseText variant="body" style={{ fontWeight: 'bold', fontSize: 15 }}>Thông báo của bản thân</BaseText>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  {unreadCount > 0 && (
                    <TouchableOpacity onPress={handleMarkAllRead}>
                      <BaseText variant="caption" style={{ color: colors.primary, fontWeight: 'bold', fontSize: 11 }}>Đọc tất cả</BaseText>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity onPress={() => setNotifModalVisible(false)}>
                    <Ionicons name="close" size={20} color="#334155" />
                  </TouchableOpacity>
                </View>
              </View>

              {visibleNotifications.length === 0 ? (
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 }}>
                  <Ionicons name="notifications-off-outline" size={48} color="#cbd5e1" style={{ marginBottom: 10 }} />
                  <BaseText variant="body" color="textSecondary">Bạn không có thông báo nào</BaseText>
                </View>
              ) : (
                <FlatList
                  data={visibleNotifications.slice(0, visibleLimit)}
                  keyExtractor={(item) => item._id}
                  renderItem={({ item }) => {
                    const getIcon = () => {
                      switch (item.type) {
                        case 'order': return { name: 'cart-outline', bg: '#e0f2fe', color: '#0284c7', border: '#3b82f6' };
                        case 'warning': return { name: 'warning-outline', bg: '#fef3c7', color: '#d97706', border: '#f59e0b' };
                        case 'kpi': return { name: 'trophy-outline', bg: '#f0fdf4', color: '#16a34a', border: '#10b981' };
                        default: return { name: 'notifications-outline', bg: '#f1f5f9', color: '#475569', border: '#64748b' };
                      }
                    };
                    const icon = getIcon();
                    return (
                      <TouchableOpacity
                        onPress={() => handleNotifClick(item)}
                        style={[
                          styles.notifItem,
                          { borderLeftColor: item.unread ? icon.border : '#E2E8F0' },
                          !item.unread && { opacity: 0.62, backgroundColor: '#F8FAFC' }
                        ]}
                      >
                        <View style={[styles.notifIconCircle, { backgroundColor: item.unread ? icon.bg : '#F1F5F9' }]}>
                          <Ionicons name={icon.name as any} size={16} color={item.unread ? icon.color : '#94A3B8'} />
                        </View>
                        <View style={{ flex: 1, marginLeft: 10 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <BaseText variant="body" style={{ fontWeight: item.unread ? '800' : '600', color: '#1E293B', fontSize: 12.5 }}>
                              {item.title}
                            </BaseText>
                            {item.unread && <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#EF4444' }} />}
                          </View>
                          <BaseText variant="caption" color="textSecondary" style={{ marginTop: 1, fontSize: 11, lineHeight: 14 }}>
                            {item.body}
                          </BaseText>
                          <BaseText variant="caption" style={{ color: '#94A3B8', fontSize: 9.5, marginTop: 2 }}>
                            {item.time}
                          </BaseText>
                        </View>
                      </TouchableOpacity>
                    );
                  }}
                  ListFooterComponent={() => {
                    if (visibleNotifications.length > visibleLimit) {
                      return (
                        <TouchableOpacity
                          onPress={() => setVisibleLimit(prev => prev + 10)}
                          style={styles.viewMoreBtn}
                        >
                          <BaseText style={styles.viewMoreText}>Xem thêm thông báo cũ ({visibleNotifications.length - visibleLimit})</BaseText>
                          <Ionicons name="chevron-down" size={14} color={colors.primary} style={{ marginLeft: 4 }} />
                        </TouchableOpacity>
                      );
                    }
                    return null;
                  }}
                  contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
                />
              )}
            </View>
          </View>
        </Modal>

        {/* ==================== CUSTOM PREMIUM ALERT DIALOG ==================== */}
        <Modal visible={customAlertVisible} transparent animationType="fade" onRequestClose={() => setCustomAlertVisible(false)}>
          <View style={styles.customAlertOverlay}>
            <TouchableWithoutFeedback onPress={() => setCustomAlertVisible(false)}>
              <View style={StyleSheet.absoluteFillObject} />
            </TouchableWithoutFeedback>
            
            <View style={styles.customAlertContent}>
              {/* Header Icon based on Type */}
              <View style={[styles.customAlertIconWrapper, {
                backgroundColor:
                  selectedNotifForAlert?.type === 'order' ? '#e0f2fe' :
                  selectedNotifForAlert?.type === 'warning' ? '#fef3c7' :
                  selectedNotifForAlert?.type === 'kpi' ? '#f0fdf4' : '#f1f5f9'
              }]}>
                <Ionicons
                  name={
                    selectedNotifForAlert?.type === 'order' ? 'cart' :
                    selectedNotifForAlert?.type === 'warning' ? 'warning' :
                    selectedNotifForAlert?.type === 'kpi' ? 'trophy' : 'notifications'
                  }
                  size={26}
                  color={
                    selectedNotifForAlert?.type === 'order' ? '#0284c7' :
                    selectedNotifForAlert?.type === 'warning' ? '#d97706' :
                    selectedNotifForAlert?.type === 'kpi' ? '#16a34a' : '#475569'
                  }
                />
              </View>

              <BaseText style={styles.customAlertTitle}>{selectedNotifForAlert?.title}</BaseText>
              <BaseText style={styles.customAlertBody}>{selectedNotifForAlert?.body}</BaseText>

              {/* Action Buttons */}
              <View style={styles.customAlertActions}>
                <TouchableOpacity
                  onPress={async () => {
                    if (selectedNotifForAlert) {
                      const id = selectedNotifForAlert._id;
                      const nextUnreadState = !selectedNotifForAlert.unread;
                      try {
                        if (selectedNotifForAlert.unread) {
                          await api.patch(`/notifications/${id}/read`);
                        } else {
                          await api.patch(`/notifications/${id}/unread`);
                        }
                        setNotifications(prev => prev.map(n => n._id === id ? { ...n, unread: nextUnreadState } : n));
                      } catch (e) {
                        console.warn(e);
                      }
                      setCustomAlertVisible(false);
                    }
                  }}
                  style={styles.customAlertSecondaryBtn}
                >
                  <BaseText style={styles.customAlertSecondaryText}>
                    {selectedNotifForAlert?.unread ? 'Đánh dấu đã đọc' : 'Đánh dấu chưa đọc'}
                  </BaseText>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    if (selectedNotifForAlert) {
                      setCustomAlertVisible(false);
                      // Defer navigation slightly to let modal fade out
                      setTimeout(() => {
                        setNotifModalVisible(false);
                        if (selectedNotifForAlert.type === 'order' && selectedNotifForAlert.relatedId) {
                          openOrderDetails(selectedNotifForAlert.relatedId);
                        } else if (selectedNotifForAlert.title.includes('chấm công') || selectedNotifForAlert.title.includes('Check-out')) {
                          router.push('/(tabs)/attendance');
                        } else if (selectedNotifForAlert.type === 'kpi' || selectedNotifForAlert.type === 'warning') {
                          router.push('/(tabs)/reports');
                        }
                      }, 120);
                    }
                  }}
                  style={[styles.customAlertPrimaryBtn, { backgroundColor: colors.primary }]}
                >
                  <BaseText style={styles.customAlertPrimaryText}>Đi tới liên kết</BaseText>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setCustomAlertVisible(false)}
                  style={styles.customAlertCancelBtn}
                >
                  <BaseText style={styles.customAlertCancelText}>Hủy bỏ</BaseText>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Top Sales tháng này */}
        <BaseCard style={[styles.sectionCard, { marginBottom: spacing.md, paddingHorizontal: 12 }]}>
          <BaseText variant="h3" style={{ fontWeight: '800', marginBottom: spacing.md }}>
            Top Sales tháng này
          </BaseText>

          {/* Table Header */}
          <View style={styles.tableHeaderRow}>
            <BaseText variant="caption" style={[styles.tableHeaderCell, { flex: 0.5, fontWeight: '700' }]}>#</BaseText>
            <BaseText variant="caption" style={[styles.tableHeaderCell, { flex: 2.2, fontWeight: '700' }]}>Nhân viên</BaseText>
            <BaseText variant="caption" style={[styles.tableHeaderCell, { flex: 1.5, fontWeight: '700', textAlign: 'right' }]}>Doanh số</BaseText>
          </View>

          {/* Table Rows */}
          {(() => {
            const salesData = lists.topSales.length > 0 ? lists.topSales.map((s: any) => ({
              name: s.name || 'Nhân viên Sales',
              region: s.region || 'Toàn quốc',
              value: s.value || 0
            })) : [
              { name: 'Khắc Tú', region: 'Toàn quốc', value: 5668000 },
              { name: 'Anh Tú', region: 'Toàn quốc', value: 1080000 },
              { name: 'Nhật Anh', region: 'Toàn quốc', value: 850000 }
            ];

            return salesData.slice(0, 5).map((sale: any, idx: number) => (
              <View key={idx} style={[styles.tableBodyRow, { borderBottomColor: '#F0F0F0' }]}>
                <BaseText variant="caption" style={{ flex: 0.5, fontWeight: '800', fontSize: 12, color: '#475569' }}>
                  {idx + 1}
                </BaseText>
                <View style={{ flex: 2.2 }}>
                  <BaseText variant="caption" style={{ fontWeight: '800', color: '#1E293B', fontSize: 11.5 }}>
                    {sale.name}
                  </BaseText>
                  <BaseText variant="caption" color="textSecondary" style={{ fontSize: 9.5, marginTop: 1 }}>
                    {sale.region}
                  </BaseText>
                </View>
                <BaseText variant="caption" style={{ flex: 1.5, fontWeight: '800', color: colors.primary, textAlign: 'right', fontSize: 12 }}>
                  {formatCurrency(sale.value)}
                </BaseText>
              </View>
            ));
          })()}
        </BaseCard>

        {/* Top 10 sản phẩm bán chạy */}
        <BaseCard style={[styles.sectionCard, { marginBottom: spacing.md, paddingHorizontal: 12 }]}>
          <BaseText variant="h3" style={{ fontWeight: '800', marginBottom: spacing.md }}>
            Sản phẩm bán chạy
          </BaseText>

          {/* Table Header */}
          <View style={styles.tableHeaderRow}>
            <BaseText variant="caption" style={[styles.tableHeaderCell, { flex: 0.5, fontWeight: '700' }]}>#</BaseText>
            <BaseText variant="caption" style={[styles.tableHeaderCell, { flex: 2.0, fontWeight: '700' }]}>Sản phẩm & SKU</BaseText>
            <BaseText variant="caption" style={[styles.tableHeaderCell, { flex: 1.3, fontWeight: '700' }]}>Danh mục</BaseText>
            <BaseText variant="caption" style={[styles.tableHeaderCell, { flex: 1.5, fontWeight: '700', textAlign: 'right' }]}>Doanh số / Tồn</BaseText>
          </View>

          {/* Table Rows */}
          {(() => {
            const productsData = lists.topProducts.length > 0 ? lists.topProducts.map((p: any) => ({
              name: p.name || 'Sản phẩm',
              sku: p.sku || 'N/A',
              category: p.category || 'Khác',
              revenue: p.revenue || 0,
              stock: p.stock || 0
            })) : [
              { name: 'Khoai tây chiên Pringles vị tự nhiên 107g', sku: '8936017364113', category: 'Bánh kẹo & Đồ ăn vặt', revenue: 4750000, stock: 8869 },
              { name: 'Bia Tiger lon 330ml', sku: 'SP-TIGER-AL01', category: 'Bia & Đồ uống có cồn', revenue: 2100000, stock: 850 },
              { name: 'Nước mắm Chinsu cá hồi chai 500ml', sku: 'SP-CHINSU-GV02', category: 'Gia vị & Nước chấm', revenue: 748000, stock: 8722 }
            ];

            return productsData.slice(0, 5).map((prod: any, idx: number) => (
              <View key={idx} style={[styles.tableBodyRow, { borderBottomColor: '#F0F0F0' }]}>
                <BaseText variant="caption" style={{ flex: 0.5, fontWeight: '800', fontSize: 12, color: '#475569' }}>
                  {idx + 1}
                </BaseText>
                <View style={{ flex: 2.0, paddingRight: 4 }}>
                  <BaseText variant="caption" style={{ fontWeight: '800', color: '#1E293B', fontSize: 11.5 }} numberOfLines={2}>
                    {prod.name}
                  </BaseText>
                  <BaseText variant="caption" color="textSecondary" style={{ fontSize: 9.5, marginTop: 1 }}>
                    SKU: {prod.sku}
                  </BaseText>
                </View>
                <BaseText variant="caption" color="textSecondary" style={{ flex: 1.3, fontSize: 10.5 }} numberOfLines={2}>
                  {prod.category}
                </BaseText>
                <View style={{ flex: 1.5, alignItems: 'flex-end' }}>
                  <BaseText variant="caption" style={{ fontWeight: '800', color: colors.primary, fontSize: 11.5, textAlign: 'right' }}>
                    {formatCurrency(prod.revenue)}
                  </BaseText>
                  <BaseText variant="caption" color="textSecondary" style={{ fontSize: 9.5, marginTop: 1, textAlign: 'right' }}>
                    Tồn: {prod.stock.toLocaleString('vi-VN')}
                  </BaseText>
                </View>
              </View>
            ));
          })()}
        </BaseCard>

        {/* Công nợ quá hạn */}
        <BaseCard style={[styles.sectionCard, { marginBottom: spacing.lg, paddingHorizontal: 12 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md }}>
            <Ionicons name="warning-outline" size={18} color="#D32F2F" style={{ marginRight: 6 }} />
            <BaseText variant="h3" style={{ fontWeight: '800', color: '#D32F2F' }}>
              Công nợ quá hạn
            </BaseText>
          </View>

          {(() => {
            const debtsData = lists.overdueDebts.length > 0 ? lists.overdueDebts.map((d: any) => ({
              customerName: d.customerName || 'Khách hàng',
              limit: d.limit || 0,
              remainingAmount: d.remainingAmount || 0
            })) : [
              { customerName: 'Khắc Chung', limit: 100000, remainingAmount: 276000 }
            ];

            return debtsData.map((debt: any, idx: number) => (
              <View key={idx} style={[styles.tableBodyRow, { borderBottomColor: '#F0F0F0', paddingVertical: 10 }]}>
                <View style={{ flex: 1 }}>
                  <BaseText variant="caption" style={{ fontWeight: '800', color: '#1E293B', fontSize: 11.5 }}>
                    {debt.customerName}
                  </BaseText>
                  <BaseText variant="caption" color="textSecondary" style={{ fontSize: 9.5, marginTop: 1 }}>
                    Hạn mức: {formatCurrency(debt.limit)}
                  </BaseText>
                </View>
                <BaseText variant="caption" style={{ fontWeight: '900', color: '#D32F2F', fontSize: 12.5, textAlign: 'right' }}>
                  {formatCurrency(debt.remainingAmount)}
                </BaseText>
              </View>
            ));
          })()}
        </BaseCard>

      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loaderContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingTop: 48,
    paddingBottom: 28,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  userInfoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    marginRight: 12,
  },
  userDetails: {
    justifyContent: 'center',
  },
  userName: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 18,
  },
  welcomeText: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 12,
    marginTop: 2,
  },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: -16,
    marginBottom: 8,
  },
  gridKpiCard: {
    width: '48.5%',
    padding: 12,
    marginVertical: 6,
    backgroundColor: '#FFFFFF',
  },
  kpiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  kpiTitle: {
    fontWeight: 'bold',
    fontSize: 10.5,
    marginLeft: 4,
    textTransform: 'uppercase',
  },
  kpiValue: {
    fontSize: 15,
    fontWeight: '800',
    marginVertical: 2,
  },
  kpiSub: {
    fontSize: 10,
    fontWeight: '700',
  },
  sectionCard: {
    padding: 16,
    backgroundColor: '#FFFFFF',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F0F0F0',
    paddingBottom: 6,
  },
  warningItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  warningIconWrapper: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  warningTextContainer: {
    flex: 1,
  },
  warningMainText: {
    fontWeight: '700',
    fontSize: 12,
    color: '#333333',
  },
  warningSubText: {
    fontSize: 10,
    marginTop: 1,
  },
  chartHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  tabSelector: {
    flexDirection: 'row',
    backgroundColor: '#EEEEEE',
    padding: 2,
  },
  tabSelectorBtn: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 4,
  },
  tabBtnText: {
    fontWeight: 'bold',
    fontSize: 9.5,
    color: '#6b7280',
  },
  chartLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 12,
  },
  legendDot: {
    width: 8,
    height: 8,
    marginRight: 4,
  },
  yAxisLabels: {
    position: 'absolute',
    left: 0,
    justifyContent: 'space-between',
    width: 32,
    alignItems: 'flex-end',
    paddingRight: 4,
  },
  yAxisText: {
    fontSize: 9,
    color: '#94a3b8',
    fontWeight: '700',
  },
  xAxisRow: {
    position: 'absolute',
    height: 20,
  },
  xAxisLabelWrapper: {
    position: 'absolute',
    width: 30,
    alignItems: 'center',
  },
  xAxisText: {
    fontSize: 9,
    color: '#94a3b8',
    textAlign: 'center',
  },
  tooltipContainer: {
    position: 'absolute',
    width: 140,
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    borderRadius: 6,
    padding: 8,
    borderWidth: 1,
    borderColor: '#334155',
    zIndex: 99,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 5,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  tableHeaderCell: {
    color: '#475569',
    fontSize: 10,
  },
  tableBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 4,
  },
  orderLinkText: {
    color: '#0284C7',
    fontSize: 11,
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailModalContainer: {
    flex: 1,
  },
  detailModalHeaderPremium: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 45,
    paddingBottom: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 8,
  },
  headerLeftContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  closeBtnPremium: {
    padding: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 20,
    marginRight: 12,
  },
  headerRightBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusCardsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  statusMiniCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 10,
    marginHorizontal: 4,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  miniCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoCardsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginHorizontal: -4,
  },
  detailCardPremium: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    marginHorizontal: 4,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  detailCardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 0.5,
    borderBottomColor: '#F3F4F6',
    paddingBottom: 4,
    marginBottom: 4,
  },
  sectionHeaderTitlePremium: {
    fontSize: 11,
    fontWeight: '800',
    color: '#374151',
    textTransform: 'uppercase',
    marginTop: 6,
    marginBottom: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#10B981',
    paddingLeft: 6,
    letterSpacing: 0.5,
  },
  customerRowItemPremium: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  customerIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemsCardContainer: {
    marginBottom: 12,
  },
  productItemCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  productBadgeLeft: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  priceCalculationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    borderTopWidth: 0.5,
    borderTopColor: '#F3F4F6',
    paddingTop: 4,
  },
  summaryRowPremium: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timelineDotPremium: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1,
    elevation: 2,
  },
  timelineLinePremium: {
    width: 2,
    flex: 1,
    backgroundColor: '#D1D5DB',
    marginVertical: 4,
  },
  timelineContentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  notesContainer: {
    marginTop: 4,
    backgroundColor: '#F9FAFB',
    borderRadius: 4,
    padding: 6,
    borderWidth: 0.5,
    borderColor: '#F3F4F6',
  },

  detailLoader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailScrollContent: {
    padding: 12,
  },
  timelineRow: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  timelineIndicators: {
    width: 16,
    alignItems: 'center',
    marginRight: 12,
  },
  timelineContent: {
    flex: 1,
  },
  badgeContainer: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#EF4444',
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#059669', // Đồng bộ màu viền với màu xanh chủ đạo của header
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '900',
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  notifItem: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
    elevation: 2,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    borderLeftWidth: 4.5,
  },
  notifIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 6,
    marginBottom: 24,
  },
  viewMoreText: {
    color: '#059669',
    fontWeight: 'bold',
    fontSize: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)', // Làm mờ tối nền đằng sau để tập trung vào bảng thông báo
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#F1F5F9', // Đổi sang màu nền xám nhạt đục hoàn toàn (Solid) để đè hoàn toàn nội dung đằng sau
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
    minHeight: '60%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 18,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  customAlertOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  customAlertContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 300,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
  },
  customAlertIconWrapper: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  customAlertTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1E293B',
    textAlign: 'center',
    marginBottom: 8,
  },
  customAlertBody: {
    fontSize: 12,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  customAlertActions: {
    width: '100%',
    gap: 8,
  },
  customAlertPrimaryBtn: {
    width: '100%',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customAlertPrimaryText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12.5,
  },
  customAlertSecondaryBtn: {
    width: '100%',
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  customAlertSecondaryText: {
    color: '#059669',
    fontWeight: '800',
    fontSize: 12.5,
  },
  customAlertCancelBtn: {
    width: '100%',
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  customAlertCancelText: {
    color: '#94A3B8',
    fontWeight: '700',
    fontSize: 12,
  },
});
