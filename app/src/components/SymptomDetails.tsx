// Severity for each selected symptom, then an optional "rank your top 3" (tap in order; tap again to remove).
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space, TAP, type } from '@/lib/theme';

type Props = {
  symptoms: string[];
  levels: string[];
  rankTop: number;
  severity: Record<string, string>;
  rank: string[];
  otherText?: string;
  onSeverity: (symptom: string, level: string | undefined) => void;
  onRank: (rank: string[]) => void;
};

export function SymptomDetails({ symptoms, levels, rankTop, severity, rank, otherText, onSeverity, onRank }: Props) {
  if (symptoms.length === 0) return null;
  const name = (s: string) => (s === 'Other' && otherText?.trim() ? otherText.trim() : s);

  function toggleRank(s: string) {
    if (rank.includes(s)) onRank(rank.filter((x) => x !== s));
    else if (rank.length < rankTop) onRank([...rank, s]);
  }

  return (
    <View style={{ gap: space.md }} testID="symptom-details">
      <Text accessibilityRole="header" style={[type.body, { fontFamily: fonts.bold }]}>How much does each one bother you?</Text>
      {symptoms.map((s) => (
        <View key={s} style={{ gap: space.xs }} accessibilityRole="radiogroup" accessibilityLabel={`How much ${name(s)} bothers you`}>
          <Text style={type.body}>{name(s)}</Text>
          <View style={styles.row}>
            {levels.map((level) => {
              const on = severity[s] === level;
              return (
                <Pressable key={level} accessibilityRole="radio" accessibilityState={{ checked: on }}
                  accessibilityLabel={`${name(s)}: ${level}`} testID={`severity-${s}-${level}`}
                  onPress={() => onSeverity(s, on ? undefined : level)} style={[styles.chip, on && styles.on]}>
                  <Text style={type.body}>{level}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}

      {symptoms.length > 1 ? (
        <View style={{ gap: space.sm }} testID="rank">
          <Text accessibilityRole="header" style={[type.body, { fontFamily: fonts.bold }]}>
            Rank your top {Math.min(rankTop, symptoms.length)} most bothersome (optional)
          </Text>
          <Text style={type.small}>Tap them in order, most bothersome first. Tap again to remove.</Text>
          {symptoms.map((s) => {
            const pos = rank.indexOf(s);
            const full = pos < 0 && rank.length >= rankTop;
            return (
              <Pressable key={s} accessibilityRole="button" disabled={full}
                accessibilityLabel={pos >= 0 ? `${name(s)}, ranked ${pos + 1}. Tap to remove.` : `Rank ${name(s)}`}
                accessibilityState={{ selected: pos >= 0, disabled: full }} testID={`rank-${s}`}
                onPress={() => toggleRank(s)} style={[styles.rankRow, pos >= 0 && styles.on, full && { opacity: 0.5 }]}>
                <View style={[styles.badge, pos >= 0 && styles.badgeOn]}>
                  <Text style={[type.body, { fontFamily: fonts.bold, color: pos >= 0 ? colors.primaryText : colors.textMuted }]}>
                    {pos >= 0 ? pos + 1 : ''}
                  </Text>
                </View>
                <Text style={[type.body, { flex: 1 }]}>{name(s)}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  chip: {
    minHeight: TAP, minWidth: 96, paddingHorizontal: space.md, borderRadius: 24, borderWidth: 2,
    borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface,
  },
  on: { borderColor: colors.primary, backgroundColor: colors.selected },
  rankRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: TAP + 8, paddingHorizontal: space.md,
    borderRadius: 12, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface,
  },
  badge: {
    width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  badgeOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
