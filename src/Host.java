package app.oshi.kinoko;

import static java.nio.charset.StandardCharsets.*;

import android.app.*;
import android.content.*;
import android.net.*;
import android.os.*;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import org.json.*;

public class Host extends Service implements Server.Env {
  static final ConcurrentHashMap<String, Live> running = new ConcurrentHashMap<>();
  static final Deque<String> logs = new ArrayDeque<>();
  static final ScheduledExecutorService work = Executors.newSingleThreadScheduledExecutor();
  static volatile boolean busy = false;
  static volatile long completed;

  static JSONObject config(Context ctx) throws Exception {
    return new JSONObject(
        ctx.getSharedPreferences("kinoko", 0)
            .getString(
                "cfg",
                "{\"profiles\":[{\"id\":\"main\",\"name\":\"Enchanted"
                    + " Forest\"}],\"ports\":[],\"users\":[]}"));
  }

  static synchronized void note(String s) {
    logs.addFirst(
        new java.text.SimpleDateFormat("HH:mm:ss", Locale.US).format(new Date()) + "  " + s);
    while (logs.size() > 80) logs.removeLast();
  }

  public void log(String s) {
    note(s);
  }

  static synchronized String status() {
    try {
      JSONObject all = new JSONObject();
      for (Live v : running.values()) {
        Server s = v.s;
        all.put(
            s.id,
            new JSONObject()
                .put("port", s.port)
                .put("loginIssue", s.loginIssue)
                .put("endpoints", v.exposure.endpoints)
                .put("waiting", v.exposure.waiting)
                .put("since", (System.currentTimeMillis() - s.start) / 1000)
                .put("up", s.sent.get())
                .put("down", s.received.get())
                .put("users", s.online())
                .put("link", s.remote)
                .put("msg", s.tunnelStatus));
      }
      return new JSONObject()
          .put("running", all)
          .put("logs", new JSONArray(logs))
          .put("completed", completed)
          .put("busy", busy)
          .toString();
    } catch (Exception e) {
      return "{}";
    }
  }

  private final Covers covers = new Covers();

  public byte[] cover(Server.Node n, String type) throws Exception {
    return covers.load(this, (Doc) n, type);
  }

  final Map<String, byte[]> assets = new ConcurrentHashMap<>();

  public byte[] asset(String n) throws Exception {
    if (assets.containsKey(n)) return assets.get(n);
    try (InputStream in = getAssets().open(n)) {
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      byte[] b = new byte[32768];
      for (int m; (m = in.read(b)) != -1; ) out.write(b, 0, m);
      assets.put(n, out.toByteArray());
      return out.toByteArray();
    }
  }

  class Live {
    Server s;
    final Exposure exposure;
    volatile java.lang.Process process;

    Live(JSONObject p, JSONArray users) throws Exception {
      String type = p.getString("type");
      if (type.equals("proxy")) {
        int target = p.getInt("target");
        Server.need(
            target >= 1024 && target <= 65535 && target != p.getInt("port"),
            400,
            "ตรวจสอบพอร์ตปลายทาง");
      }
      s =
          new Server(
              p,
              users,
              Host.this,
              type.equals("proxy") ? null : Doc.open(Host.this, p.getString("root")));
      try {
        exposure = new Exposure(s);
        Routes table = Networks.inspect(Host.this, true);
        exposure.update(table);
        if (p.optBoolean("tunnel") && !s.listeners.containsKey("127.0.0.1"))
          throw new BindException("loopback");
        if (exposure.endpoints.length() == 0) {
          for (int i = 0; i < exposure.waiting.length(); i++) {
            if (exposure.waiting.getJSONObject(i).getString("why").equals("bind"))
              throw new BindException("IP");
          }
        }
      } catch (Exception e) {
        s.close();
        throw e;
      }
    }

    void startTunnel() {
      s.tunnelStatus = "กำลังขอลิงก์…";
      new Thread(
              () -> {
                String lastError = "";
                try {
                  ProcessBuilder b =
                      new ProcessBuilder(
                          getApplicationInfo().nativeLibraryDir + "/libcloudflared.so",
                          "tunnel",
                          "--no-autoupdate",
                          "--protocol",
                          "http2",
                          "--url",
                          "http://127.0.0.1:" + s.port);
                  b.directory(getFilesDir());
                  b.environment().put("HOME", getFilesDir().getPath());
                  b.environment().put("TMPDIR", getCacheDir().getPath());
                  b.redirectErrorStream(true);
                  process = b.start();
                  if (s.closed) {
                    process.destroyForcibly();
                    return;
                  }
                  Pattern url = Pattern.compile("https://[a-z0-9-]+\\.trycloudflare\\.com");
                  try (BufferedReader r =
                      new BufferedReader(new InputStreamReader(process.getInputStream(), UTF_8))) {
                    for (String line; !s.closed && (line = r.readLine()) != null; ) {
                      Matcher m = url.matcher(line);
                      if (m.find()) {
                        s.remote = m.group();
                        s.tunnelStatus = "กำลังเชื่อมต่อ…";
                      }
                      if (line.contains("Registered tunnel connection")) {
                        s.tunnelStatus = "Tunnel ออนไลน์";
                        note(s.port + " • " + s.tunnelStatus);
                      }
                      if (line.contains(" ERR ")
                          || line.toLowerCase(Locale.US).contains("failed")
                          || line.contains("error")) {
                        lastError = line.substring(0, Math.min(line.length(), 170));
                        if (line.contains("Retrying") || line.contains("connection error"))
                          s.tunnelStatus = "กำลังเชื่อมต่อใหม่";
                      }
                    }
                  }
                  process.waitFor();
                } catch (Exception e) {
                  lastError = e.toString();
                } finally {
                  if (process != null) process.destroyForcibly();
                  s.remote = "";
                  if (!s.closed) {
                    s.tunnelStatus = "Tunnel หยุด • ตรวจบันทึก";
                    note(s.port + " • Tunnel " + lastError);
                  }
                }
              },
              "tunnel-" + s.port)
          .start();
    }

