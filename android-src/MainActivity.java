package com.farsiflow.app;

import android.os.Bundle;
import android.view.View;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private void syncSystemBars() {
        View webView = (getBridge() != null) ? getBridge().getWebView() : null;
        SystemThemePlugin.applySavedOrSystemTheme(this, webView);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeTTSPlugin.class);
        registerPlugin(SystemThemePlugin.class);
        super.onCreate(savedInstanceState);
        syncSystemBars();
        // Run again after Capacitor SystemBars.initSystemBars() posts decorView background reset
        getWindow().getDecorView().post(this::syncSystemBars);
    }

    @Override
    public void onResume() {
        super.onResume();
        syncSystemBars();
        getWindow().getDecorView().post(this::syncSystemBars);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            syncSystemBars();
        }
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        syncSystemBars();
    }
}
