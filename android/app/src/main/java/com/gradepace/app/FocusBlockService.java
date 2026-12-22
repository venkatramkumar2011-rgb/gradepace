package com.gradepace.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;

/**
 * Runs for as long as a focus session does. Twice a second it checks which app is
 * open, and covers a blocked one with the focus screen (FocusShield). Which app is
 * open is only compared with the block list: it is never saved or sent anywhere.
 */
public class FocusBlockService extends Service {

    private static final String CHANNEL = "focus";
    private static final int RUNNING = 71;
    private static final int DONE = 72;
    private static final long TICK_MS = 500;
    /** Time for GradePace to open after "Back to studying" before checking again. */
    private static final long LEAVE_MS = 1_500;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable tick = this::check;
    private FocusRules rules;
    private FocusShield shield;
    private String openApp;
    private long readUntil;
    private long leavingUntil;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        rules = FocusStore.load(this);
        channel();
        // Android requires the notification straight away, even if there's nothing to do.
        Notification notification = running();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(RUNNING, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(RUNNING, notification);
        }
        if (rules == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (shield == null) shield = new FocusShield(this);
        openApp = null;
        readUntil = System.currentTimeMillis() - 10 * 60_000L;
        handler.removeCallbacks(tick);
        handler.post(tick);
        return START_STICKY;
    }

    private void check() {
        long now = System.currentTimeMillis();
        if (rules.over(now)) {
            finish();
            return;
        }
        boolean awake = ((PowerManager) getSystemService(Context.POWER_SERVICE)).isInteractive();
        if (awake) {
            readOpenApp(now);
            boolean block = rules.blocks(openApp, now) && Settings.canDrawOverlays(this);
            if (!block) shield.hide();
            else if (now >= leavingUntil) shield.show(openApp, rules, this::leave, this::pass);
        }
        handler.postDelayed(tick, awake ? TICK_MS : 4 * TICK_MS);
    }

    /** Follows Android's log of apps coming to the front, from where the last check stopped. */
    private void readOpenApp(long now) {
        UsageStatsManager usage = (UsageStatsManager) getSystemService(Context.USAGE_STATS_SERVICE);
        // Entries can be written a moment late, so each check overlaps the last one.
        UsageEvents events = usage.queryEvents(readUntil - 2_000, now);
        readUntil = now;
        if (events == null) return;
        UsageEvents.Event event = new UsageEvents.Event();
        while (events.hasNextEvent()) {
            events.getNextEvent(event);
            // The same value as ACTIVITY_RESUMED, which only got its name in Android 10.
            if (event.getEventType() == UsageEvents.Event.MOVE_TO_FOREGROUND) openApp = event.getPackageName();
        }
    }

    private void leave() {
        leavingUntil = System.currentTimeMillis() + LEAVE_MS;
        shield.hide();
        startActivity(openGradePace());
    }

    private void pass() {
        if (rules.pass(openApp, System.currentTimeMillis())) shield.hide();
    }

    private void finish() {
        FocusStore.clear(this);
        shield.hide();
        getSystemService(NotificationManager.class).notify(
            DONE,
            base().setContentTitle("Focus done, nice work").setContentText("Your apps are open again.").setAutoCancel(true).build()
        );
        stopSelf();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(tick);
        if (shield != null) shield.hide();
        super.onDestroy();
    }

    private Intent openGradePace() {
        return new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    }

    private void channel() {
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Focus sessions", NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("The countdown while a focus session is running.");
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }

    private NotificationCompat.Builder base() {
        PendingIntent open = PendingIntent.getActivity(this, 0, openGradePace(), PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL).setSmallIcon(R.drawable.ic_focus).setContentIntent(open);
    }

    private Notification running() {
        NotificationCompat.Builder builder = base().setContentTitle("You're focusing").setOngoing(true).setSilent(true);
        if (rules != null) {
            builder.setContentText("Distracting apps are blocked.").setWhen(rules.endsAt).setUsesChronometer(true).setChronometerCountDown(true);
        }
        return builder.build();
    }
}
