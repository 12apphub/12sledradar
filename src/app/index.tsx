import Mapbox, { Camera, CircleLayer, HeatmapLayer, SymbolLayer, UserTrackingMode, LineLayer, LocationPuck, MapView, RasterDemSource, ShapeSource, Terrain, VectorSource } from '@rnmapbox/maps';
import { BlurView } from 'expo-blur';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import React, { type ComponentProps, useSyncExternalStore, useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fmtDist, fmtTime } from '@/lib/format';
import { ago, t } from '@/lib/i18n';
import { group, metresBetween } from '@/lib/group';
import { type Bbox, KINDS, KIND_COLOR, KIND_ICON, type Kind, type Report, fetchHeat, fetchReports, flush, onReportsChange, sendReport, shareRide } from '@/lib/riders';
import { recorder } from '@/lib/recorder';
import * as Haptics from 'expo-haptics';
import { nav } from '@/lib/nav';
import { TRAIL_TILES, TRAIL_MIN_ZOOM, TRAIL_MAX_ZOOM, onOfflineChange } from '@/lib/trails';
import { offlineTrails } from '@/lib/offline';
import { settings } from '@/lib/settings';
import { listRides, type Ride } from '@/lib/rides';
import { router } from 'expo-router';
import { C, type Mode } from '@/lib/theme';

const token: string = Constants.expoConfig?.extra?.mapboxToken ?? '';
if (token) Mapbox.setAccessToken(token);

type FilterExpression = NonNullable<ComponentProps<typeof LineLayer>['filter']>;

const REPORT_MIN_ZOOM = 9;
const STYLES = { terrain: 'mapbox://styles/mapbox/outdoors-v12', satellite: 'mapbox://styles/mapbox/satellite-streets-v12' };

const visible: Record<Mode, { moto: boolean; atv: boolean }> = {
  moto: { moto: true, atv: true },
  atv: { moto: false, atv: true },
  utv: { moto: false, atv: false },
};

