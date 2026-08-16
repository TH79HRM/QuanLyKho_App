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
  note?: string;
  createdAt: string;
  customerName?: string;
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

  // List of check-ins for today
  const [checkIns, setCheckIns] = useState<CheckInPoint[]>([]);

  // Selected check-in point
  const [selectedPoint, setSelectedPoint] = useState<CheckInPoint | null>(null);

  // Check-in Modal Form
  const [checkInModalVisible, setCheckInModalVisible] = useState(false);
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [checkInNoteInput, setCheckInNoteInput] = useState('');
  const [checkInImageUri, setCheckInImageUri] = useState<string | null>(null);
  const [currentCoords, setCurrentCoords] = useState<{ latitude: number; longitude: number; address: string } | null>(null);
  const [gettingLocation, setGettingLocation] = useState(false);

  // Map Default Region (TP.HCM / Hanoi default fallback)
  const [currentRegion, setCurrentRegion] = useState({
    latitude: 10.762622,
    longitude: 106.660172,
    latitudeDelta: 0.05,
    longitudeDelta: 0.05,
  });

  // Fetch today's check-ins from backend
  const fetchTodayCheckIns = async (showLoader = true) => {
    if (showLoader) setLoading(true);
    try {
      const response = await api.get('/gps-checkin/my-route');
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

  // Capture image using Camera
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

      const result = await ImagePicker.launchCameraAsync({
        cameraType: ImagePicker.CameraType.front,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.3,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        if (asset.base64) {
          setCheckInImageUri(`data:image/jpeg;base64,${asset.base64}`);
        } else {
          setCheckInImageUri(asset.uri);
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

      {/* Curved Top Header Banner ("Mái vòm") */}
      <View style={[
        styles.headerBanner,
        {
          backgroundColor: colors.primary,
          paddingTop: Math.max(insets.top, 12),
          paddingBottom: 22,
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
                {user?.name?.charAt(0).toUpperCase() || 'N'}
              </BaseText>
            </View>
          )}
          <View style={styles.headerProfileTexts}>
            <BaseText style={styles.headerTitle}>Tuyến bán hàng & GPS</BaseText>
            <BaseText style={styles.headerSubtitle}>
              {user?.name || 'Nhật Anh'} • {getRoleLabel(user?.role)}
            </BaseText>
          </View>
        </View>
      </View>

      {/* Map View */}
      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          style={styles.map}
          initialRegion={currentRegion}
          showsUserLocation={true}
          showsMyLocationButton={true}
        >
          {/* Draw connecting route line */}
          {polylineCoords.length > 1 && (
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
                { backgroundColor: selectedPoint?._id === point._id ? '#ef4444' : colors.primary }
              ]}>
                <BaseText style={styles.markerText}>{index + 1}</BaseText>
              </View>
            </Marker>
          ))}
        </MapView>

        {/* Map Floating Summary Badge */}
        <View style={styles.mapSummaryBadge}>
          <Ionicons name="location-sharp" size={14} color="#059669" />
          <BaseText style={styles.mapSummaryText}>
            Hôm nay: <BaseText style={{ fontWeight: '800', color: '#059669' }}>{checkIns.length}</BaseText> điểm check-in
          </BaseText>
        </View>
      </View>

      {/* Bottom Timeline List */}
      <View style={styles.timelineSection}>
        <View style={styles.timelineHeader}>
          <BaseText style={styles.timelineTitle}>Lộ trình ghé thăm hôm nay</BaseText>
          <TouchableOpacity onPress={onRefresh} style={styles.refreshBtn}>
            <Ionicons name="refresh-outline" size={18} color="#64748b" />
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.loaderBox}>
            <ActivityIndicator size="small" color={colors.primary} />
            <BaseText style={styles.loaderText}>Đang tải lộ trình GPS...</BaseText>
          </View>
        ) : (
          <ScrollView
            ref={scrollViewRef}
            contentContainerStyle={styles.timelineScroll}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
            }
          >
            {checkIns.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="map-outline" size={40} color="#cbd5e1" />
                <BaseText style={styles.emptyTitle}>Chưa có điểm check-in nào hôm nay</BaseText>
                <BaseText style={styles.emptySub}>
                  Bấm nút "Check-in" ở góc trên để chụp hình và lưu vị trí khi ghé thăm khách hàng.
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
                      isSelected && { borderColor: colors.primary, backgroundColor: '#f0fdf4' }
                    ]}
                    onPress={() => handleSelectPoint(item)}
                    activeOpacity={0.8}
                  >
                    {/* Time Badge */}
                    <View style={styles.timelineLeftBar}>
                      <View style={[styles.timelineNode, isSelected && { backgroundColor: colors.primary }]}>
                        <BaseText style={styles.timelineNodeText}>{index + 1}</BaseText>
                      </View>
                      {index < checkIns.length - 1 && <View style={styles.timelineLine} />}
                    </View>

                    {/* Content */}
                    <View style={styles.timelineContent}>
                      <View style={styles.timelineTitleRow}>
                        <BaseText style={styles.customerNameText} numberOfLines={1}>
                          {item.customerName || `Điểm ghé thăm #${index + 1}`}
                        </BaseText>
                        <BaseText style={styles.timeTag}>{formatTime(item.createdAt)}</BaseText>
                      </View>

                      <BaseText style={styles.addressText} numberOfLines={2}>
                        📍 {item.address}
                      </BaseText>

                      {item.note ? (
                        <BaseText style={styles.noteText} numberOfLines={2}>
                          💬 {item.note}
                        </BaseText>
                      ) : null}

                      {/* Image Preview thumbnail if available */}
                      {item.image ? (
                        <Image source={{ uri: imgUrl }} style={styles.timelineThumbnail} />
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        )}
      </View>

      {/* Floating Bottom Check-in FAB Button */}
      <View style={styles.floatingFabContainer} pointerEvents="box-none">
        <TouchableOpacity
          style={[styles.floatingCheckInBtn, { backgroundColor: colors.primary }]}
          onPress={handleStartCheckIn}
          activeOpacity={0.85}
        >
          <Ionicons name="camera" size={20} color="#FFFFFF" />
          <BaseText style={styles.floatingCheckInBtnText}>Check-in vị trí</BaseText>
        </TouchableOpacity>
      </View>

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

              {/* Image Photo Capture Box */}
              <View style={styles.inputGroup}>
                <BaseText style={styles.inputLabel}>Hình ảnh thực tế check-in *</BaseText>
                {checkInImageUri ? (
                  <View style={styles.imagePreviewContainer}>
                    <Image source={{ uri: checkInImageUri }} style={styles.imagePreview} />
                    <TouchableOpacity
                      style={styles.retakeBtn}
                      onPress={handleTakePicture}
                    >
                      <Ionicons name="camera-reverse" size={18} color="#ffffff" />
                      <BaseText style={styles.retakeBtnText}>Chụp lại</BaseText>
                    </TouchableOpacity>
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
                style={[styles.submitBtn, { backgroundColor: colors.primary }]}
                onPress={handleSubmitCheckIn}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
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
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 5,
    marginBottom: 4,
  },
  headerProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 4,
  },
  headerAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFF',
  },
  headerAvatarImage: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#FFF',
    resizeMode: 'cover',
  },
  headerAvatarText: {
    fontSize: 18,
    color: '#FFF',
    fontWeight: 'bold',
  },
  headerProfileTexts: {
    marginLeft: 12,
    flex: 1,
  },
  headerTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#FFF',
  },
  headerSubtitle: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.85)',
    fontWeight: '600',
    marginTop: 2,
  },
  floatingFabContainer: {
    position: 'absolute',
    bottom: 16,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 99,
  },
  floatingCheckInBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 26,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 8,
  },
  floatingCheckInBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  mapContainer: {
    height: 250,
    width: '100%',
    position: 'relative',
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  markerPin: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  markerText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  mapSummaryBadge: {
    position: 'absolute',
    top: 12,
    left: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  mapSummaryText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  timelineSection: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    marginTop: -12,
    paddingTop: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 4,
  },
  timelineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  timelineTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  refreshBtn: {
    padding: 4,
  },
  loaderBox: {
    paddingVertical: 30,
    alignItems: 'center',
  },
  loaderText: {
    marginTop: 8,
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
  },
  timelineScroll: {
    paddingHorizontal: 16,
    paddingBottom: 75,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#475569',
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12.5,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  timelineItemCard: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  timelineLeftBar: {
    alignItems: 'center',
    width: 32,
    marginRight: 8,
  },
  timelineNode: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#64748b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineNodeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: '#e2e8f0',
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
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0f172a',
    flex: 1,
  },
  timeTag: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  addressText: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
  },
  noteText: {
    fontSize: 12,
    color: '#64748b',
    fontStyle: 'italic',
    marginTop: 4,
  },
  timelineThumbnail: {
    width: '100%',
    height: 120,
    borderRadius: 8,
    marginTop: 8,
    resizeMode: 'cover',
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
  retakeRow: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    gap: 6,
  },
  retakeBtn: {
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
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
