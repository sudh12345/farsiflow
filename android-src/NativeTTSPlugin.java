package com.farsiflow.app;

import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicInteger;

@CapacitorPlugin(name = "NativeTTS")
public class NativeTTSPlugin extends Plugin {
    private static final Locale FA_IR = Locale.forLanguageTag("fa-IR");
    private static final Locale FA_ANY = Locale.forLanguageTag("fa");

    private volatile TextToSpeech tts;
    private volatile boolean ready = false;
    private volatile boolean hasPersian = false;
    private volatile Locale selectedLocale = FA_IR;
    private final AtomicInteger utteranceSeq = new AtomicInteger(0);

    private boolean isLangAvailable(int result) {
        return result != TextToSpeech.LANG_MISSING_DATA && result != TextToSpeech.LANG_NOT_SUPPORTED;
    }

    @Override
    public void load() {
        try {
            tts = new TextToSpeech(getContext(), status -> {
                TextToSpeech engine = tts;
                if (status != TextToSpeech.SUCCESS || engine == null) {
                    ready = false;
                    hasPersian = false;
                    return;
                }
                int res = engine.setLanguage(FA_IR);
                if (isLangAvailable(res)) {
                    selectedLocale = FA_IR;
                    hasPersian = true;
                } else {
                    int fallbackRes = engine.setLanguage(FA_ANY);
                    if (isLangAvailable(fallbackRes)) {
                        selectedLocale = FA_ANY;
                        hasPersian = true;
                    } else {
                        hasPersian = false;
                    }
                }
                engine.setSpeechRate(0.92f);
                engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {
                        JSObject ev = new JSObject();
                        ev.put("state", "start");
                        ev.put("id", utteranceId);
                        notifyListeners("ttsState", ev);
                    }

                    @Override
                    public void onDone(String utteranceId) {
                        JSObject ev = new JSObject();
                        ev.put("state", "done");
                        ev.put("id", utteranceId);
                        notifyListeners("ttsState", ev);
                    }

                    @Override
                    @SuppressWarnings("deprecation")
                    public void onError(String utteranceId) {
                        JSObject ev = new JSObject();
                        ev.put("state", "error");
                        ev.put("id", utteranceId);
                        notifyListeners("ttsState", ev);
                    }

                    @Override
                    public void onError(String utteranceId, int errorCode) {
                        JSObject ev = new JSObject();
                        ev.put("state", "error");
                        ev.put("id", utteranceId);
                        ev.put("errorCode", errorCode);
                        notifyListeners("ttsState", ev);
                    }
                });
                ready = true;
            });
        } catch (Exception e) {
            ready = false;
            hasPersian = false;
            tts = null;
        }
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
        Double rateObj = call.getDouble("rate", 1.0);
        double rate = (rateObj != null && Double.isFinite(rateObj)) ? rateObj : 1.0;

        TextToSpeech engine = tts;
        if (!ready || !hasPersian || engine == null || text == null || text.trim().isEmpty()) {
            call.reject(!hasPersian ? "Persian voice not installed on device" : (text == null || text.trim().isEmpty() ? "Empty text" : "TTS not ready"));
            return;
        }

        try {
            engine.setLanguage(selectedLocale);
            float clamped = (float) Math.max(0.5, Math.min(1.5, rate * 0.92));
            engine.setSpeechRate(clamped);
            String utteranceId = "farsiflow-" + utteranceSeq.incrementAndGet();
            int res = engine.speak(text.trim(), TextToSpeech.QUEUE_FLUSH, null, utteranceId);
            if (res == TextToSpeech.SUCCESS) {
                JSObject ret = new JSObject();
                ret.put("utteranceId", utteranceId);
                call.resolve(ret);
            } else {
                call.reject("TTS playback failed");
            }
        } catch (Exception e) {
            call.reject("TTS error: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        TextToSpeech engine = tts;
        if (engine != null) {
            try {
                engine.stop();
            } catch (Exception ignored) {
                // ignore stop failures during teardown
            }
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        ready = false;
        hasPersian = false;
        TextToSpeech engine = tts;
        tts = null;
        if (engine != null) {
            try {
                engine.stop();
                engine.shutdown();
            } catch (Exception ignored) {
                // ignore shutdown failures
            }
        }
        super.handleOnDestroy();
    }
}
