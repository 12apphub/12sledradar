import Mapbox, { Camera, LineLayer, LocationPuck, MapView, RasterDemSource, ShapeSource, Terrain, VectorSource } from '@rnmapbox/maps';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { type ComponentProps, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/lib/i18n';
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
  const [rec, setRec] = useState(false);
  const [track, setTrack] = useState<Pt[]>([]);
  const watch = useRef<Location.LocationSubscription | null>(null);
  const cam = useRef<Camera>(null);

  useEffect(() => { Location.requestForegroundPermissionsAsync(); return () => watch.current?.remove(); }, []);

  const toggleRec = async () => {
    if (rec) { watch.current?.remove(); watch.current = null; setRec(false); return; }
    const p = await Location.requestForegroundPermissionsAsync();
    if (!p.granted) return;
    setTrack([]);
    setRec(true);
    watch.current = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5 }, (l) =>
      setTrack((tr) => [...tr, [l.coords.longitude, l.coords.latitude]]));
  };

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
        <View style={s.seg}>
          {(['moto', 'atv', 'utv'] as const).map((m) => (
            <Pressable key={m} onPress={() => setMode(m)} style={[s.segBtn, mode === m && s.segOn]} accessibilityRole="button" accessibilityState={{ selected: mode === m }}>
              <Text style={[s.segText, mode === m && s.segTextOn]}>{t(m)}</Text>
            </Pressable>
          ))}
        </View>
        <View style={s.row}>
          <Chip label={t('terrain')} on={style === 'terrain'} onPress={() => setStyle('terrain')} />
          <Chip label={t('satellite')} on={style === 'satellite'} onPress={() => setStyle('satellite')} />
          <Chip label={t('view3d')} on={is3d} onPress={() => set3d(!is3d)} />
        </View>
      </View>

      <View style={s.legend}>
        <Legend color={C.motoOnly} label={t('motoOnly')} on={v.moto} />
        <Legend color={C.atvWidth} label={t('atvWidth')} on={v.atv} />
        <Legend color={C.allMachines} label={t('allMachines')} on />
      </View>

      <View style={s.bottom}>
        <Pressable onPress={toggleRec} style={[s.big, { backgroundColor: rec ? C.red : C.panel2 }]} accessibilityRole="button">
          <View style={[s.dot, { borderRadius: rec ? 3 : 8 }]} />
          <Text style={s.bigText}>{rec ? `${t('stop')} · ${track.length}` : t('record')}</Text>
        </Pressable>
        <Pressable style={[s.big, s.nav]} accessibilityRole="button" accessibilityHint={t('soon')}>
          <Text style={[s.bigText, { color: C.onAccent }]}>{t('navigate')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, on && { borderColor: C.accent, backgroundColor: '#2a2016' }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={s.chipText}>{label}</Text>
    </Pressable>
  );
}

function Legend({ color, label, on }: { color: string; label: string; on: boolean }) {
  return (
    <View style={[s.leg, { opacity: on ? 1 : 0.4 }]}>
      <View style={{ width: 14, height: 4, borderRadius: 2, backgroundColor: color }} />
      <Text style={s.legText}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  noMap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: '#1c2420' },
  noMapText: { color: C.dim, fontSize: 16, textAlign: 'center' },
  top: { position: 'absolute', left: 16, right: 16, gap: 8 },
  seg: { flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: 'rgba(18,21,24,0.92)' },
  segBtn: { flex: 1, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.accent },
  segText: { color: C.text, fontSize: 16, fontWeight: '700' },
  segTextOn: { color: C.onAccent },
  row: { flexDirection: 'row', gap: 8 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: 'transparent', backgroundColor: 'rgba(18,21,24,0.92)', justifyContent: 'center' },
  chipText: { color: C.text, fontSize: 14, fontWeight: '600' },
  legend: { position: 'absolute', left: 16, bottom: 100, gap: 6 },
  leg: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, backgroundColor: 'rgba(18,21,24,0.9)', alignSelf: 'flex-start' },
  legText: { color: C.text, fontSize: 13 },
  bottom: { position: 'absolute', left: 16, right: 16, bottom: 16, flexDirection: 'row', gap: 10 },
  big: { flex: 1, height: 64, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  nav: { flex: 1.3, backgroundColor: C.accent },
  bigText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  dot: { width: 16, height: 16, backgroundColor: '#fff' },
});
