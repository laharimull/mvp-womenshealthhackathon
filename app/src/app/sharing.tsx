// "Sharing": the client decides, separately for each stylist and healthcare provider she connects with, what they
// can see. Two parts: the HerSignal network (specialists suggested by her signal profile first, and stylists), and
// her own provider or stylist, added by name and email. Nothing is shared by default. Connecting needs her explicit consent; withdrawing hides everything at
// once. Every decision is kept in a consent log she can read. "Delete my data" erases everything on this device.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, Button, Card, Field, Heading, Notice, Screen, Title, Toggle } from '@/components/ui';
import { SPECIALTIES, type SpecialtyId, specialists } from '@/lib/care';
import {
  accountId, CATEGORIES, type Category, categoryLabel, type Connection, type ConsentEvent, connect, DEMO_PROFESSIONALS,
  directory, getConnections, getConsentLog, isNetwork, KIND_LABEL, type ProKind, type Professional, setShared, withdraw,
} from '@/lib/sharing';
import { deleteMyData, getAssessments, getUser, isValidEmail } from '@/lib/storage';
import { colors, fonts, space, TAP } from '@/lib/theme';

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function describeEvent(e: ConsentEvent): string {
  if (e.what === 'lab_request') return `${when(e.at)} · ${e.pro_name}: Lab request sent`;
  const what = e.what === 'connection' ? 'Connection' : e.what === 'photo' ? 'A photo' : categoryLabel(e.what as Category);
  const action = e.what === 'connection'
    ? (e.action === 'granted' ? 'connected' : 'consent withdrawn')
    : e.what === 'photo'
      ? (e.action === 'granted' ? 'agreed to' : 'declined')
      : (e.action === 'granted' ? 'shared' : 'no longer shared');
  return `${when(e.at)} · ${e.pro_name}: ${what} ${action}`;
}

