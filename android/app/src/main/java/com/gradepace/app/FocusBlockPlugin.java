package com.gradepace.app;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.List;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/** Blocks distracting apps during a focus session. Called from src/lib/appBlock.ts. */
@CapacitorPlugin(name = "FocusBlock")
public class FocusBlockPlugin extends Plugin {

    /** Opening the app also puts right whatever Android stopped while it was closed. */
    @Override
    public void load() {
        FocusRunner.settle(getContext());
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject out = new JSObject();
        out.put("usage", FocusRunner.canSeeApps(getContext()));
        out.put("overlay", Settings.canDrawOverlays(getContext()));
        out.put("alarms", FocusRunner.canStartOnTime(getContext()));
        call.resolve(out);
    }

    /** Opens the Android settings page for `kind`: "usage", "overlay" or "alarms". */
    @PluginMethod
    public void openSettings(PluginCall call) {
        String kind = call.getString("kind", "");
        String action = Settings.ACTION_USAGE_ACCESS_SETTINGS;
        if ("overlay".equals(kind)) action = Settings.ACTION_MANAGE_OVERLAY_PERMISSION;
        if ("alarms".equals(kind) && Build.VERSION.SDK_INT >= 31) action = Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM;
        Uri app = Uri.parse("package:" + getContext().getPackageName());
        try {
            getActivity().startActivity(new Intent(action, app));
        } catch (ActivityNotFoundException e) {
            // Some phones only have the full list, not a page per app.
            try {
                getActivity().startActivity(new Intent(action));
            } catch (ActivityNotFoundException none) {
                call.reject("This phone doesn't have that setting.", "NO_SETTING");
                return;
            }
        }
        call.resolve();
    }

    /** Apps with an icon on this phone, except the ones that must always open. */
    @PluginMethod
    public void apps(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        Set<String> skip = FocusApps.alwaysOpen(getContext());
        JSArray apps = new JSArray();
        for (ResolveInfo info : pm.queryIntentActivities(FocusApps.launcher(), 0)) {
            String name = info.activityInfo.packageName;
            if (!skip.add(name)) continue;
            JSObject app = new JSObject();
            app.put("id", name);
            app.put("label", info.activityInfo.applicationInfo.loadLabel(pm).toString());
            apps.put(app);
        }
        JSObject out = new JSObject();
        out.put("apps", apps);
        call.resolve(out);
    }

    @PluginMethod
    public void start(PluginCall call) {
        Context context = getContext();
        if (!FocusRunner.canBlock(context)) {
            call.reject("App blocking isn't turned on yet.", "NOT_ALLOWED");
            return;
        }
        Long endsAt = call.getLong("endsAt");
        if (endsAt == null || endsAt <= System.currentTimeMillis()) {
            call.reject("The session is already over.", "OVER");
            return;
        }
        try {
            Set<String> packages = FocusStore.strings(call.getArray("packages", new JSArray()));
            boolean games = Boolean.TRUE.equals(call.getBoolean("games", false));
            String strictness = call.getString("strictness", FocusRules.FIRM);
            List<long[]> breaks = FocusStore.pairs(call.getArray("breaks", new JSArray()));
            FocusRunner.begin(context, new FocusRules(endsAt, strictness, FocusApps.toBlock(context, packages, games), breaks));
        } catch (JSONException e) {
            call.reject("That session couldn't be read.", "BAD_SESSION", e);
            return;
        }
        askForNotifications();
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        FocusRunner.end(getContext());
        call.resolve();
    }

    /** The focus times that start on their own, even with the app closed. */
    @PluginMethod
    public void schedule(PluginCall call) {
        try {
            JSONObject times = new JSONObject()
                .put("items", call.getArray("items", new JSArray()))
                .put("strictness", call.getString("strictness", FocusRules.FIRM))
                .put("packages", call.getArray("packages", new JSArray()))
                .put("games", Boolean.TRUE.equals(call.getBoolean("games", false)));
            boolean changed = FocusRunner.setTimes(getContext(), times);
            if (changed && !FocusStore.times(getContext()).items.isEmpty()) askForNotifications();
        } catch (JSONException e) {
            call.reject("Those focus times couldn't be read.", "BAD_TIMES", e);
            return;
        }
        call.resolve();
    }

    /** The countdown notification is a nice extra: blocking works without it. */
    private void askForNotifications() {
        if (Build.VERSION.SDK_INT < 33) return;
        String permission = Manifest.permission.POST_NOTIFICATIONS;
        if (ContextCompat.checkSelfPermission(getContext(), permission) == PackageManager.PERMISSION_GRANTED) return;
        ActivityCompat.requestPermissions(getActivity(), new String[] { permission }, 7301);
    }
}
