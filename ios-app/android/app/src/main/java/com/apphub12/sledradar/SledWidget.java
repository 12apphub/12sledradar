package com.apphub12.sledradar;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.Constraints;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import java.text.DateFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.concurrent.TimeUnit;

// 12 SledRadar home-screen widget for Android: the same 0–10 riding score as the app, snow, new snow,
// temperature, gusts, best riding window, rider reports and a 5-day outlook. Tapping opens the spot in the app.
// The rider can pick a spot (long-press → widget settings); otherwise it follows the last spot opened in the app.
public class SledWidget extends AppWidgetProvider {

    static final int[] DAY_D = { R.id.d0, R.id.d1, R.id.d2, R.id.d3, R.id.d4 };
    static final int[] DAY_S = { R.id.ds0, R.id.ds1, R.id.ds2, R.id.ds3, R.id.ds4 };
    static final int[] DAY_N = { R.id.dn0, R.id.dn1, R.id.dn2, R.id.dn3, R.id.dn4 };

    // Redraw all widgets soon (after the app changed language/spot, or a spot was picked).
    static void refresh(Context c) {
        Constraints net = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        WorkManager.getInstance(c).enqueueUniqueWork("sledwidget-now", ExistingWorkPolicy.REPLACE,
            new OneTimeWorkRequest.Builder(WidgetWorker.class).setConstraints(net).build());
    }

    static void schedule(Context c) {
        Constraints net = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("sledwidget-hourly", ExistingPeriodicWorkPolicy.KEEP,
            new PeriodicWorkRequest.Builder(WidgetWorker.class, 60, TimeUnit.MINUTES).setConstraints(net).build());
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        schedule(c);
        refresh(c);
    }

    @Override
    public void onEnabled(Context c) {
        schedule(c);
    }

    @Override
    public void onDisabled(Context c) {
        WorkManager.getInstance(c).cancelUniqueWork("sledwidget-hourly");
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        refresh(c);
    }

    @Override
    public void onDeleted(Context c, int[] ids) {
        for (int id : ids) WidgetData.prefs(c).edit().remove("w" + id).apply();
    }

