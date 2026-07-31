import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  FlatList,
  TextInput,
  Image,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';

import { useTheme } from '../../hooks/useTheme';
import BaseText from '../../components/ui/BaseText';
import NoPermissionGuard from '../../components/ui/NoPermissionGuard';
import ImageZoomModal from '../../components/ui/ImageZoomModal';
import api from '../../services/api';
import { API_URL } from '../../src/config/env';
import { useAppPermissions } from '../../hooks/useAppPermissions';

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

export default function CreateTransferScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  const [loadingData, setLoadingData] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Master data
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  // Selected values
  const [sourceWhId, setSourceWhId] = useState<string>('');
  const [destWhId, setDestWhId] = useState<string>('');
  const [branchId, setBranchId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [referenceDoc, setReferenceDoc] = useState<string>('');
  const [eta, setEta] = useState<string>('');

  const formatDateVN = (d: Date) => {
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const parseVNDateToISO = (dateStr: string) => {
    if (!dateStr || !dateStr.trim()) return undefined;
    const clean = dateStr.trim();
    if (clean.includes('/')) {
      const parts = clean.split('/');
      if (parts.length === 3) {
        const day = parts[0].padStart(2, '0');
        const month = parts[1].padStart(2, '0');
        const year = parts[2];
        return `${year}-${month}-${day}`;
      }
    }
    return clean;
  };

  const handleEtaTextChange = (text: string) => {
    const cleaned = text.replace(/\D/g, '');
    if (cleaned.length === 0) {
      setEta('');
      return;
    }
    if (cleaned.length <= 2) {
      setEta(cleaned);
    } else if (cleaned.length <= 4) {
      setEta(`${cleaned.slice(0, 2)}/${cleaned.slice(2)}`);
    } else {
      setEta(`${cleaned.slice(0, 2)}/${cleaned.slice(2, 4)}/${cleaned.slice(4, 8)}`);
    }
  };

  // Selected product items: map of productId -> quantity
  const [selectedItems, setSelectedItems] = useState<{ [productId: string]: { product: any; quantity: number } }>({});

  // Source warehouse inventory state
  const [sourceInventory, setSourceInventory] = useState<any[]>([]);
  const [stockMap, setStockMap] = useState<{ [productId: string]: number }>({});
  const [loadingInventory, setLoadingInventory] = useState(false);

  // Product search filter
  const [prodSearch, setProdSearch] = useState('');

  // Camera Barcode Scanner State
  const [permission, requestPermission] = useCameraPermissions();
  const [scannerVisible, setScannerVisible] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [scannedLock, setScannedLock] = useState(false);

  // Warehouse Picker Modal State
  const [whPickerMode, setWhPickerMode] = useState<'source' | 'dest' | null>(null);
  const [whSearch, setWhSearch] = useState('');

  // Scanned Product Result Modal
  const [scannedResult, setScannedResult] = useState<any>(null);
  const [scannedQty, setScannedQty] = useState<number>(1);

  // Image zoom modal
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [zoomTitle, setZoomTitle] = useState<string>('');

  const fetchMasterData = useCallback(async () => {
    try {
      setLoadingData(true);
      const [whRes, branchRes, prodRes] = await Promise.allSettled([
        api.get('/warehouses'),
        api.get('/warehouses/branches'),
        api.get('/products', { params: { limit: 500 } }),
      ]);

      if (whRes.status === 'fulfilled' && whRes.value.data) {
        const val = whRes.value.data;
        const rawWh =
          val?.data?.warehouses ||
          val?.warehouses ||
          (Array.isArray(val?.data) ? val.data : null) ||
          (Array.isArray(val) ? val : []);
        const whList = Array.isArray(rawWh) ? rawWh : [];
        setWarehouses(whList);

        if (whList.length > 0) {
          const hq = whList.find((w: any) => w.name?.toLowerCase().includes('trụ sở') || w.name?.toLowerCase().includes('trung tâm'));
          const defaultSource = hq || whList[0];
          if (defaultSource) setSourceWhId(defaultSource._id);

          if (whList.length > 1) {
            const dest = whList.find((w: any) => w._id !== defaultSource._id);
            if (dest) setDestWhId(dest._id);
          }
        }
      }

      if (branchRes.status === 'fulfilled' && branchRes.value.data) {
        const val = branchRes.value.data;
        const rawB =
          val?.data?.branches ||
          val?.branches ||
          (Array.isArray(val?.data) ? val.data : null) ||
          (Array.isArray(val) ? val : []);
        const bList = Array.isArray(rawB) ? rawB : [];
        setBranches(bList);
        if (bList.length > 0) setBranchId(bList[0]._id);
      }

      if (prodRes.status === 'fulfilled' && prodRes.value.data) {
        const val = prodRes.value.data;
        const rawP =
          val?.data?.products ||
          val?.products ||
          (Array.isArray(val?.data) ? val.data : null) ||
          (Array.isArray(val) ? val : []);
        const pList = Array.isArray(rawP) ? rawP : [];
        setProducts(pList);
      }
    } catch (err) {
      console.error('Lỗi tải dữ liệu khởi tạo:', err);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    fetchMasterData();
  }, [fetchMasterData]);

  // Fetch inventory for selected source warehouse
  const fetchSourceWarehouseInventory = useCallback(async (whId: string) => {
    if (!whId) {
      setSourceInventory([]);
      setStockMap({});
      return;
    }
    try {
      setLoadingInventory(true);
      const res = await api.get(`/warehouses/${whId}/inventory`);
      const invItems = res.data?.data?.inventory || res.data?.inventory || [];

      const map: { [pId: string]: number } = {};
      const prodMap: { [pId: string]: any } = {};

      invItems.forEach((inv: any) => {
        const p = inv.productId;
        if (!p || !p._id) return;
        const pId = p._id.toString();
        const avail = Math.max(0, (inv.quantityActual || 0) - (inv.quantityReserved || 0) - (inv.quantityInTransit || 0));

        map[pId] = (map[pId] || 0) + avail;

        if (!prodMap[pId]) {
          prodMap[pId] = {
            _id: pId,
            name: p.name,
            sku: p.sku,
            barcode: p.barcode || p.sku,
            unit: p.unit || (p.unitId?.name || 'thùng'),
            priceDistributor: p.priceDistributor || p.priceBase || 0,
            priceBase: p.priceBase || 0,
            images: p.images || (p.image ? [p.image] : []),
          };
        }
      });

      setStockMap(map);

      // Extract products with available inventory > 0
      const availableProds = Object.values(prodMap).filter((p: any) => (map[p._id] || 0) > 0);
      setSourceInventory(availableProds);
    } catch (err) {
      console.warn('Lỗi lấy tồn kho xuất:', err);
      setSourceInventory([]);
      setStockMap({});
    } finally {
      setLoadingInventory(false);
    }
  }, []);

  // Fetch inventory whenever source warehouse changes & reset selection
  useEffect(() => {
    if (sourceWhId) {
      setSelectedItems({});
      fetchSourceWarehouseInventory(sourceWhId);
    }
  }, [sourceWhId, fetchSourceWarehouseInventory]);

  // Update item quantity with stock limit check
  const handleQuantityChange = (product: any, delta: number) => {
    const pId = product._id;
    const maxAvailable = stockMap[pId] || 0;

    setSelectedItems((prev) => {
      const current = prev[pId]?.quantity || 0;
      const nextQty = current + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[pId];
        return copy;
      }
      if (maxAvailable > 0 && nextQty > maxAvailable) {
        Alert.alert('Cảnh báo', `Số lượng xuất vượt quá tồn kho khả dụng (${maxAvailable} ${product.unit || 'thùng'}) trong kho xuất.`);
        return prev;
      }
      return {
        ...prev,
        [pId]: { product, quantity: nextQty },
      };
    });
  };

  const handleQuantityInput = (product: any, text: string) => {
    const val = parseInt(text, 10);
    const pId = product._id;
    const maxAvailable = stockMap[pId] || 0;

    setSelectedItems((prev) => {
      if (isNaN(val) || val <= 0) {
        const copy = { ...prev };
        delete copy[pId];
        return copy;
      }
      if (maxAvailable > 0 && val > maxAvailable) {
        Alert.alert('Cảnh báo', `Số lượng xuất vượt quá tồn kho khả dụng (${maxAvailable} ${product.unit || 'thùng'}) trong kho xuất.`);
        return prev;
      }
      return {
        ...prev,
        [pId]: { product, quantity: val },
      };
    });
  };

  // Handle Open Barcode Scanner
  const handleOpenScanner = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        Alert.alert('Cần quyền truy cập', 'Vui lòng cấp quyền camera để quét mã vạch sản phẩm.');
        return;
      }
    }
    setScannedLock(false);
    setScannerVisible(true);
  };

  // Handle Scanned Barcode Data
  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (scannedLock || !data) return;
    setScannedLock(true);

    const cleanData = data.trim();

    // Find product in current available list
    const found = productListToUse.find((p: any) => {
      const bCode = (p.barcode || '').trim().toLowerCase();
      const sku = (p.sku || '').trim().toLowerCase();
      const target = cleanData.toLowerCase();
      return bCode === target || sku === target;
    });

    if (found) {
      setProdSearch(found.name);
      const currentCartQty = selectedItems[found._id]?.quantity || 0;
      setScannedResult(found);
      setScannedQty(currentCartQty > 0 ? currentCartQty : 1);
    } else {
      Alert.alert('Không tìm thấy', `Mã vạch "${cleanData}" không thuộc danh sách tồn kho xuất đang chọn.`, [
        { text: 'Thử lại', onPress: () => setScannedLock(false) },
        { text: 'Đóng', onPress: () => setScannerVisible(false) }
      ]);
    }
  };

  // Add Scanned Product to Transfer Order
  const handleAddScannedToCart = () => {
    if (!scannedResult) return;
    const maxAvailable = stockMap[scannedResult._id] || 0;
    if (maxAvailable > 0 && scannedQty > maxAvailable) {
      Alert.alert('Cảnh báo', `Số lượng nhập (${scannedQty}) vượt quá tồn kho khả dụng (${maxAvailable} ${scannedResult.unit || 'thùng'}) trong kho xuất.`);
      return;
    }

    setSelectedItems((prev) => ({
      ...prev,
      [scannedResult._id]: { product: scannedResult, quantity: scannedQty },
    }));

    setScannedResult(null);
    setScannedLock(false);
  };

  // Submit new transfer / internal order
  const handleSubmit = async () => {
    const itemsList = Object.values(selectedItems);
    if (itemsList.length === 0) {
      Alert.alert('Cảnh báo', 'Vui lòng chọn ít nhất 1 sản phẩm để chuyển kho');
      return;
    }
    if (!sourceWhId || !destWhId) {
      Alert.alert('Cảnh báo', 'Vui lòng chọn kho xuất hàng và kho nhận hàng');
      return;
    }
    if (sourceWhId === destWhId) {
      Alert.alert('Cảnh báo', 'Kho xuất hàng và Kho nhận hàng không được trùng nhau');
      return;
    }

    try {
      setSubmitting(true);
      const payloadItems = itemsList.map(({ product, quantity }) => ({
        productId: product._id,
        quantity,
        price: product.priceDistributor || product.priceBase || 0,
        discountPercent: 0,
      }));

      const res = await api.post('/warehouses/transactions', {
        type: 'TRANSFER',
        fromWarehouseId: sourceWhId,
        toWarehouseId: destWhId,
        items: payloadItems,
        referenceDoc: referenceDoc.trim() || undefined,
        eta: parseVNDateToISO(eta),
        notes: notes || 'Tạo phiếu chuyển kho từ ứng dụng di động',
        status: 'PENDING',
      });

      if (res.data?.status === 'success' || res.status === 200 || res.status === 201) {
        Alert.alert('Thành công', 'Đã tạo phiếu chuyển kho thành công!', [
          {
            text: 'OK',
            onPress: () => router.replace('/transfers' as any),
          },
        ]);
      }
    } catch (err: any) {
      console.error('Lỗi tạo phiếu chuyển kho:', err);
      Alert.alert('Lỗi', err.response?.data?.message || 'Không thể tạo phiếu chuyển kho');
    } finally {
      setSubmitting(false);
    }
  };

  const sourceWh = warehouses.find((w: any) => w._id === sourceWhId);
  const destWh = warehouses.find((w: any) => w._id === destWhId);

  const filteredWarehouses = warehouses.filter((w: any) => {
    if (!whSearch.trim()) return true;
    const q = whSearch.toLowerCase();
    const nameStr = (w.name || '').toLowerCase();
    const branchStr = (w.branchId?.name || '').toLowerCase();
    return nameStr.includes(q) || branchStr.includes(q);
  });

  // Filter products based on inventory in selected source warehouse
  const productListToUse = sourceInventory.length > 0 ? sourceInventory : products;

  const filteredProducts = productListToUse.filter((p) => {
    if (!prodSearch.trim()) return true;
    const q = prodSearch.toLowerCase();
    const barcodeStr = (p.barcode || p.sku || '').toLowerCase();
    return (p.name || '').toLowerCase().includes(q) || barcodeStr.includes(q);
  });

  const totalSelectedQty = Object.values(selectedItems).reduce((s, item) => s + item.quantity, 0);
  const totalSelectedValue = Object.values(selectedItems).reduce((s, item) => {
    const price = item.product.priceDistributor || item.product.priceBase || 0;
    return s + price * item.quantity;
  }, 0);

  return (
    <View style={[styles.container, { backgroundColor: '#F8FAFC' }]}>
      {/* Top Header Bar using System Tone Theme Colors */}
      <View style={[styles.headerTop, { backgroundColor: colors.primary, paddingTop: Math.max(insets.top + 8, 44) }]}>
        <TouchableOpacity activeOpacity={0.8} onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <BaseText variant="h2" style={styles.headerTitle}>
          Tạo phiếu chuyển kho
        </BaseText>
        <View style={{ width: 32 }} />
      </View>

      {loadingData ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <BaseText variant="body" style={{ marginTop: 12, color: '#64748B' }}>
            Đang tải dữ liệu kho & sản phẩm...
          </BaseText>
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 100 }]}>
          {/* Warehouse Selection Card */}
          <View style={styles.card}>
            <BaseText variant="h3" style={styles.cardTitle}>
              🏢 Thông Tin Kho Chuyển
            </BaseText>

            <View style={styles.verticalRouteBox}>
              {/* Source Warehouse Row */}
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.whRouteRow}
                onPress={() => {
                  setWhSearch('');
                  setWhPickerMode('source');
                }}
              >
                <View style={[styles.whRouteDot, { backgroundColor: '#10B981' }]}>
                  <Ionicons name="log-out-outline" size={14} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <BaseText variant="caption" style={{ color: '#64748B', fontSize: 11, fontWeight: '600' }}>
                    Từ kho (Kho xuất)
                  </BaseText>
                  <BaseText variant="body" style={{ fontWeight: '700', color: '#0F172A', fontSize: 13.5, marginTop: 2 }} numberOfLines={1}>
                    {sourceWh?.name || 'Chọn kho xuất...'}
                  </BaseText>
                </View>
                <View style={styles.changeBtn}>
                  <BaseText variant="caption" style={{ color: '#2563EB', fontWeight: '700', fontSize: 12 }}>
                    Đổi kho
                  </BaseText>
                  <Ionicons name="chevron-forward" size={14} color="#2563EB" style={{ marginLeft: 2 }} />
                </View>
              </TouchableOpacity>

              {/* Connecting Line */}
              <View style={styles.routeConnector}>
                <View style={styles.connectorLine} />
              </View>

              {/* Destination Warehouse Row */}
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.whRouteRow}
                onPress={() => {
                  setWhSearch('');
                  setWhPickerMode('dest');
                }}
              >
                <View style={[styles.whRouteDot, { backgroundColor: '#2563EB' }]}>
                  <Ionicons name="log-in-outline" size={14} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <BaseText variant="caption" style={{ color: '#64748B', fontSize: 11, fontWeight: '600' }}>
                    Đến kho (Kho nhận)
                  </BaseText>
                  <BaseText variant="body" style={{ fontWeight: '700', color: '#0F172A', fontSize: 13.5, marginTop: 2 }} numberOfLines={1}>
                    {destWh?.name || 'Chọn kho nhận...'}
                  </BaseText>
                </View>
                <View style={styles.changeBtn}>
                  <BaseText variant="caption" style={{ color: '#2563EB', fontWeight: '700', fontSize: 12 }}>
                    Đổi kho
                  </BaseText>
                  <Ionicons name="chevron-forward" size={14} color="#2563EB" style={{ marginLeft: 2 }} />
                </View>
              </TouchableOpacity>
            </View>

            {/* Reference Doc & ETA Inputs */}
            <View style={{ marginTop: 12, gap: 10 }}>
              <View>
                <BaseText variant="caption" style={styles.fieldLabel}>Số chứng từ kèm theo (không bắt buộc):</BaseText>
                <View style={styles.inputContainer}>
                  <Ionicons name="document-text-outline" size={16} color="#64748B" style={{ marginRight: 8 }} />
                  <TextInput
                    placeholder="Ví dụ: HD-00123, HD-CHUYENKHO..."
                    placeholderTextColor="#94A3B8"
                    style={styles.textInputStyle}
                    value={referenceDoc}
                    onChangeText={setReferenceDoc}
                  />
                </View>
              </View>

              <View>
                <BaseText variant="caption" style={styles.fieldLabel}>Ngày giao dự kiến (ETA):</BaseText>
                <View style={styles.inputContainer}>
                  <Ionicons name="calendar-outline" size={16} color="#64748B" style={{ marginRight: 8 }} />
                  <TextInput
                    placeholder="DD/MM/YYYY (Ví dụ: 30/07/2026)"
                    placeholderTextColor="#94A3B8"
                    style={styles.textInputStyle}
                    value={eta}
                    onChangeText={handleEtaTextChange}
                    keyboardType="numeric"
                    maxLength={10}
                  />
                </View>
                {/* Quick Date Presets */}
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    style={styles.presetChip}
                    onPress={() => {
                      setEta(formatDateVN(new Date()));
                    }}
                  >
                    <BaseText variant="caption" style={styles.presetChipText}>Hôm nay</BaseText>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.7}
                    style={styles.presetChip}
                    onPress={() => {
                      setEta(formatDateVN(new Date(Date.now() + 86400000)));
                    }}
                  >
                    <BaseText variant="caption" style={styles.presetChipText}>Ngày mai</BaseText>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.7}
                    style={styles.presetChip}
                    onPress={() => {
                      setEta(formatDateVN(new Date(Date.now() + 3 * 86400000)));
                    }}
                  >
                    <BaseText variant="caption" style={styles.presetChipText}>+3 Ngày</BaseText>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* Notes Input */}
            <BaseText variant="caption" style={[styles.fieldLabel, { marginTop: 12 }]}>Ghi chú phiếu chuyển:</BaseText>
            <TextInput
              placeholder="Nhập ghi chú hoặc lý do chuyển kho..."
              placeholderTextColor="#94A3B8"
              style={styles.notesInput}
              value={notes}
              onChangeText={setNotes}
            />
          </View>

          {/* Product Selection Section */}
          <View style={styles.card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <BaseText variant="h3" style={styles.cardTitle} numberOfLines={1}>
                📦 Chọn sản phẩm <BaseText variant="caption" style={{ color: '#64748B', fontWeight: '600', fontSize: 12 }}>({filteredProducts.length} khả dụng)</BaseText>
              </BaseText>
              {totalSelectedQty > 0 && (
                <View style={[styles.qtyBadge, { backgroundColor: colors.primary }]}>
                  <BaseText variant="caption" style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 11.5 }}>
                    Đã chọn: {totalSelectedQty}
                  </BaseText>
                </View>
              )}
            </View>

            {/* Product Search Bar + Camera Scanner Button */}
            <View style={styles.searchRow}>
              <View style={styles.searchBar}>
                <Ionicons name="search-outline" size={18} color="#94A3B8" style={{ marginRight: 8 }} />
                <TextInput
                  placeholder="Tìm tên hoặc mã Barcode..."
                  placeholderTextColor="#94A3B8"
                  style={styles.searchInput}
                  value={prodSearch}
                  onChangeText={setProdSearch}
                />
                {prodSearch ? (
                  <TouchableOpacity onPress={() => setProdSearch('')} style={{ padding: 4 }}>
                    <Ionicons name="close-circle" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                ) : null}
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={handleOpenScanner}
                style={[styles.scanBtn, { backgroundColor: colors.primary }]}
              >
                <Ionicons name="barcode-outline" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {/* Product Items List (Showing Source Warehouse Inventory) */}
            {loadingInventory ? (
              <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={colors.primary} />
                <BaseText variant="caption" style={{ marginTop: 8, color: '#64748B' }}>
                  Đang kiểm tra tồn kho xuất...
                </BaseText>
              </View>
            ) : filteredProducts.length === 0 ? (
              <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                <Ionicons name="archive-outline" size={36} color="#CBD5E1" />
                <BaseText variant="body" style={{ marginTop: 8, color: '#64748B', fontWeight: '600' }}>
                  Kho xuất này hiện không có sản phẩm nào khả dụng
                </BaseText>
              </View>
            ) : (
              filteredProducts.slice(0, 50).map((prod) => {
                const pImg = getProductImage(prod.images || prod.image);
                const selectedQty = selectedItems[prod._id]?.quantity || 0;
                const price = prod.priceDistributor || prod.priceBase || 0;
                const availableStock = stockMap[prod._id] ?? 0;

                return (
                  <View key={prod._id} style={[styles.prodCard, selectedQty > 0 && styles.prodCardSelected]}>
                    {/* Top Info Area: Image + Product Name & Barcode/Unit Chips */}
                    <View style={styles.prodTopRow}>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => {
                          setZoomImage(pImg);
                          setZoomTitle(prod.name);
                        }}
                      >
                        <Image source={{ uri: pImg }} style={styles.prodImg} />
                      </TouchableOpacity>

                      <View style={styles.prodInfoBox}>
                        <BaseText variant="body" style={styles.prodTitle} numberOfLines={2}>
                          {prod.name}
                        </BaseText>
                        <View style={styles.tagRow}>
                          <View style={styles.skuChip}>
                            <BaseText variant="caption" style={styles.skuChipText}>
                              SKU: {prod.sku || 'N/A'}
                            </BaseText>
                          </View>
                          <View style={styles.unitChip}>
                            <BaseText variant="caption" style={styles.unitText}>
                              {prod.unit || 'thùng'}
                            </BaseText>
                          </View>
                        </View>
                      </View>
                    </View>

                    {/* Bottom Action Area: Stock & Price on Left | Counter Controls on Right */}
                    <View style={styles.prodBottomRow}>
                      <View style={styles.stockPriceCol}>
                        {availableStock > 0 ? (
                          <View style={styles.stockBadge}>
                            <Ionicons name="cube-outline" size={12} color="#2563EB" style={{ marginRight: 4 }} />
                            <BaseText variant="caption" style={styles.stockText}>
                              Tồn kho xuất: <BaseText variant="caption" style={{ fontWeight: '700', color: '#1D4ED8' }}>{availableStock}</BaseText> {prod.unit || 'thùng'}
                            </BaseText>
                          </View>
                        ) : null}
                        <BaseText variant="body" style={styles.priceText}>
                          {(price || 0).toLocaleString('vi-VN')} đ
                        </BaseText>
                      </View>

                      {/* Quantity Plus/Minus Controller */}
                      <View style={styles.counterBox}>
                        <TouchableOpacity
                          activeOpacity={0.7}
                          disabled={selectedQty === 0}
                          style={[styles.countBtn, selectedQty === 0 && styles.countBtnDisabled]}
                          onPress={() => handleQuantityChange(prod, -1)}
                        >
                          <Ionicons name="remove" size={15} color={selectedQty === 0 ? "#CBD5E1" : "#0F172A"} />
                        </TouchableOpacity>

                        <TextInput
                          keyboardType="numeric"
                          style={styles.qtyInput}
                          value={selectedQty > 0 ? selectedQty.toString() : '0'}
                          onChangeText={(txt) => handleQuantityInput(prod, txt)}
                        />

                        <TouchableOpacity
                          activeOpacity={0.7}
                          style={[styles.countBtn, { backgroundColor: colors.primary }]}
                          onPress={() => handleQuantityChange(prod, 1)}
                        >
                          <Ionicons name="add" size={15} color="#FFFFFF" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>
      )}

      {/* Floating Bottom Submission Bar */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 24 : 12) + 8 }]}>
        <View>
          <BaseText variant="caption" style={{ color: '#64748B' }}>
            Tổng số lượng: <BaseText variant="caption" style={{ fontWeight: '700', color: '#0F172A' }}>{totalSelectedQty}</BaseText>
          </BaseText>
          <BaseText variant="h3" style={{ fontWeight: '800', color: '#DC2626', fontSize: 17 }}>
            {(totalSelectedValue || 0).toLocaleString('vi-VN')} đ
          </BaseText>
        </View>

        <TouchableOpacity
          activeOpacity={0.88}
          disabled={submitting || totalSelectedQty === 0}
          style={[
            styles.submitBtn,
            { backgroundColor: colors.primary },
            (submitting || totalSelectedQty === 0) && { opacity: 0.5 },
          ]}
          onPress={handleSubmit}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="send" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
              <BaseText variant="body" style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>
                Tạo phiếu chuyển
              </BaseText>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Full Image Zoom Modal */}
      <ImageZoomModal
        visible={!!zoomImage}
        imageUrl={zoomImage}
        title={zoomTitle}
        onClose={() => setZoomImage(null)}
      />

      {/* Warehouse Search & Picker Modal */}
      <Modal visible={!!whPickerMode} animationType="slide" transparent onRequestClose={() => setWhPickerMode(null)}>
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity style={StyleSheet.absoluteFillObject} activeOpacity={1} onPress={() => setWhPickerMode(null)} />
          <View style={[styles.sheetContainer, { maxHeight: '85%', paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 24 : 12) + 16 }]}>
            <View style={styles.dragPill} />

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <BaseText variant="h3" style={{ fontSize: 15.5, fontWeight: '700', color: '#0F172A' }}>
                {whPickerMode === 'source' ? '🏢 Chọn Kho Xuất (Kho Hàng Đi)' : '🏬 Chọn Kho Nhận (Kho Hàng Đến)'}
              </BaseText>
              <TouchableOpacity onPress={() => setWhPickerMode(null)} style={{ padding: 4 }}>
                <Ionicons name="close-circle" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            {/* Search Warehouse Input */}
            <View style={styles.modalSearchBar}>
              <Ionicons name="search-outline" size={18} color="#94A3B8" style={{ marginRight: 8 }} />
              <TextInput
                placeholder="Tìm tên kho hoặc chi nhánh..."
                placeholderTextColor="#94A3B8"
                style={{ flex: 1, fontSize: 13, color: '#0F172A', height: 40 }}
                value={whSearch}
                onChangeText={setWhSearch}
              />
              {whSearch ? (
                <TouchableOpacity onPress={() => setWhSearch('')} style={{ padding: 4 }}>
                  <Ionicons name="close" size={16} color="#94A3B8" />
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Warehouse List */}
            <ScrollView contentContainerStyle={{ paddingVertical: 6, paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 36 : 20) + 48, gap: 8 }} showsVerticalScrollIndicator={false}>
              {filteredWarehouses.length === 0 ? (
                <View style={{ paddingVertical: 30, alignItems: 'center' }}>
                  <Ionicons name="business-outline" size={36} color="#CBD5E1" />
                  <BaseText variant="body" style={{ color: '#64748B', marginTop: 8 }}>
                    Không tìm thấy kho phù hợp
                  </BaseText>
                </View>
              ) : (
                filteredWarehouses.map((wh) => {
                  const isCurrentSource = sourceWhId === wh._id;
                  const isCurrentDest = destWhId === wh._id;
                  const isSelected = whPickerMode === 'source' ? isCurrentSource : isCurrentDest;
                  const isDisabled = whPickerMode === 'dest' ? isCurrentSource : (whPickerMode === 'source' ? isCurrentDest : false);

                  return (
                    <TouchableOpacity
                      key={wh._id}
                      activeOpacity={0.7}
                      disabled={isDisabled}
                      onPress={() => {
                        if (whPickerMode === 'source') {
                          setSourceWhId(wh._id);
                        } else {
                          setDestWhId(wh._id);
                        }
                        setWhPickerMode(null);
                      }}
                      style={[
                        styles.whItemCard,
                        isSelected && { borderColor: colors.primary, backgroundColor: '#F0FDF4' },
                        isDisabled && { opacity: 0.45, backgroundColor: '#F8FAFC' },
                      ]}
                    >
                      <View style={[styles.whItemIconCircle, isSelected && { backgroundColor: colors.primary }]}>
                        <Ionicons
                          name={whPickerMode === 'source' ? 'log-out-outline' : 'log-in-outline'}
                          size={18}
                          color={isSelected ? '#FFFFFF' : '#64748B'}
                        />
                      </View>
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <BaseText variant="body" style={{ fontWeight: '700', color: '#0F172A', fontSize: 13.5 }}>
                          {wh.name}
                        </BaseText>
                        {wh.branchId?.name && (
                          <BaseText variant="caption" style={{ color: '#64748B', fontSize: 11, marginTop: 2 }}>
                            Chi nhánh: {wh.branchId.name}
                          </BaseText>
                        )}
                      </View>

                      {isSelected && (
                        <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
                      )}
                      {isDisabled && (
                        <BaseText variant="caption" style={{ color: '#94A3B8', fontSize: 11, fontStyle: 'italic' }}>
                          Đã chọn kho xuất
                        </BaseText>
                      )}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Barcode Scanner Modal */}
      <Modal visible={scannerVisible} animationType="slide" onRequestClose={() => setScannerVisible(false)}>
        <View style={{ flex: 1, backgroundColor: '#000000' }}>
          <CameraView
            style={StyleSheet.absoluteFillObject}
            facing="back"
            enableTorch={torchOn}
            onBarcodeScanned={scannedLock ? undefined : handleBarcodeScanned}
          />
          {/* Scanner Overlay Box */}
          <View style={styles.scannerOverlay}>
            {/* Top Bar */}
            <View style={[styles.scannerHeader, { paddingTop: Math.max(insets.top + 8, 44) }]}>
              <TouchableOpacity onPress={() => setScannerVisible(false)} style={styles.scanCloseBtn}>
                <Ionicons name="close" size={26} color="#FFFFFF" />
              </TouchableOpacity>
              <BaseText variant="h3" style={{ color: '#FFFFFF', fontWeight: '700' }}>
                Quét mã Barcode sản phẩm
              </BaseText>
              <TouchableOpacity onPress={() => setTorchOn(!torchOn)} style={styles.scanCloseBtn}>
                <Ionicons name={torchOn ? 'flash' : 'flash-outline'} size={22} color={torchOn ? '#F59E0B' : '#FFFFFF'} />
              </TouchableOpacity>
            </View>

            {/* Target Box */}
            <View style={styles.targetContainer}>
              <View style={styles.targetFrame}>
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />
              </View>
            </View>

            {/* Bottom Info */}
            <View style={[styles.scannerFooter, { paddingBottom: Math.max(insets.bottom + 20, 40) }]}>
              <BaseText variant="body" style={{ color: '#FFFFFF', textAlign: 'center', fontWeight: '600' }}>
                Căn chỉnh mã vạch sản phẩm vào giữa khung hình
              </BaseText>
              <BaseText variant="caption" style={{ color: '#94A3B8', textAlign: 'center', marginTop: 4 }}>
                Hệ thống sẽ tự động nhận diện và cộng số lượng sản phẩm vào phiếu
              </BaseText>
            </View>
          </View>
        </View>
      </Modal>

      {/* Scanned Product Sheet Modal */}
      <Modal
        visible={!!scannedResult}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setScannedResult(null);
          setScannedLock(false);
        }}
      >
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFillObject}
            activeOpacity={1}
            onPress={() => {
              setScannedResult(null);
              setScannedLock(false);
            }}
          />
          <View style={styles.sheetContainer}>
            {/* Top Drag Pill */}
            <View style={styles.dragPill} />

            {/* Header / Success Indicator */}
            <View style={styles.sheetHeader}>
              <View style={styles.successIconCircle}>
                <Ionicons name="checkmark-circle" size={24} color="#059669" />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <BaseText variant="h3" style={{ fontSize: 16, fontWeight: '700', color: '#0F172A' }}>
                  Đã nhận diện mã vạch!
                </BaseText>
                <BaseText variant="caption" style={{ color: '#64748B', fontSize: 11.5 }}>
                  Kiểm tra thông tin & chọn số lượng xuất
                </BaseText>
              </View>
            </View>

            {/* Product Card Details */}
            {scannedResult && (
              <View style={styles.sheetProdCard}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                  <Image source={{ uri: getProductImage(scannedResult.images || scannedResult.image) }} style={styles.sheetProdImg} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <BaseText variant="body" style={{ fontWeight: '700', color: '#0F172A', fontSize: 14 }} numberOfLines={2}>
                      {scannedResult.name}
                    </BaseText>

                    <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                      {scannedResult.sku && (
                        <View style={styles.skuChip}>
                          <BaseText variant="caption" style={styles.skuChipText}>
                            SKU: {scannedResult.sku}
                          </BaseText>
                        </View>
                      )}
                      <View style={styles.unitChip}>
                        <BaseText variant="caption" style={styles.unitText}>
                          {scannedResult.unit || 'thùng'}
                        </BaseText>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                      <BaseText variant="caption" style={{ color: '#2563EB', fontWeight: '700', fontSize: 12 }}>
                        Tồn khả dụng: {stockMap[scannedResult._id] ?? 0} {scannedResult.unit || 'thùng'}
                      </BaseText>
                      <BaseText variant="body" style={{ color: '#DC2626', fontWeight: '700', fontSize: 15 }}>
                        {((scannedResult.priceDistributor || scannedResult.priceBase || 0) * scannedQty).toLocaleString('vi-VN')} đ
                      </BaseText>
                    </View>
                  </View>
                </View>

                {/* Quantity Control Section */}
                <View style={styles.sheetQtyRow}>
                  <BaseText variant="caption" style={{ fontWeight: '700', color: '#334155', fontSize: 13 }}>
                    Số lượng xuất:
                  </BaseText>

                  <View style={styles.sheetCounterBox}>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      disabled={scannedQty <= 1}
                      style={[styles.sheetCountBtn, scannedQty <= 1 && styles.countBtnDisabled]}
                      onPress={() => setScannedQty(Math.max(1, scannedQty - 1))}
                    >
                      <Ionicons name="remove" size={18} color={scannedQty <= 1 ? "#CBD5E1" : "#0F172A"} />
                    </TouchableOpacity>

                    <TextInput
                      keyboardType="numeric"
                      style={styles.sheetQtyInput}
                      value={scannedQty.toString()}
                      onChangeText={(txt) => {
                        const val = parseInt(txt, 10);
                        setScannedQty(isNaN(val) ? 1 : Math.max(1, val));
                      }}
                    />

                    <TouchableOpacity
                      activeOpacity={0.7}
                      style={[styles.sheetCountBtn, { backgroundColor: colors.primary }]}
                      onPress={() => {
                        const maxAvail = stockMap[scannedResult._id] || 0;
                        if (maxAvail > 0 && scannedQty >= maxAvail) {
                          Alert.alert('Cảnh báo', `Đã đạt giới hạn tồn kho khả dụng (${maxAvail} ${scannedResult.unit || 'thùng'}).`);
                          return;
                        }
                        setScannedQty(scannedQty + 1);
                      }}
                    >
                      <Ionicons name="add" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}

            {/* Action Buttons */}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.sheetSecBtn}
                onPress={() => {
                  setScannedResult(null);
                  setScannedLock(false);
                }}
              >
                <Ionicons name="scan-outline" size={18} color="#475569" style={{ marginRight: 4 }} />
                <BaseText variant="body" style={{ color: '#475569', fontWeight: '700', fontSize: 13.5 }}>
                  Quét tiếp
                </BaseText>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                style={[styles.sheetPriBtn, { backgroundColor: colors.primary }]}
                onPress={handleAddScannedToCart}
              >
                <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" style={{ marginRight: 6 }} />
                <BaseText variant="body" style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14 }}>
                  Thêm vào phiếu ({scannedQty})
                </BaseText>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  fieldLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
    marginBottom: 6,
  },
  chipScroll: {
    gap: 8,
    paddingBottom: 4,
  },
  whChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  whChipText: {
    fontSize: 12.5,
    color: '#475569',
  },
  notesInput: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  qtyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 42,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
  },
  scanBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scannerOverlay: {
    flex: 1,
    justifyContent: 'space-between',
  },
  scannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  scanCloseBtn: {
    padding: 6,
  },
  targetContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetFrame: {
    width: 250,
    height: 250,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderColor: '#22C55E',
  },
  cornerTL: { top: -2, left: -2, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 8 },
  cornerTR: { top: -2, right: -2, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 8 },
  cornerBL: { bottom: -2, left: -2, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 8 },
  cornerBR: { bottom: -2, right: -2, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 8 },
  scannerFooter: {
    paddingHorizontal: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingTop: 16,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 10,
  },
  dragPill: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  successIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetProdCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sheetProdImg: {
    width: 64,
    height: 64,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  sheetQtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  sheetCounterBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 3,
  },
  sheetCountBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetQtyInput: {
    width: 48,
    textAlign: 'center',
    fontWeight: 'bold',
    fontSize: 16,
    color: '#0F172A',
  },
  sheetSecBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  sheetPriBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderRadius: 12,
  },
  prodCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  prodCardSelected: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  prodTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  prodImg: {
    width: 54,
    height: 54,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  prodInfoBox: {
    flex: 1,
    marginLeft: 12,
  },
  prodTitle: {
    fontWeight: '700',
    color: '#0F172A',
    fontSize: 13.5,
    lineHeight: 18,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  barcodeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  barcodeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#047857',
  },
  skuChip: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  skuChipText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
  },
  unitChip: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  unitText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  prodBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  stockPriceCol: {
    flex: 1,
    marginRight: 8,
  },
  stockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  stockText: {
    fontSize: 11.5,
    color: '#2563EB',
  },
  priceText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#DC2626',
  },
  counterBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 2,
  },
  countBtn: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  countBtnDisabled: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  qtyInput: {
    width: 36,
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 14,
    color: '#0F172A',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  loadingBox: {
    paddingTop: 80,
    alignItems: 'center',
  },
  verticalRouteBox: {
    marginTop: 10,
  },
  whRouteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  whRouteDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  routeConnector: {
    height: 12,
    marginLeft: 25,
    justifyContent: 'center',
  },
  connectorLine: {
    width: 2,
    height: '100%',
    backgroundColor: '#CBD5E1',
  },
  modalSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  whItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  whItemIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    height: 42,
  },
  textInputStyle: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    paddingVertical: 0,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  presetChipText: {
    fontSize: 11,
    color: '#2563EB',
    fontWeight: '600',
  },
});
