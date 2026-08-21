import React, { useState, useEffect, useRef } from 'react';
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
  const [visitsTarget, setVisitsTarget] = useState('');
  const [newSkuTarget, setNewSkuTarget] = useState('');
  const [ordersTarget, setOrdersTarget] = useState('');
  const [newCustomersTarget, setNewCustomersTarget] = useState('');
  const [revenueTarget, setRevenueTarget] = useState('');
  const [salesTarget, setSalesTarget] = useState('');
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
  const [isCapturingCheckout, setIsCapturingCheckout] = useState(false);
  const [isCheckoutAiScanning, setIsCheckoutAiScanning] = useState(false);
  const eodShutterAnim = useRef(new Animated.Value(0)).current;
  const eodImageScaleAnim = useRef(new Animated.Value(1)).current;
  const eodLaserAnim = useRef(new Animated.Value(0)).current;

  const triggerEodShutterEffect = () => {
    eodShutterAnim.setValue(1);
    eodImageScaleAnim.setValue(0.92);
    Animated.parallel([
      Animated.timing(eodShutterAnim, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }),
      Animated.spring(eodImageScaleAnim, {
        toValue: 1,
        friction: 5,
        tension: 90,
        useNativeDriver: true,
      }),
    ]).start();
  };

  useEffect(() => {
    if (isCheckoutAiScanning) {
      eodLaserAnim.setValue(0);
      const anim = Animated.loop(
        Animated.sequence([
          Animated.timing(eodLaserAnim, {
            toValue: 1,
            duration: 1200,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
          Animated.timing(eodLaserAnim, {
            toValue: 0,
            duration: 1200,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
        ])
      );
      anim.start();
      return () => anim.stop();
    } else {
      eodLaserAnim.setValue(0);
    }
  }, [isCheckoutAiScanning]);

  // ─── Role Report Switcher & Auto-Detection (SR | SS | ASM) ───
  // SS và ASM là 2 role riêng; tất cả các role còn lại (SR, SALES, PG, WAREHOUSE, ADMIN...) mặc định là SR
  const getDetectedReportRole = (roleStr?: string): 'SR' | 'SS' | 'ASM' => {
    if (!roleStr) return 'SR';
    const normalized = String(roleStr).trim().toUpperCase();
    if (normalized === 'SS') return 'SS';
    if (normalized === 'ASM') return 'ASM';
    return 'SR';
  };

  const detectedRole = getDetectedReportRole((user as any)?.role);
  const [activeReportRole, setActiveReportRole] = useState<'SR' | 'SS' | 'ASM'>(detectedRole);

  useEffect(() => {
    setActiveReportRole(detectedRole);
  }, [detectedRole]);

  // Form 3.1: SS Report fields
  const [ssStaffQuota, setSsStaffQuota] = useState('4/4');
  const [ssNewOrders, setSsNewOrders] = useState('0');
  const [ssFishSauceRevenue, setSsFishSauceRevenue] = useState('0');
  const [ssCakeRevenue, setSsCakeRevenue] = useState('0');
  const [ssDayRevenue, setSsDayRevenue] = useState('0');
  const [ssAccumulatedRevenue, setSsAccumulatedRevenue] = useState('0');
  const [ssAccumulatedTarget, setSsAccumulatedTarget] = useState('400000000');

  // Form 3.2: ASM Report fields
  const [asmActiveBranches, setAsmActiveBranches] = useState('4');
  const [asmDayRevenue, setAsmDayRevenue] = useState('0');
  const [asmAccumulatedRevenue, setAsmAccumulatedRevenue] = useState('0');
  const [asmWorkPlan, setAsmWorkPlan] = useState('');

  // ─── Form 4: EOD Check-out / Timekeeping states ───
  const [showEodCheckout, setShowEodCheckout] = useState(false);
  const [checkoutImage, setCheckoutImage] = useState<string | null>(null);
  const [checkoutAiResult, setCheckoutAiResult] = useState<any>(null);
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
  const fetchData = async (showLoading = false) => {
    try {
      if (showLoading) setLoading(true);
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
          setMidRevenuePlan(String(plan.revenueTarget || '0'));
          setMidSales(String(stats?.revenueActual ?? '0'));

          // Pre-fill live stats into EOD form by default (overridden if EOD report exists)
          setEodVisits(String(stats?.visitsActual || plan.visitsTarget || '0'));
          setEodOrders(String(stats?.ordersActual || plan.ordersTarget || '0'));
          setEodRevenue(stats?.revenueActual ? String(stats.revenueActual) : '');
          setEodCollection(String(stats?.collectionActual || '0'));
        } else {
          // Leave all targets empty for sales staff to enter manually
          setVisitsTarget('');
          setOrdersTarget('');
          setNewSkuTarget('');
          setNewCustomersTarget('');
          setRevenueTarget('');
          setSalesTarget('');
        }
      }

      // 2. Process Timekeeping Log
      if (logRes.data?.status === 'success') {
        setTodayLog(logRes.data.data);
      }

      // 3. Process Mid-day Report
      if (midDayRes.data?.status === 'success') {
        const report = midDayRes.data.data?.report || (midDayRes.data?.data?._id ? midDayRes.data.data : null);
        setTodayMidDayReport(report);
        if (report) {
          setShowMidDaySuccess(true);
          setMidVisits(String(report.visitsActual || '0'));
          setMidSku(String(report.newSkuActual || '0'));
          setMidOrders(String(report.ordersActual || '0'));
          setMidCustomers(String(report.newCustomersActual || '0'));
          const savedSales = report.salesActual !== undefined && report.salesActual !== null
            ? report.salesActual
            : (report.revenueActual || 0);
          setMidSales(String(savedSales));
          if (report.notes) setMidNotes(report.notes);
        }
      }

      // 4. Process End-of-Day Report
      if (eodRes.data?.status === 'success') {
        const report = eodRes.data.data?.report || (eodRes.data?.data?._id ? eodRes.data.data : null);
        setTodayEndDayReport(report);
        if (report) {
          // Standard fields
          setEodVisits(String(report.visitsActual || '0'));
          setEodOrders(String(report.ordersActual || '0'));
          setEodRevenue(String(report.revenueActual || '0'));
          setEodCollection(String(report.collectionActual || '0'));
          setEodBestSkuInfo(report.bestSkuInfo || '');
          setEodStockInfo(report.stockInfo || '');
          setEodObstacles(report.obstacles || '');
          setEodSuggestions(report.suggestions || '');
          setEodImages(report.images || []);

          // SS fields
          setSsStaffQuota(report.ssStaffQuota || '4/4');
          setSsNewOrders(String(report.ssNewOrders || '0'));
          setSsFishSauceRevenue(String(report.ssFishSauceRevenue || '0'));
          setSsCakeRevenue(String(report.ssCakeRevenue || '0'));
          setSsDayRevenue(String(report.revenueActual || '0'));
          setSsAccumulatedRevenue(String(report.ssAccumulatedRevenue || '0'));
          setSsAccumulatedTarget(String(report.ssAccumulatedTarget || '400000000'));

          // ASM fields
          setAsmActiveBranches(String(report.asmActiveBranches || '4'));
          setAsmDayRevenue(String(report.revenueActual || '0'));
          setAsmAccumulatedRevenue(String(report.asmAccumulatedRevenue || '0'));
          setAsmWorkPlan(report.asmWorkPlan || '');
        }
      }
    } catch (e) {
      console.log('Error fetching daily plan data:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(true);
  }, []);

  /* ─── Submit Daily Plan ─── */
  const handleSubmitPlan = async () => {
    if (!revenueTarget.trim() || Number(revenueTarget) <= 0) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập Kế hoạch Doanh số Ngày (*)!');
      return;
    }

    if (
      !visitsTarget.trim() ||
      !newSkuTarget.trim() ||
      !ordersTarget.trim() ||
      !newCustomersTarget.trim()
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
        revenueActual: Number(midSales),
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
          mediaTypes: ['images'],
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
          mediaTypes: ['images'],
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
    try {
      setSubmitting(true);
      let payload: any = {
        obstacles: eodObstacles,
        suggestions: eodSuggestions,
        images: eodImages,
      };

      if (activeReportRole === 'SS') {
        payload = {
          ...payload,
          ssStaffQuota,
          ssNewOrders: Number(ssNewOrders),
          ssFishSauceRevenue: Number(ssFishSauceRevenue),
          ssCakeRevenue: Number(ssCakeRevenue),
          revenueActual: Number(ssDayRevenue),
          ssAccumulatedRevenue: Number(ssAccumulatedRevenue),
          ssAccumulatedTarget: Number(ssAccumulatedTarget),
        };
      } else if (activeReportRole === 'ASM') {
        payload = {
          ...payload,
          asmActiveBranches: asmActiveBranches,
          revenueActual: Number(asmDayRevenue),
          asmAccumulatedRevenue: Number(asmAccumulatedRevenue),
          asmWorkPlan,
        };
      } else {
        payload = {
          ...payload,
          visitsActual: Number(eodVisits),
          ordersActual: Number(eodOrders),
          revenueActual: Number(eodRevenue),
          collectionActual: Number(eodCollection),
          bestSkuInfo: eodBestSkuInfo,
          stockInfo: eodStockInfo,
        };
      }

      const res = await api.post('/sales/end-day-report', payload);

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
      setIsCapturingCheckout(true);
      setCheckoutImage(null);
      setCheckoutAiResult(null);
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.5,
        base64: true
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const base64 = result.assets[0].base64;
        if (base64) {
          const photoBase64 = `data:image/jpeg;base64,${base64}`;
          setCheckoutImage(photoBase64);
          triggerEodShutterEffect();
          setIsCheckoutAiScanning(true);
          setCheckoutAiResult(null);

          const startTime = Date.now();
          try {
            const aiRes = await api.post('/timekeeping/detect-uniform', { image: photoBase64 }, { timeout: 45000 });
            const elapsed = Date.now() - startTime;
            if (elapsed < 1800) {
              await new Promise((resolve) => setTimeout(resolve, 1800 - elapsed));
            }
            if (aiRes.data?.status === 'success') {
              setCheckoutAiResult(aiRes.data.data);
              if (aiRes.data.data?.hasUniform) {
                Toast.show({
                  type: 'success',
                  text1: '✅ AI YOLO: Đã xác thực đồng phục Ra Ca!',
                  text2: `Phát hiện logo TH79 (${aiRes.data.data.confidence}%).`
                });
              } else {
                Toast.show({
                  type: 'info',
                  text1: '⚠️ AI YOLO Thông Báo',
                  text2: 'Chưa nhận diện được logo. Đừng lo, Admin sẽ kiểm tra cho bạn!'
                });
              }
            }
          } catch (aiErr) {
            console.log('AI detect uniform checkout error:', aiErr);
          } finally {
            setIsCheckoutAiScanning(false);
          }
        }
      }
    } catch (e) {
      console.log('Error capturing checkout image:', e);
      Alert.alert('Lỗi', 'Không thể chụp ảnh.');
    } finally {
      setIsCapturingCheckout(false);
    }
  };

  const handleExecuteCheckout = async () => {
    if (isCheckoutAiScanning) {
      Alert.alert('AI Đang Quét', 'AI đang tiến hành phân tích nhận diện đồng phục TH79. Vui lòng đợi trong giây lát!');
      return;
    }

    const curHour = new Date().getHours();
    const curMin = new Date().getMinutes();
    if (curHour > 18 || (curHour === 18 && curMin > 30)) {
      Alert.alert('Khóa điểm danh ra', 'Đã quá 18:30! Hệ thống đã khóa tính năng Điểm danh ra cho ngày làm việc hôm nay. Vui lòng liên hệ Quản lý/Admin để hỗ trợ.');
      return;
    }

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
      }, { timeout: 60000 });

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
      try {
        const checkRes = await api.get('/timekeeping/my-status', { timeout: 15000 });
        if (checkRes.data?.data?.checkOutTime) {
          Toast.show({ type: 'success', text1: 'ĐIỂM DANH RA THÀNH CÔNG!', text2: 'Máy chủ đã ghi nhận điểm danh ra.' });
          setCheckoutImage(null);
          setShowEodCheckout(false);
          await fetchData();
          return;
        }
      } catch { /* ignore fallback error */ }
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

  // Đã đến giờ mở báo cáo giữa ngày chưa? (Chờ đủ 11:00 AM mới mở)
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
          {!todayPlan
            ? 'Kế hoạch đầu ngày'
            : showEodForm
              ? 'Báo cáo cuối ngày'
              : showEodCheckout
                ? 'Điểm danh cuối ngày'
                : todayLog?.checkOutTime
                  ? 'Hoàn thành ngày'
                  : todayEndDayReport
                    ? 'Báo cáo cuối ngày'
                    : showMidDayForm
                      ? 'Báo cáo giữa ngày'
                      : 'Trong ca làm việc'}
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
                placeholder="Nhập số điểm..."
                placeholderTextColor="#94a3b8"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>SKU Mở Mới:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={newSkuTarget}
                onChangeText={setNewSkuTarget}
                placeholder="Nhập số SKU..."
                placeholderTextColor="#94a3b8"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Đơn Hàng:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={ordersTarget}
                onChangeText={setOrdersTarget}
                placeholder="Nhập số đơn..."
                placeholderTextColor="#94a3b8"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>KH Mở Mới:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={newCustomersTarget}
                onChangeText={setNewCustomersTarget}
                placeholder="Nhập số KH mới..."
                placeholderTextColor="#94a3b8"
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Kế Hoạch DS Ngày:</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={formatVNDNoSuffix(revenueTarget)}
                onChangeText={(val) => {
                  handleCurrencyChange(val, setRevenueTarget);
                  handleCurrencyChange(val, setSalesTarget);
                }}
                placeholder="Nhập doanh số mục tiêu..."
                placeholderTextColor="#94a3b8"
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
                style={[S.textInput, { backgroundColor: '#f1f5f9', color: '#64748b' }]}
                editable={false}
                value={formatVNDNoSuffix(midRevenuePlan)}
              />
            </View>

            <View style={S.inputRow}>
              <BaseText style={S.inputLabel}>Doanh số (Thực tế):</BaseText>
              <TextInput
                style={S.textInput}
                keyboardType="numeric"
                value={formatVNDNoSuffix(midSales)}
                onChangeText={(val) => handleCurrencyChange(val, setMidSales)}
                placeholder="0"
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

          {activeReportRole === 'SS' ? (
            /* ════════════ FORM BÁO CÁO ROLE SS (Sales Supervisor) ════════════ */
            <View style={S.formCard}>
              <View style={S.cardHeaderRow}>
                <View style={[S.cardHeaderIcon, { backgroundColor: colors.primary + '15' }]}>
                  <Ionicons name="shield-checkmark" size={18} color={colors.primary} />
                </View>
                <BaseText style={S.cardHeaderTitle}>BÁO CÁO GIÁM SÁT (SS)</BaseText>
              </View>

              {/* 1. Định Biên */}
              <View style={S.fieldItemRow}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: '#eff6ff' }]}>
                    <Ionicons name="people" size={15} color="#2563eb" />
                  </View>
                  <BaseText style={S.fieldLabelText}>Định Biên ns</BaseText>
                </View>
                <TextInput
                  style={S.modernInputText}
                  value={ssStaffQuota}
                  onChangeText={setSsStaffQuota}
                  placeholder="4/4"
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* 2. ĐH Mở mới */}
              <View style={S.fieldItemRow}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: '#f0fdf4' }]}>
                    <Ionicons name="cart" size={15} color="#16a34a" />
                  </View>
                  <BaseText style={S.fieldLabelText}>ĐH Mở mới</BaseText>
                </View>
                <TextInput
                  style={S.modernInput}
                  keyboardType="numeric"
                  value={ssNewOrders}
                  onChangeText={setSsNewOrders}
                  placeholder="0"
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* 3. Doanh số Nước Mắm */}
              <View style={S.fieldItemRow}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: '#fff7ed' }]}>
                    <Ionicons name="wine" size={15} color="#ea580c" />
                  </View>
                  <BaseText style={S.fieldLabelText}>Doanh số Nước Mắm</BaseText>
                </View>
                <View style={S.currencyInputWrapper}>
                  <TextInput
                    style={S.currencyInputText}
                    keyboardType="numeric"
                    value={formatVNDNoSuffix(ssFishSauceRevenue)}
                    onChangeText={(val) => handleCurrencyChange(val, setSsFishSauceRevenue)}
                    placeholder="0"
                    placeholderTextColor="#94a3b8"
                  />
                  <BaseText style={S.currencySuffix}>đ</BaseText>
                </View>
              </View>

              {/* 4. Doanh số Bánh */}
              <View style={S.fieldItemRow}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: '#fdf4ff' }]}>
                    <Ionicons name="fast-food" size={15} color="#c026d3" />
                  </View>
                  <BaseText style={S.fieldLabelText}>Doanh số Bánh</BaseText>
                </View>
                <View style={S.currencyInputWrapper}>
                  <TextInput
                    style={S.currencyInputText}
                    keyboardType="numeric"
                    value={formatVNDNoSuffix(ssCakeRevenue)}
                    onChangeText={(val) => handleCurrencyChange(val, setSsCakeRevenue)}
                    placeholder="0"
                    placeholderTextColor="#94a3b8"
                  />
                  <BaseText style={S.currencySuffix}>đ</BaseText>
                </View>
              </View>

              {/* 5. Doanh số Ngày */}
              <View style={S.fieldItemRow}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: colors.primary + '15' }]}>
                    <Ionicons name="trending-up" size={15} color={colors.primary} />
                  </View>
                  <BaseText style={[S.fieldLabelText, { color: colors.primary, fontWeight: '700' }]}>
                    Doanh số Ngày
                  </BaseText>
                </View>
                <View style={S.currencyInputWrapper}>
                  <TextInput
                    style={S.currencyInputText}
                    keyboardType="numeric"
                    value={formatVNDNoSuffix(ssDayRevenue)}
                    onChangeText={(val) => handleCurrencyChange(val, setSsDayRevenue)}
                    placeholder="0"
                    placeholderTextColor="#94a3b8"
                  />
                  <BaseText style={S.currencySuffix}>đ</BaseText>
                </View>
              </View>

              {/* 6. Doanh số Lũy Kế */}
              <View style={[S.fieldItemRow, { borderBottomWidth: 0 }]}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: '#f0f9ff' }]}>
                    <Ionicons name="stats-chart" size={15} color="#0284c7" />
                  </View>
                  <View style={{ flex: 1, flexShrink: 1 }}>
                    <BaseText style={S.fieldLabelText}>Doanh số Lũy Kế</BaseText>
                    <BaseText style={S.fieldSubNote}>
                      Thực hiện:{' '}
                      {Number(ssAccumulatedTarget) > 0
                        ? ((Number(ssAccumulatedRevenue) / Number(ssAccumulatedTarget)) * 100).toFixed(1)
                        : '0'}
                      %
                    </BaseText>
                  </View>
                </View>
                <View style={S.currencyInputWrapper}>
                  <TextInput
                    style={S.currencyInputText}
                    keyboardType="numeric"
                    value={formatVNDNoSuffix(ssAccumulatedRevenue)}
                    onChangeText={(val) => handleCurrencyChange(val, setSsAccumulatedRevenue)}
                    placeholder="0"
                    placeholderTextColor="#94a3b8"
                  />
                  <BaseText style={S.currencySuffix}>đ</BaseText>
                </View>
              </View>
            </View>
          ) : activeReportRole === 'ASM' ? (
            /* ════════════ FORM BÁO CÁO ROLE ASM (Area Sales Manager) ════════════ */
            <View style={S.formCard}>
              <View style={S.cardHeaderRow}>
                <View style={[S.cardHeaderIcon, { backgroundColor: colors.primary + '15' }]}>
                  <Ionicons name="briefcase" size={18} color={colors.primary} />
                </View>
                <BaseText style={S.cardHeaderTitle}>BÁO CÁO THỰC HIỆN ASM</BaseText>
              </View>

              {/* 1. Chi nhánh hoạt động */}
              <View style={S.fieldItemRow}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: '#eff6ff' }]}>
                    <Ionicons name="business" size={15} color="#2563eb" />
                  </View>
                  <BaseText style={S.fieldLabelText}>Chi nhánh hoạt động</BaseText>
                </View>
                <TextInput
                  style={S.modernInputText}
                  value={asmActiveBranches}
                  onChangeText={setAsmActiveBranches}
                  placeholder="Nhập tên / số CN..."
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* 2. DS Ngày */}
              <View style={S.fieldItemRow}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: colors.primary + '15' }]}>
                    <Ionicons name="trending-up" size={15} color={colors.primary} />
                  </View>
                  <BaseText style={[S.fieldLabelText, { color: colors.primary, fontWeight: '700' }]}>
                    DS Ngày
                  </BaseText>
                </View>
                <View style={S.currencyInputWrapper}>
                  <TextInput
                    style={S.currencyInputText}
                    keyboardType="numeric"
                    value={formatVNDNoSuffix(asmDayRevenue)}
                    onChangeText={(val) => handleCurrencyChange(val, setAsmDayRevenue)}
                    placeholder="0"
                    placeholderTextColor="#94a3b8"
                  />
                  <BaseText style={S.currencySuffix}>đ</BaseText>
                </View>
              </View>

              {/* 3. DS Lũy Kế */}
              <View style={S.fieldItemRow}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: '#f0f9ff' }]}>
                    <Ionicons name="stats-chart" size={15} color="#0284c7" />
                  </View>
                  <BaseText style={S.fieldLabelText}>DS Lũy Kế</BaseText>
                </View>
                <View style={S.currencyInputWrapper}>
                  <TextInput
                    style={S.currencyInputText}
                    keyboardType="numeric"
                    value={formatVNDNoSuffix(asmAccumulatedRevenue)}
                    onChangeText={(val) => handleCurrencyChange(val, setAsmAccumulatedRevenue)}
                    placeholder="0"
                    placeholderTextColor="#94a3b8"
                  />
                  <BaseText style={S.currencySuffix}>đ</BaseText>
                </View>
              </View>

              {/* 4. Kế Hoạch Làm Việc (KHLV) */}
              <View style={{ marginTop: 14, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#f1f5f9' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <Ionicons name="document-text" size={16} color={colors.primary} />
                  <BaseText style={[S.fieldLabelText, { fontWeight: '700', color: colors.primary }]}>
                    Kế Hoạch Làm Việc (KHLV):
                  </BaseText>
                </View>
                <TextInput
                  style={[S.notesInput, { height: 95, backgroundColor: '#f8fafc', borderRadius: 10, borderWidth: 1, borderColor: '#cbd5e1', padding: 10, fontSize: 13 }]}
                  multiline
                  numberOfLines={4}
                  value={asmWorkPlan}
                  onChangeText={setAsmWorkPlan}
                  placeholder="Nhập kế hoạch làm việc (KHLV)...&#10;VD: Di chuyển Công ty họp, rà soát tiến độ..."
                  textAlignVertical="top"
                />
              </View>
            </View>
          ) : (
            /* ════════════ FORM BÁO CÁO ROLE SR (NVKD / Thị trường) ════════════ */
            <View style={S.formCard}>
              <View style={S.cardHeaderRow}>
                <View style={[S.cardHeaderIcon, { backgroundColor: colors.primary + '15' }]}>
                  <Ionicons name="stats-chart" size={18} color={colors.primary} />
                </View>
                <BaseText style={S.cardHeaderTitle}>SỐ LIỆU THỰC HIỆN TRONG NGÀY</BaseText>
              </View>

              {/* Field 1: Khách đã ghé */}
              <View style={S.fieldItemRow}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: '#eff6ff' }]}>
                    <Ionicons name="people" size={16} color="#2563eb" />
                  </View>
                  <BaseText style={S.fieldLabelText}>Khách đã ghé</BaseText>
                </View>
                <TextInput
                  style={S.modernInput}
                  keyboardType="numeric"
                  value={eodVisits}
                  onChangeText={setEodVisits}
                  placeholder="0"
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Field 2: Đơn hàng */}
              <View style={S.fieldItemRow}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: '#f0fdf4' }]}>
                    <Ionicons name="receipt" size={16} color="#16a34a" />
                  </View>
                  <BaseText style={S.fieldLabelText}>Đơn hàng</BaseText>
                </View>
                <TextInput
                  style={S.modernInput}
                  keyboardType="numeric"
                  value={eodOrders}
                  onChangeText={setEodOrders}
                  placeholder="0"
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Field 3: Doanh số bán trong ngày */}
              <View style={S.fieldItemRow}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: colors.primary + '15' }]}>
                    <Ionicons name="trending-up" size={16} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <BaseText style={[S.fieldLabelText, { color: colors.primary, fontWeight: '700' }]}>
                      Doanh số trong ngày
                    </BaseText>
                    <BaseText style={S.fieldSubNote}>
                      (Tính từ đầu ngày tới cuối ngày)
                    </BaseText>
                  </View>
                </View>
                <View style={S.currencyInputWrapper}>
                  <TextInput
                    style={S.currencyInputText}
                    keyboardType="numeric"
                    value={formatVNDNoSuffix(eodRevenue)}
                    onChangeText={(val) => handleCurrencyChange(val, setEodRevenue)}
                    placeholder="0"
                    placeholderTextColor="#94a3b8"
                  />
                  <BaseText style={S.currencySuffix}>đ</BaseText>
                </View>
              </View>

              {/* Field 4: SKU bán chạy */}
              <View style={S.fieldItemRow}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: '#faf5ff' }]}>
                    <Ionicons name="pricetag" size={16} color="#9333ea" />
                  </View>
                  <BaseText style={S.fieldLabelText}>SKU bán chạy</BaseText>
                </View>
                <TextInput
                  style={S.modernInputText}
                  value={eodBestSkuInfo}
                  onChangeText={setEodBestSkuInfo}
                  placeholder="Nhập mã SKU..."
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Field 5: Thu tiền */}
              <View style={[S.fieldItemRow, { borderBottomWidth: 0 }]}>
                <View style={S.fieldLabelGroup}>
                  <View style={[S.fieldIconBadge, { backgroundColor: '#fff7ed' }]}>
                    <Ionicons name="wallet" size={16} color="#ea580c" />
                  </View>
                  <BaseText style={S.fieldLabelText}>Thu tiền</BaseText>
                </View>
                <View style={S.currencyInputWrapper}>
                  <TextInput
                    style={S.currencyInputText}
                    keyboardType="numeric"
                    value={formatVNDNoSuffix(eodCollection)}
                    onChangeText={(val) => handleCurrencyChange(val, setEodCollection)}
                    placeholder="0"
                    placeholderTextColor="#94a3b8"
                  />
                  <BaseText style={S.currencySuffix}>đ</BaseText>
                </View>
              </View>
            </View>
          )}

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
                <View style={{ width: '100%', borderRadius: 16, backgroundColor: '#090d16', padding: 8, borderWidth: 1.5, borderColor: checkoutAiResult?.hasUniform ? '#10b981' : (isCheckoutAiScanning ? '#0284c7' : '#f97316'), overflow: 'hidden' }}>
                  <Animated.View style={{ width: '100%', height: 180, borderRadius: 12, overflow: 'hidden', position: 'relative', transform: [{ scale: eodImageScaleAnim }] }}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={{ width: '100%', height: '100%' }}
                      onPress={() => {
                        setZoomImageUrl(checkoutImage);
                        setZoomTitle('Ảnh điểm danh ra ca');
                        setZoomModalVisible(true);
                      }}
                    >
                      <Image source={{ uri: checkoutImage }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />

                      {/* Camera Shutter Flash Overlay */}
                      <Animated.View
                        pointerEvents="none"
                        style={[
                          StyleSheet.absoluteFillObject,
                          {
                            backgroundColor: '#FFFFFF',
                            opacity: eodShutterAnim,
                            zIndex: 25,
                          }
                        ]}
                      />

                      {/* Sci-Fi HUD Viewfinder Corner Brackets */}
                      <View style={{ position: 'absolute', top: 6, left: 6, width: 18, height: 18, borderTopWidth: 2.5, borderLeftWidth: 2.5, borderColor: '#00FFCC' }} />
                      <View style={{ position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderTopWidth: 2.5, borderRightWidth: 2.5, borderColor: '#00FFCC' }} />
                      <View style={{ position: 'absolute', bottom: 6, left: 6, width: 18, height: 18, borderBottomWidth: 2.5, borderLeftWidth: 2.5, borderColor: '#00FFCC' }} />
                      <View style={{ position: 'absolute', bottom: 6, right: 6, width: 18, height: 18, borderBottomWidth: 2.5, borderRightWidth: 2.5, borderColor: '#00FFCC' }} />

                      {/* Animated Sci-Fi Laser Sweep Line */}
                      <Animated.View
                        pointerEvents="none"
                        style={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          height: 3,
                          backgroundColor: '#00FFCC',
                          shadowColor: '#00FFCC',
                          shadowOffset: { width: 0, height: 0 },
                          shadowOpacity: 0.9,
                          shadowRadius: 10,
                          elevation: 8,
                          zIndex: 20,
                          opacity: isCheckoutAiScanning ? 1 : 0,
                          transform: [{
                            translateY: eodLaserAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0, 175],
                            })
                          }]
                        }}
                      />
                    </TouchableOpacity>
                  </Animated.View>

                  {/* Dynamic AI Status Banner */}
                  {isCheckoutAiScanning ? (
                    <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: 'rgba(15, 23, 42, 0.95)', borderWidth: 1, borderColor: '#38bdf8', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <ActivityIndicator size="small" color="#38bdf8" />
                      <BaseText style={{ fontSize: 12, fontWeight: '700', color: '#38bdf8', flex: 1 }}>
                        AI YOLO: Đang quét phân tích logo đồng phục TH79 (Ra ca)...
                      </BaseText>
                    </View>
                  ) : checkoutAiResult ? (
                    checkoutAiResult.hasUniform ? (
                      <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: '#064e3b', borderWidth: 1, borderColor: '#34d399', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name="checkmark-circle" size={18} color="#34d399" />
                        <BaseText style={{ fontSize: 12, fontWeight: '700', color: '#ecfdf5', flex: 1 }}>
                          🟢 AI YOLO: ĐÃ XÁC THỰC ĐỒNG PHỤC ({checkoutAiResult.confidence}%)
                        </BaseText>
                      </View>
                    ) : (
                      <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: '#7c2d12', borderWidth: 1, borderColor: '#fb923c', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name="warning" size={18} color="#fdba74" />
                        <BaseText style={{ fontSize: 12, fontWeight: '700', color: '#fff7ed', flex: 1 }}>
                          ⚠️ AI YOLO: Chưa nhận diện được logo. Đừng lo, Admin sẽ kiểm tra & duyệt cho bạn!
                        </BaseText>
                      </View>
                    )
                  ) : null}

                  <TouchableOpacity
                    style={[
                      S.actionBtn,
                      {
                        alignSelf: 'flex-end',
                        marginTop: 8,
                        paddingHorizontal: 12,
                        height: 32,
                        borderRadius: 8,
                        backgroundColor: 'rgba(255,255,255,0.15)',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        opacity: (isCapturingCheckout || isCheckoutAiScanning) ? 0.7 : 1,
                      },
                    ]}
                    onPress={handleCaptureCheckoutPhoto}
                    disabled={isCapturingCheckout || isCheckoutAiScanning}
                    activeOpacity={0.8}
                  >
                    {isCapturingCheckout || isCheckoutAiScanning ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Ionicons name="refresh" size={14} color="#ffffff" />
                    )}
                    <BaseText style={{ fontSize: 12, fontWeight: '700', color: '#ffffff' }}>
                      {isCapturingCheckout ? 'Đang mở camera...' : (isCheckoutAiScanning ? 'Đang quét AI...' : 'Chụp lại')}
                    </BaseText>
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
                    borderColor: isCapturingCheckout ? '#38bdf8' : '#cbd5e1',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isCapturingCheckout ? '#f0f9ff' : '#f8fafc',
                  }}
                  onPress={handleCaptureCheckoutPhoto}
                  disabled={isCapturingCheckout}
                >
                  {isCapturingCheckout ? (
                    <View style={{ alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                      <ActivityIndicator size="large" color={colors.primary} />
                      <BaseText style={{ fontSize: 13, color: colors.primary, fontWeight: '700' }}>
                        Đang xử lý ảnh & chuẩn bị quét AI...
                      </BaseText>
                    </View>
                  ) : (
                    <>
                      <Ionicons name="camera" size={36} color="#94a3b8" />
                      <BaseText style={{ fontSize: 13, color: '#94a3b8', marginTop: 8, fontWeight: '600' }}>
                        Chụp ảnh cửa hàng ra ca
                      </BaseText>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>

            {/* Fingerprint Button Container with pulse and radar ripple effects */}
            <View style={{ width: 160, height: 160, alignItems: 'center', justifyContent: 'center', position: 'relative', marginBottom: 12 }}>
              {/* Radar Ripple behind the button */}
              {checkoutImage && !isCheckoutAiScanning ? (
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

              <Animated.View style={{ transform: [{ scale: (checkoutImage && !isCheckoutAiScanning) ? pulseAnim : 1 }] }}>
                <TouchableOpacity
                  style={[
                    S.lockIconWrapper,
                    {
                      width: 110,
                      height: 110,
                      borderRadius: 55,
                      backgroundColor: isCheckoutAiScanning
                        ? '#0284c715'
                        : (checkoutImage ? colors.primary + '15' : '#e2e8f0'),
                      borderWidth: 2,
                      borderColor: isCheckoutAiScanning
                        ? '#0284c7'
                        : (checkoutImage ? colors.primary : '#cbd5e1'),
                      marginBottom: 0,
                      opacity: isCheckoutAiScanning ? 0.7 : 1,
                    }
                  ]}
                  onPress={handleExecuteCheckout}
                  disabled={!checkoutImage || isCheckoutAiScanning}
                  activeOpacity={0.8}
                >
                  {isCheckoutAiScanning ? (
                    <ActivityIndicator size="large" color="#0284c7" />
                  ) : (
                    <Ionicons
                      name="finger-print"
                      size={48}
                      color={checkoutImage ? colors.primary : '#94a3b8'}
                    />
                  )}
                </TouchableOpacity>
              </Animated.View>
            </View>

            <BaseText style={[S.lockTitle, { fontSize: 14, color: isCheckoutAiScanning ? '#0284c7' : (checkoutImage ? '#0f172a' : '#94a3b8') }]}>
              {isCheckoutAiScanning ? '⏳ ĐANG QUÉT AI...' : (checkoutImage ? 'CHECK OUT' : 'Chụp ảnh để kích hoạt vân tay')}
            </BaseText>
            <BaseText style={{ fontSize: 12, color: isCheckoutAiScanning ? '#0284c7' : '#64748b', marginTop: 4, fontWeight: isCheckoutAiScanning ? '600' : '400' }}>
              {isCheckoutAiScanning
                ? 'Vui lòng chờ AI hoàn tất phân tích đồng phục'
                : (checkoutImage ? 'Chạm vân tay để hoàn thành ca làm việc' : 'Yêu cầu 1 ảnh minh chứng')}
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

            {/* Dual AI Uniform Scan Approval Banner */}
            {todayLog ? (
              <View style={{ width: '100%', marginBottom: 16 }}>
                {/* Overall status */}
                {todayLog.approved ? (
                  <View style={{ padding: 14, borderRadius: 14, backgroundColor: '#f0fdf4', borderWidth: 1.5, borderColor: '#86efac', flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <Ionicons name="checkmark-circle" size={26} color="#16a34a" />
                    <View style={{ flex: 1 }}>
                      <BaseText style={{ fontSize: 13.5, fontWeight: '800', color: '#166534' }}>🎉 NGÀY CÔNG ĐÃ ĐƯỢC DUYỆT</BaseText>
                      <BaseText style={{ fontSize: 11, color: '#15803d', fontWeight: '600', marginTop: 2 }}>AI đã xác thực đồng phục cả đầu ngày & cuối ngày thành công</BaseText>
                    </View>
                  </View>
                ) : (
                  <View style={{ padding: 14, borderRadius: 14, backgroundColor: '#fffbeb', borderWidth: 1.5, borderColor: '#fde68a', flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <Ionicons name="warning" size={26} color="#d97706" />
                    <View style={{ flex: 1 }}>
                      <BaseText style={{ fontSize: 13.5, fontWeight: '800', color: '#b45309' }}>⚠️ NGÀY CÔNG CHỜ DUYỆT THỦ CÔNG</BaseText>
                      <BaseText style={{ fontSize: 11, color: '#d97706', fontWeight: '600', marginTop: 2 }}>Quản lý / Admin sẽ xem xét và duyệt ngày công cho bạn</BaseText>
                    </View>
                  </View>
                )}

                {/* Detail: Check-in & Check-out AI scan results */}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: todayLog.aiCheckInApproved ? '#f0fdf4' : '#fff7ed', borderWidth: 1, borderColor: todayLog.aiCheckInApproved ? '#86efac' : '#fed7aa', alignItems: 'center' }}>
                    <Ionicons name={todayLog.aiCheckInApproved ? 'checkmark-circle' : 'warning'} size={20} color={todayLog.aiCheckInApproved ? '#16a34a' : '#f97316'} />
                    <BaseText style={{ fontSize: 11, fontWeight: '800', color: todayLog.aiCheckInApproved ? '#166534' : '#c2410c', marginTop: 4, textAlign: 'center' }}>AI Check-in</BaseText>
                    <BaseText style={{ fontSize: 10, color: todayLog.aiCheckInApproved ? '#15803d' : '#ea580c', fontWeight: '600', marginTop: 2, textAlign: 'center' }}>
                      {todayLog.aiCheckInApproved ? `✓ Đạt (${todayLog.aiCheckInConfidence || '--'}%)` : '✗ Chưa đạt'}
                    </BaseText>
                  </View>
                  <View style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: todayLog.aiCheckOutApproved ? '#f0fdf4' : '#fff7ed', borderWidth: 1, borderColor: todayLog.aiCheckOutApproved ? '#86efac' : '#fed7aa', alignItems: 'center' }}>
                    <Ionicons name={todayLog.aiCheckOutApproved ? 'checkmark-circle' : 'warning'} size={20} color={todayLog.aiCheckOutApproved ? '#16a34a' : '#f97316'} />
                    <BaseText style={{ fontSize: 11, fontWeight: '800', color: todayLog.aiCheckOutApproved ? '#166534' : '#c2410c', marginTop: 4, textAlign: 'center' }}>AI Check-out</BaseText>
                    <BaseText style={{ fontSize: 10, color: todayLog.aiCheckOutApproved ? '#15803d' : '#ea580c', fontWeight: '600', marginTop: 2, textAlign: 'center' }}>
                      {todayLog.aiCheckOutApproved ? `✓ Đạt (${todayLog.aiCheckOutConfidence || '--'}%)` : '✗ Chưa đạt'}
                    </BaseText>
                  </View>
                </View>
              </View>
            ) : null}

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

              {/* Step 3: Báo cáo giữa ngày */}
              <View style={S.timelineStep}>
                <View style={S.timelineIndicator}>
                  <Ionicons
                    name={todayMidDayReport ? "checkmark-circle" : "time-outline"}
                    size={20}
                    color={todayMidDayReport ? colors.primary : "#cbd5e1"}
                  />
                  <View style={[S.timelineLine, { backgroundColor: todayMidDayReport ? colors.primary : "#cbd5e1" }]} />
                </View>
                <View style={S.timelineContent}>
                  <BaseText style={[S.stepTitle, !todayMidDayReport && { color: '#64748b' }]}>Báo cáo giữa ngày</BaseText>
                  <BaseText style={[S.stepTime, !todayMidDayReport && { color: '#94a3b8' }]}>
                    {todayMidDayReport?.submittedAt ? getFormattedTime(todayMidDayReport.submittedAt) : 'Chưa báo cáo'}
                  </BaseText>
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
                      <BaseText style={{ fontSize: 12, color: '#334155' }}>• Doanh số đạt: <BaseText style={{ fontWeight: '700' }}>{formatVND(todayMidDayReport.salesActual !== undefined && todayMidDayReport.salesActual !== null ? todayMidDayReport.salesActual : 0)}</BaseText></BaseText>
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

            {/* Step 3: Báo cáo giữa ngày */}
            <View style={S.timelineStep}>
              <View style={S.timelineIndicator}>
                <Ionicons
                  name={todayMidDayReport ? "checkmark-circle" : "time-outline"}
                  size={20}
                  color={todayMidDayReport ? colors.primary : "#cbd5e1"}
                />
                <View style={[S.timelineLine, { backgroundColor: todayMidDayReport ? colors.primary : "#cbd5e1" }]} />
              </View>
              <View style={S.timelineContent}>
                <BaseText style={[S.stepTitle, !todayMidDayReport && { color: '#64748b' }]}>Báo cáo giữa ngày</BaseText>
                <BaseText style={[S.stepTime, !todayMidDayReport && { color: '#94a3b8' }]}>
                  {todayMidDayReport?.submittedAt ? getFormattedTime(todayMidDayReport.submittedAt) : 'Chưa báo cáo'}
                </BaseText>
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



          {/* ════ CONDITIONAL SECTIONS ════ */}

          {!isMidDaySubmitted && !isTimeForMidDay ? (
            /* ──────────────────────────────────────────────────────
               SCREEN 7: Trước giờ báo cáo giữa ngày (KHÓA TRƯỚC 11:00 AM)
               Hiển thị đồng hồ Lottie + nút CHƯA ĐẾN GIỜ (disabled)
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
                <BaseText style={[S.actionBtnText, { color: '#94a3b8', fontWeight: '700' }]}>CHƯA ĐẾN GIỜ (MỞ LÚC 11:00 AM)</BaseText>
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
                {/* Cảnh báo màu đỏ từ 17h30 nếu chưa gửi báo cáo cuối ngày */}
                {isAfterEodWarning && !todayEndDayReport && (
                  <View style={S.eodWarningBanner}>
                    <Ionicons name="warning" size={24} color="#dc2626" />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <BaseText style={S.eodWarningTitle}>17:30 PM - CẢNH BÁO BÁO CÁO CUỐI NGÀY</BaseText>
                      <BaseText style={S.eodWarningBody}>
                        Bạn chưa gửi báo cáo cuối ngày!{'\n'}Vui lòng hoàn thành báo cáo trước 18:30.
                      </BaseText>
                    </View>
                  </View>
                )}

                {!isMidDaySubmitted && (
                  <TouchableOpacity
                    style={[S.actionBtn, { backgroundColor: '#0284c7', marginTop: 16 }]}
                    onPress={() => setShowMidDayForm(true)}
                    activeOpacity={0.8}
                  >
                    <BaseText style={S.actionBtnText}>BÁO CÁO GIỮA NGÀY</BaseText>
                  </TouchableOpacity>
                )}

                {/* Nút BÁO CÁO CUỐI NGÀY */}
                <TouchableOpacity
                  style={[
                    S.actionBtn,
                    {
                      backgroundColor: isAfterEodDeadline ? '#e2e8f0' : colors.primary,
                      marginTop: isMidDaySubmitted ? (isAfterEodWarning ? 16 : 24) : 12,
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

  roleSelectorRow: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
    gap: 4,
  },
  roleTabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  roleTabText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748b',
  },

  /* ─── Premium Form Card Styles ─── */
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 20,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 12,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  cardHeaderIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: 0.5,
  },
  fieldItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    gap: 6,
  },
  fieldLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    flexShrink: 1,
    paddingRight: 2,
  },
  fieldIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  fieldLabelText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
    flexShrink: 1,
    lineHeight: 17,
  },
  fieldSubNote: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '500',
    marginTop: 1,
  },
  modernInput: {
    width: 110,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 8,
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'right',
    flexShrink: 0,
  },
  modernInputText: {
    width: 110,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 8,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0f172a',
    textAlign: 'right',
    flexShrink: 0,
  },
  currencyInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 115,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 6,
    flexShrink: 0,
  },
  currencyInputText: {
    flex: 1,
    height: '100%',
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'right',
    paddingVertical: 0,
  },
  currencySuffix: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
    marginLeft: 2,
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
