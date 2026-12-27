package app.oshi.kinoko;

import java.io.*;
import java.util.*;
import java.util.zip.*;

/**
 * Raster fallback for APKs with legacy launcher resources. Never extracts a ZIP path or loads code.
 */
final class AppIcon {
  static byte[] raster(File apk) throws IOException {
    try (ZipFile zip = new ZipFile(apk)) {
      Enumeration<? extends ZipEntry> entries = zip.entries();
      int best = 0, remaining = 40000;
      ZipEntry pick = null;
      while (entries.hasMoreElements() && remaining-- > 0) {
        ZipEntry entry = entries.nextElement();
        String n = entry.getName().toLowerCase(Locale.ROOT);
        if (!n.startsWith("res/") || entry.getSize() <= 0 || entry.getSize() > 4 * 1024 * 1024)
          continue;
        String leaf = n.substring(n.lastIndexOf('/') + 1);
        if (!leaf.matches(
            "(ic_launcher|icon|app_icon|ic_launcher_round|launcher_icon|ic_launcher_foreground|ic_app|ic_icon|appicon)\\.(png|webp|jpg)"))
          continue;
        int score =
            (leaf.startsWith("ic_launcher.") || leaf.startsWith("icon.")
                    ? 100
                    : leaf.contains("foreground") ? 10 : 50)
                + (n.contains("mipmap") ? 12 : 0)
                + (n.contains("xxxhdpi")
                    ? 6
                    : n.contains("xxhdpi") ? 5 : n.contains("xhdpi") ? 4 : 1);
        if (score > best) {
          pick = entry;
          best = score;
        }
      }
      if (pick == null) return null;
      byte[] data = new byte[(int) pick.getSize()];
      try (DataInputStream in = new DataInputStream(zip.getInputStream(pick))) {
        in.readFully(data);
      }
      return data;
    }
  }
}
