// Timeline: her check-ins, newest first, with what she reported, what changed since the one before, and her own
// notes. Only what she entered is shown.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { TabBar } from '@/components/TabBar';
import { Body, Button, Card, Notice, Screen } from '@/components/ui';
import { analyseCheckIn, EngineUnavailable, SERVER_HELP } from '@/lib/engine';
import { changesSince, day, reported } from '@/lib/history';
import { type Assessment, getAssessments, setAssessmentNote } from '@/lib/storage';
import { colors, fonts, space, TAP, type } from '@/lib/theme';

export default function Timeline() {
  const [items, setItems] = useState<Assessment[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null);

  const reload = useCallback(() => { getAssessments().then(setItems); }, []);
  useFocusEffect(reload);

  async function saveNote(id: string) {
    await setAssessmentNote(id, draftNote);
    setEditing(null);
    setSaved(id);
    reload();
  }

  async function getResults(a: Assessment) {
    if (!a.doc || running) return;
    setRunning(a.record_id);
    setFailed(null);
    try {
      await analyseCheckIn(a.record_id, a.doc);
      reload();
    } catch (e) {
      const msg = (e as Error).message;
      setFailed({ id: a.record_id, message: e instanceof EngineUnavailable ? `${msg} ${SERVER_HELP}` : msg });
    } finally {
      setRunning(null);
    }
  }

  return (
    <Screen tabs={<TabBar active="timeline" />}>
      {items === null ? <Body muted>Loading…</Body> : null}
      {items?.length === 0 ? (
        <Card title="Nothing here yet" testID="timeline-empty">
          <Body muted>Your assessments will appear here, with what you reported and how it changes over time.</Body>
          <Button label="Start assessment" onPress={() => router.push('/assessment')} testID="timeline-start" />
        </Card>
      ) : null}

      {items?.map((a, i) => {
        const r = reported(a.answers);
        const prev = items[i + 1];
        const ch = prev ? changesSince(prev, a) : null;
        return (
          <View key={a.record_id} style={styles.row} testID={`entry-${a.record_id}`}>
            <View style={styles.rail}>
              <View style={[styles.dot, i === 0 && styles.dotNow]} />
              {i < items.length - 1 ? <View style={styles.line} /> : null}
            </View>
            <View style={styles.card}>
              <Text style={styles.date}>{day(a.created_at)}{i === 0 ? ' · latest' : ''}</Text>
              <Body>Hair: {r.hair.length ? r.hair.join(', ') : 'no changes selected'}{r.duration ? ` (for ${r.duration})` : ''}</Body>
              <Body>Symptoms: {r.symptoms.length ? r.symptoms.join(', ') : 'none selected'}</Body>
              {ch && (ch.added.length || ch.gone.length) ? (
                <View style={styles.changes} testID={`changes-${a.record_id}`}>
                  {ch.added.length ? <Text style={styles.added}>New since last time: {ch.added.join(', ')}</Text> : null}
                  {ch.gone.length ? <Text style={styles.gone}>Not reported this time: {ch.gone.join(', ')}</Text> : null}
                </View>
              ) : ch ? <Text style={type.small}>Same as last time.</Text> : null}

              {editing === a.record_id ? (
                <>
                  <TextInput value={draftNote} onChangeText={setDraftNote} multiline placeholder="For example: started a new shampoo, very stressful month"
                    placeholderTextColor={colors.textMuted} accessibilityLabel="Your note" testID={`note-input-${a.record_id}`}
                    style={styles.input} />
                  <View style={styles.buttons}>
                    <Button label="Save note" onPress={() => saveNote(a.record_id)} testID={`note-save-${a.record_id}`} style={{ flex: 1 }} />
                    <Button label="Cancel" variant="secondary" onPress={() => setEditing(null)} style={{ flex: 1 }} />
                  </View>
                </>
              ) : (
                <>
                  {a.note ? <Text style={styles.note}>“{a.note}”</Text> : null}
                  {saved === a.record_id ? <Notice testID="note-saved">Note saved.</Notice> : null}
                  <View style={styles.buttons}>
                    <Button label={a.note ? 'Edit note' : 'Add a note'} variant="secondary" testID={`note-${a.record_id}`}
                      onPress={() => { setEditing(a.record_id); setDraftNote(a.note ?? ''); setSaved(null); }} style={{ flex: 1 }} />
                    {a.engine ? (
                      <Button label="Results" variant="secondary" testID={`open-${a.record_id}`} style={{ flex: 1 }}
                        onPress={() => router.push({ pathname: '/profile', params: { record: a.record_id } })} />
                    ) : a.doc ? (
                      <Button label={running === a.record_id ? 'Getting results…' : 'Get my results'} variant="secondary"
                        testID={`get-results-${a.record_id}`} style={{ flex: 1 }} disabled={running !== null}
                        onPress={() => getResults(a)} />
                    ) : null}
                  </View>
                  {failed?.id === a.record_id ? <Notice tone="alert" testID={`results-failed-${a.record_id}`}>{failed.message}</Notice> : null}
                </>
              )}
            </View>
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md },
  rail: { width: 16, alignItems: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7, marginTop: 22, backgroundColor: colors.blush, borderWidth: 2, borderColor: colors.rose },
  dotNow: { backgroundColor: colors.primary, borderColor: colors.primary },
  line: { flex: 1, width: 2, backgroundColor: colors.border, marginTop: 4 },
  card: {
    flex: 1, backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border,
    padding: space.md, gap: space.xs, marginBottom: space.md,
  },
  date: { fontFamily: fonts.display, fontSize: 19, lineHeight: 26, color: colors.text },
  changes: { gap: 2, backgroundColor: colors.background, borderRadius: 12, padding: space.sm },
  added: { ...type.small, color: colors.roseText, fontFamily: fonts.bold },
  gone: { ...type.small },
  note: { ...type.body, fontStyle: 'italic', color: colors.textMuted },
  buttons: { flexDirection: 'row', gap: space.sm, marginTop: space.xs, flexWrap: 'wrap' },
  input: {
    ...type.body, minHeight: TAP * 2, borderWidth: 2, borderColor: colors.border, borderRadius: 14,
    padding: space.md, backgroundColor: colors.background, textAlignVertical: 'top',
  },
});
