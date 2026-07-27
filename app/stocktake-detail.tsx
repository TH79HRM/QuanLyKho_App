import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import dayjs from 'dayjs';

import { useTheme } from '../hooks/useTheme';
import BaseText from '../components/ui/BaseText';
import ImageZoomModal from '../components/ui/ImageZoomModal';
import api from '../services/api';
import { API_URL } from '../src/config/env';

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

export default function StocktakeDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<any>(null);
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [zoomTitle, setZoomTitle] = useState('');

  const fetchDetail = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(`/stockcounts/${id}`);
      if (res.data?.status === 'success') {
        setDetail(res.data.data.stockCount);
      }
    } catch (err) {
      console.error('Lỗi tải chi tiết phiếu kiểm kê:', err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) fetchDetail();
  }, [id, fetchDetail]);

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

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: '#F8FAFC' }]}>
        <View style={[styles.headerTop, { backgroundColor: colors.primary, paddingTop: Math.max(insets.top + 8, 44) }]}>
          <TouchableOpacity activeOpacity={0.8} onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <BaseText variant="h2" style={styles.headerTitle}>Chi tiết kiểm kê</BaseText>
          <View style={{ width: 32 }} />
        </View>
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <BaseText variant="body" style={{ marginTop: 12, color: '#64748B' }}>Đang tải...</BaseText>
        </View>
      </View>
    );
  }

  if (!detail) {
    return (
      <View style={[styles.container, { backgroundColor: '#F8FAFC' }]}>
        <View style={[styles.headerTop, { backgroundColor: colors.primary, paddingTop: Math.max(insets.top + 8, 44) }]}>
          <TouchableOpacity activeOpacity={0.8} onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <BaseText variant="h2" style={styles.headerTitle}>Chi tiết kiểm kê</BaseText>
          <View style={{ width: 32 }} />
        </View>
        <View style={styles.loadingBox}>
          <Ionicons name="alert-circle-outline" size={48} color="#CBD5E1" />
          <BaseText variant="body" style={{ marginTop: 12, color: '#64748B' }}>Không tìm thấy phiếu kiểm kê</BaseText>
        </View>
      </View>
    );
  }

  const badge = getStatusBadge(detail.status);
  const items = detail.items || [];
  const totalDiff = items.reduce((sum: number, i: any) => sum + (i.difference || 0), 0);
  const varianceItems = items.filter((i: any) => (i.difference || 0) !== 0);

  return (
    <View style={[styles.container, { backgroundColor: '#F8FAFC' }]}>
      {/* Dome Header */}
      <View style={[styles.headerTop, { backgroundColor: colors.primary, paddingTop: Math.max(insets.top + 8, 44) }]}>
        <TouchableOpacity activeOpacity={0.8} onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <BaseText variant="h2" style={styles.headerTitle}>Chi tiết kiểm kê</BaseText>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 32 }]}>
        {/* Ticket Code + Status */}
        <View style={styles.ticketCard}>
          <View style={styles.ticketRow}>
            <View style={[styles.ticketIcon, { backgroundColor: colors.primary + '15' }]}>
              <Ionicons name="clipboard" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <BaseText variant="caption" style={{ color: '#94A3B8', fontSize: 10.5, fontWeight: '600' }}>Mã phiếu kiểm kê</BaseText>
              <BaseText variant="h3" style={{ color: '#0F172A', fontSize: 16, fontWeight: '800' }}>{detail.stockCountCode}</BaseText>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
              <Ionicons name={badge.icon as any} size={13} color={badge.color} style={{ marginRight: 4 }} />
              <BaseText variant="caption" style={{ color: badge.color, fontWeight: '700', fontSize: 11.5 }}>{badge.text}</BaseText>
            </View>
          </View>
        </View>

        {/* Info Card */}
        <View style={styles.infoCard}>
          <BaseText variant="caption" style={styles.sectionTitle}>THÔNG TIN PHIẾU</BaseText>

          <View style={styles.infoRow}>
            <Ionicons name="archive-outline" size={15} color="#64748B" />
            <BaseText variant="caption" style={styles.infoLabel}>Kho hàng</BaseText>
            <BaseText variant="body" style={styles.infoValue}>{detail.warehouseId?.name || '—'}</BaseText>
          </View>

          <View style={styles.infoRow}>
            <Ionicons name="layers-outline" size={15} color="#64748B" />
            <BaseText variant="caption" style={styles.infoLabel}>Loại</BaseText>
            <BaseText variant="body" style={styles.infoValue}>{getCountTypeLabel(detail.countType)}</BaseText>
          </View>

          <View style={styles.infoRow}>
            <Ionicons name="calendar-outline" size={15} color="#64748B" />
            <BaseText variant="caption" style={styles.infoLabel}>Ngày tạo</BaseText>
            <BaseText variant="body" style={styles.infoValue}>{dayjs(detail.createdAt).format('DD/MM/YYYY HH:mm')}</BaseText>
          </View>

          {detail.completedDate && (
            <View style={styles.infoRow}>
              <Ionicons name="checkmark-done-outline" size={15} color="#059669" />
              <BaseText variant="caption" style={styles.infoLabel}>Hoàn thành</BaseText>
              <BaseText variant="body" style={[styles.infoValue, { color: '#059669' }]}>{dayjs(detail.completedDate).format('DD/MM/YYYY HH:mm')}</BaseText>
            </View>
          )}

          <View style={styles.infoRow}>
            <Ionicons name="person-outline" size={15} color="#64748B" />
            <BaseText variant="caption" style={styles.infoLabel}>Người tạo</BaseText>
            <BaseText variant="body" style={styles.infoValue}>{detail.createdById?.fullName || detail.createdById?.username || '—'}</BaseText>
          </View>

          {detail.approvedById && (
            <View style={styles.infoRow}>
              <Ionicons name="shield-checkmark-outline" size={15} color="#059669" />
              <BaseText variant="caption" style={styles.infoLabel}>Người duyệt</BaseText>
              <BaseText variant="body" style={[styles.infoValue, { color: '#059669' }]}>{detail.approvedById?.fullName || '—'}</BaseText>
            </View>
          )}

          {detail.notes ? (
            <View style={styles.notesBox}>
              <Ionicons name="document-text-outline" size={14} color="#64748B" />
              <BaseText variant="caption" style={styles.notesText}>{detail.notes}</BaseText>
            </View>
          ) : null}
        </View>

        {/* Summary Stats */}
        <View style={styles.summaryCard}>
          <BaseText variant="caption" style={styles.sectionTitle}>TỔNG KẾT</BaseText>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <BaseText variant="caption" style={styles.summaryLabel}>Tổng SP</BaseText>
              <BaseText variant="h3" style={[styles.summaryValue, { color: colors.primary }]}>{items.length}</BaseText>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <BaseText variant="caption" style={styles.summaryLabel}>Tổng chênh lệch</BaseText>
              <BaseText variant="h3" style={[styles.summaryValue, { color: totalDiff < 0 ? '#DC2626' : totalDiff > 0 ? '#059669' : '#475569' }]}>
                {totalDiff > 0 ? `+${totalDiff}` : totalDiff}
              </BaseText>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <BaseText variant="caption" style={styles.summaryLabel}>SP lệch</BaseText>
              <BaseText variant="h3" style={[styles.summaryValue, { color: varianceItems.length > 0 ? '#DC2626' : '#059669' }]}>
                {varianceItems.length}
              </BaseText>
            </View>
          </View>
        </View>

        {/* Products List */}
        <View style={styles.productsCard}>
          <BaseText variant="caption" style={styles.sectionTitle}>DANH SÁCH SẢN PHẨM KIỂM KÊ ({items.length})</BaseText>

          {items.map((item: any, index: number) => {
            const product = item.productId || {};
            const prodName = product.name || 'Sản phẩm';
            const prodSku = product.sku || '';
            const prodUnit = product.unit || 'cái';
            const prodImg = getProductImage(product.images || product.image);
            const diff = item.difference || 0;
            const batchInfo = item.batchId;

            return (
              <View key={item._id || index} style={[styles.productItem, index > 0 && { borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 12 }]}>
                {/* Product Header Row */}
                <View style={styles.productHeaderRow}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      setZoomImage(prodImg);
                      setZoomTitle(prodName);
                    }}
                  >
                    <Image source={{ uri: prodImg }} style={styles.productImage} />
                  </TouchableOpacity>

                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <BaseText variant="body" style={styles.productName} numberOfLines={2}>{prodName}</BaseText>
                    {prodSku ? (
                      <BaseText variant="caption" style={styles.productSku}>SKU: {prodSku}</BaseText>
                    ) : null}
                    {batchInfo?.batchNumber && (
                      <View style={styles.batchTag}>
                        <Ionicons name="pricetag-outline" size={10} color="#6366F1" />
                        <BaseText variant="caption" style={{ color: '#6366F1', fontSize: 10, fontWeight: '600', marginLeft: 3 }}>
                          Lô: {batchInfo.batchNumber}
                        </BaseText>
                      </View>
                    )}
                  </View>

                  {/* Variance Badge */}
                  <View style={[
                    styles.diffBadge,
                    diff < 0 ? styles.diffNeg : diff > 0 ? styles.diffPos : styles.diffZero
                  ]}>
                    <BaseText variant="body" style={[
                      styles.diffText,
                      { color: diff < 0 ? '#DC2626' : diff > 0 ? '#059669' : '#475569' }
                    ]}>
                      {diff > 0 ? `+${diff}` : diff}
                    </BaseText>
                  </View>
                </View>

                {/* Quantity Details */}
                <View style={styles.qtyGrid}>
                  <View style={styles.qtyBox}>
                    <BaseText variant="caption" style={styles.qtyLabel}>Tồn hệ thống</BaseText>
                    <BaseText variant="body" style={styles.qtyValue}>{item.systemQty} {prodUnit}</BaseText>
                  </View>
                  <View style={[styles.qtyBox, { borderLeftWidth: 1, borderLeftColor: '#E2E8F0' }]}>
                    <BaseText variant="caption" style={styles.qtyLabel}>Tồn thực tế</BaseText>
                    <BaseText variant="body" style={[styles.qtyValue, { color: colors.primary }]}>{item.actualQty} {prodUnit}</BaseText>
                  </View>
                  <View style={[styles.qtyBox, { borderLeftWidth: 1, borderLeftColor: '#E2E8F0' }]}>
                    <BaseText variant="caption" style={styles.qtyLabel}>Chênh lệch</BaseText>
                    <BaseText variant="body" style={[styles.qtyValue, {
                      color: diff < 0 ? '#DC2626' : diff > 0 ? '#059669' : '#475569',
                      fontWeight: '800',
                    }]}>
                      {diff > 0 ? `+${diff}` : diff} {prodUnit}
                    </BaseText>
                  </View>
                </View>

                {/* Reason / Note */}
                {item.reason ? (
                  <View style={styles.reasonBox}>
                    <Ionicons name="chatbubble-ellipses-outline" size={12} color="#64748B" />
                    <BaseText variant="caption" style={styles.reasonText}>{item.reason}</BaseText>
                  </View>
                ) : null}

                {/* Batch expiry info */}
                {batchInfo?.expiryDate && (
                  <View style={styles.expiryRow}>
                    <Ionicons name="hourglass-outline" size={11} color="#F59E0B" />
                    <BaseText variant="caption" style={{ color: '#B45309', fontSize: 10, marginLeft: 4 }}>
                      HSD: {dayjs(batchInfo.expiryDate).format('DD/MM/YYYY')}
                    </BaseText>
                  </View>
                )}
              </View>
            );
          })}

          {items.length === 0 && (
            <View style={{ alignItems: 'center', paddingVertical: 24 }}>
              <Ionicons name="cube-outline" size={36} color="#CBD5E1" />
              <BaseText variant="caption" style={{ color: '#94A3B8', marginTop: 8 }}>Chưa có sản phẩm nào</BaseText>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Image Zoom Modal */}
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
  container: { flex: 1 },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
  },
  backBtn: { padding: 4 },
  headerTitle: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 17 },
  loadingBox: { paddingTop: 80, alignItems: 'center' },
  scrollContent: { paddingHorizontal: 16, paddingTop: 14 },

  // Ticket code card
  ticketCard: {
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
  ticketRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ticketIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },

  // Info card
  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  infoLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
    marginLeft: 8,
    width: 85,
  },
  infoValue: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '600',
    textAlign: 'right',
  },
  notesBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
    gap: 6,
  },
  notesText: {
    flex: 1,
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
    fontStyle: 'italic',
  },

  // Summary
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12,
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryLabel: { fontSize: 10, color: '#94A3B8', fontWeight: '600', marginBottom: 2 },
  summaryValue: { fontSize: 18, fontWeight: '800' },
  summaryDivider: { width: 1, height: 32, backgroundColor: '#E2E8F0', marginHorizontal: 6 },

  // Products
  productsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  productItem: {
    marginBottom: 12,
  },
  productHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  productImage: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  productName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 18,
  },
  productSku: {
    fontSize: 10.5,
    color: '#94A3B8',
    fontWeight: '500',
    marginTop: 1,
  },
  batchTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignSelf: 'flex-start',
    marginTop: 3,
  },
  diffBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginLeft: 8,
  },
  diffNeg: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA' },
  diffPos: { backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0' },
  diffZero: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1' },
  diffText: { fontSize: 14, fontWeight: '800' },

  // Qty grid
  qtyGrid: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  qtyBox: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
  },
  qtyLabel: { fontSize: 10, color: '#94A3B8', fontWeight: '600', marginBottom: 2 },
  qtyValue: { fontSize: 13, color: '#0F172A', fontWeight: '700' },

  // Reason
  reasonBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFBEB',
    borderRadius: 6,
    padding: 8,
    marginTop: 6,
    gap: 5,
    borderWidth: 1,
    borderColor: '#FEF3C7',
  },
  reasonText: {
    flex: 1,
    fontSize: 11,
    color: '#92400E',
    fontStyle: 'italic',
  },
  expiryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
});
