package net.vonchess.app;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

public class MainActivity extends BridgeActivity {
    private String pendingPgn = null;
    private String pendingFileName = null;

    public class PgnBridge {
        @JavascriptInterface
        public String getPendingPgn() {
            String pgn = pendingPgn;
            pendingPgn = null;
            return pgn;
        }

        @JavascriptInterface
        public String getPendingFileName() {
            String name = pendingFileName;
            pendingFileName = null;
            return name;
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView.setWebContentsDebuggingEnabled(true);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new PgnBridge(), "NativePgnBridge");
        }
        handleIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    private void handleIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_VIEW.equals(action) || Intent.ACTION_SEND.equals(action)) {
            Uri uri = intent.getData();
            if (uri == null && intent.hasExtra(Intent.EXTRA_STREAM)) {
                uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            }
            if (uri != null) {
                readPgnFromUri(uri);
            }
        }
    }

    private void readPgnFromUri(Uri uri) {
        try {
            String fileName = "Imported Study";
            Cursor cursor = getContentResolver().query(uri, null, null, null, null);
            if (cursor != null) {
                int nameIndex = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (nameIndex != -1 && cursor.moveToFirst()) {
                    fileName = cursor.getString(nameIndex);
                }
                cursor.close();
            } else if (uri.getLastPathSegment() != null) {
                fileName = uri.getLastPathSegment();
            }

            InputStream is = getContentResolver().openInputStream(uri);
            if (is != null) {
                BufferedReader reader = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) {
                    sb.append(line).append("\n");
                }
                reader.close();
                is.close();

                final String pgnText = sb.toString();
                final String finalFileName = fileName;
                this.pendingPgn = pgnText;
                this.pendingFileName = finalFileName;

                if (getBridge() != null && getBridge().getWebView() != null) {
                    WebView webView = getBridge().getWebView();
                    webView.post(() -> {
                        try {
                            JSONObject json = new JSONObject();
                            json.put("name", finalFileName);
                            json.put("pgn", pgnText);
                            String js = "window.dispatchEvent(new CustomEvent('nativePgnOpened', { detail: " + json.toString() + " }));";
                            webView.evaluateJavascript(js, null);
                        } catch (Exception e) {
                            e.printStackTrace();
                        }
                    });
                }
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }
}
