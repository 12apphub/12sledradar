// Tiny translation helper. English is the default; Bulgarian when the phone is set to Bulgarian.
// More languages come later (same 14 as 12 SledRadar).
const en = {
  map: 'Map', routes: 'Routes', today: 'Today', group: 'Group', me: 'Me',
  moto: 'Moto', atv: 'ATV', utv: 'UTV',
  record: 'Record', stop: 'Stop', navigate: 'Navigate',
  motoOnly: 'Motorbikes only', atvWidth: 'Up to ATV width', allMachines: 'All machines',
  terrain: 'Terrain', satellite: 'Satellite', view3d: '3D',
  noToken: 'Map key missing. The map will appear once the Mapbox key is added.',
  soon: 'Coming in the next build',
  drawRoute: 'Draw a route', importGpx: 'Import GPX',
  rideScore: 'Can I ride today?', laws: 'Off-road rules here',
  sos: 'SOS to the group', createRide: 'Start a group ride',
  garage: 'My garage', offline: 'Offline maps', pro: 'TrailRadar Pro',
};
type Key = keyof typeof en;
const bg: Record<Key, string> = {
  map: 'Карта', routes: 'Маршрути', today: 'Днес', group: 'Група', me: 'Аз',
  moto: 'Мотор', atv: 'ATV', utv: 'UTV',
  record: 'Запис', stop: 'Спри', navigate: 'Навигирай',
  motoOnly: 'Само мотори', atvWidth: 'До ширина ATV', allMachines: 'Всички машини',
  terrain: 'Терен', satellite: 'Сателит', view3d: '3D',
  noToken: 'Липсва ключът за картата. Картата ще се появи, щом се добави ключът от Mapbox.',
  soon: 'Идва в следващата версия',
  drawRoute: 'Начертай маршрут', importGpx: 'Внос на GPX',
  rideScore: 'Може ли да карам днес?', laws: 'Правила за офроуд тук',
  sos: 'SOS до групата', createRide: 'Започни групово каране',
  garage: 'Моят гараж', offline: 'Офлайн карти', pro: 'TrailRadar Pro',
};
const lang = (Intl.DateTimeFormat().resolvedOptions().locale || 'en').slice(0, 2);
const dict: Record<Key, string> = lang === 'bg' ? bg : en;
export const t = (k: Key) => dict[k];
