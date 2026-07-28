import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  FlatList,
  RefreshControl,
  Image,
  ActivityIndicator,
  TextInput,
  Dimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import dayjs from 'dayjs';

import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../hooks/useAuth';
import BaseText from '../../components/ui/BaseText';
import NoPermissionGuard from '../../components/ui/NoPermissionGuard';
import ImageZoomModal from '../../components/ui/ImageZoomModal';
import api from '../../services/api';
import { API_URL } from '../../src/config/env';
import { useAppPermissions } from '../../hooks/useAppPermissions';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const getProductImage = (imagePath?: string | string[] | null) => {
  if (!imagePath) return 'https://via.placeholder.com/150?text=No+Image';
  let path = Array.isArray(imagePath) ? imagePath[0] : imagePath;
  if (!path) return 'https://via.placeholder.com/150?text=No+Image';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  const cleanBase = API_URL.replace(/\/api\/?$/, '');
  let cleanPath = path;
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

export default function TransfersListScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'COMPLETED' | 'CANCELLED'>('ALL');

  // Pagination state (20 items / page)
  const ITEMS_PER_PAGE = 20;
  const flatListRef = useRef<FlatList>(null);
  const [currentPage, setCurrentPage] = useState(1);

  // Zoom modal state
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [zoomTitle, setZoomTitle] = useState<string>('');

  const fetchTransfers = useCallback(async () => {
    try {
      setLoading(true);
      // Fetch inventory transfer transactions only (Internal Orders managed separately)
      const res = await api.get('/warehouses/transactions', { params: { direction: 'TRANSFER', limit: 500 } });

      if (res.data?.data?.transactions) {
        const txs = res.data.data.transactions.map((tx: any) => ({
          ...tx,
          sourceType: 'TRANSACTION',
          code: tx.transactionCode || 'TR-TRANSFER',
          fromWh: tx.fromWarehouseId?.name || 'Kho nguồn',
          toWh: tx.toWarehouseId?.name || 'Kho đích',
          createdDate: tx.createdAt,
        }));

        // Sort by latest created date
        txs.sort((a: any, b: any) => new Date(b.createdDate).getTime() - new Date(a.createdDate).getTime());
        setTransfers(txs);
      } else {
        setTransfers([]);
      }
    } catch (err) {
      console.error('Lỗi tải danh sách luân chuyển kho:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchTransfers();
  }, [fetchTransfers]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchTransfers();
  };

  const filteredTransfers = transfers.filter((item) => {
    // Show all transfer orders (no user/branch filtering)
    const status = item.status?.toUpperCase() || '';
    if (activeTab === 'PENDING' && status !== 'PENDING') return false;
    if (activeTab === 'APPROVED' && !['APPROVED', 'TRANSFER_CREATED', 'SHIPPING'].includes(status)) return false;
    if (activeTab === 'COMPLETED' && status !== 'COMPLETED') return false;
    if (activeTab === 'CANCELLED' && !['CANCELLED', 'REJECTED'].includes(status)) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const codeMatch = (item.code || '').toLowerCase().includes(q);
      const fromMatch = (item.fromWh || '').toLowerCase().includes(q);
      const toMatch = (item.toWh || '').toLowerCase().includes(q);
      const itemMatch = (item.items || []).some((i: any) => 
        (i.productId?.name || i.productName || '').toLowerCase().includes(q)
      );
      return codeMatch || fromMatch || toMatch || itemMatch;
    }
    return true;
  });

  // Reset page when filter or search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeTab]);

  const totalItems = filteredTransfers.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
  const validPage = Math.min(currentPage, totalPages);

  const startIndex = totalItems > 0 ? (validPage - 1) * ITEMS_PER_PAGE : 0;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, totalItems);
  const paginatedTransfers = filteredTransfers.slice(startIndex, endIndex);

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages || newPage === validPage) return;
    setCurrentPage(newPage);
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const getStatusBadge = (status: string) => {
    const s = status?.toUpperCase() || 'PENDING';
    if (s === 'COMPLETED') {
      return { text: 'Đã hoàn thành', bg: '#DCFCE7', color: '#15803D', icon: 'checkmark-circle' };
    }
    if (s === 'APPROVED' || s === 'TRANSFER_CREATED' || s === 'SHIPPING') {
      return { text: 'Đang vận chuyển', bg: '#DBEAFE', color: '#1D4ED8', icon: 'bus' };
    }
    if (s === 'REJECTED' || s === 'CANCELLED') {
      return { text: 'Đã hủy / Từ chối', bg: '#FEE2E2', color: '#B91C1C', icon: 'close-circle' };
    }
    return { text: 'Yêu cầu chuyển', bg: '#FEF3C7', color: '#B45309', icon: 'time' };
  };

  const getStepProgress = (status: string) => {
    const s = status?.toUpperCase() || 'PENDING';
    if (s === 'COMPLETED') return 3;
    if (['APPROVED', 'TRANSFER_CREATED', 'SHIPPING'].includes(s)) return 2;
    if (['CANCELLED', 'REJECTED'].includes(s)) return 0;
    return 1;
  };

  const renderTransferItem = ({ item }: { item: any }) => {
    const badge = getStatusBadge(item.status);
    const step = getStepProgress(item.status);
    const firstItem = item.items && item.items.length > 0 ? item.items[0] : null;
    const prodObj = firstItem?.productId || {};
    const prodName = prodObj.name || firstItem?.productName || 'Sản phẩm chuyển kho';
    const prodImg = getProductImage(prodObj.images || prodObj.image || firstItem?.images);
    const totalQty = (item.items || []).reduce((sum: number, i: any) => sum + (i.quantity || 0), 0);
    const unitStr = prodObj.unit || 'thùng';

    return (
      <TouchableOpacity
        activeOpacity={0.88}
        style={styles.card}
        onPress={() => router.push(`/transfers/${item._id}?type=${item.sourceType}` as any)}
      >
        {/* Card Header: Code & Date */}
        <View style={styles.cardHeader}>
          <View style={styles.titleWrapper}>
            <Ionicons name="swap-horizontal" size={18} color={colors.primary} />
            <BaseText variant="h3" style={styles.cardTitle} numberOfLines={1}>
              Phiếu chuyển: {item.code}
            </BaseText>
          </View>
          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
            <Ionicons name={badge.icon as any} size={12} color={badge.color} style={{ marginRight: 4 }} />
            <BaseText variant="caption" style={{ color: badge.color, fontWeight: '700', fontSize: 11 }}>
              {badge.text}
            </BaseText>
          </View>
        </View>

        <BaseText variant="caption" style={{ color: '#64748B', marginBottom: 10, fontSize: 11.5 }}>
          Ngày tạo: {dayjs(item.createdDate).format('DD/MM/YYYY HH:mm')}
        </BaseText>

        {/* Route Info: From Warehouse -> To Warehouse */}
        <View style={styles.routeContainer}>
          <View style={styles.routeCol}>
            <BaseText variant="caption" style={styles.routeLabel}>Từ kho</BaseText>
            <BaseText variant="body" style={styles.routeVal} numberOfLines={1}>
              {item.fromWh}
            </BaseText>
          </View>
          <Ionicons name="arrow-forward" size={16} color="#94A3B8" style={{ marginHorizontal: 6 }} />
          <View style={styles.routeCol}>
            <BaseText variant="caption" style={styles.routeLabel}>Đến kho</BaseText>
            <BaseText variant="body" style={styles.routeVal} numberOfLines={1}>
              {item.toWh}
            </BaseText>
          </View>
        </View>

        {/* Product Preview Row */}
        {firstItem && (
          <View style={styles.productRow}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                setZoomImage(prodImg);
                setZoomTitle(prodName);
              }}
            >
              <Image source={{ uri: prodImg }} style={styles.prodImage} />
            </TouchableOpacity>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <BaseText variant="body" style={{ fontWeight: '700', color: '#1E293B', fontSize: 13 }} numberOfLines={1}>
                {prodName}
              </BaseText>
              <BaseText variant="caption" style={{ color: '#64748B', marginTop: 2, fontSize: 11.5 }}>
                Số lượng: <BaseText variant="caption" style={{ fontWeight: '700', color: colors.primary }}>{totalQty} {unitStr}</BaseText>
                {item.items.length > 1 ? ` (+${item.items.length - 1} sản phẩm khác)` : ''}
              </BaseText>
            </View>
          </View>
        )}

        {/* Status Timeline Bar */}
        <View style={styles.timelineContainer}>
          <View style={styles.dotsRow}>
            <View style={[styles.stepDot, step >= 1 ? { backgroundColor: colors.primary } : styles.dotInactive]}>
              <Ionicons name="checkmark" size={10} color="#FFFFFF" />
            </View>
            <View style={[styles.line, step >= 2 ? { backgroundColor: colors.primary } : styles.lineInactive]} />
            <View style={[styles.stepDot, step >= 2 ? { backgroundColor: colors.primary } : styles.dotInactive]}>
              <Ionicons name="bus" size={10} color="#FFFFFF" />
            </View>
            <View style={[styles.line, step >= 3 ? { backgroundColor: colors.primary } : styles.lineInactive]} />
            <View style={[styles.stepDot, step >= 3 ? { backgroundColor: colors.primary } : styles.dotInactive]}>
              <Ionicons name="cube" size={10} color="#FFFFFF" />
            </View>
          </View>

          <View style={styles.labelsRow}>
            <BaseText variant="caption" style={[styles.stepLabel, { textAlign: 'left' }, step >= 1 && { color: colors.primary, fontWeight: '700' }]}>
              Yêu cầu chuyển
            </BaseText>
            <BaseText variant="caption" style={[styles.stepLabel, { textAlign: 'center' }, step >= 2 && { color: colors.primary, fontWeight: '700' }]}>
              Đang vận chuyển
            </BaseText>
            <BaseText variant="caption" style={[styles.stepLabel, { textAlign: 'right' }, step >= 3 && { color: colors.primary, fontWeight: '700' }]}>
              Đã nhận hàng
            </BaseText>
          </View>
        </View>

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
          Hiển thị {startIndex + 1} - {endIndex} / {totalItems} phiếu (Trang {validPage}/{totalPages})
        </BaseText>
        <View style={styles.paginationControls}>
          {/* Trang đầu */}
          <TouchableOpacity
            disabled={validPage === 1}
            onPress={() => handlePageChange(1)}
            style={[styles.pageBtn, validPage === 1 && styles.pageBtnDisabled]}
          >
            <Ionicons name="play-skip-back" size={14} color={validPage === 1 ? '#94A3B8' : '#1E293B'} />
          </TouchableOpacity>

          {/* Trang trước */}
          <TouchableOpacity
            disabled={validPage === 1}
            onPress={() => handlePageChange(validPage - 1)}
            style={[styles.pageBtn, validPage === 1 && styles.pageBtnDisabled]}
          >
            <Ionicons name="chevron-back" size={16} color={validPage === 1 ? '#94A3B8' : '#1E293B'} />
          </TouchableOpacity>

          {/* Các số trang */}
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

          {/* Trang sau */}
          <TouchableOpacity
            disabled={validPage === totalPages}
            onPress={() => handlePageChange(validPage + 1)}
            style={[styles.pageBtn, validPage === totalPages && styles.pageBtnDisabled]}
          >
            <Ionicons name="chevron-forward" size={16} color={validPage === totalPages ? '#94A3B8' : '#1E293B'} />
          </TouchableOpacity>

          {/* Trang cuối */}
          <TouchableOpacity
            disabled={validPage === totalPages}
            onPress={() => handlePageChange(totalPages)}
            style={[styles.pageBtn, validPage === totalPages && styles.pageBtnDisabled]}
          >
            <Ionicons name="play-skip-forward" size={14} color={validPage === totalPages ? '#94A3B8' : '#1E293B'} />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: '#F8FAFC' }]}>
      {/* Top Header Bar using System Tone Theme colors */}
      <View style={[styles.headerTop, { backgroundColor: colors.primary, paddingTop: Math.max(insets.top + 8, 44) }]}>
        <TouchableOpacity activeOpacity={0.8} onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <BaseText variant="h2" style={styles.headerTitle}>
          Chuyển kho
        </BaseText>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => router.push('/transfers/create' as any)}
          style={styles.addBtn}
        >
          <Ionicons name="add" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Search Input Bar */}
      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color="#94A3B8" style={{ marginRight: 8 }} />
          <TextInput
            placeholder="Tìm theo mã phiếu, tên kho, sản phẩm..."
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

      {/* Filter Status Tabs */}
      <View style={styles.tabBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabScroll}>
          {[
            { key: 'ALL', label: 'Tất cả' },
            { key: 'PENDING', label: 'Yêu cầu chuyển' },
            { key: 'APPROVED', label: 'Đang vận chuyển' },
            { key: 'COMPLETED', label: 'Đã nhận hàng' },
            { key: 'CANCELLED', label: 'Đã hủy' },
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

      {/* Main Content List */}
      {loading && !refreshing ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <BaseText variant="body" style={{ marginTop: 12, color: '#64748B' }}>
            Đang tải dữ liệu chuyển kho...
          </BaseText>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={paginatedTransfers}
          keyExtractor={(item, index) => item._id || index.toString()}
          renderItem={renderTransferItem}
          contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 24 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
          ListFooterComponent={renderPagination}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="swap-horizontal" size={48} color="#CBD5E1" />
              <BaseText variant="body" style={{ marginTop: 12, color: '#64748B', fontWeight: '600' }}>
                Không tìm thấy phiếu chuyển kho nào
              </BaseText>
              <TouchableOpacity
                style={[styles.createNowBtn, { backgroundColor: colors.primary }]}
                onPress={() => router.push('/transfers/create' as any)}
              >
                <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                <BaseText variant="body" style={{ color: '#FFFFFF', fontWeight: '700' }}>
                  Tạo phiếu chuyển kho ngay
                </BaseText>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* Full Screen Image Zoom Modal */}
      <ImageZoomModal
        visible={!!zoomImage}
        imageUrl={zoomImage}
        title={zoomTitle}
        onClose={() => setZoomImage(null)}
      />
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
    paddingBottom: 12,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
  },
  backBtn: {
    padding: 4,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 18,
  },
  addBtn: {
    padding: 4,
  },
  searchSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
  },
  tabBar: {
    marginBottom: 8,
  },
  tabScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  tabChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabChipText: {
    fontSize: 12.5,
    color: '#475569',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  titleWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginRight: 8,
  },
  cardTitle: {
    flex: 1,
    fontWeight: '700',
    color: '#0F172A',
    fontSize: 14,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 0,
  },
  routeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  routeCol: {
    flex: 1,
  },
  routeLabel: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
  routeVal: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 1,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    marginBottom: 10,
  },
  prodImage: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  timelineContainer: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  dotInactive: {
    backgroundColor: '#CBD5E1',
  },
  line: {
    flex: 1,
    height: 2,
  },
  lineInactive: {
    backgroundColor: '#E2E8F0',
  },
  labelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  stepLabel: {
    flex: 1,
    fontSize: 10.5,
    color: '#94A3B8',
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
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    alignItems: 'center',
    paddingBottom: 16,
  },
  paginationInfo: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 12,
  },
  paginationControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  pageBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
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
    minWidth: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  pageNumberText: {
    fontSize: 12.5,
    color: '#1E293B',
    fontWeight: '600',
  },
  pageDots: {
    width: 24,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
