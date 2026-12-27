package app.oshi.kinoko;

import java.util.*;
import org.json.*;

/** Reconcile selected routes against local addresses, including VPN disconnect/reconnect. */
final class Exposure {
  final Server server;
  final List<String> allowed;
  volatile JSONArray endpoints = new JSONArray(), waiting = new JSONArray();
  private String previous = "";

  Exposure(Server s) throws Exception {
    server = s;
    allowed = Routes.keys(s.cfg);
    Server.need(!allowed.isEmpty(), 400, "เลือกเครือข่ายอย่างน้อยหนึ่งรายการ");
    for (String k : allowed)
      Server.need(s.auth() || !Routes.requireLogin(k), 400, "เปิดล็อกอินก่อนใช้เครือข่ายนี้");
  }

  synchronized void update(Routes table) throws Exception {
    if (server.closed) return;
    Map<String, Routes.Entry> desired = new LinkedHashMap<>();
    JSONArray missing = new JSONArray(), ready = new JSONArray();
    for (String k : allowed) {
      List<Routes.Entry> rows = table.pick(k);
      if (rows.isEmpty()) missing.put(new JSONObject().put("key", k).put("why", "waiting"));
      for (Routes.Entry e : rows) desired.put(e.ip, e);
    }
    for (String old : new ArrayList<>(server.listeners.keySet()))
      if (!desired.containsKey(old)) server.unlisten(old);
    for (Routes.Entry e : desired.values()) {
      try {
        if (!server.listeners.containsKey(e.ip)) server.listen(e.ip);
        ready.put(e.json().put("url", "http://" + Routes.authority(e.ip, server.port)));
      } catch (Exception ex) {
        missing.put(new JSONObject().put("key", e.key).put("ip", e.ip).put("why", "bind"));
      }
    }
    endpoints = ready;
    waiting = missing;
    String now = ready.toString() + missing.toString();
    if (!previous.equals(now)) {
      if (missing.length() > 0)
        server.env.log(
            server.port + " • รอเครือข่ายหรือเปิด IP ไม่ได้ " + missing.length() + " รายการ");
      else if (!previous.isEmpty()) server.env.log(server.port + " • อัปเดตการเชื่อมต่อแล้ว");
      previous = now;
    }
  }
}
