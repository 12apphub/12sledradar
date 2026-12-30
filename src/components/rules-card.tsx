// "Off-road rules here": a short summary for the country the rider is in, and the other countries.
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { isBg, t } from '@/lib/i18n';
import { RULES, type Rule, ruleFor, type Status } from '@/lib/rules';
import { C } from '@/lib/theme';

const COLOR: Record<Status, string> = { open: '#4CD964', limited: '#FFC531', strict: C.red };
const LABEL = { open: 'stOpen', limited: 'stLimited', strict: 'stStrict' } as const;
const phoneRegion = () => (Intl.DateTimeFormat().resolvedOptions().locale.split('-')[1] ?? '').toUpperCase();

export async function currentCountry(): Promise<string> {
  try {
    const l = await Location.getLastKnownPositionAsync({ maxAge: 3600000 });
    if (l) { const g = await Location.reverseGeocodeAsync({ latitude: l.coords.latitude, longitude: l.coords.longitude }); if (g[0]?.isoCountryCode) return g[0].isoCountryCode.toUpperCase(); }
  } catch { /* fall back to the phone's region */ }
  return phoneRegion();
}

function Body({ r }: { r: Rule }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={[s.pill, { backgroundColor: COLOR[r.status] }]}><Text style={s.pillText}>{t(LABEL[r.status])}</Text></View>
      {(isBg ? r.bg : r.en).map((x) => <Text key={x} style={s.text}>•  {x}</Text>)}
      {r.link ? <Pressable onPress={() => Linking.openURL(r.link!).catch(() => null)} accessibilityRole="link"><Text style={[s.dim, { color: C.accent }]}>{t('source')} ›</Text></Pressable> : null}
    </View>
  );
}

export function RulesCard() {
  const [code, setCode] = useState<string | null>(null);
  const [list, setList] = useState(false);
  const [pick, setPick] = useState<Rule | null>(null);
  useEffect(() => { currentCountry().then(setCode).catch(() => setCode(phoneRegion())); }, []);
  const r = ruleFor(code);
  return (
    <View style={s.card}>
      <Text style={s.h2}>{t('laws')}{r ? ` · ${r.flag} ${isBg ? r.name.bg : r.name.en}` : ''}</Text>
      {r ? <Body r={r} /> : <Text style={s.text}>{code ? t('noRules') : '…'}</Text>}
      <Text style={[s.dim, { fontSize: 12 }]}>{t('rulesNote')}</Text>
      <Pressable onPress={() => setList(true)} accessibilityRole="button" style={s.more}><Text style={[s.text, { fontWeight: '700' }]}>{t('otherCountries')} ›</Text></Pressable>
      <Modal visible={list} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { setList(false); setPick(null); }}>
        <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 10 }}>
          <Text style={s.h1}>{pick ? `${pick.flag} ${isBg ? pick.name.bg : pick.name.en}` : t('otherCountries')}</Text>
          {pick ? <View style={s.card}><Body r={pick} /><Text style={[s.dim, { fontSize: 12 }]}>{t('rulesNote')}</Text></View>
            : [...RULES].sort((a, b) => (isBg ? a.name.bg : a.name.en).localeCompare(isBg ? b.name.bg : b.name.en)).map((x) => (
              <Pressable key={x.code} onPress={() => setPick(x)} accessibilityRole="button" style={s.row}>
                <Text style={s.text}>{x.flag}  {isBg ? x.name.bg : x.name.en}</Text>
                <View style={[s.dot, { backgroundColor: COLOR[x.status] }]} />
              </Pressable>
            ))}
          <Pressable onPress={() => (pick ? setPick(null) : setList(false))} accessibilityRole="button" style={[s.row, { justifyContent: 'center' }]}>
            <Text style={[s.text, { fontWeight: '700' }]}>{pick ? `‹ ${t('otherCountries')}` : t('close')}</Text>
          </Pressable>
        </ScrollView>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  h1: { color: C.text, fontSize: 26, fontWeight: '800', marginTop: 8 },
  h2: { color: C.text, fontSize: 18, fontWeight: '700' },
  card: { backgroundColor: C.panel, borderRadius: 16, padding: 16, gap: 8 },
  text: { color: C.text, fontSize: 15, lineHeight: 21 },
  dim: { color: C.dim, fontSize: 14 },
  pill: { alignSelf: 'flex-start', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { color: '#121518', fontWeight: '800', fontSize: 13 },
  more: { backgroundColor: C.panel2, borderRadius: 12, padding: 12, alignItems: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.panel, borderRadius: 12, padding: 14 },
  dot: { width: 12, height: 12, borderRadius: 6 },
});
