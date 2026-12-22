package com.gradepace.app;

import android.app.AlarmManager;
import android.app.AppOpsManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import java.time.ZoneId;
import java.util.Collections;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Starts and stops blocking, for sessions the student starts and for focus times that
 * start on their own. The same rules as FocusState in ios/App/Shared/FocusRules.swift.
 *
 * Android only lets a closed app start its blocking service from an exact alarm, which
 * the student allows once in Settings ("Alarms & reminders"). Without it, the focus time
 * is a notification to tap instead.
 */
final class FocusRunner {

    private FocusRunner() {}

    /** Both settings blocking needs are on. */
    static boolean canBlock(Context context) {
        return canSeeApps(context) && Settings.canDrawOverlays(context);
    }

    static boolean canStartOnTime(Context context) {
        return Build.VERSION.SDK_INT < 31 || context.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    static boolean canSeeApps(Context context) {
        AppOpsManager ops = (AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
        int uid = Process.myUid();
        String name = context.getPackageName();
        int mode = Build.VERSION.SDK_INT >= 29
            ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, uid, name)
            : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, uid, name);
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    /** A session started in the app. It takes the place of any focus time it starts in. */
    static synchronized void begin(Context context, FocusRules session) throws JSONException {
        long now = System.currentTimeMillis();
        FocusStore.Times times = FocusStore.times(context);
        FocusStore.saveHandled(context, FocusTimes.handle(times.items, FocusStore.handled(context), now, ZoneId.systemDefault()));
        FocusStore.save(context, session);
        settle(context);
    }

    /** The app's session ended. A focus time that started on its own keeps going. */
    static synchronized void end(Context context) {
        FocusRules running = FocusStore.load(context);
        if (running == null || running.schedule == null) stop(context);
        settle(context);
    }

    /** False when these are the focus times it already had. */
    static synchronized boolean setTimes(Context context, JSONObject times) throws JSONException {
        boolean changed = FocusStore.saveTimes(context, times);
        if (changed) {
            FocusRules running = FocusStore.load(context);
            // Locked can't be loosened halfway through.
            if (running != null && running.schedule != null && !FocusRules.LOCKED.equals(running.strictness)) stop(context);
        }
        settle(context);
        return changed;
    }

    /** Keeps a session going, or starts a focus time that is open now, and sets the alarm for the next one. */
    static synchronized void settle(Context context) {
        setAlarm(context);
        FocusRules running = FocusStore.load(context);
        if (running == null && canBlock(context)) running = openTime(context);
        if (running == null) return;
        try {
            ContextCompat.startForegroundService(context, new Intent(context, FocusBlockService.class));
        } catch (IllegalStateException e) {
            // Android wouldn't let it start from the background. Opening GradePace starts it.
            if (running.schedule != null) FocusStore.clear(context);
        }
    }

    /** The alarm for a focus time went off. If blocking can't start from here, a notification asks for a tap. */
    static synchronized void focusTime(Context context) {
        settle(context);
        FocusTimes.Open open = open(context);
        if (open != null && FocusStore.load(context) == null) FocusBlockService.remind(context, open.endsAt);
    }

    /** The focus time that is open now as a running session, saved, or null. */
    static synchronized FocusRules openTime(Context context) {
        FocusTimes.Open open = open(context);
        if (open == null) return null;
        FocusStore.Times times = FocusStore.times(context);
        FocusRules rules = new FocusRules(
            open.endsAt,
            times.strictness,
            FocusApps.toBlock(context, times.packages, times.games),
            Collections.emptyList(),
            open.item.id
        );
        try {
            FocusStore.save(context, rules);
        } catch (JSONException e) {
            return null;
        }
        return rules;
    }

    private static FocusTimes.Open open(Context context) {
        return FocusTimes.open(FocusStore.times(context).items, FocusStore.handled(context), System.currentTimeMillis(), ZoneId.systemDefault());
    }

    private static void stop(Context context) {
        FocusStore.clear(context);
        context.stopService(new Intent(context, FocusBlockService.class));
    }

    private static void setAlarm(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        Intent wake = new Intent(context, FocusWakeReceiver.class).setAction(FocusWakeReceiver.FOCUS_TIME);
        PendingIntent alarm = PendingIntent.getBroadcast(context, 0, wake, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        long next = FocusTimes.next(FocusStore.times(context).items, System.currentTimeMillis(), ZoneId.systemDefault());
        if (next < 0) alarms.cancel(alarm);
        else if (canStartOnTime(context)) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, alarm);
        else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, alarm);
    }
}
