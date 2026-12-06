// "Literature briefing" for the clinician brief: one swipeable card per paper the engine cited for this patient.
// Each card: title, journal and year, a link, what it was cited for, a 1-minute plain-language summary, a play
// button that reads it aloud on the device (expo-speech, no API key) with a progress bar, and a draft badge
// unless the summary has been verified. Summaries come from data_layer/evidence/paper_summaries.csv via the engine.
import * as Speech from 'expo-speech';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  Linking, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';

import { Button } from '@/components/ui';
import { type CitedEvidence, type EngineOutput, plain } from '@/lib/engine';
import { colors, fonts, space, type } from '@/lib/theme';

/** Reading speed used for the progress bar (a 150-word summary is about a minute). */
export const WORDS_PER_MINUTE = 150;

export const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

export interface Paper {
  key: string;
  evidence_ids: string[];
  title: string;
  journal: string | null;
  year: number | null;
  url: string | null;
  summary_text: string;
  summary_status: 'draft' | 'verified';
  verified_by: string;
  cited_for: string[];
}

/** One card per cited paper: evidence rows from the same paper (same link or citation) are grouped. */
export function papersFor(output: EngineOutput): Paper[] {
  const byKey = new Map<string, Paper>();
  for (const e of output.cited_evidence as CitedEvidence[]) {
    const key = e.url ?? e.citation;
    const p = byKey.get(key);
    if (p) {
      p.evidence_ids.push(e.evidence_id);
      p.cited_for = [...new Set([...p.cited_for, ...e.cited_for])];
      if (!p.summary_text && e.summary_text) Object.assign(p, { summary_text: e.summary_text, summary_status: e.summary_status, verified_by: e.verified_by });
      // A paper counts as verified only if every cited row's summary is verified.
      if (e.summary_status !== 'verified') p.summary_status = 'draft';
    } else {
      byKey.set(key, {
        key, evidence_ids: [e.evidence_id], title: e.title ?? e.citation, journal: e.journal, year: e.year, url: e.url,
        summary_text: e.summary_text ?? '', summary_status: e.summary_status ?? 'draft', verified_by: e.verified_by ?? '',
        cited_for: e.cited_for ?? [],
      });
    }
  }
  return [...byKey.values()];
}

// Dark, high-contrast card colours (white text meets WCAG AA on each).
const CARD_COLOURS = ['#2F6B5F', '#5B3F8C', '#8A3B2E', '#1F4E79', '#6B4E16', '#3D5A2A'];

function Card({ paper, index, total, width, playing, progress, onPlay }: {
  paper: Paper; index: number; total: number; width: number; playing: boolean; progress: number; onPlay: () => void;
}) {
  const verified = paper.summary_status === 'verified';
  const minutes = Math.max(1, Math.round(wordCount(paper.summary_text) / WORDS_PER_MINUTE));
  return (
    <View style={[styles.card, { width, backgroundColor: CARD_COLOURS[index % CARD_COLOURS.length] }]}
      testID={`paper-${paper.evidence_ids[0]}`} accessibilityLabel={`Paper ${index + 1} of ${total}: ${paper.title}`}>
      <View style={styles.topRow}>
        <Text style={styles.counter}>{index + 1} / {total}</Text>
        {verified ? (
          <Text style={styles.verified} testID={`verified-${paper.evidence_ids[0]}`}>Verified{paper.verified_by ? ` by ${paper.verified_by}` : ''}</Text>
        ) : (
          <Text style={styles.draft} testID={`draft-badge-${paper.evidence_ids[0]}`}>Draft – not yet verified</Text>
        )}
      </View>
      <Text style={styles.title}>{paper.title}</Text>
      <Text style={styles.meta}>{[paper.journal, paper.year].filter(Boolean).join(' · ')} · {paper.evidence_ids.join(', ')}</Text>
      {paper.url ? (
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(paper.url!)} testID={`paper-link-${paper.evidence_ids[0]}`}>
          <Text style={styles.link}>Open paper ↗</Text>
        </Pressable>
      ) : null}
      {paper.cited_for.length ? (
        <Text style={styles.citedFor}>Cited for this patient: {paper.cited_for.map(plain).join('; ')}</Text>
      ) : null}
      {paper.summary_text ? (
        <>
          <Text style={styles.summary} testID={`summary-${paper.evidence_ids[0]}`}>{paper.summary_text}</Text>
          <View style={styles.player}>
            <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Stop reading' : 'Read the summary aloud'}
              onPress={onPlay} style={styles.play} testID={`play-${paper.evidence_ids[0]}`}>
              <Text style={styles.playText}>{playing ? '■' : '▶'}</Text>
            </Pressable>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.track} accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }} testID={`progress-${paper.evidence_ids[0]}`}>
                <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
              </View>
              <Text style={styles.meta}>About {minutes} min · read aloud on this device</Text>
            </View>
          </View>
        </>
      ) : (
        <Text style={styles.summary} testID={`no-summary-${paper.evidence_ids[0]}`}>
          Summary not written yet: the full paper hasn’t been opened. Use the link to read it.
        </Text>
      )}
    </View>
  );
}

