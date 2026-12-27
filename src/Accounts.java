package app.oshi.kinoko;

import org.json.*;

final class Accounts {
  private Accounts() {}

  // Neither the verifier nor temporary form data belongs in the WebView model.
  static void forDisplay(JSONArray users) throws Exception {
    for (int i = 0; i < users.length(); i++) {
      JSONObject u = users.getJSONObject(i);
      u.remove("hash");
      u.remove("pass");
    }
  }

  // Match edits to the stable identifier, even after renaming a user or changing its order.
  static void prepare(JSONArray users, JSONArray old) throws Exception {
    for (int i = 0; i < users.length(); i++) {
      JSONObject u = users.getJSONObject(i);
      String password = u.optString("pass", "");
      u.remove("pass");
      u.remove("hash");
      if (!password.isEmpty()) {
        Server.need(
            password.length() >= 10 && password.length() <= 128,
            400,
            "รหัสผ่านต้องมี 10–128 ตัวอักษร");
        u.put("hash", Server.hash(password, Server.token()));
      } else {
        for (int j = 0; j < old.length(); j++) {
          JSONObject prev = old.getJSONObject(j);
          if (prev.getString("id").equals(u.getString("id"))) {
            u.put("hash", prev.getString("hash"));
            break;
          }
        }
      }
      Server.need(u.has("hash"), 400, "กรุณากำหนดรหัสผ่าน");
    }
  }
}
