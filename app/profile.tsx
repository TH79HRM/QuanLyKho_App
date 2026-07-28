import React from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  Image,
  Animated,
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import Toast from 'react-native-toast-message';
import BaseText from '../components/ui/BaseText';
import BaseCard from '../components/ui/BaseCard';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import { API_URL } from '../src/config/env';

const getFullAvatarUrl = (path: string | null | undefined) => {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  const cleanBase = API_URL.replace(/\/api\/?$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
};

const getRoleLabel = (role: string | undefined) => {
  switch (role?.toUpperCase()) {
    case 'ADMIN':
      return 'Quản trị viên (Admin)';
    case 'SALES':
      return 'Nhân viên kinh doanh (Sales)';
    case 'DELIVERY':
      return 'Nhân viên giao nhận';
    case 'WAREHOUSE':
      return 'Thủ kho (Warehouse)';
    default:
      return role || 'Nhân viên hệ thống';
  }
};

export default function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const { colorTheme, toggleColorTheme, colors } = useTheme();
  const { user, logout, checkAuth } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const avatarUrl = getFullAvatarUrl(user?.avatarUrl);

  // Edit Profile States
  const [editModalVisible, setEditModalVisible] = React.useState(false);
  const [editName, setEditName] = React.useState('');
  const [editPhone, setEditPhone] = React.useState('');
  const [selectedAvatarUri, setSelectedAvatarUri] = React.useState<string | null>(null);
  const [editSubmitting, setEditSubmitting] = React.useState(false);

  // Change Password States
  const [pwModalVisible, setPwModalVisible] = React.useState(false);
  const [currentPw, setCurrentPw] = React.useState('');
  const [newPw, setNewPw] = React.useState('');
  const [confirmPw, setConfirmPw] = React.useState('');
  const [showCurrentPw, setShowCurrentPw] = React.useState(false);
  const [showNewPw, setShowNewPw] = React.useState(false);
  const [showConfirmPw, setShowConfirmPw] = React.useState(false);
  const [pwSubmitting, setPwSubmitting] = React.useState(false);

  // Smooth custom theme switcher animation
  const toggleAnim = React.useRef(new Animated.Value(colorTheme === 'green' ? 0 : 1)).current;

  React.useEffect(() => {
    Animated.timing(toggleAnim, {
      toValue: colorTheme === 'green' ? 0 : 1,
      duration: 250,
      useNativeDriver: false,
    }).start();
  }, [colorTheme]);

  // Interpolations for smooth transitions
  const knobPosition = toggleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [2, 24],
  });

  const trackColor = toggleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['#E8F5E9', '#FFEBEE'],
  });

  const knobColor = toggleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['#1B5E20', '#C62828'],
  });

  // Password Strength Evaluator
  const getPasswordStrength = (password: string) => {
    if (!password) return { score: 0, label: '', color: '#CBD5E1' };
    let score = 0;
    if (password.length >= 6) score += 1;
    if (/[A-Z]/.test(password) || /[0-9]/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;

    switch (score) {
      case 1:
        return { score: 1, label: 'Yêu', color: '#EF4444' };
      case 2:
        return { score: 2, label: 'Trung bình', color: '#F59E0B' };
      case 3:
        return { score: 3, label: 'Mạnh', color: '#10B981' };
      default:
        return { score: 0, label: '', color: '#CBD5E1' };
    }
  };

  const pwStrength = getPasswordStrength(newPw);

  const handleLanguageChange = (lang: string) => {
    i18n.changeLanguage(lang);
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  // Open Edit Profile Modal
  const handleOpenEditModal = () => {
    setEditName(user?.name || '');
    setEditPhone(user?.phone || '');
    setSelectedAvatarUri(null);
    setEditModalVisible(true);
  };

  // Choose Avatar from device library
  const handleSelectAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Quyền truy cập', 'Vui lòng cấp quyền truy cập thư viện ảnh để cập nhật ảnh đại diện.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      setSelectedAvatarUri(result.assets[0].uri);
    }
  };

  // Save profile changes
  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Lỗi',
        text2: 'Vui lòng nhập họ và tên',
      });
      return;
    }

    setEditSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('fullName', editName.trim());
      formData.append('phone', editPhone.trim());

      if (selectedAvatarUri) {
        const uri = selectedAvatarUri;
        const uriParts = uri.split('.');
        const fileType = uriParts[uriParts.length - 1] || 'jpg';
        
        formData.append('avatar', {
          uri: Platform.OS === 'android' ? uri : uri.replace('file://', ''),
          name: `avatar_${Date.now()}.${fileType}`,
          type: `image/${fileType}`,
        } as any);
      }

      await api.put('/auth/update-profile', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      // Reload auth user store state from server
      await checkAuth();

      Toast.show({
        type: 'success',
        text1: 'Thành công',
        text2: 'Cập nhật thông tin cá nhân thành công',
      });
      setEditModalVisible(false);
    } catch (error: any) {
      const errMsg = error?.response?.data?.message || error?.message || 'Cập nhật thông tin thất bại';
      Toast.show({
        type: 'error',
        text1: 'Lỗi',
        text2: errMsg,
      });
    } finally {
      setEditSubmitting(false);
    }
  };

  // Save new password
  const handleSavePassword = async () => {
    if (!currentPw) {
      Toast.show({
        type: 'error',
        text1: 'Lỗi',
        text2: 'Vui lòng nhập mật khẩu hiện tại',
      });
      return;
    }
    if (newPw.length < 6) {
      Toast.show({
        type: 'error',
        text1: 'Lỗi',
        text2: 'Mật khẩu mới phải có ít nhất 6 ký tự',
      });
      return;
    }
    if (newPw !== confirmPw) {
      Toast.show({
        type: 'error',
        text1: 'Lỗi',
        text2: 'Xác nhận mật khẩu mới không trùng khớp',
      });
      return;
    }

    setPwSubmitting(true);
    try {
      await api.put('/auth/change-password', {
        currentPassword: currentPw,
        newPassword: newPw,
      });

      Toast.show({
        type: 'success',
        text1: 'Thành công',
        text2: 'Đổi mật khẩu thành công',
      });

      // Reset states and close modal
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setPwModalVisible(false);
    } catch (error: any) {
      const errMsg = error?.response?.data?.message || error?.message || 'Đổi mật khẩu thất bại';
      Toast.show({
        type: 'error',
        text1: 'Lỗi',
        text2: errMsg,
      });
    } finally {
      setPwSubmitting(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: '#F8FAFC', paddingBottom: insets.bottom }]}>
      {/* 1. Curved Top Header Banner */}
      <View
        style={[
          styles.headerBanner,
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
            <Ionicons name="arrow-back" size={22} color="#FFF" />
          </TouchableOpacity>
          <BaseText style={styles.headerTitle}>Trang cá nhân & Cài đặt</BaseText>
          <TouchableOpacity onPress={() => router.replace('/(tabs)/home')} style={styles.navBtn}>
            <Ionicons name="home-outline" size={20} color="#FFF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. Scrollable Overlapping Content View */}
      <ScrollView
        style={{ zIndex: 10 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <BaseCard style={styles.mainCard}>
          
          {/* User Profile Info Row */}
          <View style={styles.profileRow}>
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
            ) : (
              <View style={[styles.avatarCircle, { backgroundColor: colors.primary }]}>
                <BaseText style={styles.avatarText}>
                  {user?.name?.charAt(0).toUpperCase() || 'N'}
                </BaseText>
              </View>
            )}
            <View style={styles.profileTexts}>
              <BaseText variant="h2" style={styles.profileName}>
                {user?.name || 'Nhật Anh'}
              </BaseText>
              
              {/* Separate Role / Title Tag */}
              <View style={styles.roleTagWrapper}>
                <View style={[styles.roleBadge, { backgroundColor: colorTheme === 'green' ? '#E8F5E9' : '#FFEBEE' }]}>
                  <BaseText style={[styles.roleBadgeText, { color: colors.primary }]}>
                    {getRoleLabel(user?.role)}
                  </BaseText>
                </View>
              </View>

              <BaseText variant="caption" color="textSecondary" style={styles.profileEmail}>
                {user?.email || 'nhatanh@gmail.com'}
              </BaseText>
            </View>
          </View>

          <View style={[styles.divider, { marginVertical: 12 }]} />

          {/* Settings Options List */}
          <View style={styles.optionsList}>
            {/* Option: Thông tin cá nhân (Opens Edit Modal) */}
            <TouchableOpacity style={styles.settingsItemRow} activeOpacity={0.7} onPress={handleOpenEditModal}>
              <View style={styles.settingsItemLeft}>
                <Ionicons name="person-outline" size={20} color="#64748B" />
                <BaseText variant="body" style={styles.settingsItemLabel}>Thông tin cá nhân</BaseText>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
            </TouchableOpacity>

            {/* Option: Ngôn ngữ */}
            <TouchableOpacity 
              style={styles.settingsItemRow} 
              activeOpacity={0.7}
              onPress={() => handleLanguageChange(i18n.language === 'vi' ? 'en' : 'vi')}
            >
              <View style={styles.settingsItemLeft}>
                <Ionicons name="globe-outline" size={20} color="#64748B" />
                <BaseText variant="body" style={styles.settingsItemLabel}>Ngôn ngữ</BaseText>
              </View>
              <View style={styles.settingsItemRight}>
                <BaseText variant="body" color="textSecondary" style={{ marginRight: 4, fontSize: 13 }}>
                  {i18n.language === 'vi' ? 'Tiếng Việt' : 'English'}
                </BaseText>
                <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
              </View>
            </TouchableOpacity>

            {/* Option: Đổi mật khẩu */}
            <TouchableOpacity style={styles.settingsItemRow} activeOpacity={0.7} onPress={() => setPwModalVisible(true)}>
              <View style={styles.settingsItemLeft}>
                <Ionicons name="key-outline" size={20} color="#64748B" />
                <BaseText variant="body" style={styles.settingsItemLabel}>Đổi mật khẩu</BaseText>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
            </TouchableOpacity>

            {/* Option: Phân quyền ứng dụng (Mobile App Permissions - Chỉ SUPER_ADMIN & DIRECTOR) */}
            {(user?.role === 'SUPER_ADMIN' || user?.role === 'DIRECTOR') && (
              <TouchableOpacity
                style={styles.settingsItemRow}
                activeOpacity={0.7}
                onPress={() => router.push('/app-permissions' as any)}
              >
                <View style={styles.settingsItemLeft}>
                  <Ionicons name="shield-checkmark-outline" size={20} color={colors.primary} />
                  <BaseText variant="body" style={[styles.settingsItemLabel, { fontWeight: '700', color: colors.primary }]}>
                    Phân quyền ứng dụng di động
                  </BaseText>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.primary} />
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.divider} />

          {/* Interface / Custom Theme Section */}
          <View style={styles.themeSection}>
            <BaseText variant="h3" style={styles.sectionHeader}>Giao diện</BaseText>
            
            {/* Theme Toggle Row */}
            <View style={styles.themeItemRow}>
              <View style={{ flex: 1 }}>
                <BaseText variant="body" style={styles.themeItemLabel}>Theme: Forest Green / Crimson Red</BaseText>
              </View>
              
              {/* Premium Smooth Toggle Switch */}
              <TouchableOpacity onPress={() => toggleColorTheme()} activeOpacity={0.85}>
                <Animated.View style={[styles.switchTrack, { backgroundColor: trackColor }]}>
                  <Animated.View style={[styles.switchKnob, { left: knobPosition, backgroundColor: knobColor }]} />
                </Animated.View>
              </TouchableOpacity>
            </View>

            {/* Version Row */}
            <View style={styles.themeItemRow}>
              <BaseText variant="body" style={styles.themeItemLabel}>Phiên bản</BaseText>
              <BaseText variant="body" style={styles.versionText}>1.0.0</BaseText>
            </View>
          </View>

          <View style={[styles.divider, { marginVertical: 8 }]} />

          {/* 3. Large Red Bordered Logout Button */}
          <TouchableOpacity onPress={handleLogout} style={styles.logoutButton} activeOpacity={0.85}>
            <BaseText style={styles.logoutText}>Đăng xuất</BaseText>
          </TouchableOpacity>

        </BaseCard>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        visible={editModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
            style={styles.modalContentWrapper}
          >
            <BaseCard style={styles.editCard}>
              <View style={styles.editCardHeader}>
                <BaseText variant="h2" style={styles.editCardTitle}>Cập nhật Thông tin cá nhân</BaseText>
                <TouchableOpacity onPress={() => setEditModalVisible(false)} style={styles.closeBtn}>
                  <Ionicons name="close" size={24} color="#64748B" />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={{ maxHeight: 280 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {/* Avatar Uploader Section */}
                <View style={styles.avatarUploadContainer}>
                  <TouchableOpacity onPress={handleSelectAvatar} activeOpacity={0.8} style={styles.avatarUploadWrapper}>
                    {selectedAvatarUri ? (
                      <Image source={{ uri: selectedAvatarUri }} style={styles.uploadAvatarImage} />
                    ) : avatarUrl ? (
                      <Image source={{ uri: avatarUrl }} style={styles.uploadAvatarImage} />
                    ) : (
                      <View style={[styles.avatarCircleLarge, { backgroundColor: colors.primary }]}>
                        <BaseText style={styles.avatarTextLarge}>
                          {user?.name?.charAt(0).toUpperCase() || 'N'}
                        </BaseText>
                      </View>
                    )}
                    <View style={[styles.cameraIconBadge, { backgroundColor: colors.primary }]}>
                      <Ionicons name="camera" size={14} color="#FFF" />
                    </View>
                  </TouchableOpacity>
                  <BaseText variant="caption" style={{ marginTop: 8, color: '#64748B' }}>
                    Nhấp để tải lên ảnh đại diện mới
                  </BaseText>
                </View>

                {/* Input: Họ tên */}
                <View style={styles.editFormGroup}>
                  <BaseText style={styles.editLabel}>Họ và tên *</BaseText>
                  <TextInput
                    value={editName}
                    onChangeText={setEditName}
                    placeholder="Nhập họ và tên..."
                    style={styles.editInput}
                  />
                </View>

                {/* Input: Số điện thoại */}
                <View style={styles.editFormGroup}>
                  <BaseText style={styles.editLabel}>Số điện thoại</BaseText>
                  <TextInput
                    value={editPhone}
                    onChangeText={setEditPhone}
                    placeholder="Nhập số điện thoại..."
                    keyboardType="phone-pad"
                    style={styles.editInput}
                  />
                </View>
              </ScrollView>

              {/* Modal Actions */}
              <View style={styles.editModalFooter}>
                <TouchableOpacity
                  onPress={() => setEditModalVisible(false)}
                  style={[styles.editFooterBtn, styles.editBtnCancel]}
                >
                  <BaseText style={{ color: '#475569', fontWeight: '700', fontSize: 13 }}>Hủy</BaseText>
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={editSubmitting}
                  onPress={handleSaveProfile}
                  style={[styles.editFooterBtn, styles.editBtnSubmit, { backgroundColor: '#1B5E20' }]}
                >
                  {editSubmitting ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <BaseText style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Lưu</BaseText>
                  )}
                </TouchableOpacity>
              </View>
            </BaseCard>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Change Password Modal */}
      <Modal
        visible={pwModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPwModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
            style={styles.modalContentWrapper}
          >
            <BaseCard style={styles.editCard}>
              <View style={styles.editCardHeader}>
                <BaseText variant="h2" style={styles.editCardTitle}>Đổi mật khẩu tài khoản</BaseText>
                <TouchableOpacity onPress={() => setPwModalVisible(false)} style={styles.closeBtn}>
                  <Ionicons name="close" size={24} color="#64748B" />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={{ maxHeight: 280 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {/* Input: Mật khẩu hiện tại */}
                <View style={styles.editFormGroup}>
                  <BaseText style={styles.editLabel}>Mật khẩu hiện tại *</BaseText>
                  <View style={styles.passwordInputContainer}>
                    <TextInput
                      value={currentPw}
                      onChangeText={setCurrentPw}
                      secureTextEntry={!showCurrentPw}
                      placeholder="Nhập mật khẩu hiện tại..."
                      style={styles.passwordInputControl}
                    />
                    <TouchableOpacity onPress={() => setShowCurrentPw(!showCurrentPw)} style={styles.passwordEyeBtn}>
                      <Ionicons name={showCurrentPw ? "eye-off-outline" : "eye-outline"} size={18} color="#64748B" />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Input: Mật khẩu mới */}
                <View style={styles.editFormGroup}>
                  <BaseText style={styles.editLabel}>Mật khẩu mới (Từ 6 ký tự) *</BaseText>
                  <View style={styles.passwordInputContainer}>
                    <TextInput
                      value={newPw}
                      onChangeText={setNewPw}
                      secureTextEntry={!showNewPw}
                      placeholder="Nhập mật khẩu mới..."
                      style={styles.passwordInputControl}
                    />
                    <TouchableOpacity onPress={() => setShowNewPw(!showNewPw)} style={styles.passwordEyeBtn}>
                      <Ionicons name={showNewPw ? "eye-off-outline" : "eye-outline"} size={18} color="#64748B" />
                    </TouchableOpacity>
                  </View>

                  {/* Password Strength Indicator */}
                  {newPw.length > 0 && (
                    <View style={styles.strengthIndicatorRow}>
                      <View style={styles.strengthBars}>
                        <View style={[styles.strengthBar, { backgroundColor: pwStrength.score >= 1 ? pwStrength.color : '#E2E8F0' }]} />
                        <View style={[styles.strengthBar, { backgroundColor: pwStrength.score >= 2 ? pwStrength.color : '#E2E8F0' }]} />
                        <View style={[styles.strengthBar, { backgroundColor: pwStrength.score >= 3 ? pwStrength.color : '#E2E8F0' }]} />
                      </View>
                      <BaseText variant="caption" style={{ color: pwStrength.color, fontWeight: '700', fontSize: 11, marginLeft: 8 }}>
                        {pwStrength.label}
                      </BaseText>
                    </View>
                  )}
                </View>

                {/* Input: Xác nhận mật khẩu mới */}
                <View style={styles.editFormGroup}>
                  <BaseText style={styles.editLabel}>Xác nhận mật khẩu mới *</BaseText>
                  <View style={styles.passwordInputContainer}>
                    <TextInput
                      value={confirmPw}
                      onChangeText={setConfirmPw}
                      secureTextEntry={!showConfirmPw}
                      placeholder="Xác nhận mật khẩu mới..."
                      style={styles.passwordInputControl}
                    />
                    <TouchableOpacity onPress={() => setShowConfirmPw(!showConfirmPw)} style={styles.passwordEyeBtn}>
                      <Ionicons name={showConfirmPw ? "eye-off-outline" : "eye-outline"} size={18} color="#64748B" />
                    </TouchableOpacity>
                  </View>
                  {confirmPw.length > 0 && newPw !== confirmPw && (
                    <BaseText variant="caption" style={{ color: '#EF4444', marginTop: 4, fontWeight: '600' }}>
                      * Xác nhận mật khẩu mới không trùng khớp
                  </BaseText>
                  )}
                </View>
              </ScrollView>

              {/* Modal Actions */}
              <View style={styles.editModalFooter}>
                <TouchableOpacity
                  onPress={() => setPwModalVisible(false)}
                  style={[styles.editFooterBtn, styles.editBtnCancel]}
                >
                  <BaseText style={{ color: '#475569', fontWeight: '700', fontSize: 13 }}>Hủy</BaseText>
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={pwSubmitting}
                  onPress={handleSavePassword}
                  style={[styles.editFooterBtn, styles.editBtnSubmit, { backgroundColor: '#1B5E20' }]}
                >
                  {pwSubmitting ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <BaseText style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Lưu</BaseText>
                  )}
                </TouchableOpacity>
              </View>
            </BaseCard>
          </KeyboardAvoidingView>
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
    fontSize: 18,
    fontWeight: '800',
    color: '#FFF',
  },
  scrollContent: {
    paddingHorizontal: 16,
    marginTop: 16,
    paddingBottom: 32,
  },
  mainCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
    resizeMode: 'cover',
  },
  avatarText: {
    fontSize: 22,
    color: '#FFF',
    fontWeight: 'bold',
  },
  profileTexts: {
    marginLeft: 16,
    flex: 1,
  },
  profileName: {
    fontWeight: 'bold',
    fontSize: 17,
    color: '#0F172A',
  },
  roleTagWrapper: {
    flexDirection: 'row',
    marginTop: 4,
  },
  roleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  roleBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  profileEmail: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 4,
  },
  divider: {
    height: 0.5,
    backgroundColor: '#E2E8F0',
    marginVertical: 16,
  },
  optionsList: {
    marginTop: 4,
  },
  settingsItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
  },
  settingsItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingsItemLabel: {
    marginLeft: 12,
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  settingsItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  themeSection: {
    marginTop: 4,
  },
  sectionHeader: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 12,
  },
  themeItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  themeItemLabel: {
    fontSize: 13.5,
    color: '#475569',
    fontWeight: '500',
  },
  switchTrack: {
    width: 50,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    position: 'relative',
  },
  switchKnob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    position: 'absolute',
    top: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
    elevation: 2,
  },
  versionText: {
    fontSize: 13.5,
    color: '#94A3B8',
    fontWeight: '600',
  },
  logoutButton: {
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FFF',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  logoutText: {
    color: '#EF4444',
    fontWeight: '800',
    fontSize: 15,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalContentWrapper: {
    width: '100%',
    alignItems: 'center',
  },
  editCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
  editCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 0.5,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 10,
    marginBottom: 16,
  },
  editCardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  avatarUploadContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  avatarUploadWrapper: {
    position: 'relative',
  },
  uploadAvatarImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    resizeMode: 'cover',
  },
  avatarCircleLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTextLarge: {
    fontSize: 32,
    color: '#FFF',
    fontWeight: 'bold',
  },
  cameraIconBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFF',
  },
  editFormGroup: {
    marginBottom: 14,
  },
  editLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 6,
  },
  editInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 14,
    color: '#1E293B',
    backgroundColor: '#F8FAFC',
  },
  editModalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    borderTopWidth: 0.5,
    borderTopColor: '#E2E8F0',
    paddingTop: 12,
    marginTop: 8,
  },
  editFooterBtn: {
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: 6,
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 70,
  },
  editBtnCancel: {
    backgroundColor: '#E2E8F0',
  },
  editBtnSubmit: {
    backgroundColor: '#1B5E20',
  },
  closeBtn: {
    padding: 4,
  },
  passwordInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    height: 40,
  },
  passwordInputControl: {
    flex: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#1E293B',
    height: '100%',
  },
  passwordEyeBtn: {
    padding: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  strengthIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  strengthBars: {
    flexDirection: 'row',
    width: 60,
    justifyContent: 'space-between',
  },
  strengthBar: {
    height: 4,
    width: 18,
    borderRadius: 2,
  },
});
