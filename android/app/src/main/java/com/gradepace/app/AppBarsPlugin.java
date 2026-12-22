package com.gradepace.app;

import android.content.res.Configuration;
import android.graphics.Color;
import android.view.View;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Matches the space behind the clock and the home bar to GradePace's own theme
 * (src/components/PhoneBars.tsx). Capacitor's SystemBars follows the phone's theme,
 * which leaves white bars around a dark app.
 */
@CapacitorPlugin(name = "AppBars")
public class AppBarsPlugin extends Plugin {

    private Boolean dark;
    private int color;

    @PluginMethod
    public void set(PluginCall call) {
        try {
            color = Color.parseColor(call.getString("color", ""));
        } catch (IllegalArgumentException e) {
            call.reject("That isn't a color.", "BAD_COLOR");
            return;
        }
        dark = call.getBoolean("dark", false);
        getBridge().executeOnMainThread(() -> {
            apply();
            call.resolve();
        });
    }

    private void apply() {
        if (dark == null || getActivity() == null) return;
        Window window = getActivity().getWindow();
        View root = window.getDecorView();
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, root);
        bars.setAppearanceLightStatusBars(!dark);
        bars.setAppearanceLightNavigationBars(!dark);
        root.setBackgroundColor(color);
    }

    /** SystemBars resets the colors when the phone rotates or changes theme, so go after it. */
    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        getActivity().getWindow().getDecorView().post(() -> getActivity().getWindow().getDecorView().post(this::apply));
    }
}
