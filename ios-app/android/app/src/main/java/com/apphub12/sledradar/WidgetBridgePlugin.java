package com.apphub12.sledradar;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// JS: Capacitor.Plugins.WidgetBridge.set({lang, spot}). Same call as on iPhone.
// Saves the values for the widget and redraws it when something changed.
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    @PluginMethod
    public void set(PluginCall call) {
        boolean changed = false;
        for (String k : new String[] { "lang", "spot" }) {
            String v = call.getString(k);
            if (v != null && !v.equals(WidgetData.pref(getContext(), k))) {
                WidgetData.setPref(getContext(), k, v);
                changed = true;
            }
        }
        if (changed) SledWidget.refresh(getContext());
        JSObject r = new JSObject();
        r.put("ok", true);
        call.resolve(r);
    }
}
