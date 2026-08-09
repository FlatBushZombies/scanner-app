export const Colors = {
  background: '#142b2c',
  backgroundElevated: '#1f2a25',
  surface: 'rgba(31, 42, 37, 0.88)',
  surfaceGlass: 'rgba(31, 42, 37, 0.72)',
  border: 'rgba(255, 244, 223, 0.16)',
  borderStrong: 'rgba(255, 244, 223, 0.28)',
  text: '#fff4df',
  textSecondary: 'rgba(255, 244, 223, 0.72)',
  textTertiary: 'rgba(255, 244, 223, 0.45)',
  accent: '#eeb979',
  accentSoft: 'rgba(238, 185, 121, 0.18)',
  accentGlow: 'rgba(238, 185, 121, 0.45)',
  success: '#7fb069',
  warning: '#f1bd79',
  favorite: '#e07a5f',
  gradientStart: '#142b2c',
  gradientMid: '#304f46',
  gradientEnd: '#0d1c1d',
  sageGreen: '#6a9b5e',
  duskCat: '#1f2b1f',
  museumGold: '#eeb979',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const Radius = {
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  full: 999,
};

export const Typography = {
  largeTitle: { fontSize: 34, fontWeight: '700' as const, letterSpacing: 0.37 },
  title1: { fontSize: 28, fontWeight: '700' as const, letterSpacing: 0.36 },
  title2: { fontSize: 22, fontWeight: '600' as const, letterSpacing: 0.35 },
  title3: { fontSize: 20, fontWeight: '600' as const, letterSpacing: 0.38 },
  headline: { fontSize: 17, fontWeight: '600' as const, letterSpacing: -0.41 },
  body: { fontSize: 17, fontWeight: '400' as const, letterSpacing: -0.41 },
  callout: { fontSize: 16, fontWeight: '400' as const, letterSpacing: -0.32 },
  subhead: { fontSize: 15, fontWeight: '400' as const, letterSpacing: -0.24 },
  footnote: { fontSize: 13, fontWeight: '400' as const, letterSpacing: -0.08 },
  caption: { fontSize: 12, fontWeight: '400' as const, letterSpacing: 0 },
};

export const Shadows = {
  soft: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 8,
  },
  glow: {
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 12,
  },
};
