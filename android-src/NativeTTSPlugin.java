package com.farsiflow.app;

import android.speech.tts.TextToSpeech;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

@CapacitorPlugin(name = "NativeTTS")
public class NativeTTSPlugin extends Plugin {
    private TextToSpeech tts;
    private boolean ready = false;
    private boolean hasPersian = false;

    @Override
    public void load() {
        tts = new TextToSpeech(getContext(), status -> {
            if (status == TextToSpeech.SUCCESS) {
                Locale fa = new Locale("fa", "IR");
                int res = tts.setLanguage(fa);
                ready = true;
                hasPersian = (res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED);
                tts.setSpeechRate(0.92f);
            }
        });
    }

    @PluginMethod
    public void isReady(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("ready", ready);
        ret.put("hasPersian", hasPersian);
        call.resolve(ret);
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        double rate = call.getDouble("rate", 1.0);
        if (ready && hasPersian && tts != null && text != null && !text.isEmpty()) {
            tts.setLanguage(new Locale("fa", "IR"));
            float clamped = (float) Math.max(0.5, Math.min(1.5, rate * 0.92));
            tts.setSpeechRate(clamped);
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "farsiflow");
            call.resolve();
        } else {
            call.reject(hasPersian ? "TTS not ready" : "Persian voice not installed on device");
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null) tts.stop();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
        }
        super.handleOnDestroy();
    }
}
