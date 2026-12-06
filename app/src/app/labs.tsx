// "My lab results": she adds photos or PDFs of her own lab reports. Stored on this device only;
// the app keeps the files but does not read the values in them.
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { RequestLabs } from '@/components/CareNext';
import { Body, Button, Card, Notice, Screen } from '@/components/ui';
import { labsMissing } from '@/lib/care';
import type { EngineOutput } from '@/lib/engine';
import { addLab, getLabs, type LabUpload, type PickedFile, removeLab } from '@/lib/labs';
import { getAssessments } from '@/lib/storage';
import { colors, fonts, space, type } from '@/lib/theme';

const isWeb = Platform.OS === 'web';

export default function LabsScreen() {
  const [labs, setLabs] = useState<LabUpload[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [output, setOutput] = useState<EngineOutput | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      getLabs().then(setLabs);
      getAssessments().then((all) => setOutput(all.find((a) => a.engine)?.engine?.output ?? null));
    }, []),
  );

  async function save(picked: PickedFile | null) {
    if (!picked) return;
    try {
      setLabs(await addLab(picked));
    } catch {
      setError('Sorry, that file could not be saved. Please try again.');
    }
  }

  async function run(pick: () => Promise<PickedFile | null>) {
    setError('');
    setBusy(true);
    try {
      await save(await pick());
    } finally {
      setBusy(false);
    }
  }

  async function takePhoto(): Promise<PickedFile | null> {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError('The app needs camera access to take a photo. You can allow it in your phone settings, or choose a photo instead.');
      return null;
    }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    return res.canceled ? null : { uri: res.assets[0].uri, kind: 'image' };
  }

  async function choosePhoto(): Promise<PickedFile | null> {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    return res.canceled ? null : { uri: res.assets[0].uri, kind: 'image', name: res.assets[0].fileName };
  }

  async function choosePdf(): Promise<PickedFile | null> {
    const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    return res.canceled ? null : { uri: res.assets[0].uri, kind: 'pdf', name: res.assets[0].name };
  }

  async function open(lab: LabUpload) {
    setError('');
    try {
      if (isWeb) {
        window.open(lab.uri, '_blank');
        return;
      }
      await new File(lab.uri).preview();
    } catch {
      setError('This file could not be opened on this phone.');
    }
  }

  async function remove(id: string) {
    if (confirmId !== id) {
      setConfirmId(id);
      return;
    }
    setConfirmId(null);
    setLabs(await removeLab(id));
  }

  return (
    <Screen>
      <Body>
        Add photos or PDFs of your blood test results, for example iron (ferritin), thyroid (TSH) or vitamin D. Keep
        them together here to show your healthcare provider.
      </Body>
      {output !== undefined ? <RequestLabs output={output} show={labsMissing(output, labs.length > 0)} /> : null}
      <Notice testID="labs-privacy">
        Your files stay on this phone. The app keeps them for you but does not read the numbers in them yet.
      </Notice>

      <View style={styles.actions}>
        {!isWeb && (
          <Button label="Take a photo" onPress={() => run(takePhoto)} disabled={busy} testID="lab-take-photo" />
        )}
        <Button label="Choose a photo" variant={isWeb ? 'primary' : 'secondary'} onPress={() => run(choosePhoto)}
          disabled={busy} testID="lab-choose-photo" />
        <Button label="Choose a PDF" variant="secondary" onPress={() => run(choosePdf)} disabled={busy}
          testID="lab-choose-pdf" />
      </View>

      {error ? <Notice tone="alert" testID="labs-error">{error}</Notice> : null}

      <Card title={labs.length ? `Your lab results (${labs.length})` : 'Your lab results'} testID="labs-list">
        {labs.length === 0 ? (
          <Body muted>Nothing added yet. Your photos and PDFs will appear here.</Body>
        ) : (
          labs.map((lab) => (
            <View key={lab.id} style={styles.row} testID={`lab-${lab.id}`}>
              {lab.kind === 'image' ? (
                <Image source={{ uri: lab.uri }} style={styles.thumb} contentFit="cover"
                  accessibilityLabel={`Photo: ${lab.name}`} />
              ) : (
                <View style={[styles.thumb, styles.pdf]} accessibilityLabel="PDF file">
                  <Text style={styles.pdfText}>PDF</Text>
                </View>
              )}
              <View style={styles.info}>
                <Text style={type.body} numberOfLines={2}>{lab.name}</Text>
                <Text style={type.small}>
                  Added {new Date(lab.added_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                </Text>
                <View style={styles.rowButtons}>
                  <Button label="Open" variant="secondary" onPress={() => open(lab)} testID={`lab-open-${lab.id}`}
                    style={styles.small} />
                  <Button label={confirmId === lab.id ? 'Tap again to remove' : 'Remove'} variant="secondary"
                    onPress={() => remove(lab.id)} testID={`lab-remove-${lab.id}`} style={styles.small} />
                </View>
              </View>
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { gap: space.sm },
  row: {
    flexDirection: 'row', gap: space.md, paddingVertical: space.sm,
    borderTopWidth: 1, borderColor: colors.border,
  },
  thumb: { width: 72, height: 96, borderRadius: 8, backgroundColor: colors.selected },
  pdf: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  pdfText: { fontFamily: fonts.bold, fontSize: 18, color: colors.primary },
  info: { flex: 1, gap: space.xs },
  rowButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs },
  small: { paddingHorizontal: space.md },
});
