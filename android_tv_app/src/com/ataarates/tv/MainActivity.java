package com.ataarates.tv;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.net.wifi.WifiManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.RandomAccessFile;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * MainActivity: Dedicated Android TV Live Rates Display Screen for Hisense TV.
 * Features:
 * - Branch & Company Specific Customization (loads embedded APK channel data or branch selector).
 * - Local Network & Cloud API Auto-Discovery (UDP Broadcast + Subnet Probing).
 * - Anti-Accounting Hijack: Validates that target server is strictly ATAA Rates API.
 * - Offline fallback: Bundled Display Board in assets/www/index.html.
 * - Immersive Fullscreen & Sleep Prevention (WakeLock + KeepScreenOn).
 * - Full Remote Control Support (OK to refresh, Menu for Settings, Back guard).
 */
public class MainActivity extends Activity {
    private static final String TAG = "AtaaRatesTV";
    private static final String PREFS_NAME = "AtaaTvPrefs_v2";
    private static final String KEY_VERIFIED_URL = "verified_server_url";
    private static final String KEY_SELECTED_BRANCH = "selected_branch_slug";
    private static final String KEY_BRANCH_NAME = "selected_branch_name";
    private static final String KEY_COMPANY_NAME = "selected_company_name";
    private static final int UDP_DISCOVERY_PORT = 38844;

    private WebView mWebView;
    private ProgressBar mProgressBar;
    private TextView mStatusText;
    private LinearLayout mTopStatusBadge;
    private TextView mTopStatusText;

    private PowerManager.WakeLock mWakeLock;
    private WifiManager.MulticastLock mMulticastLock;
    private final Handler mHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService mExecutor = Executors.newFixedThreadPool(8);

    private boolean mIsPageLoaded = false;
    private long mLastBackPressTime = 0;
    private final AtomicBoolean mIsDiscovering = new AtomicBoolean(false);
    private String mActiveServerUrl = null;
    private String mEmbeddedDisplayUrl = null;

    // Branch & Company state
    private String mBranchSlug = "main";
    private String mBranchName = "الفرع الرئيسي";
    private String mCompanyName = "شركة عطاء الغري";
    private final List<BranchItem> mAvailableBranches = new ArrayList<>();

    public static class BranchItem {
        public final String slug;
        public final String name;
        public BranchItem(String slug, String name) {
            this.slug = slug;
            this.name = name;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Keep screen on indefinitely
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        // Acquire WakeLock
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                mWakeLock = pm.newWakeLock(
                        PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ON_AFTER_RELEASE,
                        "AtaaRates:TvWakeLock"
                );
                mWakeLock.acquire();
            }
        } catch (Exception e) {
            Log.w(TAG, "WakeLock warning: " + e.getMessage());
        }