    static int[] ids(Context c) {
        return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, SledWidget.class));
    }

    static PendingIntent open(Context c, String spotId, int id) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("sledradar://spot/" + (spotId == null ? "" : spotId)), c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void render(Context c, int id, WidgetData.Entry e) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        Bundle o = m.getAppWidgetOptions(id);
        int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250), h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 180);
        m.updateAppWidget(id, build(c, e, w < 200, h >= 170, id));
    }

    static RemoteViews build(Context c, WidgetData.Entry e, boolean small, boolean tall, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.sled_widget);
        boolean imp = e.imp;
        double sv = e.score == null ? Double.NaN : e.score.v;
        v.setImageViewBitmap(R.id.ring, ring(sv, small ? 112 : 132));
        v.setTextViewText(R.id.name, small ? WidgetData.shortName(c, e.spot) : e.name);
        v.setTextViewText(R.id.kind, e.score == null ? "" : WidgetData.kind(c, e.score.kind));
        v.setTextColor(R.id.kind, WidgetData.color(sv));
        DateFormat tf = DateFormat.getTimeInstance(DateFormat.SHORT, WidgetData.locale(c));
        v.setTextViewText(R.id.updated, WidgetData.x(c, 4) + " " + tf.format(new Date(e.updated)));
        v.setViewVisibility(R.id.updated, small ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.temp, WidgetData.wx(e.code) + " " + WidgetData.temp(imp, e.temp));
        v.setTextViewText(R.id.gust, "💨 " + WidgetData.speed(imp, e.gust));

        // snow numbers
        double depth = e.score == null ? Double.NaN : e.score.depth, fresh = e.score == null ? Double.NaN : e.score.fresh48;
        v.setTextViewText(R.id.s1v, WidgetData.len(imp, depth));
        v.setTextViewText(R.id.s1l, WidgetData.t(c, 0));
        v.setTextViewText(R.id.s2v, "+" + WidgetData.len(imp, fresh));
        v.setTextViewText(R.id.s2l, WidgetData.t(c, 1));
        v.setTextViewText(R.id.s3v, "+" + WidgetData.len(imp, e.next24));
        v.setTextViewText(R.id.s3l, WidgetData.x(c, 0));
        String ch = Double.isNaN(e.change24) ? "–" : (e.change24 >= 0 ? "+" : "−") + WidgetData.len(imp, Math.abs(e.change24));
        v.setTextViewText(R.id.s4v, ch);
        v.setTextColor(R.id.s4v, !Double.isNaN(e.change24) && e.change24 < 0 ? 0xFFC72929 : 0xFF0B1B2B);
        v.setTextViewText(R.id.s4l, WidgetData.x(c, 1));
        // Small size: no room for the weather column next to the name, so weather takes the 3rd number's place.
        v.setViewVisibility(R.id.nowbox, small || !e.ok ? View.GONE : View.VISIBLE);
        if (small) {
            v.setTextViewText(R.id.s3v, WidgetData.wx(e.code) + WidgetData.temp(imp, e.temp));
            v.setTextColor(R.id.s3v, 0xFF0B1B2B);
            v.setTextViewText(R.id.s3l, "💨 " + WidgetData.speed(imp, e.gust));
        }
        v.setViewVisibility(R.id.s4, small ? View.GONE : View.VISIBLE);

        // best window + rider reports
        String win = "";
        if (e.window != null) {
            if (e.window.isEmpty()) win = WidgetData.x(c, 5);
            else if (e.windowToday) win = "⏱ " + (small ? "" : WidgetData.x(c, 3) + ": ") + e.window;
            else {
                String day = e.days.size() > 1 ? new SimpleDateFormat("EEE", WidgetData.locale(c)).format(new Date(e.days.get(1).date * 1000)) : "";
                win = "⏱ " + (small ? day : WidgetData.t(c, 6) + " " + day) + ": " + e.window;
            }
        }
        v.setTextViewText(R.id.window, win);
        v.setViewVisibility(R.id.window, win.isEmpty() ? View.GONE : View.VISIBLE);
        String rr = e.rrN > 0 ? (small ? "🛷 " + e.rrN + " " + e.rrTags : "🛷 " + e.rrN + " " + WidgetData.t(c, 5) + " " + e.rrTags + "  👍" + e.rrUp + " 👎" + e.rrDn) : "";
        v.setTextViewText(R.id.riders, rr);
        v.setViewVisibility(R.id.riders, rr.isEmpty() || (small && !win.isEmpty()) ? View.GONE : View.VISIBLE);

        // 5 days
        SimpleDateFormat df = new SimpleDateFormat("EEE", WidgetData.locale(c));
        for (int k = 0; k < 5; k++) {
            if (k < e.days.size()) {
                WidgetData.Day d = e.days.get(k);
                v.setTextViewText(DAY_D[k], df.format(new Date(d.date * 1000)));
                v.setTextViewText(DAY_S[k], Double.isNaN(d.score) ? "–" : WidgetData.one(d.score));
                v.setTextColor(DAY_S[k], WidgetData.color(d.score));
                v.setTextViewText(DAY_N[k], WidgetData.wx(d.code) + (d.snow >= 0.5 ? " " + WidgetData.len(imp, d.snow) : ""));
                v.setViewVisibility(DAY_D[k], View.VISIBLE);
            } else {
                v.setTextViewText(DAY_D[k], "");
                v.setTextViewText(DAY_S[k], "");
                v.setTextViewText(DAY_N[k], "");
            }
        }
        v.setViewVisibility(R.id.days, tall && !small && !e.days.isEmpty() ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.stats, e.ok ? View.VISIBLE : View.GONE);
        v.setOnClickPendingIntent(R.id.root, open(c, e.spot.id, id));
        return v;
    }

    // Score ring: grey track, coloured arc for the score out of 10, the number in the middle.
    static Bitmap ring(double v, int px) {
        Bitmap b = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        float sw = px * 0.11f;
        RectF r = new RectF(sw / 2, sw / 2, px - sw / 2, px - sw / 2);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(sw);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setColor(0xFFE3ECF4);
        cv.drawArc(r, 0, 360, false, p);
        if (!Double.isNaN(v)) {
            p.setColor(WidgetData.color(v));
            cv.drawArc(r, -90, (float) (360 * Math.max(0.02, Math.min(1, v / 10))), false, p);
        }
        Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
        t.setColor(0xFF0B1B2B);
        t.setTextAlign(Paint.Align.CENTER);
        t.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        t.setTextSize(px * 0.34f);
        String s = Double.isNaN(v) ? "–" : WidgetData.one(v);
        Paint.FontMetrics fm = t.getFontMetrics();
        cv.drawText(s, px / 2f, px / 2f - (fm.ascent + fm.descent) / 2, t);
        return b;
    }
}
