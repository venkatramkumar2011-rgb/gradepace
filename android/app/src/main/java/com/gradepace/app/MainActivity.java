package com.gradepace.app;

import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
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
