// Group tab: ride together with friends (live positions on the map) and SOS.
import * as Haptics from 'expo-haptics';
import { useState, useSyncExternalStore } from 'react';
import { Alert, Linking, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Screen } from '@/components/screen';
import { fmtDist } from '@/lib/format';
import { ago, emergencyNumber, t } from '@/lib/i18n';
import { freshPosition, group, metresBetween, myLastPos, type Member } from '@/lib/group';
import { recorder } from '@/lib/recorder';
import { settings } from '@/lib/settings';
import { C } from '@/lib/theme';

const ERR: Record<string, Parameters<typeof t>[0]> = { nogroup: 'gErrNogroup', full: 'gErrFull', net: 'gErrNet', ended: 'gEnded' };
const ICON = { moto: '🏍️', atv: '🛻', utv: '🚙' } as const;

export default function Group() {
  const g = useSyncExternalStore(group.subscribe, group.get);
  const st = useSyncExternalStore(settings.subscribe, settings.get);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const mode = settings.activeMachine()?.type ?? recorder.get().mode;

  const go = async (f: () => Promise<boolean>) => {
    if (!settings.get().name.trim()) { Alert.alert(t('gName'), t('gNeedName')); return; }
    setBusy(true);
    await f();
    setBusy(false);
  };
  const shareLocation = async () => {
    const p = await freshPosition();
    if (!p) { Alert.alert(t('shareLoc'), t('noFix')); return; }
    const ll = `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
    await Share.share({ message: `🆘 ${st.name || '12 TrailRadar'}: https://maps.apple.com/?ll=${ll}&q=${ll}` }).catch(() => null);
  };
  const call = () => Linking.openURL(`tel:${emergencyNumber()}`).catch(() => null);
  const sosOn = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => null);
    group.setSos(true).catch(() => null);
  };

  const me = g.members.find((m) => m.me);
  const here = me?.lat != null && me.lon != null ? [me.lat, me.lon] as [number, number] : myLastPos();
  const away = (m: Member) => (here && m.lat != null && m.lon != null ? `${fmtDist(metresBetween(here, [m.lat, m.lon]))} ${t('away')}` : '');

  return (
    <Screen title={t('group')}>
      {!g.session ? (
        <>
          <View style={s.card}>
            <Text style={s.h2}>{t('gTitle')}</Text>
            <Text style={s.dim}>{t('gIntro')}</Text>
            <Text style={s.label}>{t('gName')}</Text>
            <TextInput value={st.name} onChangeText={(v) => settings.set({ name: v.slice(0, 24) })} placeholder={t('gNamePh')} placeholderTextColor={C.dim}
              style={s.input} autoCorrect={false} returnKeyType="done" accessibilityLabel={t('gName')} />
            <Button label={busy ? '…' : t('gStart')} onPress={() => go(() => group.create(mode))} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TextInput value={code} onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder={t('gCodePh')} placeholderTextColor={C.dim}
                style={[s.input, { flex: 1, letterSpacing: 3, fontWeight: '700' }]} autoCapitalize="characters" autoCorrect={false} accessibilityLabel={t('gCodePh')} />
              <Pressable onPress={() => go(() => group.join(code, mode))} disabled={code.length < 6 || busy} accessibilityRole="button"
                style={[s.joinBtn, (code.length < 6 || busy) && { opacity: 0.4 }]}><Text style={s.joinText}>{t('gJoin')}</Text></Pressable>
            </View>
            {g.error ? <Text style={[s.dim, { color: C.red }]}>{t(ERR[g.error] ?? 'gErrNet')}</Text> : null}
          </View>
        </>
      ) : (
        <>
          <View style={s.card}>
            <Text style={s.dim}>{t('gCode')}</Text>
            <Text style={s.code} selectable>{g.session.code}</Text>
            <Button label={t('gInvite')} onPress={() => { Share.share({ message: `${t('gInviteMsg')} ${g.session!.code}` }).catch(() => null); }} />
            {!g.online ? <Text style={[s.dim, { color: C.atvWidth }]}>{t('gOffline')}</Text> : null}
          </View>
          <View style={s.card}>
            <Text style={s.h2}>{t('gRiders')} · {g.members.length}</Text>
            {g.members.map((m) => (
              <View key={m.mid} style={[s.row, m.sos && { borderColor: C.red, backgroundColor: 'rgba(229,50,45,0.18)' }]}>
                <Text style={s.text} numberOfLines={1}>{m.sos ? '🆘' : ICON[m.mode] ?? '🏍️'}  {m.name}{m.me ? ` (${t('gYou')})` : ''}</Text>
                <Text style={s.dim}>{m.sos ? t('sosNeeds') : m.ts ? [m.me ? '' : away(m), ago(m.ts)].filter(Boolean).join(' · ') : t('gNoPos')}</Text>
              </View>
            ))}
          </View>
        </>
      )}

      <View style={[s.card, { gap: 12 }]}>
        <Text style={s.h2}>SOS</Text>
        {g.session && g.sos ? (
          <>
            <Text style={[s.text, { color: C.red, fontWeight: '800' }]}>🆘 {t('sosOn')}</Text>
            <Button label={t('sosCancel')} kind="ghost" onPress={() => { group.setSos(false).catch(() => null); }} />
          </>
        ) : g.session ? (
          <>
            <Pressable onLongPress={sosOn} delayLongPress={2000} accessibilityRole="button" accessibilityLabel={t('sosHold')}
              style={({ pressed }) => [s.sos, pressed && { opacity: 0.7, transform: [{ scale: 0.97 }] }]}>
              <Text style={s.sosText}>{t('sosHold')}</Text>
            </Pressable>
            <Text style={s.dim}>{t('sosHint')}</Text>
          </>
        ) : <Text style={s.dim}>{t('sosAlone')}</Text>}
        <Button label={`📞 ${t('sosCall')} ${emergencyNumber()}`} kind="danger" onPress={call} />
        <Button label={`📍 ${t('shareLoc')}`} kind="ghost" onPress={() => { shareLocation().catch(() => null); }} />
      </View>

      {g.session ? <Button label={t('gLeave')} kind="ghost" onPress={() => { group.leave().catch(() => null); }} /> : null}
      <View style={{ height: 90 }} />
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.panel, borderRadius: 16, padding: 16, gap: 10 },
  h2: { color: C.text, fontSize: 18, fontWeight: '700' },
  text: { color: C.text, fontSize: 16, flexShrink: 1 },
  dim: { color: C.dim, fontSize: 14 },
  label: { color: C.text, fontSize: 14, fontWeight: '600', marginTop: 4 },
  input: { height: 50, borderRadius: 12, backgroundColor: C.panel2, color: C.text, fontSize: 17, paddingHorizontal: 14 },
  joinBtn: { height: 50, paddingHorizontal: 22, borderRadius: 12, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  joinText: { color: C.onAccent, fontSize: 16, fontWeight: '700' },
  code: { color: C.accent, fontSize: 44, fontWeight: '800', letterSpacing: 8, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.panel2, borderRadius: 12, padding: 14, gap: 10, borderWidth: 1, borderColor: 'transparent' },
  sos: { height: 96, borderRadius: 48, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center' },
  sosText: { color: '#fff', fontSize: 22, fontWeight: '800' },
});