export default function Sharing() {
  const params = useLocalSearchParams<{ connect?: string; add?: string }>();
  const [me, setMe] = useState<string | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [people, setPeople] = useState<Professional[]>([]);
  const [log, setLog] = useState<ConsentEvent[]>([]);
  const [suggested, setSuggested] = useState<SpecialtyId[]>([]);
  const [asking, setAsking] = useState<Professional | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [own, setOwn] = useState({ name: '', email: '', kind: null as ProKind | null });
  const [ownError, setOwnError] = useState('');
  const handled = useRef<string | null>(null);

  const reload = useCallback(async () => {
    const user = await getUser();
    const id = user ? accountId(user.email) : null;
    setMe(id);
    if (!id) return;
    const mine = (await getConnections()).filter((c) => c.client_id === id && c.active);
    const everyone = await directory();
    setConnections(mine);
    setPeople(everyone);
    setLog((await getConsentLog(id)).slice().reverse());
    const latest = (await getAssessments()).find((a) => a.engine)?.engine?.output;
    setSuggested(specialists(latest).suggestions.map((x) => x.id));
    // Opened from a bubble on the signal profile: ask to connect with that person straight away (once).
    if (params.connect && handled.current !== params.connect) {
      handled.current = params.connect;
      const p = everyone.find((x) => x.id === params.connect);
      if (p && !mine.some((c) => c.pro_id === p.id)) setAsking(p);
    }
  }, [params.connect]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  if (!me) return <Screen><Body muted>Loading…</Body></Screen>;
  const connectedIds = new Set(connections.map((c) => c.pro_id));
  const network = DEMO_PROFESSIONALS.filter((p) => !connectedIds.has(p.id))
    .sort((a, b) => Number(isSuggested(b)) - Number(isSuggested(a)));
  const onDevice = people.filter((p) => !isNetwork(p.id) && !connectedIds.has(p.id) && p.id !== me);
  function isSuggested(p: Professional) { return !!p.specialty && suggested.includes(p.specialty); }
  const roleOf = (p: Professional) => (p.kind === 'stylist' ? 'stylist' : p.specialty
    ? SPECIALTIES.find((x) => x.id === p.specialty)!.label.split(':')[0].toLowerCase() : KIND_LABEL[p.kind]);

  function addOwn() {
    const email = accountId(own.email);
    if (!own.name.trim() || !isValidEmail(email) || !own.kind) {
      return setOwnError(!own.name.trim() ? 'Please enter their name.' : !isValidEmail(email)
        ? 'Please enter their email address, like name@example.com.' : 'Please choose healthcare provider or stylist.');
    }
    if (email === me) return setOwnError("That's your own email address.");
    if (connectedIds.has(email)) return setOwnError("You're already connected with them.");
    setOwnError('');
    setAsking({ id: email, name: own.name.trim(), kind: own.kind, demo: false });
  }

  const card = (c: Connection) => (
    <ConnectionCard key={c.pro_id} c={c} onChange={async (cat, on) => { await setShared(me, c.pro_id, cat, on); await reload(); }}
      onWithdraw={async () => { await withdraw(me, c.pro_id); await reload(); }} />
  );

  return (
    <Screen scrollKey={asking?.id ?? params.add ?? ''}>
      <Title>Sharing</Title>
      <Body>
        You decide who sees what. Nothing is shared until you turn it on, and you can change your mind at any time.
      </Body>

      {asking ? (
        <Card title={`Connect with ${asking.name}?`} testID="consent-explain">
          <Body>
            {asking.name} is a {roleOf(asking)}. If you connect, they can see only what you turn on afterwards,
            one item at a time: {CATEGORIES.map((c) => c.label.toLowerCase()).join(', ')}. At first they see nothing.
          </Body>
          {asking.kind === 'stylist' ? (
            <Body>
              A stylist can message you and record what they see at a visit. They don&apos;t give medical advice. Each
              time they want to take a photo, you&apos;ll be asked first.
            </Body>
          ) : null}
          {!asking.demo && !people.some((p) => p.id === asking.id) ? (
            <Body muted>They&apos;ll see what you share when they sign in to HerSignal with {asking.id}.</Body>
          ) : null}
          <Body>You can withdraw at any time; they stop seeing everything immediately.</Body>
          {asking.demo ? <Body muted>Demo account: sign up as {asking.id} to see their side.</Body> : null}
          <Button label="I agree, connect" testID="consent-agree"
            onPress={async () => {
              await connect(me, asking);
              if (!isNetwork(asking.id)) setOwn({ name: '', email: '', kind: null });
              setAsking(null);
              await reload();
            }} />
          <Button label="Cancel" variant="secondary" testID="consent-cancel" onPress={() => setAsking(null)} />
        </Card>
      ) : null}

      {connections.length === 0 ? (
        <Notice testID="no-connections">You aren&apos;t connected with any stylist or healthcare provider.</Notice>
      ) : null}

      <View style={styles.part} testID="part-network">
        <Heading>1. HerSignal network</Heading>
        <Body muted>Specialists and stylists in the app. Those marked “Suggested for you” match your signal profile.</Body>
      </View>
      {connections.filter((c) => isNetwork(c.pro_id)).map(card)}
      {network.length ? (
        <Card title="Connect with someone in the network" testID="directory">
          {network.map((p) => (
            <View key={p.id} style={{ gap: 4 }}>
              {isSuggested(p) ? <Text style={styles.badge} testID={`suggested-${p.id}`}>Suggested for you</Text> : null}
              <Button label={`${p.name.replace(/ \(demo .*\)$/, '')} · ${roleOf(p)}`} variant="secondary"
                testID={`connect-${p.id}`} onPress={() => setAsking(p)} />
            </View>
          ))}
          <Body muted>These are demo accounts for the prototype.</Body>
        </Card>
      ) : null}

      <View style={styles.part} testID="part-own">
        <Heading>2. Your own provider or stylist</Heading>
        <Body muted>Someone you already see. They can see only what you share, once they sign in to HerSignal.</Body>
      </View>
      {connections.filter((c) => !isNetwork(c.pro_id)).map(card)}
      <Card title="Add your own" testID="own">
        {onDevice.map((p) => (
          <Button key={p.id} label={`${p.name} · ${KIND_LABEL[p.kind]}`} variant="secondary" testID={`connect-${p.id}`}
            onPress={() => setAsking(p)} />
        ))}
        <Field label="Their name" value={own.name} onChangeText={(name) => setOwn({ ...own, name })}
          placeholder="For example: Dr Smith" testID="own-name" />
        <Field label="Their email" value={own.email} onChangeText={(email) => setOwn({ ...own, email })}
          placeholder="name@example.com" testID="own-email" />
        <View style={styles.kinds} accessibilityRole="radiogroup">
          {(['provider', 'stylist'] as ProKind[]).map((k) => (
            <Pressable key={k} onPress={() => setOwn({ ...own, kind: k })} testID={`own-kind-${k}`}
              accessibilityRole="radio" accessibilityState={{ checked: own.kind === k }}
              style={[styles.kind, own.kind === k && styles.kindOn]}>
              <Text style={[styles.kindText, own.kind === k && { color: colors.primaryText }]}>
                {k === 'provider' ? 'Healthcare provider' : 'Stylist'}
              </Text>
            </Pressable>
          ))}
        </View>
        {ownError ? <Notice tone="alert" testID="own-error">{ownError}</Notice> : null}
        <Button label="Continue" testID="own-continue" onPress={addOwn} />
      </Card>

      <Card title="Consent log" testID="consent-log">
        {log.length === 0 ? <Body muted>No decisions yet.</Body> : log.map((e, i) => <Body key={i}>{describeEvent(e)}</Body>)}
      </Card>

      <Heading>Delete my data</Heading>
      {confirmDelete ? (
        <Notice tone="alert" testID="delete-confirm">
          This erases your assessments, lab files, sharing choices, consent log, messages, observations and photos
          from this device, and signs you out. It can&apos;t be undone.
        </Notice>
      ) : (
        <Body muted>Erases everything about you on this device.</Body>
      )}
      <Button label={confirmDelete ? 'Yes, delete everything' : 'Delete my data'} variant="secondary" testID="delete-my-data"
        onPress={async () => {
          if (!confirmDelete) return setConfirmDelete(true);
          await deleteMyData(me);
          router.replace('/sign-up');
        }} />
      {confirmDelete ? <Button label="Keep my data" testID="delete-cancel" onPress={() => setConfirmDelete(false)} /> : null}
    </Screen>
  );
}

function ConnectionCard({ c, onChange, onWithdraw }: {
  c: Connection; onChange: (cat: Category, on: boolean) => void; onWithdraw: () => void;
}) {
  return (
    <Card title={isNetwork(c.pro_id) ? c.pro_name : `${c.pro_name} · ${KIND_LABEL[c.kind]}`} testID={`connection-${c.pro_id}`}>
      <Body muted>Connected {when(c.since)}. {c.shared.length ? `Sharing ${c.shared.length} of ${CATEGORIES.length}.` : 'Nothing shared yet.'}</Body>
      {CATEGORIES.map((cat) => (
        <Toggle key={cat.id} label={cat.label} explain={cat.explain} on={c.shared.includes(cat.id)}
          testID={`share-${c.pro_id}-${cat.id}`} onChange={(on) => onChange(cat.id, on)} />
      ))}
      {c.kind === 'stylist' ? (
        <Button label={`Messages and visits with ${c.pro_name}`} variant="secondary" testID={`salon-${c.pro_id}`}
          onPress={() => router.push({ pathname: '/salon/[pro]', params: { pro: c.pro_id } })} />
      ) : null}
      <Button label="Withdraw consent and disconnect" variant="secondary" testID={`withdraw-${c.pro_id}`}
        hint="Stops sharing everything with them immediately" onPress={onWithdraw} />
    </Card>
  );
}

const styles = StyleSheet.create({
  part: { gap: space.xs, paddingTop: space.md, borderTopWidth: 1, borderColor: colors.border },
  badge: {
    alignSelf: 'flex-start', fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: colors.roseText,
    backgroundColor: colors.blush, borderRadius: 999, paddingHorizontal: space.sm + 2, paddingVertical: 2, overflow: 'hidden',
  },
  kinds: { flexDirection: 'row', gap: space.sm },
  kind: {
    flex: 1, minHeight: TAP, borderRadius: 999, borderWidth: 2, borderColor: colors.primary, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: space.sm,
  },
  kindOn: { backgroundColor: colors.primary },
  kindText: { fontFamily: fonts.bold, fontSize: 15, color: colors.primary, textAlign: 'center' },
});
