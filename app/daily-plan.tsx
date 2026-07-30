import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Dimensions,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
  Image,
  Modal,
  Animated,
  Easing,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';

import BaseText from '../components/ui/BaseText';
import ImageZoomModal from '../components/ui/ImageZoomModal';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import { MID_DAY_REPORT_HOUR, EOD_WARNING_HOUR, EOD_WARNING_MINUTE, EOD_DEADLINE_HOUR, EOD_DEADLINE_MINUTE } from '../src/config/env';
import LottieView from 'lottie-react-native';
import * as ImagePicker from 'expo-image-picker';

let Location: typeof import('expo-location') | null = null;
try { Location = require('expo-location'); } catch { /* no native yet */ }

const { width } = Dimensions.get('window');

const pad2 = (n: number) => String(n).padStart(2, '0');

const formatVND = (val: string | number) => {
  if (val === undefined || val === null || val === '') return '';
  const clean = String(val).replace(/\D/g, '');
  if (!clean) return '';
  return Number(clean).toLocaleString('vi-VN') + 'đ';
};

const formatVNDNoSuffix = (val: string | number) => {
  if (val === undefined || val === null || val === '') return '';
  const clean = String(val).replace(/\D/g, '');
  if (!clean) return '';
  return Number(clean).toLocaleString('vi-VN');
};

const calculateTotalHours = (checkIn: string, checkOut: string) => {
  if (!checkIn || !checkOut) return 'N/A';
  try {
    const parseTime = (t: string) => {
      const cleaned = t.trim().toLowerCase();
      const match = cleaned.match(/(\d+):(\d+)(?:\s*(am|pm))?/);
      if (!match) return null;
      let h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      const isPm = match[3] === 'pm';
      const isAm = match[3] === 'am';
      if (isPm && h < 12) h += 12;
      if (isAm && h === 12) h = 0;
      return h * 60 + m;
    };
    const inMin = parseTime(checkIn);
    const outMin = parseTime(checkOut);
    if (inMin === null || outMin === null) return 'N/A';
    let diff = outMin - inMin;
    if (diff < 0) diff += 24 * 60;
    const hrs = Math.floor(diff / 60);
    const mins = diff % 60;
    return `${hrs}h ${mins}m`;
  } catch (err) {
    return 'N/A';
  }
};

