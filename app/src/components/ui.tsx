import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, space, TAP, type } from '@/lib/theme';

export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={type.title}>{children}</Text>;
}

export function Heading({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={type.heading}>{children}</Text>;
}

export function Body({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return <Text style={muted ? type.small : type.body}>{children}</Text>;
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
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.md, maxWidth: 720, width: '100%', alignSelf: 'center' },
  footer: {
    padding: space.md, gap: space.sm, borderTopWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface, flexDirection: 'row', justifyContent: 'center',
  },
  button: {
    minHeight: TAP, paddingHorizontal: space.lg, paddingVertical: space.sm + 4, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.primary,
  },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.surface },
  buttonText: { fontFamily: 'AtkinsonHyperlegible_700Bold', textAlign: 'center' },
  card: {
    backgroundColor: colors.surface, borderRadius: 16, padding: space.lg, gap: space.sm,
    borderWidth: 1, borderColor: colors.border, minHeight: TAP,
  },
  notice: {
    backgroundColor: colors.notice, borderColor: colors.noticeBorder, borderWidth: 1,
    borderRadius: 12, padding: space.md,
  },
});
