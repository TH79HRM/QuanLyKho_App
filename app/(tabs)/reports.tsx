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
  TextInput,
  Image,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import MapView, { Marker, Polyline } from 'react-native-maps';
import * as ImagePicker from 'expo-image-picker';

import BaseText from '../../components/ui/BaseText';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { API_URL } from '../../src/config/env';
import { getRoleLabel } from '../../utils/roleHelper';

const getFullAvatarUrl = (path: string | null | undefined) => {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  const cleanBase = API_URL.replace(/\/api\/?$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
};

// Dynamic import for expo-location
let Location: typeof import('expo-location') | null = null;
try {
  Location = require('expo-location');
} catch {
  /* no native yet */
}

interface CheckInPoint {
  _id: string;
  salesName: string;
  time: string;
  latitude: number;
  longitude: number;
  address: string;
  image: string;
  createdAt: string;
  customerName?: string;
  note?: string;
  aiApproved?: boolean;
  aiStatus?: string;
  aiConfidence?: number;
}

const getFullImageUrl = (path: string | null | undefined) => {
  if (!path) return 'https://images.unsplash.com/photo-1526778548025-fa2f459cd5c1?w=400';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  const cleanBase = API_URL.replace(/\/api\/?$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
};

import NoPermissionGuard from '../../components/ui/NoPermissionGuard';
import { useAppPermissions } from '../../hooks/useAppPermissions';

export default function ReportsScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView | null>(null);
  const scrollViewRef = useRef<ScrollView | null>(null);
  const { hasPermission, loadingPermissions } = useAppPermissions();

  const avatarUrl = getFullAvatarUrl(user?.avatarUrl);

  // States
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [mapType, setMapType] = useState<'standard' | 'satellite' | 'hybrid'>('standard');
  const [showRoute, setShowRoute] = useState(true);
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  const [isTimelineExpanded, setIsTimelineExpanded] = useState(false);
  const [showTimelineSheet, setShowTimelineSheet] = useState(false);
  const [fullScreenImage, setFullScreenImage] = useState<string | null>(null);
  
  // List of check-ins for today
  const [checkIns, setCheckIns] = useState<CheckInPoint[]>([]);

  // Selected check-in point
  const [selectedPoint, setSelectedPoint] = useState<CheckInPoint | null>(null);

  // Check-in Modal Form & AI states
  const [checkInModalVisible, setCheckInModalVisible] = useState(false);
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [checkInNoteInput, setCheckInNoteInput] = useState('');
  const [checkInImageUri, setCheckInImageUri] = useState<string | null>(null);
  const [currentCoords, setCurrentCoords] = useState<{ latitude: number; longitude: number; address: string } | null>(null);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [isAiScanning, setIsAiScanning] = useState(false);
  const [aiResult, setAiResult] = useState<{ hasUniform: boolean; confidence: number } | null>(null);
  const [todayLog, setTodayLog] = useState<any>(null);
  const laserAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isAiScanning) {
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
  }, [isAiScanning]);

  // Map Default Region (TP.HCM / Hanoi default fallback)
  const [currentRegion, setCurrentRegion] = useState({
    latitude: 10.762622,
    longitude: 106.660172,
    latitudeDelta: 0.05,
    longitudeDelta: 0.05,
  });

  // Fetch today's check-ins & overall timekeeping status from backend
  const fetchTodayCheckIns = async (showLoader = true) => {
    if (showLoader) setLoading(true);
    try {
      const [response, statusRes] = await Promise.all([
        api.get('/gps-checkin/my-route'),
        api.get('/timekeeping/my-status').catch(() => null),
      ]);

      if (response.data?.status === 'success') {
        const fetchedData: CheckInPoint[] = response.data.data || [];
        setCheckIns(fetchedData);

        // If check-ins exist, focus map on latest check-in point
        if (fetchedData.length > 0) {
          const latest = fetchedData[fetchedData.length - 1];
          const newRegion = {
            latitude: latest.latitude,
            longitude: latest.longitude,
            latitudeDelta: 0.02,
            longitudeDelta: 0.02,
          };
          setCurrentRegion(newRegion);
          mapRef.current?.animateToRegion(newRegion, 1000);
        }
      }

      if (statusRes?.data?.status === 'success') {
        setTodayLog(statusRes.data.data);
      }
    } catch (err: any) {
      console.warn('Lỗi tải lộ trình GPS:', err?.message || err);
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  useEffect(() => {
    fetchTodayCheckIns();
    obtainCurrentLocation();
  }, []);

  // Request location permission & get current GPS coords
  const obtainCurrentLocation = async () => {
    if (!Location) return;
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        return;
      }
      const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (location?.coords) {
        const { latitude, longitude } = location.coords;
        const newRegion = {
          latitude,
          longitude,
          latitudeDelta: 0.02,
          longitudeDelta: 0.02,
        };
        setCurrentRegion(newRegion);
        if (checkIns.length === 0) {
          mapRef.current?.animateToRegion(newRegion, 1000);
        }
      }
    } catch (err) {
      console.warn('Lỗi lấy vị trí GPS hiện tại:', err);
    }
  };

  const handleRecenterMap = () => {
    obtainCurrentLocation();
    if (currentCoords) {
      const newRegion = {
        latitude: currentCoords.latitude,
        longitude: currentCoords.longitude,
        latitudeDelta: 0.015,
        longitudeDelta: 0.015,
      };
      mapRef.current?.animateToRegion(newRegion, 800);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchTodayCheckIns(false);
    setRefreshing(false);
  };

  // Open Check-in Modal and capture GPS location
  const handleStartCheckIn = async () => {
    setCustomerNameInput('');
    setCheckInNoteInput('');
    setCheckInImageUri(null);
    setAiResult(null);
    setIsAiScanning(false);
    setCurrentCoords(null);
    setCheckInModalVisible(true);
    setGettingLocation(true);

    let lat = 10.762622;
    let lng = 106.660172;
    let addressStr = 'Đang xác định vị trí GPS...';

    if (Location) {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
          lat = loc.coords.latitude;
          lng = loc.coords.longitude;

          // Reverse Geocode address
          try {
            const geocode = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
            if (geocode && geocode.length > 0) {
              const item = geocode[0];
              const parts = [item.name, item.street, item.subregion, item.region].filter(Boolean);
              addressStr = parts.join(', ') || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
            } else {
              addressStr = `Tọa độ GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
            }
          } catch {
            addressStr = `Tọa độ GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
          }
        } else {
          addressStr = 'Chưa cấp quyền truy cập vị trí GPS';
        }
      } catch (err) {
        console.warn('Lỗi lấy tọa độ check-in:', err);
        addressStr = 'Tọa độ GPS mặc định (TP.HCM)';
      }
    } else {
      addressStr = 'Thiết bị không hỗ trợ GPS trực tiếp';
    }

    setCurrentCoords({ latitude: lat, longitude: lng, address: addressStr });
    setGettingLocation(false);
  };

  // Capture image using Camera & trigger AI uniform scan
  const handleTakePicture = async () => {
    try {
      const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      if (!permissionResult.granted) {
        Toast.show({
          type: 'error',
          text1: 'Quyền truy cập Camera',
          text2: 'Vui lòng cấp quyền mở Camera để chụp ảnh check-in.',
        });
        return;
      }

      setCheckInImageUri(null);
      setAiResult(null);

      const result = await ImagePicker.launchCameraAsync({
        cameraType: ImagePicker.CameraType.front,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.4,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const photoBase64 = asset.base64
          ? `data:image/jpeg;base64,${asset.base64}`
          : asset.uri;

        setCheckInImageUri(photoBase64);

        // Run AI uniform scan
        setIsAiScanning(true);
        setAiResult(null);

        const startTime = Date.now();
        try {
          const aiRes = await api.post('/timekeeping/detect-uniform', { image: photoBase64 }, { timeout: 45000 });
          const elapsed = Date.now() - startTime;
          if (elapsed < 1800) {
            await new Promise((r) => setTimeout(r, 1800 - elapsed));
          }
          if (aiRes.data?.status === 'success') {
            setAiResult(aiRes.data.data);
            if (aiRes.data.data?.hasUniform) {
              Toast.show({
                type: 'success',
                text1: '🟢 AI YOLO: ĐÃ XÁC THỰC ĐỒNG PHỤC',
                text2: `Độ tin cậy: ${aiRes.data.data.confidence}%`,
              });
            } else {
              Toast.show({
                type: 'info',
                text1: '⚠️ AI YOLO: CHƯA NHẬN DIỆN LOGO',
                text2: 'Quản lý sẽ kiểm tra & duyệt thủ công cho bạn.',
              });
            }
          }
        } catch (aiErr) {
          console.warn('Lỗi AI detect uniform:', aiErr);
        } finally {
          setIsAiScanning(false);
        }
      }
    } catch (err) {
      console.warn('Lỗi mở camera:', err);
      Toast.show({
        type: 'error',
        text1: 'Lỗi Camera',
        text2: 'Không thể mở máy ảnh trên thiết bị.',
      });
    }
  };

  // Submit Check-in Form
  const handleSubmitCheckIn = async () => {
    if (isAiScanning) return;

    if (!customerNameInput.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Thiếu thông tin',
        text2: 'Vui lòng nhập tên Khách hàng / Cửa hàng ghé thăm.',
      });
      return;
    }

    if (!checkInImageUri) {
      Toast.show({
        type: 'error',
        text1: 'Yêu cầu chụp ảnh',
        text2: 'Vui lòng chụp ảnh thực tế điểm ghé thăm để thực hiện check-in.',
      });
      return;
    }

    if (!currentCoords) {
      Toast.show({
        type: 'error',
        text1: 'Đang định vị',
        text2: 'Vui lòng chờ thiết bị lấy tọa độ GPS.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const fullAddress = customerNameInput.trim()
        ? `${customerNameInput.trim()} - ${currentCoords.address}`
        : currentCoords.address;

      const payload = {
        latitude: currentCoords.latitude,
        longitude: currentCoords.longitude,
        address: fullAddress,
        image: checkInImageUri,
        note: checkInNoteInput.trim(),
      };

      const response = await api.post('/gps-checkin', payload);

      if (response.data?.status === 'success') {
        Toast.show({
          type: 'success',
          text1: 'Check-in Thành Công! 📍',
          text2: `Đã lưu vị trí ghé thăm "${customerNameInput.trim()}"`,
        });
        setCheckInModalVisible(false);
        fetchTodayCheckIns(false);
      } else {
        throw new Error(response.data?.message || 'Lưu check-in thất bại');
      }
    } catch (err: any) {
      console.error('Lỗi gửi check-in:', err);
      Toast.show({
        type: 'error',
        text1: 'Check-in thất bại',
        text2: err?.response?.data?.message || err?.message || 'Không thể kết nối máy chủ.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Focus map on selected point
  const handleSelectPoint = (point: CheckInPoint) => {
    setSelectedPoint(point);
    const newRegion = {
      latitude: point.latitude,
      longitude: point.longitude,
      latitudeDelta: 0.015,
      longitudeDelta: 0.015,
    };
    mapRef.current?.animateToRegion(newRegion, 800);
  };

  // Convert check-ins list to map polyline coordinates
  const polylineCoords = checkIns.map(p => ({
    latitude: p.latitude,
    longitude: p.longitude,
  }));

  const formatTime = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  return (
    <View style={[styles.container, { backgroundColor: '#F8FAFC' }]}>
      
      {/* Compact Curved Top Header Banner */}
      <View style={[
        styles.headerBanner,
        {
          backgroundColor: colors.primary,
          paddingTop: Math.max(insets.top, 8),
          paddingBottom: 14,
          borderBottomLeftRadius: 16,
          borderBottomRightRadius: 16,
        }
      ]}>
        <View style={styles.headerProfileRow}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.headerAvatarImage} />
          ) : (
            <View style={[styles.headerAvatarCircle, { backgroundColor: 'rgba(255, 255, 255, 0.2)' }]}>
              <BaseText style={styles.headerAvatarText}>
                {user?.name?.charAt(0).toUpperCase() || 'K'}
              </BaseText>
            </View>
          )}
          <View style={styles.headerProfileTexts}>
            <BaseText style={styles.headerTitle}>Tuyến bán hàng & GPS</BaseText>
            <BaseText style={styles.headerSubtitle}>
              {user?.name || 'Khắc Sang'} • {getRoleLabel(user?.role)}
            </BaseText>
          </View>
        </View>
      </View>

      {/* Map View Section (Takes full screen by default) */}
      <View style={styles.mapContainerFull}>
        <MapView
          ref={mapRef}
          style={styles.map}
          initialRegion={currentRegion}
          showsUserLocation={true}
          showsMyLocationButton={false}
          mapType={mapType}
        >
          {/* Draw connecting route line */}
          {showRoute && polylineCoords.length > 1 && (
            <Polyline
              coordinates={polylineCoords}
              strokeColor={colors.primary}
              strokeWidth={4}
              lineDashPattern={[1]}
            />
          )}

          {/* Markers for each check-in */}
          {checkIns.map((point, index) => (
            <Marker
              key={point._id}
              coordinate={{ latitude: point.latitude, longitude: point.longitude }}
              title={`#${index + 1}: ${point.customerName || point.salesName}`}
              description={`${formatTime(point.createdAt)} - ${point.address}`}
              onPress={() => handleSelectPoint(point)}
            >
              <View style={[
                styles.markerPin,
                { backgroundColor: selectedPoint?._id === point._id ? '#EF4444' : colors.primary }
              ]}>
                <BaseText style={styles.markerText}>{index + 1}</BaseText>
              </View>
            </Marker>
          ))}
        </MapView>

        {/* Top Left Floating Button: Vị trí của tôi */}
        <TouchableOpacity
          style={styles.myLocationPillBtn}
          onPress={handleRecenterMap}
          activeOpacity={0.85}
        >
          <Ionicons name="navigate-outline" size={14} color="#1E293B" />
          <BaseText style={styles.myLocationPillText}>Vị trí của tôi</BaseText>
        </TouchableOpacity>

        {/* Right Side Compact Toolbar */}
        <View style={styles.mapRightToolbar}>
          {/* Open Timeline Sheet Button */}
          <TouchableOpacity
            style={styles.toolbarBtn}
            onPress={() => setShowTimelineSheet(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="list-outline" size={18} color="#334155" />
            <BaseText style={styles.toolbarBtnText}>
              Lộ trình
            </BaseText>
          </TouchableOpacity>

          <View style={styles.toolbarDivider} />

          {/* Satellite Map Toggle */}
          <TouchableOpacity
            style={styles.toolbarBtn}
            onPress={() => setMapType(prev => prev === 'standard' ? 'satellite' : 'standard')}
            activeOpacity={0.8}
          >
            <Ionicons name="layers-outline" size={18} color={mapType === 'satellite' ? colors.primary : '#334155'} />
            <BaseText style={[styles.toolbarBtnText, mapType === 'satellite' && { color: colors.primary, fontWeight: '700' }]}>
              Bản đồ
            </BaseText>
          </TouchableOpacity>

          <View style={styles.toolbarDivider} />

          {/* Route Polyline Toggle */}
          <TouchableOpacity
            style={styles.toolbarBtn}
            onPress={() => setShowRoute(prev => !prev)}
            activeOpacity={0.8}
          >
            <Ionicons name="git-network-outline" size={18} color={showRoute ? colors.primary : '#334155'} />
            <BaseText style={[styles.toolbarBtnText, showRoute && { color: colors.primary, fontWeight: '700' }]}>
              Tuyến
            </BaseText>
          </TouchableOpacity>
        </View>
      </View>

      {/* Floating Bottom Action Buttons Bar */}
      <View style={styles.floatingFabContainer} pointerEvents="box-none">
        <View style={styles.floatingActionRow}>
          {/* Left FAB: View Timeline Route */}
          <TouchableOpacity
            style={styles.floatingRouteBtn}
            onPress={() => setShowTimelineSheet(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="list" size={17} color="#0F172A" />
            <BaseText style={styles.floatingRouteBtnText}>
              Lộ trình ({checkIns.length})
            </BaseText>
          </TouchableOpacity>

          {/* Right FAB: Start Check-in */}
          <TouchableOpacity
            style={[styles.floatingCheckInBtn, { backgroundColor: colors.primary }]}
            onPress={handleStartCheckIn}
            activeOpacity={0.85}
          >
            <Ionicons name="camera" size={18} color="#FFFFFF" />
            <BaseText style={styles.floatingCheckInBtnText}>Check-in vị trí</BaseText>
          </TouchableOpacity>
        </View>
      </View>

      {/* Timeline Bottom Sheet Modal (Opens on click) */}
      <Modal
        visible={showTimelineSheet}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowTimelineSheet(false)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity
            style={styles.sheetBackdropTouch}
            onPress={() => setShowTimelineSheet(false)}
            activeOpacity={1}
          />

          <View style={[styles.timelineSheetCard, isTimelineExpanded && styles.timelineSheetCardExpanded]}>
            {/* Grab Handle Bar (Tapping toggles expand mode) */}
            <TouchableOpacity
              style={styles.grabBarHandleTouch}
              onPress={() => setIsTimelineExpanded(prev => !prev)}
              activeOpacity={0.7}
            >
              <View style={styles.grabBarHandle} />
            </TouchableOpacity>

            <View style={styles.timelineHeader}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <BaseText style={styles.timelineTitle}>Lộ trình ghé thăm hôm nay</BaseText>
                  {isTimelineExpanded && (
                    <View style={styles.expandedBadge}>
                      <BaseText style={styles.expandedBadgeText}>Mở rộng</BaseText>
                    </View>
                  )}
                </View>
                <BaseText style={styles.timelineSubtitle}>
                  Đã check-in <BaseText style={{ color: '#059669', fontWeight: '800' }}>{checkIns.length}</BaseText> điểm trong ngày
                </BaseText>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {/* Expand / Collapse Toggle Button */}
                <TouchableOpacity
                  onPress={() => setIsTimelineExpanded(prev => !prev)}
                  style={[styles.headerActionBtn, isTimelineExpanded && { backgroundColor: '#ECFDF5' }]}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={isTimelineExpanded ? "contract-outline" : "expand-outline"}
                    size={18}
                    color={isTimelineExpanded ? colors.primary : '#475569'}
                  />
                </TouchableOpacity>

                {/* Refresh Button */}
                <TouchableOpacity onPress={onRefresh} style={styles.headerActionBtn} activeOpacity={0.8}>
                  <Ionicons name="refresh-outline" size={18} color="#475569" />
                </TouchableOpacity>

                {/* Close Modal Button */}
                <TouchableOpacity
                  onPress={() => setShowTimelineSheet(false)}
                  style={[styles.headerActionBtn, { backgroundColor: '#F1F5F9' }]}
                  activeOpacity={0.8}
                >
                  <Ionicons name="close" size={18} color="#475569" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Daily Overall Approval Banner */}
            {todayLog && (
              <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
                {todayLog.approved ? (
                  <View style={{ backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#86EFAC', borderRadius: 10, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name="checkmark-circle" size={20} color="#16A34A" />
                    <View style={{ flex: 1 }}>
                      <BaseText style={{ color: '#166534', fontSize: 12, fontWeight: '700' }}>
                        🎉 DUYỆT TỰ ĐỘNG CẢ NGÀY
                      </BaseText>
                      <BaseText style={{ color: '#15803D', fontSize: 11, fontWeight: '500' }}>
                        Tất cả điểm check-in & ca làm việc đều đạt chuẩn đồng phục AI
                      </BaseText>
                    </View>
                  </View>
                ) : (
                  <View style={{ backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 10, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name="warning" size={20} color="#D97706" />
                    <View style={{ flex: 1 }}>
                      <BaseText style={{ color: '#B45309', fontSize: 12, fontWeight: '700' }}>
                        ⚠️ CHƯA TỰ ĐỘNG DUYỆT CÔNG
                      </BaseText>
                      <BaseText style={{ color: '#D97706', fontSize: 11, fontWeight: '500' }}>
                        Cần tất cả điểm check-in và ca làm việc đạt AI (hoặc chờ Quản lý duyệt)
                      </BaseText>
                    </View>
                  </View>
                )}
              </View>
            )}

            {loading ? (
              <View style={styles.loaderBox}>
                <ActivityIndicator size="small" color={colors.primary} />
                <BaseText style={styles.loaderText}>Đang tải lộ trình GPS...</BaseText>
              </View>
            ) : (
              <ScrollView
                ref={scrollViewRef}
                contentContainerStyle={styles.timelineScroll}
                showsVerticalScrollIndicator={true}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
                }
              >
                {checkIns.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Ionicons name="map-outline" size={40} color="#CBD5E1" />
                    <BaseText style={styles.emptyTitle}>Chưa có điểm check-in nào hôm nay</BaseText>
                    <BaseText style={styles.emptySub}>
                      Bấm nút "Check-in vị trí" bên dưới để chụp ảnh và lưu vị trí khi ghé thăm khách hàng.
                    </BaseText>
                  </View>
                ) : (
                  checkIns.map((item, index) => {
                    const isSelected = selectedPoint?._id === item._id;
                    const imgUrl = getFullImageUrl(item.image);

                    return (
                      <TouchableOpacity
                        key={item._id}
                        style={[
                          styles.timelineItemCard,
                          isSelected && { borderColor: colors.primary, backgroundColor: '#F0FDF4' }
                        ]}
                        onPress={() => {
                          handleSelectPoint(item);
                          setShowTimelineSheet(false);
                        }}
                        activeOpacity={0.8}
                      >
                        {/* Number Node with Line */}
                        <View style={styles.timelineLeftBar}>
                          <View style={[styles.timelineNode, { backgroundColor: isSelected ? colors.primary : '#059669' }]}>
                            <BaseText style={styles.timelineNodeText}>{index + 1}</BaseText>
                          </View>
                          {index < checkIns.length - 1 && <View style={styles.timelineLine} />}
                        </View>

                        {/* Content Details */}
                        <View style={styles.timelineContent}>
                          <View style={styles.timelineTitleRow}>
                            <BaseText style={styles.customerNameText} numberOfLines={1}>
                              {item.customerName || `Điểm ghé thăm #${index + 1}`}
                            </BaseText>
                            <BaseText style={styles.timeTag}>{formatTime(item.createdAt)}</BaseText>
                          </View>

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                            {item.aiApproved ? (
                              <View style={{ backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#BBF7D0', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
                                <BaseText style={{ color: '#15803D', fontSize: 10, fontWeight: '600' }}>
                                  🟢 AI: ĐÃ XÁC THỰC ({item.aiConfidence || 90}%)
                                </BaseText>
                              </View>
                            ) : (
                              <View style={{ backgroundColor: '#FFF7ED', borderWidth: 1, borderColor: '#FED7AA', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
                                <BaseText style={{ color: '#C2410C', fontSize: 10, fontWeight: '600' }}>
                                  ⚠️ AI: CHƯA ĐẠT LOGO
                                </BaseText>
                              </View>
                            )}
                          </View>

                          <BaseText style={styles.addressText} numberOfLines={2}>
                            📍 {item.address}
                          </BaseText>

                          {item.note ? (
                            <BaseText style={styles.noteText} numberOfLines={2}>
                              💬 {item.note}
                            </BaseText>
                          ) : null}

                          {/* Photo Thumbnail - Click to Expand Full Screen */}
                          {item.image ? (
                            <TouchableOpacity
                              onPress={() => setFullScreenImage(imgUrl)}
                              activeOpacity={0.85}
                              style={{ marginTop: 8 }}
                            >
                              <Image source={{ uri: imgUrl }} style={styles.timelineThumbnail} />
                              <View style={styles.zoomImageBadge}>
                                <Ionicons name="expand-outline" size={13} color="#FFF" />
                                <BaseText style={{ color: '#FFF', fontSize: 10, fontWeight: '700' }}>Phóng to</BaseText>
                              </View>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Check-in Modal Form */}
      <Modal
        visible={checkInModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setCheckInModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="camera-outline" size={22} color={colors.primary} />
                <BaseText style={styles.modalTitleText}>Check-in Tuyến Bán Hàng</BaseText>
              </View>
              <TouchableOpacity onPress={() => setCheckInModalVisible(false)}>
                <Ionicons name="close-circle-outline" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody}>
              {/* GPS Coords Badge */}
              <View style={styles.gpsLocationBox}>
                <Ionicons name="navigate-circle" size={20} color={colors.primary} />
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <BaseText style={styles.gpsBoxLabel}>VỊ TRÍ GPS HIỆN TẠI</BaseText>
                  {gettingLocation ? (
                    <ActivityIndicator size="small" color={colors.primary} style={{ alignSelf: 'flex-start', marginTop: 4 }} />
                  ) : (
                    <BaseText style={styles.gpsBoxAddress} numberOfLines={2}>
                      {currentCoords?.address || 'Đang lấy vị trí...'}
                    </BaseText>
                  )}
                </View>
              </View>

              {/* Customer Name Input */}
              <View style={styles.inputGroup}>
                <BaseText style={styles.inputLabel}>Tên Khách hàng / Đại lý / Cửa hàng *</BaseText>
                <TextInput
                  style={styles.textInput}
                  placeholder="Ví dụ: Đại lý Bách Hóa Xanh Phú Đô"
                  value={customerNameInput}
                  onChangeText={setCustomerNameInput}
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Check-in Note Input */}
              <View style={styles.inputGroup}>
                <BaseText style={styles.inputLabel}>Ghi chú ghé thăm (Không bắt buộc)</BaseText>
                <TextInput
                  style={[styles.textInput, { height: 75, textAlignVertical: 'top' }]}
                  placeholder="Ví dụ: Đã tư vấn mẫu mới, tồn kho còn 10 thùng..."
                  value={checkInNoteInput}
                  onChangeText={setCheckInNoteInput}
                  multiline={true}
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Image Photo Capture Box with Sci-Fi AI Scanning Effect */}
              <View style={styles.inputGroup}>
                <BaseText style={styles.inputLabel}>Hình ảnh thực tế check-in *</BaseText>
                {checkInImageUri ? (
                  <View style={{ gap: 8 }}>
                    <View style={{
                      position: 'relative',
                      width: '100%',
                      height: 200,
                      borderRadius: 12,
                      overflow: 'hidden',
                      backgroundColor: '#0F172A',
                      borderWidth: 2,
                      borderColor: aiResult?.hasUniform ? '#10B981' : (isAiScanning ? '#38BDF8' : '#F97316'),
                      justifyContent: 'center',
                      alignItems: 'center'
                    }}>
                      <Image source={{ uri: checkInImageUri }} style={{ width: '100%', height: 200, resizeMode: 'cover' }} />

                      {/* Sci-Fi HUD Viewfinder Brackets */}
                      <View style={{ position: 'absolute', top: 8, left: 8, width: 18, height: 18, borderTopWidth: 2.5, borderLeftWidth: 2.5, borderColor: '#00FFCC', zIndex: 15 }} />
                      <View style={{ position: 'absolute', top: 8, right: 8, width: 18, height: 18, borderTopWidth: 2.5, borderRightWidth: 2.5, borderColor: '#00FFCC', zIndex: 15 }} />
                      <View style={{ position: 'absolute', bottom: 8, left: 8, width: 18, height: 18, borderBottomWidth: 2.5, borderLeftWidth: 2.5, borderColor: '#00FFCC', zIndex: 15 }} />
                      <View style={{ position: 'absolute', bottom: 8, right: 8, width: 18, height: 18, borderBottomWidth: 2.5, borderRightWidth: 2.5, borderColor: '#00FFCC', zIndex: 15 }} />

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
                          opacity: isAiScanning ? 1 : 0,
                          transform: [{
                            translateY: laserAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0, 195],
                            })
                          }]
                        }}
                      />

                      {isAiScanning && (
                        <View style={{
                          position: 'absolute', top: 10, alignSelf: 'center',
                          backgroundColor: 'rgba(15, 23, 42, 0.88)',
                          paddingHorizontal: 12, paddingVertical: 4, borderRadius: 16,
                          borderWidth: 1, borderColor: '#00FFCC',
                          flexDirection: 'row', alignItems: 'center', gap: 6, zIndex: 30
                        }}>
                          <ActivityIndicator size="small" color="#00FFCC" />
                          <BaseText style={{ color: '#00FFCC', fontSize: 11, fontWeight: '800' }}>
                            AI SCANNING TH79 LOGO...
                          </BaseText>
                        </View>
                      )}

                      <TouchableOpacity
                        style={styles.retakeBtn}
                        disabled={isAiScanning}
                        onPress={handleTakePicture}
                      >
                        <Ionicons name="camera-reverse" size={18} color="#ffffff" />
                        <BaseText style={styles.retakeBtnText}>Chụp lại ảnh khác</BaseText>
                      </TouchableOpacity>
                    </View>

                    {/* AI Result Notification Banner */}
                    {isAiScanning ? (
                      <View style={{ backgroundColor: '#0F172A', borderWidth: 1, borderColor: '#38BDF8', borderRadius: 8, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <ActivityIndicator size="small" color="#38BDF8" />
                        <BaseText style={{ color: '#38BDF8', fontSize: 12, fontWeight: '700', flex: 1 }}>
                          AI YOLO: Đang quét phân tích logo đồng phục...
                        </BaseText>
                      </View>
                    ) : aiResult ? (
                      aiResult.hasUniform ? (
                        <View style={{ backgroundColor: '#064E3B', borderWidth: 1, borderColor: '#34D399', borderRadius: 8, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Ionicons name="checkmark-circle" size={18} color="#34D399" />
                          <BaseText style={{ color: '#ECFDF5', fontSize: 12, fontWeight: '700', flex: 1 }}>
                            🟢 AI YOLO: ĐÃ XÁC THỰC ĐỒNG PHỤC ({aiResult.confidence}%)
                          </BaseText>
                        </View>
                      ) : (
                        <View style={{ backgroundColor: '#7C2D12', borderWidth: 1, borderColor: '#FB923C', borderRadius: 8, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Ionicons name="warning" size={18} color="#FDBA74" />
                          <BaseText style={{ color: '#FFF7ED', fontSize: 12, fontWeight: '700', flex: 1 }}>
                            ⚠️ AI YOLO: Chưa nhận diện được logo. Quản lý sẽ duyệt thủ công cho bạn!
                          </BaseText>
                        </View>
                      )
                    ) : null}
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.cameraBox}
                    onPress={handleTakePicture}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="camera" size={36} color={colors.primary} />
                    <BaseText style={styles.cameraBoxText}>Bấm để chụp ảnh cửa hàng</BaseText>
                  </TouchableOpacity>
                )}
              </View>
            </ScrollView>

            {/* Modal Submit Footer */}
            <View style={[
              styles.modalFooter,
              { paddingBottom: 16 + Math.max(insets.bottom, Platform.OS === 'android' ? 24 : 0) }
            ]}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setCheckInModalVisible(false)}
                disabled={submitting}
              >
                <BaseText style={styles.cancelBtnText}>Hủy</BaseText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.submitBtn, { backgroundColor: colors.primary }, (submitting || isAiScanning) && { opacity: 0.6 }]}
                onPress={handleSubmitCheckIn}
                disabled={submitting || isAiScanning}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : isAiScanning ? (
                  <>
                    <ActivityIndicator size="small" color="#ffffff" />
                    <BaseText style={styles.submitBtnText}>⏳ ĐANG QUÉT AI...</BaseText>
                  </>
                ) : (
                  <>
                    <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                    <BaseText style={styles.submitBtnText}>Xác nhận Check-in</BaseText>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Full Screen Photo Viewer Modal */}
      <Modal
        visible={!!fullScreenImage}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setFullScreenImage(null)}
      >
        <View style={styles.fullScreenImageOverlay}>
          <TouchableOpacity style={styles.fullScreenCloseBtn} onPress={() => setFullScreenImage(null)}>
            <Ionicons name="close-circle" size={36} color="#FFF" />
          </TouchableOpacity>
          {fullScreenImage && (
            <Image source={{ uri: fullScreenImage }} style={styles.fullScreenImage} resizeMode="contain" />
          )}
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBanner: {
    paddingHorizontal: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 4,
  },
  headerProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 4,
  },
  headerAvatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFF',
  },
  headerAvatarImage: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#FFF',
    resizeMode: 'cover',
  },
  headerAvatarText: {
    fontSize: 16,
    color: '#FFF',
    fontWeight: 'bold',
  },
  headerProfileTexts: {
    marginLeft: 10,
    flex: 1,
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#FFF',
  },
  headerSubtitle: {
    fontSize: 11.5,
    color: 'rgba(255, 255, 255, 0.85)',
    fontWeight: '600',
    marginTop: 2,
  },

  /* Compact Summary Bar */
  summaryBarWrapper: {
    paddingHorizontal: 16,
    marginTop: -12,
    zIndex: 30,
  },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  summaryBarText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#1E293B',
    marginLeft: 6,
  },
  dotDivider: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginHorizontal: 8,
  },

  /* Map Container & Floating Overlay Toolbars */
  mapContainerFull: {
    flex: 1,
    width: '100%',
    position: 'relative',
    marginTop: 0,
  },
  mapContainer: {
    height: 240,
    width: '100%',
    position: 'relative',
    marginTop: 6,
  },
  mapContainerExpanded: {
    flex: 1,
    height: '100%',
    marginTop: 6,
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  myLocationPillBtn: {
    position: 'absolute',
    top: 10,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  myLocationPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  mapRightToolbar: {
    position: 'absolute',
    top: 10,
    right: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 4,
    paddingHorizontal: 4,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  toolbarBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  toolbarBtnText: {
    fontSize: 9.5,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2,
  },
  toolbarDivider: {
    height: 1,
    width: 20,
    backgroundColor: '#F1F5F9',
    marginVertical: 2,
  },
  markerPin: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 4,
  },
  markerText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },

  /* Timeline Section */
  timelineSection: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    marginTop: -12,
    paddingTop: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 5,
  },
  timelineSectionExpanded: {
    position: 'absolute',
    top: 90,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 80,
    marginTop: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 10,
  },
  grabBarHandleTouch: {
    paddingVertical: 6,
    width: '100%',
    alignItems: 'center',
  },
  grabBarHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
  },
  timelineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginBottom: 6,
  },
  timelineTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  expandedBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  expandedBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#047857',
  },
  timelineSubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 1,
  },
  headerActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderBox: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  loaderText: {
    marginTop: 8,
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '600',
  },
  timelineScroll: {
    paddingHorizontal: 16,
    paddingBottom: 70,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 30,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#475569',
    marginTop: 8,
  },
  emptySub: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  timelineItemCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  timelineLeftBar: {
    alignItems: 'center',
    width: 28,
    marginRight: 8,
  },
  timelineNode: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineNodeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: '#E2E8F0',
    marginTop: 4,
  },
  timelineContent: {
    flex: 1,
  },
  timelineTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  customerNameText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
  },
  timeTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  addressText: {
    fontSize: 12,
    color: '#475569',
    marginTop: 3,
    lineHeight: 16,
  },
  noteText: {
    fontSize: 11.5,
    color: '#64748B',
    fontStyle: 'italic',
    marginTop: 3,
  },
  timelineThumbnail: {
    width: '100%',
    height: 90,
    borderRadius: 8,
    resizeMode: 'cover',
  },
  zoomImageBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },

  /* Floating FAB Button */
  floatingFabContainer: {
    position: 'absolute',
    bottom: 12,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 99,
  },
  floatingActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  floatingRouteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  floatingRouteBtnText: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
  },
  floatingCheckInBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 22,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 6,
  },
  floatingCheckInBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },

  /* Sheet Modal Overlay */
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetBackdropTouch: {
    flex: 1,
  },
  timelineSheetCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    height: '65%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  timelineSheetCardExpanded: {
    height: '92%',
  },

  /* Full Screen Photo Viewer Modal */
  fullScreenImageOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullScreenCloseBtn: {
    position: 'absolute',
    top: 44,
    right: 20,
    zIndex: 100,
  },
  fullScreenImage: {
    width: '100%',
    height: '80%',
  },

  /* Modal Form Styles */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  modalTitleText: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0f172a',
  },
  modalBody: {
    padding: 16,
  },
  gpsLocationBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  gpsBoxLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#047857',
    letterSpacing: 0.5,
  },
  gpsBoxAddress: {
    fontSize: 12,
    fontWeight: '600',
    color: '#065f46',
    marginTop: 2,
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0f172a',
  },
  cameraBox: {
    height: 120,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
  },
  cameraBoxText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 8,
  },
  imagePreviewContainer: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  imagePreview: {
    width: '100%',
    height: 160,
    resizeMode: 'cover',
  },
  retakeBtn: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    zIndex: 35,
  },
  retakeBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  modalFooter: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748b',
  },
  submitBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
});
