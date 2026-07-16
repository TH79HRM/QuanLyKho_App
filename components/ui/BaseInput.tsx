import React, { useState } from 'react';
import { View, TextInput, TextInputProps, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../hooks/useTheme';
import BaseText from './BaseText';

interface BaseInputProps extends TextInputProps {
  label?: string;
  error?: string;
  leftIconName?: any; // Ionicons icon name
  rightIcon?: React.ReactNode;
}

export default function BaseInput({
  label,
  error,
  style,
  leftIconName,
  rightIcon,
  onFocus,
  onBlur,
  ...props
}: BaseInputProps) {
  const { colors, spacing } = useTheme();
  const [isFocused, setIsFocused] = useState(false);

  const handleFocus = (e: any) => {
    setIsFocused(true);
    if (onFocus) onFocus(e);
  };

  const handleBlur = (e: any) => {
    setIsFocused(false);
    if (onBlur) onBlur(e);
  };

  return (
    <View style={[styles.container, { marginBottom: spacing.md }]}>
      {label && (
        <BaseText
          variant="caption"
          style={[styles.label, { marginBottom: spacing.xs }]}
          color="textSecondary"
        >
          {label}
        </BaseText>
      )}

      <View
        style={[
          styles.inputContainer,
          {
            borderColor: error
              ? colors.error
              : isFocused
              ? colors.primary
              : colors.border,
            borderRadius: 12,
            backgroundColor: '#FAFAFA',
            paddingHorizontal: spacing.sm,
            borderWidth: isFocused || error ? 1.8 : 1, // Thicker border on active focus
          },
        ]}
      >
        {leftIconName && (
          <Ionicons
            name={leftIconName}
            size={20}
            color={isFocused ? colors.primary : colors.textSecondary}
            style={styles.leftIcon}
          />
        )}

        <TextInput
          style={[
            styles.input,
            {
              color: colors.text,
            },
            style,
          ]}
          placeholderTextColor="#B0B0B0"
          onFocus={handleFocus}
          onBlur={handleBlur}
          {...props}
        />

        {rightIcon && <View style={styles.rightIconContainer}>{rightIcon}</View>}
      </View>

      {error && (
        <BaseText
          variant="caption"
          style={[styles.error, { marginTop: spacing.xs }]}
          color="error"
        >
          {error}
        </BaseText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  label: {
    fontWeight: '600',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
  },
  leftIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 16,
    height: '100%',
    paddingVertical: 10,
  },
  rightIconContainer: {
    marginLeft: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  error: {
    fontWeight: '500',
  },
});