        // Acquire MulticastLock for UDP broadcast
        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                mMulticastLock = wm.createMulticastLock("AtaaMulticastLock");
                mMulticastLock.setReferenceCounted(true);
                mMulticastLock.acquire();
            }
        } catch (Exception e) {
            Log.w(TAG, "MulticastLock warning: " + e.getMessage());
        }

        applyFullscreen();
        setContentView(R.layout.activity_main);

        mWebView = (WebView) findViewById(R.id.webview);
        mProgressBar = (ProgressBar) findViewById(R.id.loading_progress);
        mStatusText = (TextView) findViewById(R.id.status_text);
        mTopStatusBadge = (LinearLayout) findViewById(R.id.top_status_badge);
        mTopStatusText = (TextView) findViewById(R.id.top_status_text);

        final View decorView = getWindow().getDecorView();
        decorView.setOnSystemUiVisibilityChangeListener(new View.OnSystemUiVisibilityChangeListener() {
            @Override
            public void onSystemUiVisibilityChange(int visibility) {
                if ((visibility & View.SYSTEM_UI_FLAG_FULLSCREEN) == 0) {
                    mHandler.postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            applyFullscreen();
                        }
                    }, 2000);
                }
            }
        });

        // 1. Load embedded branch/company metadata from APK channel block or preferences
        loadEmbeddedApkConfig();

        setupWebView();

        // 2. Start Auto-Discovery and Server Verification Flow
        initConnectionFlow();
    }

    private void applyFullscreen() {
        View decorView = getWindow().getDecorView();
        int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
        decorView.setSystemUiVisibility(flags);
    }

    /**
     * Reads custom branch / company metadata embedded directly into the APK Signing Block.
     */
    private void loadEmbeddedApkConfig() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);

        // First check if custom branch config or custom URL is embedded inside the APK file
        String channelJson = readApkChannelData(this);
        if (channelJson != null && !channelJson.trim().isEmpty()) {
            try {
                JSONObject json = new JSONObject(channelJson);
                String customUrl = json.optString("displayUrl", "");
                if (!customUrl.isEmpty()) {
                    mEmbeddedDisplayUrl = customUrl;
                    Log.i(TAG, "Direct embedded displayUrl found: " + mEmbeddedDisplayUrl);
                }
                String slug = json.optString("branchSlug", "");
                String bName = json.optString("branchName", "");
                String comp = json.optString("companyName", "");
                if (!slug.isEmpty()) mBranchSlug = slug;
                if (!bName.isEmpty()) mBranchName = bName;
                if (!comp.isEmpty()) mCompanyName = comp;

                // Auto parse branch slug from custom displayUrl if slug was default
                if (mBranchSlug.equals("main") && !customUrl.isEmpty() && customUrl.contains("branch=")) {
                    try {
                        int idx = customUrl.indexOf("branch=");
                        String s = customUrl.substring(idx + 7);
                        int amp = s.indexOf('&');
                        if (amp != -1) s = s.substring(0, amp);
                        int hash = s.indexOf('#');
                        if (hash != -1) s = s.substring(0, hash);
                        if (!s.isEmpty()) {
                            mBranchSlug = s;
                            if (mBranchName.equals("الفرع الرئيسي")) {
                                mBranchName = "فرع " + s;
                            }
                        }
                    } catch (Exception ignored) {}
                }

                if (!mBranchSlug.isEmpty() || mEmbeddedDisplayUrl != null) {
                    Log.i(TAG, "Successfully loaded embedded APK config. URL: " + mEmbeddedDisplayUrl + ", Branch: " + mBranchSlug);
                    return;
                }
            } catch (Exception e) {
                Log.w(TAG, "Failed parsing embedded channel data: " + e.getMessage());
            }
        }

        // Fallback to user saved branch in SharedPreferences
        mBranchSlug = prefs.getString(KEY_SELECTED_BRANCH, "main");
        mBranchName = prefs.getString(KEY_BRANCH_NAME, "الفرع الرئيسي");
        mCompanyName = prefs.getString(KEY_COMPANY_NAME, "شركة عطاء الغري");
    }

    /**
     * Reads APK Signing Block pair with ID 0x71777777 directly from the APK file.
     */
    private static String readApkChannelData(Context context) {
        RandomAccessFile file = null;
        try {
            String apkPath = context.getPackageCodePath();
            file = new RandomAccessFile(apkPath, "r");
            long len = file.length();
            if (len < 64) return null;

            byte[] magic = "APK Sig Block 42".getBytes("US-ASCII");
            long magicOffset = -1;
            long searchStart = Math.max(0, len - 65536);
            byte[] searchBuffer = new byte[(int)(len - searchStart)];
            file.seek(searchStart);
            file.readFully(searchBuffer);

            for (int i = searchBuffer.length - magic.length; i >= 0; i--) {
                boolean match = true;
                for (int j = 0; j < magic.length; j++) {
                    if (searchBuffer[i + j] != magic[j]) {
                        match = false;
                        break;
                    }
                }
                if (match) {
                    magicOffset = searchStart + i;
                    break;
                }
            }

            if (magicOffset == -1) return null;

            file.seek(magicOffset - 8);
            byte[] buf8 = new byte[8];
            file.readFully(buf8);
            long blockSize = 0;
            for (int k = 0; k < 8; k++) {
                blockSize |= ((long)(buf8[k] & 0xff)) << (k * 8);
            }

            long blockStart = magicOffset - blockSize + 8;
            file.seek(blockStart + 8);

            while (file.getFilePointer() < magicOffset - 8) {
                file.readFully(buf8);
                long pairLen = 0;
                for (int k = 0; k < 8; k++) {
                    pairLen |= ((long)(buf8[k] & 0xff)) << (k * 8);
                }

                byte[] buf4 = new byte[4];
                file.readFully(buf4);
                int pairId = 0;
                for (int k = 0; k < 4; k++) {
                    pairId |= (buf4[k] & 0xff) << (k * 8);
                }

                if (pairId == 0x71777777) {
                    int valLen = (int)(pairLen - 4);
                    byte[] valBytes = new byte[valLen];
                    file.readFully(valBytes);
                    return new String(valBytes, "UTF-8");
                } else {
                    file.skipBytes((int)(pairLen - 4));
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "readApkChannelData warning: " + e.getMessage());
        } finally {
            if (file != null) {
                try { file.close(); } catch (Exception ignored) {}
            }
        }
        return null;
    }

    private void setupWebView() {
        WebSettings settings = mWebView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadsImagesAutomatically(true);
        settings.setBlockNetworkImage(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMediaPlaybackRequiresUserGesture(false);

        String defaultUA = settings.getUserAgentString();
        settings.setUserAgentString(defaultUA + " AtaaRatesTV/2.1 (Android TV / Hisense / Branch:" + mBranchSlug + ")");

        mWebView.setFocusable(true);
        mWebView.setFocusableInTouchMode(true);
        mWebView.requestFocus();

        mWebView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                if (!mIsPageLoaded) {
                    if (mProgressBar != null) mProgressBar.setVisibility(View.VISIBLE);
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                mIsPageLoaded = true;
                if (mProgressBar != null) mProgressBar.setVisibility(View.GONE);
                if (mStatusText != null) mStatusText.setVisibility(View.GONE);
                mWebView.setVisibility(View.VISIBLE);
                mWebView.requestFocus();
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, android.net.http.SslError error) {
                handler.proceed();
            }

            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                Log.w(TAG, "WebView load error on " + failingUrl + ": " + description);
                showStatusBadge("تعذر الاتصال بـ " + failingUrl + " (اضغط Menu بالريموت للإعدادات)", true);
            }
        });

        mWebView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (newProgress == 100 && !mIsPageLoaded) {
                    mIsPageLoaded = true;
                    if (mProgressBar != null) mProgressBar.setVisibility(View.GONE);
                    if (mStatusText != null) mStatusText.setVisibility(View.GONE);
                }
            }
        });
    }

    private void showStatusBadge(final String text, final boolean visible) {
        mHandler.post(new Runnable() {
            @Override
            public void run() {
                if (mTopStatusBadge != null && mTopStatusText != null) {
                    mTopStatusText.setText(text);
                    mTopStatusBadge.setVisibility(visible ? View.VISIBLE : View.GONE);
                }
            }
        });
    }

    private void initConnectionFlow() {
        // 1. Direct Launch: If APK was exported with an explicit user Display URL, launch directly!
        if (mEmbeddedDisplayUrl != null && !mEmbeddedDisplayUrl.trim().isEmpty()) {
            String target = mEmbeddedDisplayUrl.trim();
            Log.i(TAG, "Launching directly with user-specified Display URL: " + target);
            mStatusText.setText("جاري فتح شاشة أسعار (" + mBranchName + ")...");
            showStatusBadge("🟢 " + mBranchName, false);
            if (!target.contains("app=android_tv")) {
                target += (target.contains("?") ? "&" : "?") + "app=android_tv";
            }
            mActiveServerUrl = target;
            mWebView.loadUrl(target);
            return;
        }

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        final String savedUrl = prefs.getString(KEY_VERIFIED_URL, null);

        if (savedUrl != null && !savedUrl.isEmpty()) {
            mStatusText.setText("جاري التحقق من الاتصال بالسيرفر: " + savedUrl + " (الفرع: " + mBranchName + ")");
            mExecutor.execute(new Runnable() {
                @Override
                public void run() {
                    if (verifyAtaaRatesApi(savedUrl)) {
                        mHandler.post(new Runnable() {
                            @Override
                            public void run() {
                                loadDisplayBoard(savedUrl);
                            }
                        });
                    } else {
                        Log.w(TAG, "Saved URL failed verification. Starting auto-discovery...");
                        startAutoDiscovery();
                    }
                }
            });
        } else {
            startAutoDiscovery();
        }
    }

    private void startAutoDiscovery() {
        if (mIsDiscovering.getAndSet(true)) return;

        mHandler.post(new Runnable() {
            @Override
            public void run() {
                mStatusText.setText("جاري البحث التلقائي عن سيرفر الأسعار (ATAA Rates API) لـ " + mBranchName + "...");
                showStatusBadge("🔍 جاري البحث عن السيرفر... (الفرع: " + mBranchName + ")", true);
            }
        });

        mExecutor.execute(new Runnable() {
            @Override
            public void run() {
                String discoveredUrl = null;

                // 1. Try UDP Broadcast Discovery (Port 38844)
                discoveredUrl = discoverViaUdp();

                // 2. Try Common Candidates if UDP did not find it
                if (discoveredUrl == null) {
                    List<String> candidates = buildCandidateUrls();
                    for (String candidate : candidates) {
                        Log.i(TAG, "Probing candidate: " + candidate);
                        if (verifyAtaaRatesApi(candidate)) {
                            discoveredUrl = candidate;
                            break;
                        }
                    }
                }

                final String finalUrl = discoveredUrl;
                mHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        mIsDiscovering.set(false);
                        if (finalUrl != null) {
                            Toast.makeText(MainActivity.this, "تم الاتصال بسيرفر الأسعار لـ (" + mBranchName + ")", Toast.LENGTH_LONG).show();
                            saveVerifiedUrl(finalUrl);
                            loadDisplayBoard(finalUrl);
                        } else {
                            mStatusText.setText("لم يتم العثور على سيرفر الأسعار تلقائياً.\nاضغط زر Menu في الريموت لخيارات الاتصال وتغيير الفرع.");
                            mProgressBar.setVisibility(View.GONE);
                            showStatusBadge("⚠️ تعذر العثور على السيرفر (اضغط Menu بالريموت للإعدادات)", true);
                            loadOfflineDisplayBoard();
                        }
                    }
                });
            }
        });
    }

    private String discoverViaUdp() {
        DatagramSocket socket = null;
        try {
            socket = new DatagramSocket();
            socket.setBroadcast(true);
            socket.setSoTimeout(1500);

            String probe = "ATAA_RATES_DISCOVER";
            byte[] buf = probe.getBytes("UTF-8");
            DatagramPacket packet = new DatagramPacket(
                    buf, buf.length,
                    InetAddress.getByName("255.255.255.255"),
                    UDP_DISCOVERY_PORT
            );
            socket.send(packet);

            byte[] recvBuf = new byte[4096];
            DatagramPacket recvPacket = new DatagramPacket(recvBuf, recvBuf.length);
            socket.receive(recvPacket);

            String response = new String(recvPacket.getData(), 0, recvPacket.getLength(), "UTF-8");
            Log.i(TAG, "UDP response received: " + response);

            JSONObject json = new JSONObject(response);
            if ("ATAA_RATES".equals(json.optString("service")) || json.optBoolean("isAtaaRates", false)) {
                int port = json.optInt("port", 3000);
                String ip = recvPacket.getAddress().getHostAddress();
                String url = "http://" + ip + ":" + port;

                // Parse branches list
                JSONArray branchesArr = json.optJSONArray("branches");
                if (branchesArr != null) {
                    mAvailableBranches.clear();
                    for (int i = 0; i < branchesArr.length(); i++) {
                        JSONObject b = branchesArr.optJSONObject(i);
                        if (b != null) {
                            mAvailableBranches.add(new BranchItem(b.optString("slug", "main"), b.optString("name", "")));
                        }
                    }
                }

                if (verifyAtaaRatesApi(url)) {
                    return url;
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "UDP discovery probe warning: " + e.getMessage());
        } finally {
            if (socket != null) {
                try { socket.close(); } catch (Exception ignored) {}
            }
        }
        return null;
    }

    private List<String> buildCandidateUrls() {
        List<String> list = new ArrayList<String>();
        list.add("http://ataarates.net:3000");
        list.add("http://ataarates.net:8844");
        list.add("http://127.0.0.1:3000");
        list.add("http://10.0.2.2:3000");

        String localIp = getDeviceIpAddress();
        if (localIp != null && localIp.contains(".")) {
            String subnet = localIp.substring(0, localIp.lastIndexOf('.') + 1);
            int[] priorityOctets = { 1, 2, 10, 20, 50, 100, 101, 102, 105, 110, 150, 200, 254 };
            for (int octet : priorityOctets) {
                String ip = subnet + octet;
                if (!ip.equals(localIp)) {
                    list.add("http://" + ip + ":3000");
                    list.add("http://" + ip + ":8844");
                }
            }
        }

        return list;
    }

    private boolean verifyAtaaRatesApi(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
        String cleanUrl = rawUrl.trim().replaceAll("/+$", "");
        if (!cleanUrl.startsWith("http://") && !cleanUrl.startsWith("https://")) {
            cleanUrl = "http://" + cleanUrl;
        }

        HttpURLConnection conn = null;
        try {
            URL url = new URL(cleanUrl + "/api/discovery");
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(1500);
            conn.setReadTimeout(1500);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Accept", "application/json");

            int code = conn.getResponseCode();
            if (code == 200) {
                BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) {
                    sb.append(line);
                }
                reader.close();
                String body = sb.toString();

                if (body.contains("<!DOCTYPE") || body.contains("<html")) {
                    Log.w(TAG, cleanUrl + " returned HTML. Not ATAA Rates API!");
                    return false;
                }

                if (body.contains("ATAA_RATES") || body.contains("usdData") || body.contains("shopInfo")) {
                    try {
                        JSONObject json = new JSONObject(body);
                        JSONArray bArr = json.optJSONArray("branches");
                        if (bArr != null && bArr.length() > 0) {
                            mAvailableBranches.clear();
                            for (int i = 0; i < bArr.length(); i++) {
                                JSONObject b = bArr.optJSONObject(i);
                                if (b != null) {
                                    mAvailableBranches.add(new BranchItem(b.optString("slug", "main"), b.optString("name", "")));
                                }
                            }
                        }
                    } catch (Exception ignored) {}
                    return true;
                }
            }
        } catch (Exception e) {
            try {
                if (conn != null) conn.disconnect();
                URL fallbackUrl = new URL(cleanUrl + "/api/state");
                conn = (HttpURLConnection) fallbackUrl.openConnection();
                conn.setConnectTimeout(1500);
                conn.setReadTimeout(1500);
                conn.setRequestMethod("GET");
                conn.setRequestProperty("Accept", "application/json");

                int code = conn.getResponseCode();
                if (code == 200) {
                    BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = reader.readLine()) != null) {
                        sb.append(line);
                    }
                    reader.close();
                    String body = sb.toString();

                    if (!body.contains("<!DOCTYPE") && (body.contains("usdData") || body.contains("currencies"))) {
                        return true;
                    }
                }
            } catch (Exception ignored) {}
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
        return false;
    }

    private void loadDisplayBoard(String serverUrl) {
        mActiveServerUrl = serverUrl;
        String cleanUrl = serverUrl.trim().replaceAll("/+$", "");
        if (!cleanUrl.startsWith("http://") && !cleanUrl.startsWith("https://")) {
            cleanUrl = "http://" + cleanUrl;
        }

        // Dedicated URL strictly for this branch
        String targetDisplayUrl = cleanUrl + "/display?branch=" + mBranchSlug + "&app=android_tv";
        Log.i(TAG, "Loading verified ATAA Rates Display Board: " + targetDisplayUrl);
        showStatusBadge("🟢 " + mBranchName + " | متصل بـ " + cleanUrl.replace("http://", "").replace("https://", ""), false);
        mWebView.loadUrl(targetDisplayUrl);
    }

    private void loadOfflineDisplayBoard() {
        Log.i(TAG, "Loading offline bundled display board for branch: " + mBranchSlug);
        mWebView.loadUrl("file:///android_asset/www/index.html?branch=" + mBranchSlug + "&app=android_tv&screen=tv");
    }

    private void saveVerifiedUrl(String url) {
        SharedPreferences.Editor editor = getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit();
        editor.putString(KEY_VERIFIED_URL, url);
        editor.apply();
    }

    private void saveBranch(String slug, String name) {
        mBranchSlug = slug;
        mBranchName = name;
        SharedPreferences.Editor editor = getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit();
        editor.putString(KEY_SELECTED_BRANCH, slug);
        editor.putString(KEY_BRANCH_NAME, name);
        editor.apply();
    }

    private String getDeviceIpAddress() {
        try {
            List<NetworkInterface> interfaces = Collections.list(NetworkInterface.getNetworkInterfaces());
            for (NetworkInterface intf : interfaces) {
                List<InetAddress> addrs = Collections.list(intf.getInetAddresses());
                for (InetAddress addr : addrs) {
                    if (!addr.isLoopbackAddress() && addr.getAddress().length == 4) {
                        return addr.getHostAddress();
                    }
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        switch (keyCode) {
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                Toast.makeText(this, "جاري تحديث شاشة أسعار (" + mBranchName + ")...", Toast.LENGTH_SHORT).show();
                if (mWebView != null) {
                    mWebView.reload();
                }
                return true;

            case KeyEvent.KEYCODE_MENU:
            case KeyEvent.KEYCODE_SETTINGS:
            case KeyEvent.KEYCODE_PROG_BLUE:
            case KeyEvent.KEYCODE_PROG_YELLOW:
                showSettingsDialog();
                return true;

            case KeyEvent.KEYCODE_BACK:
                long now = System.currentTimeMillis();
                if (now - mLastBackPressTime > 2500) {
                    mLastBackPressTime = now;
                    Toast.makeText(this, "اضغط رجوع مرة أخرى لإغلاق شاشة الأسعار", Toast.LENGTH_SHORT).show();
                    return true;
                } else {
                    finish();
                    return true;
                }

            default:
                break;
        }
        return super.onKeyDown(keyCode, event);
    }

    /**
     * Interactive TV Settings Dialog: Configures server URL & Selects Branch for this screen.
     */
    private void showSettingsDialog() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        String defaultFallback = "https://ataarates.net:8844/#display?branch=" + mBranchSlug;
        String currentUrl = mEmbeddedDisplayUrl != null ? mEmbeddedDisplayUrl : prefs.getString(KEY_VERIFIED_URL, mActiveServerUrl != null ? mActiveServerUrl : defaultFallback);

        AlertDialog.Builder builder = new AlertDialog.Builder(this);
        builder.setTitle("إعدادات شاشة التلفزيون والفرع - ATAA Rates TV");

        String ipInfo = getDeviceIpAddress();
        StringBuilder msg = new StringBuilder();
        msg.append("الفرع المخصص لهذه الشاشة: ").append(mBranchName).append(" (").append(mBranchSlug).append(")\n");
        if (mEmbeddedDisplayUrl != null) {
            msg.append("الرابط المبرمج للشاشة: ").append(mEmbeddedDisplayUrl).append("\n");
        }
        msg.append("عنوان IP التلفزيون في الشبكة: ").append(ipInfo != null ? ipInfo : "غير متصل").append("\n\n");
        msg.append("عنوان رابط شاشة العرض (HTTPS / IP):");
        builder.setMessage(msg.toString());

        final EditText input = new EditText(this);
        input.setText(currentUrl);
        input.setSingleLine(true);
        input.setPadding(32, 24, 32, 24);
        builder.setView(input);

        // 1. Connect & Save
        builder.setPositiveButton("اتصال وحفظ", new DialogInterface.OnClickListener() {
            @Override
            public void onClick(DialogInterface dialog, int which) {
                final String userUrl = input.getText().toString().trim();
                if (userUrl.isEmpty()) return;

                mStatusText.setText("جاري اختبار والاتصال بـ: " + userUrl);
                mProgressBar.setVisibility(View.VISIBLE);

                mExecutor.execute(new Runnable() {
                    @Override
                    public void run() {
                        final boolean ok = verifyAtaaRatesApi(userUrl);
                        mHandler.post(new Runnable() {
                            @Override
                            public void run() {
                                if (ok) {
                                    Toast.makeText(MainActivity.this, "✅ تم التحقق والاتصال بنجاح بفرع (" + mBranchName + ")!", Toast.LENGTH_LONG).show();
                                    saveVerifiedUrl(userUrl);
                                    loadDisplayBoard(userUrl);
                                } else {
                                    Toast.makeText(MainActivity.this, "❌ تنبيه: هذا العنوان لا يحتوي على API أسعار عطاء الغري (قد يعود لبرنامج الحسابات). تأكد من رقم المنفذ :3000 أو :8844", Toast.LENGTH_LONG).show();
                                }
                            }
                        });
                    }
                });
            }
        });

        // 2. Change Branch Dialog Button
        builder.setNeutralButton("🏢 اختيار الفرع", new DialogInterface.OnClickListener() {
            @Override
            public void onClick(DialogInterface dialog, int which) {
                showBranchSelectionDialog();
            }
        });

        builder.setNegativeButton("إلغاء", null);
        builder.show();
    }

    /**
     * Dialog to switch the displayed branch using the TV Remote.
     */
    private void showBranchSelectionDialog() {
        final List<BranchItem> branches = new ArrayList<>();
        if (!mAvailableBranches.isEmpty()) {
            branches.addAll(mAvailableBranches);
        } else {
            branches.add(new BranchItem("main", "الفرع الرئيسي"));
            branches.add(new BranchItem("muthanna", "فرع المثنى"));
            branches.add(new BranchItem("kufa", "فرع الكوفة"));
        }

        final String[] names = new String[branches.size()];
        int selectedIndex = 0;
        for (int i = 0; i < branches.size(); i++) {
            names[i] = branches.get(i).name + " (" + branches.get(i).slug + ")";
            if (branches.get(i).slug.equals(mBranchSlug)) {
                selectedIndex = i;
            }
        }

        AlertDialog.Builder bBuilder = new AlertDialog.Builder(this);
        bBuilder.setTitle("اختر فرع هذه الشاشة (TV Display Branch)");
        bBuilder.setSingleChoiceItems(names, selectedIndex, new DialogInterface.OnClickListener() {
            @Override
            public void onClick(DialogInterface dialog, int which) {
                BranchItem selected = branches.get(which);
                saveBranch(selected.slug, selected.name);
                Toast.makeText(MainActivity.this, "تم تحويل الشاشة إلى: " + selected.name, Toast.LENGTH_SHORT).show();
                dialog.dismiss();

                if (mActiveServerUrl != null) {
                    loadDisplayBoard(mActiveServerUrl);
                } else {
                    loadOfflineDisplayBoard();
                }
            }
        });
        bBuilder.setNegativeButton("إلغاء", null);
        bBuilder.show();
    }

    @Override
    protected void onResume() {
        super.onResume();
        applyFullscreen();
        if (mWebView != null) {
            mWebView.onResume();
            mWebView.resumeTimers();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (mWebView != null) {
            mWebView.onPause();
            mWebView.pauseTimers();
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        mExecutor.shutdownNow();
        if (mMulticastLock != null && mMulticastLock.isHeld()) {
            try { mMulticastLock.release(); } catch (Exception ignored) {}
        }
        if (mWakeLock != null && mWakeLock.isHeld()) {
            try { mWakeLock.release(); } catch (Exception ignored) {}
        }
        if (mWebView != null) {
            mWebView.destroy();
        }
    }
}
