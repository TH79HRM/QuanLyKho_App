import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  Alert,
  Dimensions,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import { Calendar } from 'react-native-calendars';
import dayjs from 'dayjs';

import BaseText from '../components/ui/BaseText';
import BaseButton from '../components/ui/BaseButton';
import ImageZoomModal from '../components/ui/ImageZoomModal';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';

const LEAVE_TYPES = [
  'Nghỉ phép năm',
  'Nghỉ ốm đau / Điều trị',
  'Nghỉ chế độ thai sản',
  'Nghỉ việc riêng (Hiếu, hỉ)',
  'Nghỉ không hưởng lương',
  'Nghỉ dưỡng sức / Phục hồi',
  'Nghỉ lễ / Tết quy định',
];

const pad2 = (n: number) => String(n).padStart(2, '0');

import NoPermissionGuard from '../components/ui/NoPermissionGuard';
import { useAppPermissions } from '../hooks/useAppPermissions';

export default function LeaveScreen() {
  const { colors, spacing, borderRadius } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { hasPermission, loadingPermissions } = useAppPermissions();


  // Tab State
  const [activeTab, setActiveTab] = useState<'create' | 'list'>('create');

  // Form States
  const [leaveType, setLeaveType] = useState('Nghỉ phép năm');
  const [startDate, setStartDate] = useState(new Date());
  const [endDate, setEndDate] = useState(new Date());
  const [reason, setReason] = useState('');
  const [proofImageName, setProofImageName] = useState('');
  const [proofImage, setProofImage] = useState(''); // Base64 or mock image url
  
  // Modal / UI States
  const [isTypeModalOpen, setIsTypeModalOpen] = useState(false);
  const [datePickerTarget, setDatePickerTarget] = useState<'start' | 'end' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isImagePickerOpen, setIsImagePickerOpen] = useState(false);

  // History / List States
  const [leavesList, setLeavesList] = useState<any[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [selectedLeaveDetail, setSelectedLeaveDetail] = useState<any>(null);

  // Zoom Modal States
  const [zoomModalVisible, setZoomModalVisible] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [zoomTitle, setZoomTitle] = useState<string>('');

  // Fetch Leaves History
  const fetchLeavesHistory = useCallback(async () => {
    if (!user?.id) return;
    setListLoading(true);
    try {
      const res = await api.get('/timekeeping/my-leaves');
      if (res.data?.status === 'success') {
        setLeavesList(res.data.data || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setListLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchLeavesHistory();
  }, [fetchLeavesHistory]);

  // Handle Form Submission
  const handleSubmit = async () => {
    if (!reason.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập lý do xin nghỉ.');
      return;
    }

    if (dayjs(endDate).isBefore(dayjs(startDate), 'day')) {
      Alert.alert('Ngày không hợp lệ', 'Ngày kết thúc không được trước ngày bắt đầu.');
      return;
    }

    setSubmitting(true);
    try {
      const startStr = dayjs(startDate).format('DD/MM');
      const endStr = dayjs(endDate).format('DD/MM');
      const dateRangeStr = startStr === endStr ? startStr : `${startStr} - ${endStr}`;

      const payload = {
        employeeId: user?.id,
        leaveType,
        dateRange: dateRangeStr,
        reason: reason.trim(),
        proofImage: proofImage || undefined,
      };

      const res = await api.post('/timekeeping/my-leaves', payload);
      if (res.data?.status === 'success') {
        Toast.show({
          type: 'success',
          text1: 'Gửi đơn thành công!',
          text2: 'Đơn xin nghỉ phép đã được chuyển tới quản trị viên.',
        });
        // Reset form
        setReason('');
        setProofImage('');
        setProofImageName('');
        setStartDate(new Date());
        setEndDate(new Date());
        // Reload list and switch tab
        await fetchLeavesHistory();
        setActiveTab('list');
      } else {
        Toast.show({
          type: 'error',
          text1: 'Lỗi',
          text2: res.data?.message || 'Không thể gửi đơn.',
        });
      }
    } catch (e: any) {
      Toast.show({
        type: 'error',
        text1: 'Lỗi',
        text2: e?.response?.data?.message || 'Đã có lỗi xảy ra.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Simulate picking an image
  const handlePickImage = (type: 'camera' | 'gallery') => {
    setIsImagePickerOpen(false);
    const mockFileName = `IMG_${dayjs().format('YYYYMMDD_HHmmss')}.jpg`;
    setProofImageName(mockFileName);
    // Mock base64 picture of checklist/medical certificate
    setProofImage(
      type === 'camera'
        ? 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=400&q=80' // Medical lab
        : 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=400&q=80' // Relaxing home
    );
    Toast.show({
      type: 'info',
      text1: 'Đính kèm thành công',
      text2: `Đã chọn: ${mockFileName}`,
    });
  };

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return { bg: '#E8F5E9', text: '#2E7D32', label: 'Đã duyệt' };
      case 'REJECTED':
        return { bg: '#FFEBEE', text: '#C62828', label: 'Từ chối' };
      default:
        return { bg: '#FFF8E1', text: '#F57F17', label: 'Chờ duyệt' };
    }
  };

  if (!loadingPermissions && !hasPermission('leave:view_list') && !hasPermission('leave:create')) {
    return (
      <NoPermissionGuard
        title="Đơn nghỉ phép"
        message="Tài khoản của bạn không được cấp quyền quản lý đơn xin nghỉ phép."
      />
    );
  }

  return (
    <View style={[S.root, { backgroundColor: '#F8FAFC' }]}>
      {/* ══════ FIXED TOP HEADER (Curved Dome Header) ══════ */}
      <View
        style={[
          S.hero,
          {
            backgroundColor: colors.primary,
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: 16,
            borderBottomLeftRadius: 16,
            borderBottomRightRadius: 16,
          },
        ]}
      >
        <View style={S.navBar}>
          <TouchableOpacity onPress={() => router.back()} style={S.navBtn}>
            <Ionicons name="arrow-back" size={22} color="#ffffff" />
          </TouchableOpacity>
          <BaseText style={S.navTitle}>Đơn nghỉ phép</BaseText>
          <TouchableOpacity onPress={fetchLeavesHistory} style={S.navBtn}>
            <Ionicons name="refresh-outline" size={20} color="#ffffff" />
          </TouchableOpacity>
        </View>
      </View>

      {/* ══════ MAIN CONTENT CARD WITH BEAUTIFUL CURVE ══════ */}
      <View style={[S.mainContainer, { paddingBottom: insets.bottom }]}>
        {/* TAB CONTROLLERS */}
        <View style={S.tabsHeader}>
          <TouchableOpacity
            style={[S.tabButton, activeTab === 'create' && S.tabButtonActive]}
            onPress={() => setActiveTab('create')}
          >
            <BaseText
              style={[S.tabText, activeTab === 'create' && S.tabTextActive, { color: activeTab === 'create' ? colors.primary : '#6c757d' }]}
            >
              Tạo đơn
            </BaseText>
          </TouchableOpacity>
          <TouchableOpacity
            style={[S.tabButton, activeTab === 'list' && S.tabButtonActive]}
            onPress={() => setActiveTab('list')}
          >
            <BaseText
              style={[S.tabText, activeTab === 'list' && S.tabTextActive, { color: activeTab === 'list' ? colors.primary : '#6c757d' }]}
            >
              Duyệt đơn
            </BaseText>
          </TouchableOpacity>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={S.scrollContent}>
          {activeTab === 'create' ? (
            /* ══════ TẠO ĐƠN TAB ══════ */
            <View style={S.formContainer}>
              {/* LOẠI PHÉP INPUT */}
              <View style={S.fieldContainer}>
                <BaseText style={S.fieldLabel}>Loại phép</BaseText>
                <TouchableOpacity
                  style={[S.pickerBtn, { borderColor: colors.border }]}
                  onPress={() => setIsTypeModalOpen(true)}
                >
                  <BaseText style={S.pickerText}>{leaveType}</BaseText>
                  <Ionicons name="chevron-down" size={18} color="#495057" />
                </TouchableOpacity>
              </View>

              {/* TỪ NGÀY INPUT */}
              <View style={S.fieldContainer}>
                <BaseText style={S.fieldLabel}>Từ ngày</BaseText>
                <TouchableOpacity
                  style={[S.pickerBtn, { borderColor: colors.border }]}
                  onPress={() => setDatePickerTarget('start')}
                >
                  <BaseText style={S.pickerText}>{dayjs(startDate).format('DD/MM/YYYY')}</BaseText>
                  <Ionicons name="calendar-outline" size={18} color="#495057" />
                </TouchableOpacity>
              </View>

              {/* ĐẾN NGÀY INPUT */}
              <View style={S.fieldContainer}>
                <BaseText style={S.fieldLabel}>Đến ngày</BaseText>
                <TouchableOpacity
                  style={[S.pickerBtn, { borderColor: colors.border }]}
                  onPress={() => setDatePickerTarget('end')}
                >
                  <BaseText style={S.pickerText}>{dayjs(endDate).format('DD/MM/YYYY')}</BaseText>
                  <Ionicons name="calendar-outline" size={18} color="#495057" />
                </TouchableOpacity>
              </View>

              {/* LÝ DO INPUT */}
              <View style={S.fieldContainer}>
                <BaseText style={S.fieldLabel}>Lý do</BaseText>
                <TextInput
                  style={[S.reasonInput, { borderColor: colors.border }]}
                  placeholder="Vui lòng nhập lý do xin nghỉ..."
                  value={reason}
                  onChangeText={setReason}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  placeholderTextColor="#adb5bd"
                />
              </View>

              {/* ĐÍNH KÈM MINH CHỨNG */}
              <View style={S.fieldContainer}>
                <BaseText style={S.fieldLabel}>Đính kèm minh chứng (ảnh bệnh án, lý do...)</BaseText>
                <TouchableOpacity
                  style={[S.uploadBtn, { borderColor: colors.border }]}
                  onPress={() => setIsImagePickerOpen(true)}
                >
                  <Ionicons name="image-outline" size={20} color={colors.primary} />
                  <BaseText style={[S.uploadText, { color: proofImageName ? '#212529' : '#6c757d' }]}>
                    {proofImageName || 'Chọn ảnh minh chứng...'}
                  </BaseText>
                </TouchableOpacity>

                {proofImage ? (
                  <View style={S.imagePreviewContainer}>
                    <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    setZoomImageUrl(proofImage);
                    setZoomTitle('Minh chứng đính kèm');
                    setZoomModalVisible(true);
                  }}
                >
                  <Image source={{ uri: proofImage }} style={S.previewImage} />
                </TouchableOpacity>
                    <TouchableOpacity style={S.removeImageBtn} onPress={() => { setProofImage(''); setProofImageName(''); }}>
                      <Ionicons name="close-circle" size={20} color="#dc3545" />
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>

              {/* GỬI ĐƠN BUTTON */}
              <View style={{ marginTop: 10 }}>
                <BaseButton
                  title="GỬI ĐƠN"
                  onPress={handleSubmit}
                  loading={submitting}
                  style={S.submitBtn}
                />
              </View>

              {/* LỊCH SỬ ĐƠN FOOTER */}
              <View style={S.footerHistoryContainer}>
                <BaseText style={S.footerTitle}>Lịch sử đơn gần đây</BaseText>
                {listLoading ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : leavesList.length === 0 ? (
                  <BaseText style={S.emptyText}>Chưa có đơn nghỉ phép nào được tạo.</BaseText>
                ) : (
                  leavesList.slice(0, 3).map((item) => {
                    const statusMeta = getStatusStyle(item.status);
                    return (
                      <View key={item._id} style={S.historyItem}>
                        <View style={S.historyLeft}>
                          <Ionicons name="document-text-outline" size={18} color={colors.primary} />
                          <View style={S.historyInfo}>
                            <BaseText style={S.historyDate}>{item.dateRange}</BaseText>
                            <BaseText style={S.historyType}>{item.leaveType}</BaseText>
                          </View>
                        </View>
                        <View style={[S.statusBadge, { backgroundColor: statusMeta.bg }]}>
                          <BaseText style={[S.statusText, { color: statusMeta.text }]}>
                            {statusMeta.label}
                          </BaseText>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            </View>
          ) : (
            /* ══════ DUYỆT ĐƠN TAB (DANH SÁCH CHI TIẾT CỦA MÌNH) ══════ */
            <View style={S.listContainer}>
              {listLoading ? (
                <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
              ) : leavesList.length === 0 ? (
                <View style={S.emptyList}>
                  <Ionicons name="folder-open-outline" size={48} color="#ced4da" />
                  <BaseText style={S.emptyText}>Danh sách trống</BaseText>
                </View>
              ) : (
                leavesList.map((item) => {
                  const statusMeta = getStatusStyle(item.status);
                  return (
                    <TouchableOpacity
                      key={item._id}
                      style={[S.leaveCard, { borderColor: colors.border }]}
                      onPress={() => setSelectedLeaveDetail(item)}
                    >
                      <View style={S.leaveCardHeader}>
                        <BaseText style={S.leaveCardType}>{item.leaveType}</BaseText>
                        <View style={[S.statusBadge, { backgroundColor: statusMeta.bg }]}>
                          <BaseText style={[S.statusText, { color: statusMeta.text }]}>
                            {statusMeta.label}
                          </BaseText>
                        </View>
                      </View>
                      
                      <View style={S.leaveCardRow}>
                        <Ionicons name="calendar-outline" size={14} color="#6c757d" />
                        <BaseText style={S.leaveCardValue}>Thời gian: {item.dateRange}</BaseText>
                      </View>

                      {item.reason ? (
                        <View style={S.leaveCardRow}>
                          <Ionicons name="chatbox-ellipses-outline" size={14} color="#6c757d" />
                          <BaseText numberOfLines={1} style={S.leaveCardValue}>
                            Lý do: {item.reason}
                          </BaseText>
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          )}
        </ScrollView>
      </View>

      {/* ══════ MODAL SELECT LOẠI PHÉP ══════ */}
      <Modal visible={isTypeModalOpen} transparent animationType="slide">
        <View style={S.modalOverlay}>
          <View style={S.modalContent}>
            <View style={S.modalHeader}>
              <BaseText style={S.modalTitle}>Chọn loại phép</BaseText>
              <TouchableOpacity onPress={() => setIsTypeModalOpen(false)}>
                <Ionicons name="close" size={24} color="#212529" />
              </TouchableOpacity>
            </View>
            {LEAVE_TYPES.map((type) => (
              <TouchableOpacity
                key={type}
                style={S.modalItem}
                onPress={() => {
                  setLeaveType(type);
                  setIsTypeModalOpen(false);
                }}
              >
                <BaseText style={S.modalItemText}>{type}</BaseText>
                {leaveType === type && <Ionicons name="checkmark" size={20} color={colors.primary} />}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* ══════ MODAL DATE PICKER (NATIVE-FREE NẮM GIỮ LỊCH) ══════ */}
      <Modal visible={datePickerTarget !== null} transparent animationType="fade">
        <View style={S.modalOverlay}>
          <View style={[S.modalContent, { paddingBottom: 20 }]}>
            <View style={S.modalHeader}>
              <BaseText style={S.modalTitle}>
                Chọn ngày {datePickerTarget === 'start' ? 'bắt đầu' : 'kết thúc'}
              </BaseText>
              <TouchableOpacity onPress={() => setDatePickerTarget(null)}>
                <Ionicons name="close" size={24} color="#212529" />
              </TouchableOpacity>
            </View>
            <Calendar
              current={dayjs(datePickerTarget === 'start' ? startDate : endDate).format('YYYY-MM-DD')}
              onDayPress={(day) => {
                const pickedDate = new Date(day.timestamp);
                if (datePickerTarget === 'start') {
                  setStartDate(pickedDate);
                } else {
                  setEndDate(pickedDate);
                }
                setDatePickerTarget(null);
              }}
              theme={{
                selectedDayBackgroundColor: colors.primary,
                todayTextColor: colors.primary,
                arrowColor: colors.primary,
              }}
            />
          </View>
        </View>
      </Modal>

      {/* ══════ MODAL IMAGE PICKER SIMULATOR ══════ */}
      <Modal visible={isImagePickerOpen} transparent animationType="slide">
        <View style={S.modalOverlay}>
          <View style={S.modalContent}>
            <View style={S.modalHeader}>
              <BaseText style={S.modalTitle}>Đính kèm minh chứng</BaseText>
              <TouchableOpacity onPress={() => setIsImagePickerOpen(false)}>
                <Ionicons name="close" size={24} color="#212529" />
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={S.actionSheetItem} onPress={() => handlePickImage('camera')}>
              <Ionicons name="camera-outline" size={22} color="#495057" />
              <BaseText style={S.actionSheetText}>Chụp ảnh minh chứng (Mô phỏng)</BaseText>
            </TouchableOpacity>
            <TouchableOpacity style={S.actionSheetItem} onPress={() => handlePickImage('gallery')}>
              <Ionicons name="images-outline" size={22} color="#495057" />
              <BaseText style={S.actionSheetText}>Chọn từ thư viện (Mô phỏng)</BaseText>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ══════ MODAL CHI TIẾT ĐƠN ĐÃ NỘP (Duyệt đơn tab) ══════ */}
      <Modal visible={selectedLeaveDetail !== null} transparent animationType="slide">
        <View style={S.modalOverlay}>
          <View style={S.modalContent}>
            <View style={S.modalHeader}>
              <BaseText style={S.modalTitle}>Chi tiết đơn nghỉ phép</BaseText>
              <TouchableOpacity onPress={() => setSelectedLeaveDetail(null)}>
                <Ionicons name="close" size={24} color="#212529" />
              </TouchableOpacity>
            </View>
            {selectedLeaveDetail && (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
                <View style={S.detailRow}>
                  <BaseText style={S.detailLabel}>Loại phép:</BaseText>
                  <BaseText style={S.detailValue}>{selectedLeaveDetail.leaveType}</BaseText>
                </View>
                <View style={S.detailRow}>
                  <BaseText style={S.detailLabel}>Thời gian:</BaseText>
                  <BaseText style={S.detailValue}>{selectedLeaveDetail.dateRange}</BaseText>
                </View>
                <View style={S.detailRow}>
                  <BaseText style={S.detailLabel}>Trạng thái:</BaseText>
                  <View style={[S.statusBadge, { backgroundColor: getStatusStyle(selectedLeaveDetail.status).bg }]}>
                    <BaseText style={[S.statusText, { color: getStatusStyle(selectedLeaveDetail.status).text }]}>
                      {getStatusStyle(selectedLeaveDetail.status).label}
                    </BaseText>
                  </View>
                </View>
                <View style={{ borderBottomWidth: 0.5, borderBottomColor: '#dee2e6', paddingBottom: 10 }}>
                  <BaseText style={S.detailLabel}>Lý do xin nghỉ:</BaseText>
                  <BaseText style={[S.detailValue, { fontStyle: 'italic', color: '#495057', marginTop: 4 }]}>
                    {selectedLeaveDetail.reason || '—'}
                  </BaseText>
                </View>

                {selectedLeaveDetail.proofImage ? (
                  <View>
                    <BaseText style={[S.detailLabel, { marginBottom: 6 }]}>Minh chứng đính kèm:</BaseText>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => {
                        setZoomImageUrl(selectedLeaveDetail.proofImage);
                        setZoomTitle('Minh chứng đơn xin nghỉ');
                        setZoomModalVisible(true);
                      }}
                    >
                      <Image source={{ uri: selectedLeaveDetail.proofImage }} style={S.detailProofImage} />
                    </TouchableOpacity>
                  </View>
                ) : null}
              </ScrollView>
            )}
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

const { width } = Dimensions.get('window');

const S = StyleSheet.create({
  root: {
    flex: 1,
  },
  hero: {
    paddingHorizontal: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 5,
  },
  navBar: {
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
  navTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#ffffff',
  },
  mainContainer: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  tabsHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f3f5',
  },
  tabButton: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabButtonActive: {
    borderBottomColor: '#198754',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
  },
  tabTextActive: {
    fontWeight: '700',
  },
  scrollContent: {
    padding: 18,
  },
  formContainer: {
    gap: 16,
  },
  fieldContainer: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#495057',
  },
  pickerBtn: {
    height: 44,
    borderWidth: 1,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    backgroundColor: '#f8fafc',
  },
  pickerText: {
    fontSize: 13,
    color: '#212529',
    fontWeight: '500',
  },
  reasonInput: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 13,
    color: '#212529',
    backgroundColor: '#f8fafc',
    minHeight: 80,
  },
  uploadBtn: {
    height: 44,
    borderWidth: 1,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    backgroundColor: '#f8fafc',
  },
  uploadText: {
    fontSize: 13,
    fontWeight: '500',
  },
  imagePreviewContainer: {
    marginTop: 8,
    width: 100,
    height: 100,
    borderRadius: 8,
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  removeImageBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: '#ffffff',
    borderRadius: 10,
  },
  submitBtn: {
    height: 44,
    borderRadius: 22,
    marginTop: 10,
  },
  footerHistoryContainer: {
    marginTop: 24,
    borderTopWidth: 0.5,
    borderTopColor: '#dee2e6',
    paddingTop: 16,
    gap: 12,
  },
  footerTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#343a40',
  },
  emptyText: {
    fontSize: 12,
    color: '#adb5bd',
    textAlign: 'center',
    paddingVertical: 10,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 0.5,
    borderColor: '#e9ecef',
  },
  historyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  historyInfo: {
    gap: 2,
  },
  historyDate: {
    fontSize: 13,
    fontWeight: '700',
    color: '#212529',
  },
  historyType: {
    fontSize: 11,
    color: '#6c757d',
    fontWeight: '500',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  listContainer: {
    gap: 12,
  },
  emptyList: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 10,
  },
  leaveCard: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    backgroundColor: '#ffffff',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  leaveCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  leaveCardType: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#212529',
  },
  leaveCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  leaveCardValue: {
    fontSize: 12,
    color: '#495057',
    fontWeight: '500',
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 30,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 0.5,
    borderBottomColor: '#dee2e6',
    paddingBottom: 12,
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#212529',
  },
  modalItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: '#f1f3f5',
  },
  modalItemText: {
    fontSize: 13.5,
    color: '#343a40',
    fontWeight: '600',
  },
  actionSheetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
    borderBottomWidth: 0.5,
    borderBottomColor: '#f1f3f5',
  },
  actionSheetText: {
    fontSize: 13.5,
    color: '#343a40',
    fontWeight: '600',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 0.5,
    borderBottomColor: '#dee2e6',
    paddingBottom: 10,
  },
  detailLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#6c757d',
  },
  detailValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#212529',
  },
  detailProofImage: {
    width: '100%',
    height: 180,
    borderRadius: 8,
    marginTop: 6,
  },
});
