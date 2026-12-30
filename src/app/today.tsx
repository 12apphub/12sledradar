import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RulesCard } from '@/components/rules-card';
import { fmtRain, fmtTemp, fmtWind } from '@/lib/format';
import { t } from '@/lib/i18n';
import { C } from '@/lib/theme';
import { fetchToday, type Reason, type Today as TodayData } from '@/lib/weather';

const color = (s: number) => (s >= 8 ? '#4CD964' : s >= 6 ? '#FFC531' : s >= 4 ? C.accent : C.red);
const verdict = (s: number) => t(s >= 8 ? 'vGreat' : s >= 6 ? 'vOk' : s >= 4 ? 'vMeh' : 'vNo');

function reasonText(r: Reason) {
  switch (r.key) {
    case 'mud': return `${t('rMud')} (${fmtRain(r.value ?? 0)} / 48 h)`;
    case 'rainNow': return `${t('rRainNow')} (${fmtRain(r.value ?? 0)})`;
    case 'storm': return t('rStorm');
    case 'cold': return `${t('rCold')} (${fmtTemp(r.value ?? 0)})`;
    case 'hot': return `${t('rHot')} (${fmtTemp(r.value ?? 0)})`;
    case 'wind': return `${t('rWind')} (${fmtWind(r.value ?? 0)})`;
    case 'snow': return t('rSnow');
    default: return t('rGood');
  }
}

export default function Today() {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<TodayData | null>(null);
  const [err, setErr] = useState<'' | 'gps' | 'net'>('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setErr('');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) { setErr('gps'); return; }
      const pos = (await Location.getLastKnownPositionAsync({ maxAge: 15 * 60e3 })) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      setData(await fetchToday(pos.coords.latitude, pos.coords.longitude));
    } catch {
      setErr('net');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 100, gap: 14 }}
      refreshControl={<RefreshControl refreshing={busy && !!data} onRefresh={load} tintColor={C.accent} />}>
      <Text style={s.h1}>{t('rideScore')}</Text>
      {!data && busy ? <ActivityIndicator color={C.accent} style={{ marginTop: 40 }} /> : null}
      {err ? (
        <Pressable onPress={load} style={s.card} accessibilityRole="button">
          <Text style={s.text}>{t(err === 'gps' ? 'noGps' : 'noWeather')}</Text>
          <Text style={[s.dim, { color: C.accent }]}>{t('retry')}</Text>
        </Pressable>
      ) : null}
      {data ? (
        <>
          <View style={[s.card, { alignItems: 'center', gap: 6 }]}>
            <View style={[s.ring, { borderColor: color(data.score) }]}>
              <Text style={[s.score, { color: color(data.score) }]}>{data.score}</Text>
              <Text style={s.dim}>/ 10</Text>
            </View>
            <Text style={s.verdict}>{verdict(data.score)}</Text>
            <Text style={s.dim}>{fmtTemp(data.temp)} · {t('wind')} {fmtWind(data.wind)} · {t('gusts')} {fmtWind(data.gust)}</Text>
            {data.sunset ? <Text style={s.dim}>{t('sunset')} {data.sunset.slice(11, 16)}</Text> : null}
          </View>
          <View style={s.card}>
            <Text style={s.h2}>{t('why')}</Text>
            {data.reasons.map((r, i) => (
              <Text key={i} style={s.text}>{r.minus ? `−${r.minus}  ` : '✓  '}{reasonText(r)}</Text>
            ))}
          </View>
          <Text style={s.h2}>{t('next3')}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {data.days.map((d) => (
              <View key={d.date} style={[s.card, { flex: 1, alignItems: 'center', gap: 4, padding: 12 }]}>
                <Text style={s.dim}>{new Date(d.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}</Text>
                <Text style={[s.dayScore, { color: color(d.score) }]}>{d.score}</Text>
                <Text style={s.dim}>{fmtTemp(d.tmin)} / {fmtTemp(d.tmax)}</Text>
                <Text style={s.dim}>☂ {fmtRain(d.rain)}</Text>
              </View>
            ))}
          </View>
          <Text style={[s.dim, { fontSize: 12 }]}>{t('weatherBy')}</Text>
        </>
      ) : null}
      <RulesCard />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  h1: { color: C.text, fontSize: 30, fontWeight: '800' },
  h2: { color: C.text, fontSize: 18, fontWeight: '700' },
  card: { backgroundColor: C.panel, borderRadius: 16, padding: 16, gap: 8 },
  text: { color: C.text, fontSize: 16 },
  dim: { color: C.dim, fontSize: 14 },
  ring: { width: 150, height: 150, borderRadius: 75, borderWidth: 8, alignItems: 'center', justifyContent: 'center' },
  score: { fontSize: 64, fontWeight: '900', fontVariant: ['tabular-nums'] },
  verdict: { color: C.text, fontSize: 22, fontWeight: '800' },
  dayScore: { fontSize: 32, fontWeight: '900' },
});
