package com.gradepace.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;
import org.json.JSONObject;

/** Hands the Home Screen widget what to show. Called from src/lib/homeWidget.ts. */
@CapacitorPlugin(name = "HomeWidget")
public class HomeWidgetPlugin extends Plugin {

    /** `snapshot`: JSON text, read by NextUpWidget. */
    @PluginMethod
    public void update(PluginCall call) {
        String snapshot = call.getString("snapshot", "");
        try {
            new JSONObject(snapshot).getJSONArray("due");
        } catch (JSONException e) {
            call.reject("That couldn't be read.", "BAD_SNAPSHOT");
            return;
        }
        NextUpWidget.save(getContext(), snapshot);
        call.resolve();
    }

    /** Signed out: the widget forgets the grades too. */
    @PluginMethod
    public void clear(PluginCall call) {
        NextUpWidget.save(getContext(), null);
        call.resolve();
    }
}
