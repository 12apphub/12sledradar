package com.apphub12.sledradar;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.util.HashMap;
import java.util.Map;

// Downloads the forecast for each widget's spot and redraws it (WorkManager: on demand and about once an hour).
public class WidgetWorker extends Worker {

    public WidgetWorker(@NonNull Context c, @NonNull WorkerParameters p) {
        super(c, p);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        Map<String, WidgetData.Entry> done = new HashMap<>();
        for (int id : SledWidget.ids(c)) {
            WidgetData.Spot s = WidgetData.spotFor(c, id);
            if (s == null) continue;
            WidgetData.Entry e = done.get(s.id);
            if (e == null) {
                e = WidgetData.load(c, s);
                done.put(s.id, e);
            }
            try {
                SledWidget.render(c, id, e);
            } catch (Exception ignored) {}
        }
        return Result.success();
    }
}