export function LiteratureBriefing({ output }: { output: EngineOutput }) {
  const papers = papersFor(output);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setPlaying(null);
    Speech.stop();
  }, []);

  // Stop reading when leaving the screen.
  useEffect(() => stop, [stop]);

  if (!papers.length) return null;

  const go = (i: number) => {
    const next = Math.max(0, Math.min(papers.length - 1, i));
    if (next !== index) { stop(); setProgress(0); }
    setIndex(next);
    scroller.current?.scrollTo({ x: next * width, animated: true });
  };

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index) { stop(); setProgress(0); setIndex(i); }
  };

  const play = (i: number) => {
    if (playing === i) { stop(); return; }
    stop();
    const text = papers[i].summary_text;
    const seconds = (wordCount(text) / WORDS_PER_MINUTE) * 60;
    const TICK = 0.25; // seconds
    let elapsed = 0;
    setProgress(0);
    setPlaying(i);
    timer.current = setInterval(() => {
      elapsed += TICK;
      setProgress(Math.min(0.99, elapsed / seconds));
    }, TICK * 1000);
    Speech.speak(text, {
      language: 'en-US',
      onDone: () => { if (timer.current) clearInterval(timer.current); timer.current = null; setProgress(1); setPlaying(null); },
      onStopped: () => { if (timer.current) clearInterval(timer.current); timer.current = null; setPlaying(null); },
      onError: () => { if (timer.current) clearInterval(timer.current); timer.current = null; setPlaying(null); },
    });
  };

  return (
    <View style={styles.section} testID="literature-briefing" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Text style={type.heading}>Literature briefing</Text>
      <Text style={type.small}>
        One card per paper cited for this patient. Swipe, or use Previous and Next. Summaries are plain-language drafts
        written from the paper; check the paper before relying on them.
      </Text>
      {width ? (
        <ScrollView ref={scroller} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScrollEnd} testID="briefing-scroller" style={{ width }}
          contentContainerStyle={{ alignItems: 'stretch' }}>
          {papers.map((p, i) => (
            <Card key={p.key} paper={p} index={i} total={papers.length} width={width}
              playing={playing === i} progress={i === index ? progress : 0} onPlay={() => play(i)} />
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.nav}>
        <Button label="Previous" variant="secondary" onPress={() => go(index - 1)} disabled={index === 0}
          testID="briefing-prev" style={{ flex: 1 }} />
        <View style={styles.dots} accessibilityLabel={`Paper ${index + 1} of ${papers.length}`}>
          {papers.map((p, i) => <View key={p.key} style={[styles.dot, i === index && styles.dotOn]} />)}
        </View>
        <Button label="Next" variant="secondary" onPress={() => go(index + 1)} disabled={index === papers.length - 1}
          testID="briefing-next" style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const white = '#FFFFFF';
const styles = StyleSheet.create({
  section: { gap: space.sm },
  card: { padding: space.lg, gap: space.sm, borderRadius: 20, minHeight: 420 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm },
  counter: { fontFamily: fonts.bold, fontSize: 16, color: white },
  draft: {
    fontFamily: fonts.bold, fontSize: 14, color: colors.text, backgroundColor: colors.notice, borderColor: colors.noticeBorder,
    borderWidth: 1, borderRadius: 8, paddingHorizontal: space.sm, paddingVertical: 2, overflow: 'hidden',
  },
  verified: {
    fontFamily: fonts.bold, fontSize: 14, color: colors.text, backgroundColor: colors.selected, borderRadius: 8,
    paddingHorizontal: space.sm, paddingVertical: 2, overflow: 'hidden',
  },
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 31, color: white },
  meta: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: white, opacity: 0.92 },
  link: { fontFamily: fonts.bold, fontSize: 16, color: white, textDecorationLine: 'underline' },
  citedFor: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: white },
  summary: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 26, color: white },
  player: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: 'auto', paddingTop: space.sm },
  play: { width: 52, height: 52, borderRadius: 26, backgroundColor: white, alignItems: 'center', justifyContent: 'center' },
  playText: { fontSize: 20, color: colors.text },
  track: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' },
  fill: { height: 8, backgroundColor: white },
  nav: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center', flexShrink: 1, flexWrap: 'wrap' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotOn: { backgroundColor: colors.primary, width: 20 },
});
