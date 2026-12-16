package com.apphub12.sledradar;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

// Spot picker for the widget (shown when the widget is placed or when the rider opens its settings).
public class WidgetConfigActivity extends Activity {

    private int widgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
    private final List<WidgetData.Spot> shown = new ArrayList<>();
    private ArrayAdapter<String> adapter;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        setResult(RESULT_CANCELED);
        Bundle ex = getIntent().getExtras();
        if (ex != null) widgetId = ex.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) { finish(); return; }

        float dp = getResources().getDisplayMetrics().density;
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding((int) (16 * dp), (int) (40 * dp), (int) (16 * dp), (int) (8 * dp));
        root.setBackgroundColor(0xFFFFFFFF);
        TextView title = new TextView(this);
        title.setText("❄ 12 SledRadar");
        title.setTextSize(20);
        title.setTextColor(0xFF0B1B2B);
        root.addView(title);
        EditText q = new EditText(this);
        q.setHint("🔍");
        q.setSingleLine(true);
        root.addView(q, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        ListView list = new ListView(this);
        adapter = new ArrayAdapter<>(this, android.R.layout.simple_list_item_1, new ArrayList<>());
        list.setAdapter(adapter);
        root.addView(list, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);
        filter("");
        q.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            public void onTextChanged(CharSequence s, int a, int b, int c) { filter(s.toString()); }
            public void afterTextChanged(Editable s) {}
        });
        list.setOnItemClickListener((p, v, pos, id) -> pick(shown.get(pos)));
    }

    private void filter(String q) {
        String s = q.trim().toLowerCase(Locale.ROOT);
        shown.clear();
        for (WidgetData.Spot x : WidgetData.spots(this)) {
            String n = WidgetData.name(this, x);
            if (s.isEmpty() || n.toLowerCase(Locale.ROOT).contains(s) || x.en.toLowerCase(Locale.ROOT).contains(s)) shown.add(x);
        }
        shown.sort((a, b) -> WidgetData.name(this, a).compareToIgnoreCase(WidgetData.name(this, b)));
        List<String> names = new ArrayList<>();
        for (WidgetData.Spot x : shown) names.add(WidgetData.name(this, x));
        adapter.clear();
        adapter.addAll(names);
    }

    private void pick(WidgetData.Spot s) {
        WidgetData.prefs(this).edit().putString("w" + widgetId, s.id).apply();
        SledWidget.refresh(this);
        setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId));
        finish();
    }
}
