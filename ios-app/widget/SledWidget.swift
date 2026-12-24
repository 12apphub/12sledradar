// 12 SledRadar home-screen and lock-screen widget. The rider picks a spot (long-press → Edit widget).
// Shows the same 0–10 riding score as the app (same formula), snow, new snow, temperature, gusts, sunset,
// a 5-day outlook and how many riders reported from the spot in the last 48 h. Tapping opens the spot in the app.
// Data: Open-Meteo forecast + our own api.12apphub.com counts. No app data is shared, so no App Group is needed.
import WidgetKit
import SwiftUI
import AppIntents
import CoreLocation
import ImageIO
import UIKit

struct Spot: Codable { let id: String; let en: String; let bg: String; let lat: Double; let lon: Double; let c: String; let r: String; var cam: String? = nil; var ckm: Int? = nil }

enum Spots {
    static let all: [Spot] = {
        guard let u = Bundle.main.url(forResource: "spots", withExtension: "json"),
              let d = try? Data(contentsOf: u), let a = try? JSONDecoder().decode([Spot].self, from: d) else { return [] }
        return a
    }()
    static var isBG: Bool { L.lang == "bg" }
    static func name(_ s: Spot) -> String { isBG ? s.bg : s.en }
    static func short(_ s: Spot) -> String { name(s).components(separatedBy: " – ").first ?? name(s) }
}

// ---- words: 0 snow, 1 new 48 h, 2 hint, 3 gusts, 4 sunset, 5 rider reports, 6 best, 7 now, 8… surface kinds ----
enum L {
    static var lang: String {
        if let a = Shared.get()["lang"], table[a] != nil { return a }
        let c = Locale.current.language.languageCode?.identifier ?? "en"
        return c == "hr" || c == "bs" || c == "sh" ? "sr" : (c == "be" || c == "kk" ? "ru" : c)
    }
    static var locale: Locale { Locale(identifier: lang == "sr" ? "sr-Latn" : (lang == "no" ? "nb" : lang)) }
    static let table: [String: [String]] = [
        "en": ["Snow", "new 48 h", "Long-press → Edit widget → choose a spot", "gusts", "Sunset", "rider reports (48 h)", "Best", "now", "Deep powder", "Fresh soft snow", "Packed old snow", "Wet, heavy snow", "Icy / hard-packed", "Ice crust", "Wind-blown snow – wind slabs", "Not enough snow"],
        "bg": ["Сняг", "нов 48 ч", "Задръж → Редактирай уиджета → избери място", "пориви", "Залез", "сигнала от карачи (48 ч)", "Най-добре", "сега", "Дълбок пухкав сняг", "Пресен мек сняг", "Уплътнен стар сняг", "Мокър, тежък сняг", "Заледено / твърд фирн", "Ледена кора", "Навят сняг – ветрови плочи", "Недостатъчна покривка"],
        "de": ["Schnee", "neu 48 h", "Lange drücken → Widget bearbeiten → Ort wählen", "Böen", "Sonnenuntergang", "Fahrerberichte (48 h)", "Am besten", "jetzt", "Tiefer Pulverschnee", "Frischer weicher Schnee", "Gesetzter Altschnee", "Nasser, schwerer Schnee", "Vereist / hart", "Eiskruste", "Windverfrachtung – Triebschnee", "Zu wenig Schnee"],
        "fr": ["Neige", "fraîche 48 h", "Appui long → Modifier le widget → choisir un lieu", "rafales", "Coucher du soleil", "avis de pilotes (48 h)", "Meilleur", "maint.", "Poudreuse profonde", "Neige fraîche et souple", "Vieille neige tassée", "Neige mouillée et lourde", "Glacé / dur", "Croûte de glace", "Neige ventée – plaques", "Pas assez de neige"],
        "es": ["Nieve", "nueva 48 h", "Mantén pulsado → Editar widget → elige un lugar", "ráfagas", "Puesta de sol", "avisos de pilotos (48 h)", "Mejor", "ahora", "Nieve polvo profunda", "Nieve nueva blanda", "Nieve vieja compacta", "Nieve húmeda y pesada", "Helada / dura", "Costra de hielo", "Nieve venteada – placas de viento", "Poca nieve"],
        "sv": ["Snö", "ny 48 h", "Håll in → Redigera widget → välj plats", "byar", "Solnedgång", "förarrapporter (48 h)", "Bäst", "nu", "Djup puder", "Färsk mjuk snö", "Packad gammal snö", "Blöt, tung snö", "Isigt / hårt", "Isskare", "Vindpackad snö – flak", "För lite snö"],
        "nb": ["Snø", "ny 48 t", "Hold inne → Rediger widget → velg sted", "vindkast", "Solnedgang", "førerrapporter (48 t)", "Best", "nå", "Dyp puddersnø", "Fersk myk snø", "Pakket gammel snø", "Våt, tung snø", "Isete / hardt", "Isskare", "Vindtransportert snø – flak", "For lite snø"],
        "fi": ["Lumi", "uutta 48 h", "Paina pitkään → Muokkaa widgetiä → valitse paikka", "puuskat", "Auringonlasku", "kuljettajien raporttia (48 h)", "Paras", "nyt", "Syvä puuteri", "Tuoretta pehmeää lunta", "Tiivistynyt vanha lumi", "Märkää, raskasta lunta", "Jäinen / kova", "Jäinen kuori", "Tuulen kasaamaa lunta", "Liian vähän lunta"],
        "pl": ["Śnieg", "nowy 48 h", "Przytrzymaj → Edytuj widżet → wybierz miejsce", "porywy", "Zachód słońca", "zgłoszeń kierowców (48 h)", "Najlepiej", "teraz", "Głęboki puch", "Świeży miękki śnieg", "Ubity stary śnieg", "Mokry, ciężki śnieg", "Oblodzone / twarde", "Skorupa lodowa", "Śnieg nawiany – deski", "Za mało śniegu"],
        "ro": ["Zăpadă", "nouă 48 h", "Ține apăsat → Editează widgetul → alege locul", "rafale", "Apus", "rapoarte piloți (48 h)", "Cel mai bine", "acum", "Pudră adâncă", "Zăpadă proaspătă moale", "Zăpadă veche bătătorită", "Zăpadă udă și grea", "Înghețat / tare", "Crustă de gheață", "Zăpadă spulberată – plăci", "Zăpadă prea puțină"],
        "tr": ["Kar", "yeni 48 sa", "Basılı tut → Widget'ı düzenle → yer seç", "hamle", "Gün batımı", "sürücü bildirimi (48 sa)", "En iyi", "şimdi", "Derin toz kar", "Taze yumuşak kar", "Sıkışmış eski kar", "Islak, ağır kar", "Buzlu / sert", "Buz kabuğu", "Rüzgârla taşınmış kar – rüzgâr levhaları", "Kar yetersiz"],
        "sr": ["Sneg", "novo 48 h", "Zadrži → Izmeni vidžet → izaberi mesto", "udari", "Zalazak", "prijava vozača (48 h)", "Najbolje", "sada", "Dubok prah", "Svež mek sneg", "Utaban stari sneg", "Mokar, težak sneg", "Zaleđeno / tvrdo", "Ledena kora", "Nanosi vetra – vetrovne ploče", "Nedovoljno snega"],
        "ru": ["Снег", "новый 48 ч", "Удерживайте → Изменить виджет → выберите место", "порывы", "Закат", "отзывов райдеров (48 ч)", "Лучше всего", "сейчас", "Глубокая целина", "Свежий мягкий снег", "Укатанный старый снег", "Мокрый тяжёлый снег", "Обледенело / жёстко", "Ледяная корка", "Надувной снег – ветровые доски", "Мало снега"],
        "ja": ["積雪", "48時間の新雪", "長押し → ウィジェットを編集 → 場所を選択", "突風", "日没", "件のライダー報告（48時間）", "ベスト", "現在", "深いパウダー", "柔らかい新雪", "締まった古い雪", "湿った重い雪", "凍結・硬い雪", "アイスクラスト", "風で運ばれた雪 – ウインドスラブ", "雪が足りない"],
        "no": ["Snø", "ny 48 t", "Hold inne → Rediger widget → velg sted", "vindkast", "Solnedgang", "førerrapporter (48 t)", "Best", "nå", "Dyp puddersnø", "Fersk myk snø", "Pakket gammel snø", "Våt, tung snø", "Isete / hardt", "Isskare", "Vindtransportert snø – flak", "For lite snø"],
    ]
    static func t(_ i: Int) -> String { let a = table[lang] ?? table["en"]!; return i < a.count ? a[i] : table["en"]![i] }
    static let kinds = ["powder", "soft", "packed", "wet", "ice", "crust", "wind", "thin"]
    static func kind(_ k: String) -> String { t(8 + (kinds.firstIndex(of: k) ?? 2)) }
}

