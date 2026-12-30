package com.occultkranti.dhundbhujia;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * The complete game runs from the signed APK. No WebView JavaScript bridge or
 * file:// access is needed. Sign-in leaves the WebView for the device browser.
 */
public final class GameActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final String SITE = "https://occultkranti.com/dhundbhujia/";
    private static final int TEAL = Color.rgb(7,59,54);
    private FrameLayout frame;
    private WebView board;
    private boolean warningOpen;
    private boolean foreground;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        frame = new FrameLayout(this);
        frame.setBackgroundColor(TEAL);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        } else {
            frame.setFitsSystemWindows(true);
        }
        setContentView(frame);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
        }
        openGame();
    }

    private void openGame() {
        if (isFinishing() || isDestroyed()) return;
        disposeBoard();
        try {
            PackageInfo provider = WebView.getCurrentWebViewPackage();
            if (provider == null || !compatible(provider.versionName)) {
                trouble(true);
                return;
            }
            WebView.setWebContentsDebuggingEnabled(false);
            board = new WebView(this);
            board.setBackgroundColor(TEAL);
            board.setOverScrollMode(View.OVER_SCROLL_NEVER);
            board.setVerticalScrollBarEnabled(false);
            board.setHorizontalScrollBarEnabled(false);
            board.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
            WebSettings options = board.getSettings();
            options.setJavaScriptEnabled(true);
            options.setDomStorageEnabled(true);
            options.setAllowFileAccess(false);
            options.setAllowContentAccess(false);
            options.setAllowFileAccessFromFileURLs(false);
            options.setAllowUniversalAccessFromFileURLs(false);
            options.setJavaScriptCanOpenWindowsAutomatically(false);
            options.setSupportMultipleWindows(false);
            options.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            options.setSafeBrowsingEnabled(true);
            options.setBuiltInZoomControls(false);
            options.setSupportZoom(false);
            options.setMediaPlaybackRequiresUserGesture(true);
            if (Build.VERSION.SDK_INT >= 33) options.setAlgorithmicDarkeningAllowed(false);
            CookieManager.getInstance().setAcceptThirdPartyCookies(board,false);
            board.setWebChromeClient(new WebChromeClient());
            board.setWebViewClient(new Client());
            frame.addView(board, new FrameLayout.LayoutParams(-1,-1));
            board.loadUrl(ORIGIN + "/");
        } catch (RuntimeException unavailable) {
            trouble(true);
        }
    }

    private static boolean compatible(String version) {
        // The game uses ES modules, Web Workers, dynamic viewport units and
        // container query lengths. All ship in Chromium WebView 108 and newer.
        if (version == null) return false;
        int stop = version.indexOf('.');
        if (stop < 1) return false;
        try { return Integer.parseInt(version.substring(0, stop)) >= 108; }
        catch (NumberFormatException badVersion) { return false; }
    }

    private static boolean exactHttps(Uri u, String host) {
        return u != null && "https".equals(u.getScheme())
            && host.equals(u.getEncodedAuthority()) && host.equals(u.getHost());
    }

    private static boolean bundled(Uri u) {
        return exactHttps(u, "appassets.androidplatform.net");
    }

    private static boolean trustedGame(Uri u) {
        if (!exactHttps(u, "occultkranti.com")) return false;
        String path = u.getEncodedPath();
        return path != null && path.startsWith("/dhundbhujia/")
            && !path.contains("..") && !path.contains("%") && !path.contains("\\");
    }

    private void external(Uri uri) {
        // Do not resolve sign-in URLs inside the embedded WebView.
        if (!trustedGame(uri)) return;
        Intent open = new Intent(Intent.ACTION_VIEW, uri);
        open.addCategory(Intent.CATEGORY_BROWSABLE);
        try { startActivity(open); }
        catch (ActivityNotFoundException | SecurityException unavailable) {
            Toast.makeText(this,"Install a web browser to sign in.", Toast.LENGTH_LONG).show();
        }
    }

    private static String mime(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".webmanifest")) return "application/manifest+json";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".avif")) return "image/avif";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".txt")) return "text/plain";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        if (p.endsWith(".ogg")) return "audio/ogg";
        if (p.endsWith(".wav")) return "audio/wav";
        return "application/octet-stream";
    }

    private static WebResourceResponse denied() {
        return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",
            new HashMap<>(),new ByteArrayInputStream(new byte[0]));
    }

    private final class Client extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (!request.isForMainFrame()) return true;
            if (bundled(u) && ("/".equals(u.getEncodedPath()) || "/index.html".equals(u.getEncodedPath()))) {
                return false;
            }
            if (trustedGame(u)) external(u);
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (!bundled(u)) {
                if (!request.isForMainFrame() && trustedGame(u) &&
                    u.getEncodedPath().startsWith("/dhundbhujia/api/")) return null;
                return denied();
            }
            if (!"GET".equals(request.getMethod())) return denied();
            String path = u.getEncodedPath();
            if (path == null || !path.startsWith("/") || path.contains("..") ||
                path.contains("%") || path.contains("\\") || path.contains("//")) return denied();
            path = path.equals("/") ? "index.html" : path.substring(1);
            if (request.isForMainFrame() && !path.equals("index.html")) return denied();
            try {
                InputStream data = getAssets().open("game/" + path, AssetManager.ACCESS_STREAMING);
                String type = mime(path);
                String utf = type.startsWith("text/") || type.equals("application/json") ? "UTF-8" : null;
                Map<String,String> headers = new HashMap<>();
                headers.put("X-Content-Type-Options", "nosniff");
                headers.put("Cache-Control", "no-store");
                headers.put("Referrer-Policy", "no-referrer");
                headers.put("Content-Security-Policy",
                    "default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'; "
                  + "frame-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
                  + "connect-src 'self' data: " + SITE + "api/; worker-src 'self' blob:; "
                  + "img-src 'self' data: blob:; media-src 'self' blob: data:");
                return new WebResourceResponse(type,utf,200,"OK",headers,data);
            } catch (IOException missing) { return denied(); }
        }

        @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) view.post(() -> trouble(false));
        }

        @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            if (request.isForMainFrame()) view.post(() -> trouble(false));
        }

        @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (view == board) {
                disposeBoard();
                frame.post(() -> trouble(false));
            }
            return true;
        }
    }

    private void trouble(boolean upgrade) {
        if (warningOpen || isFinishing() || isDestroyed()) return;
        warningOpen = true;
        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle(upgrade ? "Update Android System WebView" : "The game stopped")
            .setMessage(upgrade
                ? "Update Android System WebView or Chrome, then try again. You can also play in your browser."
                : "Your completed levels are saved on this phone. Tap Retry to reopen the bowl.")
            .setPositiveButton("Retry", (d,w) -> frame.post(this::openGame))
            .setNeutralButton("Open in browser", (d,w) -> {external(Uri.parse(SITE));finish();})
            .setNegativeButton("Close",(d,w) -> finish())
            .setCancelable(false).create();
        dialog.setOnDismissListener(d -> warningOpen = false);
        dialog.show();
    }

    private void back() {
        if (board == null || warningOpen) {finish();return;}
        board.evaluateJavascript(
            "(function(){var m=document.querySelector('dialog[open]');"
          + "if(!m)return false;"
          + "if(m.dispatchEvent(new Event('cancel',{cancelable:true})))m.close();"
          + "return !m.open||!m.classList.contains('result');})()",
            result -> {if (foreground && !"true".equals(result)) moveTaskToBack(true);});
    }

    @Override public void onBackPressed() { back(); }

    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        if (board != null) board.onResume();
    }

    @Override protected void onPause() {
        foreground = false;
        if (board != null) board.onPause();
        super.onPause();
    }

    private void disposeBoard() {
        WebView prior = board;
        board = null;
        if (prior != null) {
            frame.removeView(prior);
            prior.destroy();
        }
    }

    @Override protected void onDestroy() {
        disposeBoard();
        super.onDestroy();
    }
}
