import React from 'react';
import { Text, TextProps, StyleSheet } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { typography } from '../../theme/typography';

interface BaseTextProps extends TextProps {
  variant?: 'h1' | 'h2' | 'h3' | 'body' | 'caption';
  color?: 'primary' | 'text' | 'textSecondary' | 'error';
  align?: 'left' | 'center' | 'right' | 'justify';
}

export default function BaseText({
  variant = 'body',
  color = 'text',
  align = 'left',
  style,
  children,
  ...props
}: BaseTextProps) {
  const { colors } = useTheme();

  const getTextColor = () => {
    switch (color) {
      case 'primary':
        return colors.primary;
      case 'textSecondary':
        return colors.textSecondary;
      case 'error':
        return colors.error;
      case 'text':
      default:
        return colors.text;
    }
  };

  return (
    <Text
      style={[
        styles.text,
        typography[variant],
        { color: getTextColor(), textAlign: align },
        style,
      ]}
      {...props}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: {
    fontFamily: 'System',
  },
});
