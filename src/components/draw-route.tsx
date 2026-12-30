// Full-screen map for drawing a route. Taps snap to our trail lines (and follow them); distance and climb update live.
import { Camera, CircleLayer, LineLayer, MapView, ShapeSource, VectorSource } from '@rnmapbox/maps';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fmtClimb, fmtDist } from '@/lib/format';
import { t } from '@/lib/i18n';
import { climbFrom, heights, type LL, lengthOf, pathOf, planToRide, sample, snap, type Snap } from '@/lib/plan';
import { type Ride, saveRide } from '@/lib/rides';
import { settings } from '@/lib/settings';
import { C } from '@/lib/theme';
import { TRAIL_MAX_ZOOM, TRAIL_MIN_ZOOM, TRAIL_TILES } from '@/lib/trails';

const LAYERS = ['dr-trails', 'dr-official'];
const line = { lineCap: 'round' as const, lineJoin: 'round' as const };

export function DrawRoute({ visible, onClose, onSaved }: { visible: boolean; onClose: () => void; onSaved: (r: Ride) => void }) {
  const insets = useSafeAreaInsets();
  const map = useRef<MapView>(null);
  const [snaps, setSnaps] = useState<Snap[]>([]);
  const [follow, setFollow] = useState(true);
  const [climb, setClimb] = useState<number | null>(null);
  const path = useMemo(() => pathOf(snaps), [snaps]);
  const metres = useMemo(() => lengthOf(path), [path]);
  const v = settings.get().lastView;
  const centre: LL = v ? [(v.sw[0] + v.ne[0]) / 2, (v.sw[1] + v.ne[1]) / 2] : [23.32, 42.69];

  useEffect(() => { if (!visible) { setSnaps([]); setClimb(null); } }, [visible]);
  // Climb is looked up a moment after the last change.
  useEffect(() => {
    if (path.length < 2) { setClimb(null); return; }
    let live = true;
    const id = setTimeout(() => { heights(sample(path, 120)).then((h) => { if (live) setClimb(climbFrom(h)); }).catch(() => null); }, 700);
    return () => { live = false; clearTimeout(id); };
  }, [path]);

  const tap = async (e: GeoJSON.Feature) => {
    const g = e.geometry as GeoJSON.Point;
    const p: LL = [g.coordinates[0], g.coordinates[1]];
    let lines: LL[][] = [];
    if (follow) {
      const { screenPointX: x, screenPointY: y } = (e.properties ?? {}) as { screenPointX: number; screenPointY: number };
      try {
        const fc = await map.current?.queryRenderedFeaturesInRect([y - 22, x + 22, y + 22, x - 22], [], LAYERS);
        for (const f of fc?.features ?? []) {
          if (f.geometry.type === 'LineString') lines.push(f.geometry.coordinates as LL[]);
          if (f.geometry.type === 'MultiLineString') lines.push(...(f.geometry.coordinates as LL[][]));
        }
      } catch { lines = []; }
    }
    Haptics.selectionAsync().catch(() => null);
    setSnaps((s) => [...s, snap(p, lines)]);
  };

  const save = () => {
    if (path.length < 2) { Alert.alert(t('drawRoute'), t('planFew')); return; }
    const d = new Date();
    Alert.prompt(t('planName'), undefined, async (name?: string) => {
      const pts = sample(path, 300);
      const h = await heights(pts);
      const ride = planToRide(path, h, pts, (name ?? '').trim() || `${t('planned')} ${d.toLocaleDateString()}`, settings.activeMachine()?.type ?? 'moto');
      saveRide(ride);
      onSaved(ride);
      Alert.alert(t('drawRoute'), t('planSaved'));
    }, 'plain-text');
  };

  const shape: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [
    ...(path.length > 1 ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: path } }] : []),
    ...snaps.map((s, i) => ({ type: 'Feature' as const, properties: { end: i === 0 || i === snaps.length - 1 ? 1 : 0 }, geometry: { type: 'Point' as const, coordinates: s.at } })),
  ] };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <MapView ref={map} style={StyleSheet.absoluteFill} styleURL="mapbox://styles/mapbox/outdoors-v12" scaleBarEnabled={false} onPress={(e) => { tap(e).catch(() => null); }}>
          <Camera defaultSettings={{ centerCoordinate: centre, zoomLevel: v ? Math.max(12, v.zoom) : 12 }} />
          <VectorSource id="dr-src" tileUrlTemplates={[TRAIL_TILES]} minZoomLevel={TRAIL_MIN_ZOOM} maxZoomLevel={TRAIL_MAX_ZOOM}>
            <LineLayer sourceLayerID="trails" id="dr-trails" filter={['!=', ['get', 'cls'], 'closed']}
              style={{ ...line, lineColor: ['match', ['get', 'cls'], 'all', C.allMachines, 'atv', C.atvWidth, C.motoOnly], lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1.2, 16, 5] }} />
            <LineLayer sourceLayerID="official" id="dr-official"
              style={{ ...line, lineColor: ['match', ['get', 'cls'], 'all', C.allMachines, 'atv', C.atvWidth, C.motoOnly], lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1.6, 16, 6] }} />
          </VectorSource>
          <ShapeSource id="dr-route" shape={shape}>
            <LineLayer id="dr-casing" filter={['==', ['geometry-type'], 'LineString']} style={{ ...line, lineColor: '#000', lineOpacity: 0.55, lineWidth: 9 }} />
            <LineLayer id="dr-line" filter={['==', ['geometry-type'], 'LineString']} style={{ ...line, lineColor: '#ffffff', lineWidth: 5 }} />
            <CircleLayer id="dr-pts" filter={['==', ['geometry-type'], 'Point']}
              style={{ circleRadius: ['case', ['==', ['get', 'end'], 1], 8, 5], circleColor: C.accent, circleStrokeColor: '#fff', circleStrokeWidth: 2 }} />
          </ShapeSource>
        </MapView>
        <View style={[s.top, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={onClose} accessibilityRole="button" style={s.topBtn}><Text style={s.topText}>{t('cancel')}</Text></Pressable>
          <View style={{ alignItems: 'center', flex: 1 }}>
            <Text style={s.big}>{fmtDist(metres)}</Text>
            <Text style={s.dim}>↑ {climb == null ? '–' : fmtClimb(climb)}</Text>
          </View>
          <Pressable onPress={save} accessibilityRole="button" style={[s.topBtn, { backgroundColor: C.accent }]}><Text style={[s.topText, { color: C.onAccent }]}>{t('save')}</Text></Pressable>
        </View>
        <View style={[s.bottom, { paddingBottom: insets.bottom + 12 }]}>
          {snaps.length === 0 ? <Text style={[s.dim, { textAlign: 'center' }]}>{t('drawHint')}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable onPress={() => setSnaps((x) => x.slice(0, -1))} disabled={!snaps.length} accessibilityRole="button" style={[s.btn, !snaps.length && { opacity: 0.4 }]}><Text style={s.topText}>↶ {t('undo')}</Text></Pressable>
            <Pressable onPress={() => setSnaps([])} disabled={!snaps.length} accessibilityRole="button" style={[s.btn, !snaps.length && { opacity: 0.4 }]}><Text style={s.topText}>{t('clearAll')}</Text></Pressable>
            <Pressable onPress={() => setFollow(!follow)} accessibilityRole="switch" accessibilityState={{ checked: follow }} style={[s.btn, follow && { borderColor: C.accent, backgroundColor: 'rgba(255,122,26,0.25)' }]}>
              <Text style={s.topText}>{follow ? '✓ ' : ''}{t('followTrails')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 10, backgroundColor: 'rgba(18,21,24,0.85)' },
  topBtn: { height: 40, paddingHorizontal: 14, borderRadius: 12, backgroundColor: C.panel2, justifyContent: 'center' },
  topText: { color: C.text, fontSize: 15, fontWeight: '700' },
  big: { color: '#fff', fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  dim: { color: C.dim, fontSize: 14 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 10, paddingHorizontal: 12, paddingTop: 12, backgroundColor: 'rgba(18,21,24,0.85)' },
  btn: { flex: 1, height: 48, borderRadius: 12, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' },
});

export default DrawRoute;