export default function DailyPlanScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // Real-time clock
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  // Keyboard awareness logic
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  /* ─── State ─── */
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showReportDetails, setShowReportDetails] = useState(false);

  // Database logs
  const [todayPlan, setTodayPlan] = useState<any>(null);
  const [todayLog, setTodayLog] = useState<any>(null);

  // Zoom Modal States
  const [zoomModalVisible, setZoomModalVisible] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [zoomTitle, setZoomTitle] = useState<string>('');
  const [todayStats, setTodayStats] = useState<any>({
    visitsActual: 0,
    ordersActual: 0,
    revenueActual: 0,
    collectionActual: 0
  });
  const [todayMidDayReport, setTodayMidDayReport] = useState<any>(null);

  // Form 1: Daily Plan fields
  const [visitsTarget, setVisitsTarget] = useState('20');
  const [newSkuTarget, setNewSkuTarget] = useState('2');
  const [ordersTarget, setOrdersTarget] = useState('3');
  const [newCustomersTarget, setNewCustomersTarget] = useState('1');
  const [revenueTarget, setRevenueTarget] = useState('2000000');
  const [salesTarget, setSalesTarget] = useState('2000000');
  const [notes, setNotes] = useState('');

  // Checklist tasks for Daily Plan
  const [tasks, setTasks] = useState([
    { id: 1, text: 'Ghé thăm khách hàng theo tuyến', checked: true },
    { id: 2, text: 'Giới thiệu sản phẩm / SKU mới', checked: true },
    { id: 3, text: 'Trưng bày & kiểm tra tồn kho', checked: false },
    { id: 4, text: 'Thu thập đơn hàng', checked: false },
    { id: 5, text: 'Hỗ trợ khách hàng & chăm sóc', checked: false },
  ]);

  // Form 2: Mid-day Report fields
  const [showMidDayForm, setShowMidDayForm] = useState(false);
  // Kiểm soát màn hình sau khi gửi báo cáo giữa ngày:
  // true  → Screen 9: màn hình thành công (timeline + nút TIẾP TỤC LÀM VIỆC)
  // false → Screen 10: dashboard buổi chiều (stats + cảnh báo + BÁO CÁO CUỐI NGÀY)
  const [showMidDaySuccess, setShowMidDaySuccess] = useState(false);
  const [midVisits, setMidVisits] = useState('0');
  const [midSku, setMidSku] = useState('0');
  const [midOrders, setMidOrders] = useState('0');
  const [midCustomers, setMidCustomers] = useState('0');
  const [midRevenuePlan, setMidRevenuePlan] = useState('0');
  const [midSales, setMidSales] = useState('0');
  const [midNotes, setMidNotes] = useState('');

  // ─── Form 3: End-of-Day (EOD) Report states ───
  const [todayEndDayReport, setTodayEndDayReport] = useState<any>(null);
  const [showEodForm, setShowEodForm] = useState(false);
  const [eodVisits, setEodVisits] = useState('0');
  const [eodOrders, setEodOrders] = useState('0');
  const [eodRevenue, setEodRevenue] = useState('0');
  const [eodCollection, setEodCollection] = useState('0');
  const [eodBestSkuInfo, setEodBestSkuInfo] = useState('');
  const [eodStockInfo, setEodStockInfo] = useState('');
  const [eodObstacles, setEodObstacles] = useState('');
  const [eodSuggestions, setEodSuggestions] = useState('');
  const [eodImages, setEodImages] = useState<string[]>([]);

  // ─── Form 4: EOD Check-out / Timekeeping states ───
  const [showEodCheckout, setShowEodCheckout] = useState(false);
  const [checkoutImage, setCheckoutImage] = useState<string | null>(null);
  const [checkoutGpsText, setCheckoutGpsText] = useState('Đang xác định vị trí...');
  const [checkoutGpsCoords, setCheckoutGpsCoords] = useState('');
  const [checkoutGpsProgress, setCheckoutGpsProgress] = useState(0);
  const [isCheckoutGpsModalVisible, setIsCheckoutGpsModalVisible] = useState(false);

  /* ─── Checkout Button Animations ─── */
  const [pulseAnim] = useState(new Animated.Value(1));
  const [rippleAnim] = useState(new Animated.Value(0));

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 1200,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1200,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const rippleLoop = Animated.loop(
      Animated.timing(rippleAnim, {
        toValue: 1,
        duration: 2000,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      })
    );

    if (checkoutImage) {
      pulseLoop.start();
      rippleLoop.start();
    } else {
      pulseLoop.stop();
      rippleLoop.stop();
      pulseAnim.setValue(1);
      rippleAnim.setValue(0);
    }

    return () => {
      pulseLoop.stop();
      rippleLoop.stop();
    };
  }, [checkoutImage]);

  const rippleScale = rippleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.4],
  });

  const rippleOpacity = rippleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.6, 0],
  });

  const fetchCheckoutLocation = async () => {
    if (!Location) {
      setCheckoutGpsText('GPS không khả dụng');
      return;
    }
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setCheckoutGpsText('Chưa cấp quyền GPS');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = loc.coords;
      setCheckoutGpsCoords(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);

      let addressStr = `${latitude.toFixed(5)}° N, ${longitude.toFixed(5)}° E`;
      try {
        const [geo] = await Location.reverseGeocodeAsync({ latitude, longitude });
        if (geo) {
          const detail = geo.street || geo.name || '';
          const district = geo.district || geo.subregion || '';
          const city = geo.city || geo.region || '';
          const parts = [detail, district, city].filter(Boolean);
          if (parts.length > 0) addressStr = parts.join(', ');
        }
      } catch (err) {
        console.log('Geocoding error:', err);
      }
      setCheckoutGpsText(addressStr);
    } catch (e) {
      setCheckoutGpsText('Không lấy được GPS');
    }
  };

  useEffect(() => {
    if (showEodCheckout) {
      setCheckoutGpsText('Đang xác định vị trí...');
      setCheckoutGpsCoords('');
      fetchCheckoutLocation();
    }
  }, [showEodCheckout]);

  const toggleTask = (id: number) => {
    setTasks(prev =>
      prev.map(t => (t.id === id ? { ...t, checked: !t.checked } : t))
    );
  };

  const handleCurrencyChange = (val: string, setter: (v: string) => void) => {
    const clean = val.replace(/\D/g, '');
    setter(clean);
  };

  /* ─── Fetch data ─── */
  const fetchData = async () => {
    try {
      setLoading(true);
      const [planRes, logRes, routesRes, midDayRes, eodRes] = await Promise.all([
        api.get('/sales/daily-plan/today'),
        api.get('/timekeeping/my-status'),
        api.get('/sales/routes'),
        api.get('/sales/mid-day-report/today'),
        api.get('/sales/end-day-report/today'),
      ]);

      // 1. Process Daily Plan
      if (planRes.data?.status === 'success') {
        const plan = planRes.data.data?.plan;
        const stats = planRes.data.data?.stats;
        setTodayPlan(plan);
        if (stats) setTodayStats(stats);

        if (plan) {
          setVisitsTarget(String(plan.visitsTarget || '0'));
          setNewSkuTarget(String(plan.newSkuTarget || '0'));
          setOrdersTarget(String(plan.ordersTarget || '0'));
          setNewCustomersTarget(String(plan.newCustomersTarget || '0'));
          setRevenueTarget(String(plan.revenueTarget || '0'));
          setSalesTarget(String(plan.salesTarget || '0'));
          setNotes(plan.notes || '');

          if (plan.tasks && plan.tasks.length > 0) {
            setTasks(prev =>
              prev.map(t => ({
                ...t,
                checked: plan.tasks.includes(t.text),
              }))
            );
          }

          // Pre-fill actual statistics into Mid-day form
          setMidVisits(String(stats?.visitsActual || plan.visitsTarget || '0'));
          setMidSku(String(plan.newSkuTarget || '2'));
          setMidOrders(String(stats?.ordersActual || plan.ordersTarget || '0'));
          setMidCustomers(String(plan.newCustomersTarget || '1'));
          setMidRevenuePlan(String(plan.revenueTarget || '2000000'));
          setMidSales(String(stats?.revenueActual || plan.salesTarget || '0'));

          // Pre-fill live stats into EOD form by default (overridden if EOD report exists)
          setEodVisits(String(stats?.visitsActual || plan.visitsTarget || '0'));
          setEodOrders(String(stats?.ordersActual || plan.ordersTarget || '0'));
          setEodRevenue(String(stats?.revenueActual || plan.salesTarget || '0'));
          setEodCollection(String(stats?.collectionActual || '0'));
        } else {
          // Calculate default targets based on database routes
          if (routesRes.data?.status === 'success' && user) {
            const userId = user.id;
            const myRoutes = routesRes.data.data?.routes?.filter(
              (r: any) => r.salesId?._id === userId || r.salesId === userId
            );
            if (myRoutes && myRoutes.length > 0) {
              const totalCustomers = myRoutes.reduce(
                (acc: number, r: any) => acc + (r.customerIds?.length || 0),
                0
              );
              if (totalCustomers > 0) {
                setVisitsTarget(String(totalCustomers));
                setOrdersTarget(String(Math.max(1, Math.round(totalCustomers * 0.7))));
                setNewSkuTarget(String(Math.max(1, Math.round(totalCustomers * 0.1))));
                setNewCustomersTarget(String(Math.max(1, Math.round(totalCustomers * 0.05))));
              }
            }
          }
        }
      }

      // 2. Process Timekeeping Log
      if (logRes.data?.status === 'success') {
        setTodayLog(logRes.data.data);
      }

      // 3. Process Mid-day Report
      if (midDayRes.data?.status === 'success') {
        const report = midDayRes.data.data?.report;
        setTodayMidDayReport(report);
        if (report) {
          setShowMidDaySuccess(true);
        }
      }

      // 4. Process End-of-Day Report
      if (eodRes.data?.status === 'success') {
        const report = eodRes.data.data?.report;
        setTodayEndDayReport(report);
        if (report) {
          setEodVisits(String(report.visitsActual || '0'));
          setEodOrders(String(report.ordersActual || '0'));
          setEodRevenue(String(report.revenueActual || '0'));
          setEodCollection(String(report.collectionActual || '0'));
          setEodBestSkuInfo(report.bestSkuInfo || '');
          setEodStockInfo(report.stockInfo || '');
          setEodObstacles(report.obstacles || '');
          setEodSuggestions(report.suggestions || '');
          setEodImages(report.images || []);
        }
      }
    } catch (e) {
      console.log('Error fetching daily plan data:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  /* ─── Submit Daily Plan ─── */
  const handleSubmitPlan = async () => {
    if (
      !visitsTarget.trim() ||
      !newSkuTarget.trim() ||
      !ordersTarget.trim() ||
      !newCustomersTarget.trim() ||
      !revenueTarget.trim() ||
      !salesTarget.trim()
    ) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập đầy đủ tất cả các mục tiêu bắt buộc.');
      return;
    }

    try {
      setSubmitting(true);
      const checkedTasks = tasks.filter(t => t.checked).map(t => t.text);

      const res = await api.post('/sales/daily-plan', {
        visitsTarget: Number(visitsTarget),
        newSkuTarget: Number(newSkuTarget),
        ordersTarget: Number(ordersTarget),
        newCustomersTarget: Number(newCustomersTarget),
        revenueTarget: Number(revenueTarget),
        salesTarget: Number(salesTarget),
        tasks: checkedTasks,
        notes,
      });

      if (res.data?.status === 'success') {
        Toast.show({ type: 'success', text1: 'Đã gửi kế hoạch thành công!' });
        await fetchData();
      } else {
        Toast.show({ type: 'error', text1: 'Lỗi', text2: res.data?.message });
      }
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || e.message || 'Không thể gửi kế hoạch.');
    } finally {
      setSubmitting(false);
    }
  };

  /* ─── Submit Mid-day Report ─── */
  const handleSubmitMidDayReport = async () => {
    if (
      !midVisits.trim() ||
      !midSku.trim() ||
      !midOrders.trim() ||
      !midCustomers.trim() ||
      !midRevenuePlan.trim() ||
      !midSales.trim()
    ) {
      Alert.alert('Thiếu thông tin', 'Vui lòng điền đầy đủ số liệu báo cáo giữa ngày.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await api.post('/sales/mid-day-report', {
        visitsActual: Number(midVisits),
        newSkuActual: Number(midSku),
        ordersActual: Number(midOrders),
        newCustomersActual: Number(midCustomers),
        revenueActual: Number(midRevenuePlan),
        salesActual: Number(midSales),
        notes: midNotes,
      });

      if (res.data?.status === 'success') {
        Toast.show({ type: 'success', text1: 'Gửi báo cáo giữa ngày thành công!' });
        setShowMidDayForm(false);
        // Hiển thị Screen 9 (màn hình thành công) ngay sau khi gửi
        setShowMidDaySuccess(true);
        await fetchData();
      } else {
        Toast.show({ type: 'error', text1: 'Lỗi', text2: res.data?.message });
      }
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || e.message || 'Không thể gửi báo cáo.');
    } finally {
      setSubmitting(false);
    }
  };

  /* ─── EOD Image Picker Helpers ─── */
  const handlePickEodImage = async () => {
    if (eodImages.length >= 100) {
      Alert.alert('Giới hạn', 'Bạn chỉ được chụp/chọn tối đa 100 ảnh minh chứng.');
      return;
    }
    Alert.alert('Thêm ảnh minh chứng', 'Vui lòng chọn nguồn ảnh', [
      { text: 'Chụp ảnh mới', onPress: () => captureEodImage('camera') },
      { text: 'Chọn từ thư viện', onPress: () => captureEodImage('library') },
      { text: 'Hủy', style: 'cancel' }
    ]);
  };

  const captureEodImage = async (type: 'camera' | 'library') => {
    try {
      let result;
      if (type === 'camera') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Quyền máy ảnh', 'Cần quyền truy cập camera để chụp ảnh.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          allowsEditing: false,
          quality: 0.5,
          base64: true
        });
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Quyền thư viện', 'Cần quyền truy cập thư viện để chọn ảnh.');
          return;
        }
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          allowsEditing: false,
          quality: 0.5,
          base64: true
        });
      }

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const base64 = result.assets[0].base64;
        if (base64) {
          setEodImages(prev => [...prev, `data:image/jpeg;base64,${base64}`]);
          Toast.show({ type: 'success', text1: 'Đã thêm ảnh minh chứng!' });
        }
      }
    } catch (e) {
      console.log('Error picking EOD image:', e);
      Alert.alert('Lỗi', 'Không thể chọn/chụp ảnh.');
    }
  };

  const handleRemoveEodImage = (index: number) => {
    setEodImages(prev => prev.filter((_, i) => i !== index));
  };

  /* ─── Submit End-of-Day Report (Screen 11) ─── */
  const handleSubmitEndDayReport = async () => {
    if (!eodVisits.trim() || !eodOrders.trim() || !eodRevenue.trim() || !eodCollection.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập các thông tin số liệu cơ bản.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await api.post('/sales/end-day-report', {
        visitsActual: Number(eodVisits),
        ordersActual: Number(eodOrders),
        revenueActual: Number(eodRevenue),
        collectionActual: Number(eodCollection),
        bestSkuInfo: eodBestSkuInfo,
        stockInfo: eodStockInfo,
        obstacles: eodObstacles,
        suggestions: eodSuggestions,
        images: eodImages
      });

      if (res.data?.status === 'success') {
        Toast.show({ type: 'success', text1: 'Gửi báo cáo cuối ngày thành công!' });
        setShowEodForm(false);
        await fetchData();
      } else {
        Toast.show({ type: 'error', text1: 'Lỗi', text2: res.data?.message });
      }
    } catch (e: any) {
      Alert.alert('Lỗi gửi báo cáo', e?.response?.data?.message || e.message || 'Không thể gửi báo cáo cuối ngày.');
    } finally {
      setSubmitting(false);
    }
  };

  /* ─── EOD Check-out GPS Handlers (Screen 13) ─── */
  const handleCaptureCheckoutPhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Quyền máy ảnh', 'Cần cấp quyền truy cập camera để chụp ảnh điểm danh.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.5,
        base64: true
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const base64 = result.assets[0].base64;
        if (base64) {
          setCheckoutImage(`data:image/jpeg;base64,${base64}`);
          Toast.show({ type: 'success', text1: 'Đã chụp ảnh điểm danh ra!' });
        }
      }
    } catch (e) {
      console.log('Error capturing checkout image:', e);
      Alert.alert('Lỗi', 'Không thể chụp ảnh.');
    }
  };

  const handleExecuteCheckout = async () => {
    if (!checkoutImage) {
      Alert.alert('Thiếu ảnh minh chứng', 'Vui lòng chụp ảnh minh chứng trước khi điểm danh ra!');
      return;
    }

    setIsCheckoutGpsModalVisible(true);
    setCheckoutGpsProgress(10);
    setCheckoutGpsText('Đang kiểm tra quyền vị trí...');

    try {
      if (!Location) throw new Error('GPS không khả dụng');
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Chưa cấp quyền định vị GPS');

      setCheckoutGpsProgress(45);
      setCheckoutGpsText('Đang tìm tín hiệu vệ tinh...');
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = loc.coords;
      setCheckoutGpsCoords(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);

      setCheckoutGpsProgress(75);
      setCheckoutGpsText('Đang phân tích địa chỉ...');
      let addressStr = `${latitude.toFixed(5)}° N, ${longitude.toFixed(5)}° E`;
      try {
        const [geo] = await Location.reverseGeocodeAsync({ latitude, longitude });
        if (geo) {
          const detail = geo.street || geo.name || '';
          const district = geo.district || geo.subregion || '';
          const city = geo.city || geo.region || '';
          const parts = [detail, district, city].filter(Boolean);
          if (parts.length > 0) addressStr = parts.join(', ');
        }
      } catch (err) {
        console.log('Geocoding error:', err);
      }
      setCheckoutGpsText(addressStr);

      setCheckoutGpsProgress(90);
      setCheckoutGpsText('Đang xác nhận với máy chủ...');
      const res = await api.post('/timekeeping/mobile-checkout', {
        gpsCoords: `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
        gpsAddress: addressStr,
        image: checkoutImage,
        notes: 'Chấm công ra Mobile GPS'
      });

      setCheckoutGpsProgress(100);
      setTimeout(async () => {
        setIsCheckoutGpsModalVisible(false);
        if (res.data?.status === 'success' || res.data?.message?.includes('thành công')) {
          Toast.show({ type: 'success', text1: 'ĐIỂM DANH RA THÀNH CÔNG!' });
          setCheckoutImage(null);
          setShowEodCheckout(false);
          await fetchData();
        } else {
          Toast.show({ type: 'error', text1: 'Lỗi', text2: res.data?.message });
        }
      }, 300);

    } catch (e: any) {
      setIsCheckoutGpsModalVisible(false);
      Alert.alert('Lỗi điểm danh ra', e?.response?.data?.message || e.message || 'Không kết nối được server.');
    }
  };

  // Helper date/time formats
  const formattedRealtime = `${pad2(now.getDate())}/${pad2(now.getMonth() + 1)}/${now.getFullYear()} ${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;

  const getFormattedTime = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      const localD = new Date(d.getTime() + 7 * 60 * 60 * 1000);
      return `${pad2(localD.getUTCHours())}:${pad2(localD.getUTCMinutes())} ${localD.getUTCHours() >= 12 ? 'PM' : 'AM'}`;
    } catch {
      return '';
    }
  };

  // Dynamic timing thresholds
  const currentHour = now.getHours();
  const currentMinute = now.getMinutes();
  // Tính số phút hiện tại từ đầu ngày để so sánh một cách chính xác
  const currentTotalMinutes = currentHour * 60 + currentMinute;

  // Đã đến giờ mở báo cáo giữa ngày chưa? (ví dụ: >= 20h)
  const isTimeForMidDay = currentHour >= MID_DAY_REPORT_HOUR;

  // Đã gửi báo cáo giữa ngày chưa?
  const isMidDaySubmitted = !!todayMidDayReport;

  // Đã qua giờ cảnh báo báo cáo cuối ngày chưa? (ví dụ: >= 17:30)
  const eodWarningTotalMinutes = EOD_WARNING_HOUR * 60 + EOD_WARNING_MINUTE;
  const isAfterEodWarning = currentTotalMinutes >= eodWarningTotalMinutes;

  // Đã qua giờ deadline báo cáo cuối ngày chưa? (ví dụ: >= 18:00)
  const eodDeadlineTotalMinutes = EOD_DEADLINE_HOUR * 60 + EOD_DEADLINE_MINUTE;
  const isAfterEodDeadline = currentTotalMinutes >= eodDeadlineTotalMinutes;

  // Format giờ từ hour+minute để hiển thị (e.g. 17:30, 18:00)
  const formatHourMinute = (h: number, m: number) =>
    `${pad2(h)}:${pad2(m)} ${h >= 12 ? 'PM' : 'AM'}`;

  // Format giờ mở báo cáo giữa ngày để hiển thị
  const midDayTimeLabel = `${pad2(MID_DAY_REPORT_HOUR)}:00 ${MID_DAY_REPORT_HOUR >= 12 ? 'PM' : 'AM'}`;

  if (loading) {
    return (
      <View style={S.loadingRoot}>
        <ActivityIndicator size="large" color={colors.primary} />
        <BaseText style={{ marginTop: 10, color: '#64748b' }}>Đang tải thông tin...</BaseText>
      </View>
    );
  }

  const branchName = (user as any)?.branchId?.name || 'Hồ Chí Minh';
  const staffName = user?.name || 'Nguyễn Văn A';

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[S.root, { paddingBottom: insets.bottom }]}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      {/* Curved Dome Header Banner */}
      <View
        style={[
          S.navBar,
          {
            backgroundColor: colors.primary,
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: 14,
            borderBottomLeftRadius: 16,
            borderBottomRightRadius: 16,
          },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()} style={S.navBtn}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <BaseText style={S.navTitle}>
          {showEodForm
            ? 'Báo cáo cuối ngày'
            : showEodCheckout
              ? 'Điểm danh cuối ngày'
              : todayLog?.checkOutTime
                ? 'Hoàn thành ngày'
                : todayEndDayReport
                  ? 'Báo cáo cuối ngày'
                  : todayPlan
                    ? (isTimeForMidDay && !isMidDaySubmitted && showMidDayForm ? 'Báo cáo nửa ngày' : 'Trong ca làm việc')
                    : 'Kế hoạch đầu ngày'}
        </BaseText>
        <TouchableOpacity onPress={() => router.replace('/(tabs)/home')} style={S.navBtn}>
          <Ionicons name="home-outline" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {!todayPlan ? (
        /* ════════════ LAYOUT 1: PLAN INPUT FORM (BEFORE SUBMISSION) ════════════ */
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[S.scrollContainer, { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 40 : 90 }]}
          keyboardShouldPersistTaps="handled"
        >
          <BaseText style={[S.sectionTitle, { color: colors.primary }]}>Mục tiêu hôm nay</BaseText>
          <View style={S.targetCardsRow}>
            <View style={S.targetCard}>
              <View style={[S.targetIconWrapper, { backgroundColor: colors.primary + '15' }]}>
                <Ionicons name="people-outline" size={24} color={colors.primary} />
              </View>
              <BaseText style={S.targetValue}>{visitsTarget || '0'}</BaseText>
              <BaseText style={S.targetLabel}>Khách hàng</BaseText>
            </View>

            <View style={S.targetCard}>
              <View style={[S.targetIconWrapper, { backgroundColor: colors.primary + '15' }]}>
                <Ionicons name="document-text-outline" size={24} color={colors.primary} />
              </View>
              <BaseText style={S.targetValue}>{ordersTarget || '0'}</BaseText>
              <BaseText style={S.targetLabel}>Đơn hàng</BaseText>
            </View>

            <View style={S.targetCard}>
              <View style={[S.targetIconWrapper, { backgroundColor: colors.primary + '15' }]}>
                <Ionicons name="wallet-outline" size={24} color={colors.primary} />
              </View>
              <BaseText style={S.targetValue}>{newCustomersTarget || '0'}</BaseText>
              <BaseText style={S.targetLabel}>Thu tiền</BaseText>
            </View>
          </View>

          <View style={S.summaryBlock}>
            <View style={S.summaryHeaderRow}>
              <Ionicons name="shield-checkmark" size={18} color="#475569" />
              <BaseText style={S.summaryHeader}>Đã điểm danh đầu ngày</BaseText>
            </View>
            <View style={S.summaryContent}>
              <BaseText style={S.summaryText}>Công ty TNHH Đầu Tư T&H 79</BaseText>
              <BaseText style={S.summaryText}>Chi nhánh: {branchName}</BaseText>
              <BaseText style={S.summaryText}>Tên Nhân viên: {staffName}</BaseText>
              <BaseText style={S.summaryTimeText}>
                Kế hoạch ĐẦU NGÀY: <BaseText style={{ color: '#dc3545', fontWeight: '700' }}>{formattedRealtime}</BaseText>
              </BaseText>
            </View>
          </View>

          <View style={S.formBlock}>
            <BaseText style={S.formBlockTitle}>Thiết lập số liệu chi tiết</BaseText>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Viếng Thăm:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={visitsTarget}
                onChangeText={setVisitsTarget}
                placeholder="20"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>SKU Mở Mới:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={newSkuTarget}
                onChangeText={setNewSkuTarget}
                placeholder="2"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Đơn Hàng:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={ordersTarget}
                onChangeText={setOrdersTarget}
                placeholder="3"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>KH Mở Mới:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={newCustomersTarget}
                onChangeText={setNewCustomersTarget}
                placeholder="1"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Kế Hoạch DS Ngày:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={formatVNDNoSuffix(revenueTarget)}
                onChangeText={(val) => handleCurrencyChange(val, setRevenueTarget)}
                placeholder="2.000.000"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Doanh số:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={formatVNDNoSuffix(salesTarget)}
                onChangeText={(val) => handleCurrencyChange(val, setSalesTarget)}
                placeholder="2.000.000"
              />
            </View>
          </View>

          <View style={S.checklistBlock}>
            <BaseText style={S.checklistTitle}>Nhiệm vụ cần làm</BaseText>
            {tasks.map(task => (
              <TouchableOpacity
                key={task.id}
                style={S.taskRow}
                onPress={() => toggleTask(task.id)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={task.checked ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={task.checked ? colors.primary : '#cbd5e1'}
                  style={{ marginRight: 10 }}
                />
                <BaseText style={[S.taskText, task.checked && { color: '#0f172a', fontWeight: '700' }]}>
                  {task.text}
                </BaseText>
              </TouchableOpacity>
            ))}
          </View>

          <View style={S.notesBlock}>
            <BaseText style={S.notesLabel}>Ghi chú thêm</BaseText>
            <TextInput
              style={S.notesInput}
              multiline
              numberOfLines={3}
              value={notes}
              onChangeText={setNotes}
              placeholder="Nhập ghi chú kế hoạch của bạn..."
              textAlignVertical="top"
            />
          </View>

          <TouchableOpacity
            style={[S.actionBtn, { backgroundColor: colors.primary }]}
            onPress={handleSubmitPlan}
            disabled={submitting}
            activeOpacity={0.8}
          >
            {submitting ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <BaseText style={S.actionBtnText}>GỬI KẾ HOẠCH</BaseText>
            )}
          </TouchableOpacity>
        </ScrollView>
      ) : showMidDayForm && isTimeForMidDay && !isMidDaySubmitted ? (
        /* ════════════ LAYOUT 2: MID-DAY REPORT INPUT FORM ════════════ */
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[S.scrollContainer, { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 40 : 90 }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={S.summaryBlock}>
            <View style={S.summaryHeaderRow}>
              <Ionicons name="time" size={18} color="#475569" />
              <BaseText style={S.summaryHeader}>Báo cáo nửa ngày làm việc</BaseText>
            </View>
            <View style={S.summaryContent}>
              <BaseText style={S.summaryText}>Công ty TNHH Đầu Tư T&H 79</BaseText>
              <BaseText style={S.summaryText}>Chi nhánh: {branchName}</BaseText>
              <BaseText style={S.summaryText}>Tên Nhân viên: {staffName}</BaseText>
              <BaseText style={S.summaryTimeText}>
                Thời gian báo cáo: <BaseText style={{ color: '#dc3545', fontWeight: '700' }}>{formattedRealtime}</BaseText>
              </BaseText>
            </View>
          </View>

          <View style={S.formBlock}>
            <BaseText style={S.formBlockTitle}>Nhập số liệu thực tế đạt được</BaseText>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Viếng Thăm:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={midVisits}
                onChangeText={setMidVisits}
                placeholder="20"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>SKU Mở Mới:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={midSku}
                onChangeText={setMidSku}
                placeholder="2"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Đơn Hàng:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={midOrders}
                onChangeText={setMidOrders}
                placeholder="3"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>KH Mở Mới:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={midCustomers}
                onChangeText={setMidCustomers}
                placeholder="1"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Kế Hoạch DS Ngày:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={formatVNDNoSuffix(midRevenuePlan)}
                onChangeText={(val) => handleCurrencyChange(val, setMidRevenuePlan)}
                placeholder="2.000.000"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Doanh số:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={formatVNDNoSuffix(midSales)}
                onChangeText={(val) => handleCurrencyChange(val, setMidSales)}
                placeholder="2.000.000"
              />
            </View>
          </View>

          <View style={S.notesBlock}>
            <BaseText style={S.notesLabel}>Ghi chú thêm (giữa ngày)</BaseText>
            <TextInput
              style={S.notesInput}
              multiline
              numberOfLines={3}
              value={midNotes}
              onChangeText={setMidNotes}
              placeholder="Nhập ghi chú tình hình thị trường..."
              textAlignVertical="top"
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <TouchableOpacity
              style={[S.actionBtn, { flex: 1, backgroundColor: '#64748b' }]}
              onPress={() => setShowMidDayForm(false)}
              activeOpacity={0.8}
            >
              <BaseText style={S.actionBtnText}>HỦY</BaseText>
            </TouchableOpacity>

            <TouchableOpacity
              style={[S.actionBtn, { flex: 2, backgroundColor: colors.primary }]}
              onPress={handleSubmitMidDayReport}
              disabled={submitting}
              activeOpacity={0.8}
            >
              {submitting ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <BaseText style={S.actionBtnText}>GỬI THÔNG TIN</BaseText>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : showEodForm ? (
        /* ════════════ SCREEN 11: EOD REPORT INPUT FORM ════════════ */
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[S.scrollContainer, { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 40 : 90 }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={S.summaryBlock}>
            <View style={S.summaryHeaderRow}>
              <Ionicons name="time" size={18} color="#475569" />
              <BaseText style={S.summaryHeader}>Báo cáo cuối ngày làm việc</BaseText>
            </View>
            <View style={S.summaryContent}>
              <BaseText style={S.summaryText}>Công ty TNHH Đầu Tư T&H 79</BaseText>
              <BaseText style={S.summaryText}>Chi nhánh: {branchName}</BaseText>
              <BaseText style={S.summaryText}>Tên Nhân viên: {staffName}</BaseText>
              <BaseText style={S.summaryTimeText}>
                Thời gian báo cáo: <BaseText style={{ color: '#dc3545', fontWeight: '700' }}>{formattedRealtime}</BaseText>
              </BaseText>
            </View>
          </View>

          <View style={S.formBlock}>
            <BaseText style={S.formBlockTitle}>Số liệu thực hiện trong ngày</BaseText>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Khách đã ghé:</BaseText>
              <TextInput
                style={[S.textInput, { backgroundColor: '#f1f5f9' }]}
                keyboardType="numeric"
                value={eodVisits}
                onChangeText={setEodVisits}
                placeholder="20"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Đơn hàng:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={eodOrders}
                onChangeText={setEodOrders}
                placeholder="3"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Doanh số thực tế:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={formatVNDNoSuffix(eodRevenue)}
                onChangeText={(val) => handleCurrencyChange(val, setEodRevenue)}
                placeholder="2.000.000"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>SKU bán chạy:</BaseText>
              <TextInput
                style={S.textInput}
                value={eodBestSkuInfo}
                onChangeText={setEodBestSkuInfo}
                placeholder="Nhập thông tin SKU..."
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Thu tiền:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={formatVNDNoSuffix(eodCollection)}
                onChangeText={(val) => handleCurrencyChange(val, setEodCollection)}
                placeholder="2.000.000"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Tồn kho:</BaseText>
              <TextInput
                style={S.textInput}
                value={eodStockInfo}
                onChangeText={setEodStockInfo}
                placeholder="Nhập thông tin tồn hàng..."
              />
            </View>
          </View>

          <View style={S.notesBlock}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <BaseText style={S.notesLabel}>Khó khăn / vướng mắc</BaseText>
              <BaseText style={{ fontSize: 11, color: '#94a3b8' }}>{eodObstacles.length}/250</BaseText>
            </View>
            <TextInput
              style={S.notesInput}
              multiline
              numberOfLines={3}
              maxLength={250}
              value={eodObstacles}
              onChangeText={setEodObstacles}
              placeholder="Nhập khó khăn vướng mắc..."
              textAlignVertical="top"
            />
          </View>

          <View style={S.notesBlock}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <BaseText style={S.notesLabel}>Đề xuất / kiến nghị</BaseText>
              <BaseText style={{ fontSize: 11, color: '#94a3b8' }}>{eodSuggestions.length}/250</BaseText>
            </View>
            <TextInput
              style={S.notesInput}
              multiline
              numberOfLines={3}
              maxLength={250}
              value={eodSuggestions}
              onChangeText={setEodSuggestions}
              placeholder="Nhập đề xuất kiến nghị..."
              textAlignVertical="top"
            />
          </View>

          {/* Proof Photos */}
          <View style={S.checklistBlock}>
            <BaseText style={S.checklistTitle}>Ảnh cửa hàng / minh chứng (tối đa 100)</BaseText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: 'row', paddingVertical: 8 }}>
              {eodImages.map((img, idx) => (
                <TouchableOpacity
                  key={idx}
                  activeOpacity={0.8}
                  onPress={() => {
                    const fullUri = img.startsWith('data:') ? img : `https://84e2-2402-9d80-87e-87e0-1a57-e5ea-9229-bad4.ngrok-free.app${img}`;
                    setZoomImageUrl(fullUri);
                    setZoomTitle('Ảnh minh chứng cửa hàng');
                    setZoomModalVisible(true);
                  }}
                  style={{ marginRight: 12, position: 'relative' }}
                >
                  <Image
                    source={{ uri: img.startsWith('data:') ? img : `https://84e2-2402-9d80-87e-87e0-1a57-e5ea-9229-bad4.ngrok-free.app${img}` }}
                    style={{ width: 80, height: 80, borderRadius: 10 }}
                  />
                  <TouchableOpacity
                    style={S.removeImageBadge}
                    onPress={() => handleRemoveEodImage(idx)}
                  >
                    <Ionicons name="close" size={14} color="#ffffff" />
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
              {eodImages.length < 100 && (
                <TouchableOpacity
                  style={S.addImageBtn}
                  onPress={handlePickEodImage}
                >
                  <Ionicons name="camera-outline" size={28} color="#94a3b8" />
                  <BaseText style={{ fontSize: 10, color: '#94a3b8', marginTop: 4 }}>Thêm ảnh</BaseText>
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>

          <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
            <TouchableOpacity
              style={[S.actionBtn, { flex: 1, backgroundColor: '#64748b' }]}
              onPress={() => setShowEodForm(false)}
              activeOpacity={0.8}
            >
              <BaseText style={S.actionBtnText}>HỦY</BaseText>
            </TouchableOpacity>

            <TouchableOpacity
              style={[S.actionBtn, { flex: 2, backgroundColor: colors.primary }]}
              onPress={handleSubmitEndDayReport}
              disabled={submitting}
              activeOpacity={0.8}
            >
              {submitting ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <BaseText style={S.actionBtnText}>GỬI BÁO CÁO</BaseText>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : showEodCheckout ? (
        /* ════════════ SCREEN 13: EOD CHECKOUT FINGERPRINT ════════════ */
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={S.scrollContainer}
        >
          <View style={S.lockWrapper}>
            <BaseText style={[S.lockTitle, { fontSize: 16, marginBottom: 8 }]}>ĐIỂM DANH CUỐI NGÀY</BaseText>
            <BaseText style={{ color: '#64748b', fontSize: 13, marginBottom: 24, textAlign: 'center' }}>
              Vui lòng chụp ảnh và chạm vân tay để check-out ra ca
            </BaseText>

            {/* Attendance Photo Capture Area (Mandatory) */}
            <View style={{ width: '100%', marginBottom: 24 }}>
              <BaseText style={{ fontSize: 13.5, fontWeight: '700', color: '#334155', marginBottom: 8 }}>
                Ảnh minh chứng (Bắt buộc)
              </BaseText>
              {checkoutImage ? (
                <View style={{ width: '100%', height: 200, borderRadius: 14, overflow: 'hidden', position: 'relative' }}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={{ width: '100%', height: '100%' }}
                    onPress={() => {
                      setZoomImageUrl(checkoutImage);
                      setZoomTitle('Ảnh điểm danh');
                      setZoomModalVisible(true);
                    }}
                  >
                    <Image source={{ uri: checkoutImage }} style={{ width: '100%', height: '100%' }} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[S.actionBtn, { position: 'absolute', bottom: 10, right: 10, paddingHorizontal: 12, height: 36, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.6)' }]}
                    onPress={handleCaptureCheckoutPhoto}
                  >
                    <BaseText style={{ fontSize: 12, fontWeight: '700' }}>Chụp lại</BaseText>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  style={{
                    width: '100%',
                    height: 150,
                    borderRadius: 14,
                    borderWidth: 1.5,
                    borderStyle: 'dashed',
                    borderColor: '#cbd5e1',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#f8fafc'
                  }}
                  onPress={handleCaptureCheckoutPhoto}
                >
                  <Ionicons name="camera" size={36} color="#94a3b8" />
                  <BaseText style={{ fontSize: 13, color: '#94a3b8', marginTop: 8, fontWeight: '600' }}>
                    Chụp ảnh cửa hàng ra ca
                  </BaseText>
                </TouchableOpacity>
              )}
            </View>

            {/* Fingerprint Button Container with pulse and radar ripple effects */}
            <View style={{ width: 160, height: 160, alignItems: 'center', justifyContent: 'center', position: 'relative', marginBottom: 12 }}>
              {/* Radar Ripple behind the button */}
              {checkoutImage ? (
                <Animated.View
                  style={{
                    position: 'absolute',
                    width: 110,
                    height: 110,
                    borderRadius: 55,
                    backgroundColor: colors.primary,
                    transform: [{ scale: rippleScale }],
                    opacity: rippleOpacity,
                  }}
                />
              ) : null}

              <Animated.View style={{ transform: [{ scale: checkoutImage ? pulseAnim : 1 }] }}>
                <TouchableOpacity
                  style={[
                    S.lockIconWrapper,
                    {
                      width: 110,
                      height: 110,
                      borderRadius: 55,
                      backgroundColor: checkoutImage ? colors.primary + '15' : '#e2e8f0',
                      borderWidth: 2,
                      borderColor: checkoutImage ? colors.primary : '#cbd5e1',
                      marginBottom: 0,
                    }
                  ]}
                  onPress={handleExecuteCheckout}
                  disabled={!checkoutImage}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="finger-print"
                    size={48}
                    color={checkoutImage ? colors.primary : '#94a3b8'}
                  />
                </TouchableOpacity>
              </Animated.View>
            </View>

            <BaseText style={[S.lockTitle, { fontSize: 14, color: checkoutImage ? '#0f172a' : '#94a3b8' }]}>
              {checkoutImage ? 'CHECK OUT' : 'Chụp ảnh để kích hoạt vân tay'}
            </BaseText>
            <BaseText style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              {checkoutImage ? 'Chạm vân tay để hoàn thành ca làm việc' : 'Yêu cầu 1 ảnh minh chứng'}
            </BaseText>

            {/* Current Position GPS */}
            <View style={[S.statusHeaderCard, { width: '100%', marginTop: 24, padding: 12 }]}>
              <Ionicons name="location" size={20} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <BaseText style={{ fontSize: 12, fontWeight: '700', color: '#475569' }}>
                  Vị trí hiện tại (GPS):
                </BaseText>
                <BaseText style={{ fontSize: 12, color: '#0f172a', marginTop: 2 }} numberOfLines={2}>
                  {checkoutGpsText} {checkoutGpsCoords ? `(${checkoutGpsCoords})` : ''}
                </BaseText>
              </View>
              <View style={{ backgroundColor: '#e8f5e9', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
                <BaseText style={{ fontSize: 10, color: '#2e7d32', fontWeight: '800' }}>GPS Tốt</BaseText>
              </View>
            </View>

            <TouchableOpacity
              style={[S.actionBtn, { width: '100%', height: 48, backgroundColor: '#64748b', borderRadius: 12, marginTop: 20 }]}
              onPress={() => setShowEodCheckout(false)}
            >
              <BaseText style={S.actionBtnText}>QUAY LẠI</BaseText>
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : todayLog?.checkOutTime ? (
        /* ════════════ SCREEN 14: EOD COMPLETE SCREEN ════════════ */
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={S.scrollContainer}
        >
          <View style={[S.lockWrapper, { paddingVertical: 10, paddingTop: 5 }]}>
            {/* Lottie Congratulations Animation */}
            <LottieView
              source={require('../assets/lotties/Congratulations.json')}
              autoPlay
              loop
              style={{ width: 180, height: 160, marginTop: -25, marginBottom: -20 }}
            />

            <BaseText style={{ fontSize: 18, fontWeight: '800', color: '#0f172a', textAlign: 'center', marginTop: 0 }}>
              Bạn đã hoàn thành ngày làm việc!
            </BaseText>
            <BaseText style={{ fontSize: 13, color: '#64748b', marginTop: 4, textAlign: 'center', marginBottom: 18 }}>
              Chúc mừng bạn!
            </BaseText>

            {/* Unified Summary Card Group */}
            <View style={{
              width: '100%',
              backgroundColor: '#ffffff',
              borderRadius: 16,
              padding: 16,
              borderWidth: 1,
              borderColor: '#e2e8f0',
              shadowColor: '#000000',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.04,
              shadowRadius: 8,
              elevation: 2,
              marginBottom: 20,
              gap: 12
            }}>
              {/* Check In / Out Time Row */}
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1, backgroundColor: '#f8fafc', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#f1f5f9', alignItems: 'center' }}>
                  <BaseText style={{ fontSize: 11, color: '#64748b', fontWeight: '600' }}>Giờ Vào Ca</BaseText>
                  <BaseText style={{ fontSize: 15, color: '#0f172a', fontWeight: '800', marginTop: 4 }}>
                    {todayLog.checkInTime || '08:00 AM'}
                  </BaseText>
                </View>
                <View style={{ flex: 1, backgroundColor: '#f8fafc', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#f1f5f9', alignItems: 'center' }}>
                  <BaseText style={{ fontSize: 11, color: '#64748b', fontWeight: '600' }}>Giờ Ra Ca</BaseText>
                  <BaseText style={{ fontSize: 15, color: '#0f172a', fontWeight: '800', marginTop: 4 }}>
                    {todayLog.checkOutTime || '17:30 PM'}
                  </BaseText>
                </View>
              </View>

              {/* Total Duration Block */}
              <View style={{ width: '100%', backgroundColor: '#f8fafc', padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#f1f5f9', alignItems: 'center' }}>
                <BaseText style={{ fontSize: 11, color: '#64748b', fontWeight: '600' }}>Tổng thời gian</BaseText>
                <BaseText style={{ fontSize: 18, color: '#2e7d32', fontWeight: '800', marginTop: 4 }}>
                  {calculateTotalHours(todayLog.checkInTime, todayLog.checkOutTime)}
                </BaseText>
              </View>

              {/* Orders and Revenue Row */}
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1, backgroundColor: '#f8fafc', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#f1f5f9', alignItems: 'center' }}>
                  <BaseText style={{ fontSize: 11, color: '#64748b', fontWeight: '600' }}>Đơn hàng</BaseText>
                  <BaseText style={{ fontSize: 15, color: '#0f172a', fontWeight: '800', marginTop: 4 }}>
                    {todayStats.ordersActual || todayEndDayReport?.ordersActual || 0}
                  </BaseText>
                </View>
                <View style={{ flex: 1.5, backgroundColor: '#f8fafc', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#f1f5f9', alignItems: 'center' }}>
                  <BaseText style={{ fontSize: 11, color: '#64748b', fontWeight: '600' }}>Doanh thu</BaseText>
                  <BaseText style={{ fontSize: 15, color: colors.primary, fontWeight: '800', marginTop: 4 }}>
                    {formatVND(todayStats.revenueActual || todayEndDayReport?.revenueActual || 0)}
                  </BaseText>
                </View>
              </View>
            </View>

            {/* Vị trí ra ca GPS (Precise checkout position) */}
            {todayLog?.checkOutAddress ? (
              <View style={[S.statusHeaderCard, { width: '100%', padding: 12, backgroundColor: '#f0fdf4', borderColor: '#bbf7d0', borderWidth: 1, flexDirection: 'row', alignItems: 'center', marginBottom: 12 }]}>
                <Ionicons name="location" size={22} color="#166534" style={{ marginRight: 8 }} />
                <View style={{ flex: 1 }}>
                  <BaseText style={{ fontSize: 12, fontWeight: '700', color: '#166534' }}>
                    Vị trí ra ca (GPS):
                  </BaseText>
                  <BaseText style={{ fontSize: 12, color: '#14532d', marginTop: 2, fontWeight: '600' }} numberOfLines={2}>
                    {todayLog.checkOutAddress}
                  </BaseText>
                  {todayLog.checkOutGps ? (
                    <BaseText style={{ fontSize: 11, color: '#166534', marginTop: 1 }}>
                      Tọa độ: {todayLog.checkOutGps}
                    </BaseText>
                  ) : null}
                </View>
                <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                  <BaseText style={{ fontSize: 9, color: '#15803d', fontWeight: '800' }}>GPS Tốt</BaseText>
                </View>
              </View>
            ) : null}

            {/* Tiến trình trong ngày (Timeline) */}
            <View style={[S.timelineBlock, { width: '100%', marginTop: 8, marginBottom: 16, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 16, padding: 16 }]}>
              <BaseText style={[S.timelineTitle, { marginBottom: 12 }]}>Tiến trình trong ngày</BaseText>

              {/* Step 1: Chấm công đầu ngày ✅ */}
              <View style={S.timelineStep}>
                <View style={S.timelineIndicator}>
                  <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                  <View style={[S.timelineLine, { backgroundColor: colors.primary }]} />
                </View>
                <View style={S.timelineContent}>
                  <BaseText style={S.stepTitle}>Chấm công đầu ngày</BaseText>
                  <BaseText style={S.stepTime}>
                    {todayLog?.checkInTime ? todayLog.checkInTime : (todayLog?.createdAt ? getFormattedTime(todayLog.createdAt) : '08:00 AM')}
                  </BaseText>
                </View>
              </View>

              {/* Step 2: Kế hoạch đầu ngày ✅ */}
              <View style={S.timelineStep}>
                <View style={S.timelineIndicator}>
                  <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                  <View style={[S.timelineLine, { backgroundColor: colors.primary }]} />
                </View>
                <View style={S.timelineContent}>
                  <BaseText style={S.stepTitle}>Kế hoạch đầu ngày</BaseText>
                  <BaseText style={S.stepTime}>{todayPlan?.submittedAt ? getFormattedTime(todayPlan.submittedAt) : '08:05 AM'}</BaseText>
                </View>
              </View>

              {/* Step 3: Báo cáo giữa ngày ✅ */}
              <View style={S.timelineStep}>
                <View style={S.timelineIndicator}>
                  <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                  <View style={[S.timelineLine, { backgroundColor: colors.primary }]} />
                </View>
                <View style={S.timelineContent}>
                  <BaseText style={S.stepTitle}>Báo cáo giữa ngày</BaseText>
                  <BaseText style={S.stepTime}>{getFormattedTime(todayMidDayReport?.submittedAt)}</BaseText>
                </View>
              </View>

              {/* Step 4: Báo cáo cuối ngày ✅ */}
              <View style={S.timelineStep}>
                <View style={S.timelineIndicator}>
                  <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                  <View style={[S.timelineLine, { backgroundColor: colors.primary }]} />
                </View>
                <View style={S.timelineContent}>
                  <BaseText style={S.stepTitle}>Báo cáo cuối ngày</BaseText>
                  <BaseText style={S.stepTime}>{getFormattedTime(todayEndDayReport?.submittedAt)}</BaseText>
                </View>
              </View>

              {/* Step 5: Điểm danh cuối ngày ✅ */}
              <View style={S.timelineStep}>
                <View style={S.timelineIndicator}>
                  <Ionicons name="checkmark-circle" size={20} color="#2e7d32" />
                </View>
                <View style={S.timelineContent}>
                  <BaseText style={S.stepTitle}>Điểm danh cuối ngày</BaseText>
                  <BaseText style={S.stepTime}>{todayLog?.checkOutTime}</BaseText>
                </View>
              </View>
            </View>

            <TouchableOpacity
              style={[S.actionBtn, { width: '100%', height: 50, backgroundColor: '#2e7d32', borderRadius: 12 }]}
              onPress={() => router.replace('/(tabs)/home')}
              activeOpacity={0.8}
            >
              <BaseText style={S.actionBtnText}>VỀ TRANG CHỦ</BaseText>
            </TouchableOpacity>

            {/* View Details Accordion (Read-Only) */}
            <TouchableOpacity
              style={{
                width: '100%',
                backgroundColor: '#f1f5f9',
                padding: 14,
                borderRadius: 12,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: 16,
                borderWidth: 1,
                borderColor: '#cbd5e1'
              }}
              onPress={() => setShowReportDetails(!showReportDetails)}
              activeOpacity={0.7}
            >
              <BaseText style={{ fontSize: 13, fontWeight: '700', color: '#475569' }}>
                XEM CHI TIẾT BÁO CÁO TRONG NGÀY
              </BaseText>
              <Ionicons name={showReportDetails ? "chevron-up" : "chevron-down"} size={20} color="#475569" />
            </TouchableOpacity>

            {showReportDetails && (
              <View style={{ width: '100%', marginTop: 12, gap: 12 }}>
                {/* 1. Kế hoạch đầu ngày */}
                {todayPlan && (
                  <View style={{ backgroundColor: '#ffffff', padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#cbd5e1' }}>
                    <BaseText style={{ fontSize: 13, fontWeight: '800', color: colors.primary, marginBottom: 10 }}>
                      1. Kế hoạch đầu ngày
                    </BaseText>
                    <View style={{ gap: 6 }}>
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• Viếng thăm mục tiêu: <BaseText style={{ fontWeight: '700' }}>{todayPlan.visitsTarget || 0}</BaseText></BaseText>
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• SKU mở mới mục tiêu: <BaseText style={{ fontWeight: '700' }}>{todayPlan.newSkuTarget || 0}</BaseText></BaseText>
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• Đơn hàng mục tiêu: <BaseText style={{ fontWeight: '700' }}>{todayPlan.ordersTarget || 0}</BaseText></BaseText>
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• Doanh số mục tiêu: <BaseText style={{ fontWeight: '700' }}>{formatVND(todayPlan.revenueTarget || 0)}</BaseText></BaseText>
                      {todayPlan.notes ? (
                        <BaseText style={{ fontSize: 12, color: '#64748b', fontStyle: 'italic', marginTop: 4 }}>Ghi chú: {todayPlan.notes}</BaseText>
                      ) : null}
                    </View>
                  </View>
                )}

                {/* 2. Báo cáo giữa ngày */}
                {todayMidDayReport && (
                  <View style={{ backgroundColor: '#ffffff', padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#cbd5e1' }}>
                    <BaseText style={{ fontSize: 13, fontWeight: '800', color: colors.primary, marginBottom: 10 }}>
                      2. Báo cáo giữa ngày
                    </BaseText>
                    <View style={{ gap: 6 }}>
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• Viếng thăm: <BaseText style={{ fontWeight: '700' }}>{todayMidDayReport.visitsActual || 0}</BaseText></BaseText>
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• Đơn hàng: <BaseText style={{ fontWeight: '700' }}>{todayMidDayReport.ordersActual || 0}</BaseText></BaseText>
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• Doanh số đạt: <BaseText style={{ fontWeight: '700' }}>{formatVND(todayMidDayReport.salesActual || todayMidDayReport.revenueActual || 0)}</BaseText></BaseText>
                      {todayMidDayReport.notes ? (
                        <BaseText style={{ fontSize: 12, color: '#64748b', fontStyle: 'italic', marginTop: 4 }}>Ghi chú: {todayMidDayReport.notes}</BaseText>
                      ) : null}
                    </View>
                  </View>
                )}

                {/* 3. Báo cáo cuối ngày */}
                {todayEndDayReport && (
                  <View style={{ backgroundColor: '#ffffff', padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#cbd5e1' }}>
                    <BaseText style={{ fontSize: 13, fontWeight: '800', color: colors.primary, marginBottom: 10 }}>
                      3. Báo cáo cuối ngày
                    </BaseText>
                    <View style={{ gap: 6 }}>
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• Viếng thăm thực tế: <BaseText style={{ fontWeight: '700' }}>{todayEndDayReport.visitsActual || 0}</BaseText></BaseText>
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• Đơn hàng thực tế: <BaseText style={{ fontWeight: '700' }}>{todayEndDayReport.ordersActual || 0}</BaseText></BaseText>
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• Doanh thu thực tế: <BaseText style={{ fontWeight: '700' }}>{formatVND(todayEndDayReport.revenueActual || 0)}</BaseText></BaseText>
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• Thu tiền thực tế: <BaseText style={{ fontWeight: '700' }}>{formatVND(todayEndDayReport.collectionActual || 0)}</BaseText></BaseText>
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• SKU bán chạy: <BaseText style={{ fontWeight: '700' }}>{todayEndDayReport.bestSkuInfo || 'N/A'}</BaseText></BaseText>
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• Tồn kho: <BaseText style={{ fontWeight: '700' }}>{todayEndDayReport.stockInfo || 'N/A'}</BaseText></BaseText>
                      {todayEndDayReport.obstacles ? (
                        <BaseText style={{ fontSize: 12, color: '#dc3545', marginTop: 4 }}>• Khó khăn: {todayEndDayReport.obstacles}</BaseText>
                      ) : null}
                      {todayEndDayReport.suggestions ? (
                        <BaseText style={{ fontSize: 12, color: '#2e7d32', marginTop: 4 }}>• Kiến nghị: {todayEndDayReport.suggestions}</BaseText>
                      ) : null}
                    </View>
                  </View>
                )}
              </View>
            )}
          </View>
        </ScrollView>
      ) : todayEndDayReport ? (
        /* ════════════ SCREEN 12: EOD REPORT SENT SUCCESS (TIMELINE & CHECKOUT) ════════════ */
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={S.scrollContainer}
        >
          {/* Success card banner */}
          <View style={S.successBadge}>
            <View style={[S.successBadgeIcon, { backgroundColor: '#388e3c' }]}>
              <Ionicons name="checkmark" size={28} color="#ffffff" />
            </View>
            <BaseText style={[S.successBadgeTitle, { color: '#388e3c' }]}>Đã gửi báo cáo cuối ngày!</BaseText>
            <BaseText style={S.successBadgeTime}>
              {todayEndDayReport.submittedAt ? getFormattedTime(todayEndDayReport.submittedAt) : ''} - {new Date().toLocaleDateString('vi-VN')}
            </BaseText>
          </View>

          {/* Timeline */}
          <View style={S.timelineBlock}>
            <BaseText style={S.timelineTitle}>Tiến trình trong ngày</BaseText>

            {/* Step 1: Chấm công đầu ngày ✅ */}
            <View style={S.timelineStep}>
              <View style={S.timelineIndicator}>
                <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                <View style={[S.timelineLine, { backgroundColor: colors.primary }]} />
              </View>
              <View style={S.timelineContent}>
                <BaseText style={S.stepTitle}>Chấm công đầu ngày</BaseText>
                <BaseText style={S.stepTime}>
                  {todayLog?.checkInTime ? todayLog.checkInTime : (todayLog?.createdAt ? getFormattedTime(todayLog.createdAt) : '08:00 AM')}
                </BaseText>
              </View>
            </View>

            {/* Step 2: Kế hoạch đầu ngày ✅ */}
            <View style={S.timelineStep}>
              <View style={S.timelineIndicator}>
                <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                <View style={[S.timelineLine, { backgroundColor: colors.primary }]} />
              </View>
              <View style={S.timelineContent}>
                <BaseText style={S.stepTitle}>Kế hoạch đầu ngày</BaseText>
                <BaseText style={S.stepTime}>{todayPlan?.submittedAt ? getFormattedTime(todayPlan.submittedAt) : '08:05 AM'}</BaseText>
              </View>
            </View>

            {/* Step 3: Báo cáo giữa ngày ✅ */}
            <View style={S.timelineStep}>
              <View style={S.timelineIndicator}>
                <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                <View style={[S.timelineLine, { backgroundColor: colors.primary }]} />
              </View>
              <View style={S.timelineContent}>
                <BaseText style={S.stepTitle}>Báo cáo giữa ngày</BaseText>
                <BaseText style={S.stepTime}>{getFormattedTime(todayMidDayReport?.submittedAt)}</BaseText>
              </View>
            </View>

            {/* Step 4: Báo cáo cuối ngày ✅ */}
            <View style={S.timelineStep}>
              <View style={S.timelineIndicator}>
                <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                <View style={[S.timelineLine, { backgroundColor: '#cbd5e1' }]} />
              </View>
              <View style={S.timelineContent}>
                <BaseText style={S.stepTitle}>Báo cáo cuối ngày</BaseText>
                <BaseText style={S.stepTime}>{getFormattedTime(todayEndDayReport.submittedAt)}</BaseText>
              </View>
            </View>

            {/* Step 5: Điểm danh cuối ngày (pending) */}
            <View style={S.timelineStep}>
              <View style={S.timelineIndicator}>
                <Ionicons name="time-outline" size={20} color="#cbd5e1" />
              </View>
              <View style={S.timelineContent}>
                <BaseText style={[S.stepTitle, { color: '#64748b' }]}>Điểm danh cuối ngày</BaseText>
                <BaseText style={[S.stepTime, { color: '#94a3b8' }]}>--:--</BaseText>
              </View>
            </View>
          </View>

          {/* Button: ĐIỂM DANH CUỐI NGÀY */}
          <TouchableOpacity
            style={[S.actionBtn, { backgroundColor: '#2e7d32', marginTop: 12 }]}
            onPress={() => setShowEodCheckout(true)}
            activeOpacity={0.8}
          >
            <BaseText style={S.actionBtnText}>ĐIỂM DANH CUỐI NGÀY</BaseText>
          </TouchableOpacity>
        </ScrollView>
      ) : (
        /* ════════════ LAYOUT 3: SHIFT STATUS DASHBOARD (DEFAULT SR WORKSPACE) ════════════ */
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={S.scrollContainer}>

          {/* ── Shift status banner card ── */}
          <View style={S.statusHeaderCard}>
            <View style={[S.statusHeaderIcon, { backgroundColor: colors.primary + '15' }]}>
              <Ionicons name="business" size={28} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <BaseText style={S.statusHeaderTitle}>Đã chấm công vào ca</BaseText>
              <BaseText style={S.statusHeaderTime}>
                {todayLog?.checkInTime || '08:00 AM'} - {todayLog?.date ? new Date(todayLog.date).toLocaleDateString('vi-VN') : new Date().toLocaleDateString('vi-VN')}
              </BaseText>
            </View>
            <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
          </View>

          {/* ── Stats indicators grid: Khách đã ghé, Đơn hàng, Doanh thu, Thu tiền ── */}
          <View style={S.statsGrid}>
            {/* Box 1: Khách đã ghé */}
            <View style={S.statsBox}>
              <View style={S.statsBoxHeader}>
                <Ionicons name="people" size={20} color="#64748b" />
                <BaseText style={S.statsBoxLabel}>Khách đã ghé</BaseText>
              </View>
              <BaseText style={S.statsBoxValue}>
                {todayStats.visitsActual} / <BaseText style={{ color: '#64748b' }}>{todayPlan.visitsTarget}</BaseText>
              </BaseText>
            </View>

            {/* Box 2: Đơn hàng */}
            <View style={S.statsBox}>
              <View style={S.statsBoxHeader}>
                <Ionicons name="receipt" size={20} color="#64748b" />
                <BaseText style={S.statsBoxLabel}>Đơn hàng</BaseText>
              </View>
              <BaseText style={S.statsBoxValue}>{todayStats.ordersActual}</BaseText>
            </View>

            {/* Box 3: Doanh thu */}
            <View style={S.statsBox}>
              <View style={S.statsBoxHeader}>
                <Ionicons name="trending-up" size={20} color="#64748b" />
                <BaseText style={S.statsBoxLabel}>Doanh thu</BaseText>
              </View>
              <BaseText style={S.statsBoxValueSmall}>{formatVND(todayStats.revenueActual || 0)}</BaseText>
            </View>

            {/* Box 4: Thu tiền */}
            <View style={S.statsBox}>
              <View style={S.statsBoxHeader}>
                <Ionicons name="cash" size={20} color="#64748b" />
                <BaseText style={S.statsBoxLabel}>Thu tiền</BaseText>
              </View>
              <BaseText style={S.statsBoxValueSmall}>{formatVND(todayStats.collectionActual || 0)}</BaseText>
            </View>
          </View>

          {/* ════ CONDITIONAL SECTIONS ════ */}

          {!isMidDaySubmitted && !isTimeForMidDay ? (
            /* ──────────────────────────────────────────────────────
               SCREEN 7: Trước giờ báo cáo giữa ngày (LOCKED)
               Hiển thị đồng hồ Lottie + nút CHƯA ĐẾN GIỜ
            ────────────────────────────────────────────────────── */
            <View style={S.lockWrapper}>
              <LottieView
                source={require('../assets/lotties/Time.json')}
                autoPlay
                loop
                style={{ width: 160, height: 160, marginBottom: 12 }}
              />
              <BaseText style={S.lockTitle}>Báo cáo giữa ngày sẽ mở lúc</BaseText>
              <BaseText style={[S.lockTime, { color: '#0f172a' }]}>{midDayTimeLabel}</BaseText>

              <TouchableOpacity
                style={[S.actionBtn, { width: '100%', height: 52, backgroundColor: '#e2e8f0', elevation: 0, shadowOpacity: 0, borderRadius: 14, marginTop: 20 }]}
                disabled={true}
                activeOpacity={1}
              >
                <BaseText style={[S.actionBtnText, { color: '#94a3b8', fontWeight: '700' }]}>CHƯA ĐẾN GIỜ</BaseText>
              </TouchableOpacity>
            </View>

          ) : isMidDaySubmitted ? (
            /* ──────────────────────────────────────────────────────
               SCREEN 9: Vừa gửi báo cáo giữa ngày thành công
               Hiện tick xanh + timeline đầy đủ + nút TIẾP TỤC LÀM VIỆC
               → Ấn TIẾP TỤC sẽ chuyển sang Screen 10 (dashboard chiều)
               SCREEN 10: Dashboard buổi chiều
               Hiện stats + (cảnh báo nếu đến giờ) + nút BÁO CÁO CUỐI NGÀY
            ────────────────────────────────────────────────────── */
            showMidDaySuccess ? (
              /* ══ SCREEN 9: Success – Timeline 3 tích xanh ══ */
              <>
                {/* Success badge */}
                <View style={S.successBadge}>
                  <View style={[S.successBadgeIcon, { backgroundColor: colors.primary }]}>
                    <Ionicons name="checkmark" size={28} color="#ffffff" />
                  </View>
                  <BaseText style={[S.successBadgeTitle, { color: colors.primary }]}>Đã gửi báo cáo giữa ngày!</BaseText>
                  <BaseText style={S.successBadgeTime}>
                    {todayMidDayReport?.submittedAt ? getFormattedTime(todayMidDayReport.submittedAt) : ''} - {new Date().toLocaleDateString('vi-VN')}
                  </BaseText>
                </View>

                {/* Tiến trình trong ngày (Timeline) */}
                <View style={S.timelineBlock}>
                  <BaseText style={S.timelineTitle}>Tiến trình trong ngày</BaseText>

                  {/* Step 1: Chấm công đầu ngày ✅ */}
                  <View style={S.timelineStep}>
                    <View style={S.timelineIndicator}>
                      <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                      <View style={[S.timelineLine, { backgroundColor: colors.primary }]} />
                    </View>
                    <View style={S.timelineContent}>
                      <BaseText style={S.stepTitle}>Chấm công đầu ngày</BaseText>
                      <BaseText style={S.stepTime}>
                        {todayLog?.checkInTime ? todayLog.checkInTime : (todayLog?.createdAt ? getFormattedTime(todayLog.createdAt) : '08:00 AM')}
                      </BaseText>
                    </View>
                  </View>

                  {/* Step 2: Kế hoạch đầu ngày ✅ */}
                  <View style={S.timelineStep}>
                    <View style={S.timelineIndicator}>
                      <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                      <View style={[S.timelineLine, { backgroundColor: colors.primary }]} />
                    </View>
                    <View style={S.timelineContent}>
                      <BaseText style={S.stepTitle}>Kế hoạch đầu ngày</BaseText>
                      <BaseText style={S.stepTime}>{todayPlan?.submittedAt ? getFormattedTime(todayPlan.submittedAt) : '08:05 AM'}</BaseText>
                    </View>
                  </View>

                  {/* Step 3: Báo cáo giữa ngày ✅ */}
                  <View style={S.timelineStep}>
                    <View style={S.timelineIndicator}>
                      <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                      <View style={[S.timelineLine, { backgroundColor: '#cbd5e1' }]} />
                    </View>
                    <View style={S.timelineContent}>
                      <BaseText style={S.stepTitle}>Báo cáo giữa ngày</BaseText>
                      <BaseText style={S.stepTime}>{getFormattedTime(todayMidDayReport?.submittedAt)}</BaseText>
                    </View>
                  </View>

                  {/* Step 4: Báo cáo cuối ngày (pending) */}
                  <View style={S.timelineStep}>
                    <View style={S.timelineIndicator}>
                      <Ionicons name="time-outline" size={20} color="#cbd5e1" />
                      <View style={[S.timelineLine, { backgroundColor: '#cbd5e1' }]} />
                    </View>
                    <View style={S.timelineContent}>
                      <BaseText style={[S.stepTitle, { color: '#64748b' }]}>Báo cáo cuối ngày</BaseText>
                      <BaseText style={[S.stepTime, { color: '#94a3b8' }]}>17:00 PM</BaseText>
                    </View>
                  </View>

                  {/* Step 5: Điểm danh cuối ngày (pending) */}
                  <View style={S.timelineStep}>
                    <View style={S.timelineIndicator}>
                      <Ionicons name="time-outline" size={20} color="#cbd5e1" />
                    </View>
                    <View style={S.timelineContent}>
                      <BaseText style={[S.stepTitle, { color: '#64748b' }]}>Điểm danh cuối ngày</BaseText>
                      <BaseText style={[S.stepTime, { color: '#94a3b8' }]}>--:--</BaseText>
                    </View>
                  </View>
                </View>

                {/* Nút TIẾP TỤC LÀM VIỆC → chuyển sang Screen 10 (dashboard chiều) */}
                <TouchableOpacity
                  style={[S.actionBtn, { backgroundColor: colors.primary, marginTop: 20 }]}
                  onPress={() => setShowMidDaySuccess(false)}
                  activeOpacity={0.8}
                >
                  <BaseText style={S.actionBtnText}>TIẾP TỤC LÀM VIỆC</BaseText>
                </TouchableOpacity>
              </>
            ) : (
              /* ══ SCREEN 10: Afternoon Dashboard – sau khi ấn TIẾP TỤC hoặc reload trang ══ */
              <>
                {/* Cảnh báo màu đỏ khi đã đến giờ EOD warning */}
                {isAfterEodWarning && (
                  <View style={S.eodWarningBanner}>
                    <Ionicons name="warning" size={22} color="#dc2626" />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <BaseText style={S.eodWarningTitle}>{formatHourMinute(EOD_WARNING_HOUR, EOD_WARNING_MINUTE)}</BaseText>
                      <BaseText style={S.eodWarningBody}>
                        Bạn chưa gửi báo cáo cuối ngày!{'\n'}Vui lòng hoàn thành báo cáo.
                      </BaseText>
                    </View>
                  </View>
                )}

                {/* Nút BÁO CÁO CUỐI NGÀY */}
                <TouchableOpacity
                  style={[
                    S.actionBtn,
                    {
                      backgroundColor: isAfterEodDeadline ? '#e2e8f0' : colors.primary,
                      marginTop: isAfterEodWarning ? 16 : 24,
                    },
                  ]}
                  onPress={() => {
                    if (isAfterEodDeadline) {
                      Alert.alert(
                        'Đã quá giờ',
                        `Sau ${formatHourMinute(EOD_DEADLINE_HOUR, EOD_DEADLINE_MINUTE)} không thể gửi báo cáo cuối ngày.\nVui lòng liên hệ quản lý.`
                      );
                    } else {
                      setShowEodForm(true);
                    }
                  }}
                  activeOpacity={0.8}
                  disabled={false}
                >
                  {isAfterEodDeadline ? (
                    <BaseText style={[S.actionBtnText, { color: '#94a3b8' }]}>ĐÃ QUÁ GIỜ BÁO CÁO</BaseText>
                  ) : (
                    <BaseText style={S.actionBtnText}>BÁO CÁO CUỐI NGÀY</BaseText>
                  )}
                </TouchableOpacity>
              </>
            )

          ) : (
            /* ──────────────────────────────────────────────────────
               SCREEN 6: Đã đến giờ báo cáo giữa ngày, chưa gửi
               Hiển thị timeline + nút BÁO CÁO GIỮA NGÀY xanh
            ────────────────────────────────────────────────────── */
            <>
              {/* Progress timeline block */}
              <View style={S.timelineBlock}>
                <BaseText style={S.timelineTitle}>Tiến trình trong ngày</BaseText>

                {/* Step 1: Chấm công đầu ngày ✅ */}
                <View style={S.timelineStep}>
                  <View style={S.timelineIndicator}>
                    <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                    <View style={[S.timelineLine, { backgroundColor: colors.primary }]} />
                  </View>
                  <View style={S.timelineContent}>
                    <BaseText style={S.stepTitle}>Chấm công đầu ngày</BaseText>
                    <BaseText style={S.stepTime}>
                      {todayLog?.checkInTime ? todayLog.checkInTime : (todayLog?.createdAt ? getFormattedTime(todayLog.createdAt) : '08:00 AM')}
                    </BaseText>
                  </View>
                </View>

                {/* Step 2: Kế hoạch đầu ngày ✅ */}
                <View style={S.timelineStep}>
                  <View style={S.timelineIndicator}>
                    <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                    <View style={[S.timelineLine, { backgroundColor: '#cbd5e1' }]} />
                  </View>
                  <View style={S.timelineContent}>
                    <BaseText style={S.stepTitle}>Kế hoạch đầu ngày</BaseText>
                    <BaseText style={S.stepTime}>{todayPlan?.submittedAt ? getFormattedTime(todayPlan.submittedAt) : '08:05 AM'}</BaseText>
                  </View>
                </View>

                {/* Step 3: Báo cáo giữa ngày (chưa gửi) */}
                <View style={S.timelineStep}>
                  <View style={S.timelineIndicator}>
                    <Ionicons name="time-outline" size={20} color="#cbd5e1" />
                    <View style={[S.timelineLine, { backgroundColor: '#cbd5e1' }]} />
                  </View>
                  <View style={S.timelineContent}>
                    <BaseText style={[S.stepTitle, { color: '#64748b' }]}>Báo cáo giữa ngày</BaseText>
                    <BaseText style={[S.stepTime, { color: '#94a3b8' }]}>{midDayTimeLabel}</BaseText>
                  </View>
                </View>

                {/* Step 4: Báo cáo cuối ngày (pending) */}
                <View style={S.timelineStep}>
                  <View style={S.timelineIndicator}>
                    <Ionicons name="time-outline" size={20} color="#cbd5e1" />
                    <View style={[S.timelineLine, { backgroundColor: '#cbd5e1' }]} />
                  </View>
                  <View style={S.timelineContent}>
                    <BaseText style={[S.stepTitle, { color: '#64748b' }]}>Báo cáo cuối ngày</BaseText>
                    <BaseText style={[S.stepTime, { color: '#94a3b8' }]}>17:00 PM</BaseText>
                  </View>
                </View>

                {/* Step 5: Điểm danh cuối ngày (pending) */}
                <View style={S.timelineStep}>
                  <View style={S.timelineIndicator}>
                    <Ionicons name="time-outline" size={20} color="#cbd5e1" />
                  </View>
                  <View style={S.timelineContent}>
                    <BaseText style={[S.stepTitle, { color: '#64748b' }]}>Điểm danh cuối ngày</BaseText>
                    <BaseText style={[S.stepTime, { color: '#94a3b8' }]}>--:--</BaseText>
                  </View>
                </View>
              </View>

              {/* Nút BÁO CÁO GIỮA NGÀY (Màu xanh nổi bật khi đến giờ) */}
              <TouchableOpacity
                style={[
                  S.actionBtn,
                  {
                    height: 58,
                    backgroundColor: colors.primary,
                    borderRadius: 14,
                    marginTop: 24,
                    shadowColor: colors.primary,
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.25,
                    shadowRadius: 8,
                    elevation: 4,
                  },
                ]}
                onPress={() => setShowMidDayForm(true)}
                activeOpacity={0.8}
              >
                <BaseText style={{ color: '#FFFFFF', fontSize: 15.5, fontWeight: '800', letterSpacing: 0.5 }}>
                  BÁO CÁO GIỮA NGÀY
                </BaseText>
                <BaseText style={{ color: 'rgba(255, 255, 255, 0.85)', fontSize: 11.5, fontWeight: '600', marginTop: 2 }}>
                  Bắt đầu từ {midDayTimeLabel}
                </BaseText>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      )}

      {/* GPS Progress Modal */}
      {isCheckoutGpsModalVisible && (
        <Modal transparent visible={isCheckoutGpsModalVisible} animationType="fade">
          <View style={S.gpsModalOverlay}>
            <View style={S.gpsModalContent}>
              <ActivityIndicator size="large" color={colors.primary} />
              <BaseText style={S.gpsModalTitle}>Đang tải định vị GPS...</BaseText>
              <BaseText style={S.gpsModalStatus}>{checkoutGpsText}</BaseText>
              <View style={S.progressBarBg}>
                <View style={[S.progressBarFill, { width: `${checkoutGpsProgress}%`, backgroundColor: colors.primary }]} />
              </View>
            </View>
          </View>
        </Modal>
      )}
      <ImageZoomModal
        visible={zoomModalVisible}
        imageUrl={zoomImageUrl}
        title={zoomTitle}
        onClose={() => setZoomModalVisible(false)}
      />
    </KeyboardAvoidingView>
  );
}

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ffffff' },
  navBar: {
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
  navTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  loadingRoot: {
    flex: 1,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContainer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 90,
  },

  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  targetCardsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  targetCard: {
    width: (width - 60) / 3,
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  targetIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  targetValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
  },
  targetLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2,
  },

  summaryBlock: {
    backgroundColor: '#e2e8f0',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#cbd5e1',
    paddingBottom: 8,
    marginBottom: 10,
  },
  summaryHeader: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  summaryContent: {
    gap: 6,
  },
  summaryText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  summaryTimeText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    marginTop: 4,
  },

  formBlock: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 20,
  },
  formBlockTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 14,
    textTransform: 'uppercase',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: '#f1f5f9',
  },
  inputLabel: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#475569',
  },
  textInput: {
    width: 150,
    height: 42,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 0,
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'right',
  },

  checklistBlock: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 20,
  },
  checklistTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 12,
    textTransform: 'uppercase',
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: '#f1f5f9',
  },
  taskText: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '500',
    flex: 1,
  },

  notesBlock: {
    marginBottom: 24,
  },
  notesLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 8,
  },
  notesInput: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    padding: 12,
    height: 80,
    fontSize: 13,
    color: '#0f172a',
  },

  actionBtn: {
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: '#ffffff',
  },

  /* SHIFT STATUS BANNER */
  statusHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 20,
    gap: 12,
  },
  statusHeaderIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  statusHeaderTime: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 2,
  },

  /* STATS GRID */
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 20,
  },
  statsBox: {
    width: (width - 52) / 2,
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
  },
  statsBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  statsBoxLabel: {
    fontSize: 12.5,
    color: '#64748b',
    fontWeight: '600',
  },
  statsBoxValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
  },
  statsBoxValueSmall: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0f172a',
  },

  /* TIMELINE */
  timelineBlock: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    padding: 18,
    marginBottom: 20,
  },
  timelineTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 16,
    textTransform: 'uppercase',
  },
  timelineStep: {
    flexDirection: 'row',
    minHeight: 56,
  },
  timelineIndicator: {
    alignItems: 'center',
    width: 24,
    marginRight: 12,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    marginVertical: 4,
  },
  timelineContent: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingTop: 1,
  },
  stepTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0f172a',
  },
  stepTime: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#198754',
  },

  /* LOCK SCREEN STATE */
  lockWrapper: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
    backgroundColor: '#ffffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 10,
    marginBottom: 20,
  },
  lockIconWrapper: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
    marginBottom: 16,
  },
  lockTitle: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: '600',
    marginBottom: 6,
  },
  lockTime: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 12,
  },

  /* ─── Screen 9: Success badge khi đã gửi báo cáo giữa ngày ─── */
  successBadge: {
    alignItems: 'center',
    paddingVertical: 24,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 20,
  },
  successBadgeIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  successBadgeTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  successBadgeTime: {
    fontSize: 12.5,
    color: '#64748b',
    fontWeight: '600',
  },

  /* ─── Screen 10: EOD Warning banner (cảnh báo 17:30 – màu đỏ) ─── */
  eodWarningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#fef2f2',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fecaca',
    padding: 14,
    marginTop: 16,
    marginBottom: 4,
  },
  eodWarningTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#dc2626',
    marginBottom: 4,
  },
  eodWarningBody: {
    fontSize: 13,
    color: '#dc2626',
    fontWeight: '600',
    lineHeight: 20,
  },
  removeImageBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#dc2626',
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  addImageBtn: {
    width: 80,
    height: 80,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
  },
  gpsModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gpsModalContent: {
    width: width - 80,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  gpsModalTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 16,
  },
  gpsModalStatus: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 18,
  },
  progressBarBg: {
    width: '100%',
    height: 6,
    backgroundColor: '#e2e8f0',
    borderRadius: 3,
    marginTop: 20,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
});
