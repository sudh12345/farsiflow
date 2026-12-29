package com.farsiflow.app;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SystemTheme")
public class SystemThemePlugin extends Plugin {
    static final String PREFS_NAME = "farsiflow_prefs";
    static final String KEY_IS_DARK = "theme_is_dark";
    static final String KEY_BG_COLOR = "theme_bg_color";

    @PluginMethod
    public void setTheme(PluginCall call) {
        Boolean isDarkObj = call.getBoolean("isDark", false);
        boolean isDark = Boolean.TRUE.equals(isDarkObj);
        String bgHex = call.getString("bgColor", isDark ? "#0f181d" : "#f6f1e7");

        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }

        activity.runOnUiThread(() -> {
            String safeBg = (bgHex != null && !bgHex.trim().isEmpty())
                ? bgHex.trim()
                : (isDark ? "#0f181d" : "#f6f1e7");
            try {
                int color = Color.parseColor(safeBg);
                SharedPreferences prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit()
                    .putBoolean(KEY_IS_DARK, isDark)
                    .putString(KEY_BG_COLOR, safeBg)
                    .apply();
                applyToActivity(activity, color, isDark);
                if (getBridge() != null && getBridge().getWebView() != null) {
                    getBridge().getWebView().setBackgroundColor(color);
                }
                call.resolve();
            } catch (Exception e) {
                call.reject("Invalid color: " + safeBg, e);
            }
        });
    }

    static void applySavedOrSystemTheme(Activity activity, View webView) {
        if (activity == null) return;
        SharedPreferences prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        int night = activity.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        boolean sysDark = night == Configuration.UI_MODE_NIGHT_YES;
        boolean isDark = prefs.contains(KEY_IS_DARK) ? prefs.getBoolean(KEY_IS_DARK, sysDark) : sysDark;
        String bgHex = prefs.getString(KEY_BG_COLOR, isDark ? "#0f181d" : "#f6f1e7");
        int color;
        try {
            color = Color.parseColor(bgHex);
        } catch (Exception e) {
            color = Color.parseColor(isDark ? "#0f181d" : "#f6f1e7");
        }
        applyToActivity(activity, color, isDark);
        if (webView != null) {
            webView.setBackgroundColor(color);
        }
    }

    static void applyToActivity(Activity activity, int color, boolean isDark) {
        if (activity == null) return;
        applyToWindow(activity.getWindow(), color, isDark);
    }

    @SuppressWarnings("deprecation")
    static void applyToWindow(Window window, int color, boolean isDark) {
        if (window == null) return;
        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);

        View decor = window.getDecorView();
        decor.setBackgroundColor(color);
        window.setBackgroundDrawable(new ColorDrawable(color));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setNavigationBarContrastEnforced(false);
            window.setStatusBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT < 35) {
            window.setStatusBarColor(color);
            window.setNavigationBarColor(color);
        }
        WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(window, decor);
        if (ctrl != null) {
            ctrl.setAppearanceLightStatusBars(!isDark);
            ctrl.setAppearanceLightNavigationBars(!isDark);
        }
    }
}
