package com.farsiflow.app;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.view.View;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SystemTheme")
public class SystemThemePlugin extends Plugin {
    @PluginMethod
    public void setTheme(PluginCall call) {
        Boolean isDarkObj = call.getBoolean("isDark", false);
        boolean isDark = Boolean.TRUE.equals(isDarkObj);
        String bgHex = call.getString("bgColor", isDark ? "#0f181d" : "#f6f1e7");

        getActivity().runOnUiThread(() -> {
            try {
                int color = Color.parseColor(bgHex);
                applyToWindow(getActivity().getWindow(), color, isDark);
                call.resolve();
            } catch (Exception e) {
                call.reject("Invalid color: " + bgHex, e);
            }
        });
    }

    @SuppressWarnings("deprecation")
    static void applyToWindow(Window window, int color, boolean isDark) {
        if (window == null) return;
        View decor = window.getDecorView();
        decor.setBackgroundColor(color);
        window.setBackgroundDrawable(new ColorDrawable(color));
        if (Build.VERSION.SDK_INT < 35) {
            window.setStatusBarColor(color);
            window.setNavigationBarColor(color);
        }
        WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(window, decor);
        ctrl.setAppearanceLightStatusBars(!isDark);
        ctrl.setAppearanceLightNavigationBars(!isDark);
    }
}
