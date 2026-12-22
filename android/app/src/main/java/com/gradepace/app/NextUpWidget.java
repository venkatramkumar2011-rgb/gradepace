package com.gradepace.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The Home Screen widget: what's due next, and the grade that class needs. The Android half of
 * ios/App/GradePaceWidget. It shows the list HomeWidgetPlugin saved the last time the app was open.
 */
public class NextUpWidget extends AppWidgetProvider {

    private static final String KEY = "snapshot";
    /** From this width (dp) there's room for "After that". */
    private static final int WIDE = 230;
    /** From this height (dp) "After that" has room for a second row. */
    private static final int TALL = 150;
    private static final int[] ROWS = { R.id.row_1, R.id.row_2 };
    private static final int[] TITLES = { R.id.row_1_title, R.id.row_2_title };
    private static final int[] LINES = { R.id.row_1_course, R.id.row_2_course };
    private static final int[] DAYS = { R.id.row_1_day, R.id.row_2_day };

    private static SharedPreferences saved(Context context) {
        return context.getSharedPreferences("home_widget", Context.MODE_PRIVATE);
    }

    /** `json` is what `widgetSnapshot` in src/lib/homeWidget.ts made, or null to forget it. */
    static void save(Context context, String json) {
        saved(context).edit().putString(KEY, json).apply();
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, NextUpWidget.class));
        if (ids.length > 0) draw(context, manager, ids);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        draw(context, manager, ids);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        draw(context, manager, new int[] { id });
    }

    @Override
    public void onDisabled(Context context) {
        context.getSystemService(AlarmManager.class).cancel(refresh(context));
    }

    private static void draw(Context context, AppWidgetManager manager, int[] ids) {
        LocalDate today = LocalDate.now();
        JSONObject snapshot = read(context);
        List<JSONObject> ahead = ahead(snapshot, today);
        for (int id : ids) {
            Bundle size = manager.getAppWidgetOptions(id);
            boolean wide = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) >= WIDE;
            // Upright, a phone's widgets get the largest height; sideways, the smallest.
            boolean upright = context.getResources().getConfiguration().orientation != Configuration.ORIENTATION_LANDSCAPE;
            int height = size.getInt(upright ? AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
            if (height <= 0) height = TALL;
            int width = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
            RemoteViews views;
            float words;
            if (ahead.isEmpty()) {
                views = quiet(context, snapshot != null);
                words = 48;
            } else {
                views = next(context, ahead, wide, height >= TALL, snapshot.optBoolean("sample"), today);
                float room = wide ? (width - 42) * 0.47f : width - 20;
                words = longTitle(ahead.get(0).optString("title"), room) ? 62 : 42;
            }
            // The arch takes the height the words leave, and no more, so it sits right on top of them.
            Resources screen = context.getResources();
            float arch = Math.max(24, height - 18 - words * screen.getConfiguration().fontScale);
            views.setInt(R.id.arch, "setMaxHeight", Math.round(arch * screen.getDisplayMetrics().density));
            Intent open = new Intent(context, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
            views.setOnClickPendingIntent(R.id.widget, PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE));
            manager.updateAppWidget(id, views);
        }
        // Drawn again just after midnight, so "Tomorrow" turns into "Today". It doesn't wake the phone.
        long midnight = today.plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        context.getSystemService(AlarmManager.class).set(AlarmManager.RTC, midnight + 1000, refresh(context));
    }

    /** If a title needs its second line. `room` is in dp. */
    private static boolean longTitle(String title, float room) {
        Paint paint = new Paint();
        paint.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        paint.setTextSize(15);
        return paint.measureText(title) > room;
    }

    private static PendingIntent refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        Intent update = new Intent(context, NextUpWidget.class)
            .setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, manager.getAppWidgetIds(new ComponentName(context, NextUpWidget.class)));
        return PendingIntent.getBroadcast(context, 1, update, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static JSONObject read(Context context) {
        String json = saved(context).getString(KEY, null);
        if (json == null) return null;
        try {
            return new JSONObject(json);
        } catch (JSONException e) {
            return null;
        }
    }

    /** Work due today or later. The list was made earlier, so days may have passed. */
    private static List<JSONObject> ahead(JSONObject snapshot, LocalDate today) {
        List<JSONObject> out = new ArrayList<>();
        JSONArray due = snapshot == null ? null : snapshot.optJSONArray("due");
        for (int i = 0; due != null && i < due.length(); i++) {
            JSONObject item = due.optJSONObject(i);
            if (item != null && NextUp.daysUntil(item.optString("date"), today) >= 0) out.add(item);
        }
        return out;
    }

    /** What's next under its arch, and on a wide widget the two after that. */
    private static RemoteViews next(Context context, List<JSONObject> ahead, boolean wide, boolean tall, boolean sample, LocalDate today) {
        JSONObject first = ahead.get(0);
        RemoteViews views = new RemoteViews(context.getPackageName(), wide ? R.layout.widget_wide : R.layout.widget_small);
        String need = first.optString("need");
        picture(context, views, first.optDouble("lit", 0), first.optDouble("bloom", 0.8), need, first.optString("tag", "needed"));
        views.setContentDescription(R.id.arch, need + " " + first.optString("label"));
        views.setTextViewText(R.id.next_title, first.optString("title"));
        views.setTextViewText(R.id.next_day, NextUp.shortDay(first.optString("date"), today));
        views.setTextViewText(R.id.next_course, sample ? "Sample class" : first.optString("course"));
        if (!wide) return views;
        views.setViewVisibility(R.id.nothing_else, ahead.size() == 1 ? View.VISIBLE : View.GONE);
        for (int i = 0; i < ROWS.length; i++) {
            boolean used = i + 1 < ahead.size() && (i == 0 || tall);
            views.setViewVisibility(ROWS[i], used ? View.VISIBLE : View.GONE);
            if (!used) continue;
            JSONObject item = ahead.get(i + 1);
            views.setTextViewText(TITLES[i], item.optString("title"));
            views.setTextViewText(LINES[i], item.optString("course"));
            views.setTextViewText(DAYS[i], NextUp.shortDay(item.optString("date"), today));
        }
        return views;
    }

    /** Nothing due: the sun fully out and the arch in full bloom. Not opened yet: first shoots. */
    private static RemoteViews quiet(Context context, boolean ready) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_quiet);
        picture(context, views, ready ? 1 : 0, ready ? 1 : 0.24, "", "");
        views.setTextViewText(R.id.quiet_title, ready ? "All clear" : "GradePace");
        views.setTextViewText(R.id.quiet_line, ready ? "Nothing due coming up" : "Open the app to start");
        return views;
    }

    /** From Android 12 the phone gets both paintings and swaps them itself when its theme changes. */
    private static void picture(Context context, RemoteViews views, double lit, double bloom, String number, String tag) {
        if (Build.VERSION.SDK_INT >= 31) {
            views.setIcon(R.id.arch, "setImageIcon",
                Icon.createWithBitmap(ArchPicture.draw(context, false, lit, bloom, number, tag)),
                Icon.createWithBitmap(ArchPicture.draw(context, true, lit, bloom, number, tag)));
            return;
        }
        int mode = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        views.setImageViewBitmap(R.id.arch, ArchPicture.draw(context, mode == Configuration.UI_MODE_NIGHT_YES, lit, bloom, number, tag));
    }
}
