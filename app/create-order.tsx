import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Dimensions,
  FlatList,
  Modal,
  Image,
  Alert,
  RefreshControl,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import ImageZoomModal from '../components/ui/ImageZoomModal';
import BaseText from '../components/ui/BaseText';
import BaseCard from '../components/ui/BaseCard';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import { API_URL } from '../src/config/env';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getUserBranchIds } from '../utils/roleHelper';

const getProductImageUrl = (imagePath: string) => {
  if (!imagePath) return '';
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://') || imagePath.startsWith('data:')) {
    return imagePath;
  }
  const cleanBase = API_URL.replace(/\/api\/?$/, '');
  let cleanPath = imagePath;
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

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface Warehouse {
  _id: string;
  name: string;
  code?: string;
  address?: string;
  branchId?: { _id?: string; name?: string; code?: string } | string;
}

interface Customer {
  _id: string;
  name: string;
  phone: string;
  address: string;
  code: string;
  type: string;
  creditLimit: number;
  currentDebt: number;
}

interface Product {
  _id: string;
  name: string;
  sku: string;
  priceRetail: number;
  priceDistributor: number;
  priceBase?: number;
  unit: string;
  categoryId?: any;
  images?: string[];
  stockQuantity?: number;
  commissionRate?: number;
}

interface Category {
  _id: string;
  name: string;
}

interface CartItem {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  price: number; // Selected price (retail or distributor)
  priceRetail: number;
  priceDistributor: number;
  commissionRate: number;
  quantity: number;
  discountPercent: number; // line item discount %
  discount: number; // calculated line item discount in VNĐ
  total: number;
}

import NoPermissionGuard from '../components/ui/NoPermissionGuard';
import { useAppPermissions } from '../hooks/useAppPermissions';

