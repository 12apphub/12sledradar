package com.apphub12.sledradar;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.RemoteViews;

// Test builds only. Shows the widget in its small, medium and large size for a spot
// (adb: am start -n com.apphub12.sledradar/.WidgetPreviewActivity --es spot <id> --es lang <lang>).
public class WidgetPreviewActivity extends Activity {

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        float dp = getResources().getDisplayMetrics().density;
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xFF4A7FB0);
        root.setPadding((int) (16 * dp), (int) (48 * dp), (int) (16 * dp), (int) (16 * dp));
        setContentView(root);
        String lang = getIntent().getStringExtra("lang");
        if (lang != null) WidgetData.setPref(this, "lang", lang);
        String id = getIntent().getStringExtra("spot");
        new Thread(() -> {
            WidgetData.Spot s = WidgetData.find(this, id);
            if (s == null) s = WidgetData.spotFor(this, -1);
            WidgetData.Entry e = WidgetData.load(this, s);
            runOnUiThread(() -> {
                add(root, SledWidget.build(this, e, true, false, 1), 170, 170, dp);
                add(root, SledWidget.build(this, e, false, false, 2), 360, 170, dp);
                add(root, SledWidget.build(this, e, false, true, 3), 360, 250, dp);
            });
        }).start();
    }

    private void add(LinearLayout root, RemoteViews rv, int w, int h, float dp) {
        FrameLayout f = new FrameLayout(this);
        View v = rv.apply(this, f);
        f.addView(v, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams((int) (w * dp), (int) (h * dp));
        lp.bottomMargin = (int) (14 * dp);
        root.addView(f, lp);
    }
}
