import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  TextInput,
  Modal,
  Dimensions,
  Image
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import BaseText from '../components/ui/BaseText';
import BaseCard from '../components/ui/BaseCard';
import BaseInput from '../components/ui/BaseInput';
import ImageZoomModal from '../components/ui/ImageZoomModal';
import { useTheme } from '../hooks/useTheme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import api from '../services/api';
import Toast from 'react-native-toast-message';
import { Calendar } from 'react-native-calendars';
import { useAuth } from '../hooks/useAuth';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const formatDateToVN = (dateStr: string) => {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
};

const formatVND = (num: number | string) => {
  if (num === undefined || num === null) return '';
  const clean = String(num).replace(/[^0-9]/g, '');
  if (!clean) return '';
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

const parseVND = (str: string) => {
  if (!str) return 0;
  const clean = str.replace(/\./g, '').replace(/[^0-9]/g, '');
  return parseFloat(clean) || 0;
};

interface Warehouse {
  _id: string;
  name: string;
  code: string;
  address: string;
  status?: string;
  branchId?: { name: string; code: string };
  capacityPct?: number;
  totalStock?: number;
  staffCount?: number;
  maxCapacity?: number;
}

import NoPermissionGuard from '../components/ui/NoPermissionGuard';
import { useAppPermissions } from '../hooks/useAppPermissions';

export default function BarcodeScanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, spacing, borderRadius } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const { user } = useAuth();
  const { hasPermission, loadingPermissions } = useAppPermissions();


  const userBranchId = (user?.branchId as any)?._id || user?.branchId;
  const isGlobalUser = !userBranchId || ['SUPER_ADMIN', 'CEO', 'DIRECTOR'].includes(user?.role || '') || user?.permissions?.includes('view_all_branches') || user?.permissions?.includes('full_control');

  // Warehouse selection states
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState<Warehouse | null>(null);
  const [searchWh, setSearchWh] = useState('');
  const [loadingWh, setLoadingWh] = useState(false);
  const [visibleWhCount, setVisibleWhCount] = useState(10);

  // Scanner states
  const [scanningActive, setScanningActive] = useState(true);
  const [scannedProduct, setScannedProduct] = useState<any>(null);
  const [loadingProduct, setLoadingProduct] = useState(false);

  // Modals
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [draftModalVisible, setDraftModalVisible] = useState(false);
  const [calendarTarget, setCalendarTarget] = useState<{ itemKey: string; field: 'manufacturingDate' | 'expiryDate' } | null>(null);

  // Zoom Modal States
  const [zoomModalVisible, setZoomModalVisible] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [zoomTitle, setZoomTitle] = useState<string>('');

  // Forms state
  const [importQty, setImportQty] = useState('1');
  const [importBatch, setImportBatch] = useState('');
  const [importPrice, setImportPrice] = useState('');
  const [importMfg, setImportMfg] = useState(new Date().toISOString().split('T')[0]); // YYYY-MM-DD
  const [importExp, setImportExp] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 12);
    return d.toISOString().split('T')[0];
  });
  const [importNotes, setImportNotes] = useState('Quét Barcode Nhập Kho');

  const [exportQty, setExportQty] = useState('1');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [exportNotes, setExportNotes] = useState('Quét Barcode Xuất Kho');
  const [submittingAction, setSubmittingAction] = useState(false);

  // Draft list items state
  interface DraftItem {
    key: string;
    productId: string;
    sku: string;
    name: string;
    unit: string;
    images?: string[];
    quantity: number;
    price: number;
    priceRetail: number;
    priceDistributor: number;
    batchNumber: string;
    manufacturingDate: string; // YYYY-MM-DD
    expiryDate: string; // YYYY-MM-DD
    batches?: any[]; // For exports, so we can select batch from list
    selectedBatchId?: string; // For export, selected batchId
  }
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);

  // Fetch warehouses on init
  useEffect(() => {
    fetchWarehouses();
  }, []);

  const fetchWarehouses = async () => {
    setLoadingWh(true);
    try {
      const response = await api.get('/warehouses');
      const resData = response.data;
      let list: Warehouse[] = [];
      if (resData) {
        if (Array.isArray(resData)) {
          list = resData;
        } else if (resData.data) {
          if (Array.isArray(resData.data)) {
            list = resData.data;
          } else if (resData.data.warehouses && Array.isArray(resData.data.warehouses)) {
            list = resData.data.warehouses;
          }
        }
      }

      const filtered = (isGlobalUser || !userBranchId)
        ? list
        : list.filter((w: any) => {
            const bId = (w.branchId as any)?._id || w.branchId;
            return !bId || bId === userBranchId;
          });

      setWarehouses(filtered);
    } catch (error) {
      console.warn('Failed to load warehouses:', error);
      Alert.alert('Lỗi', 'Không thể tải danh sách kho hàng thực tế.');
    } finally {
      setLoadingWh(false);
    }
  };

  const handleBarcodeScanned = async ({ data }: { data: string }) => {
    if (!scanningActive || loadingProduct || !selectedWarehouse) return;
    setScanningActive(false);
    setLoadingProduct(true);

    try {
      const response = await api.get(`/warehouses/${selectedWarehouse._id}/inventory-by-sku`, {
        params: { sku: data }
      });

      if (response.data?.status === 'success') {
        const prodData = response.data.data;
        setScannedProduct(prodData);
        setImportBatch(`LÔ-${new Date().toISOString().substring(2, 10).replace(/-/g, '')}`);
        setImportPrice(prodData.product.priceBase?.toString() || '');
        if (prodData.batches && prodData.batches.length > 0) {
          setSelectedBatchId(prodData.batches[0].batchId);
        } else {
          setSelectedBatchId('');
        }
      } else {
        Alert.alert('Không tìm thấy', `Sản phẩm với mã SKU "${data}" không tồn tại hoặc chưa được thêm vào hệ thống.`);
        setScanningActive(true);
      }
    } catch (error: any) {
      console.warn('Scan lookup failed:', error);
      const errMsg = error.response?.data?.message || `Không tìm thấy sản phẩm mã: ${data}`;
      Alert.alert(
        'Không tìm thấy sản phẩm',
        errMsg,
        [{ text: 'Quét lại', onPress: () => setScanningActive(true) }]
      );
    } finally {
      setLoadingProduct(false);
    }
  };

  const handleAddToDraft = () => {
    if (!scannedProduct) return;
    const prod = scannedProduct.product;

    // Check if item already exists in draft list
    const exists = draftItems.find(item => item.productId === prod._id);
    if (exists) {
      setDraftItems(prev =>
        prev.map(item => {
          if (item.productId === prod._id) {
            return { ...item, quantity: item.quantity + 1 };
          }
          return item;
        })
      );
      setScannedProduct(null);
      setScanningActive(true);
      Toast.show({
        type: 'success',
        text1: 'Đã tăng số lượng nháp',
        text2: `Tăng số lượng cho sản phẩm ${prod.name}.`
      });
      return;
    }

    const key = `draft-${prod._id}-${Date.now()}`;
    const defaultBatchNo = `LO-${new Date().toISOString().substring(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const defaultMfg = new Date().toISOString().split('T')[0];

    const d = new Date();
    d.setMonth(d.getMonth() + 12);
    const defaultExp = d.toISOString().split('T')[0];

    const newItem: DraftItem = {
      key,
      productId: prod._id,
      sku: prod.sku,
      name: prod.name,
      unit: prod.unitSymbol || prod.unit || 'Cái',
      images: prod.images,
      quantity: 1,
      price: prod.priceBase || 0,
      priceRetail: prod.priceRetail || 0,
      priceDistributor: prod.priceDistributor || 0,
      batchNumber: defaultBatchNo,
      manufacturingDate: defaultMfg,
      expiryDate: defaultExp,
      batches: scannedProduct.batches || [],
      selectedBatchId: scannedProduct.batches && scannedProduct.batches.length > 0 ? scannedProduct.batches[0].batchId : ''
    };

    setDraftItems(prev => [...prev, newItem]);
    // Clear scanned product so camera is ready again
    setScannedProduct(null);
    setScanningActive(true);
    Toast.show({
      type: 'success',
      text1: 'Đã thêm vào nháp',
      text2: `Sản phẩm ${prod.name} đã được thêm vào danh sách.`
    });
  };

  const updateDraftItem = (key: string, field: keyof DraftItem, value: any) => {
    setDraftItems(prev =>
      prev.map(item => {
        if (item.key === key) {
          return { ...item, [field]: value };
        }
        return item;
      })
    );
  };

  const removeDraftItem = (key: string) => {
    setDraftItems(prev => prev.filter(item => item.key !== key));
  };

  const executeBulkImport = async () => {
    if (!selectedWarehouse || draftItems.length === 0) return;

    for (const item of draftItems) {
      if (!item.batchNumber.trim()) {
        Alert.alert('Lỗi', `Vui lòng nhập số lô cho sản phẩm ${item.name}`);
        return;
      }
      if (isNaN(item.quantity) || item.quantity <= 0) {
        Alert.alert('Lỗi', `Vui lòng nhập số lượng hợp lệ lớn hơn 0 cho sản phẩm ${item.name}`);
        return;
      }
    }

    setSubmittingAction(true);
    try {
      const payload = {
        warehouseId: selectedWarehouse._id,
        items: draftItems.map(item => ({
          productId: item.productId,
          quantity: item.quantity,
          price: item.price || 0,
          priceRetail: item.priceRetail || 0,
          priceDistributor: item.priceDistributor || 0,
          batchNumber: item.batchNumber.trim(),
          manufacturingDate: new Date(item.manufacturingDate).toISOString(),
          expiryDate: new Date(item.expiryDate).toISOString()
        })),
        notes: 'Nhập kho hàng loạt từ Scanner di động'
      };

      const response = await api.post('/warehouses/add-stock', payload);
      if (response.data?.status === 'success') {
        Toast.show({
          type: 'success',
          text1: 'Nhập kho hàng loạt thành công',
          text2: `Đã nhập ${draftItems.length} mặt hàng vào kho.`
        });
        setDraftItems([]);
      } else {
        Alert.alert('Lỗi', response.data?.message || 'Có lỗi xảy ra khi nhập kho hàng loạt.');
      }
    } catch (err: any) {
      console.warn(err);
      Alert.alert('Lỗi', err.response?.data?.message || 'Không thể thực hiện nhập kho hàng loạt.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const executeBulkExport = async () => {
    if (!selectedWarehouse || draftItems.length === 0) return;

    for (const item of draftItems) {
      if (isNaN(item.quantity) || item.quantity <= 0) {
        Alert.alert('Lỗi', `Vui lòng nhập số lượng hợp lệ lớn hơn 0 cho sản phẩm ${item.name}`);
        return;
      }
      if (item.batches && item.batches.length > 0 && !item.selectedBatchId) {
        Alert.alert('Lỗi', `Vui lòng chọn lô hàng để xuất cho sản phẩm ${item.name}`);
        return;
      }

      const targetBatch = item.batches?.find(b => b.batchId === item.selectedBatchId);
      if (targetBatch && targetBatch.quantityAvailable < item.quantity) {
        Alert.alert('Lỗi', `Số lượng xuất của ${item.name} (${item.quantity}) vượt quá tồn khả dụng (${targetBatch.quantityAvailable}) trong lô chọn.`);
        return;
      }
    }

    setSubmittingAction(true);
    try {
      const payload = {
        type: 'EXPORT_SALES',
        fromWarehouseId: selectedWarehouse._id,
        partnerName: 'Quét xuất kho hàng loạt',
        notes: 'Xuất kho hàng loạt từ Scanner di động',
        status: 'COMPLETED',
        items: draftItems.map(item => ({
          productId: item.productId,
          batchId: item.selectedBatchId || null,
          quantity: item.quantity,
          price: item.priceRetail || 0
        }))
      };

      const response = await api.post('/warehouses/transactions', payload);
      if (response.data?.status === 'success') {
        Toast.show({
          type: 'success',
          text1: 'Xuất kho hàng loạt thành công',
          text2: `Đã xuất ${draftItems.length} mặt hàng khỏi kho.`
        });
        setDraftItems([]);
      } else {
        Alert.alert('Lỗi', response.data?.message || 'Có lỗi xảy ra khi xuất kho hàng loạt.');
      }
    } catch (err: any) {
      console.warn(err);
      Alert.alert('Lỗi', err.response?.data?.message || 'Không thể thực hiện xuất kho hàng loạt.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const executeImport = async () => {
    if (!selectedWarehouse || !scannedProduct) return;
    const qty = parseInt(importQty);
    if (isNaN(qty) || qty <= 0) {
      Alert.alert('Lỗi', 'Vui lòng nhập số lượng hợp lệ lớn hơn 0');
      return;
    }
    if (!importBatch.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập số lô hàng');
      return;
    }

    setSubmittingAction(true);
    try {
      const payload = {
        warehouseId: selectedWarehouse._id,
        items: [
          {
            productId: scannedProduct.product._id,
            quantity: qty,
            price: parseFloat(importPrice) || scannedProduct.product.priceBase || 0,
            batchNumber: importBatch.trim(),
            manufacturingDate: new Date(importMfg).toISOString(),
            expiryDate: new Date(importExp).toISOString()
          }
        ],
        notes: importNotes
      };

      const response = await api.post('/warehouses/add-stock', payload);
      if (response.data?.status === 'success') {
        Toast.show({
          type: 'success',
          text1: 'Nhập kho thành công',
          text2: `Đã nhập thêm ${qty} ${scannedProduct.product.unit} vào kho.`
        });
        setImportModalVisible(false);
        // Refresh product details
        handleBarcodeScanned({ data: scannedProduct.product.sku });
      } else {
        Alert.alert('Lỗi', response.data?.message || 'Có lỗi xảy ra khi nhập kho.');
      }
    } catch (err: any) {
      console.warn(err);
      Alert.alert('Lỗi', err.response?.data?.message || 'Không thể thực hiện nhập kho.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const executeExport = async () => {
    if (!selectedWarehouse || !scannedProduct) return;
    const qty = parseInt(exportQty);
    if (isNaN(qty) || qty <= 0) {
      Alert.alert('Lỗi', 'Vui lòng nhập số lượng hợp lệ lớn hơn 0');
      return;
    }

    if (scannedProduct.batches.length > 0 && !selectedBatchId) {
      Alert.alert('Lỗi', 'Vui lòng chọn lô hàng để xuất kho');
      return;
    }

    // Check available quantity
    const targetBatch = scannedProduct.batches.find((b: any) => b.batchId === selectedBatchId);
    if (targetBatch && targetBatch.quantityAvailable < qty) {
      Alert.alert('Lỗi', `Số lượng tồn khả dụng trong lô này không đủ (${targetBatch.quantityAvailable} ${scannedProduct.product.unit})`);
      return;
    }

    setSubmittingAction(true);
    try {
      const payload = {
        type: 'EXPORT_SALES',
        fromWarehouseId: selectedWarehouse._id,
        partnerName: 'Quét xuất kho',
        notes: exportNotes,
        status: 'COMPLETED',
        items: [
          {
            productId: scannedProduct.product._id,
            batchId: selectedBatchId || null,
            quantity: qty,
            price: scannedProduct.product.priceRetail || 0
          }
        ]
      };

      const response = await api.post('/warehouses/transactions', payload);
      if (response.data?.status === 'success') {
        Toast.show({
          type: 'success',
          text1: 'Xuất kho thành công',
          text2: `Đã xuất ${qty} ${scannedProduct.product.unit} khỏi kho.`
        });
        setExportModalVisible(false);
        // Refresh product details
        handleBarcodeScanned({ data: scannedProduct.product.sku });
      } else {
        Alert.alert('Lỗi', response.data?.message || 'Có lỗi xảy ra khi xuất kho.');
      }
    } catch (err: any) {
      console.warn(err);
      Alert.alert('Lỗi', err.response?.data?.message || 'Không thể thực hiện xuất kho.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const filteredWarehouses = Array.isArray(warehouses)
    ? warehouses.filter(wh =>
      wh.name?.toLowerCase().includes(searchWh.toLowerCase()) ||
      wh.code?.toLowerCase().includes(searchWh.toLowerCase())
    )
    : [];

  const paginatedWarehouses = filteredWarehouses.slice(0, visibleWhCount);

  // Return to selecting warehouse
  const resetWarehouse = () => {
    setSelectedWarehouse(null);
    setScannedProduct(null);
    setScanningActive(true);
  };

  if (!loadingPermissions && !hasPermission('barcode:scan')) {
    return (
      <NoPermissionGuard
        title="Quét Barcode Kho"
        message="Tài khoản của bạn không được cấp quyền sử dụng máy quét mã vạch / Barcode."
      />
    );
  }

  // Render Choose Warehouse Screen
  if (!selectedWarehouse) {
    return (
      <View style={[styles.container, { backgroundColor: '#F8FAFC' }]}>
        <View style={[styles.header, { backgroundColor: colors.primary, paddingTop: insets.top, height: 52 + insets.top, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={22} color="#FFF" />
          </TouchableOpacity>
          <BaseText variant="h3" style={[styles.headerTitle, { fontSize: 16, fontWeight: '800' }]}>
            Chọn Kho Quét Barcode
          </BaseText>
          <View style={{ width: 40 }} />
        </View>

        <View style={[styles.searchBox, { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingBottom: 0 }]}>
          <View style={{ flex: 1 }}>
            <BaseInput
              placeholder="Tìm kiếm kho hàng..."
              value={searchWh}
              onChangeText={(t) => {
                setSearchWh(t);
                setVisibleWhCount(10); // Reset pagination on search
              }}
            />
          </View>
          <TouchableOpacity
            onPress={fetchWarehouses}
            disabled={loadingWh}
            style={{
              width: 52,
              height: 52,
              borderRadius: 12,
              backgroundColor: '#FAFAFA',
              borderWidth: 1,
              borderColor: '#E2E8F0',
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 1 },
              shadowOpacity: 0.05,
              shadowRadius: 2,
              elevation: 1
            }}
          >
            {loadingWh ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons name="refresh" size={20} color={colors.primary} />
            )}
          </TouchableOpacity>
        </View>

        {loadingWh ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.scrollList}>
            {paginatedWarehouses.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="cube-outline" size={48} color="#94A3B8" />
                <BaseText color="textSecondary" style={{ marginTop: 12 }}>
                  Không tìm thấy kho hàng nào
                </BaseText>
              </View>
            ) : (
              <>
                {paginatedWarehouses.map((wh) => (
                  <TouchableOpacity
                    key={wh._id}
                    activeOpacity={0.85}
                    onPress={() => setSelectedWarehouse(wh)}
                  >
                    <BaseCard style={styles.warehouseCard}>
                      {/* Header Row */}
                      <View style={styles.whHeader}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <View style={[styles.badge, { backgroundColor: colors.primary + '12', marginRight: 8 }]}>
                            <BaseText variant="caption" style={{ color: colors.primary, fontWeight: '800', fontSize: 11 }}>
                              {wh.code}
                            </BaseText>
                          </View>

                          <View style={[styles.statusBadge, { backgroundColor: wh.status === 'ACTIVE' ? '#E6F4EA' : '#FCE8E6', marginRight: 8 }]}>
                            <BaseText variant="caption" style={{ color: wh.status === 'ACTIVE' ? '#137333' : '#C5221F', fontWeight: '800', fontSize: 10 }}>
                              {wh.status === 'ACTIVE' ? 'Hoạt động' : 'Tạm dừng'}
                            </BaseText>
                          </View>
                        </View>

                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <BaseText variant="caption" style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>
                            Chi tiết
                          </BaseText>
                          <Ionicons name="arrow-forward" size={14} color={colors.primary} style={{ marginLeft: 4 }} />
                        </View>
                      </View>

                      {/* Title & Subtitle */}
                      <BaseText variant="h3" style={{ fontWeight: '800', color: '#064e3b', marginTop: 8, fontSize: 16 }}>
                        {wh.name}
                      </BaseText>
                      <BaseText variant="caption" style={{ fontWeight: '800', color: '#64748B', fontSize: 10, marginTop: 2, letterSpacing: 0.5 }}>
                        {((wh.branchId as any)?.name || 'KHU VỰC KHÁC').toUpperCase()}
                      </BaseText>

                      {/* Address */}
                      <View style={styles.whAddressRow}>
                        <Ionicons name="location-outline" size={13} color="#64748B" style={{ marginRight: 4 }} />
                        <BaseText variant="caption" color="textSecondary" numberOfLines={2} style={{ flex: 1, fontSize: 11.5 }}>
                          {wh.address || 'Không có địa chỉ'}
                        </BaseText>
                      </View>

                      {/* Capacity Progress Bar */}
                      <View style={styles.capacityHeaderRow}>
                        <BaseText variant="caption" style={{ color: '#475569', fontWeight: '700', fontSize: 11 }}>
                          Sức chứa kho
                        </BaseText>
                        <BaseText variant="caption" style={{ color: '#137333', fontWeight: '800', fontSize: 11 }}>
                          {wh.capacityPct || 0}%
                        </BaseText>
                      </View>

                      {/* Thin Horizontal Progress Bar */}
                      <View style={styles.progressBarBg}>
                        <View style={[styles.progressBarFill, { width: `${wh.capacityPct || 0}%`, backgroundColor: '#137333' }]} />
                      </View>

                      {/* Metrics Panel Grid */}
                      <View style={styles.metricsPanel}>
                        <View style={styles.metricColumn}>
                          <BaseText variant="caption" style={styles.metricLabel}>ĐANG CHỨA</BaseText>
                          <BaseText variant="body" style={styles.metricValue}>
                            {(wh.totalStock || 0).toLocaleString()}
                          </BaseText>
                        </View>

                        <View style={styles.metricDivider} />

                        <View style={styles.metricColumn}>
                          <BaseText variant="caption" style={styles.metricLabel}>NHÂN VIÊN</BaseText>
                          <BaseText variant="body" style={styles.metricValue}>
                            {wh.staffCount || 0}
                          </BaseText>
                        </View>

                        <View style={styles.metricDivider} />

                        <View style={styles.metricColumn}>
                          <BaseText variant="caption" style={styles.metricLabel}>SỨC CHỨA</BaseText>
                          <BaseText variant="body" style={styles.metricValue}>
                            {(wh.maxCapacity || 50000).toLocaleString()}
                          </BaseText>
                        </View>
                      </View>
                    </BaseCard>
                  </TouchableOpacity>
                ))}

                {filteredWarehouses.length > visibleWhCount && (
                  <TouchableOpacity
                    style={[styles.loadMoreBtn, { borderColor: colors.primary + '30', borderRadius: borderRadius.md }]}
                    onPress={() => setVisibleWhCount(prev => prev + 10)}
                  >
                    <BaseText style={[styles.loadMoreText, { color: colors.primary }]}>Xem thêm kho hàng</BaseText>
                    <Ionicons name="chevron-down" size={16} color={colors.primary} style={{ marginLeft: 4 }} />
                  </TouchableOpacity>
                )}
              </>
            )}
          </ScrollView>
        )}
      </View>
    );
  }

  // Camera permissions view
  if (!permission) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.centerContainer}>
        <Ionicons name="camera-outline" size={60} color="#64748B" />
        <BaseText variant="h3" style={{ textAlign: 'center', marginTop: 16, paddingHorizontal: 40 }}>
          Ứng dụng cần quyền sử dụng Camera để quét mã vạch sản phẩm.
        </BaseText>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: colors.primary, marginTop: 24 }]}
          onPress={requestPermission}
        >
          <BaseText style={{ color: '#FFF', fontWeight: 'bold' }}>Cấp Quyền Camera</BaseText>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* 1. Full Screen Camera Live Feed */}
      <View style={StyleSheet.absoluteFillObject}>
        <CameraView
          style={StyleSheet.absoluteFillObject}
          facing="back"
          onBarcodeScanned={handleBarcodeScanned}
        />

        {/* Transparent dark frame overlay with clear center target */}
        <View style={[styles.overlayTop, { height: 100 + insets.top }]} />
        <View style={styles.overlayRow}>
          <View style={styles.overlaySide} />
          {/* Target box */}
          <View style={styles.targetFrame}>
            <View style={styles.cornerTL} />
            <View style={styles.cornerTR} />
            <View style={styles.cornerBL} />
            <View style={styles.cornerBR} />
            {scanningActive && <View style={styles.scanLine} />}
          </View>
          <View style={styles.overlaySide} />
        </View>
        <View style={styles.overlayBottom} />
      </View>

      {/* 2. Floating Header bar */}
      <View style={[styles.header, { backgroundColor: 'rgba(6, 78, 59, 0.85)', paddingTop: insets.top, height: 52 + insets.top, borderBottomLeftRadius: 16, borderBottomRightRadius: 16, position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 }]}>
        <TouchableOpacity onPress={resetWarehouse} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#FFF" />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <BaseText variant="h3" style={[styles.headerTitle, { fontSize: 16, fontWeight: '800' }]}>
            Quét mã vạch
          </BaseText>
          <BaseText variant="caption" style={{ color: '#A7F3D0', fontWeight: '700', fontSize: 10, marginTop: -2 }}>
            Kho: {selectedWarehouse.name}
          </BaseText>
        </View>
        <TouchableOpacity
          onPress={() => setScanningActive(true)}
          style={[styles.backButton, { opacity: scanningActive ? 0.3 : 1 }]}
          disabled={scanningActive}
        >
          <Ionicons name="scan-circle-outline" size={26} color="#FFF" />
        </TouchableOpacity>
      </View>

      {/* 3. Floating Bottom Details Box */}
      <View style={[styles.bottomDetailsBox, { maxHeight: '68%', paddingBottom: 16 + insets.bottom }]}>
        {/* Modern Bottom Sheet Handle bar */}
        <View style={{ width: 40, height: 4, backgroundColor: 'rgba(255, 255, 255, 0.25)', borderRadius: 2, alignSelf: 'center', marginBottom: 12 }} />

        {loadingProduct ? (
          <BaseCard style={styles.productCard}>
            <View style={{ paddingVertical: 40, alignItems: 'center' }}>
              <ActivityIndicator size="small" color={colors.primary} />
              <BaseText variant="caption" color="textSecondary" style={{ marginTop: 8 }}>
                Đang tìm sản phẩm...
              </BaseText>
            </View>
          </BaseCard>
        ) : scannedProduct ? (
          <BaseCard style={styles.productCard}>
            <BaseText variant="h3" style={{ fontWeight: '800', color: '#1E293B', marginBottom: 12 }}>
              Sản phẩm vừa quét
            </BaseText>

            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              {(() => {
                const images = scannedProduct.product.images;
                if (images && images.length > 0) {
                  const imgPath = images[0];
                  const imgUri = imgPath.startsWith('http')
                    ? imgPath
                    : `${api.defaults.baseURL?.replace(/\/api\/?$/, '')}${imgPath.startsWith('/') ? '' : '/'}${imgPath}`;

                  return (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => {
                        setZoomImageUrl(imgUri);
                        setZoomTitle(scannedProduct.product.name || 'Ảnh sản phẩm');
                        setZoomModalVisible(true);
                      }}
                    >
                      <Image
                        source={{ uri: imgUri }}
                        style={styles.productImage}
                        resizeMode="cover"
                      />
                    </TouchableOpacity>
                  );
                }
                return (
                  <View style={styles.productIconFrame}>
                    <Ionicons name="cube" size={28} color={colors.primary} />
                  </View>
                );
              })()}
              <View style={{ flex: 1 }}>
                <BaseText variant="body" style={{ fontWeight: '800', color: '#0F172A', fontSize: 14.5 }}>
                  {scannedProduct.product.name}
                </BaseText>
                <BaseText variant="caption" color="textSecondary" style={{ marginTop: 2, fontWeight: '700', fontSize: 11 }}>
                  SKU: {scannedProduct.product.sku}
                </BaseText>

                <View style={styles.totalRow}>
                  <BaseText variant="caption" color="textSecondary">Tổng tồn thực tế:</BaseText>
                  <BaseText variant="caption" style={{ fontWeight: '900', color: colors.primary, marginLeft: 6 }}>
                    {scannedProduct.totalActual} {scannedProduct.product.unitSymbol || scannedProduct.product.unit}
                  </BaseText>
                </View>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.btnAddToDraft, { backgroundColor: colors.primary, marginTop: 16 }]}
              onPress={handleAddToDraft}
            >
              <Ionicons name="add-circle-outline" size={20} color="#FFF" style={{ marginRight: 6 }} />
              <BaseText style={{ color: '#FFF', fontWeight: 'bold', fontSize: 14 }}>
                THÊM VÀO KHO NHÁP
              </BaseText>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ alignSelf: 'center', marginTop: 12, paddingVertical: 4 }}
              onPress={() => {
                setScannedProduct(null);
                setScanningActive(true);
              }}
            >
              <BaseText style={{ color: '#FDA4AF', fontWeight: '700', fontSize: 12, textDecorationLine: 'underline' }}>
                Hủy bỏ / Tiếp tục quét sản phẩm khác
              </BaseText>
            </TouchableOpacity>
          </BaseCard>
        ) : (
          /* Summary of Draft list */
          <View style={{ paddingVertical: 8, alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%', alignItems: 'center', marginBottom: 12 }}>
              <BaseText variant="h3" style={{ fontWeight: '800', color: '#FFF', fontSize: 15 }}>
                Hàng nháp chờ lưu
              </BaseText>
              <BaseText style={{ color: '#A7F3D0', fontWeight: '700', fontSize: 12 }}>
                Đã quét: {draftItems.length} sp
              </BaseText>
            </View>

            {draftItems.length === 0 ? (
              <View style={{ paddingVertical: 24, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(255, 255, 255, 0.1)', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
                  <Ionicons name="barcode-outline" size={28} color="#A7F3D0" />
                </View>
                <BaseText style={{ fontWeight: '800', color: '#A7F3D0', fontSize: 13, marginBottom: 4 }}>
                  Đang chờ quét mã vạch...
                </BaseText>
                <BaseText style={{ textAlign: 'center', color: '#D1FAE5', paddingHorizontal: 20, fontSize: 11, lineHeight: 16 }}>
                  Hướng camera vào mã vạch sản phẩm và bấm "Thêm vào kho nháp" để chỉnh sửa hàng loạt.
                </BaseText>
              </View>
            ) : (
              <View style={{ width: '100%', alignItems: 'center' }}>
                <TouchableOpacity
                  style={{
                    width: '100%',
                    height: 48,
                    borderRadius: 24,
                    backgroundColor: '#F59E0B',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 8,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.2,
                    shadowRadius: 4,
                    elevation: 3
                  }}
                  onPress={() => setDraftModalVisible(true)}
                >
                  <Ionicons name="create-outline" size={20} color="#FFF" style={{ marginRight: 8 }} />
                  <BaseText style={{ color: '#FFF', fontWeight: '900', fontSize: 14 }}>
                    XEM &amp; SỬA HÀNG NHÁP ({draftItems.length}) 📝
                  </BaseText>
                </TouchableOpacity>
                <BaseText style={{ color: '#A7F3D0', fontSize: 11, fontStyle: 'italic', textAlign: 'center' }}>
                  Đang chờ quét sản phẩm tiếp theo...
                </BaseText>
              </View>
            )}
          </View>
        )}
      </View>

      {/* DRAFT ITEMS FULL SCREEN MODAL */}
      <Modal visible={draftModalVisible} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={[styles.modalContent, { height: '85%' }]}>
            <View style={styles.modalHeader}>
              <BaseText variant="h3" style={{ fontWeight: '800', color: '#0F172A' }}>
                Hàng nháp chờ lưu ({draftItems.length})
              </BaseText>
              <TouchableOpacity onPress={() => setDraftModalVisible(false)} style={{ padding: 4 }}>
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            {draftItems.length === 0 ? (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
                <Ionicons name="copy-outline" size={50} color="#94A3B8" />
                <BaseText variant="h3" style={{ marginTop: 12, fontWeight: '700', color: '#64748B' }}>
                  Danh sách nháp trống
                </BaseText>
                <BaseText variant="caption" color="textSecondary" style={{ textAlign: 'center', marginTop: 8 }}>
                  Hãy đóng bảng này và hướng camera quét mã vạch sản phẩm để gom hàng nháp.
                </BaseText>
              </View>
            ) : (
              <ScrollView style={{ flex: 1, padding: 16 }} showsVerticalScrollIndicator={false}>
                {draftItems.map((item) => (
                  <View key={item.key} style={[styles.draftCard, { borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 }]}>
                    {/* Product Header */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                        {item.images && item.images.length > 0 ? (
                          <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => {
                              const imgUri = item.images![0].startsWith('http')
                                ? item.images![0]
                                : `${api.defaults.baseURL?.replace(/\/api\/?$/, '')}${item.images![0].startsWith('/') ? '' : '/'}${item.images![0]}`;
                              setZoomImageUrl(imgUri);
                              setZoomTitle(item.name || 'Ảnh sản phẩm');
                              setZoomModalVisible(true);
                            }}
                          >
                            <Image source={{ uri: item.images[0].startsWith('http') ? item.images[0] : `${api.defaults.baseURL?.replace(/\/api\/?$/, '')}${item.images[0].startsWith('/') ? '' : '/'}${item.images[0]}` }} style={styles.draftImage} />
                          </TouchableOpacity>
                        ) : (
                          <View style={styles.draftIconFrame}>
                            <Ionicons name="cube" size={18} color="#064e3b" />
                          </View>
                        )}
                        <View style={{ flex: 1, marginLeft: 8 }}>
                          <BaseText style={{ fontWeight: '800', color: '#0F172A', fontSize: 13 }} numberOfLines={1}>
                            {item.name}
                          </BaseText>
                          <BaseText style={{ color: '#64748B', fontWeight: '700', fontSize: 10 }}>
                            SKU: {item.sku} ({item.unit})
                          </BaseText>
                        </View>
                      </View>
                      <TouchableOpacity onPress={() => removeDraftItem(item.key)} style={{ padding: 4 }}>
                        <Ionicons name="trash-outline" size={18} color="#EF4444" />
                      </TouchableOpacity>
                    </View>

                    {/* Inputs Fields */}
                    <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 8 }}>
                      {/* Row 1: Qty and Price */}
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                        <View style={{ width: '46%' }}>
                          <BaseText style={{ fontSize: 10, fontWeight: '700', color: '#475569', marginBottom: 2 }}>Số lượng</BaseText>
                          <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 6, height: 32 }}>
                            <TouchableOpacity
                              onPress={() => updateDraftItem(item.key, 'quantity', Math.max(1, item.quantity - 1))}
                              style={{ width: 28, height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F5F9', borderTopLeftRadius: 5, borderBottomLeftRadius: 5 }}
                            >
                              <Ionicons name="remove" size={14} color="#334155" />
                            </TouchableOpacity>
                            <TextInput
                              keyboardType="numeric"
                              value={item.quantity.toString()}
                              onChangeText={(t) => {
                                const val = parseInt(t) || 1;
                                updateDraftItem(item.key, 'quantity', val);
                              }}
                              style={{ flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '700', color: '#0F172A', padding: 0 }}
                            />
                            <TouchableOpacity
                              onPress={() => updateDraftItem(item.key, 'quantity', item.quantity + 1)}
                              style={{ width: 28, height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F5F9', borderTopRightRadius: 5, borderBottomRightRadius: 5 }}
                            >
                              <Ionicons name="add" size={14} color="#334155" />
                            </TouchableOpacity>
                          </View>
                        </View>

                        <View style={{ width: '50%' }}>
                          <BaseText style={{ fontSize: 10, fontWeight: '700', color: '#475569', marginBottom: 2 }}>Giá nhập (đ)</BaseText>
                          <TextInput
                            keyboardType="numeric"
                            value={formatVND(item.price)}
                            onChangeText={(t) => {
                              const val = parseVND(t);
                              updateDraftItem(item.key, 'price', val);
                            }}
                            style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 6, height: 32, fontSize: 12, fontWeight: '700', color: '#0F172A', paddingHorizontal: 8, paddingVertical: 0 }}
                          />
                        </View>
                      </View>

                      {/* Row 1.5: Selling Prices (Retail & Distributor) */}
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                        <View style={{ width: '48%' }}>
                          <BaseText style={{ fontSize: 10, fontWeight: '700', color: '#475569', marginBottom: 2 }}>Giá bán lẻ (đ)</BaseText>
                          <TextInput
                            keyboardType="numeric"
                            value={formatVND(item.priceRetail)}
                            onChangeText={(t) => {
                              const val = parseVND(t);
                              updateDraftItem(item.key, 'priceRetail', val);
                            }}
                            style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 6, height: 32, fontSize: 12, fontWeight: '700', color: '#0F172A', paddingHorizontal: 8, paddingVertical: 0 }}
                          />
                        </View>

                        <View style={{ width: '48%' }}>
                          <BaseText style={{ fontSize: 10, fontWeight: '700', color: '#475569', marginBottom: 2 }}>Giá đại lý (đ)</BaseText>
                          <TextInput
                            keyboardType="numeric"
                            value={formatVND(item.priceDistributor)}
                            onChangeText={(t) => {
                              const val = parseVND(t);
                              updateDraftItem(item.key, 'priceDistributor', val);
                            }}
                            style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 6, height: 32, fontSize: 12, fontWeight: '700', color: '#0F172A', paddingHorizontal: 8, paddingVertical: 0 }}
                          />
                        </View>
                      </View>

                      {/* Row 2: Batch number & Batch selection for export */}
                      <View style={{ marginBottom: 8 }}>
                        <BaseText style={{ fontSize: 10, fontWeight: '700', color: '#475569', marginBottom: 2 }}>Số lô nhập / Chọn lô xuất</BaseText>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <TextInput
                            value={item.batchNumber}
                            onChangeText={(t) => updateDraftItem(item.key, 'batchNumber', t.toUpperCase())}
                            style={{ flex: 1, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 6, height: 32, fontSize: 12, fontWeight: '700', color: '#0F172A', paddingHorizontal: 8, paddingVertical: 0 }}
                          />
                          <TouchableOpacity
                            onPress={() => {
                              const newBatch = `LO-${new Date().toISOString().substring(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
                              updateDraftItem(item.key, 'batchNumber', newBatch);
                            }}
                            style={{ marginLeft: 6, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', borderRadius: 6, height: 32, width: 32, alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Ionicons name="flash" size={14} color="#059669" />
                          </TouchableOpacity>
                        </View>

                        {item.batches && item.batches.length > 0 && (
                          <View style={{ marginTop: 4, backgroundColor: '#F8FAFC', padding: 6, borderRadius: 6, borderWidth: 1, borderColor: '#E2E8F0' }}>
                            <BaseText style={{ fontSize: 9, fontWeight: '700', color: '#475569', marginBottom: 2 }}>Chọn lô để xuất hàng:</BaseText>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                              {item.batches.map((b: any) => {
                                const isSelected = item.selectedBatchId === b.batchId;
                                return (
                                  <TouchableOpacity
                                    key={b.batchId}
                                    onPress={() => {
                                      updateDraftItem(item.key, 'selectedBatchId', b.batchId);
                                      updateDraftItem(item.key, 'batchNumber', b.batchNumber);
                                    }}
                                    style={{
                                      paddingHorizontal: 8,
                                      paddingVertical: 4,
                                      borderRadius: 4,
                                      borderWidth: 1,
                                      borderColor: isSelected ? colors.primary : '#E2E8F0',
                                      backgroundColor: isSelected ? colors.primary + '10' : '#FFF',
                                      marginRight: 6
                                    }}
                                  >
                                    <BaseText style={{ fontSize: 9.5, fontWeight: '800', color: isSelected ? colors.primary : '#334155' }}>
                                      Lô: {b.batchNumber} (Tồn: {b.quantityAvailable})
                                    </BaseText>
                                  </TouchableOpacity>
                                );
                              })}
                            </ScrollView>
                          </View>
                        )}
                      </View>

                      {/* Row 3: NSX & HSD dates */}
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <View style={{ width: '48%' }}>
                          <BaseText style={{ fontSize: 10, fontWeight: '700', color: '#475569', marginBottom: 2 }}>Ngày sản xuất (NSX)</BaseText>
                          <TouchableOpacity
                            onPress={() => setCalendarTarget({ itemKey: item.key, field: 'manufacturingDate' })}
                            style={{
                              borderWidth: 1,
                              borderColor: '#CBD5E1',
                              borderRadius: 6,
                              height: 32,
                              flexDirection: 'row',
                              alignItems: 'center',
                              paddingHorizontal: 8,
                              backgroundColor: '#FFF'
                            }}
                          >
                            <Ionicons name="calendar-outline" size={14} color="#64748B" style={{ marginRight: 6 }} />
                            <BaseText style={{ fontSize: 12, fontWeight: '600', color: '#0F172A' }}>
                              {formatDateToVN(item.manufacturingDate)}
                            </BaseText>
                          </TouchableOpacity>
                        </View>

                        <View style={{ width: '48%' }}>
                          <BaseText style={{ fontSize: 10, fontWeight: '700', color: '#475569', marginBottom: 2 }}>Hạn sử dụng (HSD)</BaseText>
                          <TouchableOpacity
                            onPress={() => setCalendarTarget({ itemKey: item.key, field: 'expiryDate' })}
                            style={{
                              borderWidth: 1,
                              borderColor: '#CBD5E1',
                              borderRadius: 6,
                              height: 32,
                              flexDirection: 'row',
                              alignItems: 'center',
                              paddingHorizontal: 8,
                              backgroundColor: '#FFF'
                            }}
                          >
                            <Ionicons name="calendar-outline" size={14} color="#64748B" style={{ marginRight: 6 }} />
                            <BaseText style={{ fontSize: 12, fontWeight: '600', color: '#0F172A' }}>
                              {formatDateToVN(item.expiryDate)}
                            </BaseText>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  </View>
                ))}
              </ScrollView>
            )}

            {/* Sticky Footer */}
            <View style={{ padding: 16, borderTopWidth: 1, borderTopColor: '#E2E8F0', backgroundColor: '#F8FAFC' }}>
              {draftItems.length > 0 && (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                  <TouchableOpacity
                    style={[styles.btnAction, styles.btnImport, { flex: 1 }]}
                    onPress={async () => {
                      await executeBulkImport();
                      setDraftModalVisible(false);
                    }}
                    disabled={submittingAction}
                  >
                    {submittingAction ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <>
                        <Ionicons name="download-outline" size={16} color="#FFF" style={{ marginRight: 6 }} />
                        <BaseText style={styles.btnActionText}>NHẬP HÀNG LOẠT</BaseText>
                      </>
                    )}
                  </TouchableOpacity>
                  {/* tạm đóng lại nút này */}
                  {/* <TouchableOpacity
                    style={[styles.btnAction, styles.btnExport, { flex: 0.48 }]}
                    onPress={async () => {
                      await executeBulkExport();
                      setDraftModalVisible(false);
                    }}
                    disabled={submittingAction}
                  >
                    {submittingAction ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <>
                        <Ionicons name="arrow-up-outline" size={16} color="#FFF" style={{ marginRight: 6 }} />
                        <BaseText style={styles.btnActionText}>XUẤT HÀNG LOẠT</BaseText>
                      </>
                    )}
                  </TouchableOpacity> */}
                </View>
              )}

              <TouchableOpacity
                style={{
                  height: 48,
                  borderRadius: 24,
                  backgroundColor: '#64748B',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                onPress={() => setDraftModalVisible(false)}
              >
                <Ionicons name="camera-outline" size={20} color="#FFF" style={{ marginRight: 6 }} />
                <BaseText style={{ color: '#FFF', fontWeight: 'bold', fontSize: 14 }}>
                  TẠM ĐÓNG &amp; QUÉT TIẾP 📷
                </BaseText>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ══════ MODAL DATE PICKER FOR DRAFT ITEMS ══════ */}
      <Modal visible={calendarTarget !== null} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={[styles.modalContent, { paddingBottom: 20, backgroundColor: '#FFF' }]}>
            <View style={styles.modalHeader}>
              <BaseText variant="h3" style={{ fontWeight: '800', color: '#0F172A' }}>
                Chọn {calendarTarget?.field === 'manufacturingDate' ? 'ngày sản xuất' : 'hạn sử dụng'}
              </BaseText>
              <TouchableOpacity onPress={() => setCalendarTarget(null)}>
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>
            <Calendar
              current={(() => {
                if (!calendarTarget) return undefined;
                const item = draftItems.find(i => i.key === calendarTarget.itemKey);
                return item ? (calendarTarget.field === 'manufacturingDate' ? item.manufacturingDate : item.expiryDate) : undefined;
              })()}
              onDayPress={(day) => {
                if (calendarTarget) {
                  updateDraftItem(calendarTarget.itemKey, calendarTarget.field, day.dateString);
                  setCalendarTarget(null);
                }
              }}
              theme={{
                selectedDayBackgroundColor: colors.primary,
                todayTextColor: colors.primary,
                arrowColor: colors.primary,
              }}
            />
          </View>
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
  header: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  backButton: {
    padding: 16,
  },
  headerTitle: {
    fontWeight: 'bold',
    color: '#FFF',
    textAlign: 'center',
  },
  searchBox: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  scrollList: {
    padding: 16,
  },
  warehouseCard: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 8,
  },
  whHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  whAddressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  capacityHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 4,
  },
  progressBarBg: {
    height: 6,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressBarFill: {
    height: 6,
    borderRadius: 3,
  },
  metricsPanel: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginTop: 6,
  },
  metricColumn: {
    alignItems: 'center',
    flex: 1,
  },
  metricLabel: {
    fontSize: 9,
    color: '#94A3B8',
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  metricValue: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '800',
    marginTop: 2,
  },
  metricDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 80,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  actionBtn: {
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 8,
  },
  scannerWrapper: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#000',
  },
  overlayTop: {
    height: (SCREEN_HEIGHT - 64 - 220) / 2 - 110,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  overlayBottom: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  overlayRow: {
    flexDirection: 'row',
    height: 220,
  },
  overlaySide: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  targetFrame: {
    width: 260,
    height: 220,
    position: 'relative',
  },
  cornerTL: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 24,
    height: 24,
    borderLeftWidth: 4,
    borderTopWidth: 4,
    borderColor: '#FFF',
  },
  cornerTR: {
    position: 'absolute',
    right: 0,
    top: 0,
    width: 24,
    height: 24,
    borderRightWidth: 4,
    borderTopWidth: 4,
    borderColor: '#FFF',
  },
  cornerBL: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: 24,
    height: 24,
    borderLeftWidth: 4,
    borderBottomWidth: 4,
    borderColor: '#FFF',
  },
  cornerBR: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 24,
    height: 24,
    borderRightWidth: 4,
    borderBottomWidth: 4,
    borderColor: '#FFF',
  },
  scanLine: {
    height: 2,
    backgroundColor: '#10B981',
    width: '100%',
    position: 'absolute',
    top: '50%',
  },
  bottomDetailsBox: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(6, 78, 59, 0.95)', // rich translucent forest green
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 16,
    zIndex: 10,
  },
  productCard: {
    padding: 16,
    borderRadius: 16,
  },
  productIconFrame: {
    width: 54,
    height: 54,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  productImage: {
    width: 54,
    height: 54,
    borderRadius: 12,
    marginRight: 12,
    backgroundColor: '#F1F5F9',
  },
  batchesInfoContainer: {
    marginTop: 8,
    backgroundColor: '#F8FAFC',
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  batchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  btnAction: {
    flex: 0.48,
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnImport: {
    backgroundColor: '#10B981',
  },
  btnExport: {
    backgroundColor: '#EF4444',
  },
  btnActionText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
  draftCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  draftImage: {
    width: 36,
    height: 36,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
  },
  draftIconFrame: {
    width: 36,
    height: 36,
    borderRadius: 6,
    backgroundColor: '#E6F4EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnAddToDraft: {
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalSubmitBtn: {
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  pickerWrapper: {
    maxHeight: 180,
  },
  pickerItem: {
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    marginBottom: 8,
  },
  loadMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderWidth: 1,
    marginTop: 8,
    marginBottom: 24,
  },
  loadMoreText: {
    fontWeight: '700',
    fontSize: 13,
  }
});
