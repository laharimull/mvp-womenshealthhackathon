// Renders one questionnaire question from its definition (answer_type, options, units).
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { ReactNode } from 'react';

import type { Answer, Duration, Question } from '@/lib/questionnaire';
import { hasUnits, OTHER, toNumber } from '@/lib/questionnaire';
import { colors, fonts, space, TAP, type } from '@/lib/theme';

type Props = {
  question: Question;
  value: Answer | undefined;
  onChange: (value: Answer | undefined) => void;
  /** Text typed for "Other" (questions with allow_other). */
  otherText?: string;
  onOtherChange?: (text: string) => void;
  /** Shown under the answer: severity, ranking, follow-ups. */
  children?: ReactNode;
  /** Label suffix, e.g. a unit for follow-up numbers. */
  hint?: string;
};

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

/** Choice labels to show: the options, the "none" answer when it isn't an option, and "Other". */
export function choiceLabels(question: Question): string[] {
  const labels = question.options.map((o) => o.label);
  if (question.none_option && !labels.includes(question.none_option)) labels.push(question.none_option);
  if (question.allow_other) labels.push(OTHER);
  return labels;
}

export function QuestionField({ question, value, onChange, otherText, onOtherChange, children, hint }: Props) {
  const id = question.question_id;
  const labelId = `label-${id}`;
  const label = (
    <Text nativeID={labelId} style={[type.body, { fontFamily: fonts.bold }]}>
      {question.text}
      {hint ? <Text style={type.small}>{` ${hint}`}</Text> : null}
    </Text>
  );
  const none = question.none_option;

  let control: React.ReactNode = null;
  switch (question.answer_type) {
    case 'single_choice':
      control = choiceLabels(question).map((l) => (
        <Choice key={l} label={l} selected={value === l} testID={`option-${id}-${l}`}
          onPress={() => onChange(value === l ? undefined : l)} />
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
      control = choiceLabels(question).map((l) => {
        const on = list.includes(l);
        // The "none" answer clears the others, and any other answer clears it.
        const next = on ? list.filter((x) => x !== l) : l === none ? [l] : [...list.filter((x) => x !== none), l];
        return (
          <Choice key={l} multi label={l} selected={on} testID={`option-${id}-${l}`}
            onPress={() => onChange(next.length ? next : undefined)} />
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

  const otherChosen = Array.isArray(value) ? value.includes(OTHER) : value === OTHER;
  return (
    <View style={styles.field} testID={`question-${id}`}
      accessibilityRole={question.answer_type === 'single_choice' || question.answer_type === 'yes_no' ? 'radiogroup' : undefined}
      accessibilityLabel={question.text}>
      {label}
      {control}
      {question.allow_other && otherChosen ? (
        <TextInput accessibilityLabel={`Other: ${question.text}`} placeholder="Please describe" multiline
          placeholderTextColor={colors.textMuted} testID={`other-${id}`} style={[styles.input, { minHeight: 72 }]}
          value={otherText ?? ''} onChangeText={(t) => onOtherChange?.(t)} />
      ) : null}
      {children}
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
