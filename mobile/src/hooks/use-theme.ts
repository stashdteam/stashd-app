import { useColorScheme } from 'react-native';

import { ButtonColor, Colors } from '@/constants/theme';

/** Current colours for light or dark mode. */
export function useTheme() {
  const mode = useColorScheme() === 'dark' ? 'dark' : 'light';
  return { ...Colors[mode], button: ButtonColor[mode], mode } as const;
}