export default function CreateOrderScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, spacing, borderRadius } = useTheme();
  const { user } = useAuth();
  const { hasPermission, loadingPermissions } = useAppPermissions();

  const userBranchIds = getUserBranchIds(user);
  const isGlobalUser = userBranchIds.length === 0 || ['SUPER_ADMIN', 'CEO', 'DIRECTOR'].includes(user?.role || '') || user?.permissions?.includes('view_all_branches') || user?.permissions?.includes('full_control');

  // Data states
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [warehouseProducts, setWarehouseProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  // New Customer Inline Form states
  const [showCreateCust, setShowCreateCust] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [newCustType, setNewCustType] = useState('RETAILER');
  const [newCustRegion, setNewCustRegion] = useState('Miền Nam');
  const [newCustCreditLimit, setNewCustCreditLimit] = useState('0');
  const [custSubmitLoading, setCustSubmitLoading] = useState(false);

  // Loading states
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);

  // Selection states
  const [selectedWarehouse, setSelectedWarehouse] = useState<Warehouse | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [inventoryMap, setInventoryMap] = useState<{ [productId: string]: number }>({});

  // Checkout Form states
  const [checkoutModalVisible, setCheckoutModalVisible] = useState(false);

  const [orderNumber, setOrderNumber] = useState('');
  const [discountPercentStr, setDiscountPercentStr] = useState('0');
  const [paidAmountStr, setPaidAmountStr] = useState('0');

  // Parse string with thousand separators back to number
  const parseVndStr = (str: string) => parseInt(str.replace(/[^0-9]/g, ''), 10) || 0;
  // Format number to VND display string with dots as thousand separators
  const formatVndInput = (str: string) => {
    const digits = str.replace(/[^0-9]/g, '');
    const num = parseInt(digits, 10) || 0;
    return num === 0 ? '0' : num.toLocaleString('vi-VN');
  };

  const paidAmount = parseVndStr(paidAmountStr);
  const [notes, setNotes] = useState('');

  // Search/Select Modals
  const [warehouseModalVisible, setWarehouseModalVisible] = useState(false);
  const [customerModalVisible, setCustomerModalVisible] = useState(false);

  // Custom credit limit alert modal states
  const [creditAlertVisible, setCreditAlertVisible] = useState(false);
  const [creditAlertData, setCreditAlertData] = useState<{
    customerName: string;
    currentDebt: number;
    remainingDebt: number;
    projectedDebt: number;
    creditLimit: number;
    overAmt: number;
  } | null>(null);

  // Search inside selection modals
  const [custSearchQuery, setCustSearchQuery] = useState('');
  const [whSearchQuery, setWhSearchQuery] = useState('');

  // Zoom Modal States
  const [zoomModalVisible, setZoomModalVisible] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [zoomTitle, setZoomTitle] = useState<string>('');

  // Refresh & Pagination states
  const [refreshing, setRefreshing] = useState(false);
  const [prodPage, setProdPage] = useState(1);
  const PROD_LIMIT = 20;

  const handlePageChange = (newPage: number) => {
    setProdPage(newPage);
  };

  const handleSelectCategory = (catId: string) => {
    setSelectedCategoryId(catId);
    setProdPage(1);
  };

  // Fetch inventory and products for selected warehouse
  const handleSelectWarehouse = async (wh: Warehouse) => {
    setSelectedWarehouse(wh);
    setWarehouseModalVisible(false);
    setCart([]); // Clear cart when switching warehouses
    setLoading(true);
    setProdPage(1);

    try {
      const invRes = await api.get(`/warehouses/${wh._id}/inventory`);
      const invItems = invRes.data?.data?.inventory || [];

      const stockMap: Record<string, number> = {};
      const productMap: Record<string, Product> = {};

      invItems.forEach((item: any) => {
        const p = item.productId;
        if (p && p._id) {
          const pId = p._id.toString();
          const avail = Math.max(0, (item.quantityActual || 0) - (item.quantityReserved || 0) - (item.quantityInTransit || 0));
          stockMap[pId] = (stockMap[pId] || 0) + avail;

          if (!productMap[pId]) {
            const catId = typeof p.categoryId === 'object' && p.categoryId?._id ? p.categoryId._id : (p.categoryId || '');
            productMap[pId] = {
              _id: pId,
              name: p.name,
              sku: p.sku,
              unit: p.unit || (p.unitId?.name || 'Cái'),
              priceRetail: p.priceRetail || 0,
              priceDistributor: p.priceDistributor || 0,
              priceBase: p.priceBase || 0,
              images: p.images || [],
              categoryId: catId,
            };
          }
        }
      });

      setInventoryMap(stockMap);
      setWarehouseProducts(Object.values(productMap));
    } catch (e) {
      console.warn('Lỗi lấy tồn kho chi tiết chi nhánh:', e);
      setInventoryMap({});
      setWarehouseProducts([]);
    } finally {
      setLoading(false);
    }
  };

  const loadData = async (isRef = false) => {
    if (isRef) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const [whRes, custRes, catRes] = await Promise.all([
        api.get('/warehouses'),
        api.get('/customers'),
        api.get('/categories').catch(() => null),
      ]);

      const whs = whRes.data?.data?.warehouses || [];
      setWarehouses(whs);
      setCustomers((custRes.data?.data?.customers || []).map((c: any) => ({
        ...c,
        creditLimit: c.creditLimit || 0,
        currentDebt: c.currentDebt || 0,
      })));
      setCategories(catRes?.data?.data?.categories || []);

      // Automatically load inventory for selected warehouse or first warehouse
      if (whs.length > 0) {
        const targetWh = (selectedWarehouse && !isRef) ? selectedWarehouse : whs[0];
        await handleSelectWarehouse(targetWh);
      } else {
        setWarehouseProducts([]);
        setInventoryMap({});
      }
    } catch (e) {
      console.error('Lỗi tải dữ liệu khởi tạo tạo đơn:', e);
      Toast.show({
        type: 'error',
        text1: 'Lỗi tải dữ liệu',
        text2: 'Không thể lấy danh sách sản phẩm/khách hàng từ máy chủ.',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    loadData(true);
  };

  // Initial Fetch
  useEffect(() => {
    loadData();
  }, []);

  // Select Customer and set default price tier
  const handleSelectCustomer = (cust: Customer) => {
    setSelectedCustomer(cust);
    setCustomerModalVisible(false);

    // Auto-update price tiers in cart based on new customer type
    const isSpecialType = cust.type === 'DISTRIBUTOR' || cust.type === 'AGENT';
    setCart(prevCart =>
      prevCart.map(item => {
        const newPrice = isSpecialType ? item.priceDistributor : item.priceRetail;
        return {
          ...item,
          price: newPrice,
          total: (item.quantity * newPrice) - item.discount
        };
      })
    );
  };

  const handleSaveAndSelectNewCustomer = async () => {
    if (!newCustName.trim() || !newCustPhone.trim() || !newCustAddress.trim()) {
      Alert.alert('Cảnh báo', 'Vui lòng điền đầy đủ các thông tin bắt buộc (*)');
      return;
    }

    setCustSubmitLoading(true);
    try {
      const res = await api.post('/customers', {
        name: newCustName.trim(),
        phone: newCustPhone.trim(),
        address: newCustAddress.trim(),
        type: newCustType,
        region: newCustRegion,
        creditLimit: Number(newCustCreditLimit) || 0,
      });

      if (res.data?.status === 'success') {
        const newCust: Customer = {
          ...res.data.data,
          creditLimit: res.data.data.creditLimit || 0,
          currentDebt: res.data.data.currentDebt || 0,
        };
        setCustomers(prev => [newCust, ...prev]);
        handleSelectCustomer(newCust);
        
        // Reset form
        setNewCustName('');
        setNewCustPhone('');
        setNewCustAddress('');
        setNewCustCreditLimit('0');
        setShowCreateCust(false);
        setCustomerModalVisible(false);
        Toast.show({ type: 'success', text1: 'Đã tạo và chọn khách hàng mới!' });
      } else {
        Alert.alert('Lỗi', res.data?.message || 'Không thể tạo khách hàng.');
      }
    } catch (e: any) {
      console.error(e);
      Alert.alert('Lỗi', e?.response?.data?.message || 'Có lỗi xảy ra khi tạo khách hàng.');
    } finally {
      setCustSubmitLoading(false);
    }
  };

  // Add Item / Increment Quantity
  const addToCart = (product: Product) => {
    if (!selectedWarehouse) {
      Toast.show({
        type: 'info',
        text1: 'Chưa chọn kho',
        text2: 'Vui lòng chọn Kho xuất hàng trước.',
      });
      return;
    }

    const availableStock = inventoryMap[product._id] || 0;
    const existing = cart.find(i => i.productId === product._id);
    const currentQty = existing ? existing.quantity : 0;
    const newQty = currentQty + 1;

    if (newQty > availableStock) {
      Toast.show({
        type: 'error',
        text1: 'Không đủ tồn kho',
        text2: `Sản phẩm này chỉ còn ${availableStock} sản phẩm khả dụng.`,
      });
      return;
    }

    // Determine price tier based on customer type
    const isSpecial = selectedCustomer?.type === 'DISTRIBUTOR' || selectedCustomer?.type === 'AGENT';
    const price = isSpecial ? product.priceDistributor : product.priceRetail;

    if (existing) {
      setCart(cart.map(i => i.productId === product._id ? {
        ...i,
        quantity: newQty,
        total: (newQty * i.price) - i.discount
      } : i));
    } else {
      setCart([
        ...cart,
        {
          productId: product._id,
          name: product.name,
          sku: product.sku,
          unit: product.unit || 'Cái',
          price,
          priceRetail: product.priceRetail || 0,
          priceDistributor: product.priceDistributor || 0,
          commissionRate: product.commissionRate || 0,
          quantity: 1,
          discountPercent: 0,
          discount: 0,
          total: price
        }
      ]);
    }
  };

  // Decrement Quantity / Remove from Cart
  const removeFromCart = (productId: string) => {
    const existing = cart.find(i => i.productId === productId);
    if (!existing) return;

    if (existing.quantity <= 1) {
      setCart(cart.filter(i => i.productId !== productId));
    } else {
      const newQty = existing.quantity - 1;
      setCart(cart.map(i => i.productId === productId ? {
        ...i,
        quantity: newQty,
        total: (newQty * i.price) - i.discount
      } : i));
    }
  };

  // Update line details in checkout modal
  const updateCartItemQty = (productId: string, qtyStr: string) => {
    const qty = Math.max(1, parseInt(qtyStr) || 1);
    const availableStock = inventoryMap[productId] || 0;

    if (qty > availableStock) {
      Toast.show({
        type: 'error',
        text1: 'Vượt tồn kho',
        text2: `Số lượng yêu cầu lớn hơn tồn kho khả dụng (${availableStock}).`,
      });
      return;
    }

    setCart(cart.map(i => {
      if (i.productId !== productId) return i;
      const subtotal = qty * i.price;
      const pct = i.discountPercent || 0;
      const discount = Math.round((subtotal * pct) / 100);
      return {
        ...i,
        quantity: qty,
        discount,
        total: Math.max(0, subtotal - discount)
      };
    }));
  };

  const updateCartItemDiscountPercent = (productId: string, pctStr: string) => {
    const pct = Math.min(100, Math.max(0, parseFloat(pctStr) || 0));
    setCart(cart.map(i => {
      if (i.productId !== productId) return i;
      const subtotal = i.quantity * i.price;
      const discount = Math.round((subtotal * pct) / 100);
      return {
        ...i,
        discountPercent: pct,
        discount,
        total: Math.max(0, subtotal - discount)
      };
    }));
  };

  const updateCartItemPriceType = (productId: string, type: 'retail' | 'distributor') => {
    setCart(prevCart =>
      prevCart.map(item => {
        if (item.productId !== productId) return item;
        const newPrice = type === 'retail' ? item.priceRetail : item.priceDistributor;
        const subtotal = item.quantity * newPrice;
        const pct = item.discountPercent || 0;
        const discount = Math.round((subtotal * pct) / 100);
        return {
          ...item,
          price: newPrice,
          discount,
          total: Math.max(0, subtotal - discount)
        };
      })
    );
  };

  // Totals calculations
  const totalItemsAmount = cart.reduce((sum, item) => sum + item.total, 0);

  const discountPercent = Math.min(100, Math.max(0, parseFloat(discountPercentStr) || 0));
  const discountAmount = Math.round((totalItemsAmount * discountPercent) / 100);

  const finalAmount = Math.max(0, totalItemsAmount - discountAmount);
  const remainingDebt = Math.max(0, finalAmount - paidAmount);

  // Credit limit evaluation
  const isOverCreditLimit = () => {
    if (!selectedCustomer) return false;
    const currentDebt = selectedCustomer.currentDebt || 0;
    const creditLimit = selectedCustomer.creditLimit || 0;
    if (creditLimit <= 0) return false;

    const projectedDebt = currentDebt + remainingDebt;
    return remainingDebt > 0 && projectedDebt > creditLimit;
  };

  // Save Order handler
  const handleCreateOrder = async (overrideFlag = false) => {
    if (cart.length === 0) {
      Alert.alert('Cảnh báo', 'Vui lòng thêm sản phẩm vào giỏ hàng.');
      return;
    }

    if (!selectedWarehouse) {
      Alert.alert('Cảnh báo', 'Vui lòng chọn Kho xuất hàng.');
      return;
    }

    if (!selectedCustomer) {
      Alert.alert('Cảnh báo', 'Vui lòng chọn khách hàng.');
      return;
    }

    setSubmitLoading(true);
    try {
      const payload: any = {
        warehouseId: selectedWarehouse._id,
        customerId: selectedCustomer._id,
        items: cart.map(i => ({
          productId: i.productId,
          quantityOrdered: i.quantity,
          price: i.price,
          discount: i.discount,
          commissionRate: i.commissionRate
        })),
        discountAmount,
        paidAmount,
        notes,
        overrideCreditLimit: overrideFlag
      };

      if (orderNumber.trim()) {
        payload.orderNumber = orderNumber.trim();
      }

      const res = await api.post('/orders', payload);
      if (res.data?.status === 'success') {
        Toast.show({
          type: 'success',
          text1: 'Thành công',
          text2: 'Đơn hàng đã được gửi lên hệ thống và chờ duyệt.',
        });
        setCheckoutModalVisible(false);
        setTimeout(() => {
          setCart([]);
          router.back();
        }, 300);
      }
    } catch (e: any) {
      console.error('Lỗi khi gửi đơn hàng:', e);
      Alert.alert('Thất bại', e.response?.data?.message || 'Không thể tạo đơn hàng. Vui lòng thử lại.');
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleCheckoutPress = () => {
    // If credit limit exceeded, check before continuing
    if (isOverCreditLimit()) {
      const currentDebt = selectedCustomer?.currentDebt || 0;
      const creditLimit = selectedCustomer?.creditLimit || 0;
      const projectedDebt = currentDebt + remainingDebt;
      const overAmt = projectedDebt - creditLimit;

      setCreditAlertData({
        customerName: selectedCustomer?.name || '',
        currentDebt,
        remainingDebt,
        projectedDebt,
        creditLimit,
        overAmt
      });
      setCreditAlertVisible(true);
      return;
    }

    handleCreateOrder(false);
  };

  // Filter warehouse products by selected category and search query
  const filteredProducts = warehouseProducts.filter(p => {
    // 1. Category filter
    if (selectedCategoryId !== 'ALL') {
      const pCatId = typeof p.categoryId === 'string' ? p.categoryId : (p.categoryId as any)?._id;
      if (pCatId !== selectedCategoryId) {
        return false;
      }
    }
    // 2. Search query filter
    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase();
      const matchName = p.name ? p.name.toLowerCase().includes(query) : false;
      const matchSku = p.sku ? p.sku.toLowerCase().includes(query) : false;
      if (!matchName && !matchSku) return false;
    }
    return true;
  });

  // Pagination calculation for warehouse products
  const prodTotal = filteredProducts.length;
  const prodTotalPages = Math.ceil(prodTotal / PROD_LIMIT) || 1;
  const paginatedProducts = filteredProducts.slice((prodPage - 1) * PROD_LIMIT, prodPage * PROD_LIMIT);

  const filteredCustomers = customers.filter(c =>
    c.name.toLowerCase().includes(custSearchQuery.toLowerCase()) ||
    c.code.toLowerCase().includes(custSearchQuery.toLowerCase()) ||
    c.phone.includes(custSearchQuery)
  );

  const filteredWarehouses = warehouses.filter(w => {
    const query = whSearchQuery.toLowerCase().trim();
    const matchName = w.name.toLowerCase().includes(query);
    const matchCode = w.code ? w.code.toLowerCase().includes(query) : false;
    const branchName = typeof w.branchId === 'object' && w.branchId?.name ? w.branchId.name.toLowerCase() : '';
    const matchBranch = branchName ? branchName.includes(query) : false;
    return matchName || matchCode || matchBranch;
  });

  const activePriceTier = (prod: Product) => {
    if (!selectedCustomer) return null;
    return selectedCustomer.type === 'DISTRIBUTOR' || selectedCustomer.type === 'AGENT' ? 'distributor' : 'retail';
  };

  const renderProductItem = ({ item }: { item: Product }) => {
    const qtyInCart = cart.find(i => i.productId === item._id)?.quantity || 0;
    const stock = inventoryMap[item._id] || 0;
    const priceTier = activePriceTier(item);

    return (
      <View style={[styles.compactProductRow, { borderBottomColor: colors.border }]}>
        {/* Left: Product Image */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => {
            if (item.images && item.images.length > 0) {
              setZoomImageUrl(getProductImageUrl(item.images[0]));
              setZoomTitle(item.name || 'Ảnh sản phẩm');
              setZoomModalVisible(true);
            }
          }}
        >
          <Image
            source={item.images && item.images.length > 0 ? { uri: getProductImageUrl(item.images[0]) } : require('../assets/icons/icon.png')}
            style={[styles.compactProductImg, { borderRadius: borderRadius.sm }]}
            defaultSource={require('../assets/icons/icon.png')}
          />
        </TouchableOpacity>

        {/* Center: Details & Prices */}
        <View style={styles.compactProductDetails}>
          <BaseText variant="body" style={styles.compactProductName} numberOfLines={1}>
            {item.name}
          </BaseText>
          <BaseText variant="caption" color="textSecondary" style={styles.compactProductSku}>
            {item.sku} • Tồn: <BaseText variant="caption" style={{ color: stock > 0 ? colors.success : colors.error, fontWeight: 'bold', fontSize: 10.5 }}>{stock}</BaseText>
          </BaseText>
          <View style={styles.compactPriceRow}>
            <BaseText
              variant="caption"
              style={[
                styles.compactPriceText,
                priceTier === 'retail' && { color: colors.primary, fontWeight: 'bold' }
              ]}
            >
              Lẻ: {item.priceRetail.toLocaleString()}
            </BaseText>
            <BaseText
              variant="caption"
              style={[
                styles.compactPriceText,
                { marginLeft: 8 },
                priceTier === 'distributor' && { color: colors.primary, fontWeight: 'bold' }
              ]}
            >
              Sỉ: {item.priceDistributor.toLocaleString()}
            </BaseText>
          </View>
        </View>

        {/* Right: Quantity / Add Action */}
        <View style={styles.compactProductAction}>
          {qtyInCart > 0 ? (
            <View style={styles.compactQtyContainer}>
              <TouchableOpacity
                onPress={() => removeFromCart(item._id)}
                style={[styles.compactQtyBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="remove" size={12} color="#334155" />
              </TouchableOpacity>
              <BaseText variant="caption" style={styles.compactQtyText}>
                {qtyInCart}
              </BaseText>
              <TouchableOpacity
                onPress={() => addToCart(item)}
                style={[styles.compactQtyBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="add" size={12} color="#334155" />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              onPress={() => addToCart(item)}
              disabled={stock === 0}
              style={[
                styles.compactAddBtn,
                { backgroundColor: stock > 0 ? colors.primary : '#e2e8f0' }
              ]}
            >
              <Ionicons name="add" size={12} color="#fff" style={{ marginRight: 2 }} />
              <BaseText variant="caption" style={{ color: stock > 0 ? '#fff' : '#94a3b8', fontWeight: 'bold', fontSize: 10.5 }}>
                {stock > 0 ? 'MUA' : 'HẾT'}
              </BaseText>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  if (!loadingPermissions && !hasPermission('order:create')) {
    return (
      <NoPermissionGuard
        title="Tạo đơn hàng"
        message="Tài khoản của bạn không được cấp quyền tạo mới đơn hàng."
      />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: '#f8fafc', paddingBottom: insets.bottom }]}>
      {/* Curved Dome Header Bar */}
      <View
        style={[
          styles.headerBar,
          {
            backgroundColor: colors.primary,
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: 14,
            borderBottomLeftRadius: 16,
            borderBottomRightRadius: 16,
          },
        ]}
      >
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.navBtn}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
          <BaseText variant="h2" style={styles.headerTitle}>
            Đặt hàng & Công nợ
          </BaseText>
          <TouchableOpacity onPress={() => router.replace('/(tabs)/home')} style={styles.navBtn}>
            <Ionicons name="home-outline" size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Selectors Bar */}
      <View style={styles.selectorsBarContainer}>
        {/* Warehouse Selector */}
        <TouchableOpacity
          style={[styles.premiumSelector, { marginRight: 6 }]}
          onPress={() => setWarehouseModalVisible(true)}
          activeOpacity={0.7}
        >
          <Ionicons name="business" size={15} color={colors.primary} />
          <View style={styles.selectorTextContent}>
            <BaseText variant="caption" color="textSecondary" style={styles.selectorLabel}>
              KHO XUẤT HÀNG
            </BaseText>
            <BaseText variant="body" numberOfLines={1} style={styles.selectorValue}>
              {selectedWarehouse ? selectedWarehouse.name : 'Chọn kho...'}
            </BaseText>
          </View>
          <Ionicons name="chevron-down" size={12} color="#94a3b8" />
        </TouchableOpacity>

        {/* Customer Selector */}
        <TouchableOpacity
          style={styles.premiumSelector}
          onPress={() => setCustomerModalVisible(true)}
          activeOpacity={0.7}
        >
          <Ionicons name="people" size={15} color={colors.primary} />
          <View style={styles.selectorTextContent}>
            <BaseText variant="caption" color="textSecondary" style={styles.selectorLabel}>
              KHÁCH HÀNG
            </BaseText>
            <BaseText variant="body" numberOfLines={1} style={styles.selectorValue}>
              {selectedCustomer ? selectedCustomer.name : 'Chọn khách...'}
            </BaseText>
          </View>
          <Ionicons name="chevron-down" size={12} color="#94a3b8" />
        </TouchableOpacity>
      </View>

      {/* Credit Limit Alert Banner (Exceeded Limit Warning) */}
      {selectedCustomer && (selectedCustomer.creditLimit || 0) > 0 && (selectedCustomer.currentDebt || 0) > (selectedCustomer.creditLimit || 0) && (
        <View style={styles.creditWarnCard}>
          <View style={styles.creditWarnRow}>
            <Ionicons name="alert-circle" size={24} color="#dc2626" style={{ marginRight: 10 }} />
            <View style={{ flex: 1 }}>
              <BaseText variant="body" style={styles.creditWarnTitle}>
                CẢNH BÁO CÔNG NỢ
              </BaseText>
              <BaseText variant="caption" style={styles.creditWarnSubtitle}>
                Khách hàng đã vượt hạn mức tín dụng
              </BaseText>

              <View style={{ marginTop: 6 }}>
                <BaseText variant="caption" color="textSecondary" style={{ fontSize: 11 }}>
                  Hạn mức: <BaseText variant="caption" style={{ fontWeight: 'bold', color: '#1e293b', fontSize: 11 }}>{(selectedCustomer.creditLimit || 0).toLocaleString()} đ</BaseText>
                </BaseText>
                <BaseText variant="caption" color="textSecondary" style={{ marginTop: 2, fontSize: 11 }}>
                  Công nợ hiện tại: <BaseText variant="caption" style={{ fontWeight: 'bold', color: '#dc2626', fontSize: 11 }}>{(selectedCustomer.currentDebt || 0).toLocaleString()} đ</BaseText>
                </BaseText>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Search Input */}
      <View style={[styles.searchBar, { marginHorizontal: spacing.md, marginTop: 12, marginBottom: 12 }]}>
        <Ionicons name="search" size={18} color="#94a3b8" style={{ marginRight: 8 }} />
        <TextInput
          placeholder="Tìm theo tên sản phẩm hoặc mã SKU..."
          value={searchQuery}
          onChangeText={(text) => {
            setSearchQuery(text);
            setProdPage(1);
          }}
          style={styles.searchInput}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => {
            setSearchQuery('');
            setProdPage(1);
          }}>
            <Ionicons name="close-circle" size={18} color="#94a3b8" />
          </TouchableOpacity>
        )}
      </View>

      {/* Shopee-style Compact Category Bar */}
      <View style={styles.categoryBarWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryScrollContent}
        >
          {/* "Tất cả" Chip */}
          <TouchableOpacity
            style={[
              styles.categoryChip,
              selectedCategoryId === 'ALL' && [styles.categoryChipActive, { backgroundColor: colors.primary }]
            ]}
            onPress={() => handleSelectCategory('ALL')}
            activeOpacity={0.8}
          >
            <Ionicons
              name="grid-outline"
              size={13}
              color={selectedCategoryId === 'ALL' ? '#FFFFFF' : colors.primary}
              style={{ marginRight: 5 }}
            />
            <BaseText
              variant="caption"
              style={[
                styles.categoryChipText,
                selectedCategoryId === 'ALL' && styles.categoryChipTextActive
              ]}
            >
              Tất cả
            </BaseText>
          </TouchableOpacity>

          {/* Dynamic Categories Chips */}
          {categories.map((cat) => {
            const isActive = selectedCategoryId === cat._id;
            return (
              <TouchableOpacity
                key={cat._id}
                style={[
                  styles.categoryChip,
                  isActive && [styles.categoryChipActive, { backgroundColor: colors.primary }]
                ]}
                onPress={() => handleSelectCategory(cat._id)}
                activeOpacity={0.8}
              >
                <BaseText
                  variant="caption"
                  style={[
                    styles.categoryChipText,
                    isActive && styles.categoryChipTextActive
                  ]}
                >
                  {cat.name}
                </BaseText>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Main product Catalog */}
      <View style={{ flex: 1, paddingBottom: cart.length > 0 ? 80 : 0 }}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : filteredProducts.length === 0 ? (
          <View style={styles.center}>
            <Ionicons name="cube" size={48} color="#cbd5e1" style={{ marginBottom: 12 }} />
            <BaseText variant="body" color="textSecondary" style={{ textAlign: 'center', paddingHorizontal: 20 }}>
              {warehouseProducts.length === 0
                ? `Kho ${selectedWarehouse?.name || ''} hiện chưa có sản phẩm nào trong kho.`
                : 'Không tìm thấy sản phẩm nào phù hợp trong kho.'}
            </BaseText>
          </View>
        ) : (
          <FlatList
            data={paginatedProducts}
            keyExtractor={(item) => item._id}
            renderItem={renderProductItem}
            contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: 20 }}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
            }
          />
        )}

        {/* Product Pagination Bar */}
        {!loading && prodTotalPages > 1 && (
          <View style={styles.compactPageContainer}>
            <TouchableOpacity
              disabled={prodPage === 1}
              onPress={() => handlePageChange(prodPage - 1)}
              style={[styles.compactPageBtn, prodPage === 1 && styles.compactPageBtnDisabled]}
              activeOpacity={0.7}
            >
              <Ionicons name="chevron-back" size={15} color={prodPage === 1 ? '#cbd5e1' : colors.primary} />
              <BaseText variant="caption" style={{ color: prodPage === 1 ? '#cbd5e1' : colors.primary, fontWeight: '700', marginLeft: 3, fontSize: 12 }}>
                Trang trước
              </BaseText>
            </TouchableOpacity>

            <View style={{ alignItems: 'center' }}>
              <BaseText variant="caption" style={styles.compactPageInfo}>
                Trang {prodPage} / {prodTotalPages}
              </BaseText>
              {prodTotal > 0 && (
                <BaseText variant="caption" style={{ fontSize: 10, color: '#94a3b8', marginTop: 1 }}>
                  Tổng {prodTotal} sản phẩm
                </BaseText>
              )}
            </View>

            <TouchableOpacity
              disabled={prodPage === prodTotalPages}
              onPress={() => handlePageChange(prodPage + 1)}
              style={[styles.compactPageBtn, prodPage === prodTotalPages && styles.compactPageBtnDisabled]}
              activeOpacity={0.7}
            >
              <BaseText variant="caption" style={{ color: prodPage === prodTotalPages ? '#cbd5e1' : colors.primary, fontWeight: '700', marginRight: 3, fontSize: 12 }}>
                Trang sau
              </BaseText>
              <Ionicons name="chevron-forward" size={15} color={prodPage === prodTotalPages ? '#cbd5e1' : colors.primary} />
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Sticky Bottom Bar */}
      {cart.length > 0 && (
        <View style={[styles.bottomBar, { borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 24 : 12) + 8 }]}>
          <View style={styles.bottomBarLeft}>
            <BaseText variant="caption" color="textSecondary">TỔNG TẠM TÍNH</BaseText>
            <BaseText variant="body" style={[styles.totalText, { color: colors.error }]}>
              {totalItemsAmount.toLocaleString()} đ
            </BaseText>
            <BaseText variant="caption" color="textSecondary">
              ({cart.reduce((sum, i) => sum + i.quantity, 0)} sản phẩm)
            </BaseText>
          </View>
          <TouchableOpacity
            onPress={() => setCheckoutModalVisible(true)}
            style={[styles.checkoutBtn, { backgroundColor: colors.primary, borderRadius: borderRadius.sm }]}
          >
            <BaseText variant="body" style={{ color: '#fff', fontWeight: 'bold' }}>
              THANH TOÁN
            </BaseText>
            <Ionicons name="arrow-forward" size={18} color="#fff" style={{ marginLeft: 6 }} />
          </TouchableOpacity>
        </View>
      )}

      {/* ==================== SELECT WAREHOUSE MODAL ==================== */}
      <Modal visible={warehouseModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { borderTopLeftRadius: borderRadius.lg, borderTopRightRadius: borderRadius.lg }]}>
            <View style={styles.modalHeader}>
              <BaseText variant="body" style={{ fontWeight: 'bold', fontSize: 15 }}>Chọn kho xuất hàng</BaseText>
              <TouchableOpacity onPress={() => setWarehouseModalVisible(false)}>
                <Ionicons name="close" size={20} color="#334155" />
              </TouchableOpacity>
            </View>
            <View style={styles.modalSearch}>
              <Ionicons name="search" size={16} color="#94a3b8" style={{ marginRight: 8 }} />
              <TextInput
                placeholder="Tìm kho..."
                value={whSearchQuery}
                onChangeText={setWhSearchQuery}
                style={{ flex: 1, fontSize: 12.5 }}
              />
            </View>
            <FlatList
              data={filteredWarehouses}
              keyExtractor={(item) => item._id}
              renderItem={({ item }) => {
                const branchName = typeof item.branchId === 'object' && item.branchId?.name ? item.branchId.name : '';
                return (
                  <TouchableOpacity
                    onPress={() => handleSelectWarehouse(item)}
                    style={[styles.modalItem, { borderBottomColor: colors.border }]}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                        <BaseText variant="body" style={{ fontWeight: 'bold', fontSize: 13 }}>{item.name}</BaseText>
                        {branchName ? (
                          <View style={{ backgroundColor: '#e0f2fe', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginLeft: 6 }}>
                            <BaseText variant="caption" style={{ color: '#0284c7', fontSize: 10, fontWeight: '700' }}>
                              CN: {branchName}
                            </BaseText>
                          </View>
                        ) : null}
                      </View>
                      {item.address && <BaseText variant="caption" color="textSecondary" style={{ fontSize: 10.5, marginTop: 2 }}>{item.address}</BaseText>}
                    </View>
                    {selectedWarehouse?._id === item._id && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                  </TouchableOpacity>
                );
              }}
              contentContainerStyle={{ padding: spacing.md, paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 28 : 16) + 24 }}
            />
          </View>
        </View>
      </Modal>

      {/* ==================== SELECT CUSTOMER MODAL ==================== */}
      <Modal visible={customerModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { borderTopLeftRadius: borderRadius.lg, borderTopRightRadius: borderRadius.lg }]}>
            {showCreateCust ? (
              // Inline New Customer Creation Form
              <View style={{ flex: 1 }}>
                <View style={styles.modalHeader}>
                  <TouchableOpacity onPress={() => setShowCreateCust(false)} style={{ marginRight: 12 }}>
                    <Ionicons name="arrow-back" size={20} color="#334155" />
                  </TouchableOpacity>
                  <BaseText variant="body" style={{ fontWeight: 'bold', flex: 1, fontSize: 15 }}>Tạo khách hàng mới</BaseText>
                  <TouchableOpacity onPress={() => { setShowCreateCust(false); setCustomerModalVisible(false); }}>
                    <Ionicons name="close" size={20} color="#334155" />
                  </TouchableOpacity>
                </View>

                <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: 60 }}>
                  <BaseText variant="caption" style={{ fontWeight: 'bold', color: colors.primary, marginBottom: spacing.sm }}>
                    Nhập thông tin khách hàng mới:
                  </BaseText>

                  {/* Customer Name */}
                  <BaseText variant="caption" color="textSecondary" style={{ fontWeight: '600', marginBottom: 4 }}>
                    Tên khách hàng (*)
                  </BaseText>
                  <TextInput
                    placeholder="Ví dụ: Đại lý Minh Quân"
                    value={newCustName}
                    onChangeText={setNewCustName}
                    style={[styles.modalInput, { borderColor: colors.border, borderRadius: borderRadius.sm }]}
                  />

                  {/* Customer Phone */}
                  <BaseText variant="caption" color="textSecondary" style={{ fontWeight: '600', marginBottom: 4, marginTop: spacing.sm }}>
                    Số điện thoại (*)
                  </BaseText>
                  <TextInput
                    placeholder="Ví dụ: 0988xxxxxx"
                    value={newCustPhone}
                    onChangeText={setNewCustPhone}
                    keyboardType="phone-pad"
                    style={[styles.modalInput, { borderColor: colors.border, borderRadius: borderRadius.sm }]}
                  />

                  {/* Customer Address */}
                  <BaseText variant="caption" color="textSecondary" style={{ fontWeight: '600', marginBottom: 4, marginTop: spacing.sm }}>
                    Địa chỉ (*)
                  </BaseText>
                  <TextInput
                    placeholder="Ví dụ: 789 Nguyễn Trãi, Q5, HCM"
                    value={newCustAddress}
                    onChangeText={setNewCustAddress}
                    style={[styles.modalInput, { borderColor: colors.border, borderRadius: borderRadius.sm }]}
                  />

                  {/* Customer Type Segmented Selector */}
                  <BaseText variant="caption" color="textSecondary" style={{ fontWeight: '600', marginBottom: 6, marginTop: spacing.sm }}>
                    Phân loại khách hàng (*)
                  </BaseText>
                  <View style={styles.segmentedRow}>
                    {(['RETAILER', 'AGENT', 'DISTRIBUTOR', 'RETAIL_CHAIN'] as const).map(t => {
                      const label = t === 'RETAILER' ? 'Bán lẻ' : t === 'AGENT' ? 'Đại lý' : t === 'DISTRIBUTOR' ? 'NPP' : 'Chuỗi';
                      const active = newCustType === t;
                      return (
                        <TouchableOpacity
                          key={t}
                          onPress={() => setNewCustType(t)}
                          style={[
                            styles.segmentedBtn,
                            active && { backgroundColor: colors.primary, borderColor: colors.primary }
                          ]}
                        >
                          <BaseText variant="caption" style={{ color: active ? '#fff' : '#64748b', fontWeight: 'bold' }}>
                            {label}
                          </BaseText>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* Customer Region Segmented Selector */}
                  <BaseText variant="caption" color="textSecondary" style={{ fontWeight: '600', marginBottom: 6, marginTop: spacing.sm }}>
                    Khu vực
                  </BaseText>
                  <View style={styles.segmentedRow}>
                    {['Miền Nam', 'Miền Trung', 'Miền Bắc'].map(r => {
                      const active = newCustRegion === r;
                      return (
                        <TouchableOpacity
                          key={r}
                          onPress={() => setNewCustRegion(r)}
                          style={[
                            styles.segmentedBtn,
                            active && { backgroundColor: colors.primary, borderColor: colors.primary }
                          ]}
                        >
                          <BaseText variant="caption" style={{ color: active ? '#fff' : '#64748b', fontWeight: 'bold' }}>
                            {r}
                          </BaseText>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* Credit Limit Input */}
                  <BaseText variant="caption" color="textSecondary" style={{ fontWeight: '600', marginBottom: 4, marginTop: spacing.sm }}>
                    Hạn mức tín dụng (đ)
                  </BaseText>
                  <TextInput
                    placeholder="Ví dụ: 20000000"
                    value={newCustCreditLimit}
                    onChangeText={setNewCustCreditLimit}
                    keyboardType="numeric"
                    style={[styles.modalInput, { borderColor: colors.border, borderRadius: borderRadius.sm }]}
                  />

                  {/* Save Button */}
                  <TouchableOpacity
                    onPress={handleSaveAndSelectNewCustomer}
                    disabled={custSubmitLoading}
                    style={[styles.modalSubmitBtn, { backgroundColor: colors.primary, borderRadius: borderRadius.sm, marginTop: spacing.lg }]}
                  >
                    {custSubmitLoading ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <BaseText variant="body" style={{ color: '#fff', fontWeight: 'bold' }}>
                        LƯU & CHỌN KHÁCH HÀNG
                      </BaseText>
                    )}
                  </TouchableOpacity>
                </ScrollView>
              </View>
            ) : (
              // Customer Selection Search List
              <View style={{ flex: 1 }}>
                <View style={styles.modalHeader}>
                  <BaseText variant="body" style={{ fontWeight: 'bold', fontSize: 15 }}>Chọn khách hàng</BaseText>
                  <TouchableOpacity onPress={() => setCustomerModalVisible(false)}>
                    <Ionicons name="close" size={20} color="#334155" />
                  </TouchableOpacity>
                </View>
                <View style={styles.modalSearch}>
                  <Ionicons name="search" size={16} color="#94a3b8" style={{ marginRight: 8 }} />
                  <TextInput
                    placeholder="Tìm khách hàng theo tên, mã, SĐT..."
                    value={custSearchQuery}
                    onChangeText={setCustSearchQuery}
                    style={{ flex: 1, fontSize: 12.5 }}
                  />
                </View>

                {/* Inline new customer button */}
                <TouchableOpacity
                  onPress={() => setShowCreateCust(true)}
                  style={[styles.inlineCreateBtn, { borderColor: colors.primary }]}
                  activeOpacity={0.8}
                >
                  <Ionicons name="person-add-outline" size={15} color={colors.primary} style={{ marginRight: 6 }} />
                  <BaseText variant="caption" style={{ color: colors.primary, fontWeight: 'bold', fontSize: 12 }}>
                    Tạo khách hàng mới
                  </BaseText>
                </TouchableOpacity>

                <FlatList
                  data={filteredCustomers}
                  keyExtractor={(item) => item._id}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      onPress={() => handleSelectCustomer(item)}
                      style={[styles.modalItem, { borderBottomColor: colors.border }]}
                    >
                      <View style={{ flex: 1 }}>
                        <BaseText variant="body" style={{ fontWeight: 'bold', fontSize: 13 }}>{item.name}</BaseText>
                        <BaseText variant="caption" color="textSecondary" style={{ fontSize: 10.5 }}>SĐT: {item.phone} • Loại: {item.type}</BaseText>
                      </View>
                      {selectedCustomer?._id === item._id && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                    </TouchableOpacity>
                  )}
                  contentContainerStyle={{ padding: spacing.md, paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 28 : 16) + 24 }}
                />
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* ==================== CHECKOUT SHEET / FORM MODAL ==================== */}
      <Modal visible={checkoutModalVisible} animationType="slide">
        <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          {/* Custom Header (Dome shape) */}
          <View style={[styles.headerBar, { backgroundColor: colors.primary, paddingTop: Math.max(insets.top, 12), paddingBottom: 14 }]}>
            <View style={styles.headerRow}>
              <TouchableOpacity onPress={() => setCheckoutModalVisible(false)} style={styles.navBtn}>
                <Ionicons name="close" size={22} color="#fff" />
              </TouchableOpacity>
              <BaseText variant="h2" style={styles.headerTitle}>
                Hoàn tất thanh toán đơn
              </BaseText>
              <View style={{ width: 36 }} />
            </View>
          </View>

          <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: 120 }}>
            {/* Stage 1: Warehouse & Customer summary */}
            <BaseCard style={[styles.formSection, { marginBottom: spacing.md }]}>
              <BaseText variant="body" style={[styles.sectionTitle, { color: colors.primary }]}>
                1. Thông tin kho & khách hàng
              </BaseText>
              
              <View style={styles.infoField}>
                <BaseText variant="caption" color="textSecondary">Kho xuất hàng</BaseText>
                <BaseText variant="body" style={{ fontWeight: 'bold' }}>{selectedWarehouse?.name}</BaseText>
              </View>

              <View style={[styles.infoField, { marginTop: spacing.sm }]}>
                <BaseText variant="caption" color="textSecondary">Khách hàng nhận hàng</BaseText>
                <BaseText variant="body" style={{ fontWeight: 'bold' }}>
                  {selectedCustomer ? selectedCustomer.name : 'Chưa chọn khách hàng'}
                </BaseText>
                {selectedCustomer && (
                  <>
                    <BaseText variant="caption" color="textSecondary" style={{ marginTop: 2 }} numberOfLines={1}>
                      SĐT: {selectedCustomer.phone}{selectedCustomer.address ? ` • Địa chỉ: ${selectedCustomer.address}` : ''}
                    </BaseText>
                    <BaseText variant="caption" color="textSecondary" style={{ marginTop: 2 }}>
                      Hạn mức: {(selectedCustomer.creditLimit || 0).toLocaleString()} đ • Công nợ: {(selectedCustomer.currentDebt || 0).toLocaleString()} đ
                    </BaseText>
                  </>
                )}
              </View>
            </BaseCard>

            {/* Stage 2: Selected items review */}
            <BaseCard style={[styles.formSection, { marginBottom: spacing.md }]}>
              <BaseText variant="body" style={[styles.sectionTitle, { color: colors.primary }]}>
                2. Mặt hàng đã chọn ({cart.length})
              </BaseText>

              {cart.map(item => {
                const stock = inventoryMap[item.productId] || 0;
                const productDoc = warehouseProducts.find(p => p._id === item.productId);
                const imageSource = productDoc?.images && productDoc.images.length > 0 
                  ? { uri: getProductImageUrl(productDoc.images[0]) } 
                  : require('../assets/icons/icon.png');

                return (
                  <View key={item.productId} style={styles.reviewItemCardContainer}>
                    {/* Header: Img, Name, SKU/Unit, Delete button */}
                    <View style={styles.reviewItemHeaderRow}>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => {
                          if (productDoc?.images && productDoc.images.length > 0) {
                            setZoomImageUrl(getProductImageUrl(productDoc.images[0]));
                            setZoomTitle(item.name || 'Ảnh sản phẩm');
                            setZoomModalVisible(true);
                          }
                        }}
                      >
                        <Image
                          source={imageSource}
                          style={styles.reviewItemImgSquare}
                          defaultSource={require('../assets/icons/icon.png')}
                        />
                      </TouchableOpacity>

                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <BaseText variant="body" style={{ fontWeight: 'bold', fontSize: 13, color: '#0f172a', lineHeight: 17 }} numberOfLines={2}>
                          {item.name}
                        </BaseText>
                        <BaseText variant="caption" style={{ color: '#64748b', fontSize: 11, marginTop: 2 }}>
                          SKU: {item.sku || 'N/A'} • ĐVT: {item.unit || 'Cái'}
                        </BaseText>
                      </View>

                      <TouchableOpacity
                        onPress={() => setCart(cart.filter(c => c.productId !== item.productId))}
                        style={styles.reviewItemDeleteBtn}
                      >
                        <Ionicons name="trash-outline" size={19} color="#ef4444" />
                      </TouchableOpacity>
                    </View>

                    {/* Middle Row: Price Selector, Quantity, Discount % */}
                    <View style={styles.reviewItemControlsRow}>
                      {/* Price Dropdown Selector */}
                      <TouchableOpacity
                        onPress={() => {
                          Alert.alert(
                            'Chọn đơn giá',
                            'Chọn loại đơn giá áp dụng cho sản phẩm này:',
                            [
                              {
                                text: `Bán lẻ (${item.priceRetail.toLocaleString()} đ)`,
                                onPress: () => updateCartItemPriceType(item.productId, 'retail')
                              },
                              {
                                text: `Đại lý (${item.priceDistributor.toLocaleString()} đ)`,
                                onPress: () => updateCartItemPriceType(item.productId, 'distributor')
                              },
                              { text: 'Hủy bỏ', style: 'cancel' }
                            ]
                          );
                        }}
                        style={styles.priceSelectDropdownBox}
                        activeOpacity={0.7}
                      >
                        <BaseText variant="caption" style={{ fontSize: 11.5, fontWeight: '700', color: '#1e293b' }}>
                          {item.price === item.priceRetail ? 'Lẻ' : 'Sỉ'}: {item.price.toLocaleString()} đ
                        </BaseText>
                        <Ionicons name="chevron-down" size={12} color="#64748b" style={{ marginLeft: 4 }} />
                      </TouchableOpacity>

                      {/* Quantity Input */}
                      <View style={styles.inputGroupInline}>
                        <BaseText variant="caption" style={{ fontSize: 11.5, color: '#64748b', marginRight: 4, fontWeight: '600' }}>SL:</BaseText>
                        <TextInput
                          value={item.quantity.toString()}
                          keyboardType="numeric"
                          onChangeText={(v) => updateCartItemQty(item.productId, v)}
                          style={styles.reviewInputQtyBox}
                        />
                      </View>

                      {/* Discount % Input */}
                      <View style={styles.inputGroupInline}>
                        <BaseText variant="caption" style={{ fontSize: 11.5, color: '#64748b', marginRight: 4, fontWeight: '600' }}>CK (%):</BaseText>
                        <TextInput
                          value={item.discountPercent !== undefined && item.discountPercent !== 0 ? item.discountPercent.toString() : '0'}
                          keyboardType="numeric"
                          onChangeText={(v) => updateCartItemDiscountPercent(item.productId, v)}
                          onFocus={() => {
                            if (item.discountPercent === 0) {
                              updateCartItemDiscountPercent(item.productId, '');
                            }
                          }}
                          placeholder="0"
                          style={styles.reviewInputDiscBox}
                        />
                      </View>
                    </View>

                    {/* Footer Bar: Discount Amount Badge & Item Total (THÀNH TIỀN) */}
                    <View style={styles.reviewItemFooterBar}>
                      <View style={{ flex: 1 }}>
                        {item.discount > 0 ? (
                          <View style={styles.discountBadgeBox}>
                            <BaseText variant="caption" style={{ color: '#dc2626', fontSize: 10.5, fontWeight: 'bold' }}>
                              Giảm {item.discountPercent}% (-{item.discount.toLocaleString()} đ)
                            </BaseText>
                          </View>
                        ) : (
                          <BaseText variant="caption" style={{ color: '#94a3b8', fontSize: 11 }}>
                            Chưa giảm giá
                          </BaseText>
                        )}
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <BaseText variant="caption" style={{ color: '#475569', fontSize: 12, marginRight: 6, fontWeight: '600' }}>
                          Thành tiền:
                        </BaseText>
                        <BaseText variant="body" style={{ fontSize: 14, fontWeight: '800', color: colors.primary }}>
                          {item.total.toLocaleString()} đ
                        </BaseText>
                      </View>
                    </View>
                  </View>
                );
              })}
            </BaseCard>

            {/* Stage 3: Payment details */}
            <BaseCard style={styles.formSection}>
              <BaseText variant="body" style={[styles.sectionTitle, { color: colors.primary }]}>
                3. Chi tiết tài chính & Thanh toán
              </BaseText>

              <TextInput
                placeholder="Mã đơn hàng (Để trống để tự động sinh)"
                value={orderNumber}
                onChangeText={setOrderNumber}
                style={styles.formInput}
              />

              <View style={[styles.paymentGrid, { marginTop: spacing.sm }]}>
                <View style={{ flex: 1 }}>
                  <BaseText variant="caption" color="textSecondary" style={{ marginBottom: 4 }}>Chiết khấu đơn (%)</BaseText>
                  <TextInput
                    value={discountPercentStr}
                    keyboardType="numeric"
                    onChangeText={(v) => setDiscountPercentStr(v)}
                    onFocus={() => { if (discountPercentStr === '0') setDiscountPercentStr(''); }}
                    onBlur={() => { if (discountPercentStr === '') setDiscountPercentStr('0'); }}
                    placeholder="VD: 5 cho 5%"
                    style={styles.formInput}
                  />
                </View>

                <View style={{ flex: 1, marginLeft: spacing.sm }}>
                  <BaseText variant="caption" color="textSecondary">Khách trả trước (VND)</BaseText>
                  <TextInput
                    value={paidAmountStr}
                    keyboardType="numeric"
                    onChangeText={(v) => setPaidAmountStr(formatVndInput(v))}
                    onFocus={() => { if (paidAmountStr === '0') setPaidAmountStr(''); }}
                    onBlur={() => { if (paidAmountStr === '') setPaidAmountStr('0'); }}
                    style={styles.formInput}
                  />
                </View>
              </View>

              <TextInput
                placeholder="Ghi chú đơn hàng (Giao hàng, khuyến mãi, ...)"
                value={notes}
                onChangeText={setNotes}
                multiline
                numberOfLines={3}
                style={[styles.formInput, { height: 60, textAlignVertical: 'top', marginTop: spacing.sm }]}
              />

              {/* Financial summary calculations */}
              <View style={[styles.summaryCard, { marginTop: spacing.md, backgroundColor: '#f1f5f9' }]}>
                <View style={styles.summaryRow}>
                  <BaseText variant="body" color="textSecondary">Cộng tiền hàng:</BaseText>
                  <BaseText variant="body" style={{ fontWeight: 'bold' }}>{totalItemsAmount.toLocaleString()} đ</BaseText>
                </View>
                <View style={styles.summaryRow}>
                  <BaseText variant="body" color="textSecondary">
                    Chiết khấu đơn{discountPercent > 0 ? ` (${discountPercent}%)` : ''}:
                  </BaseText>
                  <BaseText variant="body" style={{ fontWeight: 'bold' }}>-{discountAmount.toLocaleString()} đ</BaseText>
                </View>
                <View style={[styles.summaryRow, { borderTopWidth: 1, borderTopColor: '#cbd5e1', paddingTop: spacing.xs, marginTop: spacing.xs }]}>
                  <BaseText variant="body" style={{ fontWeight: 'bold' }}>PHẢI THANH TOÁN:</BaseText>
                  <BaseText variant="body" style={{ fontWeight: 'bold', color: colors.primary }}>
                    {finalAmount.toLocaleString()} đ
                  </BaseText>
                </View>
                <View style={styles.summaryRow}>
                  <BaseText variant="body" color="textSecondary">Khách đã trả:</BaseText>
                  <BaseText variant="body" style={{ fontWeight: 'bold' }}>{paidAmount.toLocaleString()} đ</BaseText>
                </View>
                <View style={styles.summaryRow}>
                  <BaseText variant="body" style={{ fontWeight: 'bold' }}>GHI NỢ CÔNG NỢ:</BaseText>
                  <BaseText variant="body" style={{ fontWeight: 'bold', color: colors.error }}>
                    {remainingDebt.toLocaleString()} đ
                  </BaseText>
                </View>
              </View>

              {/* Real-time credit limit alerts inside the checkout form */}
              {isOverCreditLimit() && (
                <View style={[styles.creditWarnCard, { marginTop: spacing.md, padding: 12 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                    <Ionicons name="warning" size={20} color="#dc2626" style={{ marginRight: 6 }} />
                    <BaseText variant="body" style={{ fontWeight: 'bold', color: '#991b1b', fontSize: 13 }}>
                      CẢNH BÁO VƯỢT HẠN MỨC CÔNG NỢ
                    </BaseText>
                  </View>

                  <BaseText variant="caption" style={{ color: '#dc2626', marginBottom: 8, fontSize: 11 }}>
                    Khách hàng {selectedCustomer?.name} sẽ bị vượt hạn mức công nợ sau khi hoàn thành đơn:
                  </BaseText>

                  <View style={{ backgroundColor: '#fff', borderRadius: 6, padding: 10, borderWidth: 1, borderColor: '#fca5a5' }}>
                    <View style={styles.warnGridRow}>
                      <BaseText variant="caption" color="textSecondary" style={{ fontSize: 11 }}>Nợ hiện tại:</BaseText>
                      <BaseText variant="caption" style={{ fontWeight: '600', fontSize: 11 }}>{(selectedCustomer?.currentDebt || 0).toLocaleString()} đ</BaseText>
                    </View>
                    <View style={[styles.warnGridRow, { marginTop: 4 }]}>
                      <BaseText variant="caption" color="textSecondary" style={{ fontSize: 11 }}>Nợ phát sinh thêm:</BaseText>
                      <BaseText variant="caption" style={{ fontWeight: '600', color: colors.primary, fontSize: 11 }}>+{remainingDebt.toLocaleString()} đ</BaseText>
                    </View>
                    
                    <View style={{ height: 1, backgroundColor: '#fee2e2', marginVertical: 6 }} />
                    
                    <View style={styles.warnGridRow}>
                      <BaseText variant="caption" color="textSecondary" style={{ fontSize: 11 }}>Hạn mức cho phép:</BaseText>
                      <BaseText variant="caption" style={{ fontWeight: '600', fontSize: 11 }}>{(selectedCustomer?.creditLimit || 0).toLocaleString()} đ</BaseText>
                    </View>

                    <View style={[styles.warnGridRow, { marginTop: 6, backgroundColor: '#fef2f2', padding: 6, borderRadius: 4 }]}>
                      <BaseText variant="caption" style={{ fontWeight: 'bold', color: '#991b1b', fontSize: 11 }}>VƯỢT HẠN MỨC:</BaseText>
                      <BaseText variant="caption" style={{ fontWeight: 'bold', color: '#dc2626', fontSize: 11 }}>
                        {(((selectedCustomer?.currentDebt || 0) + remainingDebt) - (selectedCustomer?.creditLimit || 0)).toLocaleString()} đ
                      </BaseText>
                    </View>
                  </View>
                </View>
              )}
            </BaseCard>
          </ScrollView>

          {/* Sticky Checkout Confirm Bar (Compact Version) */}
          <View style={[styles.compactCheckoutBottomBar, { borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 24 : 12) + 8 }]}>
            <View style={{ flex: 1 }}>
              <BaseText variant="caption" color="textSecondary" style={{ fontSize: 10 }}>GHI NỢ CÔNG NỢ</BaseText>
              <BaseText variant="body" style={{ fontWeight: 'bold', color: colors.error, fontSize: 13 }}>
                {remainingDebt.toLocaleString()} đ
              </BaseText>
            </View>
            
            {submitLoading ? (
              <ActivityIndicator size="small" color={colors.primary} style={{ marginRight: 20 }} />
            ) : (
              <TouchableOpacity
                onPress={handleCheckoutPress}
                style={[styles.compactCheckoutBtn, { backgroundColor: colors.primary, borderRadius: borderRadius.sm }]}
              >
                <BaseText variant="caption" style={{ color: '#fff', fontWeight: 'bold', fontSize: 13 }}>
                  TẠO ĐƠN & GỬI DUYỆT
                </BaseText>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      {/* ==================== CUSTOM CREDIT ALERT MODAL ==================== */}
      <Modal visible={creditAlertVisible} animationType="fade" transparent>
        <View style={styles.alertOverlay}>
          <View style={styles.alertCard}>
            <View style={styles.alertHeader}>
              <Ionicons name="warning" size={22} color="#D97706" />
              <BaseText style={styles.alertTitle}>HẠN MỨC CÔNG NỢ VƯỢT QUÁ</BaseText>
            </View>

            {creditAlertData && (
              <View style={styles.alertBody}>
                <BaseText style={styles.alertDesc}>
                  Khách hàng <BaseText style={{ fontWeight: 'bold' }}>{creditAlertData.customerName}</BaseText> sẽ vượt hạn mức nợ:
                </BaseText>

                <View style={styles.debtGrid}>
                  <View style={styles.debtRow}>
                    <BaseText style={styles.debtLabel}>• Nợ hiện tại:</BaseText>
                    <BaseText style={styles.debtValue}>{creditAlertData.currentDebt.toLocaleString()} đ</BaseText>
                  </View>
                  <View style={styles.debtRow}>
                    <BaseText style={styles.debtLabel}>• Nợ phát sinh:</BaseText>
                    <BaseText style={[styles.debtValue, { color: '#2563EB', fontWeight: 'bold' }]}>+{creditAlertData.remainingDebt.toLocaleString()} đ</BaseText>
                  </View>
                  <View style={[styles.debtRow, { borderBottomColor: '#cbd5e1', borderBottomWidth: 0.5, paddingBottom: 6 }]}>
                    <BaseText style={styles.debtLabel}>• Nợ dự kiến:</BaseText>
                    <BaseText style={[styles.debtValue, { fontWeight: '700' }]}>{creditAlertData.projectedDebt.toLocaleString()} đ</BaseText>
                  </View>
                  <View style={[styles.debtRow, { paddingTop: 6 }]}>
                    <BaseText style={styles.debtLabel}>• Hạn mức tối đa:</BaseText>
                    <BaseText style={[styles.debtValue, { fontWeight: '700' }]}>{creditAlertData.creditLimit.toLocaleString()} đ</BaseText>
                  </View>
                  <View style={styles.debtRow}>
                    <BaseText style={[styles.debtLabel, { color: '#DC2626', fontWeight: 'bold' }]}>• Vượt hạn mức:</BaseText>
                    <BaseText style={[styles.debtValue, { color: '#DC2626', fontWeight: 'bold', fontSize: 13.5 }]}>
                      {creditAlertData.overAmt.toLocaleString()} đ
                    </BaseText>
                  </View>
                </View>

                <BaseText style={styles.alertPrompt}>
                  Bạn có muốn tiếp tục tạo đơn hàng nợ vượt hạn mức này không?
                </BaseText>
              </View>
            )}

            <View style={styles.alertFooter}>
              <TouchableOpacity
                onPress={() => setCreditAlertVisible(false)}
                style={[styles.alertButton, styles.alertBtnCancel]}
              >
                <BaseText style={styles.alertBtnTextCancel}>HỦY BỎ</BaseText>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setCreditAlertVisible(false);
                  handleCreateOrder(true);
                }}
                style={[styles.alertButton, styles.alertBtnConfirm]}
              >
                <BaseText style={styles.alertBtnTextConfirm}>VẪN TẠO ĐƠN</BaseText>
              </TouchableOpacity>
            </View>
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
  headerBar: {
    paddingHorizontal: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 5,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 18,
  },
  selectorsBarContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: '#f8fafc',
  },
  premiumSelector: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    elevation: 1.5,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
  },
  selectorTextContent: {
    flex: 1,
    marginLeft: 6,
  },
  selectorLabel: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#64748b',
    letterSpacing: 0.3,
  },
  selectorValue: {
    fontWeight: '700',
    fontSize: 11.5,
    color: '#1e293b',
    marginTop: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 40,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#334155',
  },
  categoryTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productCard: {
    padding: 12,
  },
  productInfoRow: {
    flexDirection: 'row',
  },
  productImage: {
    width: 64,
    height: 64,
    backgroundColor: '#f1f5f9',
  },
  productMeta: {
    flex: 1,
    marginLeft: 12,
    justifyContent: 'space-between',
  },
  productName: {
    fontWeight: 'bold',
    fontSize: 15,
    color: '#1e293b',
  },
  priceGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  priceCol: {
    flex: 0.48,
    backgroundColor: '#f8fafc',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 6,
    alignItems: 'center',
  },
  cardActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  qtyContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 16,
    padding: 2,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    marginHorizontal: 12,
    fontWeight: 'bold',
    minWidth: 20,
    textAlign: 'center',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  creditBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    marginHorizontal: 16,
    marginTop: 10,
    borderRadius: 6,
    borderWidth: 1,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  bottomBarLeft: {
    flex: 1,
  },
  totalText: {
    fontWeight: 'bold',
    fontSize: 18,
  },
  checkoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    maxHeight: SCREEN_HEIGHT * 0.85,
    minHeight: SCREEN_HEIGHT * 0.6,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e2e8f0',
  },
  modalSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginVertical: 6,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
  },
  modalItem: {
    flexDirection: 'row',
    paddingVertical: 8,
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  formSection: {
    padding: 10,
  },
  sectionTitle: {
    fontWeight: 'bold',
    fontSize: 13.5,
    marginBottom: 6,
  },
  infoField: {
    marginBottom: 8,
  },
  switchModeRow: {
    flexDirection: 'row',
    marginVertical: 10,
  },
  modeToggleBtn: {
    flex: 1,
    paddingVertical: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 4,
  },
  customerSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  formInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 12.5,
    backgroundColor: '#fff',
    color: '#334155',
  },
  dropdownGrid: {
    flexDirection: 'row',
    marginTop: 10,
  },
  gridSelector: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    padding: 8,
    backgroundColor: '#fff',
  },
  reviewItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  reviewInputCol: {
    width: 60,
    alignItems: 'center',
  },
  reviewInputQty: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    width: 48,
    height: 32,
    textAlign: 'center',
    fontSize: 13,
    backgroundColor: '#fff',
    marginTop: 2,
    paddingVertical: 0,
  },
  reviewInputDisc: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    width: 64,
    height: 32,
    textAlign: 'center',
    fontSize: 12,
    backgroundColor: '#fff',
    marginTop: 2,
    paddingVertical: 0,
  },
  paymentGrid: {
    flexDirection: 'row',
  },
  summaryCard: {
    padding: 12,
    borderRadius: 6,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 2,
  },
  warnGridRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#fff',
    color: '#334155',
  },
  segmentedRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  segmentedBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
    backgroundColor: '#fff',
  },
  modalSubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
  },
  inlineCreateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 12,
    marginVertical: 4,
    paddingVertical: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 6,
    backgroundColor: '#fff',
  },
  compactProductRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    borderRadius: 8,
    marginVertical: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 2,
    elevation: 1,
  },
  compactProductImg: {
    width: 48,
    height: 48,
    backgroundColor: '#f1f5f9',
  },
  compactProductDetails: {
    flex: 1,
    marginLeft: 10,
    justifyContent: 'center',
  },
  compactProductName: {
    fontWeight: 'bold',
    fontSize: 13,
    color: '#1e293b',
  },
  compactProductSku: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 2,
  },
  compactPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  compactPriceText: {
    fontSize: 10.5,
    color: '#64748b',
  },
  compactProductAction: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 70,
  },
  compactQtyContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 2,
  },
  compactQtyBtn: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactQtyText: {
    fontWeight: 'bold',
    fontSize: 12,
    minWidth: 18,
    textAlign: 'center',
    color: '#1e293b',
  },
  compactAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    minWidth: 55,
  },
  compactPageContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginHorizontal: 16,
    borderRadius: 12,
    marginTop: 6,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  compactPageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#DCFCE7',
  },
  compactPageBtnDisabled: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  compactPageInfo: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1E293B',
  },
  priceSelectDropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingHorizontal: 8,
    height: 32,
    backgroundColor: '#f8fafc',
  },
  priceSelectText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#334155',
  },
  compactModalHeaderBar: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  compactCheckoutBottomBar: {
    backgroundColor: '#fff',
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  compactCheckoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    justifyContent: 'center',
  },
  reviewItemCardContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
    overflow: 'hidden',
  },
  reviewItemHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: '#f1f5f9',
  },
  reviewItemImgSquare: {
    width: 44,
    height: 44,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
  },
  reviewItemControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  priceSelectDropdownBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  inputGroupInline: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  reviewInputQtyBox: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    width: 46,
    height: 32,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: 'bold',
    backgroundColor: '#fff',
    color: '#0f172a',
    paddingVertical: 0,
  },
  reviewInputDiscBox: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    width: 46,
    height: 32,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: 'bold',
    backgroundColor: '#fff',
    color: '#0f172a',
    paddingVertical: 0,
  },
  reviewItemFooterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  discountBadgeBox: {
    backgroundColor: '#fef2f2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: 'flex-start',
  },
  reviewItemImg: {
    width: 40,
    height: 40,
    backgroundColor: '#f1f5f9',
    marginRight: 4,
  },
  reviewItemCard: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  reviewItemTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  reviewItemDeleteBtn: {
    padding: 6,
    marginLeft: 8,
  },
  reviewItemBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  reviewItemPriceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  reviewItemInputsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  compactInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  compactInputLabel: {
    fontSize: 10.5,
    marginRight: 4,
    color: '#64748b',
  },
  creditWarnCard: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 8,
    padding: 12,
    marginHorizontal: 16,
    marginTop: 10,
  },
  creditWarnRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  creditWarnTitle: {
    fontWeight: 'bold',
    color: '#991b1b',
    fontSize: 13,
  },
  creditWarnSubtitle: {
    color: '#dc2626',
    fontWeight: 'bold',
    fontSize: 11.5,
    marginTop: 2,
  },
  alertOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  alertCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    width: '100%',
    maxWidth: 340,
    padding: 20,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    gap: 8,
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#D97706',
    flex: 1,
  },
  alertBody: {
    marginBottom: 20,
  },
  alertDesc: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 18,
    marginBottom: 12,
  },
  debtGrid: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  debtRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 3,
  },
  debtLabel: {
    fontSize: 12,
    color: '#475569',
  },
  debtValue: {
    fontSize: 12,
    color: '#1E293B',
    textAlign: 'right',
  },
  alertPrompt: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E293B',
    lineHeight: 18,
  },
  alertFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  alertButton: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 100,
  },
  alertBtnCancel: {
    backgroundColor: '#F1F5F9',
  },
  alertBtnConfirm: {
    backgroundColor: '#DC2626',
  },
  alertBtnTextCancel: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  alertBtnTextConfirm: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  categoryBarWrapper: {
    marginBottom: 10,
  },
  categoryScrollContent: {
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 8,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  categoryChipActive: {
    borderColor: 'transparent',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  categoryChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  categoryChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
