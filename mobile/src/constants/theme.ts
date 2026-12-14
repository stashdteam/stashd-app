/**
 * Stashd colours: white + burgundy editorial theme (same tokens as the web app's theme.css).
 */
import { Platform } from 'react-native';

export const Colors = {
  light: {
    background: '#FFFFFF',
    surface: '#FBF6F7',
    text: '#3A1118',
    muted: 'rgba(58,17,24,0.62)',
    accent: '#7A1F2E', // buttons, active tabs
    rose: '#A8445A',
    line: '#EEDFE2',
    onAccent: '#FFFFFF',
  },
  dark: {
    background: '#1A0D10',
    surface: '#26141A',
    text: '#F7ECEE',
    muted: 'rgba(247,236,238,0.7)',
    accent: '#C25466',
    rose: '#C25466',
    line: '#3E2328',
    onAccent: '#FFFFFF',
  },
} as const;

/** Solid button colour differs from the accent in dark mode. */
export const ButtonColor = { light: '#7A1F2E', dark: '#9E2B3D' } as const;

export type Theme = (typeof Colors)['light'] | (typeof Colors)['dark'];

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', serif: 'ui-serif' },
  default: { sans: 'normal', serif: 'serif' },
  web: { sans: 'system-ui, sans-serif', serif: 'ui-serif, Georgia, serif' },
})!;

export const Spacing = { one: 4, two: 8, three: 16, four: 24, five: 32, six: 64 } as const;
