import Mapbox, { Camera, CircleLayer, LineLayer, MapView, ShapeSource } from '@rnmapbox/maps';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, Screen } from '@/components/screen';
import { DrawRoute } from '@/components/draw-route';
import { RideCard } from '@/components/ride-card';
import { fmtClimb, fmtDist, fmtSpeed, fmtTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { nav } from '@/lib/nav';
import { File } from 'expo-file-system';

import { deleteRide, gpxFile, listRides, parseGpx, renameRide, saveRide, type Ride } from '@/lib/rides';
import { settings } from '@/lib/settings';
import { C } from '@/lib/theme';

export default function Routes() {
  const [rides, setRides] = useState<Ride[]>([]);
  const [open, setOpen] = useState<Ride | null>(null);
  const [drawing, setDrawing] = useState(false);
  const params = useLocalSearchParams<{ open?: string }>();

  useFocusEffect(useCallback(() => {
    const list = listRides();
    setRides(list);
    if (params.open) setOpen(list.find((r) => r.id === params.open) ?? null);
  }, [params.open]));

  const reload = () => setRides(listRides());

  const importGpx = async () => {
    try {
      const res = await File.pickFileAsync({ mimeTypes: ['application/gpx+xml', 'application/xml', 'text/xml', 'application/octet-stream', '*/*'] });
      if (res.canceled || !res.result) return;
      const f = Array.isArray(res.result) ? res.result[0] : res.result;
      const ride = parseGpx(f.textSync(), f.name.replace(/\.gpx$/i, ''), settings.activeMachine()?.type ?? 'moto');
      if (!ride) { Alert.alert(t('importGpx'), t('gpxBad')); return; }
      saveRide(ride);
      reload();
      setOpen(ride);
    } catch { Alert.alert(t('importGpx'), t('gpxBad')); }
  };

  return (
    <Screen title={t('routes')}>
      <Text style={s.h2}>{t('myRides')}</Text>
      {rides.length === 0 ? <Card title={t('myRides')} body={t('noRides')} /> : null}
      {rides.map((r) => (
        <Pressable key={r.id} onPress={() => setOpen(r)} style={s.row} accessibilityRole="button">
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.name} numberOfLines={1}>{r.name}</Text>
            <Text style={s.dim}>{r.planned ? `🧭 ${t('planned')}` : t(r.mode)} · {fmtDist(r.stats.metres)}{r.planned ? '' : ` · ${fmtTime(r.stats.seconds)}`} · ↑ {fmtClimb(r.stats.climb)}</Text>
          </View>
          <Text style={s.chev}>›</Text>
        </Pressable>
      ))}
      <Button label={`✏️ ${t('drawRoute')}`} onPress={() => setDrawing(true)} />
      <Button label={t('importGpx')} kind="ghost" onPress={importGpx} />
      <DrawRoute visible={drawing} onClose={() => setDrawing(false)} onSaved={(r) => { setDrawing(false); reload(); setOpen(r); }} />
      <RideView ride={open} onClose={() => { setOpen(null); reload(); }} onChanged={(r) => { setOpen(r); reload(); }} />
    </Screen>
  );
}

