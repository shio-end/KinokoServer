"use strict";
const $ = (s) => document.getElementById(s),
  app = $("app"),
  box = $("box"),
  I = icon;
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const types = {
    cloud: "Cloud Storage",
    web: "Web Hosting",
    proxy: "HTTP Forward",
  },
  symbols = { cloud: "cloud", web: "globe", proxy: "terminal" };
const rights = {
  l: "ดูรายชื่อไฟล์",
  v: "ดูรูป วิดีโอ และภาพปก",
  d: "ดาวน์โหลด / ZIP",
  u: "อัปโหลด",
  c: "สร้างโฟลเดอร์",
  r: "เปลี่ยนชื่อ",
  x: "ลบไฟล์และจัดการถังขยะ",
};
let cfg = JSON.parse(Device.load()),
  page = 0,
  profile = cfg.profiles[0].id,
  state = {},
  run = {},
  ticks = [],
  prev = null,
  draft,
  notice,
  timer,
  lastLog = "",
  initial = true;
const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
const ports = () => cfg.ports.filter((p) => p.profile === profile),
  cur = () => cfg.profiles.find((p) => p.id === profile),
  clone = (o) => JSON.parse(JSON.stringify(o));
const controlNames = {
  "circle-stop": "หยุดทุกพอร์ต",
  radio: "ดูที่อยู่เครือข่าย",
  logs: "บันทึกการทำงาน",
  "qr-code": "แสดงคิวอาร์โค้ด",
  "refresh-cw": "ตรวจใหม่",
  x: "ปิด",
  plus: "เพิ่มโปรไฟล์",
};
function btn(ic, str, fn, style = "") {
  const label =
    str ||
    (ic === "copy"
      ? fn.startsWith("copyIP")
        ? "คัดลอก IP"
        : "คัดลอกลิงก์"
      : ic === "pencil"
        ? fn.startsWith("editPort")
          ? "ตั้งค่าพอร์ต"
          : "แก้ไขโปรไฟล์"
        : controlNames[ic] || ic);
  return `<button type="button" class="${style}" onclick="${fn}" title="${esc(label)}" aria-label="${esc(label)}">${ic ? I(ic) : ""}${str}</button>`;
}
function title(ic, t) {
  return `<h2 class="title">${I(ic)}${t}</h2>`;
}
function sw(k, t, v, sub = "") {
  return `<label class="switch"><span>${t}${sub ? `<small>${sub}</small>` : ""}</span><input type="checkbox" id="${k}" ${v ? "checked" : ""}><i></i></label>`;
}
const val = (k) => $(k).value.trim(),
  on = (k) => $(k).checked;
