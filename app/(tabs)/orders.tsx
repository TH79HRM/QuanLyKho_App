import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Modal,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import ImageZoomModal from '../../components/ui/ImageZoomModal';
import BaseText from '../../components/ui/BaseText';
import BaseCard from '../../components/ui/BaseCard';
import NoPermissionGuard from '../../components/ui/NoPermissionGuard';
import { useAppPermissions } from '../../hooks/useAppPermissions';
import { useTheme } from '../../hooks/useTheme';
import api from '../../services/api';
import { API_URL } from '../../src/config/env';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const getProductImageUrl = (imagePath: string) => {
  if (!imagePath) return '';
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://') || imagePath.startsWith('data:')) {
    return imagePath;
  }
  const cleanBase = API_URL.replace(/\/api\/?$/, '');
  let cleanPath = imagePath;
  if (cleanPath.startsWith('public/')) {
    cleanPath = cleanPath.substring(7);
  }
  if (!cleanPath.includes('/')) {
    cleanPath = `/uploads/images/${cleanPath}`;
  } else {
    cleanPath = cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`;
  }
  return `${cleanBase}${cleanPath}`;
};

interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  finalAmount: number;
  status: string;
  createdAt: string;
  paymentStatus?: string;
}

const mockOrders: Order[] = [
  { id: '1', orderNumber: 'DH-2026-001', customerName: 'Đại lý Minh Phong (Mock)', finalAmount: 8500000, status: 'PENDING', createdAt: '2026-07-15' },
  { id: '2', orderNumber: 'DH-2026-002', customerName: 'Cửa hàng tạp hóa Lan Vy (Mock)', finalAmount: 3200000, status: 'SHIPPING', createdAt: '2026-07-14' },
  { id: '3', orderNumber: 'DH-2026-003', customerName: 'NPP An Bình (Mock)', finalAmount: 18450000, status: 'COMPLETED', createdAt: '2026-07-13' },
];

export default function OrdersScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, spacing, borderRadius } = useTheme();
  const insets = useSafeAreaInsets();
  const { hasPermission, loadingPermissions } = useAppPermissions();


  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Details Modal States
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<any>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [itemPage, setItemPage] = useState(1);
  const itemsPerPage = 10;

  // Zoom Modal States
  const [zoomModalVisible, setZoomModalVisible] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [zoomTitle, setZoomTitle] = useState<string>('');

  // Payment Form States
  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [paymentAmountStr, setPaymentAmountStr] = useState('0');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);

  // Currency & Parsing helpers
  const parseVndStr = (str: string) => parseInt(str.replace(/\./g, ''), 10) || 0;
  const formatVndInput = (str: string) => {
    const digits = str.replace(/[^0-9]/g, '');
    const num = parseInt(digits, 10) || 0;
    return num === 0 ? '0' : num.toLocaleString('vi-VN');
  };
  const formatCurrency = (val: number) => (val || 0).toLocaleString('vi-VN') + ' đ';

  // Open order detail
  const viewOrderDetails = async (orderId: string) => {
    setDetailsLoading(true);
    setDetailVisible(true);
    setItemPage(1); // Reset items page when viewing a new order
    try {
      const res = await api.get(`/orders/${orderId}`);
      if (res.data?.status === 'success') {
        setSelectedOrderDetails(res.data.data.order);
      }
    } catch (e) {
      console.warn('Lỗi tải chi tiết đơn hàng:', e);
    } finally {
      setDetailsLoading(false);
    }
  };

  // Cancel order handler
  const handleCancelOrder = async () => {
    if (!selectedOrderDetails) return;
    Alert.alert(
      'Xác nhận hủy',
      'Bạn có chắc chắn muốn hủy đơn hàng này không?',
      [
        { text: 'Quay lại', style: 'cancel' },
        {
          text: 'Hủy đơn',
          style: 'destructive',
          onPress: async () => {
            try {
              const orderId = selectedOrderDetails._id || selectedOrderDetails.id;
              const res = await api.put(`/orders/${orderId}/cancel`);
              if (res.data?.status === 'success') {
                Toast.show({
                  type: 'success',
                  text1: 'Thành công',
                  text2: 'Đơn hàng đã được hủy.'
                });
                viewOrderDetails(orderId);
                fetchOrders(page);
                fetchStats();
              }
            } catch (e: any) {
              Alert.alert('Lỗi', e.response?.data?.message || 'Không thể hủy đơn hàng.');
            }
          }
        }
      ]
    );
  };

  // Complete order handler
  const handleCompleteOrder = async () => {
    if (!selectedOrderDetails) return;
    Alert.alert(
      'Xác nhận hoàn thành',
      'Bạn có chắc chắn muốn hoàn thành đơn hàng này và xuất kho thực tế không?',
      [
        { text: 'Quay lại', style: 'cancel' },
        {
          text: 'Hoàn thành',
          onPress: async () => {
            try {
              const orderId = selectedOrderDetails._id || selectedOrderDetails.id;
              const res = await api.put(`/orders/${orderId}/complete`);
              if (res.data?.status === 'success') {
                Toast.show({
                  type: 'success',
                  text1: 'Thành công',
                  text2: 'Đơn hàng đã hoàn thành xuất kho!'
                });
                viewOrderDetails(orderId);
                fetchOrders(page);
                fetchStats();
              }
            } catch (e: any) {
              Alert.alert('Lỗi', e.response?.data?.message || 'Không thể hoàn thành đơn hàng.');
            }
          }
        }
      ]
    );
  };

  // Payment update actions
  const handleOpenPaymentUpdate = () => {
    if (!selectedOrderDetails) return;
    const remainingDebt = Math.max(0, (selectedOrderDetails.finalAmount || 0) - (selectedOrderDetails.paidAmount || 0));
    setPaymentAmountStr(remainingDebt.toLocaleString('vi-VN'));
    setPaymentNotes('');
    setPaymentModalVisible(true);
  };

  const handleSavePaymentUpdate = async () => {
    if (!selectedOrderDetails) return;
    const additionalAmount = parseVndStr(paymentAmountStr);
    const remainingDebt = Math.max(0, (selectedOrderDetails.finalAmount || 0) - (selectedOrderDetails.paidAmount || 0));

    if (additionalAmount <= 0) {
      Alert.alert('Lỗi', 'Số tiền thanh toán phải lớn hơn 0đ.');
      return;
    }

    if (additionalAmount > remainingDebt) {
      Alert.alert('Lỗi', `Số tiền thanh toán vượt quá số nợ hiện tại (${remainingDebt.toLocaleString()} đ).`);
      return;
    }

    setPaymentSubmitting(true);
    try {
      const orderId = selectedOrderDetails._id || selectedOrderDetails.id;
      const newPaidAmount = (selectedOrderDetails.paidAmount || 0) + additionalAmount;
      const res = await api.put(`/orders/${orderId}`, {
        paidAmount: newPaidAmount,
        paymentThisTime: additionalAmount,
        notes: paymentNotes.trim()
      });

      if (res.data?.status === 'success') {
        Toast.show({
          type: 'success',
          text1: 'Thành công',
          text2: 'Cập nhật thanh toán thành công!'
        });
        setPaymentModalVisible(false);
        viewOrderDetails(orderId);
        fetchOrders(page);
        fetchStats();
      }
    } catch (e: any) {
      Alert.alert('Lỗi', e.response?.data?.message || 'Không thể cập nhật thanh toán.');
    } finally {
      setPaymentSubmitting(false);
    }
  };

  // Pagination & Filter States
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const totalPages = Math.max(1, Math.ceil(total / 10));
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL'); // 'ALL', 'PENDING', 'SHIPPING', 'COMPLETED', 'CANCELLED'

  // Server stats state
  const [statsCount, setStatsCount] = useState({
    all: 0,
    pending: 0,
    shipping: 0,
    completed: 0,
    cancelled: 0,
  });

  // Debounce search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 400);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const fetchStats = async () => {
    try {
      const res = await api.get('/orders/stats');
      if (res.data?.status === 'success') {
        const d = res.data.data;
        setStatsCount({
          all: d.total || 0,
          pending: d.pending || 0,
          shipping: d.shipping || 0,
          completed: d.completed || 0,
          cancelled: d.cancelled || 0,
        });
      }
    } catch (e) {
      console.warn('Lỗi tải thống kê số lượng đơn:', e);
    }
  };

  const fetchOrders = async (pageNum: number) => {
    setLoading(true);
    try {
      const response = await api.get('/orders', {
        params: {
          page: pageNum,
          limit: 10,
          search: debouncedSearch,
          status: selectedStatus,
        },
      });

      const backendData = response.data?.data?.orders || [];

      const formatDate = (isoStr: string) => {
        if (!isoStr) return 'N/A';
        const date = new Date(isoStr);
        if (isNaN(date.getTime())) return 'N/A';
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        return `${day}/${month}/${year}`;
      };

      const mapped = backendData.map((o: any) => ({
        id: o._id,
        orderNumber: o.orderCode || `DH-${o._id.substring(18)}`,
        customerName: o.customerId?.name || 'Khách vãng lai',
        finalAmount: o.finalAmount || 0,
        status: o.status || 'PENDING',
        paymentStatus: o.paymentStatus || 'UNPAID',
        createdAt: formatDate(o.createdAt),
      }));

      setOrders(mapped);
      setTotal(response.data?.total || mapped.length);
      setPage(pageNum);
    } catch (e) {
      console.warn('Failed to fetch orders, using mock data:', e);
      setOrders(mockOrders);
      setTotal(mockOrders.length);
      setPage(1);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchOrders(1);
      fetchStats();
    }, [debouncedSearch, selectedStatus])
  );

  const onRefresh = () => {
    setRefreshing(true);
    Promise.all([fetchOrders(1), fetchStats()]).then(() => setRefreshing(false));
  };

  // Helper colors for status
  const getStatusColor = (status: string) => {
    switch (status.toUpperCase()) {
      case 'COMPLETED':
        return {
          bg: '#e8f5e9',
          text: '#2e7d32',
          border: '#a5d6a7',
        };
      case 'SHIPPING':
        return {
          bg: '#fff3e0',
          text: '#ef6c00',
          border: '#ffe0b2',
        };
      case 'PENDING':
        return {
          bg: '#e8f4fd',
          text: '#1565c0',
          border: '#bbdefb',
        };
      case 'APPROVED':
        return {
          bg: '#e0f7fa',
          text: '#00838f',
          border: '#b2ebf2',
        };
      case 'CANCELLED':
        return {
          bg: '#ffebee',
          text: '#c62828',
          border: '#ffcdd2',
        };
      default:
        return {
          bg: '#f5f5f5',
          text: '#616161',
          border: '#e0e0e0',
        };
    }
  };

  const renderItem = ({ item }: { item: Order }) => {
    const themeColor = getStatusColor(item.status);
    let statusLabel = item.status;
    switch (item.status.toUpperCase()) {
      case 'PENDING':
        statusLabel = 'Chờ duyệt';
        break;
      case 'APPROVED':
        statusLabel = 'Đã duyệt';
        break;
      case 'SHIPPING':
        statusLabel = 'Đang giao';
        break;
      case 'COMPLETED':
        statusLabel = 'Hoàn thành';
        break;
      case 'CANCELLED':
        statusLabel = 'Đã hủy';
        break;
    }

    return (
      <TouchableOpacity onPress={() => viewOrderDetails(item.id)} activeOpacity={0.8}>
        <BaseCard
          style={[
            styles.card,
            {
              marginBottom: spacing.sm,
              borderLeftColor: themeColor.text,
            },
          ]}
        >
          {/* Row 1: Code and Date */}
          <View style={styles.cardHeader}>
            <BaseText variant="body" style={styles.orderCode}>
              {item.orderNumber}
            </BaseText>
            <BaseText variant="caption" color="textSecondary">
              {item.createdAt}
            </BaseText>
          </View>

          {/* Row 2: Customer Name */}
          <View style={styles.customerRow}>
            <BaseText variant="body" style={styles.customerName} numberOfLines={1}>
              {item.customerName}
            </BaseText>
          </View>

          {/* Row 3: Status Badge & Amount */}
          <View style={styles.cardFooter}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: themeColor.bg,
                    borderColor: themeColor.border,
                    borderRadius: borderRadius.sm,
                  },
                ]}
              >
                <BaseText variant="caption" style={{ color: themeColor.text, fontWeight: 'bold', fontSize: 11 }}>
                  {statusLabel}
                </BaseText>
              </View>
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: item.paymentStatus === 'PAID' ? '#e8f5e9' : item.paymentStatus === 'PARTIALLY_PAID' ? '#fff3e0' : '#ffebee',
                    borderColor: item.paymentStatus === 'PAID' ? '#a5d6a7' : item.paymentStatus === 'PARTIALLY_PAID' ? '#ffe0b2' : '#ffcdd2',
                    borderRadius: borderRadius.sm,
                    marginLeft: spacing.xs,
                  },
                ]}
              >
                <BaseText
                  variant="caption"
                  style={{
                    color: item.paymentStatus === 'PAID' ? '#2e7d32' : item.paymentStatus === 'PARTIALLY_PAID' ? '#ef6c00' : '#c62828',
                    fontWeight: 'bold',
                    fontSize: 11,
                  }}
                >
                  {item.paymentStatus === 'PAID' ? 'Đã trả' : item.paymentStatus === 'PARTIALLY_PAID' ? 'Trả một phần' : 'Chưa trả'}
                </BaseText>
              </View>
            </View>
            <BaseText variant="body" style={[styles.amountText, { color: colors.error }]}>
              {item.finalAmount.toLocaleString()} đ
            </BaseText>
          </View>
        </BaseCard>
      </TouchableOpacity>
    );
  };

  if (!loadingPermissions && !hasPermission('order:view_list')) {
    return (
      <NoPermissionGuard
        title="Quản lý Đơn hàng"
        message="Tài khoản của bạn không được cấp quyền xem danh sách đơn hàng."
      />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: '#f8fafc' }]}>
      {/* Curved Dome Header Bar */}
      <View style={[styles.headerBar, { backgroundColor: colors.primary, paddingTop: Math.max(insets.top, 12), paddingBottom: 14 }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.replace('/(tabs)/home')} style={styles.navBtn}>
            <Ionicons name="home-outline" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <BaseText variant="h2" style={styles.headerTitle}>
            Danh sách đơn hàng
          </BaseText>
          <TouchableOpacity onPress={() => { fetchOrders(1); fetchStats(); }} style={styles.navBtn}>
            <Ionicons name="refresh-outline" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Slimmer Search Input bar */}
      <View style={styles.searchBar}>
        <Ionicons name="search" size={16} color="#94a3b8" style={{ marginRight: 6 }} />
        <TextInput
          placeholder="Tìm kiếm mã đơn, khách hàng..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          style={styles.searchInput}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={16} color="#94a3b8" />
          </TouchableOpacity>
        )}
      </View>

      {/* Capsule Pill Status Tabs */}
      <View style={{ height: 38, marginBottom: spacing.xs }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: spacing.md, alignItems: 'center' }}
        >
          <TouchableOpacity
            onPress={() => setSelectedStatus('ALL')}
            style={[
              styles.statusTab,
              selectedStatus === 'ALL' && { backgroundColor: colors.primary, borderColor: colors.primary },
              { borderRadius: 20 },
            ]}
          >
            <BaseText
              variant="body"
              style={{ color: selectedStatus === 'ALL' ? '#fff' : '#64748b', fontWeight: 'bold', fontSize: 13 }}
            >
              Tất cả ({statsCount.all})
            </BaseText>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setSelectedStatus('PENDING')}
            style={[
              styles.statusTab,
              selectedStatus === 'PENDING' && { backgroundColor: '#1565c0', borderColor: '#1565c0' },
              { borderRadius: 20, marginLeft: spacing.xs },
            ]}
          >
            <BaseText
              variant="body"
              style={{ color: selectedStatus === 'PENDING' ? '#fff' : '#64748b', fontWeight: 'bold', fontSize: 13 }}
            >
              Chờ duyệt ({statsCount.pending})
            </BaseText>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setSelectedStatus('SHIPPING')}
            style={[
              styles.statusTab,
              selectedStatus === 'SHIPPING' && { backgroundColor: '#ef6c00', borderColor: '#ef6c00' },
              { borderRadius: 20, marginLeft: spacing.xs },
            ]}
          >
            <BaseText
              variant="body"
              style={{ color: selectedStatus === 'SHIPPING' ? '#fff' : '#64748b', fontWeight: 'bold', fontSize: 13 }}
            >
              Đang giao ({statsCount.shipping})
            </BaseText>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setSelectedStatus('COMPLETED')}
            style={[
              styles.statusTab,
              selectedStatus === 'COMPLETED' && { backgroundColor: '#2e7d32', borderColor: '#2e7d32' },
              { borderRadius: 20, marginLeft: spacing.xs },
            ]}
          >
            <BaseText
              variant="body"
              style={{ color: selectedStatus === 'COMPLETED' ? '#fff' : '#64748b', fontWeight: 'bold', fontSize: 13 }}
            >
              Hoàn thành ({statsCount.completed})
            </BaseText>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setSelectedStatus('CANCELLED')}
            style={[
              styles.statusTab,
              selectedStatus === 'CANCELLED' && { backgroundColor: '#c62828', borderColor: '#c62828' },
              { borderRadius: 20, marginLeft: spacing.xs },
            ]}
          >
            <BaseText
              variant="body"
              style={{ color: selectedStatus === 'CANCELLED' ? '#fff' : '#64748b', fontWeight: 'bold', fontSize: 13 }}
            >
              Đã hủy ({statsCount.cancelled || 0})
            </BaseText>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Main List */}
      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : orders.length === 0 ? (
        <View style={styles.loader}>
          <Ionicons name="document-text-outline" size={40} color="#cbd5e1" style={{ marginBottom: 8 }} />
          <BaseText variant="body" color="textSecondary">
            Không tìm thấy đơn hàng nào
          </BaseText>
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm, paddingBottom: 80 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
          }
        />
      )}

      {/* Numbered Pagination Control Bar */}
      {orders.length > 0 && (
        <View style={[styles.paginationRow, { borderTopColor: colors.border }]}>
          <TouchableOpacity
            disabled={page === 1}
            onPress={() => fetchOrders(page - 1)}
            style={[styles.pageBtn, page === 1 && styles.pageBtnDisabled, { borderRadius: borderRadius.sm }]}
          >
            <Ionicons name="chevron-back" size={16} color={page === 1 ? '#cbd5e1' : colors.primary} />
            <BaseText variant="body" style={[styles.pageBtnText, { color: page === 1 ? '#cbd5e1' : colors.primary }]}>
              Trang trước
            </BaseText>
          </TouchableOpacity>

          <BaseText variant="body" style={styles.pageInfoText}>
            Trang {page} / {totalPages}
          </BaseText>

          <TouchableOpacity
            disabled={page === totalPages}
            onPress={() => fetchOrders(page + 1)}
            style={[styles.pageBtn, page === totalPages && styles.pageBtnDisabled, { borderRadius: borderRadius.sm }]}
          >
            <BaseText variant="body" style={[styles.pageBtnText, { color: page === totalPages ? '#cbd5e1' : colors.primary }]}>
              Trang sau
            </BaseText>
            <Ionicons name="chevron-forward" size={16} color={page === totalPages ? '#cbd5e1' : colors.primary} />
          </TouchableOpacity>
        </View>
      )}

      {/* Floating Action Button */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.primary }]}
        onPress={() => router.push('/create-order')}
        activeOpacity={0.85}
      >
        <Ionicons name="add" size={22} color="#fff" />
      </TouchableOpacity>

      {/* Full-screen Detailed Order View Modal */}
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
            <ScrollView contentContainerStyle={[styles.detailScrollContent, { paddingBottom: 24 + insets.bottom }]} showsVerticalScrollIndicator={false}>

              {/* Status and Payment Badge Cards */}
              <View style={styles.statusCardsRow}>
                <View style={[styles.statusMiniCard, { borderLeftColor: getStatusColor(selectedOrderDetails.status).text }]}>
                  <View style={styles.miniCardHeader}>
                    <Ionicons name="information-circle-outline" size={15} color={getStatusColor(selectedOrderDetails.status).text} />
                    <BaseText variant="caption" style={{ marginLeft: 4, fontWeight: 'bold', color: '#64748B', fontSize: 9.5 }}>TRẠNG THÁI</BaseText>
                  </View>
                  <BaseText variant="body" style={{ fontWeight: '800', color: getStatusColor(selectedOrderDetails.status).text, marginTop: 4, fontSize: 13.5 }}>
                    {selectedOrderDetails.status === 'PENDING' ? 'Chờ duyệt' : selectedOrderDetails.status === 'APPROVED' ? 'Đã duyệt' : selectedOrderDetails.status === 'COMPLETED' ? 'Hoàn thành' : selectedOrderDetails.status === 'CANCELLED' ? 'Đã hủy' : selectedOrderDetails.status}
                  </BaseText>
                </View>

                <View style={[styles.statusMiniCard, { borderLeftColor: selectedOrderDetails.paymentStatus === 'PAID' ? '#10B981' : '#EF4444' }]}>
                  <View style={styles.miniCardHeader}>
                    <Ionicons name="wallet-outline" size={15} color={selectedOrderDetails.paymentStatus === 'PAID' ? '#10B981' : '#EF4444'} />
                    <BaseText variant="caption" style={{ marginLeft: 4, fontWeight: 'bold', color: '#64748B', fontSize: 9.5 }}>THANH TOÁN</BaseText>
                  </View>
                  <BaseText variant="body" style={{ fontWeight: '800', color: selectedOrderDetails.paymentStatus === 'PAID' ? '#10B981' : '#EF4444', marginTop: 4, fontSize: 13.5 }}>
                    {selectedOrderDetails.paymentStatus === 'PAID' ? 'Đã trả' : selectedOrderDetails.paymentStatus === 'PARTIALLY_PAID' ? 'Trả một phần' : 'Chưa trả'}
                  </BaseText>
                </View>
              </View>

              {/* Warehouse & Creator Cards */}
              <BaseCard style={styles.detailCardPremium}>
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

              <BaseCard style={styles.detailCardPremium}>
                <View style={styles.detailCardHeaderRow}>
                  <Ionicons name="person-outline" size={14} color={colors.primary} />
                  <BaseText variant="caption" style={{ fontWeight: 'bold', marginLeft: 4, color: colors.primary, fontSize: 9.5 }}>NGƯỜI TẠO ĐƠN</BaseText>
                </View>
                <BaseText variant="body" style={{ fontWeight: '800', fontSize: 12.5, marginTop: 4, color: '#1E293B' }}>
                  {selectedOrderDetails.salesId?.fullName || 'Anh Tú'}
                </BaseText>
                <BaseText variant="caption" color="textSecondary" style={{ marginTop: 1, fontSize: 10 }}>
                  Email: {selectedOrderDetails.salesId?.email || 'N/A'} • Phone: {selectedOrderDetails.salesId?.phone || 'Chưa có'}
                </BaseText>
              </BaseCard>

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
                {selectedOrderDetails.items?.slice((itemPage - 1) * itemsPerPage, itemPage * itemsPerPage).map((item: any, index: number) => {
                  const price = item.price || 0;
                  const qty = item.quantityOrdered || item.quantity || 0;
                  const discount = item.discount || item.discountAmount || 0;
                  const subtotal = item.totalAmount || item.subtotal || (price * qty - discount);

                  const images = item.productId?.images || [];
                  const imageUrl = images.length > 0 ? getProductImageUrl(images[0]) : '';

                  return (
                    <View key={index} style={[styles.productItemCard, { borderLeftColor: colors.primary }]}>
                      <View style={styles.productBadgeLeft}>
                        {imageUrl ? (
                          <TouchableOpacity
                            activeOpacity={0.8}
                            style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}
                            onPress={() => {
                              setZoomImageUrl(imageUrl);
                              setZoomTitle(item.productId?.name || 'Ảnh sản phẩm');
                              setZoomModalVisible(true);
                            }}
                          >
                            <Image
                              source={{ uri: imageUrl }}
                              style={styles.productImageStyle}
                              resizeMode="cover"
                            />
                          </TouchableOpacity>
                        ) : (
                          <Ionicons name="cube-outline" size={18} color={colors.primary} />
                        )}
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

                {/* Items Pagination Controls */}
                {selectedOrderDetails.items?.length > itemsPerPage && (
                  <View style={styles.itemPaginationRow}>
                    <TouchableOpacity
                      disabled={itemPage === 1}
                      onPress={() => setItemPage(itemPage - 1)}
                      style={[styles.itemPageBtn, itemPage === 1 && styles.itemPageBtnDisabled, { borderRadius: borderRadius.sm }]}
                    >
                      <Ionicons name="chevron-back" size={14} color={itemPage === 1 ? '#cbd5e1' : colors.primary} />
                    </TouchableOpacity>

                    <BaseText variant="body" style={styles.itemPageInfoText}>
                      Trang {itemPage} / {Math.ceil(selectedOrderDetails.items.length / itemsPerPage)}
                    </BaseText>

                    <TouchableOpacity
                      disabled={itemPage === Math.ceil(selectedOrderDetails.items.length / itemsPerPage)}
                      onPress={() => setItemPage(itemPage + 1)}
                      style={[styles.itemPageBtn, itemPage === Math.ceil(selectedOrderDetails.items.length / itemsPerPage) && styles.itemPageBtnDisabled, { borderRadius: borderRadius.sm }]}
                    >
                      <Ionicons name="chevron-forward" size={14} color={itemPage === Math.ceil(selectedOrderDetails.items.length / itemsPerPage) ? '#cbd5e1' : colors.primary} />
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* Financial Summary Card */}
              <BaseCard style={[styles.detailCardPremium, { marginTop: 4, backgroundColor: '#FFFFFF' }]}>
                <View style={styles.summaryRowPremium}>
                  <BaseText variant="caption" style={{ color: '#64748B', fontWeight: 'bold', fontSize: 10 }}>TỔNG TIỀN HÀNG</BaseText>
                  <BaseText variant="body" style={{ fontWeight: '700', color: '#334155' }}>{formatCurrency(selectedOrderDetails.totalAmount)}</BaseText>
                </View>
                <View style={[styles.summaryRowPremium, { marginTop: 8 }]}>
                  <BaseText variant="caption" style={{ color: '#64748B', fontWeight: 'bold', fontSize: 10 }}>CHIẾT KHẤU ĐƠN</BaseText>
                  <BaseText variant="body" style={{ fontWeight: '700', color: '#991B1B' }}>-{formatCurrency(selectedOrderDetails.discountAmount)}</BaseText>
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
                  <BaseText variant="body" style={{ fontWeight: '800', color: '#991B1B', fontSize: 12.5 }}>NỢ GHI NHẬN</BaseText>
                  <BaseText variant="body" style={{ fontWeight: '900', color: '#991B1B', fontSize: 14 }}>
                    {formatCurrency(Math.max(0, (selectedOrderDetails.finalAmount || 0) - (selectedOrderDetails.paidAmount || 0)))}
                  </BaseText>
                </View>
              </BaseCard>

              {/* Real-time Tracking logs Timeline Card */}
              <BaseText variant="h3" style={styles.sectionHeaderTitlePremium}>
                Lịch sử xử lý đơn (Realtime Tracking)
              </BaseText>
              <BaseCard style={[styles.detailCardPremium, { marginBottom: 16 }]}>
                {selectedOrderDetails.trackingLogs && selectedOrderDetails.trackingLogs.length > 0 ? (
                  selectedOrderDetails.trackingLogs.map((log: any, index: number) => {
                    const logDate = log.updatedAt ? new Date(log.updatedAt) : log.createdAt ? new Date(log.createdAt) : new Date();
                    const hours = String(logDate.getHours()).padStart(2, '0');
                    const minutes = String(logDate.getMinutes()).padStart(2, '0');
                    const day = String(logDate.getDate()).padStart(2, '0');
                    const month = String(logDate.getMonth() + 1).padStart(2, '0');
                    const year = logDate.getFullYear();

                    const logTime = `${hours}:${minutes}`;
                    const logDay = `${day}/${month}/${year}`;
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
                              {log.status === 'PENDING' ? 'Chờ duyệt xuất kho' : log.status === 'APPROVED' ? 'Đã duyệt đơn' : log.status === 'SHIPPING' ? 'Đang giao' : log.status === 'COMPLETED' ? 'Hoàn thành' : log.status === 'CANCELLED' ? 'Đã hủy' : log.status}
                            </BaseText>
                            <BaseText variant="caption" style={{ color: '#94A3B8', fontSize: 9.5 }}>
                              {logTime} {logDay}
                            </BaseText>
                          </View>
                          <BaseText variant="caption" color="textSecondary" style={{ marginTop: 1 }}>
                            Người thực hiện: <BaseText variant="caption" style={{ fontWeight: 'bold' }}>{log.updatedBy?.fullName || log.updatedBy?.username || 'Hệ thống'}</BaseText>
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

              {/* Action Buttons Row */}
              <View style={styles.detailActionButtonsRow}>
                {selectedOrderDetails.status === 'PENDING' && (
                  <TouchableOpacity
                    onPress={handleCancelOrder}
                    style={[styles.detailBtnPremium, styles.btnDanger, { marginRight: 8, borderRadius: borderRadius.sm }]}
                  >
                    <Ionicons name="close-circle-outline" size={16} color="#fff" />
                    <BaseText style={styles.detailBtnText}>Hủy đơn</BaseText>
                  </TouchableOpacity>
                )}

                {Math.max(0, (selectedOrderDetails.finalAmount || 0) - (selectedOrderDetails.paidAmount || 0)) > 0 && (
                  <TouchableOpacity
                    onPress={handleOpenPaymentUpdate}
                    style={[styles.detailBtnPremium, styles.btnSuccess, { borderRadius: borderRadius.sm }]}
                  >
                    <Ionicons name="create-outline" size={16} color="#fff" />
                    <BaseText style={styles.detailBtnText}>Thanh toán & Ghi chú</BaseText>
                  </TouchableOpacity>
                )}

                {/* {selectedOrderDetails.status === 'APPROVED' && selectedOrderDetails.paymentStatus === 'PAID' && (
                  <TouchableOpacity
                    onPress={handleCompleteOrder}
                    style={[styles.detailBtnPremium, styles.btnSuccess, { borderRadius: borderRadius.sm }]}
                  >
                    <Ionicons name="checkmark-circle-outline" size={16} color="#fff" />
                    <BaseText style={styles.detailBtnText}>Hoàn thành đơn</BaseText>
                  </TouchableOpacity>
                )} */}
              </View>

            </ScrollView>
          )}
        </View>
      </Modal>

      {/* Payment update modal */}
      <Modal
        visible={paymentModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPaymentModalVisible(false)}
      >
        <View style={styles.subModalContainer}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
            style={{ width: '100%', alignItems: 'center' }}
          >
            <View style={styles.subModalContent}>
              <View style={styles.subModalHeader}>
                <BaseText variant="h2" style={styles.subModalTitle}>
                  Cập nhật Thanh toán & Ghi chú
                </BaseText>
                <TouchableOpacity onPress={() => setPaymentModalVisible(false)} style={styles.closeBtn}>
                  <Ionicons name="close" size={24} color="#64748b" />
                </TouchableOpacity>
              </View>

              {selectedOrderDetails && (() => {
                const enteredAmount = parseVndStr(paymentAmountStr);
                const currentDebt = (selectedOrderDetails.finalAmount || 0) - (selectedOrderDetails.paidAmount || 0);
                const remainingDebt = Math.max(0, currentDebt - enteredAmount);
                return (
                  <ScrollView
                    style={{ maxHeight: 360 }}
                    contentContainerStyle={styles.subModalBody}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                  >
                    {/* Financial Information Box */}
                    <View style={styles.infoAlertBox}>
                      <View style={styles.infoAlertRow}>
                        <BaseText variant="body" style={styles.infoAlertLabel}>Giá trị đơn hàng:</BaseText>
                        <BaseText variant="body" style={[styles.infoAlertVal, { fontWeight: 'bold' }]}>
                          {formatCurrency(selectedOrderDetails.finalAmount)}
                        </BaseText>
                      </View>
                      <View style={[styles.infoAlertRow, { marginTop: 4 }]}>
                        <BaseText variant="body" style={styles.infoAlertLabel}>Đã trả trước đó:</BaseText>
                        <BaseText variant="body" style={[styles.infoAlertVal, { color: '#10B981', fontWeight: 'bold' }]}>
                          {formatCurrency(selectedOrderDetails.paidAmount)}
                        </BaseText>
                      </View>
                      <View style={[styles.infoAlertRow, { marginTop: 6, borderTopWidth: 0.5, borderTopColor: '#86efac', paddingTop: 6 }]}>
                        <BaseText variant="body" style={[styles.infoAlertLabel, { color: '#c62828' }]}>Nợ hiện tại:</BaseText>
                        <BaseText variant="body" style={[styles.infoAlertVal, { color: '#c62828', fontWeight: 'bold' }]}>
                          {formatCurrency(currentDebt)}
                        </BaseText>
                      </View>
                    </View>

                    {/* Input Payment Amount */}
                    <View style={styles.formGroup}>
                      <BaseText variant="body" style={styles.formLabel}>
                        * Số tiền khách thanh toán thêm lần này (VNĐ)
                      </BaseText>
                      <View style={styles.inputWithAppend}>
                        <TextInput
                          keyboardType="numeric"
                          value={paymentAmountStr}
                          onChangeText={(text) => setPaymentAmountStr(formatVndInput(text))}
                          style={styles.inputControl}
                          placeholder="Nhập số tiền trả thêm..."
                        />
                        <View style={styles.inputAppend}>
                          <BaseText variant="body" style={styles.inputAppendText}>đ</BaseText>
                        </View>
                      </View>
                      {/* Remaining debt text below input */}
                      {enteredAmount > 0 && (
                        <BaseText variant="caption" style={{ color: '#D32F2F', fontWeight: '800', marginTop: 6, fontSize: 11.5 }}>
                          Nợ còn lại sau thanh toán: {formatCurrency(remainingDebt)}
                        </BaseText>
                      )}
                    </View>

                    {/* Input Notes */}
                    <View style={styles.formGroup}>
                      <BaseText variant="body" style={styles.formLabel}>
                        Ghi chú đơn hàng
                      </BaseText>
                      <TextInput
                        multiline
                        numberOfLines={3}
                        value={paymentNotes}
                        onChangeText={setPaymentNotes}
                        style={[styles.inputControl, styles.textAreaControl]}
                        placeholder="Nhập ghi chú hoặc lý do thay đổi..."
                      />
                    </View>
                  </ScrollView>
                );
              })()}

              {/* Submodal Footer Actions */}
              <View style={styles.subModalFooter}>
                <TouchableOpacity
                  onPress={() => setPaymentModalVisible(false)}
                  style={[styles.footerBtn, styles.btnCancel, { borderRadius: borderRadius.sm }]}
                >
                  <BaseText variant="body" style={{ color: '#475569', fontWeight: '700', fontSize: 13 }}>Hủy</BaseText>
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={paymentSubmitting}
                  onPress={handleSavePaymentUpdate}
                  style={[styles.footerBtn, styles.btnSubmit, { backgroundColor: '#1B5E20', borderRadius: borderRadius.sm }]}
                >
                  {paymentSubmitting ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <BaseText variant="body" style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Lưu thay đổi</BaseText>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
      <ImageZoomModal
        visible={zoomModalVisible}
        imageUrl={zoomImageUrl}
        title={zoomTitle}
        onClose={() => setZoomModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBar: {
    paddingHorizontal: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 5,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontWeight: '800',
    color: '#fff',
    fontSize: 18,
  },
  statusTab: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 8,
    marginHorizontal: 16,
    marginVertical: 8,
    paddingHorizontal: 10,
    height: 36,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#334155',
    padding: 0,
  },
  card: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderLeftWidth: 4,
    backgroundColor: '#fff',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  orderCode: {
    fontWeight: 'bold',
    fontSize: 14,
    color: '#1e293b',
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 0.5,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  customerName: {
    fontWeight: '600',
    fontSize: 13,
    color: '#475569',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  amountText: {
    fontWeight: 'bold',
    fontSize: 14,
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 76, // Pushed up slightly so it doesn't block the pagination bar
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 2.5,
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#fff',
    borderTopWidth: StyleSheet.hairlineWidth,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
  },
  pageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  pageBtnDisabled: {
    borderColor: '#cbd5e1',
    backgroundColor: '#f1f5f9',
  },
  pageBtnText: {
    fontWeight: 'bold',
    fontSize: 12,
    marginHorizontal: 3,
  },
  pageInfoText: {
    fontWeight: 'bold',
    fontSize: 13,
    color: '#334155',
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
    overflow: 'hidden',
  },
  productImageStyle: {
    width: '100%',
    height: '100%',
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
  detailActionButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 16,
    paddingHorizontal: 4,
  },
  detailBtnPremium: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 6,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  btnSuccess: {
    backgroundColor: '#10B981',
  },
  btnDanger: {
    backgroundColor: '#991B1B',
  },
  detailBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 11,
    marginLeft: 5,
  },
  itemPaginationRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  itemPageBtn: {
    padding: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    marginHorizontal: 10,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemPageBtnDisabled: {
    borderColor: '#e2e8f0',
    backgroundColor: '#f1f5f9',
  },
  itemPageInfoText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#475569',
  },
  subModalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  subModalContent: {
    width: '100%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 10,
  },
  subModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 0.5,
    borderBottomColor: '#e2e8f0',
    paddingBottom: 10,
    marginBottom: 12,
  },
  subModalTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1e293b',
    flex: 1,
  },
  closeBtn: {
    padding: 4,
  },
  subModalBody: {
    marginBottom: 16,
  },
  infoAlertBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 0.5,
    borderColor: '#86efac',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  infoAlertRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  infoAlertLabel: {
    fontSize: 13,
    color: '#334155',
  },
  infoAlertVal: {
    fontSize: 13,
    color: '#334155',
  },
  formGroup: {
    marginBottom: 12,
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 4,
  },
  inputWithAppend: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    height: 38,
    backgroundColor: '#fff',
  },
  inputControl: {
    flex: 1,
    paddingHorizontal: 10,
    fontSize: 13,
    color: '#1e293b',
    height: '100%',
  },
  inputAppend: {
    width: 38,
    backgroundColor: '#f1f5f9',
    borderTopRightRadius: 6,
    borderBottomRightRadius: 6,
    borderLeftWidth: 1,
    borderColor: '#cbd5e1',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputAppendText: {
    fontSize: 13,
    color: '#475569',
    fontWeight: 'bold',
  },
  textAreaControl: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#1e293b',
    backgroundColor: '#fff',
    minHeight: 60,
    textAlignVertical: 'top',
  },
  subModalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    borderTopWidth: 0.5,
    borderTopColor: '#e2e8f0',
    paddingTop: 10,
    marginTop: 8,
  },
  footerBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 70,
  },
  btnCancel: {
    backgroundColor: '#e2e8f0',
  },
  btnSubmit: {
    backgroundColor: '#1B5E20',
  },
});
