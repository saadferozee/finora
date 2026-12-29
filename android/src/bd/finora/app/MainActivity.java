package bd.finora.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.SplashScreenView;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Collections;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;

/** Shows the built web app from inside the APK. Nothing is ever loaded from the network. */
public class MainActivity extends Activity {
    /** Entries are stored under this address. Changing it would hide everyone's data. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/";
    /** The first one with dvh in CSS, which the layout is made with. */
    private static final int OLDEST_WEBVIEW = 108;
    private static final int PICK = 1, SAVE = 2;

    private FrameLayout root;
    private WebView web;
    private ValueCallback<Uri[]> picking;
    /** From the middle of the page to the middle of the screen, in the page's pixels. */
    private volatile float middle;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        setContentView(root);
        keepClearOfBars();
        showLogo();
        if (tooOld()) {
            new AlertDialog.Builder(this).setMessage(R.string.old_webview).setCancelable(false)
                .setPositiveButton(android.R.string.ok, (d, w) -> finish()).show();
            return;
        }
        // A restored screen must not add the same shared SMS again.
        start(state == null ? address(getIntent()) : HOME);
    }

    /**
     * The logo stays behind the page until the page has drawn the same one in the same place (index.html).
     * Then src/lib/launch.ts opens the app out of it.
     */
    private void showLogo() {
        String look = getPreferences(MODE_PRIVATE).getString("look", "auto");
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        boolean dark = look.equals("dark") || (look.equals("auto") && night);
        getWindow().setBackgroundDrawableResource(dark ? R.drawable.launch_dark : R.drawable.launch);
        darkBars(dark);
        // Android would fade and move its own logo away. It is the same picture, so it can simply go.
        if (Build.VERSION.SDK_INT >= 31) getSplashScreen().setOnExitAnimationListener(SplashScreenView::remove);
    }

    private static boolean tooOld() {
        PackageInfo p = WebView.getCurrentWebViewPackage();
        if (p == null || p.versionName == null) return true;
        try { return Integer.parseInt(p.versionName.split("\\.")[0]) < OLDEST_WEBVIEW; }
        catch (NumberFormatException e) { return false; }
    }

    private void start(String url) {
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setTextZoom(100);
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        web.addJavascriptInterface(new Bridge(), "FinoraApp");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl(url);
    }

    /** Plain start, "Add expense" shortcut, or an SMS shared from another app. */
    private static String address(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return HOME;
        if ("bd.finora.app.ADD".equals(i.getAction())) return HOME + "?do=add";
        CharSequence text = Intent.ACTION_SEND.equals(i.getAction()) ? i.getCharSequenceExtra(Intent.EXTRA_TEXT) : null;
        if (text == null) return HOME;
        return HOME + "?text=" + Uri.encode(text.subSequence(0, Math.min(text.length(), 2000)).toString());
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String url = address(i);
        if (web != null && !url.equals(HOME)) web.loadUrl(url);
    }

    /** Back closes an open sheet first, then leaves the app. Sheets mark their history entry (src/lib/ui.ts). */
    @Override
    public void onBackPressed() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("history.state && history.state.sheet ? (history.back(), 1) : 0", (r) -> {
            if (!"1".equals(r)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onDestroy() {
        if (web != null) { root.removeAllViews(); web.destroy(); web = null; }
        super.onDestroy();
    }

    /** Status bar, camera cut-out, gesture bar and on-screen keyboard never cover the page. */
    @SuppressWarnings("deprecation")
    private void keepClearOfBars() {
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        root.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets b = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                keepClear(b.left, b.top, b.right, b.bottom);
                return WindowInsets.CONSUMED;
            }
            keepClear(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
            return in.consumeSystemWindowInsets();
        });
    }

    private void keepClear(int left, int top, int right, int bottom) {
        root.setPadding(left, top, right, bottom);
        middle = (bottom - top) / 2f / getResources().getDisplayMetrics().density;
    }

    @SuppressWarnings("deprecation")
    private void darkBars(boolean dark) {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            int both = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            w.getInsetsController().setSystemBarsAppearance(dark ? 0 : both, both);
        } else {
            int both = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            int now = root.getSystemUiVisibility();
            root.setSystemUiVisibility(dark ? now & ~both : now | both);
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == PICK && picking != null) {
            picking.onReceiveValue(uri == null ? null : new Uri[] { uri });
            picking = null;
        } else if (request == SAVE) {
            String how = "cancelled";
            if (uri != null) {
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    Files.copy(waiting().toPath(), out);
                    how = "saved";
                } catch (IOException | RuntimeException e) { how = "failed"; }
            }
            waiting().delete();
            saved(how);
        }
    }

    /** The backup, while "save as" is open. Android may end the app in the meantime, and what is only in memory would be gone. */
    private File waiting() { return new File(getCacheDir(), "backup.json"); }

    private void saved(String how) {
        if (web != null) web.evaluateJavascript("window.finoraSaved && window.finoraSaved('" + how + "')", null);
    }

    /** What the page may ask Android for. See src/lib/native.ts. */
    private final class Bridge {
        @JavascriptInterface
        public String clipboard() {
            FutureTask<String> read = new FutureTask<>(() -> {
                ClipData c = getSystemService(ClipboardManager.class).getPrimaryClip();
                CharSequence t = c == null || c.getItemCount() == 0 ? null : c.getItemAt(0).coerceToText(MainActivity.this);
                return t == null ? "" : t.toString();
            });
            runOnUiThread(read);
            try { return read.get(2, TimeUnit.SECONDS); } catch (Exception e) { return ""; }
        }

        @JavascriptInterface
        public void share(String text) {
            Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
            runOnUiThread(() -> startActivity(Intent.createChooser(send, null)));
        }

        @JavascriptInterface
        public void save(String name, String text) {
            runOnUiThread(() -> {
                Intent make = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE, name);
                try {
                    Files.write(waiting().toPath(), text.getBytes(StandardCharsets.UTF_8));
                    startActivityForResult(make, SAVE);
                } catch (IOException | ActivityNotFoundException e) { saved("failed"); }
            });
        }

        @JavascriptInterface
        public void theme(String color, boolean dark) {
            int c = Color.parseColor(color);
            runOnUiThread(() -> { root.setBackgroundColor(c); darkBars(dark); });
        }

        /** The look chosen in the app: light, dark or auto. The next start shows its logo in it. */
        @JavascriptInterface
        public void look(String look) {
            getPreferences(MODE_PRIVATE).edit().putString("look", look).apply();
            if (Build.VERSION.SDK_INT >= 31) getSplashScreen().setSplashScreenTheme(look.equals("dark") ? R.style.Dark : look.equals("auto") ? R.style.Auto : R.style.App);
        }

        @JavascriptInterface
        public float middle() { return middle; }
    }

    private final class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams params) {
            if (picking != null) picking.onReceiveValue(null);
            picking = done;
            // Any type: file managers often don't recognise .json. The app checks the content itself.
            Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            try { startActivityForResult(open, PICK); return true; }
            catch (ActivityNotFoundException e) { picking = null; return false; }
        }
    }

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String path = u.getPath();
            if (HOST.equals(u.getHost()) && "https".equals(u.getScheme()) && path != null) {
                String name = path.equals("/") ? "index.html" : path.substring(1);
                try {
                    InputStream in = getAssets().open("www/" + name);
                    return new WebResourceResponse(type(name), null, 200, "OK", Collections.singletonMap("Cache-Control", "no-cache"), in);
                } catch (IOException e) { /* not one of ours */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !HOST.equals(r.getUrl().getHost());
        }

        /** Android closed the page to free memory. Entries are on disk, so open it again. */
        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            if (v == web) { root.removeAllViews(); web.destroy(); web = null; start(HOME); }
            return true;
        }

        private String type(String name) {
            switch (name.substring(name.lastIndexOf('.') + 1)) {
                case "html": return "text/html";
                case "js": return "text/javascript";
                case "css": return "text/css";
                case "svg": return "image/svg+xml";
                case "png": return "image/png";
                case "woff2": return "font/woff2";
                case "webmanifest": return "application/manifest+json";
                default: return "application/octet-stream";
            }
        }
    }
}