    void stop() {
      if (process != null) process.destroyForcibly();
      s.close();
      note(s.port + " • หยุดแล้ว");
    }
  }

  Notification notification() {
    PendingIntent home =
        PendingIntent.getActivity(
            this, 1, new Intent(this, Main.class), PendingIntent.FLAG_IMMUTABLE);
    PendingIntent stop =
        PendingIntent.getService(
            this,
            2,
            new Intent(this, Host.class).setAction("allOff"),
            PendingIntent.FLAG_IMMUTABLE);
    return new Notification.Builder(this, "server")
        .setSmallIcon(android.R.drawable.stat_sys_upload)
        .setContentTitle("Kinoko Cloud")
        .setContentText("เซิร์ฟเวอร์ส่วนตัว • " + running.size() + " พอร์ต")
        .setContentIntent(home)
        .setOngoing(true)
        .addAction(new Notification.Action.Builder(null, "หยุดทั้งหมด", stop).build())
        .build();
  }

  static void reconcile(Routes table) {
    for (Live v : running.values()) {
      try {
        v.exposure.update(table);
      } catch (Exception e) {
        note(v.s.port + " • ตรวจ IP ไม่สำเร็จ");
      }
    }
  }

  ScheduledFuture<?> timer, netTimer;
  volatile int latest;

  public void onCreate() {
    super.onCreate();
    getSystemService(NotificationManager.class)
        .createNotificationChannel(
            new NotificationChannel("server", "Kinoko Cloud", NotificationManager.IMPORTANCE_LOW));
    netTimer =
        work.scheduleWithFixedDelay(
            () -> {
              if (!running.isEmpty()) reconcile(Networks.inspect(this, false));
            },
            4,
            4,
            TimeUnit.SECONDS);
    timer =
        work.scheduleWithFixedDelay(
            () -> {
              for (Live a : running.values()) {
                Server s = a.s;
                s.prune();
                long mins = s.cfg.optInt("idle");
                if (mins > 0
                    && s.active.isEmpty()
                    && System.currentTimeMillis() - s.last >= 60000L * mins) {
                  running.remove(s.id);
                  a.stop();
                  finish(latest);
                }
              }
            },
            15,
            15,
            TimeUnit.SECONDS);
  }

  public IBinder onBind(Intent i) {
    return null;
  }

  void finish(int sid) {
    if (latest != sid) return;
    if (running.isEmpty()) stopSelfResult(sid);
    else getSystemService(NotificationManager.class).notify(42, notification());
  }

  public int onStartCommand(Intent i, int f, int sid) {
    latest = sid;
    busy = true;
    startForeground(42, notification());
    work.execute(
        () -> {
          try {
            String a = i.getAction(), id = i.getStringExtra("id");
            JSONObject cfg = config(this);
            JSONArray ports = cfg.getJSONArray("ports");
            if ("allOff".equals(a)) {
              stopEverything();
            } else
              for (int j = 0; j < ports.length(); j++) {
                JSONObject p = ports.getJSONObject(j);
                String key = p.getString("id");
                boolean group = a.startsWith("group");
                if (!id.equals(p.getString(group ? "profile" : "id"))) continue;
                if (a.endsWith("Off")) {
                  Live prev = running.remove(key);
                  if (prev != null) prev.stop();
                  continue;
                }
                if (running.containsKey(key) || group && !p.optBoolean("enabled", true)) continue;
                try {
                  Live v = new Live(p, cfg.getJSONArray("users"));
                  running.put(key, v);
                  note(v.s.port + " • เริ่ม " + p.getString("name"));
                  if (p.optBoolean("tunnel")) v.startTunnel();
                } catch (Exception ex) {
                  String msg =
                      ex instanceof BindException
                          ? "เปิด IP ไม่ได้ หรือมีแอปอื่นใช้พอร์ตอยู่"
                          : ex instanceof SecurityException
                              ? "กรุณาเลือกโฟลเดอร์ใหม่"
                              : ex.getMessage();
                  note("⚠ " + p.optInt("port") + " • " + msg);
                }
              }
          } catch (Exception ex) {
            note("⚠ " + ex.getMessage());
          } finally {
            completed++;
            if (sid == latest) busy = false;
            finish(sid);
          }
        });
    return START_NOT_STICKY;
  }

  void stopEverything() {
    for (Live v : running.values()) v.stop();
    running.clear();
  }

  public void onDestroy() {
    timer.cancel(false);
    netTimer.cancel(false);
    work.execute(this::stopEverything);
    super.onDestroy();
  }
}
