import {
  PLATFORM_BRANDING,
  PosterLanguage,
  PosterOrientation,
  PosterThemeId,
} from '@snapprint/contracts';

export interface PosterTheme {
  id: PosterThemeId;
  label: string;
  swatchColor: string;
  canvasBg: '#ffffff';
  borderColor: string;
  headerBg: string;
  headerText: string;
  headerSubtext: string;
  scanBg: string;
  scanBorder: string;
  scanAccent: string;
  scanText: string;
  footerBg: string;
  footerText: string;
  footerMuted: string;
  qrColor: '#000000';
  qrBg: '#ffffff';
}

export const DEFAULT_POSTER_PAPER_ID = 'A4';
export const DEFAULT_POSTER_ORIENTATION: PosterOrientation = 'portrait';
export const DEFAULT_POSTER_THEME_ID: PosterThemeId = 'royal_blue';
export const DEFAULT_POSTER_LANGUAGE: PosterLanguage = 'te';

export const POSTER_TELUGU_CONTENT = Object.freeze({
  headline: 'ప్రింట్ కావాలా?',
  subheadline: 'మీ మొబైల్ నుంచే ప్రింట్ చేయండి',
  scanLabel: 'ఇక్కడ స్కాన్ చేయండి',
  supportedFormats: 'ఫోటోలు • PDF • డాక్యుమెంట్లు',
  footerBrandPrefix: 'Powered by ',
  footerBrandName: PLATFORM_BRANDING.parentBrand,
  supportContact: PLATFORM_BRANDING.supportPhonesDisplay,
});

export const POSTER_THEMES: readonly PosterTheme[] = Object.freeze([
  {
    id: 'royal_blue',
    label: 'Royal Blue',
    swatchColor: '#1d4ed8',
    canvasBg: '#ffffff',
    borderColor: '#cbd5e1',
    headerBg: '#1d4ed8',
    headerText: '#ffffff',
    headerSubtext: '#dbeafe',
    scanBg: '#eff6ff',
    scanBorder: '#bfdbfe',
    scanAccent: '#1e40af',
    scanText: '#1e293b',
    footerBg: '#1e3a8a',
    footerText: '#ffffff',
    footerMuted: '#bfdbfe',
    qrColor: '#000000',
    qrBg: '#ffffff',
  },
  {
    id: 'emerald_green',
    label: 'Emerald Green',
    swatchColor: '#047857',
    canvasBg: '#ffffff',
    borderColor: '#cbd5e1',
    headerBg: '#047857',
    headerText: '#ffffff',
    headerSubtext: '#d1fae5',
    scanBg: '#ecfdf5',
    scanBorder: '#a7f3d0',
    scanAccent: '#065f46',
    scanText: '#1e293b',
    footerBg: '#064e3b',
    footerText: '#ffffff',
    footerMuted: '#a7f3d0',
    qrColor: '#000000',
    qrBg: '#ffffff',
  },
  {
    id: 'premium_orange',
    label: 'Premium Orange',
    swatchColor: '#c2410c',
    canvasBg: '#ffffff',
    borderColor: '#cbd5e1',
    headerBg: '#c2410c',
    headerText: '#ffffff',
    headerSubtext: '#ffedd5',
    scanBg: '#fff7ed',
    scanBorder: '#fed7aa',
    scanAccent: '#9a3412',
    scanText: '#1e293b',
    footerBg: '#7c2d12',
    footerText: '#ffffff',
    footerMuted: '#fed7aa',
    qrColor: '#000000',
    qrBg: '#ffffff',
  },
  {
    id: 'purple',
    label: 'Purple',
    swatchColor: '#6d28d9',
    canvasBg: '#ffffff',
    borderColor: '#cbd5e1',
    headerBg: '#6d28d9',
    headerText: '#ffffff',
    headerSubtext: '#ede9fe',
    scanBg: '#f5f3ff',
    scanBorder: '#ddd6fe',
    scanAccent: '#5b21b6',
    scanText: '#1e293b',
    footerBg: '#4c1d95',
    footerText: '#ffffff',
    footerMuted: '#ddd6fe',
    qrColor: '#000000',
    qrBg: '#ffffff',
  },
  {
    id: 'red',
    label: 'Red',
    swatchColor: '#b91c1c',
    canvasBg: '#ffffff',
    borderColor: '#cbd5e1',
    headerBg: '#b91c1c',
    headerText: '#ffffff',
    headerSubtext: '#fee2e2',
    scanBg: '#fef2f2',
    scanBorder: '#fecaca',
    scanAccent: '#991b1b',
    scanText: '#1e293b',
    footerBg: '#7f1d1d',
    footerText: '#ffffff',
    footerMuted: '#fecaca',
    qrColor: '#000000',
    qrBg: '#ffffff',
  },
  {
    id: 'classic_bw',
    label: 'Classic Black & White',
    swatchColor: '#0f172a',
    canvasBg: '#ffffff',
    borderColor: '#334155',
    headerBg: '#0f172a',
    headerText: '#ffffff',
    headerSubtext: '#e2e8f0',
    scanBg: '#f8fafc',
    scanBorder: '#94a3b8',
    scanAccent: '#0f172a',
    scanText: '#0f172a',
    footerBg: '#0f172a',
    footerText: '#ffffff',
    footerMuted: '#cbd5e1',
    qrColor: '#000000',
    qrBg: '#ffffff',
  },
]);

export function getPosterTheme(themeId: PosterThemeId): PosterTheme {
  return POSTER_THEMES.find((theme) => theme.id === themeId) ?? POSTER_THEMES[0]!;
}
