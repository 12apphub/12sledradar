import Mapbox, { Camera, LineLayer, LocationPuck, MapView, RasterDemSource, ShapeSource, Terrain, VectorSource } from '@rnmapbox/maps';
import { BlurView } from 'expo-blur';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import React, { type ComponentProps, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fmtDist, fmtTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { recorder } from '@/lib/recorder';
import * as Haptics from 'expo-haptics';
import { dist } from '@/lib/rides';
import { router } from 'expo-router';
import { C, type Mode } from '@/lib/theme';

const token: string = Constants.expoConfig?.extra?.mapboxToken ?? '';
if (token) Mapbox.setAccessToken(token);

type FilterExpression = NonNullable<ComponentProps<typeof LineLayer>['filter']>;

const STYLES = { terrain: 'mapbox://styles/mapbox/outdoors-v12', satellite: 'mapbox://styles/mapbox/satellite-streets-v12' };

// First version of trail classes, from the OpenStreetMap data inside Mapbox Streets.
// Later builds use our own OSM tiles with exact width and motorcycle/ATV access tags.
const ALL: FilterExpression = ['in', ['get', 'type'], ['literal', ['track:grade1', 'track:grade2']]];
const ATV: FilterExpression = ['all', ['==', ['get', 'class'], 'track'], ['!', ALL]];
const MOTO: FilterExpression = ['all', ['==', ['get', 'class'], 'path'], ['in', ['get', 'type'], ['literal', ['path', 'bridleway']]]];

const visible: Record<Mode, { moto: boolean; atv: boolean }> = {
  moto: { moto: true, atv: true },
  atv: { moto: false, atv: true },
  utv: { moto: false, atv: false },
};

type Pt = [number, number];

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('moto');
  const [style, setStyle] = useState<keyof typeof STYLES>('terrain');
  const [is3d, set3d] = useState(false);
  const [, force] = useState(0);
  const [now, setNow] = useState(Date.now());
  const cam = useRef<Camera>(null);
  const rs = recorder.get();
  const rec = rs.on;
  const track = rs.points.map((p) => [p[0], p[1]] as Pt);
  let metres = 0;
  for (let i = 1; i < rs.points.length; i++) metres += dist(rs.points[i - 1], rs.points[i]);

  useEffect(() => {
    Location.requestForegroundPermissionsAsync().then(() => recorder.resumeIfNeeded());
    return recorder.subscribe(() => force((n) => n + 1));
  }, []);
  useEffect(() => {
    if (!rec) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [rec]);

  const [savedMsg, setSavedMsg] = useState<{ id: string; text: string } | null>(null);
  useEffect(() => { if (!savedMsg) return; const id = setTimeout(() => setSavedMsg(null), 5000); return () => clearTimeout(id); }, [savedMsg]);

  const toggleRec = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => null);
    if (!recorder.get().on) {
      setSavedMsg(null);
      setNow(Date.now());
      recorder.start(mode).then((ok) => { if (!ok) Alert.alert(t('noGps')); });
      return;
    }
    const ride = recorder.stop();
    setSavedMsg({ id: ride.id, text: `${t('saved')} · ${fmtDist(ride.stats.metres)} · ${fmtTime(ride.stats.seconds)}` });
  };

  // Native tab bar floats over the map: keep our buttons above it.
  const bottomGap = insets.bottom + 66;
  const v = visible[mode];
  const op = (on: boolean) => (on ? 1 : 0.15);
  const line = { lineCap: 'round' as const, lineJoin: 'round' as const };

  return (
    <View style={s.root}>
      {token ? (
        <MapView style={StyleSheet.absoluteFill} styleURL={STYLES[style]} scaleBarEnabled={false} compassEnabled compassPosition={{ top: insets.top + 120, right: 16 }}>
          <Camera ref={cam} followUserLocation followZoomLevel={13} pitch={is3d ? 60 : 0} animationDuration={600} />
          <LocationPuck puckBearingEnabled pulsing={{ isEnabled: true, color: C.accent }} />
          <RasterDemSource id="dem" url="mapbox://mapbox.mapbox-terrain-dem-v1" tileSize={514} maxZoomLevel={14}>
            <Terrain style={{ exaggeration: is3d ? 1.4 : 0 }} />
          </RasterDemSource>
          <VectorSource id="osm" url="mapbox://mapbox.mapbox-streets-v8">
            <LineLayer id="tr-all" sourceLayerID="road" filter={['all', ['==', ['get', 'class'], 'track'], ALL] as FilterExpression} minZoomLevel={10}
              style={{ ...line, lineColor: C.allMachines, lineWidth: ['interpolate', ['linear'], ['zoom'], 10, 1.5, 16, 6] }} />
            <LineLayer id="tr-atv" sourceLayerID="road" filter={ATV} minZoomLevel={10}
              style={{ ...line, lineColor: C.atvWidth, lineOpacity: op(v.atv), lineDasharray: v.atv ? [1, 0] : [2, 2], lineWidth: ['interpolate', ['linear'], ['zoom'], 10, 1.2, 16, 5] }} />
            <LineLayer id="tr-moto" sourceLayerID="road" filter={MOTO} minZoomLevel={11}
              style={{ ...line, lineColor: C.motoOnly, lineOpacity: op(v.moto), lineDasharray: v.moto ? [1, 0] : [2, 2], lineWidth: ['interpolate', ['linear'], ['zoom'], 11, 1, 16, 4] }} />
          </VectorSource>
          {track.length > 1 ? (
            <ShapeSource id="rec" shape={{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: track } }}>
              <LineLayer id="rec-line" style={{ ...line, lineColor: '#ffffff', lineWidth: 5 }} />
            </ShapeSource>
          ) : null}
        </MapView>
      ) : (
        <View style={s.noMap}><Text style={s.noMapText}>{t('noToken')}</Text></View>
      )}

      <View style={[s.top, { top: insets.top + 8 }]}>
        <Glass style={s.seg}>
          {(['moto', 'atv', 'utv'] as const).map((m) => (
            <Pressable key={m} onPress={() => setMode(m)} style={[s.segBtn, mode === m && s.segOn]} accessibilityRole="button" accessibilityState={{ selected: mode === m }}>
              <Text style={[s.segText, mode === m && s.segTextOn]}>{t(m)}</Text>
            </Pressable>
          ))}
        </Glass>
        <View style={s.row}>
          <Chip label={t('terrain')} on={style === 'terrain'} onPress={() => setStyle('terrain')} />
          <Chip label={t('satellite')} on={style === 'satellite'} onPress={() => setStyle('satellite')} />
          <Chip label={t('view3d')} on={is3d} onPress={() => set3d(!is3d)} />
        </View>
      </View>

      <View style={[s.legend, { bottom: bottomGap + 76, opacity: savedMsg ? 0 : 1 }]}>
        <Legend color={C.motoOnly} label={t('motoOnly')} on={v.moto} />
        <Legend color={C.atvWidth} label={t('atvWidth')} on={v.atv} />
        <Legend color={C.allMachines} label={t('allMachines')} on />
      </View>

      {savedMsg ? (
        <Pressable onPress={() => { const id = savedMsg.id; setSavedMsg(null); router.push({ pathname: '/routes', params: { open: id } }); }}
          style={[s.toastWrap, { bottom: bottomGap + 70 }]} accessibilityRole="button">
          <Glass style={s.toast} tint="rgba(18,21,24,0.55)">
            <Text style={s.bigText} numberOfLines={1}>✓ {savedMsg.text}</Text>
            <Text style={[s.subText, { color: C.accent }]}>{t('openRide')} ›</Text>
          </Glass>
        </Pressable>
      ) : null}
      <View style={[s.bottom, { bottom: bottomGap }]}>
        <Pressable onPress={toggleRec} style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })} accessibilityRole="button">
          <Glass style={[s.big, rec && { borderColor: C.red }]} tint={rec ? 'rgba(229,50,45,0.45)' : undefined}>
            <View style={[s.dot, { borderRadius: rec ? 3 : 8, backgroundColor: rec ? '#fff' : C.red }]} />
            {rec ? (
              <View>
                <Text style={s.bigText}>{t('stop')}</Text>
                <Text style={s.subText}>{fmtDist(metres)} · {fmtTime(Math.max(0, (now - rs.start) / 1000))}</Text>
              </View>
            ) : <Text style={s.bigText}>{t('record')}</Text>}
          </Glass>
        </Pressable>
        <Pressable style={{ flex: 1.3 }} accessibilityRole="button" accessibilityHint={t('soon')}>
          <Glass style={[s.big, { borderColor: C.accent }]} tint="rgba(255,122,26,0.42)">
            <Text style={s.bigText}>{t('navigate')}</Text>
          </Glass>
        </Pressable>
      </View>
    </View>
  );
}