// ---- spot picker ----
struct SpotEntity: AppEntity {
    let id: String
    let name: String
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Spot"
    static var defaultQuery = SpotQuery()
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
    init(_ s: Spot) { id = s.id; name = Spots.name(s) }
}
struct SpotQuery: EntityStringQuery {
    func entities(for identifiers: [String]) async throws -> [SpotEntity] {
        Spots.all.filter { identifiers.contains($0.id) }.map(SpotEntity.init)
    }
    func entities(matching string: String) async throws -> [SpotEntity] {
        Spots.all.filter { Spots.name($0).localizedCaseInsensitiveContains(string) || $0.en.localizedCaseInsensitiveContains(string) }.map(SpotEntity.init)
    }
    func suggestedEntities() async throws -> [SpotEntity] {
        Spots.all.sorted { Spots.name($0) < Spots.name($1) }.map(SpotEntity.init)
    }
}
struct PickSpot: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Spot"
    static var description = IntentDescription("Snow and riding score for the spot you choose.")
    @Parameter(title: "Spot") var spot: SpotEntity?
}

// ---- the app's score, ported 1:1 from index.html (surface + score) ----
struct Hourly: Decodable {
    let time: [Double]; let snow_depth: [Double?]; let snowfall: [Double?]; let rain: [Double?]
    let temperature_2m: [Double?]; let wind_gusts_10m: [Double?]; let weather_code: [Int?]
}
struct Daily: Decodable { let time: [Double]; let sunrise: [Double]?; let sunset: [Double]?; let weather_code: [Int?]?; let wind_gusts_10m_max: [Double?]?; let snowfall_sum: [Double?]; let temperature_2m_max: [Double?]; let temperature_2m_min: [Double?] }
struct Forecast: Decodable { let utc_offset_seconds: Int; let hourly: Hourly; let daily: Daily }

struct Score { let v: Double; let kind: String; let depth: Double; let fresh48: Double }
func scoreAt(_ h: Hourly, _ i: Int) -> Score {
    func win(_ a: [Double?], _ b: Int) -> [Double] { a[max(0, i - b)...i].compactMap { $0 } }
    let depth = (h.snow_depth[i] ?? 0) * 100, T = h.temperature_2m[i] ?? 0
    let fresh48 = win(h.snowfall, 48).reduce(0, +), rain72 = win(h.rain, 72).reduce(0, +)
    let max72 = win(h.temperature_2m, 72).max() ?? T, min24 = win(h.temperature_2m, 24).min() ?? T, gust24 = win(h.wind_gusts_10m, 24).max() ?? 0
    var k = "packed", pts = 2.5
    if depth < 20 { k = "thin"; pts = 0 }
    else if rain72 > 2 && T < 0 { k = "crust"; pts = 0.5 }
    else if max72 > 1 && min24 < -2 && fresh48 < 5 { k = "ice"; pts = 1 }
    else if gust24 > 50 && fresh48 >= 5 { k = "wind"; pts = 1.5 }
    else if fresh48 >= 15 && T <= 0 { k = "powder"; pts = 3 }
    else if fresh48 >= 5 && T <= 1 { k = "soft"; pts = 3 }
    else if T > 1 { k = "wet"; pts = 1.5 }
    var p = depth < 20 ? 0 : min(4, (depth - 20) / 30 * 4); p += pts
    var w = 3.0; let g = h.wind_gusts_10m[i] ?? 0, wc = h.weather_code[i] ?? 0
    if g > 70 { w -= 2.5 } else if g > 50 { w -= 1.5 } else if g > 35 { w -= 0.6 }
    if wc == 45 || wc == 48 { w -= 1 }; if wc == 75 || wc == 86 { w -= 0.8 }; if [56, 57, 66, 67, 65, 82, 95, 96, 99].contains(wc) { w -= 1.5 }
    p += max(0, w); if depth < 20 { p = min(p, 2) }
    return Score(v: (p * 10).rounded() / 10, kind: k, depth: depth, fresh48: fresh48)
}

