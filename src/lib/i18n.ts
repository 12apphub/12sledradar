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
  noGps: 'Allow location access in Settings to record rides.', tooShort: 'Too short to save. Ride a bit further next time.',
  saved: 'Ride saved', openRide: 'Open in Routes', myRides: 'My rides', noRides: 'No rides yet. Press Record on the map and go ride.',
  distance: 'Distance', time: 'Time', moving: 'Moving', climb: 'Climb', maxSpeed: 'Max speed', avgSpeed: 'Avg speed',
  pickRoute: 'Choose a route to follow', end: 'End', left: 'left', offRoute: 'Off route', arrived: 'You have arrived', navThis: 'Navigate this route',
  rename: 'Rename', del: 'Delete', share: 'Share GPX', close: 'Close', delAsk: 'Delete this ride? This cannot be undone.', cancel: 'Cancel', save: 'Save',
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
  noGps: 'Разреши достъп до местоположението в Настройки, за да записваш.', tooShort: 'Записът е твърде кратък. Следващия път покарай малко повече.',
  saved: 'Записът е запазен', openRide: 'Отвори в Маршрути', myRides: 'Моите карания', noRides: 'Още нямаш записи. Натисни Запис на картата и карай.',
  distance: 'Разстояние', time: 'Време', moving: 'В движение', climb: 'Изкачване', maxSpeed: 'Макс. скорост', avgSpeed: 'Ср. скорост',
  pickRoute: 'Избери маршрут за следване', end: 'Край', left: 'остават', offRoute: 'Извън маршрута', arrived: 'Пристигна', navThis: 'Навигирай по този маршрут',
  rename: 'Преименувай', del: 'Изтрий', share: 'Сподели GPX', close: 'Затвори', delAsk: 'Да изтрия ли този запис? Не може да се върне.', cancel: 'Отказ', save: 'Запази',
};
const lang = (Intl.DateTimeFormat().resolvedOptions().locale || 'en').slice(0, 2);
const dict: Record<Key, string> = lang === 'bg' ? bg : en;
export const t = (k: Key) => dict[k];
