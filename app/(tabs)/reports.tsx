import React from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useTranslation } from 'react-i18next';
import BaseText from '../../components/ui/BaseText';
import BaseCard from '../../components/ui/BaseCard';
import { useTheme } from '../../hooks/useTheme';

export default function ReportsScreen() {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius } = useTheme();

  return (
    <ScrollView style={[styles.container, { backgroundColor: '#F4F6F8' }]}>
      <View style={[styles.headerBar, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
        <BaseText variant="h2" style={styles.headerTitle}>
          {t('tabs.reports', 'Báo cáo doanh số & KPI')}
        </BaseText>
      </View>

      <View style={{ padding: spacing.md }}>
        {/* Statistics Summary */}
        <BaseCard style={[styles.summaryCard, { marginBottom: spacing.md }]}>
          <BaseText variant="caption" color="textSecondary" style={{ fontWeight: '600' }}>
            DOANH THU THÁNG NÀY
          </BaseText>
          <BaseText variant="h1" style={{ fontSize: 28, fontWeight: '800', marginTop: 4, color: colors.primary }}>
            124.800.000 đ
          </BaseText>
          <BaseText variant="caption" color="textSecondary" style={{ marginTop: 2 }}>
            Chỉ tiêu: 150.000.000 đ (Đạt 83%)
          </BaseText>
        </BaseCard>

        {/* Charts and bars visualization (mocking with styled views) */}
        <BaseCard style={[styles.chartCard, { marginBottom: spacing.md }]}>
          <BaseText variant="h3" style={{ marginBottom: spacing.md }}>
            Doanh thu theo tuần
          </BaseText>
          
          {/* Mock chart columns */}
          <View style={styles.barChartContainer}>
            <View style={styles.chartBarWrapper}>
              <View style={[styles.chartBar, { height: 60, backgroundColor: colors.primary }]} />
              <BaseText variant="caption" color="textSecondary" style={{ marginTop: 4 }}>T1</BaseText>
            </View>
            <View style={styles.chartBarWrapper}>
              <View style={[styles.chartBar, { height: 90, backgroundColor: colors.primary }]} />
              <BaseText variant="caption" color="textSecondary" style={{ marginTop: 4 }}>T2</BaseText>
            </View>
            <View style={styles.chartBarWrapper}>
              <View style={[styles.chartBar, { height: 120, backgroundColor: colors.primary }]} />
              <BaseText variant="caption" color="textSecondary" style={{ marginTop: 4 }}>T3</BaseText>
            </View>
            <View style={styles.chartBarWrapper}>
              <View style={[styles.chartBar, { height: 80, backgroundColor: colors.primary }]} />
              <BaseText variant="caption" color="textSecondary" style={{ marginTop: 4 }}>T4</BaseText>
            </View>
          </View>
        </BaseCard>

        {/* Sales performance KPI details */}
        <BaseCard style={styles.kpiCard}>
          <BaseText variant="h3" style={{ marginBottom: spacing.sm }}>
            Chỉ số hiệu suất (KPI)
          </BaseText>
          
          <View style={styles.kpiItem}>
            <BaseText variant="body" style={{ flex: 1, fontWeight: '600' }}>Tỷ lệ đơn hàng thành công</BaseText>
            <BaseText variant="body" style={{ fontWeight: '700', color: colors.success }}>96.5%</BaseText>
          </View>
          
          <View style={styles.kpiItem}>
            <BaseText variant="body" style={{ flex: 1, fontWeight: '600' }}>Khách hàng viếng thăm mới</BaseText>
            <BaseText variant="body" style={{ fontWeight: '700' }}>14 cửa hàng</BaseText>
          </View>

          <View style={[styles.kpiItem, { borderBottomWidth: 0 }]}>
            <BaseText variant="body" style={{ flex: 1, fontWeight: '600' }}>Thời gian viếng thăm trung bình</BaseText>
            <BaseText variant="body" style={{ fontWeight: '700' }}>22 phút/CH</BaseText>
          </View>
        </BaseCard>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBar: {
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontWeight: 'bold',
  },
  summaryCard: {
    padding: 20,
    backgroundColor: '#FFFFFF',
  },
  chartCard: {
    padding: 20,
    backgroundColor: '#FFFFFF',
  },
  barChartContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    height: 150,
    paddingTop: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#ccc',
  },
  chartBarWrapper: {
    alignItems: 'center',
    width: '18%',
  },
  chartBar: {
    width: 24,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  kpiCard: {
    padding: 16,
    backgroundColor: '#FFFFFF',
  },
  kpiItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e0e0e0',
  },
});
