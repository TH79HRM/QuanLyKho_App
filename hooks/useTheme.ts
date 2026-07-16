import { useAppStore } from '../store/app.store';
import { greenTheme, redTheme, paperGreenTheme, paperRedTheme } from '../theme';

/**
 * Hook to access current color theme (green/red), spacing, and paper themes.
 */
export function useTheme() {
  const { colorTheme, toggleColorTheme } = useAppStore();
  const isRed = colorTheme === 'red';
  
  const currentTheme = isRed ? redTheme : greenTheme;
  const paperTheme = isRed ? paperRedTheme : paperGreenTheme;

  return {
    isRed,
    colorTheme,
    toggleColorTheme,
    theme: currentTheme,
    colors: currentTheme.colors,
    typography: currentTheme.typography,
    spacing: currentTheme.spacing,
    borderRadius: currentTheme.borderRadius,
    shadow: currentTheme.shadow,
    paperTheme,
  };
}
