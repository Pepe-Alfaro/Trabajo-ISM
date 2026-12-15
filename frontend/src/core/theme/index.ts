import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { type AccentId, useSettings } from '@/core/settings';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceVariant: string;
  surfaceStrong: string;
  card: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textFaint: string;
  primary: string;
  primaryText: string;
  primarySoft: string;
  primaryStrong: string;
  danger: string;
  dangerText: string;
  dangerSoft: string;
  success: string;
  warning: string;
  border: string;
  tabBar: string;
  tabBarBorder: string;
  tabActive: string;
  tabInactive: string;
  chipBackground: string;
  chipText: string;
  chipSelectedBackground: string;
  chipSelectedText: string;
  overlay: string;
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
  xl: number;
  full: number;
}

export type FontWeight = '400' | '500' | '600' | '700' | '800';

export interface ThemeTypographyStyle {
  fontSize: number;
  fontFamily: string;
  lineHeight: number;
  letterSpacing?: number;
}

export interface ThemeTypography {
  display: ThemeTypographyStyle;
  h1: ThemeTypographyStyle;
  h2: ThemeTypographyStyle;
  h3: ThemeTypographyStyle;
  body: ThemeTypographyStyle;
  bodyStrong: ThemeTypographyStyle;
  caption: ThemeTypographyStyle;
  label: ThemeTypographyStyle;
  overline: ThemeTypographyStyle;
}

export interface Theme {
  colors: ThemeColors;
  spacing: ThemeSpacing;
  borderRadius: ThemeBorderRadius;
  typography: ThemeTypography;
  fonts: Record<FontWeight, string>;
  isDark: boolean;
}

export const fonts: Record<FontWeight, string> = {
  '400': 'Geist_400Regular',
  '500': 'Geist_500Medium',
  '600': 'Geist_600SemiBold',
  '700': 'Geist_700Bold',
  '800': 'Geist_800ExtraBold',
};

export function font(weight: FontWeight): { fontFamily: string } {
  return { fontFamily: fonts[weight] };
}

const darkColors: ThemeColors = {
  background: '#0E0F0E',
  surface: '#171917',
  surfaceVariant: '#202320',
  surfaceStrong: '#2A2E2A',
  card: '#171917',
  text: '#F2F3EF',
  textSecondary: '#A3A7A1',
  textMuted: '#8C918B',
  textFaint: '#767B74',
  primary: '#C5F24A',
  primaryText: '#0B0C0B',
  primarySoft: 'rgba(197,242,74,0.12)',
  primaryStrong: '#C5F24A',
  danger: '#FF5B5B',
  dangerText: '#0B0C0B',
  dangerSoft: 'rgba(255,91,91,0.12)',
  success: '#C5F24A',
  warning: '#FF8A45',
  border: '#2A2E2A',
  tabBar: '#141614',
  tabBarBorder: '#232623',
  tabActive: '#F2F3EF',
  tabInactive: '#868B85',
  chipBackground: '#202320',
  chipText: '#F2F3EF',
  chipSelectedBackground: '#F2F3EF',
  chipSelectedText: '#0B0C0B',
  overlay: 'rgba(0,0,0,0.6)',
};

const lightColors: ThemeColors = {
  background: '#F3F4F0',
  surface: '#FFFFFF',
  surfaceVariant: '#ECEEE9',
  surfaceStrong: '#DFE2DC',
  card: '#FFFFFF',
  text: '#121412',
  textSecondary: '#6A7069',
  textMuted: '#6A7069',
  textFaint: '#9A9F98',
  primary: '#C5F24A',
  primaryText: '#0B0C0B',
  primarySoft: 'rgba(120,170,0,0.14)',
  primaryStrong: '#4C7500',
  danger: '#E03E3E',
  dangerText: '#FFFFFF',
  dangerSoft: 'rgba(224,62,62,0.10)',
  success: '#4C7500',
  warning: '#D9661F',
  border: '#DFE2DC',
  tabBar: '#FFFFFF',
  tabBarBorder: '#DFE2DC',
  tabActive: '#121412',
  tabInactive: '#8A8F89',
  chipBackground: '#ECEEE9',
  chipText: '#121412',
  chipSelectedBackground: '#121412',
  chipSelectedText: '#FFFFFF',
  overlay: 'rgba(11,12,11,0.25)',
};

const spacing: ThemeSpacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

const borderRadius: ThemeBorderRadius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  full: 9999,
};

