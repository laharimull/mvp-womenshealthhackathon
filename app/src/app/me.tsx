// Profile tab: her photo and name, account type, sharing and privacy, help, delete my data and sign out.
import { router, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { TabBar } from '@/components/TabBar';
import { Body, Button, Card, Notice, Screen } from '@/components/ui';
import { getProfilePhoto, setProfilePhoto } from '@/lib/profilePhoto';
import { accountId } from '@/lib/sharing';
import { deleteMyData, getUser, renameUser, ROLES, signOut, type User } from '@/lib/storage';
import { colors, fonts, space, TAP, type } from '@/lib/theme';

function Row({ label, hint, onPress, testID }: { label: string; hint: string; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} testID={testID}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.selected }]}>
      <View style={{ flex: 1 }}>
        <Text style={[type.body, { fontFamily: fonts.bold }]}>{label}</Text>
        <Text style={type.small}>{hint}</Text>
      </View>
      <Text style={styles.chev}>›</Text>
    </Pressable>
  );
}

export default function Me() {
  const [user, setUser] = useState<User | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useFocusEffect(useCallback(() => {
    getUser().then(async (u) => {
      setUser(u);
      setName(u?.name ?? '');
      setPhoto(u ? await getProfilePhoto(accountId(u.email)) : null);
    });
  }, []));

  if (!user) return <Screen tabs={<TabBar active="me" />}><Body muted>Loading…</Body></Screen>;
  const id = accountId(user.email);
  const role = ROLES.find((r) => r.role === user.role)?.label ?? user.role;

  async function choosePhoto() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (!res.canceled) { setPhoto(await setProfilePhoto(id, res.assets[0].uri)); setMsg('Photo updated.'); }
  }

  return (
    <Screen tabs={<TabBar active="me" />}>
      <View style={styles.head}>
        <Avatar name={user.name} uri={photo} size={88} onPress={choosePhoto} testID="me-avatar" />
        <Text style={type.title}>{user.name}</Text>
        <Text style={styles.badge}>{role}</Text>
      </View>
      {msg ? <Notice testID="me-msg">{msg}</Notice> : null}

      <Card title="Your details">
        <Text nativeID="me-name" style={styles.label}>Name</Text>
        <TextInput value={name} onChangeText={setName} accessibilityLabelledBy="me-name" accessibilityLabel="Name"
          style={styles.input} testID="me-name-input" />
        <Text style={styles.label}>Email</Text>
        <Text style={type.body}>{user.email}</Text>
        <Text style={type.small}>Your email links your sharing choices, so it can&apos;t be changed in this demo.</Text>
        <Button label="Save name" variant="secondary" disabled={!name.trim() || name.trim() === user.name}
          testID="me-save" onPress={async () => { await renameUser(name); setUser({ ...user, name: name.trim() }); setMsg('Name saved.'); }} />
      </Card>

      <View style={styles.list}>
        <Row label="Sharing and consent" hint="Who can see what. Nothing is shared until you say so." testID="me-sharing"
          onPress={() => router.push('/sharing')} />
        <Row label="My lab results" hint="Photos and PDFs of your lab reports" testID="me-labs" onPress={() => router.push('/labs')} />
      </View>

      <Card title="Privacy">
        <Body>
          This is a prototype. Your account, answers, photos and notes are stored only on this device. Nothing leaves it
          unless you share it, except the “in your own words” check, which sends your text to our analysis service.
        </Body>
      </Card>

      <Card title="Help">
        <Body muted>
          HerSignal helps you notice and organise changes to bring to your care. It does not diagnose. If you feel very
          unwell, contact a healthcare provider or emergency services.
        </Body>
      </Card>

      <Button label="Sign out" variant="secondary" testID="sign-out"
        onPress={async () => { await signOut(); router.replace('/sign-up'); }} />
      <Button label={confirmDelete ? 'Tap again to delete everything' : 'Delete my data'} variant="secondary"
        testID="me-delete" hint="Erases your answers, photos, notes and sharing from this device"
        onPress={async () => {
          if (!confirmDelete) return setConfirmDelete(true);
          await deleteMyData(id);
          router.replace('/sign-up');
        }} style={confirmDelete ? { borderColor: colors.alertBorder } : undefined} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: space.sm, paddingVertical: space.md },
  badge: {
    fontFamily: fonts.bold, fontSize: 14, color: colors.roseText, backgroundColor: colors.blush,
    paddingHorizontal: space.md, paddingVertical: 4, borderRadius: 999, overflow: 'hidden',
  },
  label: { ...type.body, fontFamily: fonts.bold },
  input: {
    ...type.body, minHeight: TAP + 8, borderWidth: 2, borderColor: colors.border, borderRadius: 14,
    paddingHorizontal: space.md, backgroundColor: colors.background,
  },
  list: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: TAP + 16,
    borderBottomWidth: 1, borderColor: colors.border,
  },
  chev: { fontSize: 28, color: colors.textMuted },
});
