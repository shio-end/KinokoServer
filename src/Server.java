package app.oshi.kinoko;

import static java.nio.charset.StandardCharsets.*;

import java.io.*;
import java.net.*;
import java.security.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import java.util.zip.*;
import javax.crypto.*;
import javax.crypto.spec.*;
import org.json.*;

class Server implements Closeable {
  interface Node {
    String name();

    boolean dir();

    long size();

    long modified();

    List<Node> list() throws Exception;

    Node create(String name, boolean dir) throws Exception;

    InputStream read() throws Exception;

    OutputStream write() throws Exception;

    void rename(String to) throws Exception;

    void delete() throws Exception;

    void move(Node parent, Node dest) throws Exception;

    default Node child(String s) throws Exception {
      for (Node n : list()) if (n.name().equals(s)) return n;
      return null;
    }
  }

  interface Env {
    byte[] asset(String name) throws Exception;

    byte[] cover(Node n, String kind) throws Exception;

    void log(String line);
  }

  static final SecureRandom random = new SecureRandom();

  static String token() {
    byte[] b = new byte[24];
    random.nextBytes(b);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
  }

  static String hash(String password, String salt) throws Exception {
    PBEKeySpec k = new PBEKeySpec(password.toCharArray(), salt.getBytes(UTF_8), 210000, 256);
    return salt
        + "."
        + Base64.getEncoder()
            .encodeToString(
                SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
                    .generateSecret(k)
                    .getEncoded());
  }

  static class Err extends RuntimeException {
    int code;

    Err(int c, String s) {
      super(s);
      code = c;
    }
  }

  static void need(boolean ok, int code, String s) {
    if (!ok) throw new Err(code, s);
  }

  static void valid(String n) {
    need(
        n.length() > 0
            && n.length() <= 255
            && !n.equals(".")
            && !n.equals("..")
            && !n.contains("/")
            && !n.contains("\\")
            && !n.matches("(?s).*\\p{Cntrl}.*")
            && !n.trim().toLowerCase(Locale.ROOT).startsWith(".kinoko"),
        400,
        "ชื่อไฟล์ไม่ถูกต้อง");
  }

  static Node find(Node root, String path) throws Exception {
    Node n = root;
    for (String p : path.split("/"))
      if (!p.isEmpty()) {
        valid(p);
        need(n.dir(), 404, "ไม่พบโฟลเดอร์");
        n = n.child(p);
        need(n != null, 404, "ไม่พบไฟล์");
      }
    return n;
  }

  static String parent(String s) {
    int i = s.lastIndexOf('/');
    return i < 0 ? "" : s.substring(0, i);
  }

  static String base(String s) {
    return s.substring(s.lastIndexOf('/') + 1);
  }

  static String enc(String s) throws Exception {
    return URLEncoder.encode(s, "UTF-8").replace("+", "%20");
  }

  static String dec(String s) throws Exception {
    return URLDecoder.decode(s.replace("+", "%2B"), "UTF-8");
  }

