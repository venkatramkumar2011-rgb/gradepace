package com.gradepace.app;

import android.Manifest;
import android.app.AppOpsManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import android.telecom.TelecomManager;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONException;

/** Blocks distracting apps during a focus session. Called from src/lib/appBlock.ts. */
@CapacitorPlugin(name = "FocusBlock")
public class FocusBlockPlugin extends Plugin {

    static boolean canSeeApps(Context context) {
        AppOpsManager ops = (AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
        int uid = Process.myUid();
        String name = context.getPackageName();
        int mode = Build.VERSION.SDK_INT >= 29
            ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, uid, name)
            : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, uid, name);
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject out = new JSObject();
        out.put("usage", canSeeApps(getContext()));
        out.put("overlay", Settings.canDrawOverlays(getContext()));
        call.resolve(out);
    }

    /** Opens the Android settings page for `kind`: "usage" or "overlay". */
    @PluginMethod
    public void openSettings(PluginCall call) {
        String action = "overlay".equals(call.getString("kind"))
            ? Settings.ACTION_MANAGE_OVERLAY_PERMISSION
            : Settings.ACTION_USAGE_ACCESS_SETTINGS;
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
        Set<String> skip = alwaysOpen();
        JSArray apps = new JSArray();
        for (ResolveInfo info : pm.queryIntentActivities(launcher(), 0)) {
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
        if (!canSeeApps(context) || !Settings.canDrawOverlays(context)) {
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
            if (Boolean.TRUE.equals(call.getBoolean("games", false))) packages.addAll(games());
            packages.removeAll(alwaysOpen());
            String strictness = call.getString("strictness", FocusRules.FIRM);
            FocusStore.save(
                context,
                new FocusRules(endsAt, strictness, packages, FocusStore.pairs(call.getArray("breaks", new JSArray())))
            );
        } catch (JSONException e) {
            call.reject("That session couldn't be read.", "BAD_SESSION", e);
            return;
        }
        askForNotifications();
        ContextCompat.startForegroundService(context, new Intent(context, FocusBlockService.class));
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        FocusStore.clear(getContext());
        getContext().stopService(new Intent(getContext(), FocusBlockService.class));
        call.resolve();
    }

    private static Intent launcher() {
        return new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
    }

    private Set<String> games() {
        PackageManager pm = getContext().getPackageManager();
        Set<String> out = new HashSet<>();
        for (ResolveInfo info : pm.queryIntentActivities(launcher(), 0)) {
            if (info.activityInfo.applicationInfo.category == ApplicationInfo.CATEGORY_GAME) out.add(info.activityInfo.packageName);
        }
        return out;
    }

    /** GradePace, the home screen, Settings and the phone app: never blocked, even in Locked. */
    private Set<String> alwaysOpen() {
        Context context = getContext();
        PackageManager pm = context.getPackageManager();
        Set<String> out = new HashSet<>();
        out.add(context.getPackageName());
        out.add("com.android.settings");
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        for (ResolveInfo info : pm.queryIntentActivities(home, 0)) out.add(info.activityInfo.packageName);
        TelecomManager telecom = (TelecomManager) context.getSystemService(Context.TELECOM_SERVICE);
        if (telecom != null && telecom.getDefaultDialerPackage() != null) out.add(telecom.getDefaultDialerPackage());
        return out;
    }

    /** The countdown notification is a nice extra: blocking works without it. */
    private void askForNotifications() {
        if (Build.VERSION.SDK_INT < 33) return;
        String permission = Manifest.permission.POST_NOTIFICATIONS;
        if (ContextCompat.checkSelfPermission(getContext(), permission) == PackageManager.PERMISSION_GRANTED) return;
        ActivityCompat.requestPermissions(getActivity(), new String[] { permission }, 7301);
    }
}
