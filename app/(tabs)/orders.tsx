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
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import BaseText from '../../components/ui/BaseText';
import BaseCard from '../../components/ui/BaseCard';
import { useTheme } from '../../hooks/useTheme';
import api from '../../services/api';

interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  finalAmount: number;
  status: string;
  createdAt: string;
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

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  
  // Pagination & Filter States
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL'); // 'ALL', 'PENDING', 'SHIPPING', 'COMPLETED', 'CANCELLED'

  // Server stats state
  const [statsCount, setStatsCount] = useState({
    all: 0,
    pending: 0,
    shipping: 0,
    completed: 0,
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
      const mapped = backendData.map((o: any) => ({
        id: o._id,
        orderNumber: o.orderCode || `DH-${o._id.substring(18)}`,
        customerName: o.customerId?.name || 'Khách vãng lai',
        finalAmount: o.finalAmount || 0,
        status: o.status || 'PENDING',
        createdAt: o.createdAt ? o.createdAt.slice(0, 10) : 'N/A',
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
    const statusLabel = item.status.toUpperCase() === 'PENDING'
      ? 'Chờ duyệt'
      : item.status.toUpperCase() === 'SHIPPING'
      ? 'Đang giao'
      : item.status.toUpperCase() === 'COMPLETED'
      ? 'Hoàn thành'
      : 'Đã hủy';

    return (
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
          <BaseText variant="body" style={[styles.amountText, { color: colors.error }]}>
            {item.finalAmount.toLocaleString()} đ
          </BaseText>
        </View>
      </BaseCard>
    );
  };

  const getHeaderColor = () => {
    switch (selectedStatus.toUpperCase()) {
      case 'PENDING':
        return '#1565c0'; // Blue
      case 'SHIPPING':
        return '#ef6c00'; // Orange
      case 'COMPLETED':
        return '#2e7d32'; // Green
      case 'CANCELLED':
        return '#c62828'; // Red
      default:
        return colors.primary; // Dynamically Green or Red
    }
  };

  const totalPages = Math.ceil(total / 10) || 1;

  return (
    <View style={[styles.container, { backgroundColor: '#f8fafc' }]}>
      {/* Compact Header Bar */}
      <View style={[styles.headerBar, { backgroundColor: getHeaderColor() }]}>
        <BaseText variant="h2" style={styles.headerTitle}>
          Danh sách đơn hàng
        </BaseText>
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
        </ScrollView>
      </View>

      {/* Main List */}
      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={getHeaderColor()} />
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
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[getHeaderColor()]} />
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
            <Ionicons name="chevron-back" size={16} color={page === 1 ? '#cbd5e1' : getHeaderColor()} />
            <BaseText variant="body" style={[styles.pageBtnText, { color: page === 1 ? '#cbd5e1' : getHeaderColor() }]}>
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
            <BaseText variant="body" style={[styles.pageBtnText, { color: page === totalPages ? '#cbd5e1' : getHeaderColor() }]}>
              Trang sau
            </BaseText>
            <Ionicons name="chevron-forward" size={16} color={page === totalPages ? '#cbd5e1' : getHeaderColor()} />
          </TouchableOpacity>
        </View>
      )}

      {/* Floating Action Button */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: getHeaderColor() }]}
        onPress={() => router.push('/create-order')}
        activeOpacity={0.85}
      >
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBar: {
    height: 90,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    paddingTop: 24,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  headerTitle: {
    fontWeight: 'bold',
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
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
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
});