function field(k, t, s = "", type = "text", extra = "") {
  return `<label class="grow">${t}<input id="${k}" type="${type}" autocomplete="off" value="${esc(s)}" ${extra}></label>`;
}
function bytes(n) {
  let i = 0;
  while (n >= 1024 && i < 4) {
    n /= 1024;
    i++;
  }
  return n.toFixed(i ? 1 : 0) + " " + ["B", "KB", "MB", "GB", "TB"][i];
}
function toast(t) {
  clearTimeout(timer);
  let n = box.open && $("err") ? $("err") : $("toast");
  n.textContent = t;
  timer = setTimeout(() => (n.textContent = ""), 4500);
}
function dialog(t, body) {
  box.classList.toggle(
    "editor",
    body.includes('id="routeEditor"') || body.includes('id="uname"'),
  );
  box.innerHTML = `<div class="stack"><div class="between sheethead"><h2>${esc(t)}</h2>${btn("x", "", "box.close()", "plain square")}</div>${body}<b class="red" id="err" role="alert"></b></div>`;
  Motion.opened();
}
function back() {
  if (box.open) box.close();
  else if (page !== 0) go(0);
  else return false;
  return true;
}
function go(p) {
  const direction = Math.sign(p - page);
  if (!direction) return window.scrollTo(0, 0);
  if (p === 2) accessPort = "";
  page = p;
  draw();
  window.scrollTo(0, 0);
  Motion.reveal(app.querySelector(".hero .stack"), direction);
  Motion.reveal(app.querySelector(".pad"));
}
function commit(c) {
  if (pending) return toast("รอให้คำสั่งก่อนหน้าเสร็จแล้วกดบันทึกอีกครั้ง");
  if (Object.keys(run).length || state.busy) {
    if (
      confirm(
        "ต้องหยุดทุกพอร์ตก่อนบันทึก ต้องการหยุดตอนนี้ไหม? เมื่อหยุดแล้วกดบันทึกอีกครั้ง",
      )
    )
      stopAll();
    return;
  }
  Device.save(JSON.stringify(c));
}
function saved(e) {
  if (e) return toast(e);
  box.close();
  cfg = JSON.parse(Device.load());
  if (!cfg.profiles.some((p) => p.id === profile)) profile = cfg.profiles[0].id;
  draft = null;
  draw();
  toast("บันทึกแล้ว");
}
function changeProfile(id) {
  profile = id;
  draw();
  Motion.reveal(app.querySelector(".pad"));
}
function profiles() {
  return `<div class="panel profilebar">${title("layers", "โปรไฟล์")}<div class="row"><select aria-label="โปรไฟล์" class="grow" onchange="changeProfile(this.value)">${cfg.profiles.map((p) => `<option value="${p.id}" ${profile === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>${btn("pencil", "", "editProfile(true)", "square") + btn("plus", "", "editProfile(false)", "square mint")}</div></div>`;
}
function editProfile(edit) {
  dialog(
    edit ? "แก้ไขโปรไฟล์" : "เพิ่มโปรไฟล์",
    field(
      "pn",
      "ชื่อโปรไฟล์",
      edit ? cur().name : "",
      "text",
      'maxlength="45"',
    ) +
      btn("save", "บันทึก", `saveProfile(${edit})`, "gold") +
      (edit && cfg.profiles.length > 1 && !ports().length
        ? btn("trash-2", "ลบโปรไฟล์ว่าง", "removeProfile()", "red")
        : ""),
  );
}
function saveProfile(edit) {
  let c = clone(cfg),
    name = val("pn");
  if (!name) return toast("กรอกชื่อโปรไฟล์");
  if (edit) c.profiles.find((p) => p.id === profile).name = name;
  else c.profiles.push({ name, id: uid() });
  commit(c);
}
function removeProfile() {
  let c = clone(cfg);
  c.profiles = c.profiles.filter((p) => p.id !== profile);
  commit(c);
}
let pending = null,
  pendingTimer;
function paintPending() {
  for (const input of app.querySelectorAll("[data-port]")) {
    const id = input.dataset.port,
      waiting = pending?.id === id && pending.a.startsWith("port");
    input.checked = waiting ? pending.a === "portOn" : !!run[id];
    input.disabled = !!pending;
    input.setAttribute("aria-busy", String(waiting));
  }
  const control = app.querySelector(".hero .gold");
  if (control && page < 2) {
    control.disabled = !!pending;
    if (pending?.id === profile && pending.a.startsWith("group")) {
      control.setAttribute("aria-busy", "true");
      control.innerHTML =
        I("refresh-cw") + (pending.a === "groupOn" ? "กำลังเปิด" : "กำลังหยุด");
    }
  }
}
function action(a, id = "") {
  if ((pending || state.busy) && a !== "allOff") {
    paintPending();
    return toast("กำลังดำเนินการ");
  }
  if (a === "groupOn" && !ports().length) return editPort();
  if (a === "groupOn" && !ports().some((p) => p.enabled))
    return toast("ใช้สวิตช์เปิดทีละพอร์ต หรือเลือกเปิดพร้อมโปรไฟล์");
  pending = {
    a,
    id,
    started: performance.now(),
    rev: state.completed,
    log: state.logs[0],
  };
  paintPending();
  clearTimeout(pendingTimer);
  try {
    Device.action(a, id);
  } catch (e) {
    pending = null;
    draw();
    return toast("ส่งคำสั่งไม่สำเร็จ");
  }
  pendingTimer = setTimeout(refresh, 175);
}
function stopAll() {
  action("allOff");
}
function linkrow(p, url, t) {
  return `<div class="row urlrow tight"><div class="grow"><small>${t}</small><b class="url" dir="ltr">${esc(url)}</b></div>${btn("copy", "", `copyLink('${url}')`, "square") + btn("qr-code", "", `qr('${url}')`, "square")}</div>`;
}
function copyLink(s) {
  Device.copy(s);
  toast("คัดลอกลิงก์แล้ว");
}
function qr(s) {
  let q = qrcode(0, "M");
  q.addData(s);
  q.make();
  dialog(
    "สแกนเพื่อเปิด",
    `<div class="center" style="background:white;border-radius:14px;padding:10px">${q.createImgTag(5)}</div><p class="center">${esc(s)}</p>` +
      btn("copy", "คัดลอกลิงก์", `copyLink('${s}')`, "gold"),
  );
}
function links(p) {
  const s = run[p.id];
  if (!s) return "";
  const rows = s.endpoints || [],
    wait = s.waiting || [],
    local = rows.some((e) => e.key === "lo4");
  return `<div class="linkset"><div class="between"><b class="clip">${esc(p.name)} · ${p.port}</b>${local ? btn("external-link", "เปิดในเครื่อง", `Device.browse('http://127.0.0.1:${p.port}/')`, "plain detail") : ""}</div>
 ${rows.map((e) => linkrow(p, e.url, esc(netName(e) + " · " + e.name + " · IPv" + e.family))).join("")}
 ${wait.map((e) => `<small class="missing">${e.why === "bind" ? "เปิด IP ไม่ได้" : "กำลังรอ"} · ${esc(shortRoute(e.key))} ${esc(e.ip || "")}</small>`).join("")}
 ${s.link ? linkrow(p, s.link, esc(s.msg)) : s.msg ? `<small>${esc(s.msg)}</small>` : ""}</div>`;
}
function dashboard() {
  let live = cfg.ports.filter((p) => run[p.id]),
    [free, total] = Device.storage().split(",").map(Number);
  return `${profiles()}<div class="dashSide">${networkCard()} <div class="panel">${title("hard-drive", "พื้นที่จัดเก็บในเครื่อง")}<div class="between"><small>ใช้ไป ${bytes(total - free)}</small><b>${bytes(total)}</b></div><div class="meter"><div style="width:${(100 * (total - free)) / total}%"></div></div></div></div><div class="panel servercard"><div class="between"><h2 class="row">${I("server")} เซิร์ฟเวอร์</h2>${btn("network", "จัดการ", "go(1)", "mint plain")}</div>
 <div class="stats"><div><small>พอร์ตที่เปิด</small><b>${live.filter(connections).length}/${cfg.ports.length}</b></div><div><small>เซสชัน</small><b id="sessions">0</b></div><div><small>ออนไลน์นานสุด</small><b id="uptime">—</b></div></div>
 ${live.map(links).join("") || `<div class="line"></div><p class="sub">${cfg.ports.length ? "เลือกโปรไฟล์แล้วกดเริ่ม หรือเปิดทีละพอร์ตในเมนูพอร์ต" : "เริ่มจากสร้างพอร์ต เลือกโฟลเดอร์ แล้วเพิ่มบัญชีในเมนูผู้ใช้"}</p>`}</div>
 <div class="panel graphcard">${title("activity", "การรับส่งข้อมูล")}<div class="between" id="speed"></div><canvas id="graph" style="width:100%;height:94px"></canvas><small>ข้อมูลผ่านพอร์ตทั้งหมด • อัปเดตทุก 2 วินาที</small></div>`;
}
function portsPage() {
  let active = ports().filter(connections).length;
  return (
    profiles() +
    `<div class="panel portlist"><div class="between"><h2>พอร์ตในโปรไฟล์</h2><span class="badge">${active}/${ports().length} ออนไลน์</span></div>
 ${
   ports()
     .map(
       (
         p,
       ) => `<div class="item"><span class="emblem">${I(symbols[p.type])}</span><div class="grow"><b>${esc(p.name)} <span class="sun">:${p.port}</span></b><small>${types[p.type]} · ${p.type === "proxy" ? "127.0.0.1:" + p.target : esc(p.folder)}</small><small>${p.enabled ? "" : "แยกเปิดเอง · "}${esc(routeLabel(p))}${p.tunnel ? " + Tunnel" : ""}</small></div>
 <label class="switch"><input data-port="${p.id}" aria-label="พอร์ต ${p.port}" type="checkbox" ${run[p.id] ? "checked" : ""} onchange="action(this.checked?'portOn':'portOff','${p.id}')"><i></i></label>${btn("pencil", "", `editPort('${p.id}')`, "square plain")}</div>`,
     )
     .join("") || "<small>โปรไฟล์นี้ยังไม่มีพอร์ต</small>"
 }
 <div class="line"></div>${btn("plus", "เพิ่มพอร์ต", "editPort()", "full gold")}</div>${ports()
   .filter((p) => run[p.id])
   .map((p) => '<div class="panel">' + links(p) + "</div>")
   .join(
     "",
   )}${!ports().some((p) => run[p.id]) ? `<div class="wideOnly panel standby">${title("network", "ลิงก์ที่เปิดใช้งาน")}<div class="strip"></div><p>ยังไม่มีพอร์ตที่เปิดในโปรไฟล์นี้</p><small>เปิดสวิตช์ข้างชื่อพอร์ตเพื่อดูที่อยู่และคิวอาร์โค้ด</small></div>` : ""}`
  );
}
function nextPort() {
  let n = cfg.ports.length ? 1818 : 8080;
  while (
    cfg.ports.some(
      (p) => p.port === n || (p.type === "proxy" && p.target === n),
    )
  )
    n++;
  return n;
}
function editPort(id) {
  draft = clone(
    cfg.ports.find((p) => p.id === id) || {
      id: uid(),
      profile,
      port: nextPort(),
      name: cfg.ports.length ? "Manga Web" : "My Cloud",
      type: cfg.ports.length ? "web" : "cloud",
      index: "index.html",
      auth: true,
      enabled: true,
    },
  );
  let p = draft;
  readNetworks(true);
  editKeys = new Set(selectedRoutes(p));
  dialog(
    id ? "ตั้งค่าพอร์ต" : "เพิ่มพอร์ต",
    `<div class="row">${field("pn", "ชื่อบริการ", p.name, "text", 'maxlength="45"')}<div style="width:30%">${field("port", "พอร์ต", p.port, "number")}</div></div>
 <label>โหมด<select id="type" onchange="modeChange()">${Object.keys(types)
   .map(
     (k) =>
       `<option value="${k}" ${p.type === k ? "selected" : ""}>${types[k]}</option>`,
   )
   .join("")}</select></label>
 <div id="tree"><b class="sun">โฟลเดอร์ของพอร์ตนี้</b><div class="between"><span id="folder" class="grow clip">${esc(p.folder || "ยังไม่ได้เลือก")}</span>${btn("folder", "เลือก", "Device.folder()", "mint")}</div></div>
 <div id="proxy">${field("target", "พอร์ต HTTP ของแอปอื่นในเครื่อง", p.target || 3000, "number")}<small>ส่งต่อ GET, HEAD และ POST ไปยัง 127.0.0.1 เท่านั้น ใช้กับเว็บที่เชื่อถือได้ บริการปลายทางต้องเปิดอยู่แล้ว</small></div>
 <div id="web">${field("index", "ไฟล์หน้าแรก", p.index || "index.html")}${sw("listing", "แสดงรายชื่อไฟล์เมื่อไม่มีหน้าแรก", p.listing)}<small>เว็บแบบอ่านอย่างเดียว • HTML, CSS, JavaScript และไฟล์สื่อ</small></div>
 <div id="cloud">${field("limit", "ขนาดอัปโหลดสูงสุดต่อไฟล์ (MB)", p.limit || 0, "number")}<small>0 = ไม่จำกัดในแอป • ใช้โฟลเดอร์แยกจากเว็บที่เปิดเผย</small></div>
 <section id="routeEditor"></section>
 <div>${title("shield-check", "การเข้าถึง") + sw("auth", "ต้องเข้าสู่ระบบ", p.auth, "ปิดได้เฉพาะเว็บในเครื่องหรือ Wi-Fi") + sw("tunnel", "เปิดผ่าน Cloudflare Tunnel", p.tunnel, "แชร์ผ่าน HTTPS ภายนอก • ลิงก์ชั่วคราว ข้อมูลผ่าน Cloudflare") + sw("enabled", "เปิดพร้อมโปรไฟล์", p.enabled)}</div>
 ${field("idle", "หยุดเมื่อไม่มีคนใช้งาน (นาที)", p.idle || 0, "number")}<small>0 = เปิดไว้จนกว่าจะกดหยุด</small>
 ${btn("save", "บันทึกการตั้งค่า", "savePort()", "gold") + (id ? btn("trash-2", "ลบพอร์ต", "removePort()", "red") : "")}`,
  );
  $("tunnel").onchange = renderEditor;
  renderEditor();
  if (!id)
    $("type").onchange = () => {
      let names = ["My Cloud", "Manga Web", "HTTP Forward"];
      if (names.includes(val("pn")))
        $("pn").value = names[$("type").selectedIndex];
      modeChange();
    };
  modeChange();
}
function modeChange() {
  let t = val("type");
  for (let n of Object.keys(types)) $(n).hidden = n !== t;
  $("tree").hidden = t === "proxy";
  $("auth").disabled =
    t !== "web" ||
    on("tunnel") ||
    [...editKeys].some(
      (k) => !["lo4", "lo6", "wifi4"].includes(k) && !k.startsWith("lan:"),
    );
  if ($("auth").disabled) $("auth").checked = true;
}
function picked(uri, n) {
  if (draft && $("folder")) {
    draft.root = uri;
    draft.folder = n;
    $("folder").textContent = n;
  }
}
function savePort() {
  let p = draft,
    c = clone(cfg);
  Object.assign(p, {
    type: val("type"),
    port: +val("port"),
    name: val("pn"),
    index: val("index"),
    target: +val("target"),
    limit: +val("limit"),
    idle: +val("idle"),
  });
  for (let k of ["listing", "auth", "tunnel", "enabled"]) p[k] = on(k);
  if (!editKeys.size) return toast("เลือกอย่างน้อยหนึ่งเครือข่าย");
  p.routes = [...editKeys];
  delete p.lan;
  if (
    p.routes.some((k) => /^(mobile|other|wifi):/.test(k)) &&
    !confirm(
      "IP ที่เลือกอาจเป็น IP สาธารณะ และ HTTP ไม่ได้เข้ารหัส ยืนยันการเปิดพอร์ตบน IP นี้หรือไม่?",
    )
  )
    return;
  if (p.type === "proxy") {
    delete p.root;
    delete p.folder;
  }
  if (
    !p.name ||
    ![p.port, ...(p.type === "proxy" ? [p.target] : [])].every(
      (x) => Number.isInteger(x) && x >= 1024 && x <= 65535,
    )
  )
    return toast("กรอกชื่อและพอร์ต 1024–65535");
  if (p.type !== "proxy" && !p.root) return toast("เลือกโฟลเดอร์ก่อน");
  if (
    p.type === "web" &&
    (!p.index || /[\\/]/.test(p.index) || p.index.startsWith("."))
  )
    return toast("ตรวจสอบชื่อไฟล์หน้าแรก");
  if (
    ![p.idle, p.limit].every(
      (n) => Number.isInteger(n) && n >= 0 && n <= 1000000,
    )
  )
    return toast("กรอกจำนวนตั้งแต่ 0–1000000");
  if (
    c.ports.some(
      (a) =>
        a.id !== p.id &&
        (a.port === p.port ||
          (a.type === "proxy" && a.target === p.port) ||
          (p.type === "proxy" && a.port === p.target)),
    ) ||
    (p.type === "proxy" && p.target === p.port)
  )
    return toast("พอร์ตชนกับบริการหรือปลายทางในแอป");
  let ix = c.ports.findIndex((a) => a.id === p.id),
    old = c.ports[ix];
  if (
    old &&
    (p.type !== old.type ||
      p.root !== old.root ||
      (p.type === "proxy" && p.target !== old.target))
  ) {
    if (
      !confirm("การเปลี่ยนปลายทางจะล้างสิทธิ์เดิมของพอร์ตนี้ ต้องการทำต่อไหม?")
    )
      return;
    for (let u of c.users) delete u.grants[p.id];
  }
  if (
    p.type !== "proxy" &&
    c.ports.some(
      (a) =>
        a.id !== p.id &&
        a.type !== p.type &&
        a.type !== "proxy" &&
        a.root === p.root,
    )
  )
    return toast("กรุณาแยกโฟลเดอร์คลาวด์ออกจากเว็บ");
  if (
    !p.auth &&
    !confirm(
      "ทุกคนที่เข้าถึงพอร์ตได้จะอ่านไฟล์เว็บโดยไม่ต้องใช้รหัสผ่าน ยืนยันไหม?",
    )
  )
    return;
  if (ix < 0) c.ports.push(p);
  else c.ports[ix] = p;
  commit(c);
}
function removePort() {
  if (!confirm("ลบการตั้งค่าพอร์ตนี้? ไฟล์ในเครื่องจะยังอยู่")) return;
  let c = clone(cfg);
  c.ports = c.ports.filter((a) => a.id !== draft.id);
  c.users.forEach((u) => delete u.grants[draft.id]);
  commit(c);
}
let accessPort = "";
function usersPage() {
  const all = cfg.ports;
  if (!all.some((p) => p.id === accessPort))
    accessPort =
      (
        all.find((p) => run[p.id]?.loginIssue) ||
        all.find((p) => run[p.id]) ||
        all[0]
      )?.id || "";
  const picker = all.length
    ? `<div class="panel stack checkAccess">
    ${title("shield-check", "ตรวจสิทธิ์เข้าสู่ระบบ")}
    <label>บริการและพอร์ต<select id="accessPort" onchange="accessPort=this.value;updateAccess()">
    ${all.map((p) => `<option value="${esc(p.id)}" ${p.id === accessPort ? "selected" : ""}>${esc(p.name)} · ${p.port}</option>`).join("")}
    </select></label>
    <div id="accessIssue" class="note" role="status" hidden></div>
    <small id="accessCount"></small>
  </div>`
    : "";
  return (
    picker +
    `<div class="panel accountList">${title("users", "บัญชีผู้ใช้")}
    ${
      cfg.users
        .map(
          (
            u,
            i,
          ) => `<div class="item"><span class="emblem">${I("user-round")}</span>
      <div class="grow"><b>${esc(u.name)}</b><small id="access${i}" class="accessState"></small></div>
      ${btn("pencil", "แก้ไข", `editUser('${u.id}')`, "plain mint")}</div>`,
        )
        .join("") || '<p class="sub">สร้างบัญชีแล้วเลือกพอร์ตที่จะอนุญาต</p>'
    }
    <div class="line"></div>${btn("user-plus", "เพิ่มผู้ใช้", "editUser()", "full gold")}</div>`
  );
}
function updateAccess() {
  const p = cfg.ports.find((x) => x.id === accessPort);
  let allowed = 0;
  for (const [i, u] of cfg.users.entries()) {
    const target = $("access" + i);
    if (!target) continue;
    const g = p && u.grants[p.id];
    const enabled = !u.disabled && !!g;
    if (enabled) allowed++;
    const label = u.disabled
      ? "บัญชีถูกระงับ"
      : !p
        ? "ยังไม่มีพอร์ต"
        : p.auth === false
          ? "เว็บนี้ไม่บังคับล็อกอิน"
          : !g
            ? "ไม่มีสิทธิ์พอร์ต " + p.port
            : p.type === "cloud" && !g.r
              ? "ยังไม่ได้เลือกสิทธิ์ไฟล์"
              : "มีสิทธิ์พอร์ต " + p.port;
    if (target.textContent !== label) target.textContent = label;
    target.classList.toggle("allowed", enabled && p.auth !== false);
  }
  if (!p || !$("accessIssue")) return;
  const warning = $("accessIssue"),
    issue = run[p.id]?.loginIssue || "";
  if (issue !== warning.dataset.last) {
    warning.hidden = !issue;
    warning.dataset.last = issue;
    warning.innerHTML = issue
      ? `<b>การเข้าสู่ระบบล่าสุดไม่สำเร็จ</b><small>${esc(issue)}</small>`
      : "";
  }
  const count =
    p.auth === false
      ? "เว็บนี้ไม่บังคับล็อกอิน"
      : `บัญชีที่มีสิทธิ์ ${allowed} จาก ${cfg.users.length} บัญชี · ${run[p.id] ? "เปิดพอร์ตแล้ว" : "ปิดพอร์ตอยู่"}`;
  if ($("accessCount").textContent !== count)
    $("accessCount").textContent = count;
}
function editUser(id) {
  let u = cfg.users.find((u) => u.id === id) || {
    id: uid(),
    name: "",
    grants: {},
  };
  draft = u;
  dialog(
    id ? "จัดการผู้ใช้" : "เพิ่มผู้ใช้",
    field(
      "uname",
      "ชื่อผู้ใช้",
      u.name,
      "text",
      'maxlength="48" autocapitalize="none" spellcheck="false" autocorrect="off"',
    ) +
      field(
        "pwd",
        id
          ? "รหัสผ่านใหม่ • เว้นว่างเพื่อใช้รหัสเดิม"
          : "รหัสผ่าน • 10 ตัวอักษรขึ้นไป",
        "",
        "password",
        'maxlength="128"',
      ) +
      '<div id="repeatRow" hidden>' +
      field(
        "repeatPwd",
        "ยืนยันรหัสผ่านใหม่",
        "",
        "password",
        'maxlength="128"',
      ) +
      "</div>" +
      sw(
        "enabledUser",
        "เปิดใช้งานบัญชี",
        !u.disabled,
        "เมื่อปิด บัญชีนี้จะเข้าไม่ได้ทุกพอร์ต",
      ) +
      (Object.keys(run).length
        ? '<small class="missing">หยุดทุกพอร์ตก่อนบันทึก แล้วเปิดพอร์ตที่ต้องการอีกครั้ง</small>'
        : "") +
      title("lock", "สิทธิ์แยกตามพอร์ต") +
      (cfg.ports
        .slice()
        .sort(
          (a, b) => Number(b.id === accessPort) - Number(a.id === accessPort),
        )
        .map((p) => {
          let g = u.grants[p.id],
            key = p.id;
          return `<div class="panel">${sw("a" + key, esc(p.name) + " · " + p.port, !!g, p.auth ? types[p.type] : "เว็บนี้ไม่บังคับล็อกอิน")}
 ${
   p.type === "cloud"
     ? `<div id="rules${key}" ${g ? "" : "hidden"}>${field("sub" + key, "โฟลเดอร์ย่อยที่อนุญาต", g?.path || "")}<small>เว้นว่าง = ทั้งโฟลเดอร์ของพอร์ต หรือใส่เช่น Photos/Trips</small>
 <div class="row wrap presets" style="margin:12px 0">${["ดูอย่างเดียว", "รับไฟล์", "ทั้งหมด"].map((n, i) => btn("", n, `preset('${key}',${i})`, "sub")).join("")}</div>
 ${Object.entries(rights)
   .map(([r, t]) => sw(r + key, t, (g ? g.r : "lv").includes(r)))
   .join(
     "",
   )}<small>ลบอย่างเดียวให้เปิดดูรายชื่อและลบไฟล์ • ผู้ที่เปิดดูสื่อได้อาจบันทึกสำเนาได้</small></div>`
     : ""
 }</div>`;
        })
        .join("") ||
        "<small>ยังไม่มีพอร์ต สร้างพอร์ตแล้วกลับมาให้สิทธิ์ภายหลัง</small>") +
      btn("save", "บันทึกสิทธิ์", "saveUser()", "gold") +
      (id ? btn("trash-2", "ลบบัญชี", "removeUser()", "red") : ""),
  );
  $("pwd").autocomplete = "new-password";
  $("repeatPwd").autocomplete = "new-password";
  $("pwd").oninput = () => {
    $("repeatRow").hidden = !$("pwd").value;
    if ($("repeatRow").hidden) $("repeatPwd").value = "";
  };
  for (let p of cfg.ports)
    if (p.type === "cloud") {
      const panel = $("rules" + p.id);
      $("a" + p.id).onchange = (e) => {
        panel.hidden = !e.target.checked;
        if (!panel.hidden) Motion.reveal(panel);
      };
      panel.addEventListener("change", () => markPreset(p.id));
      markPreset(p.id);
    }
}
function markPreset(id) {
  const selected = Object.keys(rights)
    .filter((k) => on(k + id))
    .join("");
  $("rules" + id)
    .querySelectorAll(".presets button")
    .forEach((el, i) =>
      el.setAttribute(
        "aria-pressed",
        String(selected === ["lv", "u", "lvducrx"][i]),
      ),
    );
}
function preset(id, i) {
  for (let k in rights)
    $(k + id).checked = ["lv", "u", "lvducrx"][i].includes(k);
  markPreset(id);
}
function saveUser() {
  let name = val("uname"),
    pass = $("pwd").value,
    c = clone(cfg),
    u = { id: draft.id, name, pass, disabled: !on("enabledUser"), grants: {} };
  if (!name || c.users.some((a) => a.id !== u.id && a.name === name))
    return toast("กรอกชื่อที่ไม่ซ้ำ");
  if (!pass && !c.users.some((a) => a.id === u.id))
    return toast("กรุณากำหนดรหัสผ่าน");
  if (pass && (pass.length < 10 || pass.length > 128))
    return toast("รหัสผ่านต้องมี 10–128 ตัวอักษร");
  if (pass !== $("repeatPwd").value) {
    $("repeatRow").hidden = false;
    $("repeatPwd").focus();
    return toast("รหัสผ่านทั้งสองช่องไม่ตรงกัน");
  }
  for (let p of c.ports)
    if (on("a" + p.id)) {
      let path = p.type === "cloud" ? val("sub" + p.id) : "",
        r =
          p.type === "cloud"
            ? Object.keys(rights)
                .filter((k) => on(k + p.id))
                .join("")
            : "lv";
      if (
        path &&
        path
          .split("/")
          .some(
            (s) =>
              !s ||
              s === "." ||
              s === ".." ||
              s.includes("\\") ||
              s.startsWith(".kinoko"),
          )
      )
        return toast("ตรวจสอบชื่อโฟลเดอร์ย่อย");
      if (!r)
        return toast(
          "เลือกสิทธิ์อย่างน้อยหนึ่งข้อสำหรับพอร์ต " +
            p.port +
            " หรือปิดสวิตช์พอร์ตนี้",
        );
      u.grants[p.id] = { path, r };
    }
  if (
    !u.disabled &&
    c.ports.length &&
    !Object.keys(u.grants).length &&
    !confirm(
      "ยังไม่ได้ให้สิทธิ์พอร์ตใด บัญชีนี้จะเข้าใช้งานไม่ได้ บันทึกไว้ก่อนหรือไม่?",
    )
  )
    return;
  c.users = c.users.filter((a) => a.id !== u.id);
  c.users.push(u);
  commit(c);
}
function removeUser() {
  if (confirm("ลบบัญชีนี้?")) {
    let c = clone(cfg);
    c.users = c.users.filter((a) => a.id !== draft.id);
    commit(c);
  }
}
function settings() {
  return `${networkCard()}${networkSummary()}
 <section class="panel">${title("activity", "การเคลื่อนไหว")}${sw("reduce", "ลดการเคลื่อนไหว", document.documentElement.hasAttribute("data-still"), "ปิดเอฟเฟกต์ในแอป หรือใช้การลดการเคลื่อนไหวตามระบบ")}</section>
 <section class="panel stack">${title("server", "บริการ")}<p class="sub">ระบบตรวจ IP และปรับการรับเชื่อมต่อทุก 4 วินาทีขณะเปิดพอร์ตอยู่</p>${btn("circle-stop", "หยุดทุกพอร์ต", "stopAll()", "red")}</section>
 <div class="panel stack">${title("circle-help", "เริ่มต้นใช้งาน")}<p>1. ไปที่ พอร์ต แล้วเลือกเพิ่มพอร์ตและโฟลเดอร์</p><p>2. สร้างผู้ใช้ แล้วเปิดสิทธิ์สำหรับพอร์ตนั้น</p><p>3. เริ่มพอร์ตและคัดลอกลิงก์จากหน้าแรก</p><small>ก่อนแก้การตั้งค่าให้หยุดทุกพอร์ต • สำหรับเว็บอ่านมังงะ เลือกโฟลเดอร์ที่มีไฟล์หน้าแรกโดยตรง • Cloudflare Quick Tunnel เหมาะสำหรับทดสอบ</small></div>
 <div class="panel">${title("logs", "บันทึกล่าสุด")}<div id="history"></div></div>
 <div class="panel stack"><b>Kinoko Cloud 1.4.0</b><small>Cloudflared 2026.12.2 · Termux / Apache 2.0<br>Lucide · ISC &amp; MIT<br>QR Code Generator © Kazuhiko Arase · MIT<br>IBM Plex Sans Thai · Fraunces · OFL</small>${btn("book-open", "ใบอนุญาต", "license()", "plain mint")}</div>`;
}
async function license() {
  let s = await Promise.all(
    ["cloudflared", "lucide", "qr", "plex", "fraunces"].map((n) =>
      fetch(n + ".txt").then((r) => r.text()),
    ),
  );
  dialog(
    "Licenses",
    '<div style="white-space:pre-wrap;overflow-wrap:anywhere">' +
      esc(s.join("\n\n")) +
      "</div>",
  );
}
function showLog() {
  dialog(
    "บันทึกเซิร์ฟเวอร์",
    state.logs.map((s) => "<small>" + esc(s) + "</small>").join("") ||
      "<small>ยังไม่มีบันทึก</small>",
  );
}
function draw() {
  const tabs = ["หน้าหลัก", "พอร์ต", "ผู้ใช้", "ตั้งค่า"],
    active = ports().some((p) => run[p.id]),
    count = cfg.ports.filter(connections).length,
    runningCount = Object.keys(run).length;
  let button =
    page === 2
      ? btn("user-plus", "เพิ่มผู้ใช้", "editUser()", "gold")
      : page === 3
        ? ""
        : active
          ? btn(
              "circle-stop",
              "หยุดโปรไฟล์",
              `action('groupOff',profile)`,
              "gold",
            )
          : btn(
              "power",
              ports().length ? "เริ่มโปรไฟล์" : "สร้างพอร์ต",
              `action('groupOn',profile)`,
              "gold",
            );
  app.dataset.page = page;
  if (!$("rail")) {
    app.innerHTML = `<div id="bodyPane"></div>
      <nav class="nav" aria-label="เมนูหลัก"><div class="navbrand">${I("kinoko")}<span>Kinoko Cloud</span></div><span class="wideOnly railTitle">แผงควบคุม</span><div id="rail" class="rail">${tabs.map((n, i) => btn(["house", "network", "users", "settings"][i], n, `go(${i})`)).join("")}</div><div class="railFoot wideOnly" aria-hidden="true"><div class="inkPortrait"></div><span>KINOKO &nbsp; / &nbsp; 1.4.0</span></div></nav>`;
  }
  const rail = $("rail");
  rail.parentElement.dataset.scene = String(page);
  rail.style.setProperty("--slot", page);
  Array.from(rail.children).forEach((b, i) => {
    b.classList.toggle("on", i === page);
    if (i === page) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  $("bodyPane").innerHTML =
    `<div class="top between"><div class="brand">${I("kinoko")}Kinoko Cloud</div><div class="row tight">${runningCount ? btn("circle-stop", "", "stopAll()", "plain square red") : ""}${btn("radio", "", "inspectNet()", "plain square") + btn("logs", "", "showLog()", "plain square sun")}</div></div>
 <div class="hero ${["", "key", "book", "key"][page]}"><div class="stack tight"><span class="issue">${["SERVER", "PORTS", "ACCESS", "SYSTEM"][page]} &nbsp; / &nbsp; 0${page + 1}</span><h1>${["สวัสดี โอชิ", "จัดการพอร์ต", "จัดการผู้ใช้", "ตั้งค่า"][page]}</h1>
 <div class="${count ? "mint" : "sub"}"><span class="dot"></span>${count ? "ออนไลน์ " + count + " พอร์ต" : runningCount ? "รอเครือข่าย" : "ออฟไลน์"}</div><div>${button}</div></div></div>
 <div class="stack pad">${state.logs[0]?.includes("⚠") ? `<div class="warn">${esc(state.logs[0])}</div>` : ""}${[dashboard, portsPage, usersPage, settings][page]()}</div>`;
  if ($("reduce"))
    $("reduce").onchange = (e) => Motion.prefer(e.target.checked, true);
  paintPending();
  metrics();
}
function metrics() {
  if (page === 2) updateAccess();
  if ($("history"))
    $("history").innerHTML =
      state.logs.map((l) => "<small>" + esc(l) + "</small>").join("") ||
      "ยังไม่มีบันทึก";
  if (!$("graph")) return;
  let live = Object.values(run),
    time = Math.max(0, ...live.map((s) => s.since));
  $("uptime").textContent = [
    Math.floor(time / 3600),
    Math.floor(time / 60) % 60,
    time % 60,
  ]
    .map((n) => String(n).padStart(2, 0))
    .join(":");
  $("sessions").textContent = live.reduce((n, s) => n + s.users, 0);
  let c = $("graph"),
    ctx = c.getContext("2d"),
    w = (c.width = 800),
    h = (c.height = 180),
    max = Math.max(1, ...ticks.flat()),
    data = ticks.at(-1) || [0, 0];
  $("speed").innerHTML =
    `<span class="mint">↑ ${bytes(data[0])}/s</span><span class="sun">↓ ${bytes(data[1])}/s</span>`;
  ctx.strokeStyle = "#d0d0cc";
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 42 * i);
    ctx.lineTo(w, 42 * i);
    ctx.stroke();
  }
  for (let k of [0, 1]) {
    ctx.beginPath();
    ctx.strokeStyle = k ? "#8c8c89" : "#111111";
    ctx.lineWidth = 4;
    ticks.forEach((a, i) =>
      ctx.lineTo(
        w - ((ticks.length - 1 - i) * w) / 29,
        166 - (a[k] / max) * 145,
      ),
    );
    ctx.stroke();
  }
}
function refresh() {
  let old = run;
  const changed = readNetworks();
  state = JSON.parse(Device.status());
  run = state.running;
  let finished = false;
  if (pending) {
    clearTimeout(pendingTimer);
    const command = pending,
      elapsed = performance.now() - command.started;
    const done =
      command.a.startsWith("port") &&
      !!run[command.id] === (command.a === "portOn");
    if (
      !state.busy &&
      (state.completed !== command.rev ||
        done ||
        (command.a === "allOff" && !Object.keys(run).length) ||
        (state.completed == null && state.logs[0] !== command.log) ||
        elapsed > 5000)
    ) {
      pending = null;
      finished = true;
      if (
        command.a.startsWith("port") &&
        !done &&
        !state.logs[0]?.includes("⚠")
      )
        toast("เปลี่ยนสถานะพอร์ตไม่สำเร็จ");
    } else if (elapsed < 6000) pendingTimer = setTimeout(refresh, 215);
  }
  let totals = ["up", "down"].map((k) =>
      Object.values(run).reduce((n, v) => n + v[k], 0),
    ),
    now = Date.now();
  if (prev && now - prev.t > 900) {
    ticks.push(
      totals.map((n, i) =>
        Math.max(0, ((n - prev.v[i]) * 1000) / (now - prev.t)),
      ),
    );
    if (ticks.length > 30) ticks.shift();
    prev = { t: now, v: totals };
  }
  if (!prev) prev = { t: now, v: totals };
  let snapshot = (o) =>
    Object.entries(o)
      .map(
        ([id, v]) =>
          id + v.link + v.msg + JSON.stringify([v.endpoints, v.waiting]),
      )
      .sort()
      .join();
  const endpointsChanged = snapshot(old) !== snapshot(run);
  if (box.open) {
    if ($("inspector") && (changed || endpointsChanged)) renderInspector();
    if ($("routeEditor") && changed) renderEditor();
  }
  if (
    initial ||
    finished ||
    changed ||
    endpointsChanged ||
    (lastLog !== state.logs[0] &&
      (lastLog?.includes("⚠") || state.logs[0]?.includes("⚠")))
  )
    draw();
  else metrics();
  lastLog = state.logs[0];
  initial = false;
}
refresh();
setInterval(() => {
  if (!document.hidden) refresh();
}, 2000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh();
});
