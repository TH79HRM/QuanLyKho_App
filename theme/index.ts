import { MD3LightTheme } from 'react-native-paper';
import { colors } from './colors';
import { typography } from './typography';
import { spacing, borderRadius, shadow } from './spacing';

// Green theme configuration
export const greenTheme = {
  colors: colors.green,
  typography,
  spacing,
  borderRadius,
  shadow: shadow.light,
};

// Red theme configuration
export const redTheme = {
  colors: colors.red,
  typography,
  spacing,
  borderRadius,
  shadow: shadow.light,
};

// React Native Paper theme overrides
export const paperGreenTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: colors.green.primary,
    background: colors.green.background,
    error: colors.green.error,
  },
};

export const paperRedTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: colors.red.primary,
    background: colors.red.background,
    error: colors.red.error,
  },
};

export const theme = {
  colors,
  typography,
  spacing,
  borderRadius,
  shadow,
};
