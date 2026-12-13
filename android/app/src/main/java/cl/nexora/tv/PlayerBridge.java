package cl.nexora.tv;

import android.graphics.Color;
import android.view.Gravity;
import android.view.TextureView;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;

import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.VideoSize;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashSet;
import java.util.Scanner;
import java.util.Set;

/** Una sola sesión. Todas las operaciones sobre ExoPlayer se ejecutan en el hilo de la UI. */
public final class PlayerBridge {
    private final WebView web;
    private final FrameLayout area;
    private final TextureView surface;
    private final Set<String> streams = new HashSet<>();
    private final Set<String> sources = new HashSet<>();
    private ExoPlayer player;
    private float aspect = 16f / 9;
    private boolean muted;
    private boolean background;
    private int session;
    private Integer interrupted;

    PlayerBridge(FrameLayout root, WebView web) {
        this.web = web;
        area = new FrameLayout(root.getContext());
        area.setBackgroundColor(Color.BLACK);
        area.setVisibility(View.GONE);
        surface = new TextureView(root.getContext());
        area.addView(surface);
        root.addView(area);
        readCatalog();
    }

    private void readCatalog() {
        try (InputStream file = web.getContext().getAssets().open("channels.json");
             Scanner input = new Scanner(file, "UTF-8").useDelimiter("\\A")) {
            JSONArray channels = new JSONObject(input.hasNext() ? input.next() : "")
                .getJSONArray("channels");
            for (int i = 0; i < channels.length(); i++) {
                JSONObject channel = channels.getJSONObject(i);
                String url = channel.optString("stream");
                String site = channel.optString("source");
                if (url.startsWith("https://")) streams.add(url);
                if (site.startsWith("https://")) sources.add(site);
            }
        } catch (IOException | JSONException invalid) {
            // Si falla el catálogo incluido, nunca aceptar direcciones arbitrarias.
            streams.clear();
            sources.clear();
        }
    }

    boolean isSource(String site) {
        return sources.contains(site);
    }

    private void notifyState(int id, String state) {
        web.evaluateJavascript("window.nexoraAndroidState && window.nexoraAndroidState("
            + id + ",'" + state + "')", null);
    }

    @JavascriptInterface public void play(String url, int id) {
        web.post(() -> {
            release();
            session = id;
            if (background) {
                interrupted = id;
                return;
            }
            if (!streams.contains(url)) {
                notifyState(id, "error");
                return;
            }
            try {
                startPlayer(url, id);
            } catch (RuntimeException unavailable) {
                release();
                notifyState(id, "error");
            }
        });
    }

    private void startPlayer(String url, int id) {
        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
            .setAllowCrossProtocolRedirects(false);
        // Limitar el búfer de muestras comprimidas en equipos con poca RAM.
        DefaultLoadControl buffer = new DefaultLoadControl.Builder()
            .setBufferDurationsMs(8000, 20000, 2000, 3000)
            .setTargetBufferBytes(16 * 1024 * 1024)
            .build();
        ExoPlayer current = new ExoPlayer.Builder(web.getContext())
            .setLoadControl(buffer)
            .setMediaSourceFactory(new DefaultMediaSourceFactory(http))
            .build();
        player = current;
        area.setVisibility(View.VISIBLE);
        web.setKeepScreenOn(true);
        current.setVideoTextureView(surface);
        current.setVolume(muted ? 0f : 1f);
        current.addListener(new Player.Listener() {
            @Override public void onPlaybackStateChanged(int state) {
                if (player != current) return;
                if (state == Player.STATE_BUFFERING) notifyState(id, "loading");
                if (state == Player.STATE_ENDED) fail();
            }

            @Override public void onIsPlayingChanged(boolean playing) {
                if (player == current && playing) notifyState(id, "playing");
            }

            @Override public void onPlayerError(PlaybackException error) {
                if (player == current) fail();
            }

            private void fail() {
                web.post(() -> {
                    if (player != current) return;
                    release();
                    notifyState(id, "error");
                });
            }

            @Override public void onVideoSizeChanged(VideoSize size) {
                if (player != current || size.height <= 0 || size.width <= 0) return;
                aspect = size.width * size.pixelWidthHeightRatio / size.height;
                fit();
            }
        });
        current.setMediaItem(new MediaItem.Builder()
            .setUri(url).setMimeType(MimeTypes.APPLICATION_M3U8).build());
        current.prepare();
        current.play();
    }

    @JavascriptInterface public void resize(double x, double y, double width, double height,
                                            double viewportWidth, double viewportHeight) {
        web.post(() -> {
            if (viewportWidth <= 0 || viewportHeight <= 0 || width <= 0 || height <= 0) return;
            double sx = web.getWidth() / viewportWidth;
            double sy = web.getHeight() / viewportHeight;
            FrameLayout.LayoutParams rect = new FrameLayout.LayoutParams(
                (int) Math.round(width * sx), (int) Math.round(height * sy));
            rect.leftMargin = (int) Math.round(x * sx);
            rect.topMargin = (int) Math.round(y * sy);
            area.setLayoutParams(rect);
            fit();
        });
    }

    private void fit() {
        int width = area.getLayoutParams().width;
        int height = area.getLayoutParams().height;
        if (width <= 0 || height <= 0) return;
        surface.setLayoutParams(new FrameLayout.LayoutParams(
            Math.min(width, Math.round(height * aspect)),
            Math.min(height, Math.round(width / aspect)), Gravity.CENTER));
    }

    @JavascriptInterface public void setMuted(boolean value) {
        web.post(() -> {
            muted = value;
            if (player != null) player.setVolume(muted ? 0f : 1f);
        });
    }

    @JavascriptInterface public void stop() {
        web.post(() -> {
            interrupted = null;
            release();
        });
    }

    private void release() {
        ExoPlayer previous = player;
        player = null;
        if (previous != null) previous.release();
        area.setVisibility(View.GONE);
        web.setKeepScreenOn(false);
    }

    void background() {
        background = true;
        if (player != null) interrupted = session;
        release();
    }

    void foreground() {
        background = false;
        if (interrupted != null) {
            notifyState(interrupted, "error");
            interrupted = null;
        }
    }
}
