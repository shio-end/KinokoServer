package app.oshi.kinoko;

import java.net.*;
import java.util.*;
import org.json.*;

/** An inventory of local unicast addresses, not a scan of the LAN or tailnet. */
final class Routes {
  static class Nic {
    final String name;
    boolean vpn, wifi, cell, tsHint;
    final Set<InetAddress> addresses = new LinkedHashSet<>();

    Nic(String n) {
      name = n;
      vpn = n.matches("(tun|wg|ppp|tailscale|utun)[0-9]*");
      wifi = n.matches("(wlan|ap|swlan|eth|wifi|rndis|softap).*");
      cell = n.matches("(rmnet|ccmni|pdp|wwan).*");
    }

    void add(InetAddress a) {
      if (a == null
          || a.isAnyLocalAddress()
          || a.isLinkLocalAddress()
          || a.isMulticastAddress()
          || a.isLoopbackAddress()) return;
      if (a instanceof Inet4Address || a instanceof Inet6Address) addresses.add(a);
    }
  }

  static boolean cg(InetAddress a) {
    byte[] b = a.getAddress();
    return b.length == 4 && b[0] == 100 && (b[1] & 192) == 64;
  }

  static boolean tail6(InetAddress a) {
    byte[] b = a.getAddress();
    return b.length == 16
        && (b[0] & 255) == 253
        && b[1] == 122
        && b[2] == 17
        && b[3] == 92
        && (b[4] & 255) == 161
        && (b[5] & 255) == 224;
  }

  static String literal(InetAddress a) {
    byte[] b = a.getAddress();
    if (b.length == 4) return a.getHostAddress();
    // RFC 5952, also used when comparing a browser's Host header.
    int best = -1, count = 1;
    String[] parts = new String[8];
    for (int i = 0, run = 0; i < 8; i++) {
      int v = ((b[2 * i] & 255) << 8) | (b[2 * i + 1] & 255);
      parts[i] = Integer.toHexString(v);
      run = v == 0 ? run + 1 : 0;
      if (run > count) {
        best = i - run + 1;
        count = run;
      }
    }
    if (best < 0) return String.join(":", parts);
    return String.join(":", Arrays.copyOfRange(parts, 0, best))
        + "::"
        + String.join(":", Arrays.copyOfRange(parts, best + count, 8));
  }

  static String authority(String host, int port) {
    return (host.contains(":") ? "[" + host + "]" : host) + ":" + port;
  }

  static boolean accepts(String host, InetAddress local, int port) {
    if (host.equals("localhost:" + port) && local.isLoopbackAddress()) return true;
    if (host.equals(authority(literal(local), port))) return true;
    if (local instanceof Inet6Address && host.matches("\\[[0-9a-f:]+\\]:" + port)) {
      try {
        return local.equals(InetAddress.getByName(host.substring(1, host.indexOf("]"))));
      } catch (Exception ignored) {
      }
    }
    return false;
  }

  static class Entry {
    final String key, name, kind, ip;
    final int family;

    Entry(String k, String n, String t, String a) {
      key = k;
      name = n;
      kind = t;
      ip = a;
      family = ip.contains(":") ? 6 : 4;
    }

    JSONObject json() throws Exception {
      return new JSONObject()
          .put("key", key)
          .put("name", name)
          .put("kind", kind)
          .put("ip", ip)
          .put("family", family);
    }
  }

  final Map<String, Nic> nics = new TreeMap<>();
  boolean installed = false;

  Nic nic(String name) {
    return nics.computeIfAbsent(name, Nic::new);
  }

  final List<Entry> rows = new ArrayList<>();

  void build() {
    rows.clear();
    for (Nic n : nics.values()) {
      boolean prefix = false;
      for (InetAddress a : n.addresses) if (tail6(a)) prefix = true;
      boolean vpn = n.vpn && !n.cell;
      for (InetAddress a : n.addresses) {
        String ip = literal(a);
        boolean four = a instanceof Inet4Address;
        String kind, key;
        if (vpn && (prefix || n.tsHint) && (cg(a) || tail6(a))) {
          kind = "tail";
          key = four ? "ts4" : "ts6";
        } else if (vpn && cg(a)) {
          kind = "maybe";
          key = "candidate:" + n.name + ":" + ip;
        } else if (!vpn && n.wifi && !n.cell && four && a.isSiteLocalAddress()) {
          kind = "lan";
          key = "lan:" + n.name;
        } else {
          kind = vpn ? "vpn" : n.cell ? "mobile" : n.wifi ? "wifi" : "other";
          key = kind + ":" + n.name + ":" + ip;
        }
        rows.add(new Entry(key, n.name, kind, ip));
      }
    }
    rows.add(new Entry("lo4", "lo", "local", "127.0.0.1"));
    rows.add(new Entry("lo6", "lo", "local", "::1"));
    rows.sort(Comparator.comparing((Entry e) -> e.key).thenComparing(e -> e.ip));
  }

  JSONObject json() throws Exception {
    JSONArray a = new JSONArray();
    for (Entry r : rows) a.put(r.json());
    return new JSONObject().put("installed", installed).put("items", a);
  }

  static List<String> keys(JSONObject cfg) throws Exception {
    JSONArray a = cfg.optJSONArray("routes");
    List<String> keys = new ArrayList<>();
    if (a == null) {
      keys.add("lo4");
      if (cfg.optBoolean("lan")) keys.add("wifi4");
    } else for (int i = 0; i < a.length(); i++) keys.add(a.getString(i));
    if (cfg.optBoolean("tunnel") && !keys.contains("lo4")) keys.add("lo4");
    return keys;
  }

  static boolean localOnly(String key) {
    return key.equals("lo4") || key.equals("lo6");
  }

  static boolean requireLogin(String key) {
    return !localOnly(key) && !key.startsWith("lan:") && !key.equals("wifi4");
  }

  List<Entry> pick(String key) {
    List<Entry> result = new ArrayList<>();
    for (Entry r : rows) {
      if (key.equals("wifi4") && r.kind.equals("lan")) {
        result.add(r);
        break;
      }
      if (r.key.equals(key)) result.add(r);
    }
    return result;
  }
}
