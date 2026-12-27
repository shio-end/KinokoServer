package app.oshi.kinoko;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

public final class AccountsCheck {
  static void check(boolean ok) {
    if (!ok) throw new AssertionError();
  }

  static JSONObject user(String id, String name, String testSecret, String port, boolean disabled)
      throws Exception {
    return new JSONObject()
        .put("id", id)
        .put("name", name)
        .put("pass", testSecret)
        .put("disabled", disabled)
        .put("grants", new JSONObject().put(port, new JSONObject().put("r", "lv").put("path", "")));
  }

  static String request(Server s, String name, String pass, int code) throws Exception {
    HttpURLConnection conn =
        (HttpURLConnection) new URL("http://127.0.0.1:" + s.port + "/_k/login").openConnection();
    conn.setRequestMethod("POST");
    conn.setConnectTimeout(2000);
    conn.setReadTimeout(5000);
    conn.setRequestProperty("X-Kinoko", "1");
    conn.setRequestProperty("Content-Type", "application/json");
    conn.setDoOutput(true);
    byte[] body =
        new JSONObject()
            .put("name", name)
            .put("pass", pass)
            .toString()
            .getBytes(StandardCharsets.UTF_8);
    try (OutputStream out = conn.getOutputStream()) {
      out.write(body);
    }
    check(conn.getResponseCode() == code);
    if (code == 200) {
      check(conn.getHeaderField("Set-Cookie").startsWith("k_" + s.port + "="));
      conn.disconnect();
      return "";
    }
    check(conn.getHeaderField("Set-Cookie") == null);
    try (BufferedReader in =
        new BufferedReader(new InputStreamReader(conn.getErrorStream(), StandardCharsets.UTF_8))) {
      return in.readLine();
    } finally {
      conn.disconnect();
    }
  }

  public static void main(String[] args) throws Exception {
    String testSecret = "012345" + System.nanoTime(), changed = "ใหม่ 🎨 " + System.nanoTime();
    JSONArray users =
        new JSONArray()
            .put(user("a", "00754", testSecret, "folder", false))
            .put(user("b", "disabled", testSecret, "folder", true))
            .put(user("c", "second", testSecret, "other", false));
    Accounts.prepare(users, new JSONArray());
    check(!users.toString().contains(testSecret));
    JSONArray edited = new JSONArray(users.toString());
    Accounts.forDisplay(edited);
    check(!edited.toString().contains("hash"));
    edited.getJSONObject(0).put("pass", "");
    Accounts.prepare(edited, users);
    check(
        users.getJSONObject(0).getString("hash").equals(edited.getJSONObject(0).getString("hash")));
    JSONObject cfg =
        new JSONObject()
            .put("id", "folder")
            .put("port", 8081)
            .put("type", "cloud")
            .put("name", "My Cloud");
    ArrayList<String> logs = new ArrayList<>();
    Local local =
        new Local() {
          public void log(String line) {
            logs.add(line);
          }
        };
    try (Server s = new Server(cfg, edited, local, null)) {
      s.listen("127.0.0.1");
      request(s, "00754", testSecret, 200);
      String error = request(s, "missing", testSecret, 401);
      check(s.loginIssue.contains("ไม่พบชื่อ"));
      check(request(s, "disabled", testSecret, 401).equals(error));
      check(s.loginIssue.contains("ระงับ"));
      check(request(s, "second", testSecret, 401).equals(error));
      check(s.loginIssue.contains("ไม่มีสิทธิ์"));
      check(request(s, "00754", "mistyped", 401).equals(error));
      check(s.loginIssue.contains("รหัสผ่านไม่ตรง"));
      check(
          !logs.toString().contains(testSecret)
              && !logs.toString().contains("mistyped")
              && !logs.toString().contains("missing"));
      request(s, "00754", testSecret, 200);
      check(s.loginIssue.isEmpty());
    }
    JSONArray reset = new JSONArray(edited.toString());
    Accounts.forDisplay(reset);
    reset.getJSONObject(0).put("pass", changed);
    Accounts.prepare(reset, edited);
    check(!reset.toString().contains(changed));
    try (Server s = new Server(cfg, new JSONArray(reset.toString()), local, null)) {
      s.listen("127.0.0.1");
      request(s, "00754", testSecret, 401);
      request(s, "00754", changed, 200);
    }
    System.out.println(
        "PASS local My Cloud :8081 numeric username, stored password, access checks, local-only"
            + " reasons and password reset");
  }
}
