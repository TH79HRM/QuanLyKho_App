import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BaseText from './BaseText';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../hooks/useAuth';
import { getRoleLabel } from '../../utils/roleHelper';

interface Props {
  title?: string;
  message?: string;
  showHeader?: boolean;
}

export default function NoPermissionGuard({
  title = 'Không có quyền truy cập',
  message = 'Tài khoản của bạn không được cấp quyền truy cập màn hình này. Vui lòng liên hệ Quản trị viên để được hỗ trợ mở quyền.',
  showHeader = true,
}: Props) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { user } = useAuth();

  return (
    <View style={[styles.container, { backgroundColor: '#F8FAFC' }]}>
      {/* Top Header */}
      {showHeader && (
        <View style={[styles.headerTop, { backgroundColor: colors.primary, paddingTop: Math.max(insets.top + 8, 44) }]}>
          <TouchableOpacity activeOpacity={0.8} onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <BaseText variant="h2" style={styles.headerTitle}>
            {title}
          </BaseText>
          <View style={{ width: 32 }} />
        </View>
      )}

      {/* Main Guard Card */}
      <View style={styles.content}>
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name="lock-closed" size={38} color="#DC2626" />
          </View>

          <BaseText variant="h2" style={styles.cardTitle}>
            TRUY CẬP BỊ TỪ CHỐI
          </BaseText>

          <View style={styles.roleTag}>
            <Ionicons name="person-circle-outline" size={14} color="#64748B" style={{ marginRight: 4 }} />
            <BaseText variant="caption" style={styles.roleTagText}>
              Vai trò: <BaseText variant="caption" style={{ fontWeight: '700', color: '#0F172A' }}>{getRoleLabel(user?.role)}</BaseText>
            </BaseText>
          </View>

          <BaseText variant="body" style={styles.cardMessage}>
            {message}
          </BaseText>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.back()}
            style={[styles.btn, { backgroundColor: colors.primary }]}
          >
            <Ionicons name="arrow-back" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
            <BaseText variant="body" style={styles.btnText}>
              QUAY LẠI TRANG TRƯỚC
            </BaseText>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
  },
  backBtn: { padding: 4 },
  headerTitle: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 17 },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#DC2626',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  roleTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 16,
  },
  roleTagText: {
    fontSize: 12,
    color: '#475569',
  },
  cardMessage: {
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,
    paddingHorizontal: 20,
    borderRadius: 12,
    width: '100%',
  },
  btnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13.5,
  },
});
