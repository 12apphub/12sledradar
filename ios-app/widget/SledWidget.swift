// 12 SledRadar home-screen and lock-screen widget. The rider picks a spot (long-press → Edit widget).
// Shows the same 0–10 riding score as the app (same formula), snow, new snow, temperature, gusts, sunset,
// a 5-day outlook and how many riders reported from the spot in the last 48 h. Tapping opens the spot in the app.
// Data: Open-Meteo forecast + our own api.12apphub.com counts. No app data is shared, so no App Group is needed.
import WidgetKit
import SwiftUI
import AppIntents

struct Spot: Codable { let id: String; let en: String; let bg: String; let lat: Double; let lon: Double; let c: String; let r: String }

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
    static let lang: String = {
        let c = Locale.current.language.languageCode?.identifier ?? "en"
        return c == "hr" || c == "bs" || c == "sh" ? "sr" : (c == "be" || c == "kk" ? "ru" : c)
    }()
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
struct Daily: Decodable { let time: [Double]; let sunset: [Double]?; let snowfall_sum: [Double?]; let temperature_2m_max: [Double?]; let temperature_2m_min: [Double?] }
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

struct DayOut { let date: Date; let score: Double?; let snow: Double; let tmin: Double?; let tmax: Double? }
struct SnowEntry: TimelineEntry {
    let date: Date
    let spotID: String?
    let name: String?
    let score: Score?
    let tempC: Double?
    let gusts: Double?
    let sunset: Date?
    let days: [DayOut]
    let reports: Int
    static func empty(_ name: String?, _ id: String?) -> SnowEntry { SnowEntry(date: .now, spotID: id, name: name, score: nil, tempC: nil, gusts: nil, sunset: nil, days: [], reports: 0) }
}

struct Provider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> SnowEntry {
        let d = (0..<5).map { DayOut(date: Date().addingTimeInterval(Double($0) * 86400), score: [9.1, 8.4, 6.2, 7.5, 5.0][$0], snow: [12, 4, 0, 8, 1][$0], tmin: -12, tmax: -4) }
        return SnowEntry(date: .now, spotID: nil, name: "Kiruna", score: Score(v: 9.1, kind: "powder", depth: 85, fresh48: 18), tempC: -8, gusts: 22, sunset: Date(), days: d, reports: 7)
    }
    func snapshot(for c: PickSpot, in context: Context) async -> SnowEntry {
        guard let id = c.spot?.id, let s = Spots.all.first(where: { $0.id == id }) else { return placeholder(in: context) }
        return await load(s)
    }
    func timeline(for c: PickSpot, in context: Context) async -> Timeline<SnowEntry> {
        guard let id = c.spot?.id, let s = Spots.all.first(where: { $0.id == id }) else {
            return Timeline(entries: [SnowEntry.empty(nil, nil)], policy: .never)
        }
        return Timeline(entries: [await load(s)], policy: .after(Date().addingTimeInterval(90 * 60)))
    }
    func load(_ s: Spot) async -> SnowEntry {
        let u = URL(string: "https://api.open-meteo.com/v1/forecast?latitude=\(s.lat)&longitude=\(s.lon)&hourly=snow_depth,snowfall,rain,temperature_2m,wind_gusts_10m,weather_code&daily=sunset,snowfall_sum,temperature_2m_max,temperature_2m_min&past_days=3&forecast_days=6&timezone=auto&timeformat=unixtime")!
        async let rr = reports(s.id)
        guard let (d, _) = try? await URLSession.shared.data(from: u), let f = try? JSONDecoder().decode(Forecast.self, from: d), !f.hourly.time.isEmpty else {
            return SnowEntry.empty(Spots.name(s), s.id)
        }
        let h = f.hourly, now = Date().timeIntervalSince1970, off = Double(f.utc_offset_seconds)
        let i = max(0, h.time.lastIndex { $0 <= now } ?? 0)
        // noon (local) score for each day from today
        let todayStart = floor((now + off) / 86400) * 86400 - off
        var days: [DayOut] = []
        for (k, t) in f.daily.time.enumerated() where t >= todayStart - 1 {
            let noon = t + 12 * 3600
            let j = h.time.firstIndex { abs($0 - noon) < 1800 }
            days.append(DayOut(date: Date(timeIntervalSince1970: t), score: j.map { scoreAt(h, $0).v }, snow: f.daily.snowfall_sum[k] ?? 0,
                               tmin: f.daily.temperature_2m_min[k], tmax: f.daily.temperature_2m_max[k]))
        }
        let sk = f.daily.time.firstIndex { $0 >= todayStart - 1 }
        let sunset = sk.flatMap { f.daily.sunset?[$0] }.map { Date(timeIntervalSince1970: $0) }
        return SnowEntry(date: .now, spotID: s.id, name: Spots.name(s), score: scoreAt(h, i), tempC: h.temperature_2m[i], gusts: h.wind_gusts_10m[i],
                         sunset: sunset, days: Array(days.prefix(5)), reports: await rr)
    }
    func reports(_ id: String) async -> Int {
        guard let u = URL(string: "https://api.12apphub.com/api/rr/counts"), let (d, _) = try? await URLSession.shared.data(from: u),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let c = o["counts"] as? [String: Any] else { return 0 }
        return (c[id] as? Int) ?? 0
    }
}

