import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
  Alert,
  Image,
  Modal,
  Animated,
  Easing,
  Pressable,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BaseText from '../../components/ui/BaseText';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../hooks/useAuth';
import { getRoleLabel } from '../../utils/roleHelper';
import api from '../../services/api';
import { API_URL } from '../../src/config/env';
import { startLiveTracking, stopLiveTracking } from '../../services/locationTracking';
import NoPermissionGuard from '../../components/ui/NoPermissionGuard';
import { useAppPermissions } from '../../hooks/useAppPermissions';

let Location: typeof import('expo-location') | null = null;
try { Location = require('expo-location'); } catch { /* no native yet */ }

const getImageUrl = (imagePath: string) => {
  if (!imagePath) return '';
  if (imagePath.startsWith('http') || imagePath.startsWith('https') || imagePath.startsWith('data:')) {
    return imagePath;
  }
  const cleanBase = API_URL.replace(/\/api\/?$/, '');
  const path = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  return `${cleanBase}${path}`;
};

const pad2 = (n: number) => String(n).padStart(2, '0');
const { width: SW } = Dimensions.get('window');

// ─── Brand palette (enterprise HRM green) ─────────────────────────────────
const BRAND = {
  primary: '#0F5D2A',
  primaryDeep: '#084A20',
  primarySoft: '#126B32',
  primarySurface: '#EAF5EE',
  primarySurfaceAlt: '#D8EBDD',
  bg: '#F7F9F8',
  surface: '#FFFFFF',
  border: '#DDE7E0',
  borderSoft: '#E8EFEA',
  textPrimary: '#142018',
  textSecondary: '#66756B',
  textTertiary: '#9BA8A1',
  success: '#0F5D2A',
  warning: '#B7791F',
  danger: '#B43A3A',
  successSurface: '#EAF5EE',
  warningSurface: '#FDF6E3',
  dangerSurface: '#FBECEC',
};

