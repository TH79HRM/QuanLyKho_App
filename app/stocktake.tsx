import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  ActivityIndicator,
  Alert,
  Modal,
  FlatList,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import BaseText from '../components/ui/BaseText';
import NoPermissionGuard from '../components/ui/NoPermissionGuard';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import { useAppPermissions } from '../hooks/useAppPermissions';
import api from '../services/api';
import { API_URL } from '../src/config/env';

export default function StocktakeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { hasPermission, loadingPermissions } = useAppPermissions();
  const mainScrollRef = useRef<ScrollView>(null);


  // Branch & Warehouse State
  const [branches, setBranches] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [selectedWhId, setSelectedWhId] = useState<string>('');
  const [whPickerVisible, setWhPickerVisible] = useState(false);
  const [whSearch, setWhSearch] = useState('');

  // Data Loading State
  const [loadingMaster, setLoadingMaster] = useState(true);
  const [loadingInventory, setLoadingInventory] = useState(false);

  // Warehouse Inventory & Product List
  const [inventoryItems, setInventoryItems] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [prodPickerVisible, setProdPickerVisible] = useState(false);
  const [prodModalSearch, setProdModalSearch] = useState('');
  const [prodFilterTab, setProdFilterTab] = useState<'ALL' | 'UNAUDITED' | 'AUDITED'>('ALL');

  // Currently Selected Audited Product
  const [selectedItem, setSelectedItem] = useState<any | null>(null);
  const [actualQty, setActualQty] = useState<number>(0);
  const [itemNote, setItemNote] = useState<string>('');

  // Audited Items Map: productId/batchId -> audit record
  const [auditedMap, setAuditedMap] = useState<{ [key: string]: { item: any; actualQty: number; variance: number; note: string } }>({});

  // Camera Barcode Scanner State
  const [permission, requestPermission] = useCameraPermissions();
  const [scannerVisible, setScannerVisible] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [scannedLock, setScannedLock] = useState(false);

  // Submitting final audit report
  const [submitting, setSubmitting] = useState(false);
  const [extraBottomPadding, setExtraBottomPadding] = useState<number>(32);

  // Fetch Branches and Warehouses
  const fetchMasterData = useCallback(async () => {
    try {
      setLoadingMaster(true);
      const [whRes, branchRes] = await Promise.allSettled([
        api.get('/warehouses'),
        api.get('/warehouses/branches'),
      ]);

      let whList: any[] = [];
      if (whRes.status === 'fulfilled' && whRes.value?.data) {
        const val = whRes.value.data;
        const rawWh = val?.data?.warehouses || val?.warehouses || (Array.isArray(val?.data) ? val.data : null) || (Array.isArray(val) ? val : []);
        whList = Array.isArray(rawWh) ? rawWh : [];
      }

      let bList: any[] = [];
      if (branchRes.status === 'fulfilled' && branchRes.value?.data) {
        const val = branchRes.value.data;
        const rawB = val?.data?.branches || val?.branches || (Array.isArray(val?.data) ? val.data : null) || (Array.isArray(val) ? val : []);
        bList = Array.isArray(rawB) ? rawB : [];
      }

      setBranches(bList);

      // Filter warehouses by user's branch if not SuperAdmin
      const userBranchId = user?.branchId?._id || user?.branchId || bList[0]?._id;
      const isSuper = user?.role === 'SUPER_ADMIN' || user?.role === 'CEO';

      const filteredWh = isSuper
        ? whList
        : whList.filter((w: any) => {
            const bId = w.branchId?._id || w.branchId;
            return !userBranchId || bId?.toString() === userBranchId?.toString();
          });

      const listToUse = filteredWh.length > 0 ? filteredWh : whList;
      setWarehouses(listToUse);

      if (listToUse.length > 0) {
        setSelectedWhId(listToUse[0]._id);
      }
    } catch (err) {
      console.error('Lỗi tải danh sách kho kiểm kê:', err);
    } finally {
      setLoadingMaster(false);
    }
  }, [user]);

  useEffect(() => {
    fetchMasterData();
  }, [fetchMasterData]);

  // Fetch Inventory for Selected Warehouse
  const fetchWarehouseInventory = useCallback(async (whId: string) => {
    if (!whId) return;
    try {
      setLoadingInventory(true);
      setAuditedMap({});
      setSelectedItem(null);

      const res = await api.get(`/warehouses/${whId}/inventory`);
      const invList = res.data?.data?.inventory || res.data?.inventory || [];

      // Process inventory items
      const processed = invList.map((inv: any) => {
        const prod = inv.productId || {};
        const batch = inv.batchId || {};
        const systemQty = inv.quantityActual || 0;
        const pId = prod._id || inv._id;
        const images = prod.images || (prod.image ? [prod.image] : []);
        let imgUrl = 'https://via.placeholder.com/150';
        if (images && images.length > 0) {
          imgUrl = images[0].startsWith('http') ? images[0] : `${API_URL.replace('/api', '')}${images[0]}`;
        }

        return {
          key: `${pId}_${batch._id || 'nobatch'}`,
          inventoryId: inv._id,
          productId: pId,
          name: prod.name || 'Sản phẩm',
          sku: prod.sku || 'N/A',
          barcode: prod.barcode || prod.sku || '',
          unit: prod.unit || (prod.unitId?.name || 'thùng'),
          price: prod.priceDistributor || prod.priceBase || 0,
          image: imgUrl,
          batchId: batch._id || null,
          batchNumber: batch.batchNumber || 'Mặc định',
          expiryDate: batch.expiryDate || null,
          systemQty,
        };
      });

      setInventoryItems(processed);
      if (processed.length > 0) {
        const first = processed[0];
        setSelectedItem(first);
        setActualQty(first.systemQty);
        setItemNote('');
      }
    } catch (err) {
      console.error('Lỗi tải tồn kho kiểm kê:', err);
      Alert.alert('Lỗi', 'Không thể lấy dữ liệu tồn kho của kho được chọn.');
    } finally {
      setLoadingInventory(false);
    }
  }, []);

  useEffect(() => {
    if (selectedWhId) {
      fetchWarehouseInventory(selectedWhId);
    }
  }, [selectedWhId, fetchWarehouseInventory]);

  // Current Warehouse Object
  const currentWh = useMemo(() => {
    return warehouses.find((w: any) => w._id === selectedWhId);
  }, [warehouses, selectedWhId]);

  // Filtered Warehouse list for Modal Picker
  const filteredWarehouses = useMemo(() => {
    if (!whSearch.trim()) return warehouses;
    const q = whSearch.toLowerCase();
    return warehouses.filter((w: any) => {
      const name = (w.name || '').toLowerCase();
      const branchName = (w.branchId?.name || '').toLowerCase();
      return name.includes(q) || branchName.includes(q);
    });
  }, [warehouses, whSearch]);

  // Filtered Product Inventory list for Search
  const filteredInventory = useMemo(() => {
    if (!searchQuery.trim()) return inventoryItems;
    const q = searchQuery.toLowerCase();
    return inventoryItems.filter((item) => {
      const nameStr = (item.name || '').toLowerCase();
      const skuStr = (item.sku || '').toLowerCase();
      const barcodeStr = (item.barcode || '').toLowerCase();
      const batchStr = (item.batchNumber || '').toLowerCase();
      return nameStr.includes(q) || skuStr.includes(q) || barcodeStr.includes(q) || batchStr.includes(q);
    });
  }, [inventoryItems, searchQuery]);

  // Filtered Product list for Product Catalog Picker Modal
  const filteredModalProducts = useMemo(() => {
    let list = inventoryItems;

    if (prodFilterTab === 'UNAUDITED') {
      list = list.filter((item) => !auditedMap[item.key]);
    } else if (prodFilterTab === 'AUDITED') {
      list = list.filter((item) => !!auditedMap[item.key]);
    }

    if (!prodModalSearch.trim()) return list;
    const q = prodModalSearch.toLowerCase();
    return list.filter((item) => {
      const nameStr = (item.name || '').toLowerCase();
      const skuStr = (item.sku || '').toLowerCase();
      const barcodeStr = (item.barcode || '').toLowerCase();
      const batchStr = (item.batchNumber || '').toLowerCase();
      return nameStr.includes(q) || skuStr.includes(q) || barcodeStr.includes(q) || batchStr.includes(q);
    });
  }, [inventoryItems, auditedMap, prodFilterTab, prodModalSearch]);

  // Handle Product Selection
  const handleSelectProduct = (item: any) => {
    setSelectedItem(item);
    const existing = auditedMap[item.key];
    if (existing) {
      setActualQty(existing.actualQty);
      setItemNote(existing.note);
    } else {
      setActualQty(item.systemQty);
      setItemNote('');
    }
  };

  // Open Barcode Scanner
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

  // Handle Barcode Scanned
  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (scannedLock || !data) return;
    setScannedLock(true);

    const cleanData = data.trim().toLowerCase();
    const found = inventoryItems.find((item) => {
      const bCode = (item.barcode || '').trim().toLowerCase();
      const sku = (item.sku || '').trim().toLowerCase();
      return bCode === cleanData || sku === cleanData;
    });

    if (found) {
      handleSelectProduct(found);
      setSearchQuery(found.name);
      setScannerVisible(false);
      Alert.alert('Đã tìm thấy!', `Đã quét được sản phẩm: ${found.name}`);
    } else {
      Alert.alert('Không tìm thấy', `Mã vạch "${data}" không thuộc kho kiểm kê đang chọn.`, [
        { text: 'Thử lại', onPress: () => setScannedLock(false) },
        { text: 'Đóng', onPress: () => setScannerVisible(false) },
      ]);
    }
  };

  // Save Single Item Audit Result
  const handleSaveItemAudit = () => {
    if (!selectedItem) return;

    const sysQty = selectedItem.systemQty;
    const variance = actualQty - sysQty;

    setAuditedMap((prev) => ({
      ...prev,
      [selectedItem.key]: {
        item: selectedItem,
        actualQty,
        variance,
        note: itemNote.trim(),
      },
    }));

    Alert.alert('Thành công', `Đã lưu kết quả kiểm kê cho "${selectedItem.name}" (Chênh lệch: ${variance > 0 ? `+${variance}` : variance})`);
  };

  // Variance calculation for currently active product
  const currentSystemQty = selectedItem ? selectedItem.systemQty : 0;
  const currentVariance = actualQty - currentSystemQty;

  // Total summary of all audited items
  const auditedList = Object.values(auditedMap);
  const totalAuditedCount = auditedList.length;
  const totalVarianceCount = auditedList.reduce((sum, a) => sum + a.variance, 0);

  // Submit Final Full Stocktake Report
  const handleSubmitFullStocktake = async () => {
    if (auditedList.length === 0) {
      Alert.alert('Cảnh báo', 'Vui lòng kiểm kê và lưu ít nhất 1 sản phẩm trước khi gửi báo cáo!');
      return;
    }

    try {
      setSubmitting(true);
      const payloadItems = auditedList.map((a) => ({
        productId: a.item.productId,
        batchId: a.item.batchId,
        systemQty: a.item.systemQty,
        actualQty: a.actualQty,
        difference: a.variance,
        reason: a.note || '',
      }));

      const res = await api.post('/stockcounts', {
        warehouseId: selectedWhId,
        countType: 'DOT_XUAT',
        scheduledDate: new Date().toISOString(),
        items: payloadItems,
        notes: `Báo cáo kiểm kê kho ${currentWh?.name || ''} từ App di động`,
      });

      if (res.data?.status === 'success' || res.status === 200 || res.status === 201) {
        Alert.alert('Thành công 🎉', `Đã gửi báo cáo kiểm kê kho thành công!\nMã chứng từ: ${res.data?.data?.stockCount?.stockCountCode || 'KK-COMPLETED'}`, [
          {
            text: 'Xem danh sách',
            onPress: () => {
              setAuditedMap({});
              router.push('/stocktake-list' as any);
            },
          },
          {
            text: 'Tiếp tục kiểm kê',
            onPress: () => {
              setAuditedMap({});
              fetchWarehouseInventory(selectedWhId);
            },
          },
        ]);
      }
    } catch (err: any) {
      console.error('Lỗi gửi báo cáo kiểm kê:', err);
      Alert.alert('Lỗi', err.response?.data?.message || 'Không thể lưu kết quả kiểm kê kho');
    } finally {
      setSubmitting(false);
    }
  };

  if (!loadingPermissions && !hasPermission('stocktake:create')) {
    return (
      <NoPermissionGuard
        title="Tạo phiếu kiểm kê kho"
        message="Tài khoản của bạn không có quyền tạo phiếu kiểm kê kho. Vui lòng liên hệ Quản trị viên để được cấp quyền."
      />
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <View style={[styles.container, { backgroundColor: '#F8FAFC' }]}>
        {/* Top Header Bar with Curved Dome Design */}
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
            Kiểm kê kho
          </BaseText>
          <TouchableOpacity activeOpacity={0.8} onPress={() => router.replace('/(tabs)/home')} style={styles.navBtn}>
            <Ionicons name="home-outline" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {loadingMaster ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <BaseText variant="body" style={{ marginTop: 12, color: '#64748B' }}>
              Đang tải danh sách kho chi nhánh...
            </BaseText>
          </View>
        ) : (
          <ScrollView
            ref={mainScrollRef}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + extraBottomPadding }]}
          >
            {/* Warehouse Dropdown Card */}
            <View style={styles.card}>
              <BaseText variant="caption" style={styles.fieldLabelText}>Chọn kho hàng kiểm kê:</BaseText>
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.whSelectorCard}
                onPress={() => {
                  setWhSearch('');
                  setWhPickerVisible(true);
                }}
              >
                <View style={styles.whSelectorLeft}>
                  <View style={styles.whBadgeIcon}>
                    <Ionicons name="archive-outline" size={16} color="#059669" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <BaseText variant="body" style={styles.whSelectorTitle} numberOfLines={1}>
                      {currentWh?.name || 'Chọn kho hàng...'}
                    </BaseText>
                    <BaseText variant="caption" style={{ color: '#64748B', fontSize: 11 }}>
                      Chi nhánh: {currentWh?.branchId?.name || 'Mặc định'}
                    </BaseText>
                  </View>
                </View>
                <Ionicons name="chevron-down" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* Product Search Bar & Camera Scan Button */}
            <View style={styles.card}>
              <BaseText variant="caption" style={styles.fieldLabelText}>Quét mã sản phẩm / Tìm kiếm:</BaseText>
              <View style={styles.searchRow}>
                <View style={styles.searchBar}>
                  <Ionicons name="search-outline" size={18} color="#94A3B8" style={{ marginRight: 8 }} />
                  <TextInput
                    placeholder="TIGER330, Bánh, mã Barcode..."
                    placeholderTextColor="#94A3B8"
                    style={styles.searchInput}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                  />
                  {searchQuery ? (
                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                      <Ionicons name="close-circle" size={16} color="#94A3B8" />
                    </TouchableOpacity>
                  ) : null}
                </View>

                {/* 42x42 Square Icon-only Camera Scan Button */}
                <TouchableOpacity activeOpacity={0.8} style={[styles.scanBtn, { backgroundColor: colors.primary }]} onPress={handleOpenScanner}>
                  <Ionicons name="barcode-outline" size={22} color="#FFFFFF" />
                </TouchableOpacity>
              </View>

              {/* Scalable Product Selector Button (Works for 2 or 500 products) */}
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.prodSelectorBar}
                onPress={() => {
                  setProdModalSearch('');
                  setProdPickerVisible(true);
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
                  <View style={styles.prodSelectorIconCircle}>
                    <Ionicons name="cube-outline" size={16} color="#059669" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <BaseText variant="caption" style={{ color: '#64748B', fontSize: 10.5 }}>
                      Sản phẩm đang kiểm:
                    </BaseText>
                    <BaseText variant="body" style={{ fontWeight: '700', color: '#0F172A', fontSize: 13 }} numberOfLines={1}>
                      {selectedItem ? selectedItem.name : 'Chọn sản phẩm kiểm kê...'}
                    </BaseText>
                  </View>
                </View>
                <View style={styles.prodCountBadge}>
                  <BaseText variant="caption" style={{ color: '#059669', fontWeight: '700', fontSize: 11 }}>
                    {auditedList.length}/{inventoryItems.length} danh mục ▼
                  </BaseText>
                </View>
              </TouchableOpacity>
            </View>

            {loadingInventory ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color={colors.primary} />
                <BaseText variant="caption" style={{ marginTop: 8, color: '#64748B' }}>
                  Đang nạp tồn kho sản phẩm...
                </BaseText>
              </View>
            ) : selectedItem ? (
              /* Main Audit Form Card matching Mockup Screenshot */
              <View style={styles.card}>
                {/* Product Detail Card Top */}
                <View style={styles.productAuditHeader}>
                  <Image source={{ uri: selectedItem.image }} style={styles.productAuditImg} resizeMode="contain" />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <BaseText variant="h3" style={styles.productAuditTitle} numberOfLines={2}>
                      {selectedItem.name}
                    </BaseText>
                    <BaseText variant="caption" style={{ color: '#64748B', fontSize: 11.5, marginTop: 2 }}>
                      SKU: <BaseText variant="caption" style={{ fontWeight: '700', color: '#1E293B' }}>{selectedItem.sku}</BaseText>
                    </BaseText>
                    <BaseText variant="caption" style={{ color: '#64748B', fontSize: 11.5, marginTop: 1 }}>
                      Lô: <BaseText variant="caption" style={{ fontWeight: '600', color: '#0F172A' }}>{selectedItem.batchNumber}</BaseText>
                    </BaseText>
                  </View>
                </View>

                {/* Audit Fields */}
                <View style={styles.formFieldsBox}>
                  {/* Tồn hệ thống */}
                  <View style={styles.fieldRow}>
                    <BaseText variant="body" style={styles.fieldName}>Tồn hệ thống</BaseText>
                    <View style={styles.readOnlyBox}>
                      <BaseText variant="body" style={styles.readOnlyValue}>
                        {currentSystemQty}
                      </BaseText>
                    </View>
                  </View>

                  {/* Tồn thực tế */}
                  <View style={styles.fieldRow}>
                    <BaseText variant="body" style={styles.fieldName}>Tồn thực tế</BaseText>
                    <View style={styles.counterRow}>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        style={styles.qtyBtn}
                        onPress={() => setActualQty((prev) => Math.max(0, prev - 1))}
                      >
                        <Ionicons name="remove" size={16} color="#0F172A" />
                      </TouchableOpacity>

                      <TextInput
                        keyboardType="numeric"
                        style={styles.qtyInputText}
                        value={String(actualQty)}
                        onChangeText={(txt) => setActualQty(Math.max(0, parseInt(txt) || 0))}
                        onFocus={() => {
                          setExtraBottomPadding(220);
                          setTimeout(() => {
                            mainScrollRef.current?.scrollTo({ y: 200, animated: true });
                          }, 100);
                        }}
                        onBlur={() => setExtraBottomPadding(32)}
                      />

                      <TouchableOpacity
                        activeOpacity={0.7}
                        style={styles.qtyBtn}
                        onPress={() => setActualQty((prev) => prev + 1)}
                      >
                        <Ionicons name="add" size={16} color="#0F172A" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Chênh lệch - AUTOMATICALLY CALCULATED */}
                  <View style={styles.fieldRow}>
                    <BaseText variant="body" style={styles.fieldName}>Chênh lệch</BaseText>
                    <View
                      style={[
                        styles.varianceBox,
                        currentVariance < 0
                          ? styles.varianceNegative
                          : currentVariance > 0
                          ? styles.variancePositive
                          : styles.varianceNeutral,
                      ]}
                    >
                      <BaseText
                        variant="body"
                        style={[
                          styles.varianceText,
                          currentVariance < 0
                            ? { color: '#DC2626' }
                            : currentVariance > 0
                            ? { color: '#059669' }
                            : { color: '#475569' },
                        ]}
                      >
                        {currentVariance > 0 ? `+${currentVariance}` : currentVariance}
                      </BaseText>
                    </View>
                  </View>

                  {/* Ghi chú */}
                  <View style={{ marginTop: 6 }}>
                    <BaseText variant="caption" style={{ color: '#64748B', fontWeight: '600', marginBottom: 4 }}>Ghi chú:</BaseText>
                    <TextInput
                      placeholder="Hàng trưng bày hư hỏng, thiếu hàng..."
                      placeholderTextColor="#94A3B8"
                      style={styles.noteInputBox}
                      value={itemNote}
                      onChangeText={setItemNote}
                      onFocus={() => {
                        setExtraBottomPadding(280);
                        setTimeout(() => {
                          mainScrollRef.current?.scrollToEnd({ animated: true });
                        }, 100);
                      }}
                      onBlur={() => setExtraBottomPadding(32)}
                    />
                  </View>
                </View>

                {/* Save Individual Result Button */}
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.saveResultBtn, { backgroundColor: colors.primary }]}
                  onPress={handleSaveItemAudit}
                >
                  <BaseText variant="body" style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>
                    LƯU KẾT QUẢ
                  </BaseText>
                </TouchableOpacity>
              </View>
            ) : null}

            {/* Audited Items Summary & Final Submit Section */}
            {totalAuditedCount > 0 && (
              <View style={styles.card}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <BaseText variant="h3" style={{ fontSize: 14, fontWeight: '700', color: '#0F172A' }}>
                    📋 Danh sách đã kiểm ({totalAuditedCount})
                  </BaseText>
                  <BaseText variant="caption" style={{ fontSize: 12, fontWeight: '700', color: totalVarianceCount < 0 ? '#DC2626' : totalVarianceCount > 0 ? '#059669' : '#64748B' }}>
                    Tổng lệch: {totalVarianceCount > 0 ? `+${totalVarianceCount}` : totalVarianceCount}
                  </BaseText>
                </View>

                {auditedList.map(({ item, actualQty, variance }) => (
                  <View key={item.key} style={styles.auditedRowItem}>
                    <View style={{ flex: 1 }}>
                      <BaseText variant="body" style={{ fontSize: 12.5, fontWeight: '700', color: '#1E293B' }} numberOfLines={1}>
                        {item.name}
                      </BaseText>
                      <BaseText variant="caption" style={{ fontSize: 11, color: '#64748B' }}>
                        HT: {item.systemQty} | TT: {actualQty}
                      </BaseText>
                    </View>
                    <View style={[styles.miniVarianceBadge, variance < 0 ? { backgroundColor: '#FEF2F2' } : variance > 0 ? { backgroundColor: '#ECFDF5' } : { backgroundColor: '#F1F5F9' }]}>
                      <BaseText variant="caption" style={{ fontWeight: '700', fontSize: 11, color: variance < 0 ? '#DC2626' : variance > 0 ? '#059669' : '#475569' }}>
                        {variance > 0 ? `+${variance}` : variance}
                      </BaseText>
                    </View>
                  </View>
                ))}

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.submitFinalBtn, { backgroundColor: '#059669' }]}
                  onPress={handleSubmitFullStocktake}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <BaseText variant="body" style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>
                      GỬI BÁO CÁO KIỂM KÊ KHO
                    </BaseText>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        )}

        {/* Searchable Warehouse Picker Modal */}
        <Modal visible={whPickerVisible} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.whPickerSheet}>
              <View style={styles.modalHeader}>
                <BaseText variant="h3" style={{ fontWeight: '700', fontSize: 16 }}>
                  🏢 Chọn kho kiểm kê
                </BaseText>
                <TouchableOpacity onPress={() => setWhPickerVisible(false)}>
                  <Ionicons name="close" size={24} color="#64748B" />
                </TouchableOpacity>
              </View>

              <View style={styles.modalSearchBar}>
                <Ionicons name="search-outline" size={18} color="#94A3B8" style={{ marginRight: 8 }} />
                <TextInput
                  placeholder="Tìm tên kho hoặc chi nhánh..."
                  placeholderTextColor="#94A3B8"
                  style={{ flex: 1, paddingVertical: 10, fontSize: 13, color: '#0F172A' }}
                  value={whSearch}
                  onChangeText={setWhSearch}
                />
              </View>

              <FlatList
                data={filteredWarehouses}
                keyExtractor={(item) => item._id}
                renderItem={({ item }) => {
                  const isSelected = item._id === selectedWhId;
                  return (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      style={[styles.whItemCard, isSelected && { borderColor: colors.primary, backgroundColor: '#ECFDF5' }]}
                      onPress={() => {
                        setSelectedWhId(item._id);
                        setWhPickerVisible(false);
                      }}
                    >
                      <View style={styles.whItemIconCircle}>
                        <Ionicons name="archive-outline" size={18} color={isSelected ? colors.primary : '#64748B'} />
                      </View>
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <BaseText variant="body" style={{ fontWeight: '700', color: '#0F172A', fontSize: 13.5 }}>
                          {item.name}
                        </BaseText>
                        <BaseText variant="caption" style={{ color: '#64748B', fontSize: 11.5 }}>
                          Chi nhánh: {item.branchId?.name || 'Mặc định'}
                        </BaseText>
                      </View>
                      {isSelected && <Ionicons name="checkmark-circle" size={20} color={colors.primary} />}
                    </TouchableOpacity>
                  );
                }}
              />
            </View>
          </View>
        </Modal>

        {/* Searchable Product Catalog Modal */}
        <Modal visible={prodPickerVisible} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.whPickerSheet}>
              <View style={styles.modalHeader}>
                <BaseText variant="h3" style={{ fontWeight: '700', fontSize: 16 }}>
                  📦 Danh mục sản phẩm kho ({inventoryItems.length})
                </BaseText>
                <TouchableOpacity onPress={() => setProdPickerVisible(false)}>
                  <Ionicons name="close" size={24} color="#64748B" />
                </TouchableOpacity>
              </View>

              {/* Modal Search Bar */}
              <View style={styles.modalSearchBar}>
                <Ionicons name="search-outline" size={18} color="#94A3B8" style={{ marginRight: 8 }} />
                <TextInput
                  placeholder="Tìm tên, SKU, mã vạch Barcode..."
                  placeholderTextColor="#94A3B8"
                  style={{ flex: 1, paddingVertical: 10, fontSize: 13, color: '#0F172A' }}
                  value={prodModalSearch}
                  onChangeText={setProdModalSearch}
                />
                {prodModalSearch ? (
                  <TouchableOpacity onPress={() => setProdModalSearch('')}>
                    <Ionicons name="close-circle" size={16} color="#94A3B8" />
                  </TouchableOpacity>
                ) : null}
              </View>

              {/* Filter Tabs: Tất cả / Chưa kiểm / Đã kiểm */}
              <View style={styles.filterTabRow}>
                <TouchableOpacity
                  style={[styles.filterTabItem, prodFilterTab === 'ALL' && styles.filterTabActive]}
                  onPress={() => setProdFilterTab('ALL')}
                >
                  <BaseText variant="caption" style={[styles.filterTabText, prodFilterTab === 'ALL' && styles.filterTabActiveText]}>
                    Tất cả ({inventoryItems.length})
                  </BaseText>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.filterTabItem, prodFilterTab === 'UNAUDITED' && styles.filterTabActive]}
                  onPress={() => setProdFilterTab('UNAUDITED')}
                >
                  <BaseText variant="caption" style={[styles.filterTabText, prodFilterTab === 'UNAUDITED' && styles.filterTabActiveText]}>
                    Chưa kiểm ({inventoryItems.length - auditedList.length})
                  </BaseText>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.filterTabItem, prodFilterTab === 'AUDITED' && styles.filterTabActive]}
                  onPress={() => setProdFilterTab('AUDITED')}
                >
                  <BaseText variant="caption" style={[styles.filterTabText, prodFilterTab === 'AUDITED' && styles.filterTabActiveText]}>
                    Đã kiểm ({auditedList.length})
                  </BaseText>
                </TouchableOpacity>
              </View>

              {/* Product Catalog List */}
              <FlatList
                data={filteredModalProducts}
                keyExtractor={(item) => item.key}
                renderItem={({ item }) => {
                  const isSelected = selectedItem?.key === item.key;
                  const auditRec = auditedMap[item.key];
                  const isAudited = !!auditRec;

                  return (
                    <TouchableOpacity
                      activeOpacity={0.75}
                      style={[styles.prodModalCard, isSelected && { borderColor: colors.primary, backgroundColor: '#ECFDF5' }]}
                      onPress={() => {
                        handleSelectProduct(item);
                        setProdPickerVisible(false);
                      }}
                    >
                      <Image source={{ uri: item.image }} style={styles.prodModalImg} resizeMode="contain" />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <BaseText variant="body" style={{ fontWeight: '700', color: '#0F172A', fontSize: 13 }} numberOfLines={1}>
                          {item.name}
                        </BaseText>
                        <BaseText variant="caption" style={{ color: '#64748B', fontSize: 11, marginTop: 1 }}>
                          SKU: {item.sku} | Barcode: {item.barcode}
                        </BaseText>
                        <BaseText variant="caption" style={{ color: '#64748B', fontSize: 11, marginTop: 1 }}>
                          Tồn hệ thống: <BaseText variant="caption" style={{ fontWeight: '700', color: '#0F172A' }}>{item.systemQty}</BaseText> {item.unit}
                        </BaseText>
                      </View>

                      {isAudited ? (
                        <View style={styles.auditedBadge}>
                          <BaseText variant="caption" style={{ color: '#059669', fontWeight: '700', fontSize: 11 }}>
                            ✓ Đã kiểm ({auditRec.actualQty})
                          </BaseText>
                        </View>
                      ) : (
                        <Ionicons name="chevron-forward" size={16} color="#CBD5E1" />
                      )}
                    </TouchableOpacity>
                  );
                }}
                ListEmptyComponent={
                  <View style={{ paddingVertical: 30, alignItems: 'center' }}>
                    <Ionicons name="cube-outline" size={36} color="#CBD5E1" />
                    <BaseText variant="caption" style={{ color: '#94A3B8', marginTop: 6 }}>
                      Không tìm thấy sản phẩm phù hợp
                    </BaseText>
                  </View>
                }
              />
            </View>
          </View>
        </Modal>

        {/* Camera Barcode Scanner Modal */}
        <Modal visible={scannerVisible} animationType="slide" onRequestClose={() => setScannerVisible(false)}>
          <View style={styles.cameraContainer}>
            <CameraView
              style={StyleSheet.absoluteFillObject}
              facing="back"
              enableTorch={torchOn}
              onBarcodeScanned={handleBarcodeScanned}
              barcodeScannerSettings={{
                barcodeTypes: ['ean13', 'ean8', 'code128', 'code39', 'qr'],
              }}
            />

            <View style={styles.scannerOverlay}>
              <View style={styles.scannerTopBar}>
                <TouchableOpacity onPress={() => setScannerVisible(false)} style={styles.closeCamBtn}>
                  <Ionicons name="close" size={26} color="#FFFFFF" />
                </TouchableOpacity>

                <BaseText variant="h3" style={{ color: '#FFFFFF', fontWeight: '700' }}>
                  Quét mã kiểm kê
                </BaseText>

                <TouchableOpacity onPress={() => setTorchOn(!torchOn)} style={styles.closeCamBtn}>
                  <Ionicons name={torchOn ? 'flash' : 'flash-outline'} size={22} color="#FFFFFF" />
                </TouchableOpacity>
              </View>

              <View style={styles.scanTargetBox}>
                <View style={[styles.corner, styles.topLeft]} />
                <View style={[styles.corner, styles.topRight]} />
                <View style={[styles.corner, styles.bottomLeft]} />
                <View style={[styles.corner, styles.bottomRight]} />
              </View>

              <View style={styles.scannerHintBox}>
                <BaseText variant="caption" style={{ color: '#FFFFFF', textAlign: 'center' }}>
                  Căn chỉnh mã Barcode sản phẩm vào trong khung
                </BaseText>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </KeyboardAvoidingView>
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
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  loadingBox: {
    paddingTop: 60,
    alignItems: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  fieldLabelText: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
    marginBottom: 6,
  },
  whSelectorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  whSelectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  whBadgeIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  whSelectorTitle: {
    fontWeight: '700',
    color: '#0F172A',
    fontSize: 13.5,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    height: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    paddingVertical: 0,
  },
  scanBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prodScrollList: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
  },
  prodChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  prodChipText: {
    fontSize: 12,
    color: '#475569',
  },
  auditedBadgeDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  productAuditHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  productAuditImg: {
    width: 60,
    height: 60,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  productAuditTitle: {
    fontWeight: '700',
    color: '#0F172A',
    fontSize: 14,
  },
  formFieldsBox: {
    gap: 10,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldName: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#334155',
  },
  readOnlyBox: {
    width: 140,
    height: 40,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  readOnlyValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 140,
    height: 40,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyInputText: {
    flex: 1,
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 0,
  },
  varianceBox: {
    width: 140,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  varianceNegative: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  variancePositive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  varianceNeutral: {
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
  },
  varianceText: {
    fontSize: 15,
    fontWeight: '800',
  },
  noteInputBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  saveResultBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  auditedRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  miniVarianceBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  submitFinalBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },

  // Modal Picker Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  whPickerSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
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
    marginBottom: 8,
  },
  whItemIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prodSelectorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 10,
  },
  prodSelectorIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  prodCountBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  filterTabRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 10,
  },
  filterTabItem: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterTabActive: {
    backgroundColor: '#059669',
  },
  filterTabText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  filterTabActiveText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  prodModalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 6,
  },
  prodModalImg: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  auditedBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },

  // Camera Scanner Styles
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  scannerOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: 50,
    paddingHorizontal: 20,
  },
  scannerTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  closeCamBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanTargetBox: {
    width: 240,
    height: 240,
    alignSelf: 'center',
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: '#10B981',
  },
  topLeft: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4 },
  topRight: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4 },
  scannerHintBox: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    alignSelf: 'center',
  },
});
