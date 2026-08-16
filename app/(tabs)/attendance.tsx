import React, { useState, useEffect, useCallback } from 'react';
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

// Dynamic import – works even before native rebuild
let Location: typeof import('expo-location') | null = null;
try { Location = require('expo-location'); } catch { /* no native yet */ }

const getImageUrl = (imagePath: string) => {
  if (!imagePath) return '';
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://') || imagePath.startsWith('data:')) {
    return imagePath;
  }
  const cleanBase = API_URL.replace(/\/api\/?$/, '');
  const path = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  return `${cleanBase}${path}`;
};

const pad2 = (n: number) => String(n).padStart(2, '0');

const { width } = Dimensions.get('window');

import NoPermissionGuard from '../../components/ui/NoPermissionGuard';
import { useAppPermissions } from '../../hooks/useAppPermissions';

export default function AttendanceScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { hasPermission, loadingPermissions } = useAppPermissions();


  /* ─── Clock ─── */
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  /* ─── GPS & Proof Photo ─── */
  const [gpsText, setGpsText] = useState('Đang xác định vị trí...');
  const [gpsCoords, setGpsCoords] = useState('');
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isPreviewVisible, setIsPreviewVisible] = useState(false);
  const [isGpsModalVisible, setIsGpsModalVisible] = useState(false);
  const [gpsProgress, setGpsProgress] = useState(0);

  const fetchLocation = useCallback(async () => {
    if (!Location) { setGpsText('GPS chưa khả dụng (cần rebuild)'); return; }
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setGpsText('Chưa cấp quyền GPS'); return; }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = loc.coords;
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
    } catch { setGpsText('Không lấy được GPS'); }
  }, []);

  useEffect(() => { fetchLocation(); }, []);

  const handleCapturePhoto = async () => {
    try {
      const { status: cameraStatus } = await ImagePicker.requestCameraPermissionsAsync();
      if (cameraStatus !== 'granted') {
        Alert.alert('Quyền máy ảnh', 'Ứng dụng cần quyền truy cập máy ảnh để chụp ảnh minh chứng chấm công.');
        return;
      }

      setIsCapturing(true);

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.4,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const base64Data = result.assets[0].base64;
        if (base64Data) {
          setCapturedPhoto(`data:image/jpeg;base64,${base64Data}`);
          Toast.show({ type: 'success', text1: 'Đã chụp ảnh minh chứng!' });
        }
      }
    } catch (e) {
      console.log('Error picking image:', e);
      Alert.alert('Lỗi', 'Không thể mở máy ảnh.');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleImagePress = () => {
    const hasImg = capturedPhoto || (hasIn && todayLog?.checkInImage);
    if (!hasImg) {
      handleCapturePhoto();
      return;
    }

    if (hasIn) {
      setIsPreviewVisible(true);
    } else {
      Alert.alert('Ảnh minh chứng', 'Chọn hành động bạn muốn thực hiện', [
        { text: 'Xem ảnh phóng to', onPress: () => setIsPreviewVisible(true) },
        { text: 'Chụp ảnh mới', onPress: handleCapturePhoto },
        { text: 'Hủy', style: 'cancel' }
      ]);
    }
  };

  /* ─── Today log ─── */
  const [todayLog, setTodayLog] = useState<any>(null);
  const [todayLoading, setTodayLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchToday = async () => {
    try {
      setTodayLoading(true);
      const res = await api.get('/timekeeping/my-status');
      if (res.data?.status === 'success') {
        const log = res.data.data;
        setTodayLog(log);
        const userId = user?.id;
        if (log?.checkInTime && !log?.checkOutTime && userId) {
          startLiveTracking(userId);
        }
      }
    } catch { } finally { setTodayLoading(false); }
  };
  useEffect(() => { fetchToday(); }, []);

  /* ─── Animations for fingerprint button ─── */
  const [pulseAnim] = useState(new Animated.Value(1));
  const [rippleAnim] = useState(new Animated.Value(0));

  const hasIn = !!todayLog?.checkInTime;

  useEffect(() => {
    // Pulse animation loop
    Animated.loop(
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
    ).start();

    // Radar ripple animation loop
    Animated.loop(
      Animated.timing(rippleAnim, {
        toValue: 1,
        duration: 2000,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      })
    ).start();
  }, []);

  const rippleScale = rippleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.4],
  });

  const rippleOpacity = rippleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.6, 0],
  });

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchToday();
    setRefreshing(false);
  };

  /* ─── Clock In / Out Handlers ─── */
  const handleCheckIn = async () => {
    if (!capturedPhoto) {
      Alert.alert('Thiếu ảnh minh chứng', 'Vui lòng chụp ảnh minh chứng (Ảnh cửa hàng/kho) trước khi chấm công!');
      return;
    }

    setIsGpsModalVisible(true);
    setGpsProgress(10);

    try {
      if (!Location) throw new Error('GPS không khả dụng');
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Chưa cấp quyền định vị GPS');

      setGpsProgress(45);
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = loc.coords;
      const coordsStr = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;

      setGpsProgress(75);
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

      setGpsProgress(90);

      const res = await api.post('/timekeeping/mobile-checkin', {
        gpsCoords: coordsStr,
        gpsAddress: addressStr,
        image: capturedPhoto,
        notes: 'Chấm công Mobile GPS'
      });

      setGpsProgress(100);
      setTimeout(async () => {
        setIsGpsModalVisible(false);
        if (res.data?.status === 'success') {
          Toast.show({ type: 'success', text1: 'CHECK-IN THÀNH CÔNG!' });
          setCapturedPhoto(null);
          await fetchToday();
          const userId = user?.id;
          if (userId) {
            await startLiveTracking(userId);
          }
        } else {
          Toast.show({ type: 'error', text1: 'Lỗi', text2: res.data?.message });
        }
      }, 300);

    } catch (e: any) {
      setIsGpsModalVisible(false);
      Alert.alert('Lỗi chấm công', e?.response?.data?.message || e.message || 'Không kết nối được server.');
    }
  };

  const handleCheckOut = () => {
    if (!capturedPhoto) {
      Alert.alert('Thiếu ảnh minh chứng', 'Vui lòng chụp ảnh minh chứng trước khi thực hiện chấm công ra!');
      return;
    }

    Alert.alert('Xác nhận Check-out', 'Kết thúc ca làm việc hôm nay?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xác nhận', style: 'destructive', onPress: async () => {
          setIsGpsModalVisible(true);
          setGpsProgress(15);
          try {
            if (!Location) throw new Error('GPS không khả dụng');
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== 'granted') throw new Error('Chưa cấp quyền vị trí');

            setGpsProgress(50);
            const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
            const { latitude, longitude } = loc.coords;
            const coordsStr = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;

            setGpsProgress(75);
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

            setGpsProgress(90);
            const res = await api.post('/timekeeping/mobile-checkout', {
              gpsCoords: coordsStr,
              gpsAddress: addressStr,
              image: capturedPhoto,
              notes: 'Chấm công ra Mobile GPS'
            });

            setGpsProgress(100);
            setTimeout(async () => {
              setIsGpsModalVisible(false);
              if (res.data?.status === 'success') {
                Toast.show({ type: 'success', text1: 'CHECK-OUT THÀNH CÔNG!' });
                setCapturedPhoto(null);
                await fetchToday();
                const userId = user?.id;
                if (userId) stopLiveTracking(userId);
              } else {
                Toast.show({ type: 'error', text1: 'Lỗi', text2: res.data?.message });
              }
            }, 300);

          } catch (e: any) {
            setIsGpsModalVisible(false);
            Alert.alert('Lỗi check-out', e?.response?.data?.message || e.message || 'Không kết nối được server.');
          }
        }
      }
    ]);
  };

  /* ─── Derived ─── */
  const hasOut = !!todayLog?.checkOutTime;
  const working = hasIn && !hasOut;
  const done = hasIn && hasOut;

  const clockStr = `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
  const weekDay = now.toLocaleDateString('vi-VN', { weekday: 'long' });
  const dateStr2 = now.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  if (!loadingPermissions && !hasPermission('attendance:view')) {
    return (
      <NoPermissionGuard
        title="Chấm công & Ca làm"
        message="Tài khoản của bạn không được cấp quyền xem dữ liệu chấm công."
      />
    );
  }

  return (
    <View style={S.root}>
      {/* Curved Dome Header Banner (Mái vòm tự đổi màu Xanh/Đỏ) */}
      <View
        style={[
          S.headerBanner,
          {
            backgroundColor: colors.primary,
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: 18,
            borderBottomLeftRadius: 16,
            borderBottomRightRadius: 16,
          },
        ]}
      >
        <View style={S.headerRow}>
          <TouchableOpacity onPress={() => router.replace('/(tabs)/home')} style={S.navBtn}>
            <Ionicons name="home-outline" size={22} color="#FFFFFF" />
          </TouchableOpacity>

          <BaseText variant="h2" style={S.headerTitleText}>
            Chấm công
          </BaseText>

          <TouchableOpacity onPress={onRefresh} style={S.navBtn}>
            <Ionicons name="refresh-outline" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={S.scrollContainer}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* Profile Card Block */}
        <View style={S.profileRow}>
          <View style={S.avatarContainer}>
            {getImageUrl((user as any)?.avatarUrl || (user as any)?.avatar) ? (
              <Image source={{ uri: getImageUrl((user as any)?.avatarUrl || (user as any)?.avatar) }} style={S.avatar} />
            ) : (
              <Ionicons name="person-circle-sharp" size={60} color={colors.primary} />
            )}
          </View>
          <View style={S.profileInfo}>
            <BaseText style={S.userName}>{user?.name || 'Tài khoản'}</BaseText>
            <BaseText style={S.userRole}>{getRoleLabel(user?.role)}</BaseText>
          </View>
        </View>

        {/* Date and Clock Display */}
        <View style={S.timeBlock}>
          <BaseText style={S.dateSub}>{weekDay}, {dateStr2}</BaseText>
          <BaseText style={[S.clockBig, (working || done) && { color: colors.primary }]}>{clockStr}</BaseText>
        </View>

        {/* Central Circular Fingerprint / Status Button */}
        <View style={S.circleContainer}>
          {/* Radar Ripple behind the button */}
          <Animated.View
            style={[
              S.rippleBg,
              {
                backgroundColor: colors.primary,
                transform: [{ scale: rippleScale }],
                opacity: rippleOpacity,
              },
            ]}
          />

          {done ? (
            <View style={[S.fingerprintCircle, { backgroundColor: '#6c757d', shadowColor: '#6c757d' }]}>
              <Ionicons name="checkmark-done-circle" size={44} color="#ffffff" />
              <BaseText style={S.circleTitle}>ĐÃ CHẤM CÔNG VỀ</BaseText>
              <BaseText style={S.circleSub}>{todayLog?.checkOutTime || 'Hôm nay'}</BaseText>
            </View>
          ) : working ? (
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <TouchableOpacity 
                style={[S.fingerprintCircle, { backgroundColor: colors.primary, shadowColor: colors.primary }]} 
                onPress={handleCheckOut} 
                activeOpacity={0.85}
              >
                <Ionicons name="finger-print-outline" size={44} color="#ffffff" />
                <BaseText style={S.circleTitle}>ĐÃ VÀO CA</BaseText>
                <BaseText style={S.circleSub}>Đã vào: {todayLog?.checkInTime || '08:00 AM'}</BaseText>
              </TouchableOpacity>
            </Animated.View>
          ) : (
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <TouchableOpacity 
                style={[S.fingerprintCircle, { backgroundColor: colors.primary, shadowColor: colors.primary }]} 
                onPress={handleCheckIn} 
                activeOpacity={0.85}
              >
                <Ionicons name="finger-print-outline" size={44} color="#ffffff" />
                <BaseText style={S.circleTitle}>CHẤM CÔNG VÀO</BaseText>
                <BaseText style={S.circleSub}>Nhấn để bắt đầu</BaseText>
              </TouchableOpacity>
            </Animated.View>
          )}
        </View>

        {/* GPS location card */}
        <View style={S.cardBlock}>
          <BaseText style={[S.cardBlockTitle, { color: colors.primary }]}>Vị trí hiện tại (GPS)</BaseText>
          <View style={S.cardRow}>
            <Ionicons name="location" size={24} color={colors.primary} style={{ marginRight: 8 }} />
            <View style={{ flex: 1 }}>
              <BaseText style={S.addressText}>{gpsText || 'Đang lấy vị trí GPS...'}</BaseText>
              {gpsCoords ? <BaseText style={S.coordsText}>Tọa độ: {gpsCoords}</BaseText> : null}
              <BaseText style={S.accuracyText}>Độ chính xác: 4 m</BaseText>
            </View>
            <View style={[S.gpsBadge, { backgroundColor: colors.primary + '15' }]}>
              <BaseText style={[S.gpsBadgeText, { color: colors.primary }]}>GPS tốt</BaseText>
            </View>
          </View>
        </View>

        {/* Store Photo capture card */}
        <View style={S.cardBlock}>
          <BaseText style={[S.cardBlockTitle, { color: colors.primary }]}>Ảnh cửa hàng (bắt buộc)</BaseText>
          <View style={S.photoRow}>
            <View style={{ flex: 1 }}>
              <BaseText style={S.photoDesc}>
                {isCapturing
                  ? 'Đang nén & xử lý ảnh minh chứng...'
                  : capturedPhoto || (hasIn && todayLog?.checkInImage)
                  ? 'Đã chụp ảnh minh chứng thành công'
                  : 'Chụp ảnh cửa hàng hoặc địa điểm hiện tại'}
              </BaseText>
            </View>
            <TouchableOpacity 
              style={[S.cameraBtn, { backgroundColor: colors.primary + '10', borderColor: colors.primary + '30' }]} 
              onPress={handleImagePress} 
              disabled={isCapturing}
              activeOpacity={0.8}
            >
              {isCapturing ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : capturedPhoto || (hasIn && todayLog?.checkInImage) ? (
                <Image 
                  source={{ uri: capturedPhoto || getImageUrl(todayLog.checkInImage) }} 
                  style={S.capturedThumb} 
                />
              ) : (
                <Ionicons name="camera" size={28} color={colors.primary} />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Bottom Actions for Working Status or Completed Status */}
        {(working || done) && (
          <View style={S.bottomActions}>
            <TouchableOpacity
              style={[S.bottomBtn, { backgroundColor: done ? '#2e7d32' : colors.primary }]}
              onPress={() => router.push('/daily-plan')}
              activeOpacity={0.8}
            >
              <BaseText style={S.bottomBtnText}>
                {done ? 'XEM TỔNG KẾT NGÀY LÀM VIỆC' : 'XEM KẾ HOẠCH ĐẦU NGÀY'}
              </BaseText>
            </TouchableOpacity>
          </View>
        )}

      </ScrollView>

      {/* ══════ GPS VERIFICATION LOADING MODAL (MATCHING SCREEN 2) ══════ */}
      <Modal visible={isGpsModalVisible} transparent animationType="fade">
        <View style={S.modalOverlay}>
          <View style={S.modalCard}>
            <View style={[S.gpsIconWrapper, { backgroundColor: colors.primary }]}>
              <Ionicons name="location" size={32} color="#ffffff" />
            </View>
            <BaseText style={S.modalTitle}>Đang lấy GPS...</BaseText>
            <BaseText style={S.modalSubtitle}>Vui lòng đứng yên</BaseText>
            
            {/* Custom Progress Bar */}
            <View style={S.progressBarBackground}>
              <View style={[S.progressBarFill, { width: `${gpsProgress}%`, backgroundColor: colors.primary }]} />
            </View>
            
            <View style={S.progressRow}>
              <BaseText style={S.progressSub}>Đang xác minh vị trí của bạn</BaseText>
              <BaseText style={[S.progressPct, { color: colors.primary }]}>{gpsProgress}%</BaseText>
            </View>
          </View>
        </View>
      </Modal>

      {/* ══════ IMAGE PREVIEW MODAL ══════ */}
      <Modal visible={isPreviewVisible} transparent animationType="fade">
        <TouchableOpacity 
          style={S.previewOverlay} 
          activeOpacity={1} 
          onPress={() => setIsPreviewVisible(false)}
        >
          <View style={S.previewHeader}>
            <TouchableOpacity 
              style={S.closePreviewBtn} 
              onPress={() => setIsPreviewVisible(false)}
            >
              <Ionicons name="close" size={30} color="#ffffff" />
            </TouchableOpacity>
          </View>
          {(() => {
            const imgSrc = capturedPhoto || getImageUrl(todayLog?.checkInImage);
            return imgSrc ? (
              <Image 
                source={{ uri: imgSrc }} 
                style={S.previewImage} 
                resizeMode="contain" 
              />
            ) : null;
          })()}
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ffffff' },
  headerBanner: {
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitleText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  navBtn: { padding: 6 },

  previewOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewHeader: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
  },
  closePreviewBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: {
    width: width,
    height: width * 1.5,
    maxWidth: '100%',
    maxHeight: '80%',
  },

  scrollContainer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
  },

  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  avatarContainer: {
    marginRight: 16,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    overflow: 'hidden',
  },
  profileInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  userRole: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '500',
    marginTop: 2,
  },

  timeBlock: {
    alignItems: 'center',
    marginBottom: 10,
  },
  dateSub: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: '600',
    marginBottom: 6,
  },
  clockBig: {
    fontSize: 34,
    fontWeight: 'bold',
    color: '#0f172a',
    letterSpacing: 1,
    lineHeight: 44,
    paddingVertical: 4,
  },

  circleContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    height: 190,
    position: 'relative',
  },
  rippleBg: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    zIndex: -1,
  },
  fingerprintCircle: {
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: '#198754',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#198754',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 15,
    elevation: 8,
  },
  circleTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    marginTop: 8,
    letterSpacing: 0.5,
  },
  circleSub: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },

  cardBlock: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 10,
  },
  cardBlockTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#198754',
    marginBottom: 10,
    textTransform: 'uppercase',
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  addressText: {
    fontSize: 13.5,
    color: '#0f172a',
    fontWeight: '700',
    lineHeight: 18,
  },
  coordsText: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 2,
    fontWeight: '600',
  },
  accuracyText: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
    fontWeight: '500',
  },
  gpsBadge: {
    backgroundColor: '#d1e7dd',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginLeft: 6,
  },
  gpsBadgeText: {
    color: '#198754',
    fontSize: 10,
    fontWeight: '700',
  },

  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  photoDesc: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
    lineHeight: 18,
  },
  cameraBtn: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: '#eef8f2',
    borderWidth: 1,
    borderColor: '#a3cfbb',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  capturedThumb: {
    width: '100%',
    height: '100%',
  },

  bottomActions: {
    marginTop: 8,
    marginBottom: 20,
    width: '100%',
  },
  bottomBtn: {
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
  bottomBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  /* Modal Styles for GPS fetching simulation */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCard: {
    width: width * 0.8,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 15,
    elevation: 10,
  },
  gpsIconWrapper: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#198754',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 12.5,
    color: '#64748b',
    fontWeight: '600',
    marginBottom: 20,
  },
  progressBarBackground: {
    width: '100%',
    height: 8,
    backgroundColor: '#f1f5f9',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#198754',
    borderRadius: 4,
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },
  progressSub: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  progressPct: {
    fontSize: 11.5,
    color: '#198754',
    fontWeight: '700',
  },
});