function RideView({ ride, onClose, onChanged }: { ride: Ride | null; onClose: () => void; onChanged: (r: Ride | null) => void }) {
  const insets = useSafeAreaInsets();
  const [pic, setPic] = useState(false);
  if (!ride) return null;
  const coords = ride.points.map((p) => [p[0], p[1]]);
  const lons = coords.map((c) => c[0]), lats = coords.map((c) => c[1]);
  const pad = 0.002; // keeps the camera sane for a single point
  const ne: [number, number] = [Math.max(...lons) + pad, Math.max(...lats) + pad];
  const sw: [number, number] = [Math.min(...lons) - pad, Math.min(...lats) - pad];
  const st = ride.stats;

  const rename = () => Alert.prompt(t('rename'), undefined, [
    { text: t('cancel'), style: 'cancel' },
    { text: t('save'), onPress: (v?: string) => { if (v) { renameRide(ride, v); onChanged({ ...ride, name: v.trim() || ride.name }); } } },
  ], 'plain-text', ride.name);

  const del = () => Alert.alert(t('del'), t('delAsk'), [
    { text: t('cancel'), style: 'cancel' },
    { text: t('del'), style: 'destructive', onPress: () => { deleteRide(ride.id); onClose(); } },
  ]);

  const share = async () => {
    const uri = gpxFile(ride);
    await Sharing.shareAsync(uri, { mimeType: 'application/gpx+xml', UTI: 'com.topografix.gpx', dialogTitle: ride.name });
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        {coords.length ? <View style={{ height: 340 }}>
          <MapView style={StyleSheet.absoluteFill} styleURL={Mapbox.StyleURL.Outdoors} scaleBarEnabled={false}>
            <Camera bounds={{ ne, sw, paddingTop: 40, paddingBottom: 40, paddingLeft: 40, paddingRight: 40 }} animationDuration={0} />
            {coords.length > 1 ? <ShapeSource id="ride" shape={{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }}>
              <LineLayer id="ride-casing" style={{ lineColor: '#000', lineWidth: 8, lineOpacity: 0.5, lineCap: 'round', lineJoin: 'round' }} />
              <LineLayer id="ride-line" style={{ lineColor: C.accent, lineWidth: 5, lineCap: 'round', lineJoin: 'round' }} />
            </ShapeSource> : null}
            {coords.length === 1 ? <ShapeSource id="pt" shape={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: coords[0] } }}>
              <CircleLayer id="pt-c" style={{ circleColor: C.accent, circleRadius: 8, circleStrokeColor: '#fff', circleStrokeWidth: 2 }} />
            </ShapeSource> : null}
          </MapView>
        </View> : <View style={{ height: 60 }} />}
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 24 }}>
          <Text style={s.title}>{ride.name}</Text>
          <Text style={s.dim}>{ride.planned ? `🧭 ${t('planned')}` : t(ride.mode)} · {new Date(ride.start).toLocaleString()}</Text>
          <View style={s.grid}>
            <Stat label={t('distance')} value={fmtDist(st.metres)} />
            {ride.planned ? <Stat label={t('climb')} value={fmtClimb(st.climb)} /> : <>
              <Stat label={t('time')} value={fmtTime(st.seconds)} />
              <Stat label={t('moving')} value={fmtTime(st.movingSeconds)} />
              <Stat label={t('climb')} value={fmtClimb(st.climb)} />
              <Stat label={t('maxSpeed')} value={fmtSpeed(st.maxSpeed)} />
              <Stat label={t('avgSpeed')} value={fmtSpeed(st.avgSpeed)} />
            </>}
          </View>
          {ride.points.length > 1 ? <Button label={t('navThis')} onPress={() => { nav.start(ride); onClose(); router.navigate('/'); }} /> : null}
          {ride.points.length > 1 ? <Button label={`📸 ${t('sharePic')}`} onPress={() => setPic(true)} /> : null}
          <Button label={t('share')} kind="ghost" onPress={share} />
          <Button label={t('rename')} kind="ghost" onPress={rename} />
          <Button label={t('del')} kind="danger" onPress={del} />
          <Button label={t('close')} kind="ghost" onPress={onClose} />
        </ScrollView>
        {pic ? <RideCard ride={ride} onClose={() => setPic(false)} /> : null}
      </View>
    </Modal>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statVal}>{value}</Text>
      <Text style={s.dim}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  h2: { color: C.text, fontSize: 20, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.panel, borderRadius: 16, padding: 16, gap: 10 },
  name: { color: C.text, fontSize: 17, fontWeight: '700' },
  dim: { color: C.dim, fontSize: 14 },
  chev: { color: C.dim, fontSize: 28 },
  title: { color: C.text, fontSize: 24, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { width: '31%', flexGrow: 1, backgroundColor: C.panel, borderRadius: 14, padding: 12, gap: 2 },
  statVal: { color: C.text, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