// ---- extra words: 0 next 24 h, 1 24 h change, 2 daylight left, 3 best time today, 4 updated, 5 no good window, 6 riders ----
enum X {
    static let table: [String: [String]] = [
        "en": ["next 24 h", "24 h change", "daylight left", "Best time today", "Updated", "No good window today", "Riders"],
        "bg": ["следв. 24 ч", "промяна 24 ч", "остава светло", "Най-добро време днес", "Обновено", "Днес няма добър прозорец", "Карачи"],
        "de": ["nächste 24 h", "Änderung 24 h", "Tageslicht übrig", "Beste Zeit heute", "Aktualisiert", "Heute kein gutes Zeitfenster", "Fahrer"],
        "fr": ["24 h à venir", "évol. 24 h", "jour restant", "Meilleur moment aujourd’hui", "Mis à jour", "Pas de bon créneau aujourd’hui", "Pilotes"],
        "es": ["próx. 24 h", "cambio 24 h", "luz restante", "Mejor hora hoy", "Actualizado", "Hoy no hay buena ventana", "Pilotos"],
        "sv": ["nästa 24 h", "ändring 24 h", "dagsljus kvar", "Bästa tid i dag", "Uppdaterad", "Inget bra fönster i dag", "Förare"],
        "nb": ["neste 24 t", "endring 24 t", "dagslys igjen", "Beste tid i dag", "Oppdatert", "Ikke noe godt vindu i dag", "Førere"],
        "no": ["neste 24 t", "endring 24 t", "dagslys igjen", "Beste tid i dag", "Oppdatert", "Ikke noe godt vindu i dag", "Førere"],
        "fi": ["seur. 24 h", "muutos 24 h", "valoisaa jäljellä", "Paras aika tänään", "Päivitetty", "Ei hyvää aikaa tänään", "Kuljettajat"],
        "pl": ["nast. 24 h", "zmiana 24 h", "zostało światła", "Najlepsza pora dziś", "Aktualizacja", "Dziś brak dobrego okna", "Kierowcy"],
        "ro": ["următ. 24 h", "schimbare 24 h", "lumină rămasă", "Cel mai bun moment azi", "Actualizat", "Azi nu e un moment bun", "Piloți"],
        "tr": ["sonraki 24 sa", "24 sa değişim", "kalan gün ışığı", "Bugün en iyi saat", "Güncellendi", "Bugün uygun zaman yok", "Sürücüler"],
        "sr": ["sledeća 24 h", "promena 24 h", "preostalo svetla", "Najbolje vreme danas", "Ažurirano", "Danas nema dobrog termina", "Vozači"],
        "ru": ["след. 24 ч", "изм. за 24 ч", "светло ещё", "Лучшее время сегодня", "Обновлено", "Сегодня нет хорошего окна", "Райдеры"],
        "ja": ["今後24時間", "24時間変化", "日没まで", "今日のベスト時間", "更新", "今日は良い時間帯なし", "ライダー"],
    ]
    static func t(_ i: Int) -> String { let a = table[L.lang] ?? table["en"]!; return i < a.count ? a[i] : table["en"]![i] }
}

// ---- spot when the rider has not picked one: nearest to the phone, else by the phone's country ----
enum AutoSpot {
    static func pick() -> Spot? {
        let m = CLLocationManager()
        if m.isAuthorizedForWidgetUpdates, let l = m.location {
            return Spots.all.min { a, b in
                l.distance(from: CLLocation(latitude: a.lat, longitude: a.lon)) < l.distance(from: CLLocation(latitude: b.lat, longitude: b.lon))
            }
        }
        let rc = Locale.current.region?.identifier ?? ""
        let balk = ["RS", "BA", "HR", "ME", "MK", "SI", "AL", "XK"]
        if rc == "US" { return Spots.all.first { $0.r == "us" } }
        if rc == "CA" { return Spots.all.first { $0.r == "ca" } }
        if balk.contains(rc) { return Spots.all.first { $0.c == "BALK" } }
        return Spots.all.first { $0.c == rc } ?? Spots.all.first { $0.c == "SE" } ?? Spots.all.first
    }
}

enum Wx {
    static func symbol(_ c: Int?) -> String {
        switch c ?? 0 {
        case 0: return "sun.max.fill"
        case 1, 2: return "cloud.sun.fill"
        case 3: return "cloud.fill"
        case 45, 48: return "cloud.fog.fill"
        case 51...57: return "cloud.drizzle.fill"
        case 61...67: return "cloud.rain.fill"
        case 71...77, 85, 86: return "cloud.snow.fill"
        case 80...82: return "cloud.heavyrain.fill"
        case 95...99: return "cloud.bolt.fill"
        default: return "cloud.fill"
        }
    }
    static let tagIcon: [String: String] = ["powder": "❄️", "packed": "🛷", "crust": "🧊", "wet": "💧", "deep": "📏", "drift": "🌬️", "thin": "🪨", "water": "🌊", "fog": "🌫️", "closed": "⛔"]
}

struct DayOut { let date: Date; let score: Double?; let snow: Double; let tmin: Double?; let tmax: Double?; let code: Int?; let gust: Double? }
struct HourOut { let date: Date; let score: Double; let temp: Double?; let code: Int?; let snow: Double }
struct Riders { var n = 0; var up = 0; var dn = 0; var tags = "" }
struct SnowEntry: TimelineEntry {
    let date: Date
    let spotID: String?
    var imp: Bool = false
    let name: String?
    let score: Score?
    let tempC: Double?
    let gusts: Double?
    let code: Int?
    let sunset: Date?
    let next24: Double?
    let change24: Double?
    let window: String?
    let windowToday: Bool
    let hours: [HourOut]
    let days: [DayOut]
    let rr: Riders
    static func empty(_ name: String?, _ id: String?) -> SnowEntry {
        SnowEntry(date: .now, spotID: id, name: name, score: nil, tempC: nil, gusts: nil, code: nil, sunset: nil, next24: nil, change24: nil,
                  window: nil, windowToday: true, hours: [], days: [], rr: Riders())
    }
}

