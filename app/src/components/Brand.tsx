// HerSignal brand: the logo mark (redrawn as a vector from the logo file) and the wordmark.
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors, fonts } from '@/lib/theme';

/** The rounded green square with the signal glyph. */
export function BrandMark({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="HerSignal logo">
      <Rect width="100" height="100" rx="22" fill={colors.primary} />
      <Rect x="46.8" y="31.5" width="5.6" height="6" fill={colors.background} />
      <Path d="M49.6 36 C49.6 47 30.5 51 30.5 70.5 M49.6 36 C49.6 47 68.7 51 68.7 70.5" fill="none"
        stroke={colors.background} strokeWidth="5.6" strokeLinecap="round" />
      <Circle cx="49.6" cy="75" r="5.8" fill={colors.background} />
    </Svg>
  );
}

/** Logo mark plus "HerSignal" in the display serif. */
export function Wordmark({ size = 44 }: { size?: number }) {
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel="HerSignal">
      <BrandMark size={size} />
      <Text style={[styles.word, { fontSize: size * 0.82, lineHeight: size }]}>HerSignal</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  word: { fontFamily: fonts.display, color: colors.text, letterSpacing: -0.5 },
});
