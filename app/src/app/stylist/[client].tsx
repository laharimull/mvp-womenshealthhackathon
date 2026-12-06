// A stylist's view of one client: what she shares, the check-in chat, and the visit record (what's seen, by area,
// and photos with her consent each time). Everything goes through src/lib/access.ts; withdrawing consent hides it
// at once. Messages and notes are checked for medical-advice wording before sending.
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ClientRecord } from '@/components/ClientRecord';
import { Body, Button, Card, Field, Heading, Notice, Screen, Title } from '@/components/ui';
import {
  type ClientView, clientView, messagesWith, NotAllowed, recordObservation, recordPhoto, sendAsPro, type Viewer, viewerFrom,
} from '@/lib/access';
import { checkStylistText, FLAG_EXPLAIN, STYLIST_NOTE, type StylistFlag } from '@/lib/boundary';
import { keepImage } from '@/lib/labs';
import { AREAS, type Area, type Finding, FINDINGS, type Message, newId } from '@/lib/salon';
import { onSharingChange } from '@/lib/sharing';
import { getUser } from '@/lib/storage';
import { colors, fonts, space, type } from '@/lib/theme';

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Takes one photo with the phone's camera (file picker on the web) and keeps it on this device. */
export async function takePhoto(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return null;
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
  if (res.canceled || !res.assets?.[0]) return null;
  return keepImage(res.assets[0].uri, newId('photo'), 'salon-photos');
}

function FlagWarning({ flags, onEdit, onSendAnyway, testID }: { flags: StylistFlag[]; onEdit: () => void; onSendAnyway: () => void; testID: string }) {
  return (
    <View style={{ gap: space.sm }} testID={testID}>
      <Notice tone="alert">
        This sounds like medical advice: {flags.map((f) => `“${f.text}” (${FLAG_EXPLAIN[f.kind]})`).join('; ')}. Describe
        what you see instead, and suggest she mentions it to her healthcare provider.
      </Notice>
      <Button label="Edit message" onPress={onEdit} testID={`${testID}-edit`} />
      <Button label="Send anyway" variant="secondary" onPress={onSendAnyway} testID={`${testID}-send-anyway`} />
    </View>
  );
}