struct Provider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> SnowEntry {
        let d = (0..<5).map { DayOut(date: Date().addingTimeInterval(Double($0) * 86400), score: [9.1, 8.4, 6.2, 7.5, 5.0][$0], snow: [12, 4, 0, 8, 1][$0], tmin: -12, tmax: -4, code: [73, 3, 0, 71, 2][$0], gust: 25) }
        let h = (0..<6).map { HourOut(date: Date().addingTimeInterval(Double($0) * 7200), score: [9.1, 9.0, 8.6, 8.2, 7.9, 7.5][$0], temp: -8, code: 71, snow: 0.4) }
        return SnowEntry(date: .now, spotID: nil, name: "Kiruna", score: Score(v: 9.1, kind: "powder", depth: 85, fresh48: 18), tempC: -8, gusts: 22, code: 71,
                         sunset: Date().addingTimeInterval(3 * 3600), next24: 6, change24: 9, window: "10:00–14:00", windowToday: true, hours: h, days: d,
                         rr: Riders(n: 7, up: 6, dn: 1, tags: "❄️📏"))
    }
    func spot(_ c: PickSpot) -> Spot? {
        if let id = c.spot?.id, let s = Spots.all.first(where: { $0.id == id }) { return s }
        if let id = Shared.get()["spot"], let s = Spots.all.first(where: { $0.id == id }) { return s }
        return AutoSpot.pick()
    }
    func snapshot(for c: PickSpot, in context: Context) async -> SnowEntry {
        guard let s = spot(c) else { return placeholder(in: context) }
        return await load(s)
    }
    func timeline(for c: PickSpot, in context: Context) async -> Timeline<SnowEntry> {
        guard let s = spot(c) else { return Timeline(entries: [SnowEntry.empty(nil, nil)], policy: .after(Date().addingTimeInterval(3600))) }
        return Timeline(entries: [await load(s)], policy: .after(Date().addingTimeInterval(60 * 60)))
    }
    func load(_ s: Spot) async -> SnowEntry {
        let u = URL(string: "https://api.open-meteo.com/v1/forecast?latitude=\(s.lat)&longitude=\(s.lon)&hourly=snow_depth,snowfall,rain,temperature_2m,wind_gusts_10m,weather_code&daily=sunrise,sunset,snowfall_sum,temperature_2m_max,temperature_2m_min,weather_code,wind_gusts_10m_max&past_days=3&forecast_days=6&timezone=auto&timeformat=unixtime")!
        async let rr = riders(s.id)
        guard let (d, _) = try? await URLSession.shared.data(from: u), let f = try? JSONDecoder().decode(Forecast.self, from: d), !f.hourly.time.isEmpty else {
            var em = SnowEntry.empty(Spots.name(s), s.id); em.imp = s.r == "us"; return em
        }
        F.imperial = s.r == "us"
        let h = f.hourly, now = Date().timeIntervalSince1970, off = Double(f.utc_offset_seconds), n = h.time.count
        let i = max(0, h.time.lastIndex { $0 <= now } ?? 0)
        let todayStart = floor((now + off) / 86400) * 86400 - off
        var days: [DayOut] = []
        for (k, t) in f.daily.time.enumerated() where t >= todayStart - 1 {
            let noon = t + 12 * 3600
            let j = h.time.firstIndex { abs($0 - noon) < 1800 }
            days.append(DayOut(date: Date(timeIntervalSince1970: t), score: j.map { scoreAt(h, $0).v }, snow: f.daily.snowfall_sum[k] ?? 0,
                               tmin: f.daily.temperature_2m_min[k], tmax: f.daily.temperature_2m_max[k],
                               code: f.daily.weather_code?[k] ?? nil, gust: f.daily.wind_gusts_10m_max?[k] ?? nil))
        }
        let sk = f.daily.time.firstIndex { $0 >= todayStart - 1 }
        let sunsetT = sk.flatMap { f.daily.sunset?[$0] }
        let sunset = sunsetT.map { Date(timeIntervalSince1970: $0) }
        // new snow in the next 24 h and snow depth change over the last 24 h
        let next24 = i + 1 < n ? h.snowfall[(i + 1)...min(n - 1, i + 24)].compactMap { $0 }.reduce(0, +) : 0
        let change24: Double? = i >= 24 ? (h.snow_depth[i] ?? 0) * 100 - (h.snow_depth[i - 24] ?? 0) * 100 : nil
        // best riding window in daylight: today, or tomorrow once the sun is down
        var window: String? = nil, today = true
        func best(_ dayIdx: Int) -> String? {
            guard dayIdx < f.daily.time.count, let rise = f.daily.sunrise?[dayIdx], let set = f.daily.sunset?[dayIdx] else { return nil }
            let idx = (0..<n).filter { h.time[$0] >= max(rise, now - 3600) && h.time[$0] <= set - 1800 }
            guard !idx.isEmpty else { return nil }
            let sc = idx.map { scoreAt(h, $0).v }
            guard let top = sc.max(), top >= 5 else { return "" }
            let thr = max(5, top - 0.7)
            var bs = 0, bl = 0, cs = 0, cl = 0
            for (k, v) in sc.enumerated() { if v >= thr { if cl == 0 { cs = k }; cl += 1; if cl > bl { bl = cl; bs = cs } } else { cl = 0 } }
            let a = Date(timeIntervalSince1970: h.time[idx[bs]]), b = Date(timeIntervalSince1970: h.time[idx[bs + bl - 1]] + 3600)
            return "\(F.timeF.string(from: a))–\(F.timeF.string(from: b))"
        }
        if let k = sk {
            if let st = sunsetT, now < st - 1800 { window = best(k) } else { window = best(k + 1); today = false }
        }
        var hours: [HourOut] = []
        var j = i
        while hours.count < 6 && j < n {
            hours.append(HourOut(date: Date(timeIntervalSince1970: h.time[j]), score: scoreAt(h, j).v, temp: h.temperature_2m[j], code: h.weather_code[j],
                                 snow: h.snowfall[j] ?? 0))
            j += 2
        }
        var out = SnowEntry(date: .now, spotID: s.id, name: Spots.name(s), score: scoreAt(h, i), tempC: h.temperature_2m[i], gusts: h.wind_gusts_10m[i],
                         code: h.weather_code[i], sunset: sunset, next24: next24, change24: change24, window: window, windowToday: today,
                         hours: hours, days: Array(days.prefix(5)), rr: await rr)
        out.imp = s.r == "us"
        return out
    }
    func riders(_ id: String) async -> Riders {
        guard let u = URL(string: "https://api.12apphub.com/api/rr?spots=\(id)"), let (d, _) = try? await URLSession.shared.data(from: u),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let tot = o["totals"] as? [String: Any],
              let t = tot[id] as? [String: Any] else { return Riders() }
        var r = Riders()
        r.n = (t["n"] as? Int) ?? 0; r.up = (t["up"] as? Int) ?? 0; r.dn = (t["dn"] as? Int) ?? 0
        if let tags = t["tags"] as? [String: Int] {
            r.tags = tags.sorted { $0.value > $1.value }.prefix(3).compactMap { Wx.tagIcon[$0.key] }.joined()
        }
        return r
    }
}
// ---- formatting ----
enum F {
    static var imperial = false
    static func len(_ cm: Double?) -> String { guard let cm else { return "–" }; return imperial ? "\(Int((cm / 2.54).rounded())) in" : "\(Int(cm.rounded())) cm" }
    static func temp(_ c: Double?) -> String { guard let c else { return "–" }; return imperial ? "\(Int((c * 9 / 5 + 32).rounded()))°" : "\(Int(c.rounded()))°" }
    static func speed(_ k: Double?) -> String { guard let k else { return "–" }; return imperial ? "\(Int((k / 1.609).rounded())) mph" : "\(Int(k.rounded())) km/h" }
    static func one(_ v: Double) -> String { String(format: "%.1f", v) }
    static func color(_ v: Double?) -> Color {
        guard let v else { return .gray }
        return v >= 7 ? Color(red: 0.10, green: 0.54, blue: 0.29) : v >= 4.5 ? Color(red: 0.83, green: 0.60, blue: 0) : Color(red: 0.78, green: 0.16, blue: 0.16)
    }
    static func fg(_ v: Double?) -> Color { guard let v else { return .white }; return v >= 4.5 && v < 7 ? Color(red: 0.12, green: 0.09, blue: 0) : .white }
    static var dayF: DateFormatter { let f = DateFormatter(); f.locale = L.locale; f.setLocalizedDateFormatFromTemplate("EEE"); return f }
    static var timeF: DateFormatter { let f = DateFormatter(); f.locale = L.locale; f.timeStyle = .short; return f }
    static var hourF: DateFormatter { let f = DateFormatter(); f.locale = L.locale; f.setLocalizedDateFormatFromTemplate("j"); return f }
}

