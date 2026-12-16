package com.apphub12.sledradar;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

// Data for the home-screen widget: the spot list, words in the app's 14 languages,
// the app's riding score (same formula as index.html and the iPhone widget) and the forecast download.
final class WidgetData {

    private WidgetData() {}

    // ---------- saved settings ----------
    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("sledwidget", Context.MODE_PRIVATE);
    }

    static String pref(Context c, String k) {
        return prefs(c).getString(k, null);
    }

    static void setPref(Context c, String k, String v) {
        prefs(c).edit().putString(k, v).apply();
    }

    // ---------- spots ----------
    static final class Spot {
        String id, en, bg, c, r;
        double lat, lon;
    }

    private static List<Spot> spots;

    static synchronized List<Spot> spots(Context ctx) {
        if (spots != null) return spots;
        List<Spot> out = new ArrayList<>();
        try (InputStream in = ctx.getResources().openRawResource(R.raw.spots)) {
            JSONArray a = new JSONArray(read(in));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                Spot s = new Spot();
                s.id = o.getString("id");
                s.en = o.getString("en");
                s.bg = o.optString("bg", s.en);
                s.c = o.optString("c", "");
                s.r = o.optString("r", "eu");
                s.lat = o.getDouble("lat");
                s.lon = o.getDouble("lon");
                out.add(s);
            }
        } catch (Exception ignored) {}
        spots = out;
        return out;
    }

    static Spot find(Context c, String id) {
        if (id == null) return null;
        for (Spot s : spots(c)) if (s.id.equals(id)) return s;
        return null;
    }

    static String name(Context c, Spot s) {
        return "bg".equals(lang(c)) ? s.bg : s.en;
    }

    static String shortName(Context c, Spot s) {
        String n = name(c, s);
        int i = n.indexOf(" – ");
        return i > 0 ? n.substring(0, i) : n;
    }

    // Spot for a widget: the one picked for it, else the app's last opened spot, else one for the phone's country.
    static Spot spotFor(Context c, int widgetId) {
        Spot s = find(c, prefs(c).getString("w" + widgetId, null));
        if (s == null) s = find(c, pref(c, "spot"));
        if (s != null) return s;
        String rc = Locale.getDefault().getCountry();
        List<Spot> all = spots(c);
        if (all.isEmpty()) return null;
        String[] balk = { "RS", "BA", "HR", "ME", "MK", "SI", "AL", "XK" };
        for (Spot x : all) {
            if ("US".equals(rc) && "us".equals(x.r)) return x;
            if ("CA".equals(rc) && "ca".equals(x.r)) return x;
        }
        for (String b : balk) if (b.equals(rc)) for (Spot x : all) if ("BALK".equals(x.c)) return x;
        for (Spot x : all) if (x.c.equals(rc)) return x;
        for (Spot x : all) if ("SE".equals(x.c)) return x;
        return all.get(0);
    }

    // ---------- language ----------
    static String lang(Context c) {
        String a = pref(c, "lang");
        if (a != null && L.containsKey(a)) return a;
        String l = Locale.getDefault().getLanguage();
        if (l.equals("hr") || l.equals("bs") || l.equals("sh")) return "sr";
        if (l.equals("be") || l.equals("kk")) return "ru";
        if (l.equals("nb") || l.equals("nn")) return "no";
        return L.containsKey(l) ? l : "en";
    }

    static Locale locale(Context c) {
        String l = lang(c);
        if (l.equals("sr")) return Locale.forLanguageTag("sr-Latn");
        if (l.equals("no")) return Locale.forLanguageTag("nb");
        return Locale.forLanguageTag(l);
    }

    // L: 0 snow, 1 new 48 h, 2 hint, 3 gusts, 4 sunset, 5 rider reports, 6 best, 7 now, 8.. surface kinds
    static String t(Context c, int i) {
        String[] a = L.get(lang(c));
        if (a == null) a = L.get("en");
        return i < a.length ? a[i] : L.get("en")[i];
    }

    // X: 0 next 24 h, 1 24 h change, 2 daylight left, 3 best time today, 4 updated, 5 no good window, 6 riders
    static String x(Context c, int i) {
        String[] a = X.get(lang(c));
        if (a == null) a = X.get("en");
        return i < a.length ? a[i] : X.get("en")[i];
    }

    static final String[] KINDS = { "powder", "soft", "packed", "wet", "ice", "crust", "wind", "thin" };

    static String kind(Context c, String k) {
        int i = 2;
        for (int j = 0; j < KINDS.length; j++) if (KINDS[j].equals(k)) i = j;
        return t(c, 8 + i);
    }

    static final Map<String, String[]> L = new HashMap<>();
    static {
        L.put("en", new String[]{"Snow", "new 48 h", "Long-press → Edit widget → choose a spot", "gusts", "Sunset", "rider reports (48 h)", "Best", "now", "Deep powder", "Fresh soft snow", "Packed old snow", "Wet, heavy snow", "Icy / hard-packed", "Ice crust", "Wind-blown snow – wind slabs", "Not enough snow"});
        L.put("bg", new String[]{"Сняг", "нов 48 ч", "Задръж → Редактирай уиджета → избери място", "пориви", "Залез", "сигнала от карачи (48 ч)", "Най-добре", "сега", "Дълбок пухкав сняг", "Пресен мек сняг", "Уплътнен стар сняг", "Мокър, тежък сняг", "Заледено / твърд фирн", "Ледена кора", "Навят сняг – ветрови плочи", "Недостатъчна покривка"});
        L.put("de", new String[]{"Schnee", "neu 48 h", "Lange drücken → Widget bearbeiten → Ort wählen", "Böen", "Sonnenuntergang", "Fahrerberichte (48 h)", "Am besten", "jetzt", "Tiefer Pulverschnee", "Frischer weicher Schnee", "Gesetzter Altschnee", "Nasser, schwerer Schnee", "Vereist / hart", "Eiskruste", "Windverfrachtung – Triebschnee", "Zu wenig Schnee"});
        L.put("fr", new String[]{"Neige", "fraîche 48 h", "Appui long → Modifier le widget → choisir un lieu", "rafales", "Coucher du soleil", "avis de pilotes (48 h)", "Meilleur", "maint.", "Poudreuse profonde", "Neige fraîche et souple", "Vieille neige tassée", "Neige mouillée et lourde", "Glacé / dur", "Croûte de glace", "Neige ventée – plaques", "Pas assez de neige"});
        L.put("es", new String[]{"Nieve", "nueva 48 h", "Mantén pulsado → Editar widget → elige un lugar", "ráfagas", "Puesta de sol", "avisos de pilotos (48 h)", "Mejor", "ahora", "Nieve polvo profunda", "Nieve nueva blanda", "Nieve vieja compacta", "Nieve húmeda y pesada", "Helada / dura", "Costra de hielo", "Nieve venteada – placas de viento", "Poca nieve"});
        L.put("sv", new String[]{"Snö", "ny 48 h", "Håll in → Redigera widget → välj plats", "byar", "Solnedgång", "förarrapporter (48 h)", "Bäst", "nu", "Djup puder", "Färsk mjuk snö", "Packad gammal snö", "Blöt, tung snö", "Isigt / hårt", "Isskare", "Vindpackad snö – flak", "För lite snö"});
        L.put("nb", new String[]{"Snø", "ny 48 t", "Hold inne → Rediger widget → velg sted", "vindkast", "Solnedgang", "førerrapporter (48 t)", "Best", "nå", "Dyp puddersnø", "Fersk myk snø", "Pakket gammel snø", "Våt, tung snø", "Isete / hardt", "Isskare", "Vindtransportert snø – flak", "For lite snø"});
        L.put("fi", new String[]{"Lumi", "uutta 48 h", "Paina pitkään → Muokkaa widgetiä → valitse paikka", "puuskat", "Auringonlasku", "kuljettajien raporttia (48 h)", "Paras", "nyt", "Syvä puuteri", "Tuoretta pehmeää lunta", "Tiivistynyt vanha lumi", "Märkää, raskasta lunta", "Jäinen / kova", "Jäinen kuori", "Tuulen kasaamaa lunta", "Liian vähän lunta"});
        L.put("pl", new String[]{"Śnieg", "nowy 48 h", "Przytrzymaj → Edytuj widżet → wybierz miejsce", "porywy", "Zachód słońca", "zgłoszeń kierowców (48 h)", "Najlepiej", "teraz", "Głęboki puch", "Świeży miękki śnieg", "Ubity stary śnieg", "Mokry, ciężki śnieg", "Oblodzone / twarde", "Skorupa lodowa", "Śnieg nawiany – deski", "Za mało śniegu"});
        L.put("ro", new String[]{"Zăpadă", "nouă 48 h", "Ține apăsat → Editează widgetul → alege locul", "rafale", "Apus", "rapoarte piloți (48 h)", "Cel mai bine", "acum", "Pudră adâncă", "Zăpadă proaspătă moale", "Zăpadă veche bătătorită", "Zăpadă udă și grea", "Înghețat / tare", "Crustă de gheață", "Zăpadă spulberată – plăci", "Zăpadă prea puțină"});
        L.put("tr", new String[]{"Kar", "yeni 48 sa", "Basılı tut → Widget'ı düzenle → yer seç", "hamle", "Gün batımı", "sürücü bildirimi (48 sa)", "En iyi", "şimdi", "Derin toz kar", "Taze yumuşak kar", "Sıkışmış eski kar", "Islak, ağır kar", "Buzlu / sert", "Buz kabuğu", "Rüzgârla taşınmış kar – rüzgâr levhaları", "Kar yetersiz"});
        L.put("sr", new String[]{"Sneg", "novo 48 h", "Zadrži → Izmeni vidžet → izaberi mesto", "udari", "Zalazak", "prijava vozača (48 h)", "Najbolje", "sada", "Dubok prah", "Svež mek sneg", "Utaban stari sneg", "Mokar, težak sneg", "Zaleđeno / tvrdo", "Ledena kora", "Nanosi vetra – vetrovne ploče", "Nedovoljno snega"});
        L.put("ru", new String[]{"Снег", "новый 48 ч", "Удерживайте → Изменить виджет → выберите место", "порывы", "Закат", "отзывов райдеров (48 ч)", "Лучше всего", "сейчас", "Глубокая целина", "Свежий мягкий снег", "Укатанный старый снег", "Мокрый тяжёлый снег", "Обледенело / жёстко", "Ледяная корка", "Надувной снег – ветровые доски", "Мало снега"});
        L.put("ja", new String[]{"積雪", "48時間の新雪", "長押し → ウィジェットを編集 → 場所を選択", "突風", "日没", "件のライダー報告（48時間）", "ベスト", "現在", "深いパウダー", "柔らかい新雪", "締まった古い雪", "湿った重い雪", "凍結・硬い雪", "アイスクラスト", "風で運ばれた雪 – ウインドスラブ", "雪が足りない"});
    }
    static final Map<String, String[]> X = new HashMap<>();
    static {
        X.put("en", new String[]{"next 24 h", "24 h change", "daylight left", "Best time today", "Updated", "No good window today", "Riders"});
        X.put("bg", new String[]{"следв. 24 ч", "промяна 24 ч", "остава светло", "Най-добро време днес", "Обновено", "Днес няма добър прозорец", "Карачи"});
        X.put("de", new String[]{"nächste 24 h", "Änderung 24 h", "Tageslicht übrig", "Beste Zeit heute", "Aktualisiert", "Heute kein gutes Zeitfenster", "Fahrer"});
        X.put("fr", new String[]{"24 h à venir", "évol. 24 h", "jour restant", "Meilleur moment aujourd’hui", "Mis à jour", "Pas de bon créneau aujourd’hui", "Pilotes"});
        X.put("es", new String[]{"próx. 24 h", "cambio 24 h", "luz restante", "Mejor hora hoy", "Actualizado", "Hoy no hay buena ventana", "Pilotos"});
        X.put("sv", new String[]{"nästa 24 h", "ändring 24 h", "dagsljus kvar", "Bästa tid i dag", "Uppdaterad", "Inget bra fönster i dag", "Förare"});
        X.put("nb", new String[]{"neste 24 t", "endring 24 t", "dagslys igjen", "Beste tid i dag", "Oppdatert", "Ikke noe godt vindu i dag", "Førere"});
        X.put("no", new String[]{"neste 24 t", "endring 24 t", "dagslys igjen", "Beste tid i dag", "Oppdatert", "Ikke noe godt vindu i dag", "Førere"});
        X.put("fi", new String[]{"seur. 24 h", "muutos 24 h", "valoisaa jäljellä", "Paras aika tänään", "Päivitetty", "Ei hyvää aikaa tänään", "Kuljettajat"});
        X.put("pl", new String[]{"nast. 24 h", "zmiana 24 h", "zostało światła", "Najlepsza pora dziś", "Aktualizacja", "Dziś brak dobrego okna", "Kierowcy"});
        X.put("ro", new String[]{"următ. 24 h", "schimbare 24 h", "lumină rămasă", "Cel mai bun moment azi", "Actualizat", "Azi nu e un moment bun", "Piloți"});
        X.put("tr", new String[]{"sonraki 24 sa", "24 sa değişim", "kalan gün ışığı", "Bugün en iyi saat", "Güncellendi", "Bugün uygun zaman yok", "Sürücüler"});
        X.put("sr", new String[]{"sledeća 24 h", "promena 24 h", "preostalo svetla", "Najbolje vreme danas", "Ažurirano", "Danas nema dobrog termina", "Vozači"});
        X.put("ru", new String[]{"след. 24 ч", "изм. за 24 ч", "светло ещё", "Лучшее время сегодня", "Обновлено", "Сегодня нет хорошего окна", "Райдеры"});
    }

    // ---------- the app's score, ported 1:1 ----------
    static final class Hourly {
        double[] time, depth, snowfall, rain, temp, gust;
        int[] code;
    }

    static final class Score {
        double v, depth, fresh48;
        String kind;
    }

    private static double sum(double[] a, int from, int to) {
        double s = 0;
        for (int k = Math.max(0, from); k <= to; k++) if (!Double.isNaN(a[k])) s += a[k];
        return s;
    }

    private static double max(double[] a, int from, int to, double def) {
        double m = Double.NaN;
        for (int k = Math.max(0, from); k <= to; k++) if (!Double.isNaN(a[k]) && (Double.isNaN(m) || a[k] > m)) m = a[k];
        return Double.isNaN(m) ? def : m;
    }

    private static double min(double[] a, int from, int to, double def) {
        double m = Double.NaN;
        for (int k = Math.max(0, from); k <= to; k++) if (!Double.isNaN(a[k]) && (Double.isNaN(m) || a[k] < m)) m = a[k];
        return Double.isNaN(m) ? def : m;
    }

    private static double or0(double v) {
        return Double.isNaN(v) ? 0 : v;
    }

    static Score scoreAt(Hourly h, int i) {
        double depth = or0(h.depth[i]) * 100, T = or0(h.temp[i]);
        double fresh48 = sum(h.snowfall, i - 48, i), rain72 = sum(h.rain, i - 72, i);
        double max72 = max(h.temp, i - 72, i, T), min24 = min(h.temp, i - 24, i, T), gust24 = max(h.gust, i - 24, i, 0);
        String k = "packed";
        double pts = 2.5;
        if (depth < 20) { k = "thin"; pts = 0; }
        else if (rain72 > 2 && T < 0) { k = "crust"; pts = 0.5; }
        else if (max72 > 1 && min24 < -2 && fresh48 < 5) { k = "ice"; pts = 1; }
        else if (gust24 > 50 && fresh48 >= 5) { k = "wind"; pts = 1.5; }
        else if (fresh48 >= 15 && T <= 0) { k = "powder"; pts = 3; }
        else if (fresh48 >= 5 && T <= 1) { k = "soft"; pts = 3; }
        else if (T > 1) { k = "wet"; pts = 1.5; }
        double p = depth < 20 ? 0 : Math.min(4, (depth - 20) / 30 * 4);
        p += pts;
        double w = 3.0, g = or0(h.gust[i]);
        int wc = h.code[i];
        if (g > 70) w -= 2.5; else if (g > 50) w -= 1.5; else if (g > 35) w -= 0.6;
        if (wc == 45 || wc == 48) w -= 1;
        if (wc == 75 || wc == 86) w -= 0.8;
        if (wc == 56 || wc == 57 || wc == 66 || wc == 67 || wc == 65 || wc == 82 || wc == 95 || wc == 96 || wc == 99) w -= 1.5;
        p += Math.max(0, w);
        if (depth < 20) p = Math.min(p, 2);
        Score s = new Score();
        s.v = Math.round(p * 10) / 10.0;
        s.kind = k;
        s.depth = depth;
        s.fresh48 = fresh48;
        return s;
    }

    // ---------- download ----------
    static String read(InputStream in) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        return b.toString(StandardCharsets.UTF_8.name());
    }

    static String get(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("User-Agent", "12SledRadar-Android-widget");
        try (InputStream in = c.getInputStream()) {
            return read(in);
        } finally {
            c.disconnect();
        }
    }

    static double[] nums(JSONArray a) {
        double[] out = new double[a.length()];
        for (int i = 0; i < out.length; i++) out[i] = a.isNull(i) ? Double.NaN : a.optDouble(i, Double.NaN);
        return out;
    }

    static int[] ints(JSONArray a) {
        int[] out = new int[a.length()];
        for (int i = 0; i < out.length; i++) out[i] = a.isNull(i) ? 0 : a.optInt(i, 0);
        return out;
    }

    static final class Day {
        long date;
        double score = Double.NaN, snow, tmin = Double.NaN, tmax = Double.NaN;
        int code;
    }

    static final class Entry {
        Spot spot;
        String name;
        boolean imp, ok;
        Score score;
        double temp = Double.NaN, gust = Double.NaN, next24 = Double.NaN, change24 = Double.NaN;
        int code;
        long sunset, updated;
        String window;
        boolean windowToday = true;
        List<Day> days = new ArrayList<>();
        int rrN, rrUp, rrDn;
        String rrTags = "";
    }

    static Entry load(Context c, Spot s) {
        Entry e = new Entry();
        e.spot = s;
        e.name = name(c, s);
        e.imp = "us".equals(s.r);
        e.updated = System.currentTimeMillis();
        try {
            String u = String.format(Locale.US,
                "https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f&hourly=snow_depth,snowfall,rain,temperature_2m,wind_gusts_10m,weather_code" +
                "&daily=sunrise,sunset,snowfall_sum,temperature_2m_max,temperature_2m_min,weather_code,wind_gusts_10m_max&past_days=3&forecast_days=6&timezone=auto&timeformat=unixtime",
                s.lat, s.lon);
            // Try twice; if the network is slow or down, show the last forecast we got for this spot.
            String body = null;
            for (int k = 0; k < 2 && body == null; k++) {
                try { body = get(u); } catch (Exception ex) { android.util.Log.w("SledRadar", "forecast try " + (k + 1) + " failed for " + s.id + ": " + ex); }
            }
            SharedPreferences p = prefs(c);
            if (body != null) p.edit().putString("fc_" + s.id, body).putLong("fct_" + s.id, e.updated).apply();
            else {
                body = p.getString("fc_" + s.id, null);
                e.updated = p.getLong("fct_" + s.id, e.updated);
                if (body == null) return e;
            }
            JSONObject f = new JSONObject(body);
            JSONObject ho = f.getJSONObject("hourly"), dd = f.getJSONObject("daily");
            Hourly h = new Hourly();
            h.time = nums(ho.getJSONArray("time"));
            h.depth = nums(ho.getJSONArray("snow_depth"));
            h.snowfall = nums(ho.getJSONArray("snowfall"));
            h.rain = nums(ho.getJSONArray("rain"));
            h.temp = nums(ho.getJSONArray("temperature_2m"));
            h.gust = nums(ho.getJSONArray("wind_gusts_10m"));
            h.code = ints(ho.getJSONArray("weather_code"));
            int n = h.time.length;
            if (n == 0) return e;
            double now = System.currentTimeMillis() / 1000.0, off = f.optInt("utc_offset_seconds", 0);
            int i = 0;
            for (int k = 0; k < n; k++) if (h.time[k] <= now) i = k;
            e.score = scoreAt(h, i);
            e.temp = h.temp[i];
            e.gust = h.gust[i];
            e.code = h.code[i];
            double[] dt = nums(dd.getJSONArray("time")), rise = nums(dd.getJSONArray("sunrise")), set = nums(dd.getJSONArray("sunset"));
            double[] dsnow = nums(dd.getJSONArray("snowfall_sum")), dmax = nums(dd.getJSONArray("temperature_2m_max")), dmin = nums(dd.getJSONArray("temperature_2m_min"));
            int[] dcode = ints(dd.getJSONArray("weather_code"));
            double todayStart = Math.floor((now + off) / 86400) * 86400 - off;
            int sk = -1;
            for (int k = 0; k < dt.length; k++) {
                if (dt[k] < todayStart - 1) continue;
                if (sk < 0) sk = k;
                if (e.days.size() >= 5) continue;
                Day d = new Day();
                d.date = (long) dt[k];
                double noon = dt[k] + 12 * 3600;
                for (int j = 0; j < n; j++) if (Math.abs(h.time[j] - noon) < 1800) { d.score = scoreAt(h, j).v; break; }
                d.snow = or0(dsnow[k]);
                d.tmin = dmin[k];
                d.tmax = dmax[k];
                d.code = dcode[k];
                e.days.add(d);
            }
            if (sk >= 0 && !Double.isNaN(set[sk])) e.sunset = (long) set[sk];
            e.next24 = i + 1 < n ? sum(h.snowfall, i + 1, Math.min(n - 1, i + 24)) : 0;
            if (i >= 24) e.change24 = or0(h.depth[i]) * 100 - or0(h.depth[i - 24]) * 100;
            if (sk >= 0) {
                if (e.sunset > 0 && now < e.sunset - 1800) e.window = best(c, h, rise, set, sk, now);
                else { e.window = best(c, h, rise, set, sk + 1, now); e.windowToday = false; }
            }
            e.ok = true;
        } catch (Exception ex) {
            android.util.Log.w("SledRadar", "widget forecast failed for " + s.id, ex);
        }
        try {
            JSONObject o = new JSONObject(get("https://api.12apphub.com/api/rr?spots=" + s.id));
            JSONObject t = o.getJSONObject("totals").getJSONObject(s.id);
            e.rrN = t.optInt("n");
            e.rrUp = t.optInt("up");
            e.rrDn = t.optInt("dn");
            JSONObject tags = t.optJSONObject("tags");
            if (tags != null) {
                List<String> keys = new ArrayList<>();
                java.util.Iterator<String> it = tags.keys();
                while (it.hasNext()) keys.add(it.next());
                keys.sort((a, b) -> tags.optInt(b) - tags.optInt(a));
                StringBuilder sb = new StringBuilder();
                for (int k = 0; k < Math.min(3, keys.size()); k++) {
                    String ic = TAG_ICON.get(keys.get(k));
                    if (ic != null) sb.append(ic);
                }
                e.rrTags = sb.toString();
            }
        } catch (Exception ignored) {}
        return e;
    }

    // Best riding window in daylight (score ≥ 5, within 0.7 of the day's best), like the app.
    private static String best(Context c, Hourly h, double[] rise, double[] set, int dayIdx, double now) {
        if (dayIdx >= rise.length || Double.isNaN(rise[dayIdx]) || Double.isNaN(set[dayIdx])) return null;
        List<Integer> idx = new ArrayList<>();
        for (int k = 0; k < h.time.length; k++) if (h.time[k] >= Math.max(rise[dayIdx], now - 3600) && h.time[k] <= set[dayIdx] - 1800) idx.add(k);
        if (idx.isEmpty()) return null;
        double[] sc = new double[idx.size()];
        double top = -1;
        for (int k = 0; k < sc.length; k++) { sc[k] = scoreAt(h, idx.get(k)).v; top = Math.max(top, sc[k]); }
        if (top < 5) return "";
        double thr = Math.max(5, top - 0.7);
        int bs = 0, bl = 0, cs = 0, cl = 0;
        for (int k = 0; k < sc.length; k++) {
            if (sc[k] >= thr) { if (cl == 0) cs = k; cl++; if (cl > bl) { bl = cl; bs = cs; } } else cl = 0;
        }
        java.text.DateFormat tf = java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT, locale(c));
        long a = (long) h.time[idx.get(bs)] * 1000, b = ((long) h.time[idx.get(bs + bl - 1)] + 3600) * 1000;
        return tf.format(new java.util.Date(a)) + "–" + tf.format(new java.util.Date(b));
    }

    static final Map<String, String> TAG_ICON = new HashMap<>();
    static {
        String[][] t = { { "powder", "❄️" }, { "packed", "🛷" }, { "crust", "🧊" }, { "wet", "💧" }, { "deep", "📏" }, { "drift", "🌬️" },
            { "thin", "🪨" }, { "water", "🌊" }, { "fog", "🌫️" }, { "closed", "⛔" } };
        for (String[] p : t) TAG_ICON.put(p[0], p[1]);
    }

    static String wx(int code) {
        if (code == 0) return "☀️";
        if (code == 1 || code == 2) return "🌤️";
        if (code == 3) return "☁️";
        if (code == 45 || code == 48) return "🌫️";
        if (code >= 51 && code <= 57) return "🌦️";
        if (code >= 61 && code <= 67) return "🌧️";
        if ((code >= 71 && code <= 77) || code == 85 || code == 86) return "🌨️";
        if (code >= 80 && code <= 82) return "🌧️";
        if (code >= 95) return "⛈️";
        return "☁️";
    }

    // ---------- formatting ----------
    static String len(boolean imp, double cm) {
        if (Double.isNaN(cm)) return "–";
        return imp ? Math.round(cm / 2.54) + " in" : Math.round(cm) + " cm";
    }

    static String temp(boolean imp, double c) {
        if (Double.isNaN(c)) return "–";
        return (imp ? Math.round(c * 9 / 5 + 32) : Math.round(c)) + "°";
    }

    static String speed(boolean imp, double k) {
        if (Double.isNaN(k)) return "–";
        return imp ? Math.round(k / 1.609) + " mph" : Math.round(k) + " km/h";
    }

    static String one(double v) {
        return String.format(Locale.US, "%.1f", v);
    }

    static int color(double v) {
        if (Double.isNaN(v)) return 0xFF8A94A0;
        return v >= 7 ? 0xFF1A8A4A : v >= 4.5 ? 0xFFD49900 : 0xFFC72929;
    }
}
