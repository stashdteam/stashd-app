import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

type Android = Extract<ComponentProps<typeof SymbolView>['name'], { android?: unknown }>['android'];

/** Line icons instead of emojis: SF Symbols on iPhone, Material Symbols on Android. */
const ICONS = {
  bell: { ios: 'bell', android: 'notifications' },
  lock: { ios: 'lock', android: 'lock' },
  people: { ios: 'person.2', android: 'group' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh' },
  check: { ios: 'checkmark', android: 'check' },
  circle: { ios: 'circle', android: 'radio_button_unchecked' },
  down: { ios: 'arrow.down', android: 'arrow_downward' },
  camera: { ios: 'camera', android: 'add_a_photo' },
  share: { ios: 'square.and.arrow.up', android: 'share' },
  link: { ios: 'link', android: 'link' },
  sort: { ios: 'arrow.up.arrow.down', android: 'swap_vert' },
  filter: { ios: 'line.3.horizontal.decrease', android: 'filter_list' },
  chevron: { ios: 'chevron.down', android: 'expand_more' },
  more: { ios: 'ellipsis', android: 'more_horiz' },
  flag: { ios: 'flag', android: 'flag' },
  block: { ios: 'hand.raised', android: 'block' },
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18, color, style }: { name: IconName; size?: number; color: string; style?: StyleProp<ViewStyle> }) {
  const n = ICONS[name];
  return (
    <SymbolView
      name={{ ios: n.ios, android: n.android as Android, web: n.android as Android }}
      size={size}
      tintColor={color}
      style={[{ width: size, height: size }, style]}
      accessible={false}
    />
  );
}
