package com.gradepace.app;

import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    /** The site has something to show, so the logo can go. */
    private boolean painted = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // The logo stays up until the site has painted, instead of leaving an empty page behind it.
        SplashScreen.installSplashScreen(this).setKeepOnScreenCondition(() -> !painted);
        new Handler(Looper.getMainLooper()).postDelayed(() -> painted = true, 8000);
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageCommitVisible(WebView view, String url) {
                painted = true;
            }

            @Override
            public void onReceivedError(WebView view) {
                painted = true;
            }
        });
        // Features written for GradePace itself; they have to be added before the web view starts.
        registerPlugin(TextReaderPlugin.class);
        registerPlugin(FocusBlockPlugin.class);
        registerPlugin(AppBarsPlugin.class);
        registerPlugin(HomeWidgetPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // The page color from the first moment, instead of a white flash while the page loads.
        getBridge().getWebView().setBackgroundColor(getColor(R.color.paper));
        // Capacitor colors the space behind the clock white (or black) a moment later, so go after it.
        View page = getWindow().getDecorView();
        page.post(() -> page.post(() -> page.setBackgroundColor(getColor(R.color.paper))));
    }
}
