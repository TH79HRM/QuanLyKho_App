import React, { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, ActivityIndicator, RefreshControl } from 'react-native';
import { useTranslation } from 'react-i18next';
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
  const { colors, spacing, borderRadius } = useTheme();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const response = await api.get('/orders', {
        params: { limit: 20 },
      });
      const backendData = response.data?.data?.orders || [];
      if (backendData.length > 0) {
        const mapped = backendData.map((o: any) => ({
          id: o._id,
          orderNumber: o.orderCode || `DH-${o._id.substring(18)}`,
          customerName: o.customerId?.name || 'Khách vãng lai',
          finalAmount: o.finalAmount || 0,
          status: o.status || 'PENDING',
          createdAt: o.createdAt ? o.createdAt.slice(0, 10) : 'N/A',
        }));
        setOrders(mapped);
      } else {
        setOrders(mockOrders);
      }
    } catch (e) {
      console.warn('Failed to fetch orders, using mock data:', e);
      setOrders(mockOrders);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchOrders().then(() => setRefreshing(false));
  };

  const getStatusColor = (status: string) => {
    switch (status.toUpperCase()) {
      case 'COMPLETED':
        return colors.success;
      case 'SHIPPING':
        return '#FB8C00';
      case 'PENDING':
      default:
        return colors.primary;
    }
  };

  const renderItem = ({ item }: { item: Order }) => (
    <BaseCard style={[styles.card, { marginBottom: spacing.md }]}>
      <View style={styles.cardHeader}>
        <BaseText variant="body" style={{ fontWeight: 'bold' }}>
          Mã ĐH: {item.orderNumber}
        </BaseText>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) + '20', borderRadius: borderRadius.sm }]}>
          <BaseText variant="caption" style={{ color: getStatusColor(item.status), fontWeight: 'bold' }}>
            {item.status}
          </BaseText>
        </View>
      </View>
      <BaseText variant="body" color="textSecondary" style={{ marginTop: 4 }}>
        Khách hàng: {item.customerName}
      </BaseText>
      <View style={[styles.cardFooter, { marginTop: spacing.sm, paddingTop: spacing.xs }]}>
        <BaseText variant="caption" color="textSecondary" style={{ flex: 1 }}>
          Ngày lên đơn: {item.createdAt}
        </BaseText>
        <BaseText variant="body" style={{ fontWeight: 'bold', color: colors.error }}>
          {item.finalAmount.toLocaleString()} đ
        </BaseText>
      </View>
    </BaseCard>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.headerBar, { borderBottomColor: colors.border, paddingHorizontal: spacing.md }]}>
        <BaseText variant="h2" style={styles.headerTitle}>
          {t('tabs.orders', 'Đơn hàng bán')}
        </BaseText>
      </View>

      {loading && orders.length === 0 ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: spacing.md }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBar: {
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontWeight: 'bold',
  },
  card: {
    padding: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  cardFooter: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e0e0e0',
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
