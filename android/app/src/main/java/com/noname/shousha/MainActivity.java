package com.noname.shousha;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
    private static final String TAG = "NonameShousha";
    private WebView webView;
    private volatile LocalAssetServer localServer;
    private volatile boolean destroyed;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        destroyed = false;

        try {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

            FrameLayout root = new FrameLayout(this);
            root.setBackgroundColor(Color.parseColor("#2a2420"));

            TextView loading = new TextView(this);
            loading.setText("正在启动无名杀 · 手杀版...");
            loading.setTextColor(Color.parseColor("#f2ebe0"));
            loading.setTextSize(18f);
            loading.setGravity(Gravity.CENTER);
            root.addView(loading, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT));

            webView = new WebView(this);
            webView.setBackgroundColor(Color.parseColor("#2a2420"));
            root.addView(webView, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT));

            // Always call setContentView BEFORE touching WindowInsetsController (prevents NPE on Android 11–16 / HyperOS)
            setContentView(root);
            root.post(this::enterFullscreen);

            configureWebView(webView);

            // Parse manifest & locate Vue bundle off the main UI thread, then load in-process via shouldInterceptRequest
            new Thread(() -> {
                try {
                    LocalAssetServer server = new LocalAssetServer(
                            getApplicationContext().getAssets(),
                            getApplicationContext().getCacheDir());
                    if (destroyed) return;
                    localServer = server;
                    runOnUiThread(() -> {
                        if (!destroyed && webView != null) {
                            loading.setVisibility(View.GONE);
                            webView.loadUrl(LocalAssetServer.LOCAL_ORIGIN + "/");
                        }
                    });
                } catch (Throwable t) {
                    Log.e(TAG, "Failed to initialize LocalAssetServer", t);
                    runOnUiThread(() -> showErrorDialog("内置资源初始化失败", Log.getStackTraceString(t)));
                }
            }, "noname-asset-init").start();
        } catch (Throwable t) {
            Log.e(TAG, "Startup error in onCreate", t);
            showErrorDialog("应用启动出错", Log.getStackTraceString(t));
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView(WebView view) {
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        try {
            settings.setDatabaseEnabled(true);
        } catch (Throwable ignored) {
        }
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);

        view.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                LocalAssetServer server = localServer;
                if (server != null) {
                    WebResourceResponse resp = server.intercept(request);
                    if (resp != null) return resp;
                }
                return super.shouldInterceptRequest(v, request);
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(v, request, error);
                if (request != null && request.isForMainFrame()) {
                    String msg = "地址: " + request.getUrl()
                            + "\n错误码: " + error.getErrorCode()
                            + "\n描述: " + error.getDescription();
                    Log.e(TAG, "Main frame load error:\n" + msg);
                    runOnUiThread(() -> showErrorDialog("页面加载失败", msg));
                }
            }
        });
        view.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView v, String url, String message, JsResult result) {
                if (isFinishing() || isDestroyed()) {
                    result.cancel();
                    return true;
                }
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("无名杀")
                        .setMessage(message)
                        .setPositiveButton("确定", (d, w) -> result.confirm())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView v, String url, String message, JsResult result) {
                if (isFinishing() || isDestroyed()) {
                    result.cancel();
                    return true;
                }
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("无名杀")
                        .setMessage(message)
                        .setPositiveButton("确定", (d, w) -> result.confirm())
                        .setNegativeButton("取消", (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsPrompt(WebView v, String url, String message, String defaultValue, JsPromptResult result) {
                if (isFinishing() || isDestroyed()) {
                    result.cancel();
                    return true;
                }
                final EditText input = new EditText(MainActivity.this);
                input.setText(defaultValue == null ? "" : defaultValue);
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("无名杀")
                        .setMessage(message)
                        .setView(input)
                        .setPositiveButton("确定", (d, w) -> result.confirm(input.getText().toString()))
                        .setNegativeButton("取消", (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }
        });
    }

    private void showErrorDialog(String title, String detail) {
        if (isFinishing() || isDestroyed()) return;
        String safeDetail = (detail == null || detail.isEmpty()) ? title : detail;
        final String copyText = title + "\n" + safeDetail;

        TextView tv = new TextView(this);
        tv.setText(copyText);
        tv.setTextIsSelectable(true);
        tv.setPadding(36, 24, 36, 24);
        tv.setTextSize(12f);

        ScrollView scroll = new ScrollView(this);
        scroll.addView(tv);

        try {
            new AlertDialog.Builder(this)
                    .setTitle(title)
                    .setView(scroll)
                    .setPositiveButton("复制错误", (d, w) -> {
                        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                        if (cm != null) {
                            cm.setPrimaryClip(ClipData.newPlainText("noname_error", copyText));
                            Toast.makeText(this, "已复制错误信息", Toast.LENGTH_SHORT).show();
                        }
                    })
                    .setNegativeButton("退出", (d, w) -> finish())
                    .setCancelable(false)
                    .show();
        } catch (Throwable ignored) {
            finish();
        }
    }

    private void enterFullscreen() {
        try {
            Window window = getWindow();
            if (window == null) return;
            View decor = window.getDecorView();
            if (decor == null) return;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                window.setDecorFitsSystemWindows(false);
                WindowInsetsController controller = window.getInsetsController();
                if (controller != null) {
                    controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                    controller.setSystemBarsBehavior(
                            WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                }
            } else {
                decor.setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            }
        } catch (Throwable t) {
            Log.w(TAG, "enterFullscreen ignored", t);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            enterFullscreen();
        }
    }

    @Override
    public void onBackPressed() {
        new AlertDialog.Builder(this)
                .setTitle("退出游戏")
                .setMessage("确定要退出无名杀吗？")
                .setPositiveButton("退出", (d, w) -> finish())
                .setNegativeButton("取消", null)
                .show();
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        localServer = null;
        if (webView != null) {
            try {
                webView.destroy();
            } catch (Throwable ignored) {
            }
            webView = null;
        }
        super.onDestroy();
    }
}