// Frosted-glass panel: the map stays visible behind controls.
function Glass({ style, tint, children }: { style?: ComponentProps<typeof View>['style']; tint?: string; children?: React.ReactNode }) {
  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      <BlurView intensity={28} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint ?? 'rgba(18,21,24,0.28)' }]} />
      {children}
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Glass style={[s.chip, on && { borderColor: C.accent }]} tint={on ? 'rgba(255,122,26,0.30)' : undefined}>
        <Text style={s.chipText}>{label}</Text>
      </Glass>
    </Pressable>
  );
}

function Legend({ color, label, on }: { color: string; label: string; on: boolean }) {
  return (
    <Glass style={[s.leg, { opacity: on ? 1 : 0.4 }]}>
      <View style={{ width: 14, height: 4, borderRadius: 2, backgroundColor: color }} />
      <Text style={s.legText}>{label}</Text>
    </Glass>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  noMap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: '#1c2420' },
  noMapText: { color: C.dim, fontSize: 16, textAlign: 'center' },
  top: { position: 'absolute', left: 16, right: 16, gap: 8 },
  seg: { flexDirection: 'row', padding: 4, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' },
  segBtn: { flex: 1, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: 'rgba(255,122,26,0.85)' },
  segText: { color: C.text, fontSize: 16, fontWeight: '700' },
  segTextOn: { color: C.onAccent },
  row: { flexDirection: 'row', gap: 8 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', justifyContent: 'center' },
  chipText: { color: C.text, fontSize: 14, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 3 },
  legend: { position: 'absolute', left: 16, gap: 6 },
  leg: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, alignSelf: 'flex-start' },
  legText: { color: C.text, fontSize: 13 },
  bottom: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', gap: 10 },
  big: { height: 60, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  bigText: { color: '#fff', fontSize: 17, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 3 },
  toastWrap: { position: 'absolute', left: 16, right: 16 },
  toast: { borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, gap: 2, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  subText: { color: '#fff', fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'], textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 3 },
  dot: { width: 16, height: 16, backgroundColor: '#fff' },
});
