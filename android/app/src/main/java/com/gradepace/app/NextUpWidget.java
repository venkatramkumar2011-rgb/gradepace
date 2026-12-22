package com.gradepace.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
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
    private static final int[] ROWS = { R.id.row_1, R.id.row_2, R.id.row_3 };
    private static final int[] BARS = { R.id.row_1_bar, R.id.row_2_bar, R.id.row_3_bar };
    private static final int[] TITLES = { R.id.row_1_title, R.id.row_2_title, R.id.row_3_title };
    private static final int[] LINES = { R.id.row_1_line, R.id.row_2_line, R.id.row_3_line };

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
            boolean wide = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) >= WIDE;
            RemoteViews views = ahead.isEmpty()
                ? quiet(context, snapshot != null)
                : next(context, ahead, wide, snapshot.optBoolean("sample"), today);
            Intent open = new Intent(context, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
            views.setOnClickPendingIntent(R.id.widget, PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE));
            manager.updateAppWidget(id, views);
        }
        // Drawn again just after midnight, so "Tomorrow" turns into "Today". It doesn't wake the phone.
        long midnight = today.plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        context.getSystemService(AlarmManager.class).set(AlarmManager.RTC, midnight + 1000, refresh(context));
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

    private static RemoteViews next(Context context, List<JSONObject> ahead, boolean wide, boolean sample, LocalDate today) {
        RemoteViews views = new RemoteViews(context.getPackageName(), wide ? R.layout.widget_wide : R.layout.widget_small);
        JSONObject first = ahead.get(0);
        views.setInt(R.id.next_dot, "setColorFilter", course(first));
        views.setTextViewText(R.id.next_day, NextUp.dayName(first.optString("date"), today));
        views.setTextViewText(R.id.next_title, first.optString("title"));
        views.setTextViewText(R.id.next_course, sample ? "Sample class" : first.optString("course"));
        views.setTextViewText(R.id.next_need, first.optString("need"));
        views.setTextViewText(R.id.next_label, first.optString("label"));
        int tone = tone(first.optString("tone"));
        if (Build.VERSION.SDK_INT >= 31) views.setColor(R.id.next_need, "setTextColor", tone);
        else views.setTextColor(R.id.next_need, context.getColor(tone));
        if (!wide) return views;
        views.setViewVisibility(R.id.nothing_else, ahead.size() == 1 ? View.VISIBLE : View.GONE);
        for (int i = 0; i < ROWS.length; i++) {
            boolean used = i + 1 < ahead.size();
            views.setViewVisibility(ROWS[i], used ? View.VISIBLE : View.GONE);
            if (!used) continue;
            JSONObject item = ahead.get(i + 1);
            views.setInt(BARS[i], "setColorFilter", course(item));
            views.setTextViewText(TITLES[i], item.optString("title"));
            views.setTextViewText(LINES[i], NextUp.shortDay(item.optString("date"), today) + "  " + item.optString("course"));
        }
        return views;
    }

    /** Nothing due, or GradePace hasn't been opened yet. */
    private static RemoteViews quiet(Context context, boolean ready) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_quiet);
        views.setTextViewText(R.id.quiet_title, ready ? "All clear" : "GradePace");
        views.setTextViewText(R.id.quiet_line, ready ? "Nothing due coming up." : "Open the app once to see what's due next here.");
        return views;
    }

    private static int tone(String name) {
        if ("bad".equals(name)) return R.color.widget_bad;
        return "warn".equals(name) ? R.color.widget_warn : R.color.widget_ok;
    }

    /** The class color, readable on the light card and the dark one. */
    private static int course(JSONObject item) {
        float hue = (float) (((item.optDouble("hue", 0) % 360) + 360) % 360);
        return Color.HSVToColor(new float[] { hue, 0.65f, 0.8f });
    }
}