struct Ring: View {
    let v: Double?; let size: CGFloat
    var body: some View {
        ZStack {
            Circle().fill(F.color(v))
            VStack(spacing: -2) {
                Text(v.map(F.one) ?? "–").font(.system(size: size * 0.36, weight: .heavy)).foregroundStyle(F.fg(v))
                Text("/10").font(.system(size: size * 0.16, weight: .bold)).foregroundStyle(F.fg(v).opacity(0.8))
            }
        }.frame(width: size, height: size)
    }
}

struct WxIcon: View {
    let code: Int?; let size: CGFloat
    var body: some View { Image(systemName: Wx.symbol(code)).symbolRenderingMode(.multicolor).font(.system(size: size)) }
}

struct DayChip: View {
    let d: DayOut
    var body: some View {
        VStack(spacing: 2) {
            Text(F.dayF.string(from: d.date).capitalized).font(.system(size: 10, weight: .semibold)).foregroundStyle(.secondary)
            WxIcon(code: d.code, size: 13)
            Text(d.score.map(F.one) ?? "–").font(.system(size: 12, weight: .heavy)).foregroundStyle(F.fg(d.score))
                .frame(minWidth: 30).padding(.vertical, 2).background(RoundedRectangle(cornerRadius: 6).fill(F.color(d.score)))
            Text(d.snow >= 0.5 ? "+" + F.len(d.snow) : "\(F.temp(d.tmax))").font(.system(size: 9, weight: .semibold))
                .foregroundStyle(d.snow >= 0.5 ? Color.blue : Color.secondary).lineLimit(1).minimumScaleFactor(0.7)
        }.frame(maxWidth: .infinity)
    }
}

