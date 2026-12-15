// 12 SledRadar home-screen widget: the rider picks a spot (long-press → Edit widget) and sees
// snow depth, new snow in 48 h and temperature, from Open-Meteo. No app data is shared, so no App Group is needed.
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
    static var isBG: Bool { Locale.current.language.languageCode?.identifier == "bg" }
    static func name(_ s: Spot) -> String { isBG ? s.bg : s.en }
}

// ---- tiny translations (the widget's few words) ----
enum L {
    static let lang = Locale.current.language.languageCode?.identifier ?? "en"
    static let table: [String: [String]] = [ // snow, new 48 h, pick a spot, title
        "en": ["Snow", "new 48 h", "Long-press → Edit widget → choose a spot", "Spot"],
        "bg": ["Сняг", "нов 48 ч", "Задръж → Редактирай уиджета → избери място", "Място"],
        "de": ["Schnee", "neu 48 h", "Lange drücken → Widget bearbeiten → Ort wählen", "Ort"],
        "fr": ["Neige", "fraîche 48 h", "Appui long → Modifier le widget → choisir un lieu", "Lieu"],
        "es": ["Nieve", "nueva 48 h", "Mantén pulsado → Editar widget → elige un lugar", "Lugar"],
        "sv": ["Snö", "ny 48 h", "Håll in → Redigera widget → välj plats", "Plats"],
        "nb": ["Snø", "ny 48 t", "Hold inne → Rediger widget → velg sted", "Sted"],
        "no": ["Snø", "ny 48 t", "Hold inne → Rediger widget → velg sted", "Sted"],
        "fi": ["Lumi", "uutta 48 h", "Paina pitkään → Muokkaa widgetiä → valitse paikka", "Paikka"],
        "pl": ["Śnieg", "nowy 48 h", "Przytrzymaj → Edytuj widżet → wybierz miejsce", "Miejsce"],
        "ro": ["Zăpadă", "nouă 48 h", "Ține apăsat → Editează widgetul → alege locul", "Loc"],
        "tr": ["Kar", "yeni 48 sa", "Basılı tut → Widget'ı düzenle → yer seç", "Yer"],
        "sr": ["Sneg", "novo 48 h", "Zadrži → Izmeni vidžet → izaberi mesto", "Mesto"],
        "ru": ["Снег", "новый 48 ч", "Удерживайте → Изменить виджет → выберите место", "Место"],
        "ja": ["積雪", "48時間の新雪", "長押し → ウィジェットを編集 → 場所を選択", "場所"],
    ]
    static func t(_ i: Int) -> String { (table[lang] ?? table["en"]!)[i] }
}

// ---- spot picker for "Edit widget" ----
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
    static var description = IntentDescription("Snow for the spot you choose.")
    @Parameter(title: "Spot") var spot: SpotEntity?
}

// ---- data ----
struct SnowEntry: TimelineEntry {
    let date: Date
    let name: String?
    let depthCm: Double?
    let fresh48Cm: Double?
    let tempC: Double?
}

struct Provider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> SnowEntry { SnowEntry(date: .now, name: "Kiruna", depthCm: 85, fresh48Cm: 12, tempC: -8) }
    func snapshot(for c: PickSpot, in context: Context) async -> SnowEntry {
        guard let id = c.spot?.id, let s = Spots.all.first(where: { $0.id == id }) else { return placeholder(in: context) }
        return await load(s)
    }
    func timeline(for c: PickSpot, in context: Context) async -> Timeline<SnowEntry> {
        guard let id = c.spot?.id, let s = Spots.all.first(where: { $0.id == id }) else {
            return Timeline(entries: [SnowEntry(date: .now, name: nil, depthCm: nil, fresh48Cm: nil, tempC: nil)], policy: .never)
        }
        let e = await load(s)
        return Timeline(entries: [e], policy: .after(Date().addingTimeInterval(2 * 3600)))
    }
    func load(_ s: Spot) async -> SnowEntry {
        let u = URL(string: "https://api.open-meteo.com/v1/forecast?latitude=\(s.lat)&longitude=\(s.lon)&hourly=snow_depth,snowfall,temperature_2m&past_days=2&forecast_days=1&timezone=GMT&timeformat=unixtime")!
        struct R: Decodable { struct H: Decodable { let time: [Double]; let snow_depth: [Double?]; let snowfall: [Double?]; let temperature_2m: [Double?] }; let hourly: H }
        guard let (d, _) = try? await URLSession.shared.data(from: u), let r = try? JSONDecoder().decode(R.self, from: d) else {
            return SnowEntry(date: .now, name: Spots.name(s), depthCm: nil, fresh48Cm: nil, tempC: nil)
        }
        let now = Date().timeIntervalSince1970
        let h = r.hourly
        let i = max(0, (h.time.lastIndex { $0 <= now }) ?? 0)
        let fresh = h.time.indices.filter { h.time[$0] <= now && h.time[$0] > now - 48 * 3600 }.reduce(0.0) { $0 + (h.snowfall[$1] ?? 0) }
        return SnowEntry(date: .now, name: Spots.name(s), depthCm: h.snow_depth[i].map { $0 * 100 }, fresh48Cm: fresh, tempC: h.temperature_2m[i])
    }
}

// ---- view ----
struct SnowView: View {
    let e: SnowEntry
    @Environment(\.widgetFamily) var family
    var imperial: Bool { Locale.current.measurementSystem == .us }
    func len(_ cm: Double?) -> String { guard let cm else { return "–" }; return imperial ? "\(Int((cm / 2.54).rounded())) in" : "\(Int(cm.rounded())) cm" }
    func temp(_ c: Double?) -> String { guard let c else { return "–" }; return imperial ? "\(Int((c * 9 / 5 + 32).rounded()))°" : "\(Int(c.rounded()))°" }
    var tint: Color {
        guard let d = e.depthCm else { return .gray }
        return d >= 40 ? Color(red: 0.12, green: 0.6, blue: 0.33) : d >= 15 ? Color(red: 0.95, green: 0.6, blue: 0.1) : Color(red: 0.8, green: 0.2, blue: 0.2)
    }
    var body: some View {
        if let name = e.name {
            VStack(alignment: .leading, spacing: 4) {
                Text("❄ 12 SledRadar").font(.caption2).bold().foregroundStyle(.secondary)
                Text(name).font(.subheadline).bold().lineLimit(2)
                Spacer(minLength: 0)
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(len(e.depthCm)).font(.system(size: family == .systemSmall ? 28 : 34, weight: .heavy)).foregroundStyle(tint)
                    Text(L.t(0)).font(.caption).foregroundStyle(.secondary)
                }
                Text("+\(len(e.fresh48Cm)) \(L.t(1)) · \(temp(e.tempC))").font(.caption).lineLimit(1).minimumScaleFactor(0.7)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        } else {
            VStack(alignment: .leading, spacing: 6) {
                Text("❄ 12 SledRadar").font(.caption).bold()
                Text(L.t(2)).font(.caption).foregroundStyle(.secondary)
            }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }
}

struct SledWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "SledWidget", intent: PickSpot.self, provider: Provider()) { e in
            SnowView(e: e).containerBackground(for: .widget) { LinearGradient(colors: [Color(red: 0.86, green: 0.94, blue: 1), .white], startPoint: .top, endPoint: .bottom) }
        }
        .configurationDisplayName("12 SledRadar")
        .description("Snow depth, new snow and temperature for your spot.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct SledWidgetBundle: WidgetBundle {
    var body: some Widget { SledWidget() }
}