// ---- formatting ----
enum F {
    static var imperial: Bool { Locale.current.measurementSystem == .us }
    static func len(_ cm: Double?) -> String { guard let cm else { return "–" }; return imperial ? "\(Int((cm / 2.54).rounded())) in" : "\(Int(cm.rounded())) cm" }
    static func temp(_ c: Double?) -> String { guard let c else { return "–" }; return imperial ? "\(Int((c * 9 / 5 + 32).rounded()))°" : "\(Int(c.rounded()))°" }
    static func speed(_ k: Double?) -> String { guard let k else { return "–" }; return imperial ? "\(Int((k / 1.609).rounded())) mph" : "\(Int(k.rounded())) km/h" }
    static func one(_ v: Double) -> String { String(format: "%.1f", v) }
    static func color(_ v: Double?) -> Color {
        guard let v else { return .gray }
        return v >= 7 ? Color(red: 0.10, green: 0.54, blue: 0.29) : v >= 4.5 ? Color(red: 0.83, green: 0.60, blue: 0) : Color(red: 0.78, green: 0.16, blue: 0.16)
    }
    static func fg(_ v: Double?) -> Color { guard let v else { return .white }; return v >= 4.5 && v < 7 ? Color(red: 0.12, green: 0.09, blue: 0) : .white }
    static let dayF: DateFormatter = { let f = DateFormatter(); f.setLocalizedDateFormatFromTemplate("EEE"); return f }()
    static let timeF: DateFormatter = { let f = DateFormatter(); f.timeStyle = .short; return f }()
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

struct DayChip: View {
    let d: DayOut
    var body: some View {
        VStack(spacing: 2) {
            Text(F.dayF.string(from: d.date).capitalized).font(.system(size: 10, weight: .semibold)).foregroundStyle(.secondary)
            Text(d.score.map(F.one) ?? "–").font(.system(size: 12, weight: .heavy)).foregroundStyle(F.fg(d.score))
                .frame(minWidth: 30).padding(.vertical, 2).background(RoundedRectangle(cornerRadius: 6).fill(F.color(d.score)))
            Text(d.snow >= 0.5 ? "❄ " + F.len(d.snow) : " ").font(.system(size: 9)).foregroundStyle(.blue).lineLimit(1).minimumScaleFactor(0.7)
        }.frame(maxWidth: .infinity)
    }
}

struct SnowView: View {
    let e: SnowEntry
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
            Text(e.name ?? "").font(.headline).lineLimit(1)
            Text("\(e.score.map { F.one($0.v) } ?? "–")/10 · \(L.kind(e.score?.kind ?? "packed"))").font(.caption).lineLimit(1)
            Text("\(F.len(e.score?.depth)) · +\(F.len(e.score?.fresh48)) · \(F.temp(e.tempC))").font(.caption).lineLimit(1)
        }
    }
    var head: some View {
        HStack(spacing: 8) {
            Ring(v: e.score?.v, size: family == .systemSmall ? 40 : 46)
            VStack(alignment: .leading, spacing: 1) {
                Text(e.name ?? "").font(.subheadline).bold().lineLimit(2).minimumScaleFactor(0.8)
                Text(L.kind(e.score?.kind ?? "packed")).font(.caption2).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7)
            }
        }
    }
    var small: some View {
        VStack(alignment: .leading, spacing: 4) {
            head
            Spacer(minLength: 0)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(F.len(e.score?.depth)).font(.system(size: 22, weight: .heavy))
                Text(L.t(0)).font(.caption2).foregroundStyle(.secondary)
            }
            Text("+\(F.len(e.score?.fresh48)) \(L.t(1)) · \(F.temp(e.tempC))").font(.caption2).lineLimit(1).minimumScaleFactor(0.7)
            if e.reports > 0 { Text("🛷 \(e.reports)").font(.caption2).bold() }
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
    var stats: some View {
        HStack(spacing: 10) {
            stat(F.len(e.score?.depth), L.t(0))
            stat("+" + F.len(e.score?.fresh48), L.t(1), .blue)
            stat(F.temp(e.tempC), L.t(7), Color(red: 0.36, green: 0.25, blue: 0.84))
            stat(F.speed(e.gusts), L.t(3))
        }
    }
    func stat(_ v: String, _ l: String, _ c: Color = .primary) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(v).font(.system(size: 15, weight: .heavy)).foregroundStyle(c).lineLimit(1).minimumScaleFactor(0.6)
            Text(l).font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.6)
        }
    }
    var footer: some View {
        HStack(spacing: 8) {
            if e.reports > 0 { Text("🛷 \(e.reports) \(L.t(5))").lineLimit(1).minimumScaleFactor(0.7) }
            Spacer(minLength: 0)
            if let s = e.sunset { Text("🌅 \(F.timeF.string(from: s))") }
        }.font(.caption2).foregroundStyle(.secondary)
    }
    var medium: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .top) { head; Spacer(minLength: 4) }
            stats
            HStack(spacing: 4) { ForEach(Array(e.days.prefix(5).enumerated()), id: \.offset) { DayChip(d: $0.element) } }
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
    var large: some View {
        VStack(alignment: .leading, spacing: 8) {
            head
            stats
            Divider()
            ForEach(Array(e.days.prefix(5).enumerated()), id: \.offset) { _, d in
                HStack {
                    Text(F.dayF.string(from: d.date).capitalized).font(.subheadline).frame(width: 44, alignment: .leading)
                    Text(d.score.map(F.one) ?? "–").font(.system(size: 13, weight: .heavy)).foregroundStyle(F.fg(d.score))
                        .frame(width: 40).padding(.vertical, 3).background(RoundedRectangle(cornerRadius: 7).fill(F.color(d.score)))
                    Text(d.snow >= 0.5 ? "❄ +" + F.len(d.snow) : "").font(.caption).foregroundStyle(.blue).frame(width: 70, alignment: .leading)
                    Spacer()
                    Text("\(F.temp(d.tmin)) / \(F.temp(d.tmax))").font(.caption).foregroundStyle(.secondary)
                }
            }
            if let b = e.days.filter({ $0.score != nil }).max(by: { ($0.score ?? 0) < ($1.score ?? 0) }) {
                Text("⭐ \(L.t(6)): \(F.dayF.string(from: b.date).capitalized) (\(F.one(b.score ?? 0)))").font(.caption).bold()
            }
            Spacer(minLength: 0)
            footer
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
        .description("Riding score, snow, new snow and the next days for your spot.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

@main
struct SledWidgetBundle: WidgetBundle {
    var body: some Widget { SledWidget() }
}
