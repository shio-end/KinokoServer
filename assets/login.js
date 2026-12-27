"use strict";
const $ = (s) => document.getElementById(s);
$("app").innerHTML =
  `<div class="story" aria-hidden="true"><div class="frame wave"></div><div class="frame gate"></div><div class="frame read"></div></div>
<div class="brand">${icon("kinoko")}Kinoko Cloud</div><div class="hero key"><div class="stack"><h1 id="site">เข้าสู่ระบบ</h1><div class="issue" id="mode"></div></div></div>
<form id="login" class="stack panel"><div class="between"><h2 class="row sun">${icon("key-round")} เข้าสู่ระบบ</h2><b class="badge" id="portLabel" hidden></b></div>
<label>ชื่อผู้ใช้<div class="identity">${icon("user-round")}<input name="username" id="username" autocorrect="off" autocapitalize="none" spellcheck="false" autocomplete="username" required maxlength="48"></div></label>
<label>รหัสผ่าน<div class="row secret" style="margin-top:6px"><span class="wideOnly">${icon("lock")}</span><input type="password" name="password" autocomplete="current-password" id="pwd" required maxlength="128"><button type="button" class="square" title="แสดงรหัสผ่าน" id="eye">${icon("eye")}</button></div></label>
<div id="error" role="alert"></div><button class="gold" id="submit">เข้าสู่ระบบ ${icon("chevron-right")}</button></form>`;
fetch("/_k/info")
  .then((r) => r.json())
  .then((o) => {
    $("site").textContent = o.name;
    if (o.port) {
      $("portLabel").textContent = "พอร์ต " + o.port;
      $("portLabel").hidden = false;
    }
    $("mode").textContent = {
      cloud: "Cloud Storage",
      web: "Web Hosting",
      proxy: "HTTP Forward",
    }[o.mode];
  });
$("eye").onclick = () => {
  let h = $("pwd").type === "password";
  $("pwd").type = h ? "text" : "password";
  $("eye").title = h ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน";
  $("eye").setAttribute("aria-pressed", String(h));
  $("eye").innerHTML = icon(h ? "eye-off" : "eye");
};
$("login").onsubmit = async (e) => {
  e.preventDefault();
  if ($("submit").disabled) return;
  if ($("pwd").type === "text") $("eye").click();
  $("submit").disabled = true;
  $("submit").setAttribute("aria-busy", "true");
  $("submit").innerHTML = "กำลังเข้าสู่ระบบ " + icon("refresh-cw");
  $("error").textContent = "";
  try {
    let r = await fetch("/_k/login", {
      method: "POST",
      headers: { "X-Kinoko": "1", "Content-Type": "application/json" },
      body: JSON.stringify({
        name: $("username").value.trim(),
        pass: $("pwd").value,
      }),
    });
    if (r.status === 401) {
      $("pwd").value = "";
      const port = $("portLabel").textContent || "พอร์ตนี้";
      throw Error(
        "เข้าสู่ระบบไม่สำเร็จ\nตรวจชื่อผู้ใช้และรหัสผ่าน หากยังเข้าไม่ได้ ให้เจ้าของเครื่องเปิด Kinoko → ผู้ใช้ → ตรวจสิทธิ์เข้าสู่ระบบ แล้วเลือก" +
          port,
      );
    }
    if (!r.ok) throw Error(await r.text());
    location.reload();
  } catch (e) {
    $("error").textContent = e.message;
    $("submit").disabled = false;
    $("submit").removeAttribute("aria-busy");
    $("submit").innerHTML = "เข้าสู่ระบบ " + icon("chevron-right");
  }
};
