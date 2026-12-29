import { useFocusEffect } from 'expo-router';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fmtDist, fmtTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { deletePack, downloadArea, listPacks, type Pack } from '@/lib/offline';
import { listRides } from '@/lib/rides';
import { type Machine, settings } from '@/lib/settings';
import { C, type Mode } from '@/lib/theme';

const TERRAIN = 'mapbox://styles/mapbox/outdoors-v12';

export default function Me() {
  const insets = useSafeAreaInsets();
  const st = useSyncExternalStore(settings.subscribe, settings.get);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [dl, setDl] = useState<number | null>(null);
  const [totals, setTotals] = useState({ n: 0, m: 0, s: 0 });

  const refresh = useCallback(() => {
    listPacks().then(setPacks).catch(() => setPacks([]));
    const r = listRides();
    setTotals({ n: r.length, m: r.reduce((a, b) => a + b.stats.metres, 0), s: r.reduce((a, b) => a + b.stats.seconds, 0) });
  }, []);
  useFocusEffect(refresh);

  const addMachine = () => {
    const pick = (type: Mode) => Alert.prompt(t('machineName'), undefined, (name?: string) => {
      const m: Machine = { id: String(Date.now()), name: (name ?? '').trim() || t(type), type };
      settings.set({ garage: [...st.garage, m], active: m.id });
    }, 'plain-text');
    Alert.alert(t('addMachine'), t('machineType'), [
      { text: t('moto'), onPress: () => pick('moto') },
      { text: t('atv'), onPress: () => pick('atv') },
      { text: t('utv'), onPress: () => pick('utv') },
      { text: t('cancel'), style: 'cancel' },
    ]);
  };

  const removeMachine = (m: Machine) => Alert.alert(m.name, undefined, [
    { text: t('cancel'), style: 'cancel' },
    { text: t('del'), style: 'destructive', onPress: () => settings.set({ garage: st.garage.filter((x) => x.id !== m.id), active: st.active === m.id ? null : st.active }) },
  ]);

  const download = async () => {
    const v = st.lastView;
    if (!v) { Alert.alert(t('offline'), t('openMapFirst')); return; }
    setDl(0);
    const title = new Date().toLocaleDateString() + ' · ' + v.sw.map((x) => x.toFixed(2)).join(', ');
    try {
      await downloadArea(v.sw, v.ne, TERRAIN, title, (p) => { setDl(p < 0 ? null : p); if (p >= 100) { setDl(null); refresh(); } });
      refresh();
    } catch { setDl(null); Alert.alert(t('offline'), t('dlFailed')); }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 100, gap: 14 }}>
      <Text style={s.h1}>{t('me')}</Text>

      <View style={s.card}>
        <Text style={s.h2}>{t('myStats')}</Text>
        <Text style={s.text}>{totals.n} {t('ridesWord')} · {fmtDist(totals.m)} · {fmtTime(totals.s)}</Text>
      </View>

      <View style={s.card}>
        <Text style={s.h2}>{t('garage')}</Text>
        {st.garage.length === 0 ? <Text style={s.dim}>{t('garageEmpty')}</Text> : null}
        {st.garage.map((m) => (
          <Pressable key={m.id} onPress={() => settings.set({ active: m.id })} onLongPress={() => removeMachine(m)} accessibilityRole="button"
            style={[s.row, st.active === m.id && { borderColor: C.accent }]}>
            <Text style={s.text}>{m.type === 'moto' ? '🏍️' : m.type === 'atv' ? '🛻' : '🚙'}  {m.name}</Text>
            <Text style={s.dim}>{st.active === m.id ? t('active') : t(m.type)}</Text>
          </Pressable>
        ))}
        <Pressable onPress={addMachine} style={s.btn} accessibilityRole="button"><Text style={s.btnText}>+ {t('addMachine')}</Text></Pressable>
        {st.garage.length ? <Text style={[s.dim, { fontSize: 12 }]}>{t('garageHint')}</Text> : null}
      </View>

      <View style={s.card}>
        <Text style={s.h2}>{t('offline')}</Text>
        <Text style={s.dim}>{t('offlineHint')}</Text>
        <Pressable onPress={download} disabled={dl != null} style={[s.btn, dl != null && { opacity: 0.6 }]} accessibilityRole="button">
          <Text style={s.btnText}>{dl != null ? `${t('downloading')} ${dl}%` : t('downloadArea')}</Text>
        </Pressable>
        {packs.map((p) => (
          <Pressable key={p.name} onLongPress={() => Alert.alert(p.title, undefined, [
            { text: t('cancel'), style: 'cancel' },
            { text: t('del'), style: 'destructive', onPress: () => deletePack(p.name).then(refresh) },
          ])} style={s.row} accessibilityRole="button">
            <Text style={s.text} numberOfLines={1}>🗺️  {p.title}</Text>
            <Text style={s.dim}>{p.percentage >= 100 ? `${p.mb.toFixed(0)} MB` : `${p.percentage}%`}</Text>
          </Pressable>
        ))}
        {packs.length ? <Text style={[s.dim, { fontSize: 12 }]}>{t('packHint')}</Text> : null}
      </View>

      <View style={s.card}>
        <Text style={s.h2}>{t('heat')}</Text>
        <Pressable onPress={() => settings.set({ shareRides: st.shareRides !== true })} accessibilityRole="switch" accessibilityState={{ checked: st.shareRides === true }} style={s.row}>
          <Text style={[s.text, { flex: 1 }]}>{t('shareRides')}</Text>
          <Text style={[s.text, { fontWeight: '700', color: st.shareRides ? C.accent : C.dim }]}>{st.shareRides ? t('on') : t('off')}</Text>
        </Pressable>
        <Text style={[s.dim, { fontSize: 12 }]}>{t('shareRidesHint')}</Text>
      </View>

      <View style={s.card}>
        <Text style={s.h2}>{t('units')}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['auto', 'km', 'mi'] as const).map((u) => (
            <Pressable key={u} onPress={() => settings.set({ units: u })} accessibilityRole="button" style={[s.seg, st.units === u && { backgroundColor: C.accent }]}>
              <Text style={[s.text, st.units === u && { color: C.onAccent, fontWeight: '700' }]}>{u === 'auto' ? t('auto') : u}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Text style={[s.dim, { fontSize: 12 }]}>Map © Mapbox · Trails © OpenStreetMap contributors · Official routes: US Forest Service, Bureau of Land Management, Vicmap © State of Victoria (CC BY 4.0), Herenga ā Nuku Outdoor Access Commission (CC BY 4.0), Ontario Trail Network (Open Government Licence – Ontario) · Weather Open-Meteo.com</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  h1: { color: C.text, fontSize: 30, fontWeight: '800' },
  h2: { color: C.text, fontSize: 18, fontWeight: '700' },
  card: { backgroundColor: C.panel, borderRadius: 16, padding: 16, gap: 10 },
  text: { color: C.text, fontSize: 16 },
  dim: { color: C.dim, fontSize: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.panel2, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: 'transparent', gap: 10 },
  btn: { height: 50, borderRadius: 12, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: C.onAccent, fontSize: 16, fontWeight: '700' },
  seg: { flex: 1, height: 44, borderRadius: 10, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
});
