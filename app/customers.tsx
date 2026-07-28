import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Dimensions,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import BaseText from '../components/ui/BaseText';
import BaseCard from '../components/ui/BaseCard';
import ImageZoomModal from '../components/ui/ImageZoomModal';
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

const getProductImageUrl = (imagePath?: string) => {
  if (!imagePath) return '';
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://') || imagePath.startsWith('data:')) {
    return imagePath;
  }
  const cleanBase = API_URL.replace(/\/api\/?$/, '');
  let cleanPath = imagePath;
  if (cleanPath.startsWith('public/')) {
    cleanPath = cleanPath.substring(7);
  }
  if (!cleanPath.includes('/')) {
    cleanPath = `/uploads/images/${cleanPath}`;
  } else {
    cleanPath = cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`;
  }
  return `${cleanBase}${cleanPath}`;
};

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Circular Progress Component using pure SVG
const CircularProgress = ({ percentage, size = 76, strokeWidth = 7, color = '#1B5E20' }: any) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const strokeDashoffset = circumference - (Math.min(percentage, 100) / 100) * circumference;

  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      <Svg width={size} height={size}>
        {/* Background Circle */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#E2E8F0"
          strokeWidth={strokeWidth}
          fill="transparent"
        />
        {/* Active Progress Circle */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="transparent"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {/* Center Label */}
      <View style={{ position: 'absolute' }}>
        <BaseText variant="body" style={{ fontWeight: '900', fontSize: 13, color: '#1E293B' }}>
          {percentage}%
        </BaseText>
      </View>
    </View>
  );
};

import NoPermissionGuard from '../components/ui/NoPermissionGuard';
import { useAppPermissions } from '../hooks/useAppPermissions';

export default function KPISalesScreen() {
  const { colors, spacing, borderRadius } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { hasPermission, loadingPermissions } = useAppPermissions();


  // State Management
  const [period, setPeriod] = useState('2026-07'); 
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});
  
  // KPI & Commission Data States
  const [stats, setStats] = useState({
    totalEarned: 0,
    totalCancelled: 0,
    totalReturned: 0,
    netCommission: 0,
  });
  
  const [kpi, setKpi] = useState({
    revenueTarget: 0,
    revenueAchieved: 0,
  });

  const [prevKpi, setPrevKpi] = useState({
    revenueAchieved: 0,
  });

  const [logs, setLogs] = useState<any[]>([]);

  // Zoom Modal States
  const [zoomModalVisible, setZoomModalVisible] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [zoomTitle, setZoomTitle] = useState<string>('');

  const toggleExpand = (logId: string) => {
    setExpandedLogs(prev => ({
      ...prev,
      [logId]: !prev[logId]
    }));
  };

  // Fetch KPI & Commissions Stats and Logs
  const fetchData = async (searchVal = searchQuery, selectedPeriod = period) => {
    setLoading(true);
    try {
      // Calculate previous month period
      const [year, month] = selectedPeriod.split('-').map(Number);
      const prevMonthNum = month === 1 ? 12 : month - 1;
      const prevYearNum = month === 1 ? year - 1 : year;
      const prevPeriodStr = `${prevYearNum}-${prevMonthNum.toString().padStart(2, '0')}`;

      // 1. Fetch Stats, KPI and Previous Month KPI in parallel
      const [statsRes, prevStatsRes] = await Promise.all([
        api.get('/commissions/stats', { params: { period: selectedPeriod } }),
        api.get('/commissions/stats', { params: { period: prevPeriodStr } }).catch(() => null)
      ]);

      if (statsRes.data?.status === 'success') {
        const data = statsRes.data.data;
        if (data.stats) {
          setStats({
            totalEarned: data.stats.totalEarned || 0,
            totalCancelled: data.stats.totalCancelled || 0,
            totalReturned: data.stats.totalReturned || 0,
            netCommission: data.stats.netCommission || 0,
          });
        }
        if (data.kpi) {
          setKpi({
            revenueTarget: data.kpi.revenueTarget || 0,
            revenueAchieved: data.kpi.revenueAchieved || 0,
          });
        }
      }

      if (prevStatsRes && prevStatsRes.data?.status === 'success') {
        const prevData = prevStatsRes.data.data;
        if (prevData.kpi) {
          setPrevKpi({
            revenueAchieved: prevData.kpi.revenueAchieved || 0,
          });
        }
      }

      // 2. Fetch Detailed Transaction Logs
      const logsRes = await api.get('/commissions', {
        params: {
          period: selectedPeriod,
          search: searchVal,
          limit: 20
        }
      });
      if (logsRes.data?.status === 'success') {
        const fetchedLogs = logsRes.data.data?.logs || [];
        setLogs(fetchedLogs);
      }
    } catch (e) {
      console.warn('Failed to fetch commission statistics, using mock values:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [period]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData(searchQuery, period).then(() => setRefreshing(false));
  };

  const handleSearch = (text: string) => {
    setSearchQuery(text);
    fetchData(text, period);
  };

  const formatCurrency = (val: number) => {
    return (val || 0).toLocaleString('vi-VN') + ' đ';
  };

  const prevAchievedVal = prevKpi.revenueAchieved || 0;
  const currentAchieved = kpi.revenueAchieved || 0;
  
  let progressPercent = 0;
  let isGrowthFromZero = false;
  
  if (prevAchievedVal > 0) {
    progressPercent = Math.round((currentAchieved / prevAchievedVal) * 100);
  } else if (currentAchieved > 0) {
    progressPercent = 100; // Complete growth
    isGrowthFromZero = true;
  }

  const isUpTrend = isGrowthFromZero || (prevAchievedVal > 0 && currentAchieved >= prevAchievedVal);
  const isNoChange = prevAchievedVal === 0 && currentAchieved === 0;
  
  const badgeColor = isNoChange 
    ? '#F1F5F9' 
    : isUpTrend 
      ? '#E8F5E9' 
      : '#FFF3E0';
  
  const badgeTextColor = isNoChange
    ? '#64748B'
    : isUpTrend
      ? colors.primary
      : '#EF4444';

  const badgeIconName = isNoChange
    ? 'remove-outline'
    : isUpTrend
      ? 'trending-up'
      : 'trending-down';

  const badgeText = isNoChange
    ? 'Không phát sinh'
    : isGrowthFromZero
      ? 'Tăng trưởng vượt bậc'
      : `${progressPercent}% so với tháng trước`;

  if (!loadingPermissions && !hasPermission('kpi:view') && !hasPermission('customer:view_list')) {
    return (
      <NoPermissionGuard
        title="KPI & Hoa hồng"
        message="Tài khoản của bạn không được cấp quyền xem dữ liệu KPI & hoa hồng."
      />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: '#F4F6F8', paddingBottom: insets.bottom }]}>
      
      {/* Top Banner Profile Segment */}
      <View style={[styles.headerBanner, { backgroundColor: colors.primary }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 8, padding: 4 }}>
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.profileBox}>
            {getFullAvatarUrl(user?.avatarUrl) ? (
              <Image source={{ uri: getFullAvatarUrl(user?.avatarUrl)! }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatarCircle}>
                <BaseText variant="h2" style={{ color: colors.primary, fontWeight: '900', fontSize: 18 }}>
                  {user?.name?.charAt(0).toUpperCase() || 'A'}
                </BaseText>
              </View>
            )}
            <View style={{ marginLeft: 12 }}>
              <BaseText variant="caption" style={{ color: 'rgba(255, 255, 255, 0.75)', fontWeight: 'bold' }}>Xin chào,</BaseText>
              <BaseText variant="h3" style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 16 }}>
                {user?.name || 'Nguyễn Văn A'}
              </BaseText>
              <BaseText variant="caption" style={{ color: 'rgba(255, 255, 255, 0.8)', fontSize: 10.5, marginTop: 1 }}>
                Sales Representative
              </BaseText>
            </View>
          </View>
          <TouchableOpacity onPress={onRefresh} style={styles.iconButton}>
            <Ionicons name="refresh-outline" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
      >
        
        {/* KPI Main Card with Circular progress chart */}
        <BaseCard style={styles.kpiMainCard}>
          <View style={styles.kpiCardInner}>
            <View style={{ flex: 1.2 }}>
              <BaseText variant="caption" style={{ color: '#64748B', fontWeight: '800', letterSpacing: 0.5, fontSize: 10 }}>
                DOANH SỐ THÁNG NÀY / MOM
              </BaseText>
              <BaseText variant="h1" style={{ color: '#1E293B', fontWeight: '900', fontSize: 20, marginTop: 4 }}>
                {formatCurrency(kpi.revenueAchieved)}
              </BaseText>
              <View style={[styles.kpiBadgeRow, { backgroundColor: badgeColor, marginTop: 6 }]}>
                <Ionicons
                  name={badgeIconName as any}
                  size={13}
                  color={badgeTextColor}
                />
                <BaseText
                  variant="caption"
                  style={{
                    color: badgeTextColor,
                    fontWeight: '800',
                    marginLeft: 4,
                    fontSize: 9.5
                  }}
                >
                  {badgeText}
                </BaseText>
              </View>
              <BaseText variant="caption" color="textSecondary" style={{ marginTop: 4, fontSize: 9.5 }}>
                Doanh số tháng trước: {formatCurrency(prevAchievedVal)}
              </BaseText>
            </View>
            <View style={styles.circularContainer}>
              <CircularProgress percentage={progressPercent} color={colors.primary} />
            </View>
          </View>
        </BaseCard>

        {/* Filters and Date Picker Segment */}
        <View style={styles.filterSection}>
          <View style={styles.dropdownPickerContainer}>
            <Ionicons name="calendar-outline" size={16} color="#64748B" style={{ marginRight: 6 }} />
            <BaseText variant="caption" style={{ fontWeight: '800', color: '#475569' }}>Kỳ báo cáo:</BaseText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginLeft: 8 }} contentContainerStyle={{ paddingRight: 16 }}>
              {(() => {
                const now = new Date();
                const currentYear = now.getFullYear();
                const currentMonth = now.getMonth() + 1; // 1-indexed (1 to 12)

                return Array.from({ length: 12 }, (_, i) => {
                  const monthNum = i + 1;
                  const monthStr = monthNum.toString().padStart(2, '0');
                  const m = `2026-${monthStr}`;
                  const isFuture = 2026 > currentYear || (2026 === currentYear && monthNum > currentMonth);

                  return (
                    <TouchableOpacity
                      key={m}
                      onPress={() => setPeriod(m)}
                      disabled={isFuture}
                      style={[
                        styles.periodTab,
                        period === m && { backgroundColor: colors.primary, borderColor: colors.primary },
                        isFuture && { opacity: 0.35, backgroundColor: '#E2E8F0', borderColor: '#E2E8F0' }
                      ]}
                    >
                      <BaseText
                        variant="caption"
                        style={[
                          styles.periodTabText,
                          period === m && { color: '#FFFFFF', fontWeight: 'bold' },
                          isFuture && { color: '#94A3B8' }
                        ]}
                      >
                        {monthStr}/2026
                      </BaseText>
                    </TouchableOpacity>
                  );
                });
              })()}
            </ScrollView>
          </View>

          <View style={styles.searchBarWrapper}>
            <Ionicons name="search-outline" size={16} color="#94A3B8" style={{ marginRight: 8 }} />
            <TextInput
              placeholder="Tìm kiếm mã đơn (VD: ORD-...)"
              value={searchQuery}
              onChangeText={handleSearch}
              placeholderTextColor="#94A3B8"
              style={styles.searchBarInput}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => handleSearch('')}>
                <Ionicons name="close-circle" size={16} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* 3 Commission Info Cards Grid */}
        <View style={styles.gridContainer}>
          {/* Card 1: Net Commission (Full Width Header Card) */}
          <BaseCard style={[styles.fullWidthCard, { borderLeftColor: colors.primary, marginBottom: 8 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <View style={[styles.iconCircle, { backgroundColor: '#E8F5E9', width: 32, height: 32, borderRadius: 16 }]}>
                  <Ionicons name="wallet-outline" size={18} color={colors.primary} />
                </View>
                <View style={{ marginLeft: 8, flex: 1 }}>
                  <BaseText variant="caption" style={{ fontWeight: '800', color: '#64748B', fontSize: 10 }}>
                    HOA HỒNG THỰC NHẬN (NET)
                  </BaseText>
                  <BaseText variant="caption" color="textSecondary" style={{ fontSize: 9.5, marginTop: 1 }}>
                    Net tháng này sau khi trừ hủy/trả hàng
                  </BaseText>
                </View>
              </View>
              <BaseText variant="body" style={{ fontSize: 16, fontWeight: '900', color: colors.primary }}>
                {formatCurrency(stats.netCommission)}
              </BaseText>
            </View>
          </BaseCard>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%' }}>
            {/* Card 2: Accumulated Total */}
            <BaseCard style={[styles.gridCard, { borderLeftColor: '#3B82F6', flex: 1, marginRight: 4, marginHorizontal: 0 }]}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.iconCircle, { backgroundColor: '#DBEAFE' }]}>
                  <Ionicons name="trending-up-outline" size={16} color="#3B82F6" />
                </View>
                <BaseText variant="caption" style={styles.gridCardLabel}>ĐÃ CỘNG TÍCH LŨY</BaseText>
              </View>
              <BaseText variant="body" style={styles.gridCardValue}>{formatCurrency(stats.totalEarned)}</BaseText>
              <BaseText variant="caption" color="textSecondary" style={{ fontSize: 9.5, marginTop: 2 }}>Tạm tính thu về</BaseText>
            </BaseCard>

            {/* Card 3: Deducted Cancelled */}
            <BaseCard style={[styles.gridCard, { borderLeftColor: '#EF4444', flex: 1, marginLeft: 4, marginHorizontal: 0 }]}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.iconCircle, { backgroundColor: '#FEE2E2' }]}>
                  <Ionicons name="trending-down-outline" size={16} color="#EF4444" />
                </View>
                <BaseText variant="caption" style={styles.gridCardLabel}>KHẤU TRỪ HỦY/TRẢ</BaseText>
              </View>
              <BaseText variant="body" style={[styles.gridCardValue, { color: '#EF4444' }]}>
                {formatCurrency(stats.totalCancelled + stats.totalReturned)}
              </BaseText>
              <BaseText variant="caption" color="textSecondary" style={{ fontSize: 9.5, marginTop: 2 }}>
                Hủy: {formatCurrency(stats.totalCancelled)}
              </BaseText>
            </BaseCard>
          </View>
        </View>

        {/* Detailed Commission Log Feed (No Tables!) */}
        <View style={styles.transactionHeaderRow}>
          <BaseText variant="h3" style={{ fontWeight: '800', color: '#1E293B' }}>
            Nhật ký giao dịch hoa hồng ({period.split('-')[1]}/{period.split('-')[0]})
          </BaseText>
        </View>

        {loading ? (
          <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 20 }} />
        ) : logs.length === 0 ? (
          <BaseCard style={styles.emptyCard}>
            <Ionicons name="receipt-outline" size={32} color="#94A3B8" />
            <BaseText variant="body" color="textSecondary" style={{ marginTop: 8, fontWeight: 'bold' }}>
              Không tìm thấy nhật ký phát sinh nào
            </BaseText>
          </BaseCard>
        ) : (
          logs.map((log: any) => {
            const logDate = log.createdAt ? new Date(log.createdAt) : new Date();
            const logDateStr = logDate.toLocaleDateString('vi-VN', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            }) + ' ' + logDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
            
            const isEarned = log.type === 'EARNED';
            const isExpanded = !!expandedLogs[log._id];

            return (
              <BaseCard key={log._id} style={styles.transactionCard}>
                <TouchableOpacity onPress={() => toggleExpand(log._id)} activeOpacity={0.85}>
                  <View style={styles.logMainRow}>
                    {/* Left Column: Icon Status indicator */}
                    <View style={[styles.statusIconWrapper, { backgroundColor: isEarned ? '#E8F5E9' : '#FEE2E2' }]}>
                      <Ionicons
                        name={isEarned ? 'checkmark-circle' : 'alert-circle'}
                        size={20}
                        color={isEarned ? colors.primary : '#EF4444'}
                      />
                    </View>

                    {/* Middle Column: Log Descriptions */}
                    <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <BaseText variant="body" style={{ fontWeight: '900', color: colors.primary, fontSize: 13 }}>
                          {log.orderNumber}
                        </BaseText>
                        <View style={[styles.badgeTiny, { backgroundColor: isEarned ? '#E8F5E9' : '#FEE2E2', marginLeft: 8 }]}>
                          <BaseText variant="caption" style={{ color: isEarned ? colors.primary : '#EF4444', fontWeight: 'bold', fontSize: 9 }}>
                            {isEarned ? 'Đã cộng' : 'Khấu trừ'}
                          </BaseText>
                        </View>
                      </View>
                      <BaseText variant="caption" color="textSecondary" style={{ marginTop: 2, fontSize: 10 }}>
                        Thời gian: {logDateStr}
                      </BaseText>
                      <BaseText variant="caption" style={{ fontWeight: '800', color: '#475569', marginTop: 1 }}>
                        Khách hàng: {log.customerId?.name || log.customerName || 'Vãng lai'}
                      </BaseText>
                    </View>

                    {/* Right Column: Value amount + Chevron */}
                    <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
                      <BaseText
                        variant="body"
                        style={{
                          fontWeight: '900',
                          fontSize: 13.5,
                          color: isEarned ? colors.primary : '#EF4444',
                        }}
                      >
                        {isEarned ? '+' : '-'}{formatCurrency(Math.abs(log.totalCommission))}
                      </BaseText>
                      <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={16}
                        color="#94A3B8"
                        style={{ marginTop: 4 }}
                      />
                    </View>
                  </View>
                </TouchableOpacity>

                {/* Collapsible Expanded Details Section */}
                {isExpanded && (
                  <View style={styles.expandedDetailsContainer}>
                    <View style={styles.dividerExpanded} />
                    <BaseText variant="caption" style={styles.expandedTitle}>
                      CHI TIẾT SẢN PHẨM ({log.items?.length || 0})
                    </BaseText>
                    
                    {log.items && log.items.length > 0 ? (
                      log.items.map((item: any, itemIdx: number) => {
                        const rate = item.commissionRate || 0;
                        const amt = item.commissionAmount || 0;
                        const price = item.price || 0;
                        const qty = item.quantity || 0;
                        const productImages = item.productId?.images || item.images || [];
                        const imageUrl = productImages.length > 0 ? getProductImageUrl(productImages[0]) : '';

                        return (
                          <View key={itemIdx} style={styles.expandedProductRow}>
                            {imageUrl ? (
                              <TouchableOpacity
                                activeOpacity={0.8}
                                style={styles.productBadgeSmall}
                                onPress={() => {
                                  setZoomImageUrl(imageUrl);
                                  setZoomTitle(item.productName || 'Ảnh sản phẩm');
                                  setZoomModalVisible(true);
                                }}
                              >
                                <Image
                                  source={{ uri: imageUrl }}
                                  style={{ width: '100%', height: '100%' }}
                                  resizeMode="cover"
                                />
                              </TouchableOpacity>
                            ) : (
                              <View style={styles.productBadgeSmall}>
                                <Ionicons name="cube-outline" size={14} color="#64748B" />
                              </View>
                            )}
                            <View style={{ flex: 1, marginLeft: 8 }}>
                              <BaseText variant="caption" style={{ fontWeight: '800', color: '#334155', fontSize: 11.5 }}>
                                {item.productName || 'Sản phẩm'}
                              </BaseText>
                              <BaseText variant="caption" color="textSecondary" style={{ fontSize: 9.5 }}>
                                SKU: {item.productSku || 'N/A'} • {formatCurrency(price)} x {qty}
                              </BaseText>
                            </View>
                            <View style={{ alignItems: 'flex-end' }}>
                              <BaseText variant="caption" style={{ color: '#E59866', fontWeight: '800', fontSize: 9.5 }}>
                                {rate}% hoa hồng
                              </BaseText>
                              <BaseText variant="caption" style={{ color: isEarned ? colors.primary : '#EF4444', fontWeight: '900', fontSize: 11.5, marginTop: 1 }}>
                                {isEarned ? '+' : '-'}{formatCurrency(Math.abs(amt))}
                              </BaseText>
                            </View>
                          </View>
                        );
                      })
                    ) : (
                      <BaseText variant="caption" color="textSecondary" style={{ fontStyle: 'italic', marginVertical: 4 }}>
                        Không có chi tiết sản phẩm.
                      </BaseText>
                    )}

                    {/* Notes bubble inside details */}
                    <View style={styles.bubbleNote}>
                      <BaseText variant="caption" style={{ color: '#64748B', fontStyle: 'italic', fontSize: 10.5 }}>
                        Ghi chú: {log.notes || 'Cộng doanh thu hoa hồng từ đơn hàng.'}
                      </BaseText>
                    </View>
                  </View>
                )}
              </BaseCard>
            );
          })
        )}
      </ScrollView>
      <ImageZoomModal
        visible={zoomModalVisible}
        imageUrl={zoomImageUrl}
        title={zoomTitle}
        onClose={() => setZoomModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBanner: {
    paddingTop: 54,
    paddingBottom: 22,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  profileBox: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginLeft: 4,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 3,
  },
  avatarImage: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    resizeMode: 'cover',
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 12,
    paddingBottom: 32,
  },
  kpiMainCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginTop: -8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 2,
  },
  kpiCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kpiBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    backgroundColor: '#E8F5E9',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  circularContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 8,
  },
  filterSection: {
    marginBottom: 12,
  },
  dropdownPickerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  periodTab: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginHorizontal: 4,
    backgroundColor: '#F8FAFC',
  },
  periodTabText: {
    fontSize: 10.5,
    color: '#64748B',
  },
  searchBarWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchBarInput: {
    flex: 1,
    fontSize: 12,
    color: '#1E293B',
    fontWeight: '600',
    paddingVertical: 0,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  fullWidthCard: {
    width: SCREEN_WIDTH - 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  gridCard: {
    width: (SCREEN_WIDTH - 32) / 2,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    marginHorizontal: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  iconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  gridCardLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#64748B',
    flex: 1,
  },
  gridCardValue: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#1E293B',
  },
  transactionHeaderRow: {
    marginTop: 12,
    marginBottom: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#10B981',
    paddingLeft: 6,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
  },
  transactionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  logMainRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  statusIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  badgeTiny: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  bubbleNote: {
    marginTop: 6,
    backgroundColor: '#F8FAFC',
    borderRadius: 6,
    padding: 6,
    borderWidth: 0.5,
    borderColor: '#E2E8F0',
  },
  expandedDetailsContainer: {
    marginTop: 8,
  },
  dividerExpanded: {
    height: 0.5,
    backgroundColor: '#E2E8F0',
    marginVertical: 8,
  },
  expandedTitle: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  expandedProductRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: '#F1F5F9',
  },
  productBadgeSmall: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
