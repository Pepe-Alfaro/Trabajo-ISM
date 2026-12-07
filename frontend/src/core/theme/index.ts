import { useColorScheme } from 'react-native';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceVariant: string;
  card: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  danger: string;
  dangerText: string;
  success: string;
  warning: string;
  border: string;
  chipBackground: string;
  chipText: string;
  chipSelectedBackground: string;
  chipSelectedText: string;
}

export interface ThemeSpacing {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
}

export interface ThemeBorderRadius {
  sm: number;
  md: number;
  lg: number;
  full: number;
}

export interface ThemeTypographyStyle {
  fontSize: number;
  fontWeight: '400' | '500' | '600' | '700' | '800';
  lineHeight: number;
}

export interface ThemeTypography {
  h1: ThemeTypographyStyle;
  h2: ThemeTypographyStyle;
  h3: ThemeTypographyStyle;
  body: ThemeTypographyStyle;
  caption: ThemeTypographyStyle;
  label: ThemeTypographyStyle;
}

export interface Theme {
  colors: ThemeColors;
  spacing: ThemeSpacing;
  borderRadius: ThemeBorderRadius;
  typography: ThemeTypography;
  isDark: boolean;
}

const lightColors: ThemeColors = {
  background: '#F5F7FA',
  surface: '#FFFFFF',
  surfaceVariant: '#EEF2F7',
  card: '#FFFFFF',
  text: '#111827',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  primary: '#2563EB',
  primaryText: '#FFFFFF',
  danger: '#DC2626',
  dangerText: '#FFFFFF',
  success: '#16A34A',
  warning: '#D97706',
  border: '#E5E7EB',
  chipBackground: '#E5E7EB',
  chipText: '#374151',
  chipSelectedBackground: '#2563EB',
  chipSelectedText: '#FFFFFF',
};

const darkColors: ThemeColors = {
  background: '#0B1120',
  surface: '#111827',
  surfaceVariant: '#1E293B',
  card: '#161F30',
  text: '#F9FAFB',
  textSecondary: '#D1D5DB',
  textMuted: '#9CA3AF',
  primary: '#3B82F6',
  primaryText: '#FFFFFF',
  danger: '#EF4444',
  dangerText: '#FFFFFF',
  success: '#22C55E',
  warning: '#F59E0B',
  border: '#273244',
  chipBackground: '#1E293B',
  chipText: '#D1D5DB',
  chipSelectedBackground: '#3B82F6',
  chipSelectedText: '#FFFFFF',
};

const spacing: ThemeSpacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

const borderRadius: ThemeBorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 9999,
};

const typography: ThemeTypography = {
  h1: { fontSize: 28, fontWeight: '800', lineHeight: 34 },
  h2: { fontSize: 22, fontWeight: '700', lineHeight: 28 },
  h3: { fontSize: 17, fontWeight: '700', lineHeight: 22 },
  body: { fontSize: 15, fontWeight: '400', lineHeight: 21 },
  caption: { fontSize: 12, fontWeight: '500', lineHeight: 16 },
  label: { fontSize: 14, fontWeight: '600', lineHeight: 18 },
};

export function useTheme(): Theme {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  return {
    colors: isDark ? darkColors : lightColors,
    spacing,
    borderRadius,
    typography,
    isDark,
  };
}
