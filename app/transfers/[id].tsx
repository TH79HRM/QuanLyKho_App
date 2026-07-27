import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  Alert,
  Dimensions,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import dayjs from 'dayjs';

import { useTheme } from '../../hooks/useTheme';
import BaseText from '../../components/ui/BaseText';
import ImageZoomModal from '../../components/ui/ImageZoomModal';
import api from '../../services/api';
import { API_URL } from '../../src/config/env';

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

export default function TransferDetailScreen() {
  const router = useRouter();
  const { id, type } = useLocalSearchParams<{ id: string; type?: string }>();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [transfer, setTransfer] = useState<any>(null);

  // Zoom modal
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [zoomTitle, setZoomTitle] = useState<string>('');

  const fetchDetail = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      let data = null;
      
      if (type === 'INTERNAL_ORDER') {
        const res = await api.get(`/internal-orders/${id}`);
        if (res.data?.data) {
          const ord = res.data.data;
          data = {
            ...ord,
            sourceType: 'INTERNAL_ORDER',
            code: ord.orderCode || 'DHNB-ORDER',
            fromWh: ord.sourceWarehouseId?.name || 'Kho Trụ Sở Chính',
            toWh: ord.destinationWarehouseId?.name || 'Kho Chi Nhánh',
            creatorName: ord.createdById?.fullName || 'Nhân viên chi nhánh',
            approverName: ord.approvedById?.fullName || '',
            createdDate: ord.createdAt,
            approvedDate: ord.updatedAt,
          };
        }
      } else {
        const res = await api.get('/warehouses/transactions', { params: { direction: 'TRANSFER', limit: 100 } });
        const list = res.data?.data?.transactions || [];
        const found = list.find((t: any) => t._id === id);
        if (found) {
          data = {
            ...found,
            sourceType: 'TRANSACTION',
            code: found.transactionCode || 'TR-TRANSFER',
            fromWh: found.fromWarehouseId?.name || 'Kho nguồn',
            toWh: found.toWarehouseId?.name || 'Kho đích',
            creatorName: found.createdById?.fullName || 'Thủ kho',
            approverName: found.approvedById?.fullName || '',
            createdDate: found.createdAt,
            approvedDate: found.updatedAt,
          };
        }
      }

      // Fallback try internal orders if transaction not found
      if (!data) {
        try {
          const fallbackRes = await api.get(`/internal-orders/${id}`);
          if (fallbackRes.data?.data) {
            const ord = fallbackRes.data.data;
            data = {
              ...ord,
              sourceType: 'INTERNAL_ORDER',
              code: ord.orderCode || 'DHNB-ORDER',
              fromWh: ord.sourceWarehouseId?.name || 'Kho Trụ Sở Chính',
              toWh: ord.destinationWarehouseId?.name || 'Kho Chi Nhánh',
              creatorName: ord.createdById?.fullName || 'Nhân viên chi nhánh',
              approverName: ord.approvedById?.fullName || '',
              createdDate: ord.createdAt,
              approvedDate: ord.updatedAt,
            };
          }
        } catch (e) {}
      }

      setTransfer(data);
    } catch (err) {
      console.error('Lỗi tải chi tiết phiếu chuyển kho:', err);
    } finally {
      setLoading(false);
    }
  }, [id, type]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  // Handle Action: Approve / Confirm Shipping
  const handleApprove = async () => {
    Alert.alert(
      'Phê duyệt chuyển kho',
      'Bạn muốn phê duyệt yêu cầu chuyển kho này? Hệ thống sẽ tạo phiếu chuyển kho và đưa vào trạng thái Đang vận chuyển.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Duyệt & Vận chuyển',
          onPress: async () => {
            try {
              setUpdating(true);
              if (transfer.sourceType === 'INTERNAL_ORDER') {
                await api.put(`/internal-orders/${transfer._id}/approve`);
              } else {
                await api.put(`/warehouses/transactions/${transfer._id}/status`, { status: 'APPROVED' });
              }
              Alert.alert('Thành công', 'Đã duyệt yêu cầu chuyển kho!');
              fetchDetail();
            } catch (err: any) {
              Alert.alert('Lỗi', err.response?.data?.message || 'Không thể phê duyệt');
            } finally {
              setUpdating(false);
            }
          },
        },
      ]
    );
  };

  // Handle Action: Complete / Received
  const handleComplete = async () => {
    Alert.alert(
      'Xác nhận đã nhận hàng',
      'Xác nhận kho đích đã nhận đầy đủ hàng hóa? Số lượng sẽ được ghi tăng vào kho đích.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xác nhận Đã nhận hàng',
          onPress: async () => {
            try {
              setUpdating(true);
              await api.put(`/warehouses/transactions/${transfer.transferId || transfer._id}/status`, { status: 'COMPLETED' });
              Alert.alert('Thành công', 'Đã hoàn thành nhập nhận hàng chuyển kho!');
              fetchDetail();
            } catch (err: any) {
              Alert.alert('Lỗi', err.response?.data?.message || 'Không thể cập nhật nhận hàng');
            } finally {
              setUpdating(false);
            }
          },
        },
      ]
    );
  };

  // Handle Action: Reject / Cancel
  const handleReject = async () => {
    Alert.alert(
      'Từ chối chuyển kho',
      'Bạn chắc chắn muốn từ chối / hủy phiếu chuyển kho này?',
      [
        { text: 'Quay lại', style: 'cancel' },
        {
          text: 'Từ chối đơn',
          style: 'destructive',
          onPress: async () => {
            try {
              setUpdating(true);
              if (transfer.sourceType === 'INTERNAL_ORDER') {
                await api.put(`/internal-orders/${transfer._id}/reject`, { rejectionReason: 'Từ chối qua ứng dụng di động' });
              } else {
                await api.put(`/warehouses/transactions/${transfer._id}/status`, { status: 'CANCELLED' });
              }
              Alert.alert('Thành công', 'Đã từ chối phiếu chuyển kho');
              fetchDetail();
            } catch (err: any) {
              Alert.alert('Lỗi', err.response?.data?.message || 'Không thể từ chối');
            } finally {
              setUpdating(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centerBox, { backgroundColor: '#F8FAFC' }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <BaseText variant="body" style={{ marginTop: 12, color: '#64748B' }}>
          Đang tải chi tiết phiếu chuyển...
        </BaseText>
      </View>
    );
  }

  if (!transfer) {
    return (
      <View style={[styles.container, styles.centerBox, { backgroundColor: '#F8FAFC' }]}>
        <Ionicons name="alert-circle-outline" size={48} color="#94A3B8" />
        <BaseText variant="body" style={{ marginTop: 12, color: '#64748B' }}>
          Không tìm thấy dữ liệu phiếu chuyển kho
        </BaseText>
        <TouchableOpacity style={[styles.backBtnAction, { backgroundColor: colors.primary }]} onPress={() => router.back()}>
          <BaseText variant="body" style={{ color: '#FFFFFF', fontWeight: '700' }}>
            Quay lại danh sách
          </BaseText>
        </TouchableOpacity>
      </View>
    );
  }

  const status = transfer.status?.toUpperCase() || 'PENDING';
  const isApproved = ['APPROVED', 'TRANSFER_CREATED', 'SHIPPING'].includes(status);
  const isCompleted = status === 'COMPLETED';
  const isRejected = ['REJECTED', 'CANCELLED'].includes(status);

  // Calculate items summary text matching prompt picture: e.g. "Bia Tiger Lon 330ml / Số lượng: 100 thùng"
  const firstItem = transfer.items && transfer.items.length > 0 ? transfer.items[0] : null;
  const prodObj = firstItem?.productId || {};
  const mainProdName = prodObj.name || firstItem?.productName || 'Hàng hóa chuyển kho';
  const totalQty = (transfer.items || []).reduce((sum: number, i: any) => sum + (i.quantity || 0), 0);
  const unitStr = prodObj.unit || 'thùng';

  return (
    <View style={[styles.container, { backgroundColor: '#F8FAFC' }]}>
      {/* Top Header with System Tone Theme Color */}
      <View style={[styles.headerTop, { backgroundColor: colors.primary, paddingTop: Math.max(insets.top + 8, 44) }]}>
        <TouchableOpacity activeOpacity={0.8} onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <BaseText variant="h2" style={styles.headerTitle}>
          Chi tiết phiếu chuyển kho
        </BaseText>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 32 }]}>
        {/* Main Card (Styled exactly like mockup screenshot) */}
        <View style={styles.mainCard}>
          <View style={styles.infoRow}>
            <BaseText variant="body" style={styles.infoLabel}>Phiếu chuyển:</BaseText>
            <BaseText variant="h3" style={styles.infoValBold}>{transfer.code}</BaseText>
          </View>

          <View style={styles.infoRow}>
            <BaseText variant="body" style={styles.infoLabel}>Ngày tạo:</BaseText>
            <BaseText variant="body" style={styles.infoVal}>
              {dayjs(transfer.createdDate).format('DD/MM/YYYY')}
            </BaseText>
          </View>

          <View style={styles.divider} />

          <View style={styles.infoRow}>
            <BaseText variant="body" style={styles.infoLabel}>Từ kho</BaseText>
            <BaseText variant="body" style={styles.infoValBold}>{transfer.fromWh}</BaseText>
          </View>

          <View style={styles.infoRow}>
            <BaseText variant="body" style={styles.infoLabel}>Đến kho</BaseText>
            <BaseText variant="body" style={styles.infoValBold}>{transfer.toWh}</BaseText>
          </View>

          {/* Vertical Progression Timeline matching mockup screenshot */}
          <View style={styles.verticalTimelineContainer}>

            {/* Step 1: Yêu cầu chuyển */}
            <View style={styles.timelineItem}>
              <View style={styles.leftCol}>
                <View style={[styles.circleIcon, { backgroundColor: colors.primary }]}>
                  <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                </View>
                <View style={[styles.verticalLine, { backgroundColor: isApproved || isCompleted ? colors.primary : '#E2E8F0' }]} />
              </View>

              <View style={styles.rightCol}>
                <View style={styles.stepTitleRow}>
                  <BaseText variant="h3" style={styles.stepTitleText}>
                    Yêu cầu chuyển
                  </BaseText>
                  <View style={styles.docIconBox}>
                    <Ionicons name="document-text-outline" size={14} color="#94A3B8" />
                  </View>
                </View>
                <BaseText variant="caption" style={styles.stepTimeText}>
                  {dayjs(transfer.createdDate).format('DD/MM/YYYY HH:mm')}
                </BaseText>
              </View>
            </View>

            {/* Step 2: Đang vận chuyển */}
            <View style={styles.timelineItem}>
              <View style={styles.leftCol}>
                <View style={[
                  styles.circleIcon,
                  isApproved || isCompleted ? { backgroundColor: colors.primary } : styles.circleInactive
                ]}>
                  <Ionicons
                    name="key-outline"
                    size={13}
                    color={isApproved || isCompleted ? "#FFFFFF" : "#94A3B8"}
                  />
                </View>
                <View style={[styles.verticalLine, { backgroundColor: isCompleted ? colors.primary : '#E2E8F0' }]} />
              </View>

              <View style={styles.rightCol}>
                <View style={styles.stepTitleRow}>
                  <BaseText variant="h3" style={[styles.stepTitleText, !isApproved && !isCompleted && { color: '#94A3B8' }]}>
                    Đang vận chuyển
                  </BaseText>
                  <View style={styles.docIconBox}>
                    <Ionicons name="bus-outline" size={14} color={isApproved || isCompleted ? colors.primary : "#94A3B8"} />
                  </View>
                </View>
                {isApproved || isCompleted ? (
                  <BaseText variant="caption" style={styles.stepTimeText}>
                    {dayjs(transfer.approvedDate || transfer.createdDate).format('DD/MM/YYYY HH:mm')}
                  </BaseText>
                ) : (
                  <BaseText variant="caption" style={[styles.stepTimeText, { color: '#94A3B8' }]}>
                    Chờ phê duyệt xuất kho
                  </BaseText>
                )}
              </View>
            </View>

            {/* Step 3: Đã nhận hàng */}
            <View style={styles.timelineItem}>
              <View style={styles.leftCol}>
                <View style={[
                  styles.circleIcon,
                  isCompleted ? { backgroundColor: colors.primary } : styles.circleInactive
                ]}>
                  <Ionicons
                    name="person-outline"
                    size={13}
                    color={isCompleted ? "#FFFFFF" : "#94A3B8"}
                  />
                </View>
              </View>

              <View style={styles.rightCol}>
                <View style={styles.stepTitleRow}>
                  <BaseText variant="h3" style={[styles.stepTitleText, !isCompleted && { color: '#94A3B8' }]}>
                    Đã nhận hàng
                  </BaseText>
                </View>
                <BaseText variant="caption" style={[styles.stepTimeText, !isCompleted && { color: '#94A3B8' }]}>
                  {isCompleted
                    ? `Đã xác nhận nhập kho (${dayjs(transfer.updatedAt).format('DD/MM/YYYY HH:mm')})`
                    : isRejected
                    ? 'Đã bị từ chối / Hủy đơn'
                    : 'Chờ xác nhận'}
                </BaseText>
              </View>
            </View>

          </View>
        </View>

        {/* Detailed Product List Section */}
        <View style={styles.sectionHeader}>
          <BaseText variant="h3" style={{ fontWeight: '700', color: '#0F172A', fontSize: 14 }}>
            📦 Danh mục sản phẩm ({transfer.items?.length || 0})
          </BaseText>
        </View>

        {(transfer.items || []).map((item: any, idx: number) => {
          const prod = item.productId || {};
          const pName = prod.name || item.productName || `Sản phẩm #${idx + 1}`;
          const pSku = prod.sku || item.productSku || '';
          const pBarcode = prod.barcode || pSku;
          const pImg = getProductImage(prod.images || prod.image || item.images);
          const itemPrice = item.price || prod.priceDistributor || prod.priceBase || 0;
          const subtotal = item.totalPrice || (item.quantity * itemPrice);
          const batchStr = item.batchNumber || (item.batchId?.batchNumber);
          const expiryStr = item.expiryDate || (item.batchId?.expiryDate);

          return (
            <View key={idx} style={styles.prodCard}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  setZoomImage(pImg);
                  setZoomTitle(pName);
                }}
                style={styles.prodImgWrapper}
              >
                <Image source={{ uri: pImg }} style={styles.prodFullImg} resizeMode="cover" />
              </TouchableOpacity>

              <View style={styles.prodDetailCol}>
                <BaseText variant="body" style={{ fontWeight: '700', color: '#1E293B', fontSize: 12.5 }} numberOfLines={1}>
                  {pName}
                </BaseText>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2, flexWrap: 'wrap' }}>
                  {pBarcode ? (
                    <BaseText variant="caption" style={{ color: '#059669', fontSize: 10.5, fontWeight: '600' }}>
                      Barcode: {pBarcode}
                    </BaseText>
                  ) : null}
                  {batchStr && (
                    <BaseText variant="caption" style={{ color: '#64748B', fontSize: 10.5 }}>
                      • Lô: <BaseText variant="caption" style={{ fontWeight: '700', color: '#1E293B', fontSize: 10.5 }}>{batchStr}</BaseText>
                    </BaseText>
                  )}
                  {expiryStr && (
                    <BaseText variant="caption" style={{ color: '#64748B', fontSize: 10.5 }}>
                      • HSD: {dayjs(expiryStr).format('DD/MM/YYYY')}
                    </BaseText>
                  )}
                </View>

                <View style={styles.prodPriceRow}>
                  <BaseText variant="caption" style={{ color: '#475569', fontSize: 11.5 }}>
                    Số lượng: <BaseText variant="caption" style={{ color: '#059669', fontWeight: '700', fontSize: 12 }}>{item.quantity} {prod.unit || 'thùng'}</BaseText>
                  </BaseText>
                  <BaseText variant="body" style={{ fontWeight: '700', color: '#DC2626', fontSize: 12.5 }}>
                    {(subtotal || 0).toLocaleString('vi-VN')} đ
                  </BaseText>
                </View>
              </View>
            </View>
          );
        })}

        {/* Action Buttons */}
        <View style={styles.actionSection}>
          {status === 'PENDING' && (
            <>
              <TouchableOpacity
                activeOpacity={0.85}
                style={[styles.actionBtn, { backgroundColor: colors.primary }]}
                onPress={handleApprove}
                disabled={updating}
              >
                {updating ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" style={{ marginRight: 6 }} />
                    <BaseText variant="body" style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>
                      Phê duyệt & Vận chuyển
                    </BaseText>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                style={[styles.actionBtn, styles.rejectBtn]}
                onPress={handleReject}
                disabled={updating}
              >
                <Ionicons name="close-circle-outline" size={20} color="#DC2626" style={{ marginRight: 6 }} />
                <BaseText variant="body" style={{ color: '#DC2626', fontWeight: '700', fontSize: 15 }}>
                  Từ chối phiếu chuyển
                </BaseText>
              </TouchableOpacity>
            </>
          )}

          {isApproved && (
            <TouchableOpacity
              activeOpacity={0.85}
              style={[styles.actionBtn, { backgroundColor: '#059669' }]}
              onPress={handleComplete}
              disabled={updating}
            >
              {updating ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="cube-outline" size={20} color="#FFFFFF" style={{ marginRight: 6 }} />
                  <BaseText variant="body" style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>
                    Xác nhận đã nhận hàng (Hoàn thành)
                  </BaseText>
                </>
              )}
            </TouchableOpacity>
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
  container: {
    flex: 1,
  },
  centerBox: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
  },
  backBtn: {
    padding: 4,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 17,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  mainCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 3,
  },
  infoLabel: {
    fontSize: 12.5,
    color: '#64748B',
  },
  infoVal: {
    fontSize: 12.5,
    color: '#1E293B',
  },
  infoValBold: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  infoSubVal: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 8,
  },
  verticalTimelineContainer: {
    marginTop: 14,
    paddingLeft: 2,
  },
  timelineItem: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  leftCol: {
    alignItems: 'center',
    width: 26,
  },
  circleIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleInactive: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  verticalLine: {
    width: 2,
    minHeight: 28,
    marginVertical: 2,
  },
  rightCol: {
    flex: 1,
    marginLeft: 10,
    paddingTop: 2,
  },
  stepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepTitleText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  stepTimeText: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  docIconBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeader: {
    marginBottom: 8,
    marginTop: 4,
  },
  prodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 8,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  prodImgWrapper: {
    position: 'relative',
  },
  prodFullImg: {
    width: 42,
    height: 42,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  zoomBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 6,
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prodDetailCol: {
    flex: 1,
    marginLeft: 10,
  },
  skuTag: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  prodPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
    paddingTop: 4,
  },
  actionSection: {
    marginTop: 12,
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  backBtnAction: {
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 8,
  },
});
