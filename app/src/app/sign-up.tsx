// Mock sign-up: stored on this device only, no password, no backend (prototype).
// Name and a well-formed email are required; exactly one account type is chosen with radio-style cards.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Botanical } from '@/components/Botanical';
import { Wordmark } from '@/components/Brand';
import { Button, Notice, Screen, Title } from '@/components/ui';
import { homeFor, isValidEmail, ROLES, type Role, saveUser, signUpProblem } from '@/lib/storage';
import { colors, fonts, space, TAP, type } from '@/lib/theme';

type Errors = { name?: string; email?: string; role?: string; form?: string };

export function validate(name: string, email: string, role: Role | null): Errors {
  const e: Errors = {};
  if (!name.trim()) e.name = 'Please enter your name.';
  if (!email.trim()) e.email = 'Please enter your email.';
  else if (!isValidEmail(email)) e.email = 'That doesn’t look like an email address (for example name@example.com).';
  if (!role) e.role = 'Please choose how you will use HerSignal.';
  return e;
}

export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  // After the first attempt, errors update as she types.
  const live = (n = name, m = email, r = role) => { if (tried) setErrors(validate(n, m, r)); };

  async function submit() {
    if (busy) return;
    setTried(true);
    const e = validate(name, email, role);
    setErrors(e);
    if (Object.keys(e).length || !role) return;
    setBusy(true);
    const user = { name: name.trim(), email: email.trim(), role };
    const problem = await signUpProblem(user);
    if (problem) { setBusy(false); return setErrors({ form: problem }); }
    await saveUser(user);
    router.replace(homeFor(role));
  }

  return (
    <Screen decorated>
      <View style={styles.brand}>
        <View style={styles.art}><Botanical width={130} height={116} onDark={false} /></View>
        <Wordmark size={44} />
        <Text style={styles.tagline}>Notice the signals your body is sending, and bring them to your care.</Text>
      </View>
      <Title>Create your account</Title>
      <Notice testID="prototype-note">Prototype: no password needed. Your details and answers are stored only on this device.</Notice>

      <View style={styles.field}>
        <Text nativeID="name-label" style={styles.label}>Name <Text style={styles.req}>(required)</Text></Text>
        <TextInput accessibilityLabel="Name" accessibilityLabelledBy="name-label" autoComplete="name" testID="name-input"
          style={[styles.input, errors.name && styles.inputBad]} value={name}
          onChangeText={(t) => { setName(t); live(t); }} returnKeyType="next" />
        {errors.name ? <Text style={styles.err} testID="name-error" accessibilityLiveRegion="polite">{errors.name}</Text> : null}
      </View>
      <View style={styles.field}>
        <Text nativeID="email-label" style={styles.label}>Email <Text style={styles.req}>(required)</Text></Text>
        <TextInput accessibilityLabel="Email" accessibilityLabelledBy="email-label" autoComplete="email" autoCapitalize="none"
          keyboardType="email-address" testID="email-input" style={[styles.input, errors.email && styles.inputBad]}
          value={email} onChangeText={(t) => { setEmail(t); live(name, t); }} />
        {errors.email ? <Text style={styles.err} testID="email-error" accessibilityLiveRegion="polite">{errors.email}</Text> : null}
      </View>

      <View style={styles.field} accessibilityRole="radiogroup" accessibilityLabel="I am a">
        <Text style={styles.label}>I am a</Text>
        {ROLES.map((r) => {
          const on = role === r.role;
          return (
            <Pressable key={r.role} accessibilityRole="radio" accessibilityState={{ checked: on }}
              accessibilityLabel={r.label} accessibilityHint={r.description} testID={`role-${r.role}`}
              onPress={() => { setRole(r.role); live(name, email, r.role); }}
              style={({ pressed }) => [styles.role, on && styles.roleOn, pressed && !on && styles.rolePressed]}>
              <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.body, { fontFamily: fonts.bold }]}>{r.label}</Text>
                <Text style={type.small}>{r.description}</Text>
              </View>
            </Pressable>
          );
        })}
        {errors.role ? <Text style={styles.err} testID="role-error">{errors.role}</Text> : null}
      </View>

      {errors.form ? <Notice tone="alert">{errors.form}</Notice> : null}
      <Button label={busy ? 'Creating your account…' : 'Continue'} onPress={submit} disabled={busy} testID="sign-up-submit" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { gap: space.sm, paddingTop: space.md },
  art: { position: 'absolute', top: -space.lg, right: -space.lg },
  tagline: { ...type.body, fontSize: 17, lineHeight: 25, color: colors.textMuted, maxWidth: '82%' },
  field: { gap: space.sm },
  label: { ...type.body, fontFamily: fonts.bold },
  req: { ...type.small, fontSize: 14 },
  input: {
    ...type.body, minHeight: TAP + 8, borderWidth: 2, borderColor: colors.border, borderRadius: 14,
    paddingHorizontal: space.md, backgroundColor: colors.surface,
  },
  inputBad: { borderColor: colors.alertBorder },
  err: { ...type.small, color: colors.alertText },
  role: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: TAP + 16, padding: space.md,
    borderRadius: 16, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface,
  },
  roleOn: { borderColor: colors.primary, backgroundColor: colors.blush },
  rolePressed: { backgroundColor: colors.selected },
  radio: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.textMuted,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface,
  },
  radioOn: { borderColor: colors.primary },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.primary },
});
