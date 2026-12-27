package app.oshi.kinoko;

import android.content.*;
import android.content.pm.*;
import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.media.MediaMetadataRetriever;
import android.os.*;
import android.util.*;
import java.io.*;
import java.util.concurrent.Semaphore;

final class Covers {
  private static final int EDGE = 480;
  private static final long APK_LIMIT = 384L * 1024 * 1024;
  private final Semaphore slots = new Semaphore(2, true);
  private final LruCache<String, byte[]> cache =
      new LruCache<String, byte[]>(8 * 1024 * 1024) {
        @Override
        protected int sizeOf(String k, byte[] v) {
          return v.length;
        }
      };

  byte[] load(Context ctx, Doc doc, String kind) throws Exception {
    String key = doc.uri.toString() + "\n" + kind + "\n" + doc.size + "\n" + doc.time;
    boolean known = doc.time > 0;
    byte[] hit = known ? cache.get(key) : null;
    if (hit != null) return hit;
    slots.acquire();
    Bitmap bmp = null;
    try {
      if (known && (hit = cache.get(key)) != null) return hit;
      if (kind.equals("apk")) bmp = app(ctx, doc);
      else if (kind.equals("video")) bmp = frame(doc);
      else bmp = photo(doc);
      if (bmp == null) return null;
      ByteArrayOutputStream buf = new ByteArrayOutputStream();
      if (!bmp.compress(
          kind.equals("apk") ? Bitmap.CompressFormat.PNG : Bitmap.CompressFormat.JPEG, 86, buf))
        return null;
      byte[] result = buf.toByteArray();
      if (known) cache.put(key, result);
      return result;
    } finally {
      if (bmp != null) bmp.recycle();
      slots.release();
    }
  }

  static Bitmap decode(ImageDecoder.Source src) throws IOException {
    return ImageDecoder.decodeBitmap(
        src,
        (decoder, info, source) -> {
          Size size = info.getSize();
          double scale = Math.min(1.0, EDGE / (double) Math.max(size.getWidth(), size.getHeight()));
          decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
          decoder.setTargetSize(
              Math.max(1, (int) (size.getWidth() * scale)),
              Math.max(1, (int) (size.getHeight() * scale)));
        });
  }

  static Bitmap photo(Doc d) throws Exception {
    Bitmap a = decode(ImageDecoder.createSource(d.cr, d.uri));
    if (!a.hasAlpha()) return a;
    Bitmap b = Bitmap.createBitmap(a.getWidth(), a.getHeight(), Bitmap.Config.ARGB_8888);
    Canvas canvas = new Canvas(b);
    canvas.drawColor(Color.WHITE);
    canvas.drawBitmap(a, 0, 0, null);
    a.recycle();
    return b;
  }

  static int meta(MediaMetadataRetriever r, int id) {
    try {
      return Integer.parseInt(r.extractMetadata(id));
    } catch (Exception e) {
      return 0;
    }
  }

  static Bitmap frame(Doc d) throws Exception {
    MediaMetadataRetriever r = new MediaMetadataRetriever();
    try (ParcelFileDescriptor fd = d.cr.openFileDescriptor(d.uri, "r")) {
      if (fd == null) return null;
      r.setDataSource(fd.getFileDescriptor());
      int duration = meta(r, MediaMetadataRetriever.METADATA_KEY_DURATION);
      long at = Math.min(3000000L, duration * 150L);
      Bitmap bmp = r.getScaledFrameAtTime(at, MediaMetadataRetriever.OPTION_CLOSEST, EDGE, EDGE);
      if (bmp == null)
        bmp = r.getScaledFrameAtTime(-1, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, EDGE, EDGE);
      if (bmp != null) return bmp;
    } catch (IOException | RuntimeException ignored) {
    } finally {
      try {
        r.release();
      } catch (Exception ignored) {
      }
    }
    if (Build.VERSION.SDK_INT >= 29) return d.cr.loadThumbnail(d.uri, new Size(EDGE, EDGE), null);
    return null;
  }

  private static Bitmap app(Context ctx, Doc d) throws Exception {
    // A descriptor is enough for most local storage providers, avoiding a copy of a big APK.
    try (ParcelFileDescriptor fd = d.cr.openFileDescriptor(d.uri, "r")) {
      if (fd != null && fd.getStatSize() > 0) {
        Bitmap image = archive(ctx, new File("/proc/self/fd/" + fd.getFd()));
        if (image != null) return image;
      }
    } catch (Exception ignored) {
    }
    File dir = ctx.getCacheDir();
    if (d.size <= 0 || d.size > APK_LIMIT || dir.getUsableSpace() < d.size + 32L * 1024 * 1024)
      return null;
    File tmp = File.createTempFile("cover-", ".apk", dir);
    try {
      try (InputStream src = d.read();
          OutputStream out = new FileOutputStream(tmp)) {
        byte[] block = new byte[65536];
        long length = 0;
        for (int n; (n = src.read(block)) != -1; ) {
          length += n;
          if (length > d.size || Thread.interrupted()) return null;
          out.write(block, 0, n);
        }
      }
      return archive(ctx, tmp);
    } finally {
      tmp.delete();
    }
  }

  static Bitmap archive(Context ctx, File file) throws Exception {
    try {
      PackageManager pm = ctx.getPackageManager();
      PackageInfo info = pm.getPackageArchiveInfo(file.getAbsolutePath(), 0);
      if (info != null && info.applicationInfo != null && info.applicationInfo.icon != 0) {
        ApplicationInfo app = info.applicationInfo;
        app.sourceDir = file.getAbsolutePath();
        app.publicSourceDir = app.sourceDir;
        Drawable icon =
            pm.getResourcesForApplication(app).getDrawableForDensity(app.icon, 320, null);
        if (icon != null) {
          Bitmap b = Bitmap.createBitmap(224, 224, Bitmap.Config.ARGB_8888);
          icon.setBounds(0, 0, 224, 224);
          icon.draw(new Canvas(b));
          return b;
        }
      }
    } catch (Exception ignored) {
    }
    byte[] bytes = AppIcon.raster(file);
    return bytes == null
        ? null
        : decode(ImageDecoder.createSource(java.nio.ByteBuffer.wrap(bytes)));
  }
}
