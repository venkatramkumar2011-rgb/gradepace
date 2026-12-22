package com.gradepace.app;

import android.os.Bundle;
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
    }
}
