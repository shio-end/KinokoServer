package app.oshi.kinoko;

import java.io.*;
import java.net.*;
import java.util.*;
import org.json.*;

public final class NetworkCheck {
  static void verify(boolean b) {
    if (!b) throw new AssertionError();
  }

  static InetAddress ip(String s) throws Exception {
    return InetAddress.getByName(s);
  }

  static String request(String address, int port, String host) throws Exception {
    try (Socket s = new Socket()) {
      s.connect(new InetSocketAddress(ip(address), port), 1500);
      s.setSoTimeout(2500);
      s.getOutputStream()
          .write(("GET /_k/info HTTP/1.1\r\nHost: " + host + "\r\n\r\n").getBytes("US-ASCII"));
      return new BufferedReader(new InputStreamReader(s.getInputStream())).readLine();
    }
  }

  public static void main(String[] args) throws Exception {
    Routes r = new Routes();
    r.nic("wlan0").add(ip("192.168.1.42"));
    r.nic("rmnet_data2").add(ip("100.86.11.66"));
    r.nic("tun1").add(ip("100.91.3.4"));
    r.nic("tun1").add(ip("fe80::2"));
    r.build();
    verify(r.pick("ts4").isEmpty());
    verify(r.rows.stream().filter(e -> e.kind.equals("maybe")).count() == 1);
    verify(r.pick("wifi4").get(0).ip.equals("192.168.1.42"));
    verify(Routes.keys(new JSONObject().put("lan", true)).equals(Arrays.asList("lo4", "wifi4")));
    verify(Routes.keys(new JSONObject()).equals(Arrays.asList("lo4")));
    verify(r.rows.size() == 5);
    r.nic("tun1").add(ip("fd7a:115c:a1e0::1e:8"));
    r.build();
    verify(r.pick("ts4").size() == 1 && r.pick("ts4").get(0).ip.equals("100.91.3.4"));
    verify(r.pick("ts6").get(0).ip.equals("fd7a:115c:a1e0::1e:8"));
    verify(Routes.authority(r.pick("ts6").get(0).ip, 1818).equals("[fd7a:115c:a1e0::1e:8]:1818"));
    verify(
        !Routes.cg(ip("100.63.255.255"))
            && Routes.cg(ip("100.64.0.0"))
            && Routes.cg(ip("100.127.255.255"))
            && !Routes.cg(ip("100.128.0.0")));
    verify(!Routes.tail6(ip("fd7a:115c:a1e1::1")));
    verify(Routes.accepts("[fd7a:115c:a1e0:0:0:0:1e:8]:1818", ip("fd7a:115c:a1e0::1e:8"), 1818));
    verify(!Routes.accepts("localhost:1818", ip("100.91.3.4"), 1818));
    int port = 18721;
    JSONObject c =
        new JSONObject()
            .put("port", port)
            .put("name", "Demo")
            .put("id", "d")
            .put("type", "cloud")
            .put("routes", new JSONArray().put("ts4").put("ts6"));
    JSONArray users =
        new JSONArray()
            .put(new JSONObject().put("grants", new JSONObject().put("d", new JSONObject())));
    try (Server s = new Server(c, users, new Local(), null)) {
      Exposure x = new Exposure(s);
      Routes fake = new Routes();
      fake.build();
      x.update(fake);
      verify(s.listeners.isEmpty() && x.waiting.length() == 2);
      fake.rows.add(new Routes.Entry("ts4", "tun0", "tail", "127.0.0.1"));
      fake.rows.add(new Routes.Entry("ts6", "tun0", "tail", "::1"));
      x.update(fake);
      verify(x.endpoints.length() == 2);
      verify(request("127.0.0.1", port, "127.0.0.1:" + port).contains(" 200 "));
      verify(request("::1", port, "[::1]:" + port).contains(" 200 "));
      verify(request("::1", port, "127.0.0.1:" + port).contains(" 403 "));
      fake.build();
      x.update(fake);
      verify(s.listeners.isEmpty());
      // Some kernels accept a pending handshake while the previous accept() is
      // waking up. Never allow an HTTP response, and require connection refusal.
      boolean refused = false;
      for (int attempt = 0; attempt < 10 && !refused; attempt++) {
        try {
          String response = request("127.0.0.1", port, "127.0.0.1:" + port);
          if (response != null) throw new AssertionError("Unexpected reply after stop: " + response);
        } catch (ConnectException expected) {
          refused = true;
        } catch (SocketException reset) {
          // A reset is not sufficient. The next connect must still be refused.
        }
        if (!refused) Thread.sleep(10);
      }
      verify(refused);
      fake.rows.add(new Routes.Entry("ts4", "tun2", "tail", "127.0.0.1"));
      x.update(fake);
      verify(request("127.0.0.1", port, "127.0.0.1:" + port).contains(" 200 "));
      verify(x.endpoints.length() == 1 && x.waiting.length() == 1);
    }
    System.out.println(
        "PASS classification, IPv4/IPv6 binding, host checks, interface changes, migration");
  }
}
