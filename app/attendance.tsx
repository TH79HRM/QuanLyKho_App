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
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import { Calendar, LocaleConfig } from 'react-native-calendars';

import BaseText from '../components/ui/BaseText';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';

// Config Vietnamese for react-native-calendars
LocaleConfig.locales['vi'] = {
  monthNames: [
    'Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6',
    'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'
  ],
  monthNamesShort: [
    'T1', 'T2', 'T3', 'T4', 'T5', 'T6',
    'T7', 'T8', 'T9', 'T10', 'T11', 'T12'
  ],
  dayNames: ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'],
  dayNamesShort: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
  today: 'Hôm nay'
};
LocaleConfig.defaultLocale = 'vi';

// Dynamic import – works even before native rebuild
let Location: typeof import('expo-location') | null = null;
try { Location = require('expo-location'); } catch { /* no native yet */ }

const STATUS_META: Record<string, { label: string; color: string; bg: string; dot: string }> = {
  DU_CONG: { label: 'Có mặt', color: '#198754', bg: '#d1e7dd', dot: '#198754' },
  DI_TRE: { label: 'Đi trễ', color: '#fd7e14', bg: '#fff3cd', dot: '#198754' },
  VE_SOM: { label: 'Về sớm', color: '#fd7e14', bg: '#fff3cd', dot: '#198754' },
  NGHI_PHEP: { label: 'Nghỉ phép', color: '#0d6efd', bg: '#cfe2ff', dot: '#0d6efd' },
  VANG_KHONG_PHEP: { label: 'Vắng', color: '#dc3545', bg: '#f8d7da', dot: '#dc3545' },
};

function getDayInVN(dateStr: string): number {
  if (!dateStr) return 1;
  const d = new Date(dateStr);
  const vnTime = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours() + 7);
  return vnTime.getDate();
}

const pad2 = (n: number) => String(n).padStart(2, '0');

// Company GPS Geofencing configuration (read from .env)
const COMPANY_LAT = Number(process.env.EXPO_PUBLIC_COMPANY_LAT) || 21.01273;
const COMPANY_LNG = Number(process.env.EXPO_PUBLIC_COMPANY_LNG) || 105.76672;
const MAX_RADIUS_METERS = Number(process.env.EXPO_PUBLIC_MAX_RADIUS_METERS) || 200;

function getDistanceInMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Bán kính Trái Đất (mét)
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) *
    Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // Khoảng cách tính bằng mét
}