export default function StylistClient({ takePicture = takePhoto }: { takePicture?: () => Promise<string | null> } = {}) {
  const { client } = useLocalSearchParams<{ client: string }>();
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [view, setView] = useState<ClientView | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [flags, setFlags] = useState<StylistFlag[]>([]);
  const [seen, setSeen] = useState<{ area: Area; finding: Finding }[]>([]);
  const [note, setNote] = useState('');
  const [noteFlags, setNoteFlags] = useState<StylistFlag[]>([]);
  const [askPhoto, setAskPhoto] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const v = viewerFrom(await getUser());
    setViewer(v);
    if (!v || !client) return;
    const cv = await clientView(v, client);
    setView(cv);
    setMessages(cv.connected ? await messagesWith(v, client) : []);
  }, [client]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  // Withdrawal or a sharing change takes effect on this screen immediately.
  useEffect(() => onSharingChange(() => { reload(); }), [reload]);

  const guard = async (fn: () => Promise<void>) => {
    try { await fn(); } catch (e) {
      if (e instanceof NotAllowed) { setStatus(e.message); await reload(); } else throw e;
    }
  };

  if (!viewer || !view) return <Screen><Body muted>Loading…</Body></Screen>;

  if (!view.connected) {
    return (
      <Screen>
        <Title>{view.name}</Title>
        <Notice tone="alert" testID="not-connected">
          This client isn&apos;t connected with you, or withdrew consent. You can&apos;t see anything about her.
        </Notice>
      </Screen>
    );
  }

  const send = (force = false) => guard(async () => {
    const f = checkStylistText(draft);
    if (f.length && !force) { setFlags(f); return; }
    await sendAsPro(viewer, view.id, draft);
    setDraft(''); setFlags([]);
    setMessages(await messagesWith(viewer, view.id));
  });

  const saveVisit = (force = false) => guard(async () => {
    const f = checkStylistText(note);
    if (f.length && !force) { setNoteFlags(f); return; }
    await recordObservation(viewer, view.id, seen, note);
    setSeen([]); setNote(''); setNoteFlags([]);
    setStatus('Visit saved.');
    await reload();
  });

  const answerPhoto = (agreed: boolean) => guard(async () => {
    setAskPhoto(false);
    const photo = await recordPhoto(viewer, view.id, agreed, takePicture);
    setStatus(agreed ? (photo ? 'Photo saved.' : 'No photo taken.') : 'She declined; no photo taken.');
    await reload();
  });

  const toggle = (area: Area, finding: Finding) => setSeen((s) => (
    s.some((x) => x.area === area && x.finding === finding) ? s.filter((x) => !(x.area === area && x.finding === finding)) : [...s, { area, finding }]
  ));
  const canObserve = view.shared.includes('observations');
  const canPhoto = view.shared.includes('photos');

  return (
    <Screen>
      <Title>{view.name}</Title>
      <Notice testID="stylist-client-note">{STYLIST_NOTE}</Notice>
      {status ? <Notice testID="stylist-status">{status}</Notice> : null}

      <Heading>What she shares with you</Heading>
      <ClientRecord view={view} audience="patient" />

      <Card title="Check-in chat" testID="stylist-thread">
        {messages.length === 0 ? <Body muted>No messages yet.</Body> : messages.map((m) => (
          <Body key={m.id}>{m.from === 'pro' ? 'You' : view.name} · {when(m.at)}: {m.text}</Body>
        ))}
        <Body muted>{STYLIST_NOTE}</Body>
        <Field label="Message" value={draft} onChangeText={(t) => { setDraft(t); setFlags([]); }} testID="stylist-message" />
        {flags.length ? (
          <FlagWarning flags={flags} testID="message-warning" onEdit={() => setFlags([])} onSendAnyway={() => send(true)} />
        ) : (
          <Button label="Send" disabled={!draft.trim()} onPress={() => send()} testID="stylist-send" />
        )}
      </Card>

      <Card title="Today's visit: what you see" testID="visit">
        {!canObserve ? (
          <Notice testID="visit-not-shared">She doesn&apos;t share stylist observations with you, so you can&apos;t record them.</Notice>
        ) : (
          <>
            <Body muted>Tick what you can see, area by area. Visible changes only, no causes.</Body>
            {AREAS.map((area) => (
              <View key={area} style={styles.areaRow}>
                <Text style={[type.body, { fontFamily: fonts.bold }]}>{area}</Text>
                <View style={styles.chips}>
                  {FINDINGS.map((finding) => {
                    const on = seen.some((x) => x.area === area && x.finding === finding);
                    return (
                      <Pressable key={finding} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                        accessibilityLabel={`${finding} at the ${area}`} onPress={() => toggle(area, finding)}
                        testID={`seen-${area}-${finding}`} style={[styles.chip, on && styles.chipOn]}>
                        <Text style={type.body}>{on ? '✓ ' : ''}{finding}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
            <Field label="Note (what you see)" value={note} onChangeText={(t) => { setNote(t); setNoteFlags([]); }} testID="visit-note" />
            {noteFlags.length ? (
              <FlagWarning flags={noteFlags} testID="note-warning" onEdit={() => setNoteFlags([])} onSendAnyway={() => saveVisit(true)} />
            ) : (
              <Button label="Save visit" onPress={() => saveVisit()} disabled={!seen.length && !note.trim()} testID="save-visit" />
            )}
          </>
        )}
      </Card>

      <Card title="Photo" testID="photo">
        {!canPhoto ? (
          <Notice testID="photo-not-shared">She doesn&apos;t share photos with you, so you can&apos;t take them.</Notice>
        ) : askPhoto ? (
          <View style={{ gap: space.sm }} testID="photo-consent">
            <Notice>Hand the phone to {view.name}.</Notice>
            <Body>
              Do you agree to {viewer.name} taking one photo of your hair and scalp now? It&apos;s saved with your visit
              record on this device, and you can see it on your side. You&apos;ll be asked again for every photo.
            </Body>
            <Button label="I agree to this photo" onPress={() => answerPhoto(true)} testID="photo-agree" />
            <Button label="No photo" variant="secondary" onPress={() => answerPhoto(false)} testID="photo-decline" />
          </View>
        ) : (
          <Button label="Take a photo" variant="secondary" onPress={() => setAskPhoto(true)} testID="take-photo"
            hint="Asks the client for her consent first" />
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  areaRow: { gap: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { minHeight: 44, paddingHorizontal: space.md, justifyContent: 'center', borderWidth: 2, borderColor: colors.border, borderRadius: 22, backgroundColor: colors.surface },
  chipOn: { borderColor: colors.primary, backgroundColor: colors.selected },
});
