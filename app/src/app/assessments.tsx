// Assessment tab: start or continue her check-in, see what it covers, and open her latest results.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { SectionIcon } from '@/components/SectionIcon';
import { TabBar } from '@/components/TabBar';
import { Body, Button, Card, Screen } from '@/components/ui';
import { type Draft, getDraft, percentDone } from '@/lib/draft';
import { day } from '@/lib/history';
import { questionnaire } from '@/lib/questionnaire';
import { type Assessment, getAssessments } from '@/lib/storage';
import { colors, space, type } from '@/lib/theme';

export default function Assessments() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [items, setItems] = useState<Assessment[]>([]);
  useFocusEffect(useCallback(() => { getDraft().then(setDraft); getAssessments().then(setItems); }, []));
  const latest = items.find((a) => a.engine);

  return (
    <Screen tabs={<TabBar active="assessments" />}>
      <Card title={draft ? 'Continue your check-in' : 'New check-in'} testID="assess-card">
        <Body muted>
          {draft
            ? `${percentDone(draft.state)}% done, started ${day(draft.updated_at)}. Your answers are saved as you go.`
            : 'About 5 minutes. You can stop at any time and continue later; your answers are saved on this device.'}
        </Body>
        <Button label={draft ? 'Continue assessment' : 'Start assessment'} onPress={() => router.push('/assessment')}
          testID="assess-start" />
        {latest ? (
          <Button label={`View results from ${day(latest.created_at)}`} variant="secondary" testID="assess-results"
            onPress={() => router.push('/profile')} />
        ) : null}
      </Card>

      <Card title="What it covers">
        {questionnaire.sections.map((s) => (
          <View key={s.section} style={styles.row}>
            <View style={styles.icon}><SectionIcon section={s.section} colour={colors.primary} size={18} /></View>
            <Text style={[type.body, { flex: 1 }]}>{s.title}</Text>
          </View>
        ))}
        <Body muted>Skip anything you don&apos;t know. Only the important-symptoms questions are needed to finish.</Body>
      </Card>

      {items.length ? (
        <Card title="Past check-ins">
          <Body muted>{items.length} completed. See them, with changes over time, in your timeline.</Body>
          <Button label="Open my timeline" variant="secondary" onPress={() => router.replace('/timeline')} testID="assess-timeline" />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 40 },
  icon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center' },
});
