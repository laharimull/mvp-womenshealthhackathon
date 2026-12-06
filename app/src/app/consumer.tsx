import { router, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Botanical, PageBackdrop } from '@/components/Botanical';
import { Wordmark } from '@/components/Brand';
import { SignOut } from '@/components/SignOut';
import { Body, Button, Card, Screen, Title } from '@/components/ui';
import { getProfilePhoto, setProfilePhoto } from '@/lib/profilePhoto';
import { accountId } from '@/lib/sharing';
import { type Assessment, getAssessments, getUser } from '@/lib/storage';
import { colors, space, type } from '@/lib/theme';

export default function ConsumerHome() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const latest = assessments.find((a) => a.engine)?.engine ?? null;

  useFocusEffect(
    useCallback(() => {
      getUser().then(async (u) => {
        setName(u?.name ?? '');
        setEmail(u?.email ?? '');
        setPhoto(u ? await getProfilePhoto(accountId(u.email)) : null);
      });
      getAssessments().then(setAssessments);
    }, []),
  );

  async function choosePhoto() {
    if (!email) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (!res.canceled) setPhoto(await setProfilePhoto(accountId(email), res.assets[0].uri));
  }

  const first = name.split(' ')[0];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <PageBackdrop />
      <SafeAreaView edges={['top']} style={styles.top}>
        <Wordmark size={34} />
        <Avatar name={name} uri={photo} size={52} onPress={choosePhoto} testID="avatar" />
      </SafeAreaView>
      <Screen footer={<SignOut />} transparent>
      <Title>{first ? `Hello, ${first}` : 'Hello'}</Title>

      <View style={styles.hero} testID="hero-card">
        <View style={styles.heroArt}><Botanical width={190} height={170} /></View>
        <Text style={styles.heroTitle}>Check in with your body</Text>
        <Text style={styles.heroBody}>
          A few questions about your hair, your health and your cycle. It takes about 5 minutes.
        </Text>
        <Button label="Start assessment" onPress={() => router.push('/assessment')} testID="start-assessment"
          style={styles.heroButton} variant="secondary" />
      </View>

      <Card title="My timeline" testID="timeline-card">
        {assessments.length === 0 ? (
          <Body muted>Your assessments will appear here.</Body>
        ) : (
          assessments.map((a) => (
            <Body key={a.record_id}>
              {new Date(a.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}: assessment completed,{' '}
              {Object.keys(a.answers).length} answers
              {a.accepted_suggestions.length ? `, ${a.accepted_suggestions.length} added from your own words` : ''}
              {a.labs_entered ? `, ${a.labs_entered} lab results` : ''}
              {a.lab_files?.length ? ` (${a.lab_files.length} lab ${a.lab_files.length === 1 ? 'file' : 'files'} saved)` : ''}
            </Body>
          ))
        )}
      </Card>

      <Card title="Sharing" testID="sharing-card">
        <Body muted>Choose which stylists and healthcare providers can see what. Nothing is shared until you say so.</Body>
        <Button label="Sharing and consent" variant="secondary" onPress={() => router.push('/sharing')} testID="open-sharing" />
      </Card>

      <Card title="My signal profile" testID="signal-profile-card">
        <Body muted>
          {latest
            ? `Signals worth discussing with a clinician, from your assessment on ${new Date(latest.received_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}.`
            : 'Finish an assessment to see signals worth discussing, your lab results compared with women your age, and questions to ask.'}
        </Body>
        <Button label={latest ? 'Open my signal profile' : 'See an example profile'} variant="secondary"
          testID="open-profile"
          onPress={() => router.push(latest ? '/profile' : { pathname: '/profile', params: { example: 'SAN-005' } })} />
      </Card>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.sm,
    width: '100%', maxWidth: 720, alignSelf: 'center',
  },
  hero: { backgroundColor: colors.primary, borderRadius: 24, padding: space.lg, gap: space.sm, overflow: 'hidden' },
  heroArt: { position: 'absolute', top: -28, right: -48 },
  heroTitle: { ...type.heading, color: colors.primaryText, maxWidth: '78%' },
  heroBody: { ...type.body, color: colors.primaryText, opacity: 0.92, maxWidth: '80%' },
  heroButton: { marginTop: space.sm, borderColor: colors.background, backgroundColor: colors.background },
});
