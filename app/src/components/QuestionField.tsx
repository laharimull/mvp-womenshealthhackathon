// Renders one questionnaire question from its definition (answer_type, options, units).
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Answer, Duration, Question } from '@/lib/questionnaire';
import { hasUnits } from '@/lib/questionnaire';
import { colors, fonts, space, TAP, type } from '@/lib/theme';

type Props = { question: Question; value: Answer | undefined; onChange: (value: Answer | undefined) => void };

function Choice({ label, selected, multi, onPress, testID }: {
  label: string; selected: boolean; multi?: boolean; onPress: () => void; testID: string;
}) {
  return (
    <Pressable
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={[styles.choice, selected && styles.choiceSelected]}>
      <View style={[styles.marker, multi ? styles.box : styles.circle, selected && styles.markerOn]}>
        {selected ? <Text style={styles.tick}>✓</Text> : null}
      </View>
      <Text style={[type.body, { flex: 1 }]}>{label}</Text>
    </Pressable>
  );
}

function toNumber(text: string): number | undefined {
  const cleaned = text.replace(',', '.').trim();
  if (cleaned === '') return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

export function QuestionField({ question, value, onChange }: Props) {
  const id = question.question_id;
  const labelId = `label-${id}`;
  const label = (
    <Text nativeID={labelId} style={[type.body, { fontFamily: fonts.bold }]}>{question.text}</Text>
  );

  let control: React.ReactNode = null;
  switch (question.answer_type) {
    case 'single_choice':
      control = question.options.map((o) => (
        <Choice key={o.label} label={o.label} selected={value === o.label} testID={`option-${id}-${o.label}`}
          onPress={() => onChange(value === o.label ? undefined : o.label)} />
      ));
      break;
    case 'yes_no':
      // The questionnaire lists only the "Yes" option (it carries the concept); "No" is always allowed.
      control = ['Yes', 'No'].map((l) => (
        <Choice key={l} label={l} selected={value === l} testID={`option-${id}-${l}`}
          onPress={() => onChange(value === l ? undefined : l)} />
      ));
      break;
    case 'multi_choice': {
      const list = Array.isArray(value) ? value : [];
      control = question.options.map((o) => {
        const on = list.includes(o.label);
        return (
          <Choice key={o.label} multi label={o.label} selected={on} testID={`option-${id}-${o.label}`}
            onPress={() => onChange(on ? list.filter((x) => x !== o.label) : [...list, o.label])} />
        );
      });
      break;
    }
    case 'number':
      if (hasUnits(question)) {
        const d = (value as Duration | undefined) ?? { value: NaN, unit: '' };
        control = (
          <>
            <TextInput accessibilityLabelledBy={labelId} accessibilityLabel={`${question.text} Number`}
              keyboardType="numeric" testID={`input-${id}`} style={styles.input}
              defaultValue={Number.isFinite(d.value) ? String(d.value) : ''}
              onChangeText={(t) => {
                const n = toNumber(t);
                onChange(n === undefined && !d.unit ? undefined : { value: n ?? NaN, unit: d.unit });
              }} />
            <View style={styles.row} accessibilityRole="radiogroup">
              {question.units!.map((u) => (
                <Pressable key={u} accessibilityRole="radio" accessibilityState={{ checked: d.unit === u }}
                  accessibilityLabel={u} testID={`unit-${id}-${u}`} onPress={() => onChange({ value: d.value, unit: u })}
                  style={[styles.chip, d.unit === u && styles.choiceSelected]}>
                  <Text style={type.body}>{u}</Text>
                </Pressable>
              ))}
            </View>
          </>
        );
      } else {
        control = (
          <TextInput accessibilityLabelledBy={labelId} accessibilityLabel={question.text} keyboardType="numeric"
            testID={`input-${id}`} style={styles.input}
            defaultValue={typeof value === 'number' ? String(value) : ''}
            onChangeText={(t) => onChange(toNumber(t))} />
        );
      }
      break;
    case 'free_text':
      control = (
        <TextInput accessibilityLabelledBy={labelId} accessibilityLabel={question.text} multiline
          testID={`input-${id}`} style={[styles.input, { minHeight: 96, textAlignVertical: 'top' }]}
          value={typeof value === 'string' ? value : ''} onChangeText={(t) => onChange(t)} />
      );
      break;
  }

  return (
    <View style={styles.field} testID={`question-${id}`}
      accessibilityRole={question.answer_type === 'single_choice' || question.answer_type === 'yes_no' ? 'radiogroup' : undefined}
      accessibilityLabel={question.text}>
      {label}
      {control}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm, paddingVertical: space.sm },
  choice: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: TAP + 8, paddingHorizontal: space.md,
    paddingVertical: space.sm, borderRadius: 12, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface,
  },
  choiceSelected: { borderColor: colors.primary, backgroundColor: colors.selected },
  marker: { width: 28, height: 28, borderWidth: 2, borderColor: colors.textMuted, alignItems: 'center', justifyContent: 'center' },
  circle: { borderRadius: 14 },
  box: { borderRadius: 6 },
  markerOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  tick: { color: colors.primaryText, fontSize: 16, fontFamily: fonts.bold },
  input: {
    ...type.body, minHeight: TAP + 8, borderWidth: 2, borderColor: colors.border, borderRadius: 12,
    paddingHorizontal: space.md, paddingVertical: space.sm, backgroundColor: colors.surface,
  },
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  chip: {
    minHeight: TAP, minWidth: 96, paddingHorizontal: space.md, borderRadius: 24, borderWidth: 2,
    borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface,
  },
});