  static String mime(String s) {
    String e = s.substring(s.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
    switch (e) {
      case "mjs":
      case "js":
        return "text/javascript";
      case "json":
        return "application/json";
      case "css":
        return "text/css";
      case "html":
      case "htm":
        return "text/html";
      case "webp":
      case "avif":
      case "gif":
      case "png":
      case "jpeg":
        return "image/" + e;
      case "jpg":
        return "image/jpeg";
      case "svg":
        return "image/svg+xml";
      case "webmanifest":
        return "application/manifest+json";
      case "woff":
      case "woff2":
      case "ttf":
        return "font/" + e;
      case "apk":
        return "application/vnd.android.package-archive";
      case "heic":
      case "heif":
      case "bmp":
        return "image/" + e;
      case "mkv":
        return "video/x-matroska";
      case "3gp":
        return "video/3gpp";
      case "avi":
        return "video/x-msvideo";
      case "mp4":
      case "webm":
        return "video/" + e;
      case "m4v":
        return "video/mp4";
      case "mov":
        return "video/quicktime";
      case "m4a":
        return "audio/mp4";
      case "ogg":
      case "wav":
      case "flac":
        return "audio/" + e;
      case "mp3":
        return "audio/mpeg";
      case "wasm":
        return "application/wasm";
      case "txt":
        return "text/plain";
      case "pdf":
        return "application/pdf";
      default:
        String t = URLConnection.guessContentTypeFromName(s);
        return t == null ? "application/octet-stream" : t;
    }
  }

  final JSONObject cfg;
  final JSONArray users;
  final Env env;
  final Node root;
  final String mode, id, cookie;
  final int port;
  final Map<String, ServerSocket> listeners = new ConcurrentHashMap<>();
  final Set<Socket> active = Collections.newSetFromMap(new ConcurrentHashMap<Socket, Boolean>());
  final ThreadPoolExecutor pool =
      new ThreadPoolExecutor(0, 12, 20, TimeUnit.SECONDS, new SynchronousQueue<Runnable>());
  final AtomicLong sent = new AtomicLong(), received = new AtomicLong();
  volatile long last = System.currentTimeMillis();
  final long start = last;
  volatile String remote = "", tunnelStatus = "";
  // Local management UI only. Never expose failure details to the HTTP client.
  volatile String loginIssue = "";
  volatile boolean closed;

  // Multi-request uploads keep a single stream open so providers need not support append.
  static class Upload {
    final Node file, parent;
    final String owner, name;
    final long total;
    final OutputStream stream;
    long written, updated = System.currentTimeMillis();

    Upload(Node file, Node parent, String owner, String name, long total) throws Exception {
      this.file = file;
      this.parent = parent;
      this.owner = owner;
      this.name = name;
      this.total = total;
      stream = file.write();
    }

    void discard() {
      try {
        stream.close();
      } catch (Exception ignored) {
      }
      try {
        file.delete();
      } catch (Exception ignored) {
      }
    }
  }

  final Map<String, Upload> pending = new ConcurrentHashMap<>();

  void prune() {
    for (Map.Entry<String, Upload> entry : pending.entrySet()) {
      Upload u = entry.getValue();
      if (closed || System.currentTimeMillis() - u.updated > 180000)
        synchronized (u) {
          if ((closed || System.currentTimeMillis() - u.updated > 180000)
              && pending.remove(entry.getKey(), u)) u.discard();
        }
    }
  }

  static final Object mutation = new Object();
  final Map<String, Session> sessions = new ConcurrentHashMap<>();

  static class Session {
    JSONObject user;
    long expires;

    Session(JSONObject u) {
      user = u;
      expires = System.currentTimeMillis() + 8 * 3600000L;
    }
  }

  final ArrayDeque<Long> attempts = new ArrayDeque<>();

  Server(JSONObject c, JSONArray u, Env e, Node n) throws Exception {
    cfg = c;
    users = u;
    env = e;
    root = n;
    mode = c.getString("type");
    id = c.getString("id");
    port = c.getInt("port");
    cookie = "k_" + port;
    need(port >= 1024 && port <= 65535, 400, "พอร์ตต้องอยู่ในช่วง 1024–65535");
    need(auth() || mode.equals("web") && !c.optBoolean("tunnel"), 400, "ต้องเปิดการเข้าสู่ระบบ");
    if (auth()) {
      boolean ok = false;
      for (int i = 0; i < users.length(); i++) if (grant(users.getJSONObject(i)) != null) ok = true;
      need(ok, 400, "เพิ่มผู้ใช้และให้สิทธิ์พอร์ต " + port + " ก่อน");
    }
  }

  boolean auth() {
    return cfg.optBoolean("auth", true);
  }

  JSONObject grant(JSONObject u) throws Exception {
    if (u.optBoolean("disabled")) return null;
    return u.getJSONObject("grants").optJSONObject(id);
  }

  synchronized void listen(String address) throws Exception {
    if (closed) throw new IOException();
    if (listeners.containsKey(address)) return;
    ServerSocket l = new ServerSocket();
    try {
      l.setReuseAddress(true);
      InetAddress local = InetAddress.getByName(address);
      need(!local.isAnyLocalAddress() && !local.isMulticastAddress(), 400, "IP");
      l.bind(new InetSocketAddress(local, port), 32);
      listeners.put(address, l);
    } catch (Exception e) {
      l.close();
      throw e;
    }
    new Thread(
            () -> {
              while (!closed && !l.isClosed())
                try {
                  Socket s = l.accept();
                  s.setSoTimeout(30000);
                  active.add(s);
                  if (l.isClosed() || closed) {
                    active.remove(s);
                    s.close();
                    break;
                  }
                  try {
                    pool.execute(
                        () -> {
                          try {
                            new Request(s).run();
                          } catch (Exception ignored) {
                          } finally {
                            active.remove(s);
                            try {
                              s.close();
                            } catch (Exception ignored) {
                            }
                          }
                        });
                  } catch (RejectedExecutionException ex) {
                    active.remove(s);
                    s.close();
                  }
                } catch (Exception ex) {
                  if (!closed && !l.isClosed()) env.log("รับการเชื่อมต่อไม่ได้ " + port);
                  listeners.remove(address, l);
                  try {
                    l.close();
                  } catch (IOException ignored) {
                  }
                  break;
                }
            },
            "listen-" + port)
        .start();
  }

  synchronized void unlisten(String address) {
    ServerSocket ss = listeners.remove(address);
    if (ss != null)
      try {
        ss.close();
      } catch (IOException ignored) {
      }
    for (Socket client : active)
      if (Routes.literal(client.getLocalAddress()).equals(address))
        try {
          client.close();
        } catch (IOException ignored) {
        }
  }

  public synchronized void close() {
    closed = true;
    for (String addr : new ArrayList<>(listeners.keySet())) unlisten(addr);
    pool.shutdownNow();
    for (Socket s : active)
      try {
        s.close();
      } catch (Exception ignored) {
      }
    sessions.clear();
    prune();
  }

  int online() {
    long t = System.currentTimeMillis();
    for (Map.Entry<String, Session> e : sessions.entrySet())
      if (e.getValue().expires < t) sessions.remove(e.getKey());
    return sessions.size();
  }

  class Request {
    final InputStream in;
    final OutputStream out;
    String method, raw, path, host, rights = "", key = "", who = "";
    Map<String, String> h = new HashMap<>(), q = new HashMap<>();
    boolean started, tls, chunked;
    long length;

    final InetAddress local;

    Request(Socket s) throws IOException {
      local = s.getLocalAddress();
      in = new BufferedInputStream(s.getInputStream(), 32768);
      out =
          new BufferedOutputStream(
              new OutputStream() {
                OutputStream o = s.getOutputStream();

                public void write(int b) throws IOException {
                  o.write(b);
                  sent.incrementAndGet();
                }

                public void write(byte[] b, int i, int n) throws IOException {
                  o.write(b, i, n);
                  sent.addAndGet(n);
                }
              },
              65536);
    }

    String line() throws Exception {
      StringBuilder b = new StringBuilder();
      for (int ch; (ch = in.read()) >= 0; ) {
        if (ch == '\n') return b.toString();
        if (ch != '\r') b.append((char) ch);
        else {
          need(in.read() == '\n', 400, "CRLF");
          return b.toString();
        }
        need(b.length() < 8192, 431, "Too long");
      }
      throw new EOFException();
    }

    void run() throws IOException {
      try {
        parse();
        handle();
      } catch (Exception e) {
        if (!started) {
          int c =
              e instanceof Err
                  ? ((Err) e).code
                  : e instanceof SecurityException
                      ? 403
                      : e instanceof IllegalArgumentException ? 400 : 500;
          if (c >= 500) env.log(port + " • " + e.getClass().getSimpleName());
          text(c, e instanceof Err ? e.getMessage() : "ดำเนินการไม่ได้ ตรวจสอบไฟล์และการเชื่อมต่อ");
        }
      } finally {
        out.flush();
      }
    }

    void parse() throws Exception {
      String[] r = line().split(" ");
      need(
          r.length == 3
              && r[1].startsWith("/")
              && !r[1].startsWith("//")
              && !r[1].contains("\\")
              && !r[1].matches(".*\\p{Cntrl}.*"),
          400,
          "Bad request");
      method = r[0];
      raw = r[1];
      int total = 0;
      for (String s; !(s = line()).isEmpty(); ) {
        int n = s.indexOf(':');
        need(n > 0 && (total += s.length()) < 32768, 400, "Invalid header");
        String k = s.substring(0, n).toLowerCase(Locale.ROOT);
        need(
            k.matches("[a-z0-9_-]+")
                && (!h.containsKey(k)
                    || !k.matches("host|content-length|origin|transfer-encoding")),
            400,
            "Invalid header");
        h.put(k, s.substring(n + 1).trim());
      }
      host = h.getOrDefault("host", "").toLowerCase(Locale.ROOT);
      tls = local.isLoopbackAddress() && !remote.isEmpty() && remote.equals("https://" + host);
      need(tls || Routes.accepts(host, local, port), 403, "Host ไม่ได้รับอนุญาต");
      need(method.equals("GET") || method.equals("HEAD") || method.equals("POST"), 405, "Method");
      if (method.equals("POST") && h.containsKey("origin"))
        need(h.get("origin").equals((tls ? "https" : "http") + "://" + host), 403, "Origin");
      int i = raw.indexOf('?');
      path = dec(i < 0 ? raw : raw.substring(0, i));
      if (i >= 0)
        for (String p : raw.substring(i + 1).split("&")) {
          int k = p.indexOf('=');
          if (k >= 0)
            q.put(
                URLDecoder.decode(p.substring(0, k), "UTF-8"),
                URLDecoder.decode(p.substring(k + 1), "UTF-8"));
        }
      length = Long.parseLong(h.getOrDefault("content-length", "0"));
      need(length >= 0, 400, "Length");
      chunked = "chunked".equalsIgnoreCase(h.get("transfer-encoding"));
      need(
          !h.containsKey("transfer-encoding") || chunked && !h.containsKey("content-length"),
          400,
          "Encoding");
      if ("100-continue".equalsIgnoreCase(h.get("expect"))) {
        out.write("HTTP/1.1 100 Continue\r\n\r\n".getBytes(US_ASCII));
        out.flush();
      }
      for (String pair : h.getOrDefault("cookie", "").split(";"))
        if (pair.trim().startsWith(cookie + "=")) key = pair.trim().substring(cookie.length() + 1);
    }

    void header(int code, String type, long size, String extra) throws IOException {
      started = true;
      String s =
          "HTTP/1.1 "
              + code
              + " "
              + (code >= 400 ? "Error" : "OK")
              + "\r\n"
              + "Connection: close\r\n"
              + "X-Content-Type-Options: nosniff\r\n"
              + "X-Frame-Options: SAMEORIGIN\r\n"
              + "Referrer-Policy: no-referrer\r\n"
              + "Cache-Control: no-store\r\n"
              + "Content-Type: "
              + type
              + "\r\n"
              + (size >= 0 ? "Content-Length: " + size + "\r\n" : "")
              + extra
              + "\r\n";
      out.write(s.getBytes(ISO_8859_1));
    }

    void data(int c, String t, byte[] b, String extra) throws IOException {
      header(c, t, b.length, extra);
      if (!"HEAD".equals(method)) out.write(b);
    }

    void text(int c, String s) throws IOException {
      data(c, "text/plain; charset=utf-8", s.getBytes(UTF_8), "");
    }

    void json(Object o) throws IOException {
      data(200, "application/json; charset=utf-8", o.toString().getBytes(UTF_8), "");
    }

    void asset(String name) throws Exception {
      data(
          200,
          mime(name),
          env.asset(name),
          "Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline';"
              + " object-src 'none'; base-uri 'none'; frame-ancestors 'none'\r\n");
    }

    void pump(InputStream src, OutputStream dest, long size) throws Exception {
      byte[] b = new byte[65536];
      while (size != 0) {
        int n = src.read(b, 0, size < 0 ? b.length : (int) Math.min(b.length, size));
        if (n < 0) {
          if (size > 0) throw new EOFException();
          break;
        }
        if (closed) throw new IOException();
        dest.write(b, 0, n);
        last = System.currentTimeMillis();
        if (size > 0) size -= n;
      }
    }

    void body(OutputStream dest, long max) throws Exception {
      long sum = 0;
      do {
        long n = chunked ? Long.parseLong(line().split(";")[0].trim(), 16) : length;
        need(n >= 0 && n <= max - sum, 413, "ไฟล์ใหญ่เกินกำหนด");
        if (n == 0) break;
        pump(in, dest, n);
        received.addAndGet(n);
        sum += n;
        if (chunked) need(line().isEmpty(), 400, "Chunk");
      } while (chunked);
    }

    String sessionCookie(String token) {
      return "Set-Cookie: "
          + cookie
          + "="
          + token
          + "; HttpOnly; Path=/; SameSite=Lax"
          + (tls ? "; Secure" : "")
          + (token.isEmpty() ? "; Max-Age=0" : "")
          + "\r\n";
    }

    void post() {
      need(method.equals("POST") && "1".equals(h.get("x-kinoko")), 403, "ต้องยืนยันคำขอ");
    }

    void login() throws Exception {
      post();
      ByteArrayOutputStream b = new ByteArrayOutputStream();
      body(b, 4096);
      JSONObject j = new JSONObject(b.toString("UTF-8"));
      String name = j.getString("name"), pass = j.getString("pass");
      long now = System.currentTimeMillis();
      synchronized (attempts) {
        while (!attempts.isEmpty() && now - attempts.peek() > 60000) attempts.remove();
        need(attempts.size() < 15, 429, "ลองใหม่ในอีกหนึ่งนาที");
        attempts.add(now);
      }
      String reason = "ไม่พบชื่อผู้ใช้ที่กรอก ตรวจสอบตัวพิมพ์เล็กและใหญ่";
      for (int i = 0; i < users.length(); i++) {
        JSONObject u = users.getJSONObject(i);
        if (!u.getString("name").equals(name)) continue;
        if (u.optBoolean("disabled")) {
          reason = "บัญชีถูกระงับ ตรวจสวิตช์เปิดใช้งานบัญชี";
          break;
        }
        if (grant(u) == null) {
          reason = "บัญชีไม่มีสิทธิ์พอร์ตนี้ ตรวจสิทธิ์แยกตามพอร์ต";
          break;
        }
        String hash = u.getString("hash");
        if (!MessageDigest.isEqual(
            hash.getBytes(UTF_8), hash(pass, hash.split("\\.")[0]).getBytes(UTF_8))) {
          reason = "รหัสผ่านไม่ตรง ตั้งรหัสใหม่ได้ที่ ผู้ใช้ → แก้ไข";
          break;
        }
        need(online() < 128, 429, "จำนวนผู้ใช้เต็ม");
        String t = token();
        sessions.put(t, new Session(u));
        loginIssue = "";
        env.log(port + " • " + name + " เข้าสู่ระบบ");
        data(200, "text/plain", new byte[0], sessionCookie(t));
        return;
      }
      loginIssue = reason;
      env.log(port + " • เข้าสู่ระบบไม่สำเร็จ • " + reason);
      throw new Err(401, "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง หรือไม่มีสิทธิ์");
    }

    void handle() throws Exception {
      if (path.matches(
          "/_k/(login[.]js|cloud[.]js|ui[.]css|wide[.]css|manga[.]webp|icons[.]js|motion[.](?:css|js)|brand[.]woff2|(?:thai|latin)(?:400|600|700)[.]woff2)")) {
        asset(path.substring(4));
        return;
      }
      if (path.equals("/_k/info")) {
        json(
            new JSONObject()
                .put("name", cfg.getString("name"))
                .put("mode", mode)
                .put("port", port));
        return;
      }
      if (path.equals("/_k/login")) {
        login();
        return;
      }
      if (path.equals("/_k/logout")) {
        if (!method.equals("GET")) post();
        sessions.remove(key);
        data(303, "text/plain", new byte[0], sessionCookie("") + "Location: /\r\n");
        return;
      }
      Node current = root;
      if (auth()) {
        Session s = sessions.get(key);
        if (s == null || s.expires <= System.currentTimeMillis()) {
          if (path.startsWith("/_k/") || method.equals("POST")) text(401, "กรุณาเข้าสู่ระบบ");
          else asset("login.html");
          return;
        }
        JSONObject g = grant(s.user);
        need(g != null, 403, "ไม่มีสิทธิ์");
        rights = g.optString("r");
        who = s.user.getString("name");
        if (mode.equals("cloud")) {
          current = find(root, g.optString("path"));
          need(current.dir(), 404, "ไม่พบโฟลเดอร์ของบัญชีนี้");
        }
      } else rights = "lv";
      last = System.currentTimeMillis();
      if (mode.equals("proxy")) {
        proxy();
        return;
      }
      if (mode.equals("web")) {
        website();
        return;
      }
      cloud(current);
    }

    void website() throws Exception {
      need(!method.equals("POST"), 405, "อ่านอย่างเดียว");
      Node n = find(root, path);
      if (n.dir()) {
        if (!path.endsWith("/")) {
          header(302, "text/plain", 0, "Location: " + raw.split("\\?")[0] + "/\r\n");
          return;
        }
        String index = cfg.optString("index", "index.html");
        valid(index);
        Node doc = n.child(index);
        if (doc == null) {
          need(cfg.optBoolean("listing"), 404, "ไม่พบ " + index);
          StringBuilder b =
              new StringBuilder(
                  "<!doctype html><meta charset=utf-8><meta name=viewport"
                      + " content='width=device-width'><title>Files</title>");
          for (Node a : n.list())
            if (!hidden(a))
              b.append("<p><a href=\"./")
                  .append(enc(a.name()))
                  .append(a.dir() ? "/" : "")
                  .append("\">")
                  .append(a.name().replace("&", "&amp;").replace("<", "&lt;"))
                  .append("</a></p>");
          data(200, "text/html; charset=utf-8", b.toString().getBytes(UTF_8), "");
          return;
        }
        n = doc;
      }
      file(n, false);
    }

    void file(Node n, boolean download) throws Exception {
      need(!n.dir(), 400, "เลือกไฟล์");
      long size = n.size(), off = 0, count = size;
      int code = 200;
      String extra =
          download
              ? "Content-Disposition: attachment; filename*=UTF-8''" + enc(n.name()) + "\r\n"
              : "";
      if (size >= 0) {
        extra += "Accept-Ranges: bytes\r\n";
        String range = h.get("range");
        if (range != null && range.matches("bytes=[0-9]*-[0-9]*")) {
          String[] x = range.substring(6).split("-", -1);
          off = x[0].isEmpty() ? Math.max(0, size - Long.parseLong(x[1])) : Long.parseLong(x[0]);
          long end =
              x[0].isEmpty() || x[1].isEmpty()
                  ? size - 1
                  : Math.min(size - 1, Long.parseLong(x[1]));
          if (off > end) {
            header(416, "text/plain", 0, "Content-Range: bytes */" + size + "\r\n");
            return;
          }
          count = end - off + 1;
          code = 206;
          extra += "Content-Range: bytes " + off + "-" + end + "/" + size + "\r\n";
        }
      }
      String type = download ? "application/octet-stream" : mime(n.name());
      if (method.equals("HEAD")) {
        header(code, type, count, extra);
        return;
      }
      try (InputStream src = n.read()) {
        while (off > 0) {
          long got = src.skip(off);
          if (got == 0) {
            if (src.read() < 0) throw new EOFException();
            got = 1;
          }
          off -= got;
        }
        header(code, type, count, extra);
        pump(src, out, count);
      }
    }

    boolean hidden(Node n) {
      return n.name().toLowerCase(Locale.ROOT).startsWith(".kinoko");
    }

    void allow(String r) {
      for (char c : r.toCharArray()) need(rights.indexOf(c) >= 0, 403, "ไม่มีสิทธิ์ทำรายการนี้");
    }

    void zip(Node n, String prefix, ZipOutputStream z, int depth) throws Exception {
      need(depth < 50, 400, "โฟลเดอร์ซ้อนมากไป");
      valid(n.name());
      String p = prefix + n.name();
      z.putNextEntry(new ZipEntry(p + (n.dir() ? "/" : "")));
      if (n.dir()) {
        z.closeEntry();
        for (Node a : n.list()) if (!hidden(a)) zip(a, p + "/", z, depth + 1);
      } else {
        try (InputStream in = n.read()) {
          pump(in, z, -1);
        }
        z.closeEntry();
      }
    }

    Node create(Node dir, String name, boolean folder) throws Exception {
      valid(name);
      need(dir.dir(), 400, "ต้องเป็นโฟลเดอร์");
      need(dir.child(name) == null, 409, "ชื่อนี้มีอยู่แล้ว");
      return dir.create(name, folder);
    }

    long maxFile() throws Exception {
      return cfg.optLong("limit", 0) > 0 ? cfg.getLong("limit") * 1048576L : Long.MAX_VALUE;
    }

    void chunks(Node home, String p, String name) throws Exception {
      allow("u");
      if (path.equals("/_k/begin")) {
        valid(name);
        long size = Long.parseLong(q.get("size"));
        need(size > 0 && size <= maxFile(), 413, "ขนาดไฟล์เกินกำหนด");
        String ref = token();
        synchronized (mutation) {
          need(!closed && pending.size() < 8, 429, "มีไฟล์กำลังอัปโหลดมากเกินไป");
          Node parent = find(home, p);
          need(parent.dir() && parent.child(name) == null, 409, "ชื่อนี้มีอยู่แล้ว");
          Node tmp = parent.create(".kinoko-upload-" + ref, false);
          try {
            pending.put(ref, new Upload(tmp, parent, key, name, size));
          } catch (Exception e) {
            tmp.delete();
            throw e;
          }
        }
        text(200, ref);
        return;
      }
      String ref = q.getOrDefault("ref", "");
      Upload u = pending.get(ref);
      need(u != null && u.owner.equals(key), 404, "ไม่พบการอัปโหลดนี้");
      synchronized (u) {
        need(pending.get(ref) == u, 409, "การอัปโหลดสิ้นสุดแล้ว");
        if (path.endsWith("/abort")) {
          pending.remove(ref);
          u.discard();
          text(200, "OK");
          return;
        }
        try {
          need(Long.parseLong(q.get("offset")) == u.written, 409, "ลำดับข้อมูลไม่ตรงกัน");
          long n = Long.parseLong(q.get("bytes"));
          need(n > 0 && n <= 8388608 && n <= u.total - u.written, 413, "ขนาดไม่ถูกต้อง");
          if (chunked) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            body(b, n);
            need(b.size() == n, 400, "ข้อมูลไม่ครบ");
            b.writeTo(u.stream);
          } else {
            need(length == n, 400, "ข้อมูลไม่ครบ");
            body(u.stream, n);
          }
          u.written += n;
          u.updated = System.currentTimeMillis();
          if (u.written == u.total) {
            u.stream.close();
            synchronized (mutation) {
              need(u.parent.child(u.name) == null, 409, "ชื่อซ้ำ");
              u.file.rename(u.name);
              pending.remove(ref);
            }
            env.log(port + " • " + who + " • upload");
          }
        } catch (Exception e) {
          pending.remove(ref);
          u.discard();
          throw e;
        }
      }
      text(200, "OK");
    }

    void cloud(Node home) throws Exception {
      if (path.equals("/")) {
        asset("cloud.html");
        return;
      }
      String p = q.getOrDefault("p", ""), name = q.getOrDefault("name", "");
      if (path.equals("/_k/me")) {
        json(
            new JSONObject()
                .put("user", who)
                .put("rights", rights)
                .put("name", cfg.getString("name")));
        return;
      }
      if (path.equals("/_k/list") || path.equals("/_k/trash")) {
        allow("l");
        boolean trash = path.endsWith("trash");
        if (trash) allow("x");
        Node dir = trash ? home.child(".kinoko-trash") : find(home, p);
        JSONArray a = new JSONArray();
        if (dir != null) {
          need(dir.dir(), 400, "กรุณาเลือกโฟลเดอร์");
        }
        if (dir != null)
          for (Node f : dir.list())
            if (!hidden(f))
              a.put(
                  new JSONObject()
                      .put("n", f.name())
                      .put("d", f.dir())
                      .put("s", f.size())
                      .put("m", f.modified())
                      .put("t", mime(f.name())));
        json(a);
        return;
      }
      if (path.equals("/_k/cover")) {
        allow("lv");
        need(method.equals("GET") || method.equals("HEAD"), 405, "Method");
        Node n = find(home, p);
        String t = mime(n.name());
        String kind =
            t.matches("image/(png|jpeg|gif|webp|avif|bmp|heic|heif)")
                ? "image"
                : t.matches("video/(mp4|webm|quicktime|x-matroska|3gpp|x-msvideo)")
                    ? "video"
                    : t.equals("application/vnd.android.package-archive") ? "apk" : "";
        need(!n.dir() && !kind.isEmpty(), 415, "ไม่มีภาพปก");
        byte[] bytes = null;
        try {
          bytes = env.cover(n, kind);
        } catch (Exception ignored) {
        }
        need(bytes != null && bytes.length > 0, 415, "อ่านภาพปกไม่ได้");
        data(
            200,
            kind.equals("apk") ? "image/png" : "image/jpeg",
            bytes,
            "Cross-Origin-Resource-Policy: same-origin\r\n");
        return;
      }
      if (path.equals("/_k/view") || path.equals("/_k/download")) {
        boolean dl = path.endsWith("download");
        allow(dl ? "d" : "v");
        Node n = find(home, p);
        need(
            dl
                || mime(n.name())
                    .matches(
                        "image/(png|jpeg|gif|webp|avif|bmp|heic|heif)|video/(mp4|webm|quicktime|x-matroska|3gpp|x-msvideo)|audio/(mpeg|mp4|ogg|flac|wav)"),
            415,
            "ชนิดไฟล์นี้ไม่มีตัวอย่าง");
        file(n, dl);
        return;
      }
      if (path.equals("/_k/zip")) {
        allow("ld");
        JSONArray names = new JSONArray(q.get("files"));
        Node dir = find(home, p);
        List<Node> picked = new ArrayList<>();
        for (int i = 0; i < names.length(); i++) {
          String n = names.getString(i);
          valid(n);
          picked.add(find(dir, n));
        }
        header(
            200, "application/zip", -1, "Content-Disposition: attachment; filename=Kinoko.zip\r\n");
        if (!method.equals("HEAD"))
          try (ZipOutputStream z = new ZipOutputStream(out)) {
            z.setLevel(1);
            for (Node f : picked) zip(f, "", z, 0);
            z.finish();
          }
        return;
      }
      post();
      if (path.matches("/_k/(begin|part|abort)")) {
        chunks(home, p, name);
        return;
      }
      if (path.equals("/_k/upload")) {
        allow("u");
        need(length <= maxFile(), 413, "ขนาดไฟล์เกินกำหนด");
        Node dest;
        synchronized (mutation) {
          dest = create(find(home, p), name, false);
        }
        try (OutputStream f = dest.write()) {
          body(f, maxFile());
        } catch (Exception ex) {
          try {
            dest.delete();
          } catch (Exception ignored) {
          }
          throw ex;
        }
      } else
        synchronized (mutation) {
          if (path.equals("/_k/mkdir")) {
            allow("c");
            create(find(home, p), name, true);
          } else if (path.equals("/_k/restore") || path.equals("/_k/purge")) {
            allow("x");
            valid(name);
            Node trash = home.child(".kinoko-trash");
            need(trash != null, 404, "ถังขยะว่าง");
            Node item = find(trash, name);
            if (path.endsWith("purge")) item.delete();
            else {
              allow("u");
              if (item.dir()) allow("c");
              need(home.child(name) == null, 409, "ชื่อซ้ำในโฟลเดอร์หลัก");
              item.move(trash, home);
            }
          } else {
            valid(base(p));
            Node n = find(home, p), from = find(home, parent(p));
            if (path.equals("/_k/rename")) {
              allow("r");
              valid(name);
              need(from.child(name) == null, 409, "ชื่อซ้ำ");
              n.rename(name);
            } else if (path.equals("/_k/delete")) {
              allow("x");
              Node trash = home.child(".kinoko-trash");
              if (trash == null) trash = home.create(".kinoko-trash", true);
              need(trash.child(n.name()) == null, 409, "มีชื่อซ้ำในถังขยะ");
              n.move(from, trash);
            } else if (path.equals("/_k/copy") || path.equals("/_k/move")) {
              boolean move = path.endsWith("move");
              allow(move ? "rxu" : "du");
              Node to = find(home, q.getOrDefault("to", ""));
              need(to.dir() && to.child(n.name()) == null, 409, "ปลายทางไม่พร้อมหรือชื่อซ้ำ");
              if (move) {
                if (n.dir()) {
                  allow("c");
                  String dest = q.getOrDefault("to", "");
                  need(!dest.equals(p) && !dest.startsWith(p + "/"), 400, "เลือกโฟลเดอร์อื่น");
                }
                n.move(from, to);
              } else {
                need(!n.dir(), 400, "คัดลอกได้เฉพาะไฟล์");
                Node f = create(to, n.name(), false);
                try (InputStream a = n.read();
                    OutputStream b = f.write()) {
                  pump(a, b, -1);
                } catch (Exception ex) {
                  f.delete();
                  throw ex;
                }
              }
            } else throw new Err(404, "ไม่พบคำสั่ง");
          }
        }
      env.log(port + " • " + who + " • " + base(path));
      text(200, "OK");
    }

    void proxy() throws Exception {
      int target = cfg.getInt("target");
      need(target >= 1024 && target <= 65535 && target != port, 400, "พอร์ตปลายทางไม่ถูกต้อง");
      URL url = new URL("http://127.0.0.1:" + target + raw);
      need(url.getHost().equals("127.0.0.1") && url.getPort() == target, 400, "Target");
      HttpURLConnection c = (HttpURLConnection) url.openConnection(Proxy.NO_PROXY);
      c.setConnectTimeout(5000);
      c.setReadTimeout(45000);
      c.setInstanceFollowRedirects(false);
      c.setUseCaches(false);
      try {
        c.setRequestMethod(method);
        for (String k :
            new String[] {
              "accept", "range", "content-type", "user-agent", "accept-language", "authorization"
            }) if (h.containsKey(k)) c.setRequestProperty(k, h.get(k));
        if (method.equals("POST")) {
          need(h.containsKey("origin") || "1".equals(h.get("x-kinoko")), 403, "Origin");
          c.setDoOutput(true);
          if (chunked) c.setChunkedStreamingMode(65536);
          else c.setFixedLengthStreamingMode(length);
          try (OutputStream o = c.getOutputStream()) {
            body(o, Long.MAX_VALUE);
          }
        }
        int status = c.getResponseCode();
        String extra = "";
        for (String k :
            new String[] {
              "Content-Range",
              "Content-Disposition",
              "Accept-Ranges",
              "Location",
              "WWW-Authenticate"
            }) {
          String v = c.getHeaderField(k);
          if (v != null && !v.contains("\r") && !v.contains("\n")) extra += k + ": " + v + "\r\n";
        }
        header(
            status,
            c.getContentType() == null ? "application/octet-stream" : c.getContentType(),
            -1,
            extra);
        if (!method.equals("HEAD"))
          try (InputStream body = status >= 400 ? c.getErrorStream() : c.getInputStream()) {
            if (body != null) pump(body, out, -1);
          }
      } finally {
        c.disconnect();
      }
    }
  }
}