export default function AttendanceScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { hasPermission, loadingPermissions } = useAppPermissions();
  const primary = BRAND.primary;

  // ── Live clock ──────────────────────────────────────────────────────────
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // ── GPS ─────────────────────────────────────────────────────────────────
  const [gpsText, setGpsText] = useState('Đang xác định vị trí…');
  const [gpsCoords, setGpsCoords] = useState('');
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState(true);

  const fetchLocation = useCallback(async () => {
    if (!Location) { setGpsText('GPS chưa khả dụng'); setGpsLoading(false); return; }
    setGpsLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setGpsText('Chưa cấp quyền vị trí'); setGpsLoading(false); return; }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude, accuracy } = loc.coords;
      setGpsAccuracy(accuracy);
      setGpsCoords(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
      try {
        const [geo] = await Location.reverseGeocodeAsync({ latitude, longitude });
        if (geo) {
          const detail = geo.street || geo.name || '';
          const district = geo.district || geo.subregion || '';
          const city = geo.city || geo.region || '';
          const parts = [detail, district, city].filter(Boolean);
          setGpsText(parts.join(', ') || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        }
      } catch { setGpsText(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`); }
    } catch { setGpsText('Không lấy được vị trí'); }
    finally { setGpsLoading(false); }
  }, []);

  useEffect(() => { fetchLocation(); }, []);

  // ── Photo proof ─────────────────────────────────────────────────────────
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isPreviewVisible, setIsPreviewVisible] = useState(false);
  const [aiScanning, setAiScanning] = useState(false);
  const [aiResult, setAiResult] = useState<any>(null);

  const laserAnim = useRef(new Animated.Value(0)).current;
  const shutterAnim = useRef(new Animated.Value(0)).current;
  const imageScaleAnim = useRef(new Animated.Value(1)).current;

  const triggerShutterEffect = () => {
    shutterAnim.setValue(1);
    imageScaleAnim.setValue(0.92);
    Animated.parallel([
      Animated.timing(shutterAnim, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }),
      Animated.spring(imageScaleAnim, {
        toValue: 1,
        friction: 5,
        tension: 90,
        useNativeDriver: true,
      }),
    ]).start();
  };

  useEffect(() => {
    if (aiScanning) {
      laserAnim.setValue(0);
      const anim = Animated.loop(
        Animated.sequence([
          Animated.timing(laserAnim, {
            toValue: 1,
            duration: 1200,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
          Animated.timing(laserAnim, {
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
      laserAnim.setValue(0);
    }
  }, [aiScanning]);

  const handleCapturePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Quyền máy ảnh', 'Cần quyền camera để chụp ảnh xác minh.');
        return;
      }
      setIsCapturing(true);
      setCapturedPhoto(null);
      setAiResult(null);
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: false, quality: 0.4, base64: true,
      });
      if (!result.canceled && result.assets?.[0]?.base64) {
        const photoBase64 = `data:image/jpeg;base64,${result.assets[0].base64}`;
        setCapturedPhoto(photoBase64);
        triggerShutterEffect();
        setAiScanning(true);
        setAiResult(null);

        const startTime = Date.now();
        try {
          const aiRes = await api.post('/timekeeping/detect-uniform', { image: photoBase64 }, { timeout: 45000 });
          const elapsed = Date.now() - startTime;
          if (elapsed < 1800) {
            await new Promise((resolve) => setTimeout(resolve, 1800 - elapsed));
          }
          if (aiRes.data?.status === 'success') {
            setAiResult(aiRes.data.data);
            if (aiRes.data.data?.hasUniform) {
              Toast.show({
                type: 'success',
                text1: '✅ AI YOLO: Đã xác thực đồng phục!',
                text2: `Phát hiện logo TH79 (${aiRes.data.data.confidence}%). Ngày công sẽ được duyệt sau khi Check-out.`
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
          console.log('AI detect uniform error:', aiErr);
        } finally {
          setAiScanning(false);
        }
      }
    } catch { Alert.alert('Lỗi', 'Không thể mở máy ảnh.'); }
    finally { setIsCapturing(false); }
  };

  const handleImagePress = () => {
    const hasImg = capturedPhoto || (hasIn && todayLog?.checkInImage);
    if (!hasImg) { handleCapturePhoto(); return; }
    if (hasIn) setIsPreviewVisible(true);
    else Alert.alert('Ảnh xác minh', 'Chọn hành động', [
      { text: 'Xem phóng to', onPress: () => setIsPreviewVisible(true) },
      { text: 'Chụp lại', onPress: handleCapturePhoto },
      { text: 'Hủy', style: 'cancel' }
    ]);
  };

  // ── Today log ───────────────────────────────────────────────────────────
  const [todayLog, setTodayLog] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchToday = async () => {
    try {
      const res = await api.get('/timekeeping/my-status');
      if (res.data?.status === 'success') {
        const log = res.data.data;
        setTodayLog(log);
        const userId = user?.id;
        if (log?.checkInTime && !log?.checkOutTime && userId) startLiveTracking(userId);
      }
    } catch { /* silent */ }
  };

  useEffect(() => { fetchToday(); }, []);

  const refreshAnim = useRef(new Animated.Value(0)).current;
  const onRefresh = async () => {
    setRefreshing(true);
    Animated.timing(refreshAnim, { toValue: 1, duration: 600, easing: Easing.out(Easing.ease), useNativeDriver: true }).start();
    await Promise.all([fetchToday(), fetchLocation()]);
    setRefreshing(false);
    setTimeout(() => refreshAnim.setValue(0), 600);
  };

  const refreshRotation = refreshAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  // ── Derived ─────────────────────────────────────────────────────────────
  const hasIn = !!todayLog?.checkInTime;
  const hasOut = !!todayLog?.checkOutTime;
  const working = hasIn && !hasOut;
  const done = hasIn && hasOut;

  const [durStr, setDurStr] = useState('');
  useEffect(() => {
    if (!working || !todayLog?.checkInTime) { setDurStr(''); return; }
    const calc = () => {
      try {
        const [h, m] = todayLog.checkInTime.split(':').map(Number);
        const diff = Math.max(0, Date.now() - new Date().setHours(h, m, 0, 0));
        const hh = Math.floor(diff / 3600000);
        const mm = Math.floor((diff % 3600000) / 60000);
        const ss = Math.floor((diff % 60000) / 1000);
        setDurStr(`${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`);
      } catch { setDurStr(''); }
    };
    calc(); const id = setInterval(calc, 1000); return () => clearInterval(id);
  }, [working, todayLog?.checkInTime]);

  const clockStr = `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
  const weekDay = now.toLocaleDateString('vi-VN', { weekday: 'long' });
  const dateStr2 = now.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

  // ── GPS quality badge ───────────────────────────────────────────────────
  const accLabel = gpsCoords ? 'GPS tốt' : 'Đang vị trí…';
  const accColor = gpsCoords ? BRAND.success : BRAND.textTertiary;
  const accSurface = gpsCoords ? BRAND.successSurface : BRAND.primarySurface;

  // ── Shift progress ──────────────────────────────────────────────────────
  const SHIFT_START = 8 * 60;
  const SHIFT_END = 17.5 * 60;
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  const shiftProgress = working ? Math.min(1, Math.max(0, (minutesNow - SHIFT_START) / (SHIFT_END - SHIFT_START))) : done ? 1 : 0;

  // ═════════════════════════════════════════════════════════════════════════
  // ATTENDANCE BUTTON ANIMATIONS — premium interactive state
  // ═════════════════════════════════════════════════════════════════════════
  const pressAnim = useRef(new Animated.Value(1)).current;        // press scale
  const pulseAnim = useRef(new Animated.Value(0)).current;        // soft pulse
  const sweepAnim = useRef(new Animated.Value(0)).current;        // progress sweep
  const ringExpandAnim = useRef(new Animated.Value(0)).current;   // expanding ring
  const spinAnim = useRef(new Animated.Value(0)).current;          // loading spin
  const successAnim = useRef(new Animated.Value(0)).current;      // success pop
  const fpScale = useRef(new Animated.Value(1)).current;          // fingerprint breathing

  useEffect(() => {
    pressAnim.setValue(1);
    pulseAnim.setValue(0);
    sweepAnim.setValue(0);
    ringExpandAnim.setValue(0);
    spinAnim.setValue(0);
    successAnim.setValue(0);
    fpScale.setValue(1);

    if (done) return;

    // Idle pulse for outer ring
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );

    // Progress sweep (conic-style rotation)
    const sweep = Animated.loop(
      Animated.timing(sweepAnim, { toValue: 1, duration: 3000, easing: Easing.linear, useNativeDriver: true })
    );

    // Expanding ring radar
    const ring = Animated.loop(
      Animated.sequence([
        Animated.timing(ringExpandAnim, { toValue: 1, duration: 2200, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        Animated.timing(ringExpandAnim, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );

    // Fingerprint gentle breathing
    const fp = Animated.loop(
      Animated.sequence([
        Animated.timing(fpScale, { toValue: 1.08, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(fpScale, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );

    pulse.start();
    sweep.start();
    ring.start();
    fp.start();

    return () => { pulse.stop(); sweep.stop(); ring.stop(); fp.stop(); };
  }, [working, done]);

  const pulseScale = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const pulseOpacity = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });
  const sweepRotate = sweepAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const ringScale = ringExpandAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] });
  const ringOpacity = ringExpandAnim.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.45, 0.18, 0] });

  const onBtnPressIn = () => {
    Animated.spring(pressAnim, { toValue: 0.94, useNativeDriver: true, friction: 5, tension: 100 }).start();
  };
  const onBtnPressOut = () => {
    Animated.spring(pressAnim, { toValue: 1, friction: 3, tension: 50, useNativeDriver: true }).start();
  };

  // ── GPS flow modal ──────────────────────────────────────────────────────
  const [isGpsModalVisible, setIsGpsModalVisible] = useState(false);
  const [gpsProgress, setGpsProgress] = useState(0);

  const runGpsFlow = async (type: 'in' | 'out') => {
    setIsGpsModalVisible(true); setGpsProgress(10);
    try {
      if (!Location) throw new Error('GPS không khả dụng');
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Chưa cấp quyền vị trí');
      setGpsProgress(40);
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = loc.coords;
      const coordsStr = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      setGpsProgress(70);
      let addr = coordsStr;
      try {
        const [geo] = await Location.reverseGeocodeAsync({ latitude, longitude });
        if (geo) {
          const p = [geo.street || geo.name, geo.district || geo.subregion, geo.city || geo.region].filter(Boolean);
          if (p.length) addr = p.join(', ');
        }
      } catch { /* */ }
      setGpsProgress(90);
      const endpoint = type === 'in' ? '/timekeeping/mobile-checkin' : '/timekeeping/mobile-checkout';
      const res = await api.post(
        endpoint,
        {
          gpsCoords: coordsStr,
          gpsAddress: addr,
          image: capturedPhoto,
          notes: type === 'in' ? 'Chấm công Mobile GPS' : 'Chấm công ra Mobile GPS',
        },
        { timeout: 60000 }
      );
      setGpsProgress(100);
      setTimeout(async () => {
        setIsGpsModalVisible(false);
        if (res.data?.status === 'success') {
          Toast.show({ type: 'success', text1: type === 'in' ? 'CHECK-IN THÀNH CÔNG!' : 'CHECK-OUT THÀNH CÔNG!' });
          setCapturedPhoto(null);
          await fetchToday();
          const uid = user?.id;
          if (uid) type === 'in' ? startLiveTracking(uid) : stopLiveTracking(uid);
        } else {
          Toast.show({ type: 'error', text1: 'Lỗi', text2: res.data?.message });
        }
      }, 400);
    } catch (e: any) {
      setIsGpsModalVisible(false);
      // Double check if backend actually recorded checkin/checkout despite client-side network drop or timeout
      try {
        const checkStatusRes = await api.get('/timekeeping/my-status', { timeout: 15000 });
        const latestStatus = checkStatusRes.data?.data;
        if (latestStatus) {
          setTodayLog(latestStatus);
          const savedIn = type === 'in' && latestStatus?.checkInTime;
          const savedOut = type === 'out' && latestStatus?.checkOutTime;
          if (savedIn || savedOut) {
            Toast.show({
              type: 'success',
              text1: type === 'in' ? 'CHECK-IN THÀNH CÔNG!' : 'CHECK-OUT THÀNH CÔNG!',
              text2: 'Máy chủ đã ghi nhận dữ liệu chấm công thành công.',
            });
            setCapturedPhoto(null);
            const uid = user?.id;
            if (uid) type === 'in' ? startLiveTracking(uid) : stopLiveTracking(uid);
            return;
          }
        }
      } catch { /* Ignore status recheck errors */ }

      Alert.alert('Lỗi', e?.response?.data?.message || e.message || 'Không kết nối được server.');
    }
  };

  const handleCheckIn = () => {
    if (!capturedPhoto) { Alert.alert('Thiếu ảnh', 'Vui lòng chụp ảnh đồng phục vào ca trước khi chấm công!'); return; }
    if (aiScanning) { Alert.alert('Đang AI quét ảnh', 'Vui lòng chờ AI nhận diện xong đồng phục!'); return; }
    runGpsFlow('in');
  };

  const handleCheckOut = () => {
    if (!capturedPhoto) { Alert.alert('Thiếu ảnh ra ca', 'Vui lòng chụp ảnh đồng phục ra ca trước khi điểm danh ra!'); return; }
    if (aiScanning) { Alert.alert('Đang AI quét ảnh', 'Vui lòng chờ AI nhận diện xong đồng phục!'); return; }
    Alert.alert('Xác nhận Check-out', 'Kết thúc ca làm việc hôm nay?', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Xác nhận', style: 'destructive', onPress: () => runGpsFlow('out') }
    ]);
  };

  // ── Permission ──────────────────────────────────────────────────────────
  if (!loadingPermissions && !hasPermission('attendance:view')) {
    return <NoPermissionGuard title="Chấm công & Ca làm" message="Tài khoản của bạn không được cấp quyền xem dữ liệu chấm công." />;
  }

  // ── Button labels & states ──────────────────────────────────────────────
  const hasPhoto = !!capturedPhoto || (hasIn && !!todayLog?.checkInImage);
  const btnState = done ? 'done' : working ? 'working' : 'idle';
  const btnLabel = done
    ? 'ĐÃ HOÀN THÀNH'
    : working
      ? 'ĐÃ VÀO CA'
      : aiScanning
        ? 'ĐANG AI QUÉT...'
        : 'CHẤM CÔNG VÀO';

  const btnSubLabel = done
    ? `Ra: ${todayLog?.checkOutTime || '—'}`
    : working
      ? `Vào lúc: ${todayLog?.checkInTime || '—'}`
      : aiScanning
        ? 'Vui lòng chờ AI nhận diện logo TH79...'
        : 'Nhấn để bắt đầu';

  const btnIconName: keyof typeof Ionicons.glyphMap = done ? 'checkmark-circle' : working ? 'checkmark-circle' : 'finger-print';
  const btnColor = done ? '#86968D' : working ? BRAND.primarySoft : (aiScanning ? '#0284c7' : BRAND.primary);
  const btnDeepColor = done ? '#5F6E66' : working ? BRAND.primary : (aiScanning ? '#0369a1' : BRAND.primaryDeep);
  const onMainPress = (working || done || aiScanning) ? () => { } : handleCheckIn;

  // ── Status badge info ───────────────────────────────────────────────────
  const statusLabel = done ? 'Đã hoàn thành ca' : working ? 'Đang làm việc' : 'Sẵn sàng chấm công';
  const statusIcon: keyof typeof Ionicons.glyphMap = done ? 'checkmark-circle' : working ? 'pulse' : 'time-outline';
  const statusColor = done ? '#1F7A3A' : working ? BRAND.primarySoft : BRAND.primary;
  const statusBg = done ? BRAND.successSurface : working ? BRAND.primarySurfaceAlt : BRAND.primarySurface;

  const avatarUri = getImageUrl((user as any)?.avatarUrl || (user as any)?.avatar);

  return (
    <View style={S.root}>
      {/* ════════════════ HEADER ════════════════ */}
      <View
        style={[
          S.header,
          { paddingTop: Math.max(insets.top, 14), backgroundColor: BRAND.primary },
        ]}
      >
        <View style={S.headerRow}>
          <TouchableOpacity onPress={() => router.replace('/(tabs)/home')} style={S.headerBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="home-outline" size={20} color="#FFFFFF" />
          </TouchableOpacity>

          <View style={{ alignItems: 'center' }}>
            <BaseText style={S.headerTitle}>Chấm công</BaseText>
            <BaseText style={S.headerSubtitle}>Quản lý ca làm việc</BaseText>
          </View>

          <TouchableOpacity onPress={onRefresh} style={S.headerBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Animated.View style={{ transform: [{ rotate: refreshing ? refreshRotation : '0deg' }] }}>
              <Ionicons name="refresh-outline" size={20} color="#FFFFFF" />
            </Animated.View>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[S.body, { paddingBottom: Math.max(insets.bottom, 24) + 24 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BRAND.primary} />}
      >
        {/* ════════════════ EMPLOYEE STATUS CARD ════════════════ */}
        <View style={S.statusCard}>
          <View style={S.statusTop}>
            <View style={S.avatarWrap}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={S.avatar} />
              ) : (
                <View style={S.avatarFallback}>
                  <Ionicons name="person" size={26} color={BRAND.primary} />
                </View>
              )}
              <View style={[S.onlineDot, { backgroundColor: statusColor, borderColor: '#fff' }]} />
            </View>
            <View style={{ flex: 1 }}>
              <BaseText style={S.userName}>{user?.name || 'Khắc Sang'}</BaseText>
              <BaseText style={S.userRole}>{getRoleLabel(user?.role) || 'Nhân viên Sales'}</BaseText>
              <View style={[S.statusPill, { backgroundColor: statusBg }]}>
                <Ionicons name={statusIcon} size={11} color={statusColor} />
                <BaseText style={[S.statusPillText, { color: statusColor }]}>{statusLabel}</BaseText>
              </View>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <BaseText style={S.dateLabel}>{weekDay}</BaseText>
              <BaseText style={S.dateValue}>{dateStr2}</BaseText>
            </View>
          </View>

          {/* Dual AI Approval Banner */}
          {todayLog && (
            <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#e2e8f0' }}>
              {todayLog.approved ? (
                <View style={{ padding: 10, borderRadius: 10, backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#86efac', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="checkmark-circle" size={20} color="#16a34a" />
                  <View style={{ flex: 1 }}>
                    <BaseText style={{ fontSize: 12, fontWeight: '800', color: '#166534' }}>🎉 DUYỆT TỰ ĐỘNG CẢ NGÀY</BaseText>
                    <BaseText style={{ fontSize: 10.5, color: '#15803d', fontWeight: '600', marginTop: 1 }}>Cả Check-in & Check-out đều đạt chuẩn đồng phục AI</BaseText>
                  </View>
                </View>
              ) : todayLog.checkOutTime ? (
                <View style={{ padding: 10, borderRadius: 10, backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="warning" size={20} color="#d97706" />
                  <View style={{ flex: 1 }}>
                    <BaseText style={{ fontSize: 12, fontWeight: '800', color: '#b45309' }}>⚠️ CHỜ QUẢN LÝ DUYỆT CÔNG</BaseText>
                    <BaseText style={{ fontSize: 10.5, color: '#d97706', fontWeight: '600', marginTop: 1 }}>Cần Cả Check-in & Check-out đạt AI (hoặc Quản lý duyệt tay)</BaseText>
                  </View>
                </View>
              ) : (
                <View style={{ padding: 8, borderRadius: 8, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <BaseText style={{ fontSize: 11, color: '#64748b', fontWeight: '600' }}>
                    AI Check-in: {todayLog.aiCheckInApproved ? '🟢 ĐÃ ĐẠT' : '🟠 CHỜ XEM XÉT'}
                  </BaseText>
                  <BaseText style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic' }}>
                    Check-out: Chưa thực hiện
                  </BaseText>
                </View>
              )}
            </View>
          )}
        </View>

        {/* ════════════════ ATTENDANCE CONTROL PANEL ════════════════ */}
        <View style={S.controlPanel}>
          <View style={S.controlHeaderCenter}>
            <BaseText style={S.controlLabel}>Thời gian hiện tại</BaseText>
          </View>

          {/* Big Clock with proper line height & padding to prevent clipping */}
          <View style={S.clockContainer}>
            <BaseText style={S.bigClock}>{clockStr}</BaseText>
          </View>

          {/* ════════════════ ATTENDANCE BUTTON ════════════════ */}
          <View style={S.btnSection}>

            {/* Soft breathing glow behind button */}
            {!done && (
              <Animated.View
                pointerEvents="none"
                style={[S.btnGlow, {
                  backgroundColor: btnColor,
                  transform: [{ scale: pulseScale }],
                  opacity: pulseOpacity,
                }]}
              />
            )}

            {/* Radar expanding pulse */}
            {!done && (
              <Animated.View
                pointerEvents="none"
                style={[S.btnRadar, {
                  borderColor: btnColor,
                  transform: [{ scale: ringScale }],
                  opacity: ringOpacity,
                }]}
              />
            )}

            {/* ── Main Pressable Button ── */}
            <Animated.View style={{ transform: [{ scale: pressAnim }] }}>
              <Pressable
                onPress={onMainPress}
                onPressIn={onBtnPressIn}
                onPressOut={onBtnPressOut}
                disabled={working || done || aiScanning}
                style={({ pressed }) => [
                  S.btnWrap,
                  {
                    backgroundColor: btnColor,
                    shadowColor: btnDeepColor,
                    opacity: pressed ? 0.92 : (aiScanning ? 0.75 : 1),
                  },
                ]}
              >
                {/* Clean Inner Ring */}
                <View style={[S.btnInner, { backgroundColor: btnDeepColor, borderColor: 'rgba(255,255,255,0.22)' }]}>
                  <Animated.View style={{ transform: [{ scale: fpScale }] }}>
                    {aiScanning ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name={btnIconName} size={36} color="#FFFFFF" />
                    )}
                  </Animated.View>
                </View>
              </Pressable>
            </Animated.View>
          </View>

          {/* Labels */}
          <BaseText style={S.btnLabel}>{btnLabel}</BaseText>
          <BaseText style={S.btnSub}>{btnSubLabel}</BaseText>

          {/* Verification chips */}
          {!done && (
            <View style={S.chipRow}>
              <View style={[S.chip, {
                backgroundColor: gpsCoords ? BRAND.successSurface : BRAND.primarySurface,
                borderWidth: 1,
                borderColor: gpsCoords ? '#BBF7D0' : BRAND.border,
              }]}>
                <Ionicons
                  name={gpsCoords ? 'checkmark-circle' : 'radio-outline'}
                  size={12}
                  color={gpsCoords ? BRAND.success : BRAND.primary}
                />
                <BaseText style={[S.chipText, { color: gpsCoords ? BRAND.success : BRAND.primary }]}>
                  {gpsCoords ? 'GPS ✓' : 'GPS…'}
                </BaseText>
              </View>
              <View style={[S.chip, {
                backgroundColor: aiScanning ? '#E0F2FE' : (hasPhoto ? BRAND.successSurface : '#FDF6E3'),
                borderWidth: 1,
                borderColor: aiScanning ? '#38BDF8' : (hasPhoto ? '#BBF7D0' : '#F6E05E'),
              }]}>
                <Ionicons
                  name={aiScanning ? 'sync' : (hasPhoto ? 'checkmark-circle' : 'camera-outline')}
                  size={12}
                  color={aiScanning ? '#0284C7' : (hasPhoto ? BRAND.success : BRAND.warning)}
                />
                <BaseText style={[S.chipText, { color: aiScanning ? '#0284C7' : (hasPhoto ? BRAND.success : BRAND.warning) }]}>
                  {aiScanning ? 'AI Quét…' : (hasPhoto ? 'Ảnh ✓' : 'Thiếu ảnh')}
                </BaseText>
              </View>
            </View>
          )}
        </View>


        {/* ════════════════ LOCATION VERIFICATION CARD ════════════════ */}
        <View style={S.section}>
          <View style={S.sectionHeader}>
            <View style={S.sectionTitleRow}>
              <View style={[S.sectionIconWrap, { backgroundColor: BRAND.primarySurface }]}>
                <Ionicons name="location" size={14} color={BRAND.primary} />
              </View>
              <BaseText style={S.sectionTitle}>Vị trí hiện tại</BaseText>
            </View>
            <TouchableOpacity
              style={S.mapBtn}
              onPress={() => {
                if (gpsCoords) {
                  const [la, lo] = gpsCoords.split(',');
                  if (la && lo) {
                    Linking.openURL(`https://www.google.com/maps?q=${la.trim()},${lo.trim()}`);
                  }
                } else {
                  Toast.show({ type: 'info', text1: 'Đang lấy vị trí GPS…' });
                }
              }}
              activeOpacity={0.75}
            >
              <Ionicons name="map-outline" size={13} color={BRAND.primary} />
              <BaseText style={S.mapBtnText}>Mở Bản đồ</BaseText>
            </TouchableOpacity>
          </View>

          <View style={S.gpsRow}>
            <View style={{ flex: 1 }}>
              <BaseText style={S.gpsAddress} numberOfLines={2}>
                {gpsText}
              </BaseText>
              {gpsCoords ? (
                <BaseText style={S.gpsCoords} numberOfLines={1}>
                  {gpsCoords}
                </BaseText>
              ) : null}
              <View style={S.gpsMetaRow}>
                <View style={S.gpsMetaItem}>
                  <Ionicons name="radio-outline" size={11} color={BRAND.textTertiary} />
                  <BaseText style={S.gpsMetaText}>
                    {gpsAccuracy != null ? `±${Math.round(gpsAccuracy)} m` : 'Đang đo…'}
                  </BaseText>
                </View>
                <View style={S.gpsMetaItem}>
                  <Ionicons name="globe-outline" size={11} color={BRAND.textTertiary} />
                  <BaseText style={S.gpsMetaText}>GPS · Wi-Fi</BaseText>
                </View>
              </View>
            </View>
            {gpsLoading ? (
              <View style={S.gpsSpinner}>
                <ActivityIndicator size="small" color={BRAND.primary} />
              </View>
            ) : (
              <View style={[S.gpsQualityRing, { borderColor: accColor }]}>
                <Ionicons name="navigate" size={16} color={accColor} />
              </View>
            )}
          </View>
        </View>

        {/* ════════════════ CAMERA VERIFICATION ════════════════ */}
        <View style={S.section}>
          <View style={S.sectionHeader}>
            <View style={S.sectionTitleRow}>
              <View style={[S.sectionIconWrap, { backgroundColor: BRAND.primarySurface }]}>
                <Ionicons name="camera" size={14} color={BRAND.primary} />
              </View>
              <BaseText style={S.sectionTitle}>Ảnh chụp mặc đồng phục</BaseText>
              <View style={S.requiredBadge}>
                <BaseText style={S.requiredText}>Bắt buộc</BaseText>
              </View>
            </View>
          </View>

          {capturedPhoto || (hasIn && todayLog?.checkInImage) ? (
            // ── Captured state ──
            <View style={{ width: '100%', borderRadius: 16, backgroundColor: '#090d16', padding: 10, borderWidth: 1.5, borderColor: aiResult?.hasUniform ? '#10b981' : (aiScanning ? '#0284c7' : '#f97316'), overflow: 'hidden' }}>
              <Animated.View style={{ width: '100%', height: 180, borderRadius: 12, overflow: 'hidden', position: 'relative', transform: [{ scale: imageScaleAnim }] }}>
                <TouchableOpacity onPress={() => setIsPreviewVisible(true)} activeOpacity={0.9} style={{ width: '100%', height: '100%' }}>
                  <Image
                    source={{ uri: capturedPhoto || getImageUrl(todayLog.checkInImage) }}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode="cover"
                  />

                  {/* Camera Shutter Flash Overlay */}
                  <Animated.View
                    pointerEvents="none"
                    style={{
                      ...StyleSheet.absoluteFillObject,
                      backgroundColor: '#FFFFFF',
                      opacity: shutterAnim,
                      zIndex: 25,
                    }}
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
                      opacity: aiScanning ? 1 : 0,
                      transform: [{
                        translateY: laserAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, 175],
                        })
                      }]
                    }}
                  />
                </TouchableOpacity>
              </Animated.View>

              {/* Dynamic AI Status Banner */}
              {aiScanning ? (
                <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: 'rgba(15, 23, 42, 0.95)', borderWidth: 1, borderColor: '#38bdf8', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator size="small" color="#38bdf8" />
                  <BaseText style={{ fontSize: 12, fontWeight: '700', color: '#38bdf8', flex: 1 }}>
                    AI YOLO: Đang quét phân tích logo đồng phục TH79...
                  </BaseText>
                </View>
              ) : aiResult ? (
                aiResult.hasUniform ? (
                  <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: '#064e3b', borderWidth: 1, borderColor: '#34d399', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name="checkmark-circle" size={18} color="#34d399" />
                    <BaseText style={{ fontSize: 12, fontWeight: '700', color: '#ecfdf5', flex: 1 }}>
                      🟢  AI YOLO: ĐÃ XÁC THỰC ĐỒNG PHỤC ({aiResult.confidence}%)
                    </BaseText>
                  </View>
                ) : (
                  <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: '#7c2d12', borderWidth: 1, borderColor: '#fb923c', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name="warning" size={18} color="#fdba74" />
                    <BaseText style={{ fontSize: 12, fontWeight: '700', color: '#fff7ed', flex: 1 }}>
                      ⚠️  AI YOLO: Chưa nhận diện được logo. Đừng lo, Admin sẽ kiểm tra & duyệt cho bạn!
                    </BaseText>
                  </View>
                )
              ) : null}

              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1, paddingRight: 8 }}>
                  <Ionicons name="expand-outline" size={12} color="#94a3b8" />
                  <BaseText style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic' }}>
                    Nhấn vào ảnh để xem to rõ hơn
                  </BaseText>
                </View>

                <TouchableOpacity
                  style={[
                    S.cameraRetake,
                    { marginTop: 0, opacity: (isCapturing || aiScanning) ? 0.7 : 1 }
                  ]}
                  onPress={handleCapturePhoto}
                  activeOpacity={0.8}
                  disabled={isCapturing || aiScanning}
                >
                  {isCapturing || aiScanning ? (
                    <ActivityIndicator size="small" color={BRAND.primary} style={{ marginRight: 4 }} />
                  ) : (
                    <Ionicons name="refresh" size={12} color={BRAND.primary} />
                  )}
                  <BaseText style={S.cameraRetakeText}>
                    {isCapturing ? 'Đang mở camera...' : aiScanning ? 'Đang quét AI...' : 'Chụp lại'}
                  </BaseText>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            // ── Empty state ──
            <TouchableOpacity
              style={S.cameraEmpty}
              onPress={handleCapturePhoto}
              activeOpacity={0.85}
              disabled={isCapturing}
            >
              <View style={S.cameraIconCircle}>
                {isCapturing ? (
                  <ActivityIndicator size="small" color={BRAND.primary} />
                ) : (
                  <Ionicons name="camera-outline" size={26} color={BRAND.primary} />
                )}
              </View>
              <BaseText style={S.cameraEmptyTitle}>Chụp ảnh đồng phục vào ca</BaseText>
              <BaseText style={S.cameraEmptyDesc}>
                Ảnh dùng để xác minh vị trí chấm công và lưu làm minh chứng.
              </BaseText>
              <View style={S.cameraEmptyBtn}>
                <Ionicons name="camera" size={14} color="#FFFFFF" />
                <BaseText style={S.cameraEmptyBtnText}>Mở máy ảnh</BaseText>
              </View>
            </TouchableOpacity>
          )}
        </View>



        {/* ════════════════ BOTTOM CTA ════════════════ */}
        {(working || done) && (
          <TouchableOpacity
            style={[S.cta, { backgroundColor: done ? '#5F6E66' : BRAND.primary }]}
            onPress={() => router.push('/daily-plan')}
            activeOpacity={0.85}
          >
            <Ionicons name="document-text-outline" size={16} color="#FFFFFF" />
            <BaseText style={S.ctaText}>
              {done ? 'XEM TỔNG KẾT NGÀY' : 'KẾ HOẠCH ĐẦU NGÀY'}
            </BaseText>
            <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
          </TouchableOpacity>
        )}
      </ScrollView>

      {/* ════════ GPS MODAL ════════ */}
      <Modal visible={isGpsModalVisible} transparent animationType="fade">
        <View style={S.modalOverlay}>
          <View style={S.modalCard}>
            <View style={[S.modalIconWrap, { backgroundColor: BRAND.primary }]}>
              <Ionicons name="location" size={28} color="#FFFFFF" />
            </View>
            <BaseText style={S.modalTitle}>Đang xác thực vị trí…</BaseText>
            <BaseText style={S.modalSub}>Vui lòng đứng yên trong giây lát</BaseText>
            <View style={S.modalProgressBg}>
              <View style={[S.modalProgressFill, { width: `${gpsProgress}%`, backgroundColor: BRAND.primary }]} />
            </View>
            <View style={S.modalProgressRow}>
              <BaseText style={S.modalProgressLabel}>Đang xác minh GPS</BaseText>
              <BaseText style={[S.modalProgressPct, { color: BRAND.primary }]}>{gpsProgress}%</BaseText>
            </View>
          </View>
        </View>
      </Modal>

      {/* ════════ IMAGE PREVIEW ════════ */}
      <Modal visible={isPreviewVisible} transparent animationType="fade">
        <TouchableOpacity style={S.previewOverlay} activeOpacity={1} onPress={() => setIsPreviewVisible(false)}>
          <View style={S.previewHeader}>
            <TouchableOpacity style={S.previewClose} onPress={() => setIsPreviewVisible(false)}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          {(capturedPhoto || getImageUrl(todayLog?.checkInImage || '')) ? (
            <Image
              source={{ uri: capturedPhoto || getImageUrl(todayLog?.checkInImage) }}
              style={S.previewImage}
              resizeMode="contain"
            />
          ) : null}
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: BRAND.bg },

  /* ─── HEADER ─── */
  header: {
    paddingHorizontal: 18,
    paddingBottom: 16,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    shadowColor: BRAND.primaryDeep,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 6,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { fontSize: 16.5, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.2 },
  headerSubtitle: { fontSize: 10.5, color: 'rgba(255,255,255,0.7)', fontWeight: '600', marginTop: 2 },

  /* ─── BODY ─── */
  body: { paddingHorizontal: 16, paddingTop: 16 },

  /* ─── EMPLOYEE STATUS CARD ─── */
  statusCard: {
    backgroundColor: BRAND.surface,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: BRAND.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  statusTop: { flexDirection: 'row', alignItems: 'center' },
  avatarWrap: { position: 'relative', marginRight: 12 },
  avatar: { width: 48, height: 48, borderRadius: 14, backgroundColor: BRAND.primarySurface },
  avatarFallback: {
    width: 48, height: 48, borderRadius: 14,
    backgroundColor: BRAND.primarySurface,
    alignItems: 'center', justifyContent: 'center',
  },
  onlineDot: {
    position: 'absolute', bottom: -2, right: -2,
    width: 14, height: 14, borderRadius: 7,
    borderWidth: 2,
  },
  userName: { fontSize: 15.5, fontWeight: '800', color: BRAND.textPrimary, marginBottom: 1 },
  userRole: { fontSize: 11.5, color: BRAND.textSecondary, fontWeight: '600', marginBottom: 6 },
  statusPill: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 10,
    gap: 4,
    alignSelf: 'flex-start',
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusPillText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.2 },
  dateLabel: { fontSize: 10.5, fontWeight: '800', color: BRAND.textTertiary, letterSpacing: 0.3 },
  dateValue: { fontSize: 11.5, fontWeight: '700', color: BRAND.textSecondary, marginTop: 2 },

  /* ─── ATTENDANCE CONTROL PANEL ─── */
  controlPanel: {
    backgroundColor: BRAND.surface,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: BRAND.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
    alignItems: 'center',
  },
  controlHeaderCenter: {
    alignItems: 'center',
    marginBottom: 2,
  },
  controlLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: BRAND.textTertiary,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  clockContainer: {
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 2,
  },
  bigClock: {
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '900',
    color: BRAND.textPrimary,
    letterSpacing: 1.5,
    textAlign: 'center',
  },

  /* ─── ATTENDANCE BUTTON ─── */
  btnSection: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 140,
    width: 140,
    marginVertical: 4,
    position: 'relative',
  },
  btnGlow: {
    position: 'absolute',
    width: 120, height: 120,
    borderRadius: 60,
  },
  btnRadar: {
    position: 'absolute',
    width: 130, height: 130,
    borderRadius: 65,
    borderWidth: 1.5,
  },
  btnWrap: {
    width: 112, height: 112,
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 10,
    overflow: 'hidden',
  },
  btnInner: {
    width: 78, height: 78,
    borderRadius: 39,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  btnLabel: {
    fontSize: 14.5,
    fontWeight: '900',
    color: BRAND.textPrimary,
    letterSpacing: 0.6,
    marginTop: 6,
    textAlign: 'center',
  },
  btnSub: {
    fontSize: 11,
    fontWeight: '600',
    color: BRAND.textSecondary,
    marginTop: 2,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },

  chipRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 10,
    gap: 4,
  },
  chipText: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.2 },

  /* ─── SECTION (GPS / Camera / Timeline) ─── */
  section: {
    backgroundColor: BRAND.surface,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: BRAND.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  sectionIconWrap: {
    width: 28, height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: BRAND.textPrimary,
    letterSpacing: 0.2,
  },
  requiredBadge: {
    backgroundColor: '#FBECEC',
    paddingHorizontal: 7, paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 6,
  },
  requiredText: { fontSize: 9.5, fontWeight: '800', color: BRAND.danger },

  /* ─── GPS Card ─── */
  gpsRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  gpsAddress: { fontSize: 13, fontWeight: '700', color: BRAND.textPrimary, lineHeight: 18, marginBottom: 4 },
  gpsCoords: { fontSize: 11, color: BRAND.textSecondary, fontWeight: '600', marginBottom: 8, fontVariant: ['tabular-nums'] },
  gpsMetaRow: { flexDirection: 'row', gap: 12 },
  gpsMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  gpsMetaText: { fontSize: 10.5, fontWeight: '600', color: BRAND.textTertiary },
  gpsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 8,
    gap: 3,
  },
  gpsBadgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.2 },
  gpsSpinner: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: BRAND.primarySurface,
    alignItems: 'center', justifyContent: 'center',
  },
  gpsQualityRing: {
    width: 36, height: 36, borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
  mapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BRAND.primarySurface,
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: BRAND.border,
    gap: 4,
  },
  mapBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: BRAND.primary,
  },

  /* ─── Camera Card ─── */
  cameraEmpty: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: BRAND.bg,
    borderWidth: 1,
    borderColor: BRAND.border,
    borderStyle: 'dashed',
  },
  cameraIconCircle: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: BRAND.primarySurface,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 10,
  },
  cameraEmptyTitle: { fontSize: 13.5, fontWeight: '800', color: BRAND.textPrimary, marginBottom: 4 },
  cameraEmptyDesc: { fontSize: 11, color: BRAND.textSecondary, fontWeight: '500', textAlign: 'center', lineHeight: 16, marginBottom: 12 },
  cameraEmptyBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: BRAND.primary,
    paddingHorizontal: 16, paddingVertical: 9,
    borderRadius: 12,
    gap: 6,
  },
  cameraEmptyBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },

  cameraCaptured: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cameraThumbWrap: { position: 'relative' },
  cameraThumb: { width: 84, height: 84, borderRadius: 14 },
  cameraVerifiedBadge: {
    position: 'absolute',
    bottom: -4, right: -4,
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: BRAND.success,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#fff',
  },
  cameraCapturedTitle: { fontSize: 13, fontWeight: '800', color: BRAND.textPrimary, marginBottom: 2 },
  cameraCapturedDesc: { fontSize: 10.5, color: BRAND.textSecondary, lineHeight: 14, marginBottom: 8 },
  cameraRetake: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BRAND.primary,
    gap: 4,
    alignSelf: 'flex-start',
  },
  cameraRetakeText: { fontSize: 11, fontWeight: '800', color: BRAND.primary },

  /* ─── Timeline ─── */
  timelineRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  timelineLeft: { alignItems: 'center', marginRight: 12, width: 22 },
  timelineDot: {
    width: 22, height: 22, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center',
  },
  timelineLine: { width: 1.5, height: 22, backgroundColor: BRAND.border, marginTop: 2 },
  timelineLabel: { fontSize: 10.5, fontWeight: '700', color: BRAND.textTertiary, marginBottom: 1 },
  timelineTime: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FBECEC',
    paddingHorizontal: 6, paddingVertical: 2,
    borderRadius: 6,
    gap: 3,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: BRAND.danger },
  liveText: { fontSize: 9, fontWeight: '900', color: BRAND.danger, letterSpacing: 0.5 },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BRAND.primarySurface,
    marginTop: 12,
    paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 12,
    gap: 8,
  },
  totalLabel: { flex: 1, fontSize: 11.5, fontWeight: '700', color: BRAND.textSecondary },
  totalValue: { fontSize: 13, fontWeight: '900', color: BRAND.primary, fontVariant: ['tabular-nums'] },

  /* ─── CTA ─── */
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    gap: 6,
    marginTop: 4,
    shadowColor: BRAND.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  ctaText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900', letterSpacing: 0.5 },

  /* ─── Modal ─── */
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(15, 32, 24, 0.6)',
    justifyContent: 'center', alignItems: 'center',
  },
  modalCard: {
    width: SW * 0.78,
    backgroundColor: BRAND.surface,
    borderRadius: 22, padding: 24,
    alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.2, shadowRadius: 24, elevation: 14,
  },
  modalIconWrap: {
    width: 60, height: 60, borderRadius: 30,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: BRAND.textPrimary, marginBottom: 4 },
  modalSub: { fontSize: 12, color: BRAND.textSecondary, fontWeight: '500', marginBottom: 18 },
  modalProgressBg: {
    width: '100%', height: 6,
    backgroundColor: BRAND.borderSoft,
    borderRadius: 3, overflow: 'hidden',
    marginBottom: 8,
  },
  modalProgressFill: { height: '100%', borderRadius: 3 },
  modalProgressRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%' },
  modalProgressLabel: { fontSize: 11, fontWeight: '600', color: BRAND.textTertiary },
  modalProgressPct: { fontSize: 11.5, fontWeight: '800' },

  /* ─── Preview ─── */
  previewOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.93)', justifyContent: 'center', alignItems: 'center' },
  previewHeader: { position: 'absolute', top: 50, right: 18 },
  previewClose: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center', justifyContent: 'center',
  },
  previewImage: { width: SW, height: SW * 1.2, maxHeight: '75%' },
});