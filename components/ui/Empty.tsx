import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import BaseText from './BaseText';
import { useTheme } from '../../hooks/useTheme';

interface EmptyProps {
  message?: string;
}

export default function Empty({ message }: EmptyProps) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();

  return (
    <View style={styles.container}>
      <Ionicons name="folder-open-outline" size={64} color={colors.textSecondary} />
      <BaseText
        variant="body"
        color="textSecondary"
        align="center"
        style={{ marginTop: spacing.sm }}
      >
        {message || t('common.no_data', 'Không có dữ liệu')}
      </BaseText>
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
