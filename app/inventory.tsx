import React, { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import BaseText from '../components/ui/BaseText';
import BaseInput from '../components/ui/BaseInput';
import BaseCard from '../components/ui/BaseCard';
import { useTheme } from '../hooks/useTheme';
import api from '../services/api';

interface InventoryItem {
  id: string;
  name: string;
  sku: string;
  quantity: number;
  location: string;
  priceRetail: number;
}

const mockInventory: InventoryItem[] = [
  { id: '1', name: 'Bột mì cao cấp (Mock)', sku: 'BM-001', quantity: 150, location: 'Khu A - Kệ 3', priceRetail: 25000 },
  { id: '2', name: 'Đường tinh luyện (Mock)', sku: 'DTR-002', quantity: 80, location: 'Khu A - Kệ 4', priceRetail: 22000 },
  { id: '3', name: 'Dầu ăn Cái Lân 1L (Mock)', sku: 'DA-003', quantity: 210, location: 'Khu B - Kệ 1', priceRetail: 48000 },
  { id: '4', name: 'Hạt nêm Knorr 900g (Mock)', sku: 'KN-004', quantity: 45, location: 'Khu B - Kệ 2', priceRetail: 76000 },
  { id: '5', name: 'Nước tương Chinsu (Mock)', sku: 'CS-005', quantity: 300, location: 'Khu C - Kệ 5', priceRetail: 18000 },
];

export default function InventoryScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<InventoryItem[]>([]);

  const fetchProducts = async (searchVal = '') => {
    setLoading(true);
    try {
      const response = await api.get('/products', {
        params: {
          search: searchVal,
          limit: 20,
        },
      });

      const backendProducts = response.data?.data?.products || [];
      
      if (backendProducts.length > 0) {
        const mappedItems: InventoryItem[] = backendProducts.map((p: any) => ({
          id: p._id,
          name: p.name,
          sku: p.sku,
          quantity: p.minStock || 0,
          location: p.unit || 'Khu A',
          priceRetail: p.priceRetail || 0,
        }));
        setItems(mappedItems);
      } else {
        filterMockData(searchVal);
      }
    } catch (error) {
      console.warn('Failed to fetch from backend, using mock data:', error);
      filterMockData(searchVal);
    } finally {
      setLoading(false);
    }
  };

  const filterMockData = (text: string) => {
    if (text.trim() === '') {
      setItems(mockInventory);
    } else {
      const filtered = mockInventory.filter(
        (item) =>
          item.name.toLowerCase().includes(text.toLowerCase()) ||
          item.sku.toLowerCase().includes(text.toLowerCase())
      );
      setItems(filtered);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleSearch = (text: string) => {
    setSearchQuery(text);
    fetchProducts(text);
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchProducts(searchQuery).then(() => {
      setRefreshing(false);
    });
  };

  const renderItem = ({ item }: { item: InventoryItem }) => (
    <BaseCard style={[styles.itemCard, { marginBottom: spacing.md }]}>
      <View style={styles.cardHeader}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <BaseText variant="body" style={{ fontWeight: 'bold' }}>
            {item.name}
          </BaseText>
          <BaseText variant="caption" color="textSecondary">
            SKU: {item.sku}
          </BaseText>
        </View>
        <View style={styles.quantityBadge}>
          <BaseText variant="body" style={{ fontWeight: 'bold', color: colors.primary }}>
            {item.quantity}
          </BaseText>
          <BaseText variant="caption" color="textSecondary">
            {t('inventory.qty', 'SL')}
          </BaseText>
        </View>
      </View>
      <View style={[styles.cardFooter, { marginTop: spacing.sm, paddingTop: spacing.xs }]}>
        <BaseText variant="caption" color="textSecondary" style={{ flex: 1 }}>
          {t('inventory.location', 'Đơn vị/Vị trí')}: {item.location}
        </BaseText>
        <BaseText variant="caption" style={{ fontWeight: 'bold', color: colors.error }}>
          {item.priceRetail.toLocaleString()} VND
        </BaseText>
      </View>
    </BaseCard>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingBottom: insets.bottom }]}>
      {/* Header Bar */}
      <View style={[styles.headerBar, { borderBottomColor: colors.border, paddingHorizontal: spacing.md }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <BaseText variant="h2" style={styles.headerTitle}>
          {t('tabs.inventory', 'Kho hàng')}
        </BaseText>
        <View style={{ width: 40 }} />
      </View>

      <View style={{ padding: spacing.lg }}>
        <BaseInput
          placeholder={t('inventory.search_placeholder', 'Tìm kiếm theo tên hoặc SKU...')}
          value={searchQuery}
          onChangeText={handleSearch}
          clearButtonMode="while-editing"
        />
      </View>

      {loading && items.length === 0 ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <BaseText variant="body" color="textSecondary">
                {t('inventory.no_items', 'Không tìm thấy sản phẩm nào')}
              </BaseText>
            </View>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontWeight: 'bold',
  },
  itemCard: {
    padding: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quantityBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 50,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e0e0e0',
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
