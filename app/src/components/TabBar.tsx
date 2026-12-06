// Bottom navigation for her screens: Home, Assessment, Timeline, Profile. The active tab is filled green.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors, fonts, space } from '@/lib/theme';

export type Tab = 'home' | 'assessments' | 'timeline' | 'me';

const TABS: { id: Tab; label: string; href: '/consumer' | '/assessments' | '/timeline' | '/me' }[] = [
  { id: 'home', label: 'Home', href: '/consumer' },
  { id: 'assessments', label: 'Assessment', href: '/assessments' },
  { id: 'timeline', label: 'Timeline', href: '/timeline' },
  { id: 'me', label: 'Profile', href: '/me' },
];

function Icon({ tab, colour }: { tab: Tab; colour: string }) {
  const p = { stroke: colour, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {tab === 'home' ? <Path d="M4 11l8-6.5 8 6.5V20h-5v-5.5H9V20H4z" {...p} /> : null}
      {tab === 'assessments' ? (<><Path d="M8 4h8v3H8z" {...p} /><Path d="M6 6H5v15h14V6h-1" {...p} /><Path d="M8.5 13l2.2 2.2L15.5 10.5" {...p} /></>) : null}
      {tab === 'timeline' ? (<><Path d="M6 3v18" {...p} /><Circle cx="6" cy="7" r="1.8" {...p} /><Circle cx="6" cy="17" r="1.8" {...p} /><Path d="M10 7h9M10 17h7" {...p} /></>) : null}
      {tab === 'me' ? (<><Circle cx="12" cy="8" r="3.6" {...p} /><Path d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6" {...p} /></>) : null}
    </Svg>
  );
}

export function TabBar({ active }: { active: Tab }) {
  return (
    <SafeAreaView edges={['bottom']} style={styles.bar} accessibilityRole="tablist" testID="tab-bar">
      {TABS.map((t) => {
        const on = t.id === active;
        return (
          <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.label}
            testID={`tab-${t.id}`} onPress={() => { if (!on) router.replace(t.href); }}
            style={({ pressed }) => [styles.tab, pressed && { opacity: 0.7 }]}>
            <View style={[styles.pill, on && styles.pillOn]}>
              <Icon tab={t.id} colour={on ? colors.primaryText : colors.textMuted} />
            </View>
            <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>{t.label}</Text>
          </Pressable>
        );
      })}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border,
    paddingTop: space.sm, paddingBottom: space.xs, paddingHorizontal: space.sm,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: 56 },
  pill: { width: 56, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  pillOn: { backgroundColor: colors.primary },
  label: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  labelOn: { fontFamily: fonts.bold, color: colors.primary },
});