export default function AttendanceScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();

  /* ─── Clock ─── */
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  /* ─── GPS ─── */
  const [gpsText, setGpsText] = useState('Đang xác định vị trí...');
  const [gpsCoords, setGpsCoords] = useState('');
  const [distanceToCompany, setDistanceToCompany] = useState<number | null>(null);

  const fetchLocation = useCallback(async () => {
    if (!Location) { setGpsText('GPS chưa khả dụng (cần rebuild)'); return; }
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setGpsText('Chưa cấp quyền GPS'); return; }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = loc.coords;
      setGpsCoords(`${latitude.toFixed(5)}° N, ${longitude.toFixed(5)}° E`);

      const distance = getDistanceInMeters(latitude, longitude, COMPANY_LAT, COMPANY_LNG);
      setDistanceToCompany(distance);

      try {
        const [geo] = await Location.reverseGeocodeAsync({ latitude, longitude });
        if (geo) {
          const detail = geo.street || geo.name || '';
          const district = geo.district || geo.subregion || '';
          const city = geo.city || geo.region || '';
          const parts = [detail, district, city].filter(Boolean);
          setGpsText(parts.join(', ') || `${latitude.toFixed(5)}° N, ${longitude.toFixed(5)}° E`);
        }
      } catch { setGpsText(`${latitude.toFixed(5)}° N, ${longitude.toFixed(5)}° E`); }
    } catch { setGpsText('Không lấy được GPS'); }
  }, []);

  useEffect(() => { fetchLocation(); }, []);

  /* ─── Today log ─── */
  const [todayLog, setTodayLog] = useState<any>(null);
  const [todayLoading, setTodayLoading] = useState(true);
  const [actionLoad, setActionLoad] = useState(false);
  const [attendanceNote, setAttendanceNote] = useState('');

  const fetchToday = async () => {
    try {
      setTodayLoading(true);
      const res = await api.get('/timekeeping/my-status');
      if (res.data?.status === 'success') setTodayLog(res.data.data);
    } catch { } finally { setTodayLoading(false); }
  };
  useEffect(() => { fetchToday(); }, []);

  /* ─── Calendar history ─── */
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [logs, setLogs] = useState<Record<number, any>>({});
  const [calLoad, setCalLoad] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number | null>(now.getDate());

  const fetchHistory = async (y = calYear, m = calMonth) => {
    try {
      setCalLoad(true);
      const mm = String(m + 1).padStart(2, '0');
      const ld = new Date(y, m + 1, 0).getDate();
      const res = await api.get('/timekeeping/my-logs', {
        params: {
          startDate: `${y}-${mm}-01`,
          endDate: `${y}-${mm}-${String(ld).padStart(2, '0')}`,
        },
      });
      if (res.data?.status === 'success') {
        const map: Record<number, any> = {};
        (res.data.data?.logs || []).forEach((l: any) => { map[getDayInVN(l.date)] = l; });
        setLogs(map);
      }
    } catch { } finally { setCalLoad(false); }
  };
  useEffect(() => { fetchHistory(calYear, calMonth); }, [calYear, calMonth]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchToday(), fetchHistory()]);
    setRefreshing(false);
  };

  /* ─── Actions ─── */
  const handleCheckIn = async () => {
    setActionLoad(true);
    try {
      await fetchLocation();

      // Enforce geofencing check
      if (distanceToCompany !== null && distanceToCompany > MAX_RADIUS_METERS) {
        Alert.alert(
          'Ngoài phạm vi chấm công',
          `Bạn đang cách công ty ${Math.round(distanceToCompany)}m (Giới hạn cho phép là ${MAX_RADIUS_METERS}m). Vui lòng di chuyển tới văn phòng để thực hiện chấm công!`
        );
        setActionLoad(false);
        return;
      }

      const res = await api.post('/timekeeping/my-checkin', { gpsLocation: gpsCoords ? `${gpsCoords} (${gpsText})` : gpsText, notes: attendanceNote.trim() || undefined });
      if (res.data?.status === 'success') {
        Toast.show({ type: 'success', text1: 'CHECK-IN thành công!', text2: res.data.message });
        setAttendanceNote('');
        await fetchToday(); await fetchHistory();
      } else {
        Toast.show({ type: 'error', text1: 'Lỗi', text2: res.data?.message });
      }
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Lỗi', text2: e?.response?.data?.message || 'Không kết nối được' });
    } finally { setActionLoad(false); }
  };

  const handleCheckOut = () => {
    // Check geofence before showing confirmation dialog
    if (distanceToCompany !== null && distanceToCompany > MAX_RADIUS_METERS) {
      Alert.alert(
        'Ngoài phạm vi chấm công',
        `Bạn đang cách công ty ${Math.round(distanceToCompany)}m (Giới hạn cho phép là ${MAX_RADIUS_METERS}m). Vui lòng di chuyển tới văn phòng để thực hiện chấm công!`
      );
      return;
    }

    Alert.alert('Xác nhận Check-out', 'Kết thúc ca làm việc hôm nay?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xác nhận', style: 'destructive', onPress: async () => {
          setActionLoad(true);
          try {
            await fetchLocation();

            if (distanceToCompany !== null && distanceToCompany > MAX_RADIUS_METERS) {
              Alert.alert(
                'Ngoài phạm vi chấm công',
                `Bạn đang cách công ty ${Math.round(distanceToCompany)}m (Giới hạn cho phép là ${MAX_RADIUS_METERS}m). Vui lòng di chuyển tới văn phòng để thực hiện chấm công!`
              );
              setActionLoad(false);
              return;
            }

            const res = await api.post('/timekeeping/my-checkout', { gpsLocation: gpsCoords ? `${gpsCoords} (${gpsText})` : gpsText, notes: attendanceNote.trim() || undefined });
            if (res.data?.status === 'success') {
              Toast.show({ type: 'success', text1: 'CHECK-OUT thành công!', text2: res.data.message });
              setAttendanceNote('');
              await fetchToday(); await fetchHistory();
            } else {
              Toast.show({ type: 'error', text1: 'Lỗi', text2: res.data?.message });
            }
          } catch (e: any) {
            Toast.show({ type: 'error', text1: 'Lỗi', text2: e?.response?.data?.message || 'Không kết nối được' });
          } finally { setActionLoad(false); }
        }
      },
    ]);
  };

  /* ─── Derived ─── */
  const hasIn = !!todayLog?.checkInTime;
  const hasOut = !!todayLog?.checkOutTime;
  const working = hasIn && !hasOut;
  const done = hasIn && hasOut;

  const clockStr = `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
  const weekDay = now.toLocaleDateString('vi-VN', { weekday: 'long' });
  const dateStr2 = now.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

  const today = now;

  // Build marked dates configuration for react-native-calendars
  const markedDates: Record<string, any> = {};
  const yyyymm = `${calYear}-${pad2(calMonth + 1)}`;

  // 1. Mark MongoDB logs
  Object.keys(logs).forEach((dayStr) => {
    const dayNum = parseInt(dayStr);
    const dateKey = `${yyyymm}-${pad2(dayNum)}`;
    const log = logs[dayNum];
    const meta = STATUS_META[log.status];
    markedDates[dateKey] = {
      marked: true,
      dotColor: meta ? meta.dot : '#6c757d',
    };
  });

  // 2. Automatically mark past weekdays without logs as Absent (Red dot)
  const isPastMonth = (calYear < today.getFullYear()) || (calYear === today.getFullYear() && calMonth < today.getMonth());
  const isCurrentMonth = (calYear === today.getFullYear() && calMonth === today.getMonth());

  if (isPastMonth || isCurrentMonth) {
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const endDay = isCurrentMonth ? today.getDate() : daysInMonth;

    for (let d = 1; d <= endDay; d++) {
      const dateKey = `${yyyymm}-${pad2(d)}`;
      if (!markedDates[dateKey]) {
        markedDates[dateKey] = {
          marked: true,
          dotColor: '#dc3545', // Red dot for Vắng
        };
      }
    }
  }

  // 2. Mark Today (soft green)
  const todayKey = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;
  if (calYear === today.getFullYear() && calMonth === today.getMonth()) {
    markedDates[todayKey] = {
      ...markedDates[todayKey],
      selected: true,
      selectedColor: '#e8f5e9',
      selectedTextColor: '#1b5e20',
    };
  }

  // 3. Mark Selected Day (capsule highlight)
  if (selectedDay !== null) {
    const selectedKey = `${yyyymm}-${pad2(selectedDay)}`;
    const isSelToday = selectedKey === todayKey;
    markedDates[selectedKey] = {
      ...markedDates[selectedKey],
      selected: true,
      selectedColor: isSelToday ? '#e8f5e9' : colors.primary,
      selectedTextColor: isSelToday ? '#1b5e20' : '#ffffff',
    };
  }

  return (
    <View style={[S.root, { backgroundColor: colors.primary }]}>
      {/* ══════ FIXED TOP HEADER ══════ */}
      <View style={S.hero}>
        <View style={S.navBar}>
          <TouchableOpacity onPress={() => router.back()} style={S.navBtn}>
            <Ionicons name="arrow-back" size={24} color="#ffffff" />
          </TouchableOpacity>
          <BaseText style={S.navTitle}>Chấm công</BaseText>
          <TouchableOpacity onPress={onRefresh} style={S.navBtn}>
            <Ionicons name="refresh-outline" size={24} color="#ffffff" />
          </TouchableOpacity>
        </View>
      </View>

      {/* ══════ MAIN SCROLLABLE CONTENT WITH BEAUTIFUL CURVE ══════ */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={S.scrollContainer}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ffffff" />}
      >
        <View style={S.whiteContainer}>
          {/* Status Label */}
          <BaseText style={[S.statusText, { color: working ? '#198754' : '#6c757d' }]}>
            {todayLoading ? 'Đang kiểm tra...' : working ? 'Đang làm việc' : done ? 'Đã hoàn tất ca' : 'Chưa bắt đầu ca'}
          </BaseText>

          {/* Clock */}
          <BaseText style={S.clockBig}>{clockStr}</BaseText>

          {/* Date */}
          <BaseText style={S.dateSub}>{weekDay.charAt(0).toUpperCase() + weekDay.slice(1)}, {dateStr2}</BaseText>

          {/* GPS Block */}
          <View style={S.gpsBlock}>
            <View style={[S.gpsCircle, { backgroundColor: '#eef8f2' }]}>
              <Ionicons name="navigate" size={16} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <BaseText style={S.gpsLabel}>Vị trí hiện tại (GPS)</BaseText>
              {gpsCoords ? <BaseText style={S.gpsCoords}>{gpsCoords}</BaseText> : null}
              <BaseText style={S.gpsAddr}>{gpsText}</BaseText>

              {gpsCoords ? (
                <View style={{ marginTop: 5, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons
                    name={distanceToCompany !== null && distanceToCompany <= MAX_RADIUS_METERS ? "checkmark-circle" : "close-circle"}
                    size={14}
                    color={distanceToCompany !== null && distanceToCompany <= MAX_RADIUS_METERS ? "#198754" : "#dc3545"}
                  />
                  <BaseText style={{ fontSize: 10.5, fontWeight: '700', color: distanceToCompany !== null && distanceToCompany <= MAX_RADIUS_METERS ? "#198754" : "#dc3545" }}>
                    {distanceToCompany !== null
                      ? `Cách công ty ${Math.round(distanceToCompany)}m (${distanceToCompany <= MAX_RADIUS_METERS ? 'Hợp lệ' : 'Ngoài phạm vi'})`
                      : 'Đang tính khoảng cách...'}
                  </BaseText>
                </View>
              ) : null}
            </View>
          </View>

          {/* Times Row (In/Out details) */}
          {(hasIn || hasOut) && (
            <View style={S.timesRow}>
              <BaseText style={S.timeDetailText}>
                Giờ vào: <BaseText style={{ fontWeight: '700', color: '#198754' }}>{todayLog?.checkInTime || '--:--'}</BaseText>
              </BaseText>
              {hasOut && (
                <BaseText style={S.timeDetailText}>
                  | Giờ ra: <BaseText style={{ fontWeight: '700', color: '#dc3545' }}>{todayLog?.checkOutTime || '--:--'}</BaseText>
                </BaseText>
              )}
            </View>
          )}

          {/* Reason Input (only show during check-out) */}
          {working && (
            <View style={S.reasonContainer}>
              <TextInput
                style={[S.reasonInput, { borderColor: colors.border }]}
                placeholder="Lý do / Ghi chú (không bắt buộc)..."
                value={attendanceNote}
                onChangeText={setAttendanceNote}
                placeholderTextColor="#adb5bd"
              />
            </View>
          )}

          {/* Action Button */}
          {done ? (
            <View style={[S.actionButtonDisabled, { backgroundColor: '#e9ecef' }]}>
              <BaseText style={{ color: '#6c757d', fontWeight: '700', fontSize: 13 }}>ĐÃ HOÀN TẤT CA HÔM NAY ({todayLog?.totalHours})</BaseText>
            </View>
          ) : (
            <TouchableOpacity
              style={[S.actionButton, { backgroundColor: working ? '#dc3545' : colors.primary }]}
              onPress={working ? handleCheckOut : handleCheckIn}
              disabled={actionLoad}
              activeOpacity={0.9}
            >
              {actionLoad ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <BaseText style={S.actionButtonText}>
                  {working ? 'CHECK-OUT' : 'CHECK-IN'}
                </BaseText>
              )}
            </TouchableOpacity>
          )}

          <View style={S.divider} />

          {/* ══════ CALENDAR SECTION (USING NATIVE-FREE react-native-calendars) ══════ */}
          <View style={S.calSection}>
            <Calendar
              current={`${calYear}-${pad2(calMonth + 1)}-01`}
              maxDate={`${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`}
              onMonthChange={(month) => {
                setCalYear(month.year);
                setCalMonth(month.month - 1);
                setSelectedDay(null);
              }}
              onDayPress={(day) => {
                setSelectedDay(day.day);
              }}
              markedDates={markedDates}
              firstDay={1}
              theme={{
                backgroundColor: '#ffffff',
                calendarBackground: '#ffffff',
                textSectionTitleColor: '#adb5bd',
                selectedDayBackgroundColor: colors.primary,
                selectedDayTextColor: '#ffffff',
                todayTextColor: '#1b5e20',
                dayTextColor: '#343a40',
                textDisabledColor: '#dee2e6',
                dotColor: colors.primary,
                selectedDotColor: '#ffffff',
                arrowColor: '#495057',
                disabledArrowColor: '#dee2e6',
                monthTextColor: '#212529',
                indicatorColor: colors.primary,
                textDayFontWeight: '600',
                textMonthFontWeight: '800',
                textDayHeaderFontWeight: '800',
                textDayFontSize: 12.5,
                textMonthFontSize: 13.5,
                textDayHeaderFontSize: 11,
                // Make calendar dots larger and clearer
                // @ts-ignore
                'stylesheet.day.basic': {
                  dot: {
                    width: 7,
                    height: 7,
                    borderRadius: 3.5,
                    marginTop: 2,
                  }
                }
              }}
            />

            {/* ══════ SELECTED DAY DETAIL PANEL ══════ */}
            {selectedDay !== null && (
              <View style={S.detailCard}>
                <View style={S.detailHeader}>
                  <Ionicons name="information-circle-outline" size={16} color={colors.primary} />
                  <BaseText style={S.detailHeaderText}>
                    Chi tiết ngày {pad2(selectedDay)}/{pad2(calMonth + 1)}/{calYear}
                  </BaseText>
                </View>

                {(() => {
                  const log = logs[selectedDay];
                  if (log) {
                    const meta = STATUS_META[log.status];
                    return (
                      <View style={S.detailContent}>
                        <View style={S.detailRow}>
                          <BaseText style={S.detailLabel}>Trạng thái:</BaseText>
                          <View style={[S.detailBadge, { backgroundColor: meta?.bg || '#eef8f2' }]}>
                            <BaseText style={[S.detailBadgeText, { color: meta?.color || '#198754' }]}>
                              {meta?.label || log.status}
                            </BaseText>
                          </View>
                        </View>
                        {log.checkInTime && (
                          <View style={S.detailRow}>
                            <BaseText style={S.detailLabel}>Giờ Check-in:</BaseText>
                            <BaseText style={S.detailValueText}>{log.checkInTime}</BaseText>
                          </View>
                        )}
                        {log.checkOutTime && (
                          <View style={S.detailRow}>
                            <BaseText style={S.detailLabel}>Giờ Check-out:</BaseText>
                            <BaseText style={S.detailValueText}>{log.checkOutTime}</BaseText>
                          </View>
                        )}
                        {log.totalHours && log.totalHours !== '0h' && (
                          <View style={S.detailRow}>
                            <BaseText style={S.detailLabel}>Tổng giờ làm:</BaseText>
                            <BaseText style={S.detailValueText}>{log.totalHours}</BaseText>
                          </View>
                        )}
                        {log.notes && log.notes !== 'Sale IN tự động' && (
                          <View style={S.detailRow}>
                            <BaseText style={S.detailLabel}>Ghi chú/Lí do:</BaseText>
                            <BaseText style={[S.detailValueText, { fontStyle: 'italic', color: '#495057' }]}>{log.notes}</BaseText>
                          </View>
                        )}
                        {log.gpsLocation && (
                          <View style={S.detailRow}>
                            <BaseText style={S.detailLabel}>Vị trí GPS:</BaseText>
                            <BaseText style={[S.detailValueText, { fontSize: 10.5 }]}>{log.gpsLocation}</BaseText>
                          </View>
                        )}
                      </View>
                    );
                  } else {
                    return (
                      <View style={S.detailContent}>
                        <View style={S.detailRow}>
                          <BaseText style={S.detailLabel}>Trạng thái:</BaseText>
                          <View style={[S.detailBadge, { backgroundColor: '#f8d7da' }]}>
                            <BaseText style={[S.detailBadgeText, { color: '#dc3545' }]}>
                              Vắng mặt
                            </BaseText>
                          </View>
                        </View>
                        <View style={S.detailRow}>
                          <BaseText style={S.detailLabel}>Lý do:</BaseText>
                          <BaseText style={S.detailValueText}>
                            Không có ghi nhận chấm công (Tự động tính vắng)
                          </BaseText>
                        </View>
                      </View>
                    );
                  }
                })()}
              </View>
            )}

            {/* Legend */}
            <View style={S.legendRow}>
              <View style={S.legendItem}>
                <View style={[S.legendDot, { backgroundColor: '#198754' }]} />
                <BaseText style={S.legendText}>Có mặt</BaseText>
              </View>
              <View style={S.legendItem}>
                <View style={[S.legendDot, { backgroundColor: '#0d6efd', borderRadius: 4, height: 7, width: 7 }]} />
                <BaseText style={S.legendText}>Nghỉ phép</BaseText>
              </View>
              <View style={S.legendItem}>
                <View style={[S.legendDot, { backgroundColor: '#dc3545' }]} />
                <BaseText style={S.legendText}>Vắng</BaseText>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const S = StyleSheet.create({
  root: { flex: 1 },
  hero: {
    paddingTop: 44,
    paddingBottom: 12,
    paddingHorizontal: 16,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 44,
  },
  navBtn: {
    padding: 4,
  },
  navTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },

  scrollContainer: {
    flexGrow: 1,
    paddingTop: 8,
  },

  /* White Container with Top Rounded Corners as in mockup */
  whiteContainer: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 24,
    paddingHorizontal: 20,
    paddingBottom: 32,
  },

  statusText: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 4,
    textAlign: 'center',
  },
  clockBig: {
    fontSize: 34,
    fontWeight: '800',
    color: '#1a1a1a',
    letterSpacing: 0.5,
    marginVertical: 4,
    lineHeight: 40,
    paddingVertical: 2,
    textAlign: 'center',
  },
  dateSub: {
    fontSize: 12,
    color: '#6c757d',
    fontWeight: '500',
    marginBottom: 20,
    textAlign: 'center',
  },

  /* GPS Block */
  gpsBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    width: '100%',
    gap: 12,
    borderWidth: 0.5,
    borderColor: '#e9ecef',
    marginBottom: 16,
  },
  gpsCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsLabel: {
    fontSize: 10,
    color: '#868e96',
    fontWeight: '600',
    marginBottom: 1,
  },
  gpsCoords: {
    fontSize: 11.5,
    color: '#212529',
    fontWeight: '700',
  },
  gpsAddr: {
    fontSize: 10.5,
    color: '#495057',
    fontWeight: '500',
  },

  timesRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
  },
  timeDetailText: {
    fontSize: 11.5,
    color: '#495057',
  },

  actionButton: {
    width: '100%',
    height: 46,
    borderRadius: 24, // perfectly rounded as mockup
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  actionButtonDisabled: {
    width: '100%',
    height: 46,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },

  divider: {
    height: 0.5,
    backgroundColor: '#f1f3f5',
    width: '100%',
    marginVertical: 20,
  },

  /* Calendar Section */
  calSection: {
    width: '100%',
  },
  calHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  calMonthText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#212529',
  },
  calArrows: {
    flexDirection: 'row',
    gap: 6,
  },
  calArrowBtn: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#f1f3f5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDayRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  calDayCell: {
    flex: 1,
    alignItems: 'center',
  },
  calDayLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#adb5bd',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calCell: {
    width: `${100 / 7}%`,
    alignItems: 'center',
    paddingVertical: 4,
  },
  calDayCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDayNum: {
    fontSize: 12.5,
    color: '#343a40',
    fontWeight: '500',
  },
  calDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 1,
  },

  /* Detailed Card for Selected Day */
  detailCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
    borderWidth: 0.5,
    borderColor: '#e2e8f0',
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: '#cbd5e1',
    paddingBottom: 6,
    marginBottom: 8,
  },
  detailHeaderText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  detailContent: {
    gap: 6,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 20,
  },
  detailLabel: {
    fontSize: 11.5,
    color: '#64748b',
    fontWeight: '600',
  },
  detailValueText: {
    fontSize: 11.5,
    color: '#1e293b',
    fontWeight: '600',
    textAlign: 'right',
    flex: 1,
    marginLeft: 12,
  },
  detailBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  detailBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },

  /* Legend */
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    marginTop: 14,
    borderTopWidth: 0.5,
    borderTopColor: '#f1f3f5',
    paddingTop: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 10,
    color: '#495057',
    fontWeight: '600',
  },
  reasonContainer: {
    width: '100%',
    marginBottom: 12,
  },
  reasonInput: {
    width: '100%',
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontSize: 12.5,
    color: '#212529',
    backgroundColor: '#f8fafc',
  },
});
