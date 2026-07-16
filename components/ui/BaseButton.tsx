import React from 'react';
import { TouchableOpacity, ActivityIndicator, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import BaseText from './BaseText';

interface BaseButtonProps {
  title: string;
  onPress: () => void;
  type?: 'contained' | 'outlined' | 'text';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export default function BaseButton({
  title,
  onPress,
  type = 'contained',
  loading = false,
  disabled = false,
  style,
}: BaseButtonProps) {
  const { colors, spacing, borderRadius } = useTheme();

  const getButtonStyle = (): ViewStyle => {
    switch (type) {
      case 'outlined':
        return {
          backgroundColor: 'transparent',
          borderWidth: 1.5,
          borderColor: colors.primary,
        };
      case 'text':
        return {
          backgroundColor: 'transparent',
          paddingVertical: spacing.xs,
        };
      case 'contained':
      default:
        return {
          backgroundColor: colors.primary,
        };
    }
  };

  const getTextColor = () => {
    if (disabled) return 'textSecondary';
    switch (type) {
      case 'outlined':
      case 'text':
        return 'primary';
      case 'contained':
      default:
        return 'text'; // On primary we render text using the default light theme color or custom logic
    }
  };

  return (
    <TouchableOpacity
      style={[
        styles.button,
        { borderRadius: borderRadius.md, paddingVertical: spacing.sm },
        getButtonStyle(),
        disabled && { opacity: 0.5, backgroundColor: colors.border },
        style,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
    >
      {loading ? (
        <ActivityIndicator color={type === 'contained' ? '#ffffff' : colors.primary} size="small" />
      ) : (
        <BaseText
          variant="body"
          align="center"
          style={[
            styles.text,
            type === 'contained' && !disabled && { color: '#ffffff' },
            type === 'text' && { fontWeight: '700' },
          ]}
          color={getTextColor()}
        >
          {title}
        </BaseText>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
  },
  text: {
    fontWeight: 'bold',
  },
});
