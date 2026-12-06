// Lab results: attach a file for reference (kept on the device), then type in each value, unit and date.
// Values are never read from the file.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Body, Button, Notice } from '@/components/ui';
import { type LabFile, pickLabFile } from '@/lib/labFile';
import { isValidDate, type Lab, type LabEntry, NOT_SURE, toNumber } from '@/lib/questionnaire';
import { colors, fonts, space, TAP, type } from '@/lib/theme';

type Props = {
  labs: Lab[];
  note?: string;
  entries: Record<string, LabEntry>;
  onChange: (test: string, entry: LabEntry | undefined) => void;
  file: LabFile | null;
  onFile: (file: LabFile | null) => void;
  pick?: typeof pickLabFile;
};

export function LabsStep({ labs, note, entries, onChange, file, onFile, pick = pickLabFile }: Props) {
  const [error, setError] = useState<string | null>(null);

  async function attach() {
    setError(null);
    try {
      const f = await pick();
      if (f) onFile(f);
    } catch {
      setError("We couldn't add that file. You can still type your results below.");
    }
  }

  return (
    <View style={{ gap: space.md }} testID="labs-step">
      {note ? <Notice tone="alert" testID="labs-note">{note}</Notice> : null}
      <Body>
        If you have lab results, you can attach the report for your own reference and type in the numbers below.
        We don&apos;t read anything from the file. Skip any test you don&apos;t have.
      </Body>
      {file ? (
        <View style={styles.file} testID="lab-file">
          <Text style={[type.body, { flex: 1 }]} numberOfLines={2}>Attached: {file.name}</Text>
          <Button label="Remove" variant="secondary" onPress={() => onFile(null)} testID="remove-lab-file" />
        </View>
      ) : (
        <Button label="Add my lab results" variant="secondary" onPress={attach} testID="add-lab-file"
          hint="Choose a PDF or photo of your lab report. It stays on this device." />
      )}
      {error ? <Notice tone="alert">{error}</Notice> : null}

      {labs.map((lab) => {
        const e = entries[lab.test];
        const declined = e === null;
        const entry = e ?? { value: '', unit: '', date: '' };
        const set = (patch: Partial<NonNullable<LabEntry>>) => onChange(lab.test, { ...entry, ...patch });
        const badValue = entry.value.trim() !== '' && toNumber(entry.value) === undefined;
        const badDate = entry.date.trim() !== '' && !isValidDate(entry.date.trim());
        return (
          <View key={lab.test} style={styles.card} testID={`lab-${lab.test}`}>
            <Text accessibilityRole="header" style={[type.body, { fontFamily: fonts.bold }]}>{lab.label}</Text>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: declined }}
              accessibilityLabel={`I don't have a ${lab.label} result`} testID={`lab-none-${lab.test}`}
              onPress={() => onChange(lab.test, declined ? undefined : null)}
              style={[styles.toggle, declined && styles.on]}>
              <Text style={type.body}>{declined ? '✓ ' : ''}I don&apos;t have this result</Text>
            </Pressable>
            {declined ? null : (
              <>
                <TextInput accessibilityLabel={`${lab.label} value`} placeholder="Value, e.g. 25" keyboardType="decimal-pad"
                  placeholderTextColor={colors.textMuted} testID={`lab-value-${lab.test}`} style={styles.input}
                  value={entry.value} onChangeText={(t) => set({ value: t })} />
                {badValue ? <Text style={styles.error}>Please enter a number.</Text> : null}
                <Text style={type.small}>Unit (as printed on the report)</Text>
                <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={`${lab.label} unit`}>
                  {lab.units.map((u) => (
                    <Pressable key={u} accessibilityRole="radio" accessibilityState={{ checked: entry.unit === u }}
                      accessibilityLabel={u} testID={`lab-unit-${lab.test}-${u}`}
                      onPress={() => set({ unit: entry.unit === u ? '' : u })}
                      style={[styles.chip, entry.unit === u && styles.on]}>
                      <Text style={type.body}>{u}</Text>
                    </Pressable>
                  ))}
                </View>
                {entry.unit === NOT_SURE ? (
                  <Text style={type.small}>That&apos;s fine. We&apos;ll mark the unit as unclear so it can be checked against the report.</Text>
                ) : null}
                <TextInput accessibilityLabel={`${lab.label} test date, year-month-day`} placeholder="Test date (YYYY-MM-DD), optional"
                  placeholderTextColor={colors.textMuted} testID={`lab-date-${lab.test}`} style={styles.input}
                  value={entry.date} onChangeText={(t) => set({ date: t })} />
                {badDate ? <Text style={styles.error}>Please use year-month-day, for example 2026-11-02.</Text> : null}
              </>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.sm, padding: space.md, borderRadius: 16, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  file: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  input: {
    ...type.body, minHeight: TAP + 8, borderWidth: 2, borderColor: colors.border, borderRadius: 12,
    paddingHorizontal: space.md, backgroundColor: colors.surface,
  },
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  chip: {
    minHeight: TAP, minWidth: 88, paddingHorizontal: space.md, borderRadius: 24, borderWidth: 2,
    borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface,
  },
  toggle: {
    minHeight: TAP, paddingHorizontal: space.md, borderRadius: 12, borderWidth: 2, borderColor: colors.border,
    justifyContent: 'center', backgroundColor: colors.surface,
  },
  on: { borderColor: colors.primary, backgroundColor: colors.selected },
  error: { ...type.small, color: colors.alertText },
});
