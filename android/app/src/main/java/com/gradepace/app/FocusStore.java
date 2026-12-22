package com.gradepace.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The running session, saved so blocking survives Android restarting the service or the phone. */
final class FocusStore {

    private static final String KEY = "session";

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
            .put("breaks", breaks);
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
                pairs(json.getJSONArray("breaks"))
            );
            return rules.over(System.currentTimeMillis()) ? null : rules;
        } catch (JSONException e) {
            return null;
        }
    }

    static void clear(Context context) {
        prefs(context).edit().remove(KEY).commit();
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
