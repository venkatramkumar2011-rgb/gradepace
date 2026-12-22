package com.gradepace.app;

import android.animation.ValueAnimator;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.ClipDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;
import android.os.Build;
import android.text.format.DateFormat;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityManager;
import android.view.animation.LinearInterpolator;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Date;

/** The full screen that covers a blocked app: "You're focusing", with a way back to studying. */
final class FocusShield {

    // The night colors from src/app/globals.css.
    private static final int NIGHT = Color.parseColor("#0B1246");
    private static final int GLOW = Color.parseColor("#6B73CF");
    private static final int CREAM = Color.parseColor("#FDF1DC");
    private static final int MIST = Color.parseColor("#B9C0E8");
    private static final int PINK = Color.parseColor("#FF8DBF");
    private static final int INK = Color.parseColor("#15110F");
    private static final int LINE = Color.parseColor("#4A55A6");
    private static final int FILL = Color.parseColor("#333E86");

    private final Context context;
    private final WindowManager windows;
    private View view;
    private String shownFor;

    FocusShield(Context context) {
        this.context = context;
        this.windows = (WindowManager) context.getSystemService(Context.WINDOW_SERVICE);
    }

    void show(String app, FocusRules rules, Runnable onLeave, Runnable onPass) {
        if (view != null && app.equals(shownFor)) return;
        hide();
        View next = build(app, rules, onLeave, onPass);
        WindowManager.LayoutParams layout = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        );
        if (Build.VERSION.SDK_INT >= 28) {
            layout.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        // Reach behind the home bar too, instead of leaving a white strip under the screen.
        if (Build.VERSION.SDK_INT >= 30) layout.setFitInsetsTypes(0);
        layout.setTitle("GradePace focus");
        try {
            windows.addView(next, layout);
        } catch (WindowManager.BadTokenException | SecurityException e) {
            return; // "Display over other apps" was just switched off.
        }
        view = next;
        shownFor = app;
        next.setAlpha(0f);
        next.animate().alpha(1f).setDuration(180);
    }

    void hide() {
        if (view != null) windows.removeView(view);
        view = null;
        shownFor = null;
    }

    private int dp(float v) {
        return Math.round(v * context.getResources().getDisplayMetrics().density);
    }

    private View build(String app, FocusRules rules, Runnable onLeave, Runnable onPass) {
        LinearLayout page = new LinearLayout(context) {
            @Override
            public boolean dispatchKeyEvent(KeyEvent event) {
                if (event.getKeyCode() != KeyEvent.KEYCODE_BACK) return super.dispatchKeyEvent(event);
                if (event.getAction() == KeyEvent.ACTION_UP) onLeave.run();
                return true;
            }
        };
        page.setOrientation(LinearLayout.VERTICAL);
        page.setGravity(Gravity.CENTER);
        page.setPadding(dp(28), dp(48), dp(28), dp(48));
        // The app underneath decides if the clock is light or dark, so the top is a violet that both show up on.
        page.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] { GLOW, NIGHT, NIGHT }));
        page.setClickable(true);

        // The arch from Focus, wherever there's room for it.
        DisplayMetrics screen = context.getResources().getDisplayMetrics();
        if (screen.heightPixels > dp(520)) {
            ImageView arch = new ImageView(context);
            arch.setImageResource(R.drawable.focus_arch);
            page.addView(arch, new LinearLayout.LayoutParams(dp(236), dp(203)));
        }

        TextView title = text("You're focusing", 44, CREAM);
        title.setAllCaps(true);
        Typeface poster = Typeface.create("sans-serif-condensed", Typeface.BOLD);
        title.setTypeface(Build.VERSION.SDK_INT >= 28 ? Typeface.create(poster, 900, false) : poster);
        page.addView(title, spaced(24));
        String until = DateFormat.getTimeFormat(context).format(new Date(rules.endsAt));
        TextView line = text(label(app) + " is blocked until " + until + ".", 17, MIST);
        page.addView(line, spaced(8));

        Button back = pill("Back to studying", INK, solid(PINK));
        back.setOnClickListener((v) -> onLeave.run());
        page.addView(back, wide(36));

        if (rules.canPass()) page.addView(passButton(rules, onPass), wide(12));
        return page;
    }

    /** Gentle opens the app with a tap; Firm takes a 3-second hold that fills the button. */
    @SuppressLint("ClickableViewAccessibility")
    private Button passButton(FocusRules rules, Runnable onPass) {
        if (FocusRules.GENTLE.equals(rules.strictness)) {
            Button tap = pill("Use it for 5 minutes", CREAM, outline());
            tap.setOnClickListener((v) -> onPass.run());
            return tap;
        }
        ClipDrawable fill = new ClipDrawable(solid(FILL), Gravity.START, ClipDrawable.HORIZONTAL);
        Button hold = pill("Hold to use it for 5 minutes", CREAM, new LayerDrawable(new Drawable[] { fill, outline() }));
        ValueAnimator press = ValueAnimator.ofInt(0, 10_000);
        press.setDuration(FocusRules.HOLD_MS);
        press.setInterpolator(new LinearInterpolator());
        press.addUpdateListener((a) -> fill.setLevel((int) a.getAnimatedValue()));
        // Its own timer, because the animation is instant when the phone's animations are off.
        hold.setOnTouchListener((v, event) -> {
            int action = event.getActionMasked();
            if (action == MotionEvent.ACTION_DOWN) {
                press.start();
                v.postDelayed(onPass, FocusRules.HOLD_MS);
            } else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                press.cancel();
                fill.setLevel(0);
                v.removeCallbacks(onPass);
            }
            return true;
        });
        // A screen reader can't hold a button, so its double tap counts.
        AccessibilityManager access = (AccessibilityManager) context.getSystemService(Context.ACCESSIBILITY_SERVICE);
        hold.setOnClickListener((v) -> {
            if (access.isTouchExplorationEnabled()) onPass.run();
        });
        return hold;
    }

    private String label(String app) {
        PackageManager pm = context.getPackageManager();
        try {
            return pm.getApplicationLabel(pm.getApplicationInfo(app, 0)).toString();
        } catch (PackageManager.NameNotFoundException e) {
            return "This app";
        }
    }

    private TextView text(String words, float size, int color) {
        TextView view = new TextView(context);
        view.setText(words);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setGravity(Gravity.CENTER);
        return view;
    }

    private Button pill(String words, int color, Drawable background) {
        Button button = new Button(context);
        button.setText(words);
        button.setAllCaps(false);
        button.setTextSize(16);
        button.setTextColor(color);
        button.setBackground(background);
        button.setStateListAnimator(null);
        button.setMinHeight(dp(56));
        return button;
    }

    private GradientDrawable solid(int color) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(999));
        return shape;
    }

    private GradientDrawable outline() {
        GradientDrawable shape = solid(Color.TRANSPARENT);
        shape.setStroke(dp(1), LINE);
        return shape;
    }

    private LinearLayout.LayoutParams spaced(int top) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        params.topMargin = dp(top);
        return params;
    }

    private LinearLayout.LayoutParams wide(int top) {
        LinearLayout.LayoutParams params = spaced(top);
        params.width = Math.min(context.getResources().getDisplayMetrics().widthPixels - dp(56), dp(360));
        return params;
    }
}