type Pt = [number, number];
type TrailInfo = { cls: string; legal: string; hw?: string; name?: string; surface?: string; width?: string | number; tracktype?: string; smoothness?: string; src?: string; season?: string; forest?: string; limit?: string };

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>(settings.activeMachine()?.type ?? 'moto');
  // The active machine from the garage sets the map mode.
  const sset = useSyncExternalStore(settings.subscribe, settings.get);
  const activeType = sset.garage.find((m) => m.id === sset.active)?.type;
  useEffect(() => { if (activeType) setMode(activeType); }, [activeType]);
  const [style, setStyle] = useState<keyof typeof STYLES>('terrain');
  const [is3d, set3d] = useState(false);
  const [now, setNow] = useState(Date.now());
  const cam = useRef<Camera>(null);
  const rs = useSyncExternalStore(recorder.subscribe, recorder.get);
  const rec = rs.on;
  const ns = useSyncExternalStore(nav.subscribe, nav.get);
  const navOn = !!ns.route;
  const [picker, setPicker] = useState<Ride[] | null>(null);
  // Trails come as vector tiles from our own server (tiles.12apphub.com); downloaded areas are also kept on the phone.
  const [trailState, setTrailState] = useState<'zoom' | 'ok'>('ok');
  const [info, setInfo] = useState<TrailInfo | null>(null);
  const [offline, setOffline] = useState<GeoJSON.FeatureCollection | null>(null);
  useEffect(() => {
    const load = () => { offlineTrails().then(setOffline).catch(() => null); };
    load();
    return onOfflineChange(load);
  }, []);
  const onIdle = (st: { properties: { bounds: { ne: number[]; sw: number[] }; zoom: number } }) => {
    settings.set({ lastView: { sw: st.properties.bounds.sw, ne: st.properties.bounds.ne, zoom: st.properties.zoom } });
    const { sw, ne } = st.properties.bounds;
    setView({ b: [sw[0], sw[1], ne[0], ne[1]], zoom: st.properties.zoom });
    setTrailState(st.properties.zoom < TRAIL_MIN_ZOOM ? 'zoom' : 'ok');
  };
  const pickTrail = (e: { features: GeoJSON.Feature[] }) => { const f = e.features[0]; if (f?.properties) { setRepInfo(null); setInfo(f.properties as TrailInfo); } };

  // Rider reports and the "where riders go" heatmap for the area on screen.
  const [view, setView] = useState<{ b: Bbox; zoom: number } | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [repInfo, setRepInfo] = useState<Report | null>(null);
  const [heatOn, setHeatOn] = useState(false);
  const [heat, setHeat] = useState<GeoJSON.FeatureCollection | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [thanks, setThanks] = useState<string | null>(null);
  useEffect(() => { if (!thanks) return; const id = setTimeout(() => setThanks(null), 4000); return () => clearTimeout(id); }, [thanks]);
  const [repTick, setRepTick] = useState(0);
  useEffect(() => onReportsChange(() => setRepTick((x) => x + 1)), []);
  useEffect(() => { flush().catch(() => null); }, []);
  const near = view && view.zoom >= REPORT_MIN_ZOOM && view.b[2] - view.b[0] <= 3 && view.b[3] - view.b[1] <= 3;
  useEffect(() => {
    if (!near || !view) { setReports([]); return; }
    let live = true;
    fetchReports(view.b).then((r) => { if (live) setReports(r); }).catch(() => null);
    return () => { live = false; };
  }, [view, near, repTick]);
  useEffect(() => {
    if (!heatOn || !near || !view) { setHeat(null); return; }
    let live = true;
    fetchHeat(view.b).then((h) => { if (live) setHeat(h); }).catch(() => null);
    return () => { live = false; };
  }, [view, near, heatOn]);
  const reportShape = React.useMemo<GeoJSON.FeatureCollection>(() => ({ type: 'FeatureCollection', features: reports.map((r) => ({
    type: 'Feature', id: r.id, properties: { ...r, color: KIND_COLOR[r.kind] }, geometry: { type: 'Point', coordinates: [r.lon, r.lat] } })) }), [reports]);
  const pickReport = (e: { features: GeoJSON.Feature[] }) => { const f = e.features[0]; if (f?.properties) { setInfo(null); setRepInfo(f.properties as Report); } };

  // Group ride: friends on the map; an SOS from any of them raises an alarm here.
  const gs = useSyncExternalStore(group.subscribe, group.get);
  useEffect(() => {
    group.onSos((m) => Alert.alert(`🆘 ${t('sosAlertTitle')}`, `${m.name} ${t('sosNeeds')}`), t('sosNeeds'));
    group.start();
  }, []);
  const friends = React.useMemo<GeoJSON.FeatureCollection>(() => ({ type: 'FeatureCollection', features: (gs.session ? gs.members : [])
    .filter((m) => !m.me && m.lat != null && m.lon != null)
    .map((m) => ({ type: 'Feature', id: m.mid, properties: { name: m.name, sos: m.sos ? 1 : 0 }, geometry: { type: 'Point', coordinates: [m.lon!, m.lat!] } })) }), [gs.members]);
  const sosFriend = gs.session ? gs.members.find((m) => m.sos && !m.me) : undefined;
  const meNow = rs.points.at(-1);

  const report = async (kind: Kind) => {
    setReportOpen(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => null);
    const last = recorder.get().points.at(-1);
    let pos: [number, number] | null = last && Date.now() - last[3] < 60000 ? [last[1], last[0]] : null;
    if (!pos) {
      try {
        const p = (await Location.getLastKnownPositionAsync({ maxAge: 120000 })) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
        if (p) pos = [p.coords.latitude, p.coords.longitude];
      } catch { /* no position */ }
    }
    if (!pos) { Alert.alert(t('report'), t('noFix')); return; }
    setThanks(t('reportSent'));
    await sendReport(pos[0], pos[1], kind, mode);
  };
  const track = React.useMemo(() => rs.points.map((p) => [p[0], p[1]] as Pt), [rs]);
  const metres = rs.metres;

  useEffect(() => {
    Location.requestForegroundPermissionsAsync().then(() => recorder.resumeIfNeeded());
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
    if (ride.stats.metres < 1000) return;
    if (settings.get().shareRides === null) {
      Alert.alert(t('shareAskTitle'), t('shareAskText'), [
        { text: t('shareNo'), style: 'cancel', onPress: () => settings.set({ shareRides: false }) },
        { text: t('shareYes'), onPress: () => { settings.set({ shareRides: true }); shareRide(ride).catch(() => null); } },
      ]);
    } else shareRide(ride).catch(() => null);
  };

  // Native tab bar floats over the map: keep our buttons above it.
  const bottomGap = insets.bottom + 66;
  const v = visible[mode];
  const op = (on: boolean) => (on ? 1 : 0.15);
  const line = { lineCap: 'round' as const, lineJoin: 'round' as const };

  return (
    <View style={s.root}>
      {token ? (
        <MapView style={StyleSheet.absoluteFill} styleURL={STYLES[style]} scaleBarEnabled={false} compassEnabled compassPosition={{ top: insets.top + 120, right: 16 }}
          onMapIdle={onIdle} onPress={() => { setInfo(null); setRepInfo(null); }}>
          <Camera ref={cam} followUserLocation followUserMode={navOn ? UserTrackingMode.FollowWithCourse : UserTrackingMode.Follow}
            followZoomLevel={navOn ? 16 : 13} followPitch={navOn ? 45 : is3d ? 60 : 0} pitch={is3d ? 60 : 0} animationDuration={600} />
          <LocationPuck puckBearingEnabled pulsing={{ isEnabled: true, color: C.accent }} />
          <RasterDemSource id="dem" url="mapbox://mapbox.mapbox-terrain-dem-v1" tileSize={514} maxZoomLevel={14}>
            <Terrain style={{ exaggeration: is3d ? 1.4 : 0 }} />
          </RasterDemSource>
          {heatOn && heat?.features.length ? (
            <ShapeSource id="heat" shape={heat}>
              <HeatmapLayer id="heat-layer" style={{
                heatmapWeight: ['interpolate', ['linear'], ['get', 'n'], 1, 0.35, 10, 1],
                heatmapIntensity: ['interpolate', ['linear'], ['zoom'], 9, 0.8, 15, 2],
                heatmapRadius: ['interpolate', ['linear'], ['zoom'], 9, 3, 13, 10, 16, 26],
                heatmapOpacity: 0.85,
                heatmapColor: ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.2, 'rgba(255,122,26,0.35)', 0.5, '#FF7A1A', 0.8, '#FFC83D', 1, '#FFFFFF'],
              }} />
            </ShapeSource>
          ) : null}
          <VectorSource id="trails" tileUrlTemplates={[TRAIL_TILES]} minZoomLevel={TRAIL_MIN_ZOOM} maxZoomLevel={TRAIL_MAX_ZOOM} hitbox={{ width: 24, height: 24 }}
            onPress={pickTrail}>
            <LineLayer sourceLayerID="trails" id="tr-closed" filter={['==', ['get', 'cls'], 'closed'] as FilterExpression}
              style={{ ...line, lineColor: C.red, lineOpacity: 0.85, lineDasharray: [1, 1.5], lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1, 16, 3.5] }} />
            <LineLayer sourceLayerID="trails" id="tr-all" filter={['==', ['get', 'cls'], 'all'] as FilterExpression}
              style={{ ...line, lineColor: C.allMachines, lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1.5, 16, 6] }} />
            <LineLayer sourceLayerID="trails" id="tr-atv-yes" filter={['all', ['==', ['get', 'cls'], 'atv'], ['==', ['get', 'legal'], 'yes']] as FilterExpression}
              style={{ ...line, lineColor: C.atvWidth, lineOpacity: op(v.atv), lineDasharray: v.atv ? [1, 0] : [2, 1.5], lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1.2, 16, 5] }} />
            <LineLayer sourceLayerID="trails" id="tr-atv-unknown" filter={['all', ['==', ['get', 'cls'], 'atv'], ['==', ['get', 'legal'], 'unknown']] as FilterExpression}
              style={{ ...line, lineColor: C.atvWidth, lineOpacity: op(v.atv), lineDasharray: [2, 1.5], lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1.2, 16, 5] }} />
            <LineLayer sourceLayerID="trails" id="tr-moto-yes" filter={['all', ['==', ['get', 'cls'], 'moto'], ['==', ['get', 'legal'], 'yes']] as FilterExpression}
              style={{ ...line, lineColor: C.motoOnly, lineOpacity: op(v.moto), lineDasharray: v.moto ? [1, 0] : [2, 1.5], lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1, 16, 4] }} />
            <LineLayer sourceLayerID="trails" id="tr-moto-unknown" filter={['all', ['==', ['get', 'cls'], 'moto'], ['==', ['get', 'legal'], 'unknown']] as FilterExpression}
              style={{ ...line, lineColor: C.motoOnly, lineOpacity: op(v.moto), lineDasharray: [2, 1.5], lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1, 16, 4] }} />
            {/* Official routes (US Forest Service MVUM, BLM): legal by law, drawn on top with a light edge. */}
            <LineLayer sourceLayerID="official" id="of-edge"
              style={{ ...line, lineColor: '#ffffff', lineOpacity: 0.9, lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 3, 16, 9] }} />
            <LineLayer sourceLayerID="official" id="of-all" filter={['==', ['get', 'cls'], 'all'] as FilterExpression}
              style={{ ...line, lineColor: C.allMachines, lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1.8, 16, 6] }} />
            <LineLayer sourceLayerID="official" id="of-atv" filter={['==', ['get', 'cls'], 'atv'] as FilterExpression}
              style={{ ...line, lineColor: C.atvWidth, lineOpacity: op(v.atv), lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1.6, 16, 5] }} />
            <LineLayer sourceLayerID="official" id="of-moto" filter={['==', ['get', 'cls'], 'moto'] as FilterExpression}
              style={{ ...line, lineColor: C.motoOnly, lineOpacity: op(v.moto), lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1.4, 16, 4] }} />
          </VectorSource>
          {offline?.features.length ? (
            <ShapeSource id="trails-offline" shape={offline} hitbox={{ width: 24, height: 24 }} onPress={pickTrail}>
            <LineLayer id="off-closed" filter={['==', ['get', 'cls'], 'closed'] as FilterExpression}
              style={{ ...line, lineColor: C.red, lineOpacity: 0.85, lineDasharray: [1, 1.5], lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1, 16, 3.5] }} />
            <LineLayer id="off-all" filter={['==', ['get', 'cls'], 'all'] as FilterExpression}
              style={{ ...line, lineColor: C.allMachines, lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1.5, 16, 6] }} />
            <LineLayer id="off-atv-yes" filter={['all', ['==', ['get', 'cls'], 'atv'], ['==', ['get', 'legal'], 'yes']] as FilterExpression}
              style={{ ...line, lineColor: C.atvWidth, lineOpacity: op(v.atv), lineDasharray: v.atv ? [1, 0] : [2, 1.5], lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1.2, 16, 5] }} />
            <LineLayer id="off-atv-unknown" filter={['all', ['==', ['get', 'cls'], 'atv'], ['==', ['get', 'legal'], 'unknown']] as FilterExpression}
              style={{ ...line, lineColor: C.atvWidth, lineOpacity: op(v.atv), lineDasharray: [2, 1.5], lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1.2, 16, 5] }} />
            <LineLayer id="off-moto-yes" filter={['all', ['==', ['get', 'cls'], 'moto'], ['==', ['get', 'legal'], 'yes']] as FilterExpression}
              style={{ ...line, lineColor: C.motoOnly, lineOpacity: op(v.moto), lineDasharray: v.moto ? [1, 0] : [2, 1.5], lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1, 16, 4] }} />
            <LineLayer id="off-moto-unknown" filter={['all', ['==', ['get', 'cls'], 'moto'], ['==', ['get', 'legal'], 'unknown']] as FilterExpression}
              style={{ ...line, lineColor: C.motoOnly, lineOpacity: op(v.moto), lineDasharray: [2, 1.5], lineWidth: ['interpolate', ['linear'], ['zoom'], 9, 1, 16, 4] }} />
            </ShapeSource>
          ) : null}
          {ns.line.length > 1 ? (
            <ShapeSource id="nav" shape={{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: ns.line } }}>
              <LineLayer id="nav-casing" style={{ ...line, lineColor: '#000', lineOpacity: 0.55, lineWidth: 10 }} />
              <LineLayer id="nav-line" style={{ ...line, lineColor: C.accent, lineWidth: 6 }} />
            </ShapeSource>
          ) : null}
          {track.length > 1 ? (
            <ShapeSource id="rec" shape={{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: track } }}>
              <LineLayer id="rec-line" style={{ ...line, lineColor: '#ffffff', lineWidth: 5 }} />
            </ShapeSource>
          ) : null}
          {friends.features.length ? (
            <ShapeSource id="friends" shape={friends}>
              <CircleLayer id="fr-dot" style={{ circleRadius: ['case', ['==', ['get', 'sos'], 1], 12, 8], circleColor: ['case', ['==', ['get', 'sos'], 1], C.red, '#ffffff'],
                circleStrokeColor: ['case', ['==', ['get', 'sos'], 1], '#ffffff', C.accent], circleStrokeWidth: 4 }} />
              <SymbolLayer id="fr-name" style={{ textField: ['get', 'name'], textSize: 13, textOffset: [0, 1.6], textAnchor: 'top', textColor: '#ffffff',
                textHaloColor: '#000000', textHaloWidth: 1.5, textAllowOverlap: true, textIgnorePlacement: true }} />
            </ShapeSource>
          ) : null}
          {reports.length ? (
            <ShapeSource id="reports" shape={reportShape} hitbox={{ width: 30, height: 30 }} onPress={pickReport}>
              <CircleLayer id="rep-dot" style={{ circleRadius: ['interpolate', ['linear'], ['zoom'], 9, 5, 15, 10], circleColor: ['get', 'color'], circleStrokeColor: '#ffffff', circleStrokeWidth: 2.5 }} />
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
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row} style={{ marginHorizontal: -16 }}>
          <View style={{ width: 8 }} />
          <Chip label={t('terrain')} on={style === 'terrain'} onPress={() => setStyle('terrain')} />
          <Chip label={t('satellite')} on={style === 'satellite'} onPress={() => setStyle('satellite')} />
          <Chip label={t('view3d')} on={is3d} onPress={() => set3d(!is3d)} />
          <Chip label={t('heat')} on={heatOn} onPress={() => setHeatOn(!heatOn)} />
          <View style={{ width: 8 }} />
        </ScrollView>
        {sosFriend ? (
          <Pressable onPress={() => router.push('/group')} accessibilityRole="button">
            <Glass style={[s.navBox, { borderColor: C.red }]} tint="rgba(229,50,45,0.75)">
              <Text style={s.navBig} numberOfLines={1}>🆘 {sosFriend.name} {t('sosNeeds')}</Text>
              {meNow && sosFriend.lat != null && sosFriend.lon != null ? (
                <Text style={s.subText}>{fmtDist(metresBetween([meNow[1], meNow[0]], [sosFriend.lat, sosFriend.lon]))} {t('away')}</Text>
              ) : null}
            </Glass>
          </Pressable>
        ) : null}
        {navOn ? (
          <Glass style={[s.navBox, ns.off && { borderColor: C.red }, ns.arrived && { borderColor: '#4CD964' }]}
            tint={ns.off ? 'rgba(229,50,45,0.55)' : ns.arrived ? 'rgba(40,160,70,0.55)' : 'rgba(18,21,24,0.45)'}>
            <Text style={s.navBig}>
              {ns.arrived ? `✓ ${t('arrived')}` : ns.off && ns.p ? `${t('offRoute')} · ${fmtDist(ns.p.offM)}`
                : ns.p ? `${fmtDist(ns.p.leftM)} ${t('left')} · ${Math.round((100 * ns.p.doneM) / Math.max(1, ns.p.totalM))}%` : '…'}
            </Text>
            <Text style={s.subText} numberOfLines={1}>{ns.route?.name}</Text>
          </Glass>
        ) : null}
      </View>

      <View style={[s.legend, { bottom: bottomGap + 76, opacity: savedMsg ? 0 : 1 }]}>
        <Legend color={C.motoOnly} label={t('motoOnly')} on={v.moto} />
        <Legend color={C.atvWidth} label={t('atvWidth')} on={v.atv} />
        <Legend color={C.allMachines} label={t('allMachines')} on />
        <Legend color={C.red} label={t('closedMotor')} on />
        {heatOn ? <Glass style={s.leg}><View style={{ width: 14, height: 4, borderRadius: 2, backgroundColor: '#FFC83D' }} /><Text style={s.legText}>{t('heatHint')}</Text></Glass> : null}
        {trailState !== 'ok' ? <Glass style={s.leg}><Text style={s.legText}>{t('zoomIn')}</Text></Glass> : null}
      </View>

      {info ? (
        <Pressable onPress={() => setInfo(null)} style={[s.toastWrap, { bottom: bottomGap + 70 }]} accessibilityRole="button">
          <Glass style={s.toast} tint="rgba(18,21,24,0.6)">
            <Text style={s.bigText} numberOfLines={1}>{info.name || (info.hw ? t(('hw_' + info.hw) as never) : '') || info.hw || t('officialRoute')}</Text>
            <Text style={[s.subText, { color: info.cls === 'closed' ? C.red : info.cls === 'all' ? C.allMachines : info.cls === 'atv' ? C.atvWidth : C.motoOnly }]}>
              {info.cls === 'closed' ? t('closedMotor') : info.cls === 'all' ? t('allMachines') : info.cls === 'atv' ? t('atvWidth') : t('motoOnly')}
              {info.legal === 'unknown' ? ` · ${t('checkRules')}` : ''}
            </Text>
            <Text style={s.subText}>{[info.src === 'usfs' && t('officialUsfs'), info.src === 'blm' && t('officialBlm'), info.src === 'vic' && t('officialVic'), info.src === 'nz' && t('officialNz'), info.src === 'on' && t('officialOn'), info.season === 'seasonal' ? t('seasonalLimits') : info.season && `${t('openDates')}: ${info.season}`, info.limit, info.forest, info.surface && `${t('surface')}: ${info.surface}`, info.width != null && info.width !== '' && `${t('width')}: ${info.width} m`, info.tracktype].filter(Boolean).join(' · ')}</Text>
          </Glass>
        </Pressable>
      ) : null}
      {repInfo ? (
        <Pressable onPress={() => setRepInfo(null)} style={[s.toastWrap, { bottom: bottomGap + 70 }]} accessibilityRole="button">
          <Glass style={s.toast} tint="rgba(18,21,24,0.6)">
            <Text style={s.bigText} numberOfLines={1}>{KIND_ICON[repInfo.kind]} {t(`k_${repInfo.kind}`)}</Text>
            <Text style={s.subText}>{ago(repInfo.ts)} · {t(repInfo.mode)}</Text>
          </Glass>
        </Pressable>
      ) : null}
      {thanks ? (
        <View style={[s.toastWrap, { bottom: bottomGap + 70 }]} pointerEvents="none">
          <Glass style={s.toast} tint="rgba(40,160,70,0.55)"><Text style={s.bigText}>✓ {thanks}</Text></Glass>
        </View>
      ) : null}
      {!savedMsg && !info && !repInfo && !thanks ? (
        <Pressable onPress={() => setReportOpen(true)} style={[s.repBtnWrap, { bottom: bottomGap + 76 }]} accessibilityRole="button" accessibilityLabel={t('report')}>
          <Glass style={s.repBtn} tint="rgba(18,21,24,0.45)">
            <Text style={{ fontSize: 22 }}>⚠️</Text>
            <Text style={s.repText}>{t('report')}</Text>
          </Glass>
        </Pressable>
      ) : null}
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
        <Pressable onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => null); if (navOn) nav.stop(); else setPicker(listRides()); }}
          style={({ pressed }) => ({ flex: 1.3, opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })} accessibilityRole="button">
          <Glass style={[s.big, { borderColor: C.accent }]} tint={navOn ? 'rgba(18,21,24,0.45)' : 'rgba(255,122,26,0.42)'}>
            <Text style={s.bigText}>{navOn ? t('end') : t('navigate')}</Text>
          </Glass>
        </Pressable>
      </View>
      <Modal visible={!!picker} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPicker(null)}>
        <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
          <Text style={s.pickTitle}>{t('pickRoute')}</Text>
          {picker && picker.length === 0 ? <Text style={s.pickDim}>{t('noRides')}</Text> : null}
          {(picker ?? []).filter((r) => r.points.length > 1).map((r) => (
            <Pressable key={r.id} accessibilityRole="button" style={s.pickRow} onPress={() => { setPicker(null); nav.start(r); }}>
              <Text style={s.pickName} numberOfLines={1}>{r.name}</Text>
              <Text style={s.pickDim}>{t(r.mode)} · {fmtDist(r.stats.metres)} · {fmtTime(r.stats.seconds)}</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" style={[s.pickRow, { alignItems: 'center' }]} onPress={() => setPicker(null)}>
            <Text style={s.pickName}>{t('cancel')}</Text>
          </Pressable>
        </ScrollView>
      </Modal>
      <Modal visible={reportOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setReportOpen(false)}>
        <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 10 }}>
          <Text style={s.pickTitle}>{t('reportTitle')}</Text>
          <Text style={s.pickDim}>{t('reportHint')}</Text>
          {KINDS.map((k) => (
            <Pressable key={k} accessibilityRole="button" style={[s.pickRow, { flexDirection: 'row', alignItems: 'center', gap: 12 }]} onPress={() => { report(k).catch(() => null); }}>
              <Text style={{ fontSize: 26 }}>{KIND_ICON[k]}</Text>
              <Text style={s.pickName}>{t(`k_${k}`)}</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" style={[s.pickRow, { alignItems: 'center' }]} onPress={() => setReportOpen(false)}>
            <Text style={s.pickName}>{t('cancel')}</Text>
          </Pressable>
        </ScrollView>
      </Modal>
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
  navBox: { borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, gap: 2, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  navBig: { color: '#fff', fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'], textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 3 },
  pickTitle: { color: C.text, fontSize: 24, fontWeight: '800', marginTop: 8 },
  pickRow: { backgroundColor: C.panel, borderRadius: 16, padding: 16, gap: 4 },
  pickName: { color: C.text, fontSize: 17, fontWeight: '700' },
  pickDim: { color: C.dim, fontSize: 14 },
  toastWrap: { position: 'absolute', left: 16, right: 16 },
  toast: { borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, gap: 2, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  subText: { color: '#fff', fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'], textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 3 },
  dot: { width: 16, height: 16, backgroundColor: '#fff' },
  repBtnWrap: { position: 'absolute', right: 16 },
  repBtn: { width: 64, height: 64, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  repText: { color: '#fff', fontSize: 11, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 3 },
});
