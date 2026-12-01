package com.alquran.digitalmushaf;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.lang.ref.WeakReference;

public class MainActivity extends BridgeActivity {

    private static final int REQ_POST_NOTIFICATIONS = 2001;
    private static WeakReference<MainActivity> activeInstance = null;

    public static void dispatchMediaAction(final String action) {
        final MainActivity activity = activeInstance != null ? activeInstance.get() : null;
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            WebView currentWebView = activity.getBridge() != null
                ? activity.getBridge().getWebView()
                : null;
            if (currentWebView != null) {
                currentWebView.evaluateJavascript(
                    "if (window.__handleNativeMediaAction) window.__handleNativeMediaAction('"
                        + action
                        + "');",
                    null
                );
            }
        });
    }

    private void ensureNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (
                ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
                PackageManager.PERMISSION_GRANTED
            ) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[] { Manifest.permission.POST_NOTIFICATIONS },
                    REQ_POST_NOTIFICATIONS
                );
            }
        }
    }

    private class AndroidBridge {
        @JavascriptInterface
        public void setImmersiveMode(final boolean enabled) {
            runOnUiThread(() -> {
                WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(
                    getWindow(),
                    getWindow().getDecorView()
                );
                if (controller == null) return;
                if (enabled) {
                    controller.setSystemBarsBehavior(
                        WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                    );
                    controller.hide(WindowInsetsCompat.Type.systemBars());
                } else {
                    controller.show(WindowInsetsCompat.Type.systemBars());
                }
            });
        }

        @JavascriptInterface
        public void updateMediaState(final String title, final String artist, final boolean isPlaying) {
            runOnUiThread(() -> {
                if (isPlaying) {
                    ensureNotificationPermission();
                }
                Intent intent = new Intent(MainActivity.this, AudioPlaybackService.class);
                intent.setAction(AudioPlaybackService.ACTION_UPDATE);
                intent.putExtra(AudioPlaybackService.EXTRA_TITLE, title);
                intent.putExtra(AudioPlaybackService.EXTRA_ARTIST, artist);
                intent.putExtra(AudioPlaybackService.EXTRA_IS_PLAYING, isPlaying);
                if (isPlaying) {
                    ContextCompat.startForegroundService(MainActivity.this, intent);
                } else {
                    try {
                        startService(intent);
                    } catch (Exception ignored) {
                        // Ignore if app is backgrounded while paused
                    }
                }
            });
        }

        @JavascriptInterface
        public void stopMediaNotification() {
            runOnUiThread(() -> {
                Intent intent = new Intent(MainActivity.this, AudioPlaybackService.class);
                stopService(intent);
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        activeInstance = new WeakReference<>(this);

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
            webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView currentWebView = getBridge() != null ? getBridge().getWebView() : null;
                if (currentWebView != null) {
                    currentWebView.evaluateJavascript(
                        "(function(){ return window.__handleAppBackButton ? window.__handleAppBackButton() : false; })()",
                        value -> {
                            if (!"true".equals(value)) {
                                finish();
                            }
                        }
                    );
                } else {
                    finish();
                }
            }
        });
    }

    @Override
    public void onDestroy() {
        if (activeInstance != null && activeInstance.get() == this) {
            activeInstance = null;
        }
        super.onDestroy();
    }
}
