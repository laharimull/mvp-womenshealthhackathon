// Completion ring: one arc per section, filled when that section's required questions are answered.
// Tapping an arc (or its label below) jumps to that section.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { SectionIcon } from '@/components/SectionIcon';
import type { Segment } from '@/lib/questionnaire';
import { colors, fonts, space, TAP, type } from '@/lib/theme';

const SIZE = 168;
const STROKE = 16;
const GAP_DEG = 6;

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arc(start: number, end: number) {
  const r = (SIZE - STROKE) / 2;
  const a = polar(SIZE / 2, SIZE / 2, r, start);
  const b = polar(SIZE / 2, SIZE / 2, r, end);
  return `M ${a.x} ${a.y} A ${r} ${r} 0 ${end - start > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
}

type Props = { segments: Segment[]; current?: string; onSelect: (section: string) => void };

export function ProgressRing({ segments, current, onSelect }: Props) {
  const done = segments.filter((s) => s.complete).length;
  const step = 360 / segments.length;
  return (
    <View style={styles.wrap} testID="progress-ring"
      accessibilityLabel={`${done} of ${segments.length} sections complete`}>
      <View style={{ width: SIZE, height: SIZE }}>
        <Svg width={SIZE} height={SIZE} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {segments.map((s, i) => (
            <Path key={s.section} d={arc(i * step + GAP_DEG / 2, (i + 1) * step - GAP_DEG / 2)}
              stroke={s.complete ? colors.primary : colors.blush} strokeWidth={s.section === current ? STROKE + 4 : STROKE}
              strokeLinecap="round" fill="none" onPress={() => onSelect(s.section)} />
          ))}
        </Svg>
        <View style={styles.center} pointerEvents="none">
          <Text style={[type.title, { fontSize: 32 }]} testID="ring-percent">{Math.round((done / segments.length) * 100)}%</Text>
          <Text style={type.small}>complete</Text>
        </View>
      </View>
      <View style={styles.legend}>
        {segments.map((s) => (
          <Pressable key={s.section} accessibilityRole="button" testID={`ring-segment-${s.section}`}
            accessibilityLabel={`${s.title}: ${s.complete ? 'complete' : 'not complete'}. Go to section.`}
            accessibilityState={{ selected: s.section === current }}
            onPress={() => onSelect(s.section)}
            style={[styles.chip, s.complete && styles.chipDone, s.section === current && { borderColor: colors.primary }]}>
            <View style={[styles.icon, s.complete && { backgroundColor: colors.primary }]}>
              <SectionIcon section={s.complete ? 'check' : s.section} colour={s.complete ? colors.primaryText : colors.primary}
                size={18} />
            </View>
            <Text style={[type.small, { color: colors.text, fontFamily: s.section === current ? fonts.bold : fonts.regular }]}>
              {s.title}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'center' },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: TAP, paddingLeft: space.sm, paddingRight: space.md,
    borderRadius: 24, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface,
  },
  chipDone: { backgroundColor: colors.selected },
  icon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blush },
});
