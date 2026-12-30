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
  gTitle: 'Ride together', gIntro: 'Start a group ride and send the code to your friends. You see each other live on the map, and SOS alerts everyone who has the app open or is recording a ride. The group ends by itself 24 h after it was last used.',
  gName: 'Your name in the group', gNamePh: 'e.g. Kaloyan', gNeedName: 'Write your name first, so friends know who you are.', gStart: 'Start a group ride', gJoin: 'Join', gCodePh: 'Code from a friend',
  gCode: 'Group code', gInvite: 'Invite friends', gInviteMsg: 'Ride with me in 12 TrailRadar. Open Group and enter the code:', gRiders: 'Riders', gYou: 'you', gNoPos: 'no position yet', gLeave: 'Leave the group',
  gErrNogroup: 'No group with this code. Check the letters, or the group has ended.', gErrFull: 'This group is full (30 riders).', gErrNet: 'No internet. Try again when you have signal.', gEnded: 'The group has ended.', gOffline: 'No signal: positions update when you are back online.',
  sosHold: 'Hold for SOS', sosHint: 'Hold the button 2 seconds. Everyone in your group who has the app open or is recording gets an alarm with your position.', sosOn: 'SOS sent to your group', sosCancel: 'I am OK, cancel SOS', sosNeeds: 'needs help', sosCall: 'Call emergency', shareLoc: 'Send my location',
  sosAlone: 'You are not in a group. Call emergency or send your location to someone.', sosAlertTitle: 'SOS from your group', away: 'away',
  drawHint: 'Tap the map to add points. Points snap to trails and follow them.', undo: 'Undo', clearAll: 'Clear', planned: 'Planned route', planName: 'Name the route', planSaved: 'Route saved. Open it in Routes or press Navigate on the map.', planFew: 'Add at least two points.', followTrails: 'Follow trails',
  sharePic: 'Share picture',
  stOpen: 'Trails open', stLimited: 'Allowed with limits', stStrict: 'Mostly banned', otherCountries: 'Other countries', rulesNote: 'Short summary, not legal advice. Always follow signs, park rules and the landowner.', noRules: 'No summary for this country yet. Ride only where it is clearly allowed and ask the landowner.', source: 'Official source',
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
  gTitle: 'Карайте заедно', gIntro: 'Започни групово каране и изпрати кода на приятелите си. Виждате се на живо на картата, а SOS вдига тревога при всички, които са с отворено приложение или записват каране. Групата изчезва сама 24 ч след последното ползване.',
  gName: 'Името ти в групата', gNamePh: 'напр. Калоян', gNeedName: 'Първо напиши името си, за да знаят приятелите кой си.', gStart: 'Започни групово каране', gJoin: 'Влез', gCodePh: 'Код от приятел',
  gCode: 'Код на групата', gInvite: 'Покани приятели', gInviteMsg: 'Карай с мен в 12 TrailRadar. Отвори „Група“ и въведи кода:', gRiders: 'Карачи', gYou: 'ти', gNoPos: 'още няма позиция', gLeave: 'Излез от групата',
  gErrNogroup: 'Няма група с този код. Провери буквите или групата е приключила.', gErrFull: 'Групата е пълна (30 карачи).', gErrNet: 'Няма интернет. Опитай пак, когато има покритие.', gEnded: 'Групата приключи.', gOffline: 'Няма покритие: позициите ще се обновят, щом се появи.',
  sosHold: 'Задръж за SOS', sosHint: 'Задръж бутона 2 секунди. Всички в групата, които са с отворено приложение или записват, получават тревога с твоето място.', sosOn: 'SOS е изпратен на групата', sosCancel: 'Добре съм, спри SOS', sosNeeds: 'има нужда от помощ', sosCall: 'Обади се на спешния номер', shareLoc: 'Изпрати мястото си',
  sosAlone: 'Не си в група. Обади се на спешния номер или изпрати мястото си на някого.', sosAlertTitle: 'SOS от групата', away: 'от теб',
  drawHint: 'Докосвай картата, за да добавяш точки. Точките се залепват за пътеките и вървят по тях.', undo: 'Назад', clearAll: 'Изчисти', planned: 'Планиран маршрут', planName: 'Име на маршрута', planSaved: 'Маршрутът е запазен. Отвори го от „Маршрути“ или натисни „Навигирай“ на картата.', planFew: 'Добави поне две точки.', followTrails: 'По пътеките',
  sharePic: 'Сподели картинка',
  stOpen: 'Има отворени трасета', stLimited: 'Позволено с ограничения', stStrict: 'Почти навсякъде забранено', otherCountries: 'Други държави', rulesNote: 'Кратко обобщение, не е правен съвет. Винаги спазвай знаците, правилата на парка и собственика.', noRules: 'Още нямаме обобщение за тази държава. Карай само където е ясно позволено и питай собственика.', source: 'Официален източник',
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

// Emergency number for the phone's region (112 works on most mobile networks too).
export function emergencyNumber() {
  const region = (Intl.DateTimeFormat().resolvedOptions().locale.split('-')[1] ?? '').toUpperCase();
  return ['US', 'CA', 'MX', 'PR'].includes(region) ? '911' : region === 'AU' ? '000' : region === 'NZ' ? '111' : '112';
}
export const isBg = lang === 'bg';
