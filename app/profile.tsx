import React from 'react';
import { View, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import BaseText from '../components/ui/BaseText';
import BaseButton from '../components/ui/BaseButton';
import BaseCard from '../components/ui/BaseCard';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';

export default function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const { colorTheme, toggleColorTheme, colors, spacing, borderRadius } = useTheme();
  const { user, logout } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleLanguageChange = (lang: string) => {
    i18n.changeLanguage(lang);
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingBottom: insets.bottom }]}>
      {/* Header Bar */}
      <View style={[styles.headerBar, { borderBottomColor: colors.border, paddingHorizontal: spacing.md }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <BaseText variant="h2" style={styles.headerTitle}>
          {t('tabs.profile', 'Cá nhân')}
        </BaseText>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
        <BaseCard style={styles.profileCard}>
          <View style={[styles.avatarPlaceholder, { backgroundColor: colors.primary }]}>
            <BaseText variant="h1" style={{ color: '#fff', fontWeight: 'bold' }}>
              {user?.name?.charAt(0).toUpperCase() || 'U'}
            </BaseText>
          </View>
          <BaseText variant="h2" style={styles.name}>
            {user?.name || 'User'}
          </BaseText>
          <BaseText variant="body" color="textSecondary">
            {user?.email || 'user@example.com'}
          </BaseText>
          <View style={[styles.roleBadge, { backgroundColor: colors.surface, borderRadius: borderRadius.sm, marginTop: spacing.xs }]}>
            <BaseText variant="caption" style={{ color: colors.primary, fontWeight: '700' }}>
              {user?.role || 'STAFF'}
            </BaseText>
          </View>
        </BaseCard>

        <BaseCard style={styles.settingsCard}>
          <BaseText variant="h3" style={{ marginBottom: spacing.md }}>
            {t('profile.settings', 'Cài đặt hệ thống')}
          </BaseText>

          {/* Green/Red Theme Custom Switch (Label removed and size reduced) */}
          <View style={styles.settingItem}>
            <BaseText variant="body">{t('theme.color_theme', 'Màu chủ đạo')}</BaseText>
            <TouchableOpacity
              style={[
                styles.switchContainer,
                {
                  backgroundColor: colorTheme === 'green' ? '#E8F5E9' : '#FFEBEE',
                  borderColor: colorTheme === 'green' ? '#81C784' : '#E57373',
                },
              ]}
              onPress={() => toggleColorTheme()}
              activeOpacity={0.8}
            >
              <View style={styles.switchLabels}>
                <Ionicons name="leaf" size={10} color={colorTheme === 'green' ? '#1B5E20' : '#B0B0B0'} />
                <Ionicons name="flame" size={10} color={colorTheme === 'red' ? '#C62828' : '#B0B0B0'} />
              </View>
              <View
                style={[
                  styles.switchKnob,
                  {
                    backgroundColor: colorTheme === 'green' ? '#1B5E20' : '#C62828',
                    left: colorTheme === 'green' ? 2 : 26,
                  },
                ]}
              />
            </TouchableOpacity>
          </View>

          {/* Language selection */}
          <View style={[styles.settingItem, { borderBottomWidth: 0 }]}>
            <BaseText variant="body">{t('profile.language', 'Ngôn ngữ')}</BaseText>
            <View style={styles.langButtons}>
              <BaseButton
                title="VI"
                type={i18n.language === 'vi' ? 'contained' : 'outlined'}
                onPress={() => handleLanguageChange('vi')}
                style={styles.langBtn}
              />
              <BaseButton
                title="EN"
                type={i18n.language === 'en' ? 'contained' : 'outlined'}
                onPress={() => handleLanguageChange('en')}
                style={styles.langBtn}
              />
            </View>
          </View>
        </BaseCard>

        <BaseButton
          title={t('profile.logout', 'Đăng xuất')}
          onPress={handleLogout}
          type="contained"
          style={styles.logoutButton}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontWeight: 'bold',
  },
  profileCard: {
    padding: 24,
    alignItems: 'center',
    marginBottom: 24,
  },
  avatarPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  name: {
    fontWeight: 'bold',
    marginBottom: 4,
  },
  roleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  settingsCard: {
    padding: 16,
    marginBottom: 24,
  },
  settingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ccc',
  },
  switchContainerWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  switchContainer: {
    width: 48,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    position: 'relative',
  },
  switchKnob: {
    width: 18,
    height: 18,
    borderRadius: 9,
    position: 'absolute',
    top: 1.5,
  },
  switchLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    width: '100%',
    position: 'absolute',
  },
  langButtons: {
    flexDirection: 'row',
  },
  langBtn: {
    paddingHorizontal: 12,
    marginLeft: 8,
    minWidth: 50,
  },
  logoutButton: {
    backgroundColor: '#D32F2F',
    marginTop: 12,
  },
});
