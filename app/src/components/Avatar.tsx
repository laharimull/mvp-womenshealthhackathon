// Round profile photo, or her initials on sand when there is none. Tap to choose a photo.
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/lib/theme';

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

type Props = { name: string; uri: string | null; size?: number; onPress?: () => void; testID?: string };

export function Avatar({ name, uri, size = 56, onPress, testID }: Props) {
  const circle = { width: size, height: size, borderRadius: size / 2 };
  const face = uri ? (
    <Image source={{ uri }} style={[circle, styles.ring]} contentFit="cover" accessibilityIgnoresInvertColors />
  ) : (
    <View style={[circle, styles.ring, styles.empty]}>
      <Text style={[styles.initials, { fontSize: size * 0.38 }]}>{initials(name)}</Text>
    </View>
  );
  if (!onPress) return face;
  return (
    <Pressable onPress={onPress} testID={testID} accessibilityRole="button"
      accessibilityLabel={uri ? 'Change your profile photo' : 'Add a profile photo'}
      style={({ pressed }) => pressed && { opacity: 0.8 }}>
      {face}
      <View style={[styles.badge, { width: size * 0.36, height: size * 0.36, borderRadius: size * 0.18 }]}>
        <Text style={[styles.plus, { fontSize: size * 0.26, lineHeight: size * 0.3 }]}>{uri ? '✎' : '+'}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ring: { borderWidth: 2, borderColor: colors.surface },
  empty: { backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  initials: { fontFamily: fonts.display, color: colors.primary },
  badge: {
    position: 'absolute', right: -2, bottom: -2, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.background,
  },
  plus: { color: colors.primaryText, fontFamily: fonts.bold, textAlign: 'center' },
});
