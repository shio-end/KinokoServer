package app.oshi.kinoko;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.util.*;
import org.json.*;

public class Main extends Activity {
  WebView web;

  void js(String code) {
    runOnUiThread(
        () -> {
          if (!isDestroyed()) web.evaluateJavascript(code, null);
        });
  }

  void info(String msg) {
    js("toast(" + JSONObject.quote(msg) + ")");
  }

  protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    web.setBackgroundColor(0xfff6f5f0);
    if (Build.VERSION.SDK_INT >= 35)
      web.setOnApplyWindowInsetsListener(
          (v, i) -> {
            v.setPadding(
                i.getSystemWindowInsetLeft(),
                i.getSystemWindowInsetTop(),
                i.getSystemWindowInsetRight(),
                i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
          });

    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setDomStorageEnabled(false);
    web.setWebViewClient(
        new WebViewClient() {
          public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return true;
          }

          public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String p = u.getLastPathSegment();
            if ("https".equals(u.getScheme())
                && "kinoko.invalid".equals(u.getHost())
                && p != null
                && p.matches("[a-z0-9]+\\.(css|html|js|png|webp|txt|woff2)"))
              try {
                return new WebResourceResponse(
                    Server.mime(p),
                    (p.endsWith("webp") || p.endsWith("woff2")) ? null : "UTF-8",
                    getAssets().open(p));
              } catch (Exception ignored) {
              }
            return new WebResourceResponse("text/plain", "UTF-8", null);
          }
        });
    web.setWebChromeClient(new WebChromeClient());
    web.addJavascriptInterface(new Bridge(), "Device");
    web.loadUrl("https://kinoko.invalid/admin.html");
  }

  public void onBackPressed() {
    web.evaluateJavascript(
        "typeof back==='function'&&back()",
        r -> {
          if (!"true".equals(r)) moveTaskToBack(true);
        });
  }

  protected void onDestroy() {
    web.removeJavascriptInterface("Device");
    web.destroy();
    super.onDestroy();
  }

  public class Bridge {
    @JavascriptInterface
    public boolean reducedMotion() {
      return getPreferences(0).getBoolean("reduceMotion", false);
    }

    @JavascriptInterface
    public void setReducedMotion(boolean reduced) {
      getPreferences(0).edit().putBoolean("reduceMotion", reduced).apply();
    }

    @JavascriptInterface
    public String load() {
      try {
        JSONObject cfg = Host.config(Main.this);
        JSONArray users = cfg.getJSONArray("users");
        Accounts.forDisplay(users);
        return cfg.toString();
      } catch (Exception ex) {
        return "{}";
      }
    }

    @JavascriptInterface
    public String status() {
      return Host.status();
    }

    @JavascriptInterface
    public String networks(boolean force) {
      try {
        Routes table = Networks.inspect(Main.this, force);
        if (force) Host.work.execute(() -> Host.reconcile(table));
        return table.json().toString();
      } catch (Exception e) {
        return "{\"items\":[],\"installed\":false}";
      }
    }

    @JavascriptInterface
    public void tailscale() {
      runOnUiThread(
          () -> {
            try {
              Intent i = getPackageManager().getLaunchIntentForPackage(Networks.PACKAGE);
              if (i != null) {
                startActivity(i);
                return;
              }
            } catch (Exception ignored) {
            }
            info("เปิดแอป Tailscale ไม่ได้ กรุณาตรวจสอบว่าติดตั้งแล้ว");
          });
    }

    @JavascriptInterface
    public String storage() {
      StatFs s = new StatFs(getFilesDir().getPath());
      return s.getAvailableBytes() + "," + s.getTotalBytes();
    }

    @JavascriptInterface
    public void copy(String s) {
      runOnUiThread(
          () ->
              getSystemService(ClipboardManager.class)
                  .setPrimaryClip(ClipData.newPlainText("Kinoko Cloud", s)));
    }

    @JavascriptInterface
    public void browse(String addr) {
      if (addr.matches(
          "http://127\\.0\\.0\\.1:[0-9]+/?|https://[a-z0-9-]+\\.trycloudflare\\.com/?"))
        runOnUiThread(
            () -> {
              try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(addr)));
              } catch (Exception e) {
                info("ไม่พบเบราว์เซอร์");
              }
            });
    }

    @JavascriptInterface
    public void folder() {
      runOnUiThread(
          () -> {
            try {
              startActivityForResult(
                  new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(195), 77);
            } catch (Exception e) {
              info("ไม่พบตัวเลือกโฟลเดอร์");
            }
          });
    }

    @JavascriptInterface
    public void action(String a, String id) {
      if (!a.matches("allOff|portOn|portOff|groupOn|groupOff")) return;
      runOnUiThread(
          () -> {
            try {
              if (a.endsWith("On")
                  && Build.VERSION.SDK_INT >= 33
                  && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != 0
                  && !getPreferences(0).getBoolean("asked", false)) {
                getPreferences(0).edit().putBoolean("asked", true).apply();
                requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, 11);
              }
              startForegroundService(
                  new Intent(Main.this, Host.class).setAction(a).putExtra("id", id));
            } catch (Exception ex) {
              info("เปิดบริการไม่ได้ " + ex.getMessage());
            }
          });
    }

    @JavascriptInterface
    public void save(String data) {
      Host.work.execute(
          () -> {
            try {
              JSONObject cfg = new JSONObject(data);
              JSONArray users = cfg.getJSONArray("users"),
                  old = Host.config(Main.this).getJSONArray("users");
              Accounts.prepare(users, old);
              Server.need(Host.running.isEmpty(), 400, "หยุดทุกพอร์ตก่อนบันทึก");
              if (!getSharedPreferences("kinoko", 0)
                  .edit()
                  .putString("cfg", cfg.toString())
                  .commit()) throw new IOException();
              js("saved('')");
            } catch (Exception ex) {
              js("saved(" + JSONObject.quote(String.valueOf(ex.getMessage())) + ")");
            }
          });
    }
  }

  protected void onActivityResult(int r, int code, Intent i) {
    super.onActivityResult(r, code, i);
    if (r == 77 && code == RESULT_OK && i != null) {
      try {
        Uri u = i.getData();
        getContentResolver().takePersistableUriPermission(u, i.getFlags() & 3);
        Doc d = Doc.open(this, u.toString());
        js("picked(" + JSONObject.quote(u.toString()) + "," + JSONObject.quote(d.name()) + ")");
      } catch (Exception ex) {
        info("อ่านโฟลเดอร์นี้ไม่ได้ ลองเลือกโฟลเดอร์ย่อยในเครื่อง");
      }
    }
  }
}
