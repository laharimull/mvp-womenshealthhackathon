import { router, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Botanical, PageBackdrop } from '@/components/Botanical';
import { Wordmark } from '@/components/Brand';
import { SectionIcon } from '@/components/SectionIcon';
import { TabBar } from '@/components/TabBar';
import { Body, Button, Card, Screen, Title } from '@/components/ui';
import { type Draft, getDraft, percentDone } from '@/lib/draft';
import { day, nextCheckIn, shortDay } from '@/lib/history';
import { getProfilePhoto, setProfilePhoto } from '@/lib/profilePhoto';
import { accountId } from '@/lib/sharing';
import { type Assessment, getAssessments, getUser } from '@/lib/storage';
import { colors, fonts, space, type } from '@/lib/theme';

export default function ConsumerHome() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const latest = assessments.find((a) => a.engine)?.engine ?? null;
  const draftPct = draft ? percentDone(draft.state) : 0;

  useFocusEffect(
    useCallback(() => {
      getUser().then(async (u) => {
        setName(u?.name ?? '');
        setEmail(u?.email ?? '');
        setPhoto(u ? await getProfilePhoto(accountId(u.email)) : null);
      });
      getAssessments().then(setAssessments);
      getDraft().then(setDraft);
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
      <Screen transparent tabs={<TabBar active="home" />}>
      <Title>{first ? `Hello, ${first}` : 'Hello'}</Title>

      <View style={styles.hero} testID="hero-card">
        <View style={styles.heroArt}><Botanical width={190} height={170} /></View>
        <View style={styles.heroIcon}><SectionIcon section="assessment" colour={colors.primary} size={22} /></View>
        <Text style={styles.heroTitle}>Check in with your body</Text>
        <Text style={styles.heroBody}>
          {draft
            ? `You're ${draftPct}% of the way through. Pick up where you left off.`
            : 'A few questions about your hair, your health and your cycle.'}
        </Text>
        <Text style={styles.heroMeta}>{draft ? `Started ${day(draft.updated_at)}` : 'About 5 minutes'}</Text>
        {draft ? <View style={styles.track}><View style={[styles.fill, { width: `${Math.max(draftPct, 4)}%` }]} /></View> : null}
        <Button label={draft ? 'Continue assessment' : assessments.length ? 'Start a new check-in' : 'Start assessment'}
          onPress={() => router.push('/assessment')} testID="start-assessment" style={styles.heroButton} variant="secondary" />
        {!draft && latest ? (
          <Button label="View my latest results" onPress={() => router.push('/profile')} testID="view-results"
            style={styles.heroGhost} variant="secondary" />
        ) : null}
      </View>

      {assessments.length ? (
        <View style={styles.stats} testID="overview">
          <Stat label="Last check-in" value={shortDay(assessments[0].created_at)} />
          <Stat label="Check-ins" value={String(assessments.length)} />
          <Stat label="Next suggested" value={shortDay(nextCheckIn(assessments[0].created_at))} />
        </View>
      ) : null}

      <Card title="My signal profile" testID="signal-profile-card">
        <Body muted>
          {latest
            ? `Signals worth discussing with a clinician, from your check-in on ${day(latest.received_at)}.`
            : 'Finish an assessment to see signals worth discussing, your lab results compared with women your age, and questions to ask.'}
        </Body>
        <Button label={latest ? 'Open my signal profile' : 'See an example profile'} variant="secondary"
          testID="open-profile"
          onPress={() => router.push(latest ? '/profile' : { pathname: '/profile', params: { example: 'SAN-005' } })} />
      </Card>

      <Card title="Sharing" testID="sharing-card">
        <Body muted>Choose which stylists and healthcare providers can see what. Nothing is shared until you say so.</Body>
        <Button label="Sharing and consent" variant="secondary" onPress={() => router.push('/sharing')} testID="open-sharing" />
      </Card>
      </Screen>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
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
  heroGhost: { borderColor: colors.primaryText, backgroundColor: 'transparent' },
  heroIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center' },
  heroMeta: { ...type.small, color: colors.primaryText, opacity: 0.8 },
  track: { height: 8, borderRadius: 4, backgroundColor: 'rgba(250,247,238,0.25)', overflow: 'hidden', marginTop: space.xs },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.blush },
  stats: { flexDirection: 'row', gap: space.sm },
  stat: {
    flex: 1, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border,
    paddingVertical: space.md, paddingHorizontal: space.sm, alignItems: 'center', gap: 2,
  },
  statValue: { fontFamily: fonts.display, fontSize: 17, lineHeight: 24, color: colors.text },
  statLabel: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
});
