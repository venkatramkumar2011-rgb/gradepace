package com.gradepace.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The running session and the repeating focus times, saved so they survive Android restarting the service or the phone. */
final class FocusStore {

    private static final String KEY = "session";
    private static final String TIMES = "times";
    private static final String HANDLED = "handled";

    /** Every focus time that starts on its own, and what each of them blocks. */
    static final class Times {

        final List<FocusTimes.Item> items;
        final String strictness;
        final Set<String> packages;
        final boolean games;

        Times(List<FocusTimes.Item> items, String strictness, Set<String> packages, boolean games) {
            this.items = items;
            this.strictness = strictness;
            this.packages = packages;
            this.games = games;
        }
    }

    private FocusStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("focus-block", Context.MODE_PRIVATE);
    }

    static void save(Context context, FocusRules rules) throws JSONException {
        JSONArray breaks = new JSONArray();
        for (long[] b : rules.breaks) breaks.put(new JSONArray().put(b[0]).put(b[1]));
        JSONObject json = new JSONObject()
            .put("endsAt", rules.endsAt)
            .put("strictness", rules.strictness)
            .put("packages", new JSONArray(rules.packages))
            .put("breaks", breaks)
            .put("schedule", rules.schedule);
        prefs(context).edit().putString(KEY, json.toString()).commit();
    }

    /** The session still running, or null. */
    static FocusRules load(Context context) {
        String raw = prefs(context).getString(KEY, null);
        if (raw == null) return null;
        try {
            JSONObject json = new JSONObject(raw);
            FocusRules rules = new FocusRules(
                json.getLong("endsAt"),
                json.getString("strictness"),
                strings(json.getJSONArray("packages")),
                pairs(json.getJSONArray("breaks")),
                json.has("schedule") ? json.getString("schedule") : null
            );
            return rules.over(System.currentTimeMillis()) ? null : rules;
        } catch (JSONException e) {
            return null;
        }
    }

    static void clear(Context context) {
        prefs(context).edit().remove(KEY).commit();
    }

    /** Saves the focus times as they came from the site. False when nothing changed. */
    static boolean saveTimes(Context context, JSONObject times) throws JSONException {
        times(times);
        String raw = times.toString();
        if (raw.equals(prefs(context).getString(TIMES, null))) return false;
        prefs(context).edit().putString(TIMES, raw).commit();
        return true;
    }

    static Times times(Context context) {
        String raw = prefs(context).getString(TIMES, null);
        try {
            if (raw != null) return times(new JSONObject(raw));
        } catch (JSONException e) {
            // Nothing readable: the site sends them again the next time it opens.
        }
        return new Times(new ArrayList<>(), FocusRules.FIRM, new HashSet<>(), false);
    }

    private static Times times(JSONObject json) throws JSONException {
        List<FocusTimes.Item> items = new ArrayList<>();
        JSONArray list = json.getJSONArray("items");
        for (int i = 0; i < list.length(); i++) {
            JSONObject item = list.getJSONObject(i);
            Set<Integer> days = new HashSet<>();
            JSONArray on = item.getJSONArray("days");
            for (int d = 0; d < on.length(); d++) days.add(on.getInt(d));
            items.add(new FocusTimes.Item(item.getString("id"), days, item.getInt("start"), item.getInt("end")));
        }
        return new Times(items, json.getString("strictness"), strings(json.getJSONArray("packages")), json.getBoolean("games"));
    }

    static void saveHandled(Context context, Map<String, Long> handled) {
        prefs(context).edit().putString(HANDLED, new JSONObject(handled).toString()).commit();
    }

    static Map<String, Long> handled(Context context) {
        Map<String, Long> out = new HashMap<>();
        try {
            JSONObject json = new JSONObject(prefs(context).getString(HANDLED, "{}"));
            for (Iterator<String> ids = json.keys(); ids.hasNext(); ) {
                String id = ids.next();
                out.put(id, json.getLong(id));
            }
        } catch (JSONException e) {
            // As if none were: at worst a focus time starts once more.
        }
        return out;
    }

    static Set<String> strings(JSONArray array) throws JSONException {
        Set<String> out = new HashSet<>();
        for (int i = 0; i < array.length(); i++) out.add(array.getString(i));
        return out;
    }

    static List<long[]> pairs(JSONArray array) throws JSONException {
        List<long[]> out = new ArrayList<>();
        for (int i = 0; i < array.length(); i++) {
            JSONArray pair = array.getJSONArray(i);
            out.add(new long[] { pair.getLong(0), pair.getLong(1) });
        }
        return out;
    }
}
