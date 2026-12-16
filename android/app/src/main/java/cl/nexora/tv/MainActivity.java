package cl.nexora.tv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;

public final class MainActivity extends Activity {
    private static final String HOME = "https://appassets.androidplatform.net/assets/index.html";
    private WebView web;
    private PlayerBridge bridge;

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        bridge = new PlayerBridge(root, web);
        root.addView(web);
        setContentView(root);

        WebSettings settings = web.getSettings();
        settings.setUseWideViewPort(true);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        WebViewAssetLoader files = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(
                    WebView view, WebResourceRequest request) {
                // Nunca delegar a la red HTML, marcos, scripts ni archivos que falten.
                WebResourceResponse response = files.shouldInterceptRequest(request.getUrl());
                if (response != null) return response;
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", null,
                    new ByteArrayInputStream(new byte[0]));
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                if (req.isForMainFrame()) openSource(req.getUrl());
                return true;
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
                openSource(Uri.parse(url));
                return true;
            }
        });
        web.addJavascriptInterface(bridge, "NexoraAndroid");
        web.loadUrl(HOME);
        web.requestFocus();
    }

    private void openSource(Uri url) {
        if (!bridge.isSource(url.toString())) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Este televisor no tiene navegador para abrir el sitio oficial.",
                Toast.LENGTH_LONG).show();
        }
    }

    @SuppressWarnings("deprecation") // Compatibilidad con Android TV desde API 23.
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.nexoraBack && window.nexoraBack())", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    private static String digitKey(KeyEvent event) {
        if (!event.hasNoModifiers()) return null;
        int code = event.getKeyCode();
        if (code >= KeyEvent.KEYCODE_0 && code <= KeyEvent.KEYCODE_9)
            return Integer.toString(code - KeyEvent.KEYCODE_0);
        if (code >= KeyEvent.KEYCODE_NUMPAD_0 && code <= KeyEvent.KEYCODE_NUMPAD_9)
            return Integer.toString(code - KeyEvent.KEYCODE_NUMPAD_0);
        return null;
    }

    // Los eventos sintéticos de WebView no escriben en los campos de texto.
    // Si la guía no consumió el dígito, insertarlo en la selección del buscador.
    private static final String SEND_KEY = """
        (function(target, key, repeat) {
          const event = new KeyboardEvent('keydown', {key, repeat, bubbles:true, cancelable:true});
          if (!target.dispatchEvent(event) || target.id !== 'search' || !/^[0-9]$/.test(key)) return;
          const start = target.selectionStart, end = target.selectionEnd;
          if (target.maxLength >= 0 && target.value.length - (end - start) >= target.maxLength) return;
          target.setRangeText(key, start, end, 'end');
          target.dispatchEvent(new Event('input', {bubbles:true}));
        })
        """;

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        String key = switch (event.getKeyCode()) {
            case KeyEvent.KEYCODE_DPAD_UP -> "ArrowUp";
            case KeyEvent.KEYCODE_DPAD_DOWN -> "ArrowDown";
            case KeyEvent.KEYCODE_DPAD_LEFT -> "ArrowLeft";
            case KeyEvent.KEYCODE_DPAD_RIGHT -> "ArrowRight";
            case KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER -> "Enter";
            case KeyEvent.KEYCODE_CHANNEL_UP -> "ChannelUp";
            case KeyEvent.KEYCODE_CHANNEL_DOWN -> "ChannelDown";
            case KeyEvent.KEYCODE_MEDIA_PLAY -> "MediaPlay";
            case KeyEvent.KEYCODE_MEDIA_PAUSE -> "MediaPause";
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> "MediaPlayPause";
            case KeyEvent.KEYCODE_MEDIA_STOP -> "MediaStop";
            case KeyEvent.KEYCODE_PROG_GREEN -> "ColorF1Green";
            case KeyEvent.KEYCODE_PROG_YELLOW -> "ColorF2Yellow";
            default -> digitKey(event);
        };
        if (key == null) return super.dispatchKeyEvent(event);
        if (event.getAction() == KeyEvent.ACTION_DOWN) {
            web.evaluateJavascript(SEND_KEY + "(document.activeElement||document,'"
                + key + "'," + (event.getRepeatCount() > 0) + ")", null);
        }
        return true;
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        bridge.foreground();
    }

    @Override protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override protected void onStop() {
        bridge.background();
        super.onStop();
    }

    @Override protected void onDestroy() {
        bridge.background();
        web.removeJavascriptInterface("NexoraAndroid");
        ((FrameLayout) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
