package app.oshi.kinoko;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.json.*;

public class Local implements Server.Env {
  public byte[] asset(String n) throws Exception {
    return Files.readAllBytes(Paths.get("assets", n));
  }

  // Headless test adapter. The APK uses ImageDecoder, MediaMetadataRetriever and PackageManager.
  public byte[] cover(Server.Node node, String kind) throws Exception {
    File in = ((N) node).p.toFile();
    if (kind.equals("apk")) return AppIcon.raster(in);
    Process pr =
        new ProcessBuilder(
                "ffmpeg",
                "-v",
                "error",
                "-i",
                in.getPath(),
                "-frames:v",
                "1",
                "-vf",
                "scale=420:-2",
                "-threads",
                "1",
                "-f",
                "image2pipe",
                "-c:v",
                "mjpeg",
                "-")
            .start();
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    try (InputStream data = pr.getInputStream()) {
      byte[] a = new byte[8192];
      for (int n; (n = data.read(a)) > 0; ) out.write(a, 0, n);
    }
    return pr.waitFor() == 0 ? out.toByteArray() : null;
  }

  public void log(String line) {
    System.out.println(line);
  }

  static class N implements Server.Node {
    Path p;

    N(Path path) {
      p = path;
    }

    public String name() {
      return p.getFileName().toString();
    }

    public long size() {
      return p.toFile().length();
    }

    public boolean dir() {
      return Files.isDirectory(p);
    }

    public long modified() {
      return p.toFile().lastModified();
    }

    public InputStream read() throws Exception {
      return Files.newInputStream(p);
    }

    public OutputStream write() throws Exception {
      return Files.newOutputStream(p);
    }

    public void delete() throws Exception {
      Files.delete(p);
    }

    public Server.Node create(String s, boolean d) throws Exception {
      return new N(d ? Files.createDirectory(p.resolve(s)) : Files.createFile(p.resolve(s)));
    }

    public List<Server.Node> list() throws Exception {
      List<Server.Node> all = new ArrayList<>();
      try (DirectoryStream<Path> ds = Files.newDirectoryStream(p)) {
        for (Path x : ds) all.add(new N(x));
      }
      return all;
    }

    public void rename(String s) throws Exception {
      Files.move(p, p.resolveSibling(s));
    }

    public void move(Server.Node parent, Server.Node dst) throws Exception {
      Files.move(p, ((N) dst).p.resolve(name()));
    }
  }

  public static void main(String[] args) throws Exception {
    Path base = Files.createTempDirectory("kc"),
        files = Files.createDirectory(base.resolve("cloud")),
        web = Files.createDirectory(base.resolve("web"));
    Files.createDirectory(files.resolve("Photos"));
    Files.createDirectory(files.resolve("Videos"));
    Files.write(files.resolve("clip.mp4"), "01234567890123456789".getBytes());
    Files.copy(Paths.get("res/drawable-nodpi/icon.png"), files.resolve("Kinoko.png"));
    Files.copy(Paths.get("assets/manga.webp"), files.resolve("Manga.webp"));
    Files.copy(Paths.get("out/Kinoko-1.4.0.apk"), files.resolve("Kinoko Cloud.apk"));
    Files.copy(Paths.get("out/sample.mp4"), files.resolve("Forest Walk.mp4"));
    Files.write(web.resolve("index.html"), "Manga Web Test".getBytes());
    JSONArray u = new JSONArray();
    String hash = Server.hash("exampleOnly!", "test123");
    for (String name : new String[] {"Owner", "Yuki", "Drop", "Reader", "Limited"}) {
      JSONObject g = new JSONObject();
      for (String id : new String[] {"web", "cloud", "proxy"})
        g.put(
            id,
            new JSONObject()
                .put(
                    "r",
                    name.equals("Owner")
                        ? "lvducrx"
                        : name.equals("Yuki") ? "lvuc" : name.equals("Drop") ? "u" : "lv")
                .put("path", name.equals("Limited") ? "Photos" : ""));
      u.put(new JSONObject().put("name", name).put("hash", hash).put("grants", g));
    }
    int port = 18080;
    for (String mode : new String[] {"cloud", "web", "proxy"}) {
      JSONObject c =
          new JSONObject()
              .put("id", mode)
              .put("type", mode)
              .put("port", port++)
              .put("name", mode.equals("cloud") ? "My Cloud" : "Manga Web")
              .put("target", 18888);
      Server s = new Server(c, u, new Local(), new N(mode.equals("cloud") ? files : web));
      s.listen("127.0.0.1");
    }
    System.out.println("ready");
  }
}