const typography: ThemeTypography = {
  display: { fontSize: 32, fontFamily: fonts['700'], lineHeight: 36, letterSpacing: -0.6 },
  h1: { fontSize: 28, fontFamily: fonts['700'], lineHeight: 32, letterSpacing: -0.5 },
  h2: { fontSize: 24, fontFamily: fonts['600'], lineHeight: 28, letterSpacing: -0.2 },
  h3: { fontSize: 18, fontFamily: fonts['600'], lineHeight: 22 },
  body: { fontSize: 15, fontFamily: fonts['400'], lineHeight: 21 },
  bodyStrong: { fontSize: 15, fontFamily: fonts['600'], lineHeight: 20 },
  caption: { fontSize: 13, fontFamily: fonts['400'], lineHeight: 17 },
  label: { fontSize: 14, fontFamily: fonts['500'], lineHeight: 18 },
  overline: { fontSize: 11, fontFamily: fonts['600'], lineHeight: 14, letterSpacing: 0.9 },
};

type AccentPalette = Pick<ThemeColors, 'primary' | 'primaryText' | 'primarySoft' | 'primaryStrong'>;

export const ACCENTS: {
  id: AccentId;
  label: string;
  dark: AccentPalette;
  light: AccentPalette;
}[] = [
  {
    id: 'lime',
    label: 'Lima',
    dark: { primary: '#C5F24A', primaryText: '#0B0C0B', primarySoft: 'rgba(197,242,74,0.12)', primaryStrong: '#C5F24A' },
    light: { primary: '#C5F24A', primaryText: '#0B0C0B', primarySoft: 'rgba(120,170,0,0.14)', primaryStrong: '#4C7500' },
  },
  {
    id: 'blue',
    label: 'Azul',
    dark: { primary: '#6CB4FF', primaryText: '#06121F', primarySoft: 'rgba(108,180,255,0.14)', primaryStrong: '#6CB4FF' },
    light: { primary: '#6CB4FF', primaryText: '#06121F', primarySoft: 'rgba(31,95,196,0.12)', primaryStrong: '#1F5FC4' },
  },
  {
    id: 'orange',
    label: 'Naranja',
    dark: { primary: '#FFA24C', primaryText: '#1A0E02', primarySoft: 'rgba(255,162,76,0.14)', primaryStrong: '#FFA24C' },
    light: { primary: '#FFA24C', primaryText: '#1A0E02', primarySoft: 'rgba(194,87,12,0.12)', primaryStrong: '#B4500B' },
  },
  {
    id: 'pink',
    label: 'Rosa',
    dark: { primary: '#FF7EB3', primaryText: '#1F0510', primarySoft: 'rgba(255,126,179,0.14)', primaryStrong: '#FF7EB3' },
    light: { primary: '#FF7EB3', primaryText: '#1F0510', primarySoft: 'rgba(194,24,91,0.10)', primaryStrong: '#B8165A' },
  },
  {
    id: 'violet',
    label: 'Violeta',
    dark: { primary: '#B9A2FF', primaryText: '#120A24', primarySoft: 'rgba(185,162,255,0.14)', primaryStrong: '#B9A2FF' },
    light: { primary: '#B9A2FF', primaryText: '#120A24', primarySoft: 'rgba(109,63,224,0.10)', primaryStrong: '#6234D6' },
  },
  {
    id: 'mint',
    label: 'Menta',
    dark: { primary: '#52E5B8', primaryText: '#03170F', primarySoft: 'rgba(82,229,184,0.13)', primaryStrong: '#52E5B8' },
    light: { primary: '#52E5B8', primaryText: '#03170F', primarySoft: 'rgba(14,143,106,0.12)', primaryStrong: '#0B7A5A' },
  },
];

export function useTheme(): Theme {
  const systemScheme = useColorScheme();
  const preference = useSettings((state) => state.theme);
  const accentId = useSettings((state) => state.accent);
  const isDark = preference === 'system' ? systemScheme !== 'light' : preference === 'dark';
  const colors = useMemo(() => {
    const accent = ACCENTS.find((item) => item.id === accentId) ?? ACCENTS[0];
    return { ...(isDark ? darkColors : lightColors), ...(isDark ? accent.dark : accent.light) };
  }, [accentId, isDark]);

  return {
    colors,
    spacing,
    borderRadius,
    typography,
    fonts,
    isDark,
  };
}
