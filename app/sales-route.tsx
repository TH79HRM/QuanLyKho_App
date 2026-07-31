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
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import MapView, { Marker, Polyline } from 'react-native-maps';
import * as ImagePicker from 'expo-image-picker';

import BaseText from '../components/ui/BaseText';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import { API_URL } from '../src/config/env';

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
  note: string;
  createdAt: string;
}

const { width } = Dimensions.get('window');

const getFullImageUrl = (imagePath: string | null | undefined) => {
  if (!imagePath) return '';
  if (imagePath.startsWith('data:') || imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    return imagePath;
  }
  const cleanBase = API_URL.replace(/\/api\/?$/, '');
  const cleanPath = imagePath.replace(/^\/+/, '');
  return `${cleanBase}/${cleanPath}`;
};

import NoPermissionGuard from '../components/ui/NoPermissionGuard';
import { useAppPermissions } from '../hooks/useAppPermissions';

export default function SalesRouteScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView | null>(null);
  const scrollViewRef = useRef<ScrollView | null>(null);
  const { hasPermission, loadingPermissions } = useAppPermissions();


  // States
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  
  // List of check-ins for today
  const [checkIns, setCheckIns] = useState<CheckInPoint[]>([]);

  // Current GPS location for Map view center
  const [currentRegion, setCurrentRegion] = useState({
    latitude: 21.01273, // Default to company location or Hanoi
    longitude: 105.76672,
    latitudeDelta: 0.015,
    longitudeDelta: 0.015,
  });

  // Photo modal states
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null); // base64 string
  const [isCheckInModalOpen, setIsCheckInModalOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [capturedLocation, setCapturedLocation] = useState<{
    latitude: number;
    longitude: number;
    address: string;
  } | null>(null);

  // Detail Modal view photo
  const [activePhotoUrl, setActivePhotoUrl] = useState<string | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<CheckInPoint | null>(null);

  // Fetch current GPS position
  const getGPSCoords = async () => {
    if (!Location) return null;
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return null;
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      return loc.coords;
    } catch (e) {
      console.log('Error getting GPS coords:', e);
      return null;
    }
  };

  // Fetch check-in points from backend
  const fetchTodayRoute = async () => {
    try {
      setLoading(true);
      const d = new Date();
      const todayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const res = await api.get('/gps-checkin/my-route', { params: { date: todayStr } });
      
      if (res.data?.status === 'success') {
        const points = res.data.data || [];
        setCheckIns(points);

        // If there are check-in points, set map focus to the latest point
        if (points.length > 0) {
          const lastPoint = points[points.length - 1];
          setCurrentRegion(prev => ({
            ...prev,
            latitude: lastPoint.latitude,
            longitude: lastPoint.longitude,
          }));
          if (mapRef.current) {
            mapRef.current.animateToRegion({
              latitude: lastPoint.latitude,
              longitude: lastPoint.longitude,
              latitudeDelta: 0.012,
              longitudeDelta: 0.012,
            }, 1000);
          }
        } else {
          // Otherwise, focus on current user GPS location
          const coords = await getGPSCoords();
          if (coords) {
            setCurrentRegion(prev => ({
              ...prev,
              latitude: coords.latitude,
              longitude: coords.longitude,
            }));
            if (mapRef.current) {
              mapRef.current.animateToRegion({
                latitude: coords.latitude,
                longitude: coords.longitude,
                latitudeDelta: 0.015,
                longitudeDelta: 0.015,
              }, 1000);
            }
          }
        }
      }
    } catch (err: any) {
      console.log('Fetch route error:', err);
      Toast.show({
        type: 'error',
        text1: 'Lỗi',
        text2: err.response?.data?.message || 'Không thể tải lộ trình',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchTodayRoute();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchTodayRoute();
  };

  // Open Camera & Capture Photo
  const handleStartCheckIn = async () => {
    try {
      // 1. Request camera permission
      const { status: cameraStatus } = await ImagePicker.requestCameraPermissionsAsync();
      if (cameraStatus !== 'granted') {
        Alert.alert('Quyền máy ảnh', 'Ứng dụng cần quyền sử dụng máy ảnh để chụp hình check-in điểm bán.');
        return;
      }

      // 2. Request Location permission
      if (!Location) {
        Alert.alert('Định vị', 'GPS không khả dụng trên thiết bị này.');
        return;
      }
      const { status: locationStatus } = await Location.requestForegroundPermissionsAsync();
      if (locationStatus !== 'granted') {
        Alert.alert('Quyền định vị', 'Ứng dụng cần quyền định vị GPS để xác định vị trí check-in.');
        return;
      }

      // 3. Start fetching GPS in background
      setSubmitting(true);
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = loc.coords;

      // Reverse geocode to get street address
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

      setCapturedLocation({
        latitude,
        longitude,
        address: addressStr,
      });

      // 4. Open native camera directly (launchCameraAsync)
      setSubmitting(false);
      const cameraResult = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.5,
        base64: true,
      });

      if (!cameraResult.canceled && cameraResult.assets && cameraResult.assets.length > 0) {
        const base64Data = cameraResult.assets[0].base64;
        if (base64Data) {
          setCapturedPhoto(`data:image/jpeg;base64,${base64Data}`);
          setNoteText('');
          setIsCheckInModalOpen(true);
        }
      }
    } catch (e: any) {
      setSubmitting(false);
      console.log('Camera launch error:', e);
      Alert.alert('Lỗi', 'Không thể mở máy ảnh hoặc định vị GPS.');
    }
  };

  // Submit Check-in to Backend
  const submitCheckIn = async () => {
    if (!capturedPhoto || !capturedLocation) return;

    try {
      setSubmitting(true);
      const payload = {
        latitude: capturedLocation.latitude,
        longitude: capturedLocation.longitude,
        address: capturedLocation.address,
        image: capturedPhoto,
        note: noteText.trim() || undefined,
      };

      const res = await api.post('/gps-checkin', payload);
      if (res.data?.status === 'success') {
        Toast.show({
          type: 'success',
          text1: 'Thành công!',
          text2: 'Ghi nhận điểm check-in lộ trình thành công.',
        });
        setIsCheckInModalOpen(false);
        setCapturedPhoto(null);
        setNoteText('');
        fetchTodayRoute();
      }
    } catch (err: any) {
      console.log('Submit check-in error:', err);
      Alert.alert('Lỗi', err.response?.data?.message || 'Không thể lưu check-in.');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle marker focus when user taps on timeline list item or map marker
  const handleFocusPoint = (point: CheckInPoint) => {
    setSelectedPoint(point);
    if (mapRef.current) {
      mapRef.current.animateToRegion({
        latitude: point.latitude,
        longitude: point.longitude,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005,
      }, 1000);
    }

    // Scroll timeline list below to active item
    const idx = checkIns.findIndex(pt => pt._id === point._id);
    if (idx !== -1 && scrollViewRef.current) {
      // scroll estimation: item height + margin is approx 86px
      scrollViewRef.current.scrollTo({ y: idx * 86, animated: true });
    }
  };

  if (!loadingPermissions && !hasPermission('sales_route:view')) {
    return (
      <NoPermissionGuard
        title="Tuyến bán hàng & GPS"
        message="Tài khoản của bạn không có quyền xem dữ liệu tuyến bán hàng & vị trí GPS."
      />
    );
  }

  return (
    <View style={[S.container, { paddingBottom: insets.bottom }]}>
      {/* ══════ HEADER BAR ══════ */}
      <View style={[S.header, { backgroundColor: colors.primary }]}>
        <TouchableOpacity onPress={() => router.back()} style={S.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        <BaseText style={S.headerTitle}>Tuyến bán hàng & Check-in GPS</BaseText>
        <TouchableOpacity onPress={onRefresh} style={S.backBtn}>
          <Ionicons name="refresh-outline" size={24} color="#ffffff" />
        </TouchableOpacity>
      </View>

      {/* ══════ MAP VIEW (TOP SECTION) ══════ */}
      <View style={S.mapContainer}>
        <MapView
          ref={mapRef}
          style={S.map}
          initialRegion={currentRegion}
          showsUserLocation
          showsMyLocationButton
        >
          {/* Check-in markers */}
          {checkIns.map((pt, idx) => {
            const isSelected = selectedPoint?._id === pt._id;
            return (
              <Marker
                key={pt._id}
                coordinate={{ latitude: pt.latitude, longitude: pt.longitude }}
                onPress={() => handleFocusPoint(pt)}
              >
                <View style={S.numberedMarkerContainer}>
                  {/* Glowing bubble containing the big number */}
                  <View style={[
                    S.numberedMarkerBubble,
                    { backgroundColor: isSelected ? '#10b981' : '#ef4444' },
                    isSelected && S.numberedMarkerBubbleActive
                  ]}>
                    <BaseText style={S.numberedMarkerText}>{idx + 1}</BaseText>
                  </View>
                  {/* Pin tail */}
                  <View style={[
                    S.numberedMarkerPointer,
                    { borderTopColor: isSelected ? '#10b981' : '#ef4444' },
                    isSelected && S.numberedMarkerPointerActive
                  ]} />
                </View>
              </Marker>
            );
          })}

          {/* Polyline path connecting the route */}
          {checkIns.length > 1 && (
            <Polyline
              coordinates={checkIns.map(pt => ({ latitude: pt.latitude, longitude: pt.longitude }))}
              strokeColor={colors.primary}
              strokeWidth={3.5}
            />
          )}
        </MapView>
      </View>

      {/* ══════ TIMELINE / ACTIONS (BOTTOM SECTION) ══════ */}
      <View style={S.bottomSheet}>
        <View style={S.bottomSheetHeader}>
          <BaseText style={S.bottomTitle}>Điểm Check-in Hôm Nay ({checkIns.length})</BaseText>
        </View>

        {loading ? (
          <View style={S.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <ScrollView
            ref={scrollViewRef}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={S.scrollContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          >
            {checkIns.length === 0 ? (
              <View style={S.emptyContainer}>
                <Ionicons name="navigate-outline" size={48} color="#cbd5e1" />
                <BaseText style={S.emptyText}>Chưa có điểm check-in nào trong ngày.</BaseText>
                <BaseText style={S.emptySubText}>Ấn nút bên dưới để lưu điểm di chuyển đầu tiên của bạn.</BaseText>
              </View>
            ) : (
              <View style={S.timeline}>
                {checkIns.map((pt, idx) => {
                  const isSelected = selectedPoint?._id === pt._id;
                  return (
                    <TouchableOpacity
                      key={pt._id}
                      style={[S.timelineItem, isSelected && S.timelineItemSelected]}
                      onPress={() => handleFocusPoint(pt)}
                      activeOpacity={0.8}
                    >
                      {/* Left Dot timeline indicator */}
                      <View style={S.timelineLeft}>
                        <View style={[S.timelineNumber, { backgroundColor: isSelected ? '#10b981' : '#cbd5e1' }]}>
                          <BaseText style={S.timelineNumberText}>{idx + 1}</BaseText>
                        </View>
                        {idx < checkIns.length - 1 && <View style={S.timelineLine} />}
                      </View>

                      {/* Content Card */}
                      <View style={S.timelineContent}>
                        <View style={S.timelineHeader}>
                          <BaseText style={S.pointTitle}>{pt.note || `Điểm check-in ${idx + 1}`}</BaseText>
                          <BaseText style={S.pointTime}>{pt.time}</BaseText>
                        </View>
                        <BaseText numberOfLines={2} style={S.pointAddr}>{pt.address}</BaseText>
                      </View>

                      {/* Snap Photo display shortcut */}
                      <TouchableOpacity
                        style={S.photoIconBtn}
                        onPress={() => setActivePhotoUrl(pt.image)}
                      >
                        <Image source={{ uri: getFullImageUrl(pt.image) }} style={S.photoThumbnail} />
                        <View style={S.photoBadgeOverlay}>
                          <Ionicons name="camera" size={10} color="#ffffff" />
                        </View>
                      </TouchableOpacity>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </ScrollView>
        )}

        {/* Sticky bottom check-in button */}
        <View style={[S.actionContainer, { paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 24 : 12) + 8 }]}>
          <TouchableOpacity
            style={[S.checkInBtn, { backgroundColor: colors.primary }]}
            onPress={handleStartCheckIn}
            disabled={submitting}
            activeOpacity={0.9}
          >
            {submitting ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <>
                <Ionicons name="camera" size={20} color="#ffffff" style={{ marginRight: 8 }} />
                <BaseText style={S.checkInBtnText}>CHỤP ẢNH & LƯU VỊ TRÍ</BaseText>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* ══════ MODAL: INPUT CHECK-IN DETAILS ══════ */}
      <Modal
        visible={isCheckInModalOpen}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsCheckInModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={{ flex: 1 }}
        >
          <View style={S.modalOverlay}>
            <View style={S.modalContent}>
              <View style={S.modalHeader}>
                <BaseText style={S.modalTitle}>Lưu điểm check-in</BaseText>
                <TouchableOpacity onPress={() => setIsCheckInModalOpen(false)}>
                  <Ionicons name="close" size={24} color="#64748b" />
                </TouchableOpacity>
              </View>

              <ScrollView contentContainerStyle={S.modalScrollBody} showsVerticalScrollIndicator={false}>
                {/* Photo Snapped Preview */}
                {capturedPhoto && (
                  <View style={S.photoPreviewContainer}>
                    <Image source={{ uri: capturedPhoto }} style={S.photoPreview} />
                  </View>
                )}

                {/* Resolved Location text */}
                <View style={S.locInfoBox}>
                  <Ionicons name="navigate" size={16} color={colors.primary} style={{ marginRight: 6 }} />
                  <BaseText style={S.locInfoText} numberOfLines={2}>
                    {capturedLocation?.address || 'Đang lấy vị trí GPS...'}
                  </BaseText>
                </View>

                {/* Note input */}
                <BaseText style={S.inputLabel}>Tên địa điểm / Ghi chú check-in:</BaseText>
                <TextInput
                  style={S.noteInput}
                  placeholder="Nhập tên đại lý, cửa hàng (VD: Đại lý Minh Phát)"
                  value={noteText}
                  onChangeText={setNoteText}
                  maxLength={100}
                  placeholderTextColor="#94a3b8"
                />
              </ScrollView>

              {/* Modal Actions */}
              <View style={S.modalFooter}>
                <TouchableOpacity
                  style={S.modalCancelBtn}
                  onPress={() => {
                    setIsCheckInModalOpen(false);
                    handleStartCheckIn(); // Re-take photo
                  }}
                >
                  <BaseText style={S.modalCancelBtnText}>Chụp lại</BaseText>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[S.modalSaveBtn, { backgroundColor: colors.primary }]}
                  onPress={submitCheckIn}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <BaseText style={S.modalSaveBtnText}>Lưu & Đăng</BaseText>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ══════ MODAL: VIEW LARGE PHOTO ══════ */}
      <Modal
        visible={!!activePhotoUrl}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setActivePhotoUrl(null)}
      >
        <View style={S.viewerOverlay}>
          <TouchableOpacity style={S.viewerCloseBtn} onPress={() => setActivePhotoUrl(null)}>
            <Ionicons name="close-circle" size={36} color="#ffffff" />
          </TouchableOpacity>
          {activePhotoUrl && (
            <Image
              source={{ uri: getFullImageUrl(activePhotoUrl) }}
              style={S.viewerImage}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>
    </View>
  );
}

const S = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    paddingTop: 44,
    paddingBottom: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 90,
  },
  backBtn: {
    padding: 6,
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
    textAlign: 'center',
    marginHorizontal: 8,
  },
  mapContainer: {
    height: '40%',
    width: '100%',
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  numberedMarkerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 50,
    height: 50,
  },
  numberedMarkerBubble: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2.5,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 3.5,
    elevation: 6,
  },
  numberedMarkerBubbleActive: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 3,
    transform: [{ scale: 1.1 }],
  },
  numberedMarkerText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
  },
  numberedMarkerPointer: {
    width: 0,
    height: 0,
    backgroundColor: 'transparent',
    borderStyle: 'solid',
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -1,
  },
  numberedMarkerPointerActive: {
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 9,
    transform: [{ scale: 1.1 }],
  },
  bottomSheet: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: -20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 5,
  },
  bottomSheetHeader: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: '#f1f5f9',
  },
  bottomTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1e293b',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 80,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#64748b',
    marginTop: 12,
  },
  emptySubText: {
    fontSize: 11.5,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 20,
  },
  timeline: {
    width: '100%',
  },
  timelineItem: {
    flexDirection: 'row',
    marginBottom: 16,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    borderWidth: 0.5,
    borderColor: '#e2e8f0',
  },
  timelineItemSelected: {
    borderColor: '#10b981',
    borderWidth: 1.5,
    backgroundColor: '#f0fdf4',
  },
  timelineLeft: {
    alignItems: 'center',
    marginRight: 10,
  },
  timelineNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineNumberText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: '#cbd5e1',
    marginTop: 6,
  },
  timelineContent: {
    flex: 1,
    justifyContent: 'center',
  },
  timelineHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  pointTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1e293b',
    flex: 1,
    marginRight: 6,
  },
  pointTime: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
  },
  pointAddr: {
    fontSize: 11.5,
    color: '#475569',
    lineHeight: 15,
  },
  photoIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 8,
    overflow: 'hidden',
    marginLeft: 8,
    alignSelf: 'center',
    backgroundColor: '#e2e8f0',
  },
  photoThumbnail: {
    width: '100%',
    height: '100%',
  },
  photoBadgeOverlay: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: 0.5,
    borderTopColor: '#f1f5f9',
  },
  checkInBtn: {
    height: 46,
    borderRadius: 23,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  checkInBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },

  /* Input Modal styling */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 16,
    paddingHorizontal: 20,
    paddingBottom: 24,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: '#f1f5f9',
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  modalScrollBody: {
    paddingVertical: 16,
  },
  photoPreviewContainer: {
    width: '100%',
    height: 180,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 14,
    backgroundColor: '#f1f5f9',
  },
  photoPreview: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  locInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
    borderWidth: 0.5,
    borderColor: '#e2e8f0',
  },
  locInfoText: {
    fontSize: 11.5,
    color: '#475569',
    fontWeight: '600',
    flex: 1,
  },
  inputLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  noteInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  modalCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  modalCancelBtnText: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '700',
  },
  modalSaveBtn: {
    flex: 1.5,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },

  /* Image Viewer Modal */
  viewerOverlay: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerCloseBtn: {
    position: 'absolute',
    top: 40,
    right: 20,
    zIndex: 10,
  },
  viewerImage: {
    width: width,
    height: width * 1.5,
  },
});