struct SnowView: View {
    let e: SnowEntry
    init(e: SnowEntry) { self.e = e; F.imperial = e.imp }
    @Environment(\.widgetFamily) var family
    var body: some View {
        if e.name == nil { hint } else {
            switch family {
            case .accessoryInline: Text("❄ \(e.score.map { F.one($0.v) } ?? "–") · \(F.len(e.score?.depth)) +\(F.len(e.score?.fresh48))")
            case .accessoryCircular: circular
            case .accessoryRectangular: rect
            case .systemMedium: medium
            case .systemLarge: large
            default: small
            }
        }
    }
    var hint: some View {
        VStack(alignment: .leading, spacing: 6) { Text("❄ 12 SledRadar").font(.caption).bold(); Text(L.t(2)).font(.caption).foregroundStyle(.secondary) }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
    var circular: some View {
        Gauge(value: min(10, e.score?.v ?? 0), in: 0...10) { Text("❄") } currentValueLabel: { Text(e.score.map { F.one($0.v) } ?? "–") }
            .gaugeStyle(.accessoryCircular)
    }
    var rect: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(e.name.map { $0.components(separatedBy: " – ").first ?? $0 } ?? "").font(.headline).lineLimit(1)
            Text("\(e.score.map { F.one($0.v) } ?? "–")/10 · \(L.kind(e.score?.kind ?? "packed"))").font(.caption).lineLimit(1)
            Text("\(F.len(e.score?.depth)) · +\(F.len(e.score?.fresh48)) · \(F.temp(e.tempC))\(e.rr.n > 0 ? " · 🛷\(e.rr.n)" : "")").font(.caption).lineLimit(1)
        }
    }
    var shortName: String { e.name.map { $0.components(separatedBy: " – ").first ?? $0 } ?? "" }
    var head: some View {
        HStack(spacing: 8) {
            Ring(v: e.score?.v, size: family == .systemSmall ? 40 : 48)
            VStack(alignment: .leading, spacing: 1) {
                Text(family == .systemSmall ? shortName : (e.name ?? "")).font(.subheadline).bold().lineLimit(family == .systemSmall ? 2 : 1).minimumScaleFactor(0.75)
                Text(L.kind(e.score?.kind ?? "packed")).font(.caption2).bold().foregroundStyle(F.color(e.score?.v)).lineLimit(1).minimumScaleFactor(0.7)
                if family != .systemSmall {
                    Text("\(X.t(4)) \(F.timeF.string(from: e.date))").font(.system(size: 9)).foregroundStyle(.secondary).lineLimit(1)
                }
            }
        }
    }
    var nowBox: some View {
        VStack(alignment: .trailing, spacing: 1) {
            HStack(spacing: 4) { WxIcon(code: e.code, size: family == .systemLarge ? 24 : 20); Text(F.temp(e.tempC)).font(.system(size: family == .systemLarge ? 22 : 18, weight: .heavy)) }
            Text("💨 \(F.speed(e.gusts))").font(.system(size: 10, weight: .semibold)).foregroundStyle(.secondary).lineLimit(1)
        }
    }
    var windowText: String {
        guard let w = e.window else { return "" }
        if w.isEmpty { return X.t(5) }
        return e.windowToday ? "⏱ \(X.t(3)): \(w)" : "⏱ \(L.t(6)) \(e.days.count > 1 ? F.dayF.string(from: e.days[1].date) : ""): \(w)"
    }
    var ridersText: String {
        e.rr.n > 0 ? "🛷 \(e.rr.n) · \(e.rr.tags) · 👍\(e.rr.up) 👎\(e.rr.dn)" : ""
    }
    var small: some View {
        VStack(alignment: .leading, spacing: 3) {
            head
            Spacer(minLength: 0)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(F.len(e.score?.depth)).font(.system(size: 20, weight: .heavy))
                Text("+\(F.len(e.score?.fresh48))").font(.system(size: 12, weight: .bold)).foregroundStyle(.blue)
            }.lineLimit(1).minimumScaleFactor(0.7)
            HStack(spacing: 3) { WxIcon(code: e.code, size: 12); Text("\(F.temp(e.tempC)) · 💨\(F.speed(e.gusts))") }
                .font(.system(size: 11, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.6)
            if let w = e.window, !w.isEmpty { Text("⏱ \(w)").font(.system(size: 11, weight: .bold)).foregroundStyle(Color(red: 0.10, green: 0.54, blue: 0.29)).lineLimit(1).minimumScaleFactor(0.6) }
            else if e.rr.n > 0 { Text("🛷 \(e.rr.n) \(e.rr.tags)").font(.system(size: 11, weight: .bold)).lineLimit(1) }
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
    func stat(_ v: String, _ l: String, _ c: Color = .primary) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(v).font(.system(size: 15, weight: .heavy)).foregroundStyle(c).lineLimit(1).minimumScaleFactor(0.6)
            Text(l).font(.system(size: 9)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.6)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
    var change: String { guard let c = e.change24 else { return "–" }; return (c >= 0 ? "+" : "−") + F.len(abs(c)) }
    var daylight: String {
        guard let s = e.sunset else { return "–" }
        let m = Int(s.timeIntervalSince(e.date) / 60); if m <= 0 { return "🌙" }
        return m >= 60 ? "\(m / 60) h \(m % 60)′" : "\(m)′"
    }
    var stats1: some View {
        HStack(spacing: 6) {
            stat(F.len(e.score?.depth), L.t(0))
            stat("+" + F.len(e.score?.fresh48), L.t(1), .blue)
            stat("+" + F.len(e.next24), X.t(0), Color(red: 0.36, green: 0.25, blue: 0.84))
            stat(change, X.t(1), (e.change24 ?? 0) < 0 ? Color(red: 0.78, green: 0.16, blue: 0.16) : .primary)
        }
    }
    var stats2: some View {
        HStack(spacing: 6) {
            stat(F.temp(e.tempC), L.t(7))
            stat(F.speed(e.gusts), L.t(3))
            stat(e.sunset.map { F.timeF.string(from: $0) } ?? "–", L.t(4))
            stat(daylight, X.t(2))
        }
    }
    var medium: some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack(alignment: .top) { head; Spacer(minLength: 4); nowBox }
            stats1
            HStack(spacing: 3) { ForEach(Array(e.days.prefix(5).enumerated()), id: \.offset) { DayChip(d: $0.element) } }
            HStack(spacing: 6) {
                Text(windowText).foregroundStyle(Color(red: 0.10, green: 0.54, blue: 0.29)).lineLimit(1).minimumScaleFactor(0.6)
                Spacer(minLength: 0)
                if e.rr.n > 0 { Text("🛷 \(e.rr.n) \(e.rr.tags)").lineLimit(1) }
            }.font(.system(size: 10, weight: .bold))
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
    var hourStrip: some View {
        HStack(spacing: 4) {
            ForEach(Array(e.hours.enumerated()), id: \.offset) { _, h in
                VStack(spacing: 2) {
                    Text(F.hourF.string(from: h.date)).font(.system(size: 9, weight: .semibold)).foregroundStyle(.secondary)
                    WxIcon(code: h.code, size: 14)
                    Text(F.temp(h.temp)).font(.system(size: 11, weight: .bold))
                    Capsule().fill(F.color(h.score)).frame(height: 4)
                }.frame(maxWidth: .infinity)
            }
        }
    }
    var large: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .top) { head; Spacer(minLength: 4); nowBox }
            stats1
            stats2
            if !windowText.isEmpty {
                Text(windowText).font(.system(size: 12, weight: .bold)).foregroundStyle(Color(red: 0.10, green: 0.54, blue: 0.29))
                    .lineLimit(1).minimumScaleFactor(0.7).padding(.horizontal, 8).padding(.vertical, 3)
                    .background(Capsule().fill(Color(red: 0.10, green: 0.54, blue: 0.29).opacity(0.12)))
            }
            hourStrip
            Divider()
            ForEach(Array(e.days.prefix(5).enumerated()), id: \.offset) { _, d in
                HStack(spacing: 6) {
                    Text(F.dayF.string(from: d.date).capitalized).font(.system(size: 12, weight: .semibold)).frame(width: 34, alignment: .leading)
                    WxIcon(code: d.code, size: 13).frame(width: 20)
                    Text(d.score.map(F.one) ?? "–").font(.system(size: 12, weight: .heavy)).foregroundStyle(F.fg(d.score))
                        .frame(width: 36).padding(.vertical, 2).background(RoundedRectangle(cornerRadius: 6).fill(F.color(d.score)))
                    Text(d.snow >= 0.5 ? "❄ +" + F.len(d.snow) : "").font(.system(size: 11, weight: .semibold)).foregroundStyle(.blue).frame(width: 58, alignment: .leading)
                    Text(d.gust.map { "💨" + F.speed($0) } ?? "").font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7)
                    Spacer(minLength: 0)
                    Text("\(F.temp(d.tmin)) / \(F.temp(d.tmax))").font(.system(size: 11)).foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 0)
            HStack(spacing: 6) {
                if let b = e.days.filter({ $0.score != nil }).max(by: { ($0.score ?? 0) < ($1.score ?? 0) }) {
                    Text("⭐ \(L.t(6)): \(F.dayF.string(from: b.date).capitalized) \(F.one(b.score ?? 0))").bold()
                }
                Spacer(minLength: 0)
                Text(ridersText.isEmpty ? "🛷 0 \(L.t(5))" : ridersText).lineLimit(1).minimumScaleFactor(0.7)
            }.font(.system(size: 11)).foregroundStyle(.secondary)
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct SledWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "SledWidget", intent: PickSpot.self, provider: Provider()) { e in
            SnowView(e: e)
                .widgetURL(URL(string: "sledradar://spot/\(e.spotID ?? "")"))
                .containerBackground(for: .widget) { LinearGradient(colors: [Color(red: 0.86, green: 0.94, blue: 1), .white], startPoint: .top, endPoint: .bottom) }
        }
        .configurationDisplayName("12 SledRadar")
        .description("Riding score, snow, new snow, best time, hourly and 5-day outlook and rider reports for your spot.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

@main
struct SledWidgetBundle: WidgetBundle {
    var body: some Widget { SledWidget(); SledCamWidget() }
}

// Shared between the app and the widget through the keychain (both list the same keychain group first).
enum Shared {
    static func get() -> [String: String] {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "sledradar.widget",
                                kSecAttrAccount as String: "prefs", kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var r: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess, let d = r as? Data,
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: String] else { return [:] }
        return o
    }
    static func set(_ o: [String: String]) {
        guard let d = try? JSONSerialization.data(withJSONObject: o) else { return }
        let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "sledradar.widget", kSecAttrAccount as String: "prefs"]
        if SecItemUpdate(base as CFDictionary, [kSecValueData as String: d] as CFDictionary) == errSecItemNotFound {
            var add = base; add[kSecValueData as String] = d; add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            SecItemAdd(add as CFDictionary, nil)
        }
    }
}

