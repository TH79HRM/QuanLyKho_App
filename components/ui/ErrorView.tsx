import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import BaseText from './BaseText';
import BaseButton from './BaseButton';
import { useTheme } from '../../hooks/useTheme';

interface ErrorViewProps {
  message?: string;
  onRetry?: () => void;
}

export default function ErrorView({ message, onRetry }: ErrorViewProps) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();

  return (
    <View style={styles.container}>
      <Ionicons name="alert-circle-outline" size={64} color={colors.error} />
      <BaseText
        variant="body"
        color="error"
        align="center"
        style={{ marginTop: spacing.sm, marginBottom: spacing.md }}
      >
        {message || t('common.error_occurred', 'Đã xảy ra lỗi')}
      </BaseText>
      {onRetry && (
        <BaseButton title={t('common.retry', 'Thử lại')} onPress={onRetry} type="outlined" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
