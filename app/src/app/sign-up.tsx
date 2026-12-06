// Mock sign-up: stored on this device only, no password, no backend.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Botanical } from '@/components/Botanical';
import { Wordmark } from '@/components/Brand';
import { Body, Button, Notice, Screen, Title } from '@/components/ui';
import { homeFor, isValidEmail, ROLES, type Role, saveUser, signUpProblem } from '@/lib/storage';
import { colors, fonts, space, TAP, type } from '@/lib/theme';

export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!name.trim()) return setError('Please enter your name.');
    if (!isValidEmail(email)) return setError('Please enter a valid email address.');
    if (!role) return setError('Please choose how you will use the app.');
    const user = { name: name.trim(), email: email.trim(), role };
    const problem = await signUpProblem(user);
    if (problem) return setError(problem);
    await saveUser(user);
    router.replace(homeFor(role));
  }

  return (
    <Screen decorated>
      <View style={styles.brand}>
        <View style={styles.art}><Botanical width={150} height={134} onDark={false} /></View>
        <Wordmark size={52} />
        <Text style={styles.tagline}>Notice the signals your body is sending, and bring them to your care.</Text>
      </View>
      <Title>Create your account</Title>
      <Body muted>Demo only: your details stay on this device.</Body>

      <View style={styles.field}>
        <Text nativeID="name-label" style={styles.label}>Name</Text>
        <TextInput accessibilityLabel="Name" accessibilityLabelledBy="name-label" autoComplete="name" testID="name-input"
          style={styles.input} value={name} onChangeText={setName} />
      </View>
      <View style={styles.field}>
        <Text nativeID="email-label" style={styles.label}>Email</Text>
        <TextInput accessibilityLabel="Email" accessibilityLabelledBy="email-label" autoComplete="email" autoCapitalize="none"
          keyboardType="email-address" testID="email-input" style={styles.input} value={email} onChangeText={setEmail} />
      </View>

      <View style={styles.field} accessibilityRole="radiogroup" accessibilityLabel="I am a">
        <Text style={styles.label}>I am a</Text>
        {ROLES.map((r) => (
          <Pressable key={r.role} accessibilityRole="radio" accessibilityState={{ checked: role === r.role }}
            accessibilityLabel={r.label} accessibilityHint={r.description} testID={`role-${r.role}`}
            onPress={() => setRole(r.role)} style={[styles.role, role === r.role && styles.roleOn]}>
            <Text style={[type.body, { fontFamily: fonts.bold }]}>{r.label}</Text>
            <Text style={type.small}>{r.description}</Text>
          </Pressable>
        ))}
      </View>

      {error ? <Notice tone="alert">{error}</Notice> : null}
      <Button label="Continue" onPress={submit} testID="sign-up-submit" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { gap: space.md, paddingTop: space.xl, paddingBottom: space.md },
  art: { position: 'absolute', top: -space.lg, right: -space.lg },
  tagline: { ...type.body, fontSize: 19, color: colors.textMuted, maxWidth: '85%' },
  field: { gap: space.sm },
  label: { ...type.body, fontFamily: fonts.bold },
  input: {
    ...type.body, minHeight: TAP + 8, borderWidth: 2, borderColor: colors.border, borderRadius: 14,
    paddingHorizontal: space.md, backgroundColor: colors.surface,
  },
  role: {
    minHeight: TAP + 16, padding: space.md, borderRadius: 16, borderWidth: 2, borderColor: colors.border,
    backgroundColor: colors.surface, gap: 2,
  },
  roleOn: { borderColor: colors.primary, backgroundColor: colors.blush },
});
