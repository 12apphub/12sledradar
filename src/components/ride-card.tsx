// "Share picture": the ride on a real map with its numbers, as an image for Instagram, Messenger or friends.
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import React, { useRef, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { cardMapUrl } from '@/lib/card';
import { fmtClimb, fmtDist, fmtSpeed, fmtTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Ride } from '@/lib/rides';
import { C } from '@/lib/theme';

const token: string = Constants.expoConfig?.extra?.mapboxToken ?? '';
const ICON = { moto: '🏍️', atv: '🛻', utv: '🚙' } as const;

export function RideCard({ ride, onClose }: { ride: Ride; onClose: () => void }) {
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const url = cardMapUrl(ride.points, token);
  const st = ride.stats;
  const stats = ride.planned
    ? [[fmtDist(st.metres), t('distance')], [fmtClimb(st.climb), t('climb')]]
    : [[fmtDist(st.metres), t('distance')], [fmtTime(st.movingSeconds || st.seconds), t('moving')], [fmtClimb(st.climb), t('climb')], [fmtSpeed(st.maxSpeed), t('maxSpeed')]];

  const share = async () => {
    setBusy(true);
    try {
      const uri = await captureRef(card as never, { format: 'jpg', quality: 0.92, width: 1080, height: 1350 });
      await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg', dialogTitle: ride.name });
    } catch { Alert.alert(t('sharePic'), t('gErrNet')); }
    setBusy(false);
  };

  return (
    <Modal visible animationType="fade" presentationStyle="overFullScreen" transparent onRequestClose={onClose}>
      <View style={s.back}>
        <View ref={card} collapsable={false} style={s.card}>
          {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" onLoad={() => setReady(true)} onError={() => setReady(true)} /> : null}
          <View style={s.shade} />
          <View style={s.brand}><Text style={s.brandText}>12 TrailRadar</Text></View>
          <View style={s.info}>
            <Text style={s.title} numberOfLines={2}>{ride.planned ? '🧭' : ICON[ride.mode]} {ride.name}</Text>
            <Text style={s.date}>{ride.planned ? t('planned') : new Date(ride.start).toLocaleDateString()}</Text>
            <View style={s.row}>
              {stats.map(([v, l]) => (
                <View key={l} style={{ flex: 1 }}>
                  <Text style={s.val} adjustsFontSizeToFit numberOfLines={1}>{v}</Text>
                  <Text style={s.lab}>{l}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, width: '88%' }}>
          <Pressable onPress={onClose} accessibilityRole="button" style={[s.btn, { backgroundColor: C.panel2 }]}><Text style={[s.btnText, { color: C.text }]}>{t('close')}</Text></Pressable>
          <Pressable onPress={share} disabled={busy || (!ready && !!url)} accessibilityRole="button" style={[s.btn, (busy || (!ready && !!url)) && { opacity: 0.5 }]}>
            <Text style={s.btnText}>{busy || (!ready && !!url) ? '…' : t('sharePic')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', alignItems: 'center', justifyContent: 'center', gap: 16 },
  card: { width: '88%', aspectRatio: 4 / 5, borderRadius: 18, overflow: 'hidden', backgroundColor: '#1c2420' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '42%', backgroundColor: 'rgba(12,14,16,0.72)' },
  brand: { position: 'absolute', top: 14, left: 14, backgroundColor: C.accent, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
  brandText: { color: C.onAccent, fontWeight: '900', fontSize: 14, letterSpacing: 0.5 },
  info: { position: 'absolute', left: 18, right: 18, bottom: 18, gap: 4 },
  title: { color: '#fff', fontSize: 22, fontWeight: '800' },
  date: { color: '#cfd5d9', fontSize: 14, marginBottom: 10 },
  row: { flexDirection: 'row', gap: 10 },
  val: { color: '#fff', fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  lab: { color: '#cfd5d9', fontSize: 12 },
  btn: { flex: 1, height: 52, borderRadius: 14, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: C.onAccent, fontSize: 16, fontWeight: '700' },
});