// ---- 📷 Camera widget: the latest picture from a live road camera near the spot, with the score on top ----
// Pictures: Fintraffic / digitraffic.fi open road cameras (CC BY 4.0). Only spots with a camera can be picked.
enum CW {
    static let table: [String: [String]] = [
        "en": ["Snow camera", "Live road camera", "km away", "No camera picture right now", "Long-press → Edit widget → choose a spot with a camera"],
        "bg": ["Камера за сняг", "Пътна камера на живо", "км", "В момента няма снимка от камерата", "Задръж → Редактирай уиджета → избери място с камера"],
        "de": ["Schneekamera", "Live-Straßenkamera", "km entfernt", "Gerade kein Kamerabild", "Lange drücken → Widget bearbeiten → Ort mit Kamera wählen"],
        "fr": ["Caméra neige", "Caméra routière en direct", "km", "Pas d’image pour le moment", "Appui long → Modifier le widget → lieu avec caméra"],
        "es": ["Cámara de nieve", "Cámara de carretera en directo", "km", "Ahora no hay imagen", "Mantén pulsado → Editar widget → lugar con cámara"],
        "sv": ["Snökamera", "Vägkamera live", "km bort", "Ingen kamerabild just nu", "Håll in → Redigera widget → välj plats med kamera"],
        "no": ["Snøkamera", "Veikamera live", "km unna", "Ingen kamerabilde akkurat nå", "Hold inne → Rediger widget → velg sted med kamera"],
        "nb": ["Snøkamera", "Veikamera live", "km unna", "Ingen kamerabilde akkurat nå", "Hold inne → Rediger widget → velg sted med kamera"],
        "fi": ["Lumikamera", "Kelikamera", "km päässä", "Kamerakuvaa ei juuri nyt ole", "Paina pitkään → Muokkaa → valitse paikka, jossa on kamera"],
        "pl": ["Kamera śniegu", "Kamera drogowa na żywo", "km", "Brak obrazu z kamery", "Przytrzymaj → Edytuj widżet → miejsce z kamerą"],
        "ro": ["Cameră zăpadă", "Cameră rutieră live", "km", "Acum nu există imagine", "Ține apăsat → Editează → loc cu cameră"],
        "tr": ["Kar kamerası", "Canlı yol kamerası", "km uzakta", "Şu an kamera görüntüsü yok", "Basılı tut → Widget'ı düzenle → kameralı yer seç"],
        "sr": ["Kamera za sneg", "Putna kamera uživo", "km", "Trenutno nema slike", "Zadrži → Izmeni vidžet → mesto sa kamerom"],
        "ru": ["Снежная камера", "Дорожная камера онлайн", "км", "Сейчас нет кадра с камеры", "Удерживайте → Изменить виджет → место с камерой"],
        "ja": ["雪カメラ", "道路ライブカメラ", "km先", "現在カメラ画像はありません", "長押し → ウィジェットを編集 → カメラのある場所を選択"],
    ]
    static func t(_ i: Int) -> String { let a = table[L.lang] ?? table["en"]!; return i < a.count ? a[i] : table["en"]![i] }
    static var camSpots: [Spot] { Spots.all.filter { $0.cam != nil } }
    // download and shrink the picture (widgets have little memory)
    static func image(_ url: String) async -> (UIImage?, Date?) {
        guard let u = URL(string: url) else { return (nil, nil) }
        var rq = URLRequest(url: u); rq.cachePolicy = .reloadIgnoringLocalCacheData; rq.timeoutInterval = 15
        guard let (d, resp) = try? await URLSession.shared.data(for: rq), let src = CGImageSourceCreateWithData(d as CFData, nil) else { return (nil, nil) }
        let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: 900, kCGImageSourceCreateThumbnailWithTransform: true]
        guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return (nil, nil) }
        var when: Date? = nil
        if let h = (resp as? HTTPURLResponse)?.value(forHTTPHeaderField: "Last-Modified") {
            let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "EEE, dd MMM yyyy HH:mm:ss zzz"; when = f.date(from: h)
        }
        return (UIImage(cgImage: cg), when)
    }
}
struct CamSpotEntity: AppEntity {
    let id: String
    let name: String
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Camera spot"
    static var defaultQuery = CamSpotQuery()
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
    init(_ s: Spot) { id = s.id; name = Spots.name(s) }
}
struct CamSpotQuery: EntityStringQuery {
    func entities(for identifiers: [String]) async throws -> [CamSpotEntity] { CW.camSpots.filter { identifiers.contains($0.id) }.map(CamSpotEntity.init) }
    func entities(matching string: String) async throws -> [CamSpotEntity] {
        CW.camSpots.filter { Spots.name($0).localizedCaseInsensitiveContains(string) || $0.en.localizedCaseInsensitiveContains(string) }.map(CamSpotEntity.init)
    }
    func suggestedEntities() async throws -> [CamSpotEntity] { CW.camSpots.sorted { Spots.name($0) < Spots.name($1) }.map(CamSpotEntity.init) }
}
struct PickCamSpot: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Camera spot"
    static var description = IntentDescription("Live camera picture and snow for a spot with a road camera.")
    @Parameter(title: "Spot") var spot: CamSpotEntity?
}
struct CamEntry: TimelineEntry {
    let date: Date
    let spot: Spot?
    let img: UIImage?
    let shot: Date?
    let snow: SnowEntry?
}
struct CamProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> CamEntry { CamEntry(date: .now, spot: CW.camSpots.first, img: nil, shot: nil, snow: nil) }
    func spot(_ c: PickCamSpot) -> Spot? {
        let cams = CW.camSpots
        if let id = c.spot?.id, let s = cams.first(where: { $0.id == id }) { return s }
        if let id = Shared.get()["spot"], let s = cams.first(where: { $0.id == id }) { return s }
        let m = CLLocationManager()
        if m.isAuthorizedForWidgetUpdates, let l = m.location {
            return cams.min { a, b in l.distance(from: CLLocation(latitude: a.lat, longitude: a.lon)) < l.distance(from: CLLocation(latitude: b.lat, longitude: b.lon)) }
        }
        let rc = Locale.current.region?.identifier ?? ""
        return cams.first { $0.c == rc } ?? cams.first
    }
    func load(_ c: PickCamSpot) async -> CamEntry {
        guard let s = spot(c), let url = s.cam else { return CamEntry(date: .now, spot: nil, img: nil, shot: nil, snow: nil) }
        async let pic = CW.image(url)
        async let snow = Provider().load(s)
        let (img, shot) = await pic
        return CamEntry(date: .now, spot: s, img: img, shot: shot, snow: await snow)
    }
    func snapshot(for c: PickCamSpot, in context: Context) async -> CamEntry { await load(c) }
    func timeline(for c: PickCamSpot, in context: Context) async -> Timeline<CamEntry> {
        Timeline(entries: [await load(c)], policy: .after(Date().addingTimeInterval(30 * 60)))
    }
}
struct CamView: View {
    let e: CamEntry
    init(e: CamEntry) { self.e = e; F.imperial = e.snow?.imp ?? false }
    @Environment(\.widgetFamily) var family
    var name: String { e.spot.map { Spots.short($0) } ?? "" }
    var ago: String {
        guard let d = e.shot else { return "" }
        let f = RelativeDateTimeFormatter(); f.locale = L.locale; f.unitsStyle = .abbreviated
        return f.localizedString(for: d, relativeTo: .now)
    }
    var body: some View {
        if e.spot == nil {
            VStack(alignment: .leading, spacing: 6) { Text("📷 12 SledRadar").font(.caption).bold(); Text(CW.t(4)).font(.caption).foregroundStyle(.secondary) }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        } else {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .top, spacing: 6) {
                    if let sc = e.snow?.score {
                        Text(F.one(sc.v)).font(.system(size: family == .systemSmall ? 15 : 18, weight: .heavy)).foregroundStyle(F.fg(sc.v))
                            .padding(.horizontal, 7).padding(.vertical, 3).background(RoundedRectangle(cornerRadius: 8).fill(F.color(sc.v)))
                    }
                    Spacer(minLength: 0)
                    Text("📷 " + (ago.isEmpty ? CW.t(1) : ago)).font(.system(size: 10, weight: .bold)).foregroundStyle(.white)
                        .padding(.horizontal, 6).padding(.vertical, 3).background(Capsule().fill(.black.opacity(0.45)))
                }
                Spacer(minLength: 0)
                if e.img == nil { Text(CW.t(3)).font(.caption2).foregroundStyle(.white.opacity(0.85)) }
                Text(name).font(.system(size: family == .systemSmall ? 14 : 17, weight: .heavy)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
                if let sn = e.snow, sn.score != nil {
                    Text("❄ \(F.len(sn.score?.depth)) · +\(F.len(sn.score?.fresh48)) · \(F.temp(sn.tempC))\(family == .systemSmall ? "" : " · 💨 " + F.speed(sn.gusts))")
                        .font(.system(size: family == .systemSmall ? 11 : 13, weight: .bold)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
                }
                if family != .systemSmall {
                    Text("\(CW.t(1)) · \(e.spot?.ckm ?? 0) \(CW.t(2)) · Fintraffic / digitraffic.fi").font(.system(size: 9, weight: .semibold))
                        .foregroundStyle(.white.opacity(0.8)).lineLimit(1).minimumScaleFactor(0.7)
                }
            }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }
}
struct SledCamWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "SledCamWidget", intent: PickCamSpot.self, provider: CamProvider()) { e in
            CamView(e: e)
                .widgetURL(URL(string: "sledradar://spot/\(e.spot?.id ?? "")"))
                .containerBackground(for: .widget) {
                    ZStack {
                        LinearGradient(colors: [Color(red: 0.25, green: 0.4, blue: 0.55), Color(red: 0.1, green: 0.17, blue: 0.27)], startPoint: .top, endPoint: .bottom)
                        if let i = e.img { Image(uiImage: i).resizable().scaledToFill() }
                        LinearGradient(colors: [.black.opacity(0.35), .clear, .clear, .black.opacity(0.7)], startPoint: .top, endPoint: .bottom)
                    }
                }
        }
        .configurationDisplayName("12 SledRadar 📷")
        .description("Live road-camera picture near your spot with the riding score and snow.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}
