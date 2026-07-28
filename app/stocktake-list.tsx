import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  TextInput,
  Dimensions,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import dayjs from 'dayjs';

import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import BaseText from '../components/ui/BaseText';
import NoPermissionGuard from '../components/ui/NoPermissionGuard';
import api from '../services/api';
import { useAppPermissions } from '../hooks/useAppPermissions';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function StocktakeListScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { hasPermission, loadingPermissions } = useAppPermissions();


  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stockCounts, setStockCounts] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'PENDING' | 'COMPLETED' | 'CANCELLED'>('ALL');

  // Pagination
  const ITEMS_PER_PAGE = 15;
  const flatListRef = useRef<FlatList>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const fetchStockCounts = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/stockcounts', { params: { limit: 500 } });

      if (res.data?.status === 'success' && res.data?.data?.stockCounts) {
        setStockCounts(res.data.data.stockCounts);
      } else {
        setStockCounts([]);
      }
    } catch (err) {
      console.error('Lỗi tải danh sách kiểm kê:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchStockCounts();
  }, [fetchStockCounts]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchStockCounts();
  };

  // Filter
  const filteredList = stockCounts.filter((item) => {
    const status = item.status?.toUpperCase() || '';
    if (activeTab === 'PENDING' && status !== 'PENDING') return false;
    if (activeTab === 'COMPLETED' && status !== 'COMPLETED') return false;
    if (activeTab === 'CANCELLED' && status !== 'CANCELLED') return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const codeMatch = (item.stockCountCode || '').toLowerCase().includes(q);
      const whMatch = (item.warehouseId?.name || '').toLowerCase().includes(q);
      const noteMatch = (item.notes || '').toLowerCase().includes(q);
      const itemMatch = (item.items || []).some((i: any) =>
        (i.productId?.name || '').toLowerCase().includes(q)
      );
      return codeMatch || whMatch || noteMatch || itemMatch;
    }
    return true;
  });

  // Pagination logic
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeTab]);

  const totalItems = filteredList.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
  const validPage = Math.min(currentPage, totalPages);
  const startIndex = totalItems > 0 ? (validPage - 1) * ITEMS_PER_PAGE : 0;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, totalItems);
  const paginatedList = filteredList.slice(startIndex, endIndex);

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages || newPage === validPage) return;
    setCurrentPage(newPage);
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const getStatusBadge = (status: string) => {
    const s = status?.toUpperCase() || 'PENDING';
    if (s === 'COMPLETED') return { text: 'Hoàn thành', bg: '#DCFCE7', color: '#15803D', icon: 'checkmark-circle' };
    if (s === 'CANCELLED') return { text: 'Đã hủy', bg: '#FEE2E2', color: '#B91C1C', icon: 'close-circle' };
    return { text: 'Chờ xử lý', bg: '#FEF3C7', color: '#B45309', icon: 'time' };
  };

  const getCountTypeLabel = (type: string) => {
    switch (type) {
      case 'DINH_KY': return 'Định kỳ';
      case 'DOT_XUAT': return 'Đột xuất';
      case 'KIEM_KE_MANH': return 'Kiểm kê mảnh';
      default: return type || 'Đột xuất';
    }
  };

  const renderStockCountItem = ({ item }: { item: any }) => {
    const badge = getStatusBadge(item.status);
    const whName = item.warehouseId?.name || 'Kho hàng';
    const itemCount = item.items?.length || 0;

    // Tính tổng chênh lệch
    const totalDiff = (item.items || []).reduce((sum: number, i: any) => sum + (i.difference || 0), 0);
    const hasVariance = totalDiff !== 0;

    // Đếm items có chênh lệch
    const varianceItemCount = (item.items || []).filter((i: any) => (i.difference || 0) !== 0).length;

    return (
      <TouchableOpacity
        activeOpacity={0.88}
        style={styles.card}
        onPress={() => router.push(`/stocktake-detail?id=${item._id}` as any)}
      >
        {/* Card Header */}
        <View style={styles.cardHeader}>
          <View style={styles.titleWrapper}>
            <View style={[styles.codeIcon, { backgroundColor: colors.primary + '18' }]}>
              <Ionicons name="clipboard" size={14} color={colors.primary} />
            </View>
            <BaseText variant="body" style={styles.cardTitle} numberOfLines={1}>
              {item.stockCountCode}
            </BaseText>
          </View>
          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
            <Ionicons name={badge.icon as any} size={11} color={badge.color} style={{ marginRight: 3 }} />
            <BaseText variant="caption" style={{ color: badge.color, fontWeight: '700', fontSize: 10.5 }}>
              {badge.text}
            </BaseText>
          </View>
        </View>

        {/* Info Row */}
        <View style={styles.infoGrid}>
          <View style={styles.infoItem}>
            <Ionicons name="archive-outline" size={13} color="#64748B" />
            <BaseText variant="caption" style={styles.infoText} numberOfLines={1}>{whName}</BaseText>
          </View>
          <View style={styles.infoItem}>
            <Ionicons name="layers-outline" size={13} color="#64748B" />
            <BaseText variant="caption" style={styles.infoText}>{getCountTypeLabel(item.countType)}</BaseText>
          </View>
          <View style={styles.infoItem}>
            <Ionicons name="calendar-outline" size={13} color="#64748B" />
            <BaseText variant="caption" style={styles.infoText}>{dayjs(item.createdAt).format('DD/MM/YYYY HH:mm')}</BaseText>
          </View>
        </View>

        {/* Creator */}
        {item.createdById && (
          <View style={styles.creatorRow}>
            <View style={styles.avatarCircle}>
              <Ionicons name="person" size={11} color="#FFFFFF" />
            </View>
            <BaseText variant="caption" style={styles.creatorText} numberOfLines={1}>
              {item.createdById?.fullName || item.createdById?.username || 'Nhân viên'}
            </BaseText>
          </View>
        )}

        {/* Summary Stats Bar */}
        <View style={styles.statsBar}>
          <View style={styles.statItem}>
            <BaseText variant="caption" style={styles.statLabel}>SP kiểm kê</BaseText>
            <BaseText variant="body" style={[styles.statValue, { color: colors.primary }]}>{itemCount}</BaseText>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statItem}>
            <BaseText variant="caption" style={styles.statLabel}>Chênh lệch</BaseText>
            <BaseText variant="body" style={[styles.statValue, {
              color: totalDiff < 0 ? '#DC2626' : totalDiff > 0 ? '#059669' : '#475569'
            }]}>
              {totalDiff > 0 ? `+${totalDiff}` : totalDiff}
            </BaseText>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statItem}>
            <BaseText variant="caption" style={styles.statLabel}>SP lệch</BaseText>
            <BaseText variant="body" style={[styles.statValue, {
              color: varianceItemCount > 0 ? '#DC2626' : '#059669'
            }]}>
              {varianceItemCount}
            </BaseText>
          </View>
        </View>

        {/* Variance Alert */}
        {hasVariance && item.status !== 'CANCELLED' && (
          <View style={[styles.varianceAlert, totalDiff < 0 ? styles.varianceAlertNeg : styles.varianceAlertPos]}>
            <Ionicons name={totalDiff < 0 ? 'trending-down' : 'trending-up'} size={14} color={totalDiff < 0 ? '#DC2626' : '#059669'} />
            <BaseText variant="caption" style={{ color: totalDiff < 0 ? '#DC2626' : '#059669', fontWeight: '600', fontSize: 11, marginLeft: 6 }}>
              {totalDiff < 0 ? `Thiếu ${Math.abs(totalDiff)} sản phẩm so với hệ thống` : `Dư ${totalDiff} sản phẩm so với hệ thống`}
            </BaseText>
          </View>
        )}

        {/* Notes */}
        {item.notes ? (
          <BaseText variant="caption" style={styles.noteText} numberOfLines={1}>
            📝 {item.notes}
          </BaseText>
        ) : null}
      </TouchableOpacity>
    );
  };

  const renderPagination = () => {
    if (totalItems <= ITEMS_PER_PAGE) return null;

    const getPageNumbers = () => {
      const pages: (number | string)[] = [];
      if (totalPages <= 5) {
        for (let i = 1; i <= totalPages; i++) pages.push(i);
      } else {
        pages.push(1);
        if (validPage > 3) pages.push('...');
        const start = Math.max(2, validPage - 1);
        const end = Math.min(totalPages - 1, validPage + 1);
        for (let i = start; i <= end; i++) {
          if (!pages.includes(i)) pages.push(i);
        }
        if (validPage < totalPages - 2) pages.push('...');
        if (!pages.includes(totalPages)) pages.push(totalPages);
      }
      return pages;
    };

    return (
      <View style={styles.paginationContainer}>
        <BaseText variant="caption" style={styles.paginationInfo}>
          {startIndex + 1} - {endIndex} / {totalItems} phiếu (Trang {validPage}/{totalPages})
        </BaseText>
        <View style={styles.paginationControls}>
          <TouchableOpacity
            disabled={validPage === 1}
            onPress={() => handlePageChange(1)}
            style={[styles.pageBtn, validPage === 1 && styles.pageBtnDisabled]}
          >
            <Ionicons name="play-skip-back" size={13} color={validPage === 1 ? '#94A3B8' : '#1E293B'} />
          </TouchableOpacity>

          <TouchableOpacity
            disabled={validPage === 1}
            onPress={() => handlePageChange(validPage - 1)}
            style={[styles.pageBtn, validPage === 1 && styles.pageBtnDisabled]}
          >
            <Ionicons name="chevron-back" size={15} color={validPage === 1 ? '#94A3B8' : '#1E293B'} />
          </TouchableOpacity>

          {getPageNumbers().map((p, idx) => {
            if (typeof p === 'string') {
              return (
                <View key={`dots-${idx}`} style={styles.pageDots}>
                  <BaseText variant="caption" style={{ color: '#94A3B8' }}>...</BaseText>
                </View>
              );
            }
            const isActive = p === validPage;
            return (
              <TouchableOpacity
                key={`page-${p}`}
                onPress={() => handlePageChange(p as number)}
                style={[styles.pageNumberBtn, isActive && { backgroundColor: colors.primary, borderColor: colors.primary }]}
              >
                <BaseText variant="caption" style={[styles.pageNumberText, isActive && { color: '#FFFFFF', fontWeight: '700' }]}>
                  {p}
                </BaseText>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            disabled={validPage === totalPages}
            onPress={() => handlePageChange(validPage + 1)}
            style={[styles.pageBtn, validPage === totalPages && styles.pageBtnDisabled]}
          >
            <Ionicons name="chevron-forward" size={15} color={validPage === totalPages ? '#94A3B8' : '#1E293B'} />
          </TouchableOpacity>

          <TouchableOpacity
            disabled={validPage === totalPages}
            onPress={() => handlePageChange(totalPages)}
            style={[styles.pageBtn, validPage === totalPages && styles.pageBtnDisabled]}
          >
            <Ionicons name="play-skip-forward" size={13} color={validPage === totalPages ? '#94A3B8' : '#1E293B'} />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // Stats cards
  const pendingCount = stockCounts.filter(s => s.status === 'PENDING').length;
  const completedCount = stockCounts.filter(s => s.status === 'COMPLETED').length;
  const cancelledCount = stockCounts.filter(s => s.status === 'CANCELLED').length;

  const handleCreateStocktake = () => {
    if (!hasPermission('stocktake:create')) {
      Alert.alert('Không có quyền', 'Tài khoản của bạn không được cấp quyền tạo phiếu kiểm kê mới!');
      return;
    }
    router.push('/stocktake' as any);
  };

  if (!loadingPermissions && !hasPermission('stocktake:view_list')) {
    return (
      <NoPermissionGuard
        title="Danh sách kiểm kê kho"
        message="Tài khoản của bạn không có quyền xem danh sách phiếu kiểm kê kho."
      />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: '#F8FAFC' }]}>
      {/* Dome Header */}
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
          Phiếu kiểm kê
        </BaseText>
        <TouchableOpacity activeOpacity={0.8} onPress={handleCreateStocktake} style={styles.navBtn}>
          <Ionicons name="add" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Stats Summary Cards */}
      <View style={styles.statsCardsRow}>
        <View style={[styles.statsCard, { borderLeftColor: '#F59E0B' }]}>
          <BaseText variant="caption" style={styles.statsCardLabel}>Chờ xử lý</BaseText>
          <BaseText variant="h3" style={[styles.statsCardValue, { color: '#B45309' }]}>{pendingCount}</BaseText>
        </View>
        <View style={[styles.statsCard, { borderLeftColor: '#10B981' }]}>
          <BaseText variant="caption" style={styles.statsCardLabel}>Hoàn thành</BaseText>
          <BaseText variant="h3" style={[styles.statsCardValue, { color: '#059669' }]}>{completedCount}</BaseText>
        </View>
        <View style={[styles.statsCard, { borderLeftColor: '#EF4444' }]}>
          <BaseText variant="caption" style={styles.statsCardLabel}>Đã hủy</BaseText>
          <BaseText variant="h3" style={[styles.statsCardValue, { color: '#DC2626' }]}>{cancelledCount}</BaseText>
        </View>
      </View>

      {/* Search */}
      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color="#94A3B8" style={{ marginRight: 8 }} />
          <TextInput
            placeholder="Tìm mã phiếu, kho, sản phẩm..."
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Filter Tabs */}
      <View style={styles.tabBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabScroll}>
          {[
            { key: 'ALL', label: `Tất cả (${stockCounts.length})` },
            { key: 'PENDING', label: `Chờ xử lý (${pendingCount})` },
            { key: 'COMPLETED', label: `Hoàn thành (${completedCount})` },
            { key: 'CANCELLED', label: `Đã hủy (${cancelledCount})` },
          ].map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                activeOpacity={0.8}
                onPress={() => setActiveTab(tab.key as any)}
                style={[
                  styles.tabChip,
                  isActive && { backgroundColor: colors.primary, borderColor: colors.primary },
                ]}
              >
                <BaseText
                  variant="caption"
                  style={[
                    styles.tabChipText,
                    isActive && { color: '#FFFFFF', fontWeight: '700' },
                  ]}
                >
                  {tab.label}
                </BaseText>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Main List */}
      {loading && !refreshing ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <BaseText variant="body" style={{ marginTop: 12, color: '#64748B' }}>
            Đang tải phiếu kiểm kê...
          </BaseText>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={paginatedList}
          keyExtractor={(item, index) => item._id || index.toString()}
          renderItem={renderStockCountItem}
          contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 24 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
          ListFooterComponent={renderPagination}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="clipboard-outline" size={48} color="#CBD5E1" />
              <BaseText variant="body" style={{ marginTop: 12, color: '#64748B', fontWeight: '600' }}>
                Chưa có phiếu kiểm kê nào
              </BaseText>
              <TouchableOpacity
                style={[styles.createNowBtn, { backgroundColor: colors.primary }]}
                onPress={() => router.push('/stocktake' as any)}
              >
                <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                <BaseText variant="body" style={{ color: '#FFFFFF', fontWeight: '700' }}>
                  Tạo phiếu kiểm kê ngay
                </BaseText>
              </TouchableOpacity>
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
  headerTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 18,
  },
  statsCardsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 8,
  },
  statsCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 10,
    borderLeftWidth: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  statsCardLabel: {
    fontSize: 10.5,
    color: '#64748B',
    fontWeight: '600',
    marginBottom: 2,
  },
  statsCardValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  searchSection: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
  },
  tabBar: {
    marginBottom: 6,
  },
  tabScroll: {
    paddingHorizontal: 16,
    gap: 7,
  },
  tabChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabChipText: {
    fontSize: 11.5,
    color: '#475569',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  titleWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginRight: 8,
  },
  codeIcon: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    flex: 1,
    fontWeight: '700',
    color: '#0F172A',
    fontSize: 13.5,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
    flexShrink: 0,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  infoText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '500',
  },
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  avatarCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  creatorText: {
    fontSize: 11.5,
    color: '#475569',
    fontWeight: '500',
    flex: 1,
  },
  statsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '600',
    marginBottom: 2,
  },
  statValue: {
    fontSize: 15,
    fontWeight: '800',
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 4,
  },
  varianceAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 8,
  },
  varianceAlertNeg: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  varianceAlertPos: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  noteText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 8,
    fontStyle: 'italic',
  },
  loadingBox: {
    paddingTop: 60,
    alignItems: 'center',
  },
  emptyBox: {
    paddingTop: 80,
    alignItems: 'center',
  },
  createNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 16,
  },
  paginationContainer: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    alignItems: 'center',
    paddingBottom: 16,
  },
  paginationInfo: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 10,
  },
  paginationControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  pageBtn: {
    width: 32,
    height: 32,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageBtnDisabled: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  pageNumberBtn: {
    minWidth: 32,
    height: 32,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  pageNumberText: {
    fontSize: 12,
    color: '#1E293B',
    fontWeight: '600',
  },
  pageDots: {
    width: 20,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
