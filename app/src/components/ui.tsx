import { type ComponentRef, type ReactNode, useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, type ViewStyle, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PageBackdrop } from '@/components/Botanical';
import { colors, fonts, space, TAP, type } from '@/lib/theme';

type ScreenProps = {
  children: ReactNode; footer?: ReactNode; decorated?: boolean; transparent?: boolean; tabs?: ReactNode;
  /** When this changes (e.g. the assessment step), the page scrolls back to the top. */
  scrollKey?: string | number;
};

/**
 * decorated: faint botanical backdrop behind the content. transparent: the parent draws the background.
 * tabs: a bottom navigation bar (it handles the bottom safe area itself).
 */
export function Screen({ children, footer, decorated, transparent, tabs, scrollKey }: ScreenProps) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [scrollKey]);
  return (
    <SafeAreaView style={[styles.safe, transparent && { backgroundColor: 'transparent' }]}
      edges={tabs ? ['left', 'right'] : ['bottom', 'left', 'right']}>
      {decorated ? <PageBackdrop /> : null}
      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
      {tabs}
    </SafeAreaView>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={type.title}>{children}</Text>;
}

export function Heading({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={type.heading}>{children}</Text>;
}

export function Body({ children, muted, testID }: { children: ReactNode; muted?: boolean; testID?: string }) {
  return <Text style={muted ? type.small : type.body} testID={testID}>{children}</Text>;
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  hint?: string;
  testID?: string;
  style?: ViewStyle;
};

export function Button({ label, onPress, variant = 'primary', disabled, hint, testID, style }: ButtonProps) {
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        disabled && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
        style,
      ]}>
      <Text style={[type.body, styles.buttonText, { color: primary ? colors.primaryText : colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

export function Card({ title, children, onPress, testID }: { title: string; children?: ReactNode; onPress?: () => void; testID?: string }) {
  const inner = (
    <>
      <Heading>{title}</Heading>
      {children}
    </>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} testID={testID}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}>
      {inner}
    </Pressable>
  ) : (
    <View style={styles.card} testID={testID}>{inner}</View>
  );
}

export function Notice({ children, tone = 'info', testID }: { children: ReactNode; tone?: 'info' | 'alert'; testID?: string }) {
  const alert = tone === 'alert';
  return (
    <View testID={testID} accessibilityRole={alert ? 'alert' : undefined}
      style={[styles.notice, alert ? { backgroundColor: colors.alert, borderColor: colors.alertBorder } : null]}>
      <Text style={[type.small, { color: alert ? colors.alertText : colors.text }]}>{children}</Text>
    </View>
  );
}

export const DISCLAIMER =
  'This is not a diagnosis or medical advice. It helps you organise what you have noticed so you can talk it through with a health care provider. If you feel very unwell, contact a provider or emergency services.';

export function Disclaimer() {
  return <Notice testID="disclaimer">{DISCLAIMER}</Notice>;
}

const styles = StyleSheet.create({
  toggle: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: TAP, padding: space.md,
    borderWidth: 2, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface,
  },
  field: {
    minHeight: 96, padding: space.md, borderWidth: 2, borderColor: colors.border, borderRadius: 12,
    backgroundColor: colors.surface, color: colors.text, fontFamily: fonts.regular, fontSize: 18, textAlignVertical: 'top',
  },
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.md, maxWidth: 720, width: '100%', alignSelf: 'center' },
  footer: {
    padding: space.md, gap: space.sm, borderTopWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface, flexDirection: 'row', justifyContent: 'center',
  },
  button: {
    minHeight: TAP, paddingHorizontal: space.lg, paddingVertical: space.sm + 4, borderRadius: 999,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.primary,
  },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.surface },
  buttonText: { fontFamily: fonts.bold, textAlign: 'center' },
  card: {
    backgroundColor: colors.surface, borderRadius: 20, padding: space.lg, gap: space.sm,
    borderWidth: 1, borderColor: colors.border, minHeight: TAP,
    shadowColor: colors.primary, shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1,
  },
  notice: {
    backgroundColor: colors.notice, borderColor: colors.noticeBorder, borderWidth: 1,
    borderRadius: 14, padding: space.md,
  },
});

/** An on/off row (accessible switch): a label, an explanation, and its state in words. */
export function Toggle({ label, explain, on, onChange, testID, disabled, onText = 'Shared', offText = 'Off', role = 'switch' }: {
  label: string; explain?: string; on: boolean; onChange: (on: boolean) => void; testID?: string; disabled?: boolean;
  /** Words for the state (default "Shared" / "Off"). */ onText?: string; offText?: string;
  /** 'radio' for choosing one of several. */ role?: 'switch' | 'radio';
}) {
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={label} accessibilityHint={explain}
      accessibilityState={{ checked: on, disabled: !!disabled }} disabled={disabled} testID={testID}
      onPress={() => onChange(!on)}
      style={({ pressed }) => [styles.toggle, on && { borderColor: colors.primary, backgroundColor: colors.selected }, pressed && { opacity: 0.8 }, disabled && { opacity: 0.5 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.body, { fontFamily: fonts.bold }]}>{label}</Text>
        {explain ? <Text style={type.small}>{explain}</Text> : null}
      </View>
      <Text style={[type.body, { fontFamily: fonts.bold, color: on ? colors.primary : colors.textMuted }]}>{on ? onText : offText}</Text>
    </Pressable>
  );
}

/** A labelled multi-line text box. */
export function Field({ label, value, onChangeText, placeholder, testID }: {
  label: string; value: string; onChangeText: (t: string) => void; placeholder?: string; testID?: string;
}) {
  return (
    <View style={{ gap: space.xs }}>
      <Text style={[type.body, { fontFamily: fonts.bold }]}>{label}</Text>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder}
        placeholderTextColor={colors.textMuted} multiline testID={testID} style={styles.field} />
    </View>
  );
}
