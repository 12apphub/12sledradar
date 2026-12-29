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
  closedMotor: 'Closed to motors', zoomIn: 'Zoom in to see trails', loadingTrails: 'Loading trails…', noTrails: 'No mapped trails here', checkRules: 'check local rules', surface: 'Surface', width: 'Width', officialRoute: 'Official route', officialUsfs: 'Official: US Forest Service', officialBlm: 'Official: Bureau of Land Management', officialVic: 'Official: Victorian Government (Vicmap)', officialNz: 'Official: NZ Outdoor Access Commission', officialOn: 'Official: Ontario Trail Network', seasonalLimits: 'Seasonal limits apply', openDates: 'Open',
  hw_track: 'Track', hw_path: 'Path', hw_bridleway: 'Bridleway', hw_footway: 'Footway', hw_cycleway: 'Cycleway',
  vGreat: 'Great day to ride', vOk: 'Good to ride', vMeh: 'Rideable, but tough', vNo: 'Better stay home', why: 'Why this score', next3: 'Next 3 days',
  rMud: 'Mud from recent rain', rRainNow: 'Rain in the next hours', rStorm: 'Thunderstorms expected', rCold: 'Cold', rHot: 'Hot', rWind: 'Strong gusts', rSnow: 'Snow', rGood: 'Dry trails and calm weather',
  wind: 'Wind', gusts: 'gusts', sunset: 'Sunset', noWeather: 'Could not load the weather. Check the internet.', retry: 'Tap to try again', weatherBy: 'Weather: Open-Meteo.com',
  myStats: 'My riding', ridesWord: 'rides', garageEmpty: 'Add your bike, ATV or UTV. The active machine sets the map mode.', addMachine: 'Add a machine', machineType: 'What kind of machine?', machineName: 'Name (e.g. KTM 300 EXC)', active: 'Active', garageHint: 'Tap to make active, hold to delete.',
  offlineHint: 'Saves the map and trails of the area you last looked at, for riding without signal.', downloadArea: 'Download the area on the map', downloading: 'Downloading', openMapFirst: 'Open the map and move to the area you want first.', dlFailed: 'Download failed. Try again with internet.', packHint: 'Hold an area to delete it.',
  units: 'Units', auto: 'Auto',
  gpxBad: 'This file has no track or route in it.',
  report: 'Report', reportTitle: 'How is the trail here?', reportHint: 'Pinned at your location. Riders nearby see it for 14 days. No name is shown.',
  k_clear: 'Rode here today, all good', k_mud: 'Mud', k_tree: 'Fallen tree', k_water: 'Deep water / ford', k_closed: 'Closed / barrier', k_snow: 'Snow or ice', k_dust: 'Very dusty',
  reportSent: 'Thanks! Riders nearby will see it.', reportQueued: 'Saved. It goes out when you have signal.', noFix: 'No GPS position yet. Wait a moment and try again.',
  heat: 'Where riders go', heatHint: 'Brighter = more riders', agoMin: 'min ago', agoH: 'h ago', agoD: 'd ago',
  shareAskTitle: 'Add your rides to the riding map?', shareAskText: 'Your ride adds anonymously to the map of where people really ride. Nothing within 500 m of where you start or stop (your home) and no car-speed parts are ever sent. You can change this in Me.',
  shareYes: 'Yes, add them', shareNo: 'No thanks', shareRides: 'Add my rides to the riding map', shareRidesHint: 'Anonymous: no name, no phone id, and nothing within 500 m of where a ride starts or ends.', on: 'On', off: 'Off',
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
  closedMotor: 'Забранено за моторни', zoomIn: 'Приближи, за да видиш пътеките', loadingTrails: 'Зареждам пътеките…', noTrails: 'Няма картирани пътеки тук', checkRules: 'провери местните правила', surface: 'Настилка', width: 'Ширина', officialRoute: 'Официален маршрут', officialUsfs: 'Официално: US Forest Service', officialBlm: 'Официално: Bureau of Land Management', officialVic: 'Официално: правителство на Виктория (Vicmap)', officialNz: 'Официално: Outdoor Access Commission, Нова Зеландия', officialOn: 'Официално: Ontario Trail Network, Канада', seasonalLimits: 'Има сезонни ограничения', openDates: 'Отворено',
  hw_track: 'Черен път', hw_path: 'Пътека', hw_bridleway: 'Конна пътека', hw_footway: 'Пешеходна пътека', hw_cycleway: 'Вело алея',
  vGreat: 'Чудесен ден за каране', vOk: 'Добре за каране', vMeh: 'Може, но ще е трудно', vNo: 'По-добре си остани вкъщи', why: 'Защо тази оценка', next3: 'Следващите 3 дни',
  rMud: 'Кал от скорошен дъжд', rRainNow: 'Дъжд в следващите часове', rStorm: 'Очакват се гръмотевични бури', rCold: 'Студено', rHot: 'Горещо', rWind: 'Силни пориви', rSnow: 'Сняг', rGood: 'Сухи пътеки и спокойно време',
  wind: 'Вятър', gusts: 'пориви', sunset: 'Залез', noWeather: 'Не успях да заредя времето. Провери интернета.', retry: 'Натисни, за да опиташ пак', weatherBy: 'Време: Open-Meteo.com',
  myStats: 'Моето каране', ridesWord: 'карания', garageEmpty: 'Добави мотора, ATV-то или UTV-то си. Активната машина задава режима на картата.', addMachine: 'Добави машина', machineType: 'Каква е машината?', machineName: 'Име (напр. KTM 300 EXC)', active: 'Активна', garageHint: 'Натисни, за да е активна. Задръж, за да я изтриеш.',
  offlineHint: 'Запазва картата и пътеките на района, който си гледал последно, за каране без покритие.', downloadArea: 'Свали района от картата', downloading: 'Свалям', openMapFirst: 'Първо отвори картата и отиди до района, който искаш.', dlFailed: 'Свалянето не успя. Опитай пак с интернет.', packHint: 'Задръж район, за да го изтриеш.',
  units: 'Мерни единици', auto: 'Авто',
  gpxBad: 'Този файл няма трак или маршрут.',
  report: 'Доклад', reportTitle: 'Как е пътеката тук?', reportHint: 'Отбелязва се там, където си. Карачите наоколо го виждат 14 дни. Име не се показва.',
  k_clear: 'Карах тук днес, всичко е наред', k_mud: 'Кал', k_tree: 'Паднало дърво', k_water: 'Дълбока вода / брод', k_closed: 'Затворено / бариера', k_snow: 'Сняг или лед', k_dust: 'Много прах',
  reportSent: 'Благодаря! Карачите наоколо ще го видят.', reportQueued: 'Запазено. Ще се изпрати, щом има покритие.', noFix: 'Още няма GPS позиция. Изчакай малко и опитай пак.',
  heat: 'Къде се кара', heatHint: 'По-ярко = повече карачи', agoMin: 'мин', agoH: 'ч', agoD: 'дни',
  shareAskTitle: 'Да добавям ли каранията ти към картата на карането?', shareAskText: 'Карането ти се добавя анонимно към картата къде реално се кара. Нищо в радиус 500 м от мястото, където тръгваш или спираш (домът ти), и нищо с скорост на кола не се изпраща. Можеш да го смениш от „Аз“.',
  shareYes: 'Да, добавяй', shareNo: 'Не, благодаря', shareRides: 'Добавяй каранията ми към картата', shareRidesHint: 'Анонимно: без име, без номер на телефона и нищо в радиус 500 м от началото и края на карането.', on: 'Вкл.', off: 'Изкл.',
  rename: 'Преименувай', del: 'Изтрий', share: 'Сподели GPX', close: 'Затвори', delAsk: 'Да изтрия ли този запис? Не може да се върне.', cancel: 'Отказ', save: 'Запази',
};
const lang = (Intl.DateTimeFormat().resolvedOptions().locale || 'en').slice(0, 2);
const dict: Record<Key, string> = lang === 'bg' ? bg : en;
export const t = (k: Key) => dict[k];

// "3 h ago" / "преди 3 ч"
export function ago(ts: number, now = Date.now()) {
  const m = Math.max(1, Math.round((now - ts) / 60000));
  const [n, k] = m < 60 ? [m, 'agoMin'] as const : m < 48 * 60 ? [Math.round(m / 60), 'agoH'] as const : [Math.round(m / 1440), 'agoD'] as const;
  return lang === 'bg' ? `преди ${n} ${t(k)}` : `${n} ${t(k)}`;
}
