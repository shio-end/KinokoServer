"use strict";
// Uses only addresses observed locally. Membership and peer reachability are not inferred.
let net = { installed: false, items: [] },
  netVersion = "",
  inspected = "",
  family = 4,
  editKeys = new Set(),
  inspectEntries = [];
const netNames = {
  tail: "Tailscale",
  maybe: "VPN · อาจเป็น Tailscale",
  lan: "Wi-Fi / LAN",
  local: "ในเครื่อง",
  vpn: "VPN",
  mobile: "เครือข่ายมือถือ",
  wifi: "Wi-Fi / LAN",
  other: "เครือข่ายอื่น",
};
const netIcons = {
  tail: "network",
  maybe: "shield",
  lan: "wifi",
  local: "smartphone",
  vpn: "shield",
  mobile: "signal",
  wifi: "wifi",
  other: "cable",
};
const netName = (e) =>
  e.kind === "lan" && e.name.startsWith("wlan")
    ? "Wi-Fi"
    : netNames[e.kind] || e.name;
const selectedRoutes = (p) => p.routes || (p.lan ? ["lo4", "wifi4"] : ["lo4"]);
const onlineRoutes = () => net.items.filter((e) => e.kind === "tail");
const maybeRoutes = () => net.items.filter((e) => e.kind === "maybe");
const shortRoute = (k) =>
  k === "wifi4"
    ? "Wi-Fi IPv4"
    : k === "ts4"
      ? "Tailscale IPv4"
      : k === "ts6"
        ? "Tailscale IPv6"
        : k === "lo4"
          ? "ในเครื่อง IPv4"
          : k === "lo6"
            ? "ในเครื่อง IPv6"
            : k.split(":")[1] || k;
const routeLabel = (p) =>
  [
    ...new Set(
      selectedRoutes(p).map((k) =>
        k.startsWith("ts")
          ? "Tailscale"
          : k.startsWith("lo")
            ? "ในเครื่อง"
            : k === "wifi4"
              ? "Wi-Fi"
              : shortRoute(k),
      ),
    ),
  ].join(" · ");
function connections(p) {
  let s = run[p.id];
  return !!(
    s &&
    (s.endpoints?.length || (s.link && s.msg === "Tunnel ออนไลน์"))
  );
}
function readNetworks(force = false) {
  try {
    net = JSON.parse(Device.networks(force));
  } catch (e) {
    net = {
      installed: false,
      items: [
        { name: "lo", family: 4, kind: "local", key: "lo4", ip: "127.0.0.1" },
      ],
    };
  }
  let stamp = JSON.stringify(net),
    changed = stamp !== netVersion;
  netVersion = stamp;
  return changed;
}
const lanAddress = () =>
  net.items.find((e) => e.kind === "lan") ||
  net.items.find((e) => e.kind === "wifi");
function networkCard() {
  const tail = onlineRoutes(),
    maybe = maybeRoutes(),
    lan = lanAddress(),
    one = tail[0] || maybe[0];
  const desc = tail.length
    ? "พบ IP ของ VPN ที่ตรงกับ Tailscale"
    : maybe.length
      ? "ตรวจสอบ IP กับแอป Tailscale"
      : net.installed
        ? "ติดตั้งแล้ว · ยังไม่พบ IP"
        : "ยังไม่พบการเชื่อมต่อ";
  return `<section class="panel netcard"><div class="between"><h2 class="row">${I("radio")} เครือข่าย</h2>${btn("chevron-right", "ดู IP", "inspectNet()", "plain detail")}</div>
 <div class="netpair"><button class="netline" onclick="inspectNet('tail')"><span class="nicicon">${I("network")}</span><span class="grow"><b>Tailscale</b><small class="clip">${esc(tail.length ? one.ip : maybe.length ? "รอยืนยัน IP" : net.installed ? "ยังไม่พบ IP" : "ไม่พบเครือข่าย")}</small></span></button>
 <button class="netline" onclick="inspectNet('lan')"><span class="nicicon">${I("wifi")}</span><span class="grow"><b>${esc(lan?.name || "Wi-Fi")}</b><small class="clip">${esc(lan?.ip || "ยังไม่พบ IP")}</small></span></button></div>
 ${page === 3 ? `<small>${desc} · ตรวจจาก IP ของเครื่องนี้</small>` : ""}</section>`;
}
function recheck() {
  readNetworks(true);
  refresh();
  if (box.open && $("inspector") && !inspected)
    inspected = (onlineRoutes()[0] || maybeRoutes()[0])?.name || "";
  draw();
  if (box.open && $("inspector")) renderInspector();
  if (box.open && $("routeEditor")) renderEditor();
  else if (!box.open) toast("อัปเดตเครือข่ายแล้ว");
}
function inspectNet(which) {
  const rows = net.items;
  const first =
    which === "tail"
      ? onlineRoutes()[0] || maybeRoutes()[0]
      : which === "lan"
        ? lanAddress()
        : rows.find((e) => e.name === inspected) ||
          onlineRoutes()[0] ||
          lanAddress() ||
          maybeRoutes()[0] ||
          rows[0];
  inspected = first?.name || "";
  family = first?.family || 4;
  dialog("ที่อยู่เครือข่าย", '<div id="inspector" class="stack"></div>');
  renderInspector();
}
function changeFamily(n) {
  if (family === n) return;
  const old = family;
  family = n;
  renderInspector();
  $("ip" + family)?.focus({ preventScroll: true });
  Motion.reveal(
    document.querySelector("#inspector .ipblock"),
    Math.sign(n - old),
  );
}
function renderInspector() {
  if (!$("inspector")) return;
  const first = onlineRoutes()[0],
    maybe = maybeRoutes()[0],
    items = net.items;
  const groups = [...new Set(items.map((e) => e.name))];
  if (inspected && !groups.includes(inspected)) inspected = "";
  let group = items.filter((e) => e.name === inspected);
  if (group.length && !group.some((e) => e.family === family))
    family = group[0].family;
  inspectEntries = group.filter((e) => e.family === family);
  const title = first
    ? "พบ IP ที่ตรงกับ Tailscale"
    : maybe
      ? "พบ VPN ที่อาจเป็น Tailscale"
      : net.installed
        ? "ยังไม่พบที่อยู่ Tailscale"
        : "ไม่พบ Tailscale";
  const explain = first
    ? "ตรวจพบจาก IP และข้อมูล VPN ให้เทียบ IP กับแอป Tailscale ก่อนแชร์"
    : maybe
      ? "IP ช่วงนี้ใช้กับ VPN อื่นได้เช่นกัน หากตรงกับแอป ให้เลือก IP นี้ในหน้าตั้งค่าพอร์ต"
      : "เปิด Tailscale แล้วเชื่อมต่อ จากนั้นกดตรวจใหม่";
  const previous = $("inspector").querySelector(".segmented");
  $("inspector").innerHTML =
    `<div class="note"><b>${title}</b><small>${explain}</small><div class="row wrap">${net.installed ? btn("external-link", "เปิด Tailscale", "Device.tailscale()", "plain") : ""}${btn("refresh-cw", "ตรวจใหม่", "recheck()", "plain")}</div></div>
 <label>แสดงที่อยู่ของ<select id="netInterface" onchange="inspected=this.value;renderInspector()">${!inspected ? '<option value="">เลือกเครือข่าย</option>' : ""}${groups.map((n) => `<option value="${esc(n)}" ${n === inspected ? "selected" : ""}>${esc(n)} · ${esc(netName(items.find((e) => e.name === n)))}</option>`).join("")}</select></label>
 <div class="segmented">${[4, 6].map((n) => `<button id="ip${n}" class="${family === n ? "on" : ""}" ${group.some((e) => e.family === n) ? "" : "disabled"} aria-pressed="${family === n}" onclick="changeFamily(${n})">IPv${n}</button>`).join("")}</div>
 ${
   inspectEntries
     .map((e, i) => {
       let opened = cfg.ports.filter((p) =>
         run[p.id]?.endpoints?.some((a) => a.ip === e.ip),
       );
       return `<section class="ipblock"><div class="row"><code class="grow">${esc(e.ip)}</code>${btn("copy", "", `copyIP(${i})`, "square")}</div>
 ${opened.map((p) => linkrow(p, "http://" + (family === 6 ? "[" + e.ip + "]" : e.ip) + ":" + p.port, esc(p.name))).join("") || "<small>ยังไม่มีพอร์ตที่เปิดบน IP นี้</small>"}</section>`;
     })
     .join("") || "<small>ยังไม่พบที่อยู่ของเครือข่ายนี้</small>"
 }
 <small>แสดงเฉพาะ IP ที่เครื่องนี้มองเห็น การเชื่อมต่อจากอุปกรณ์อื่นขึ้นอยู่กับสิทธิ์ในเครือข่ายด้วย</small>
 ${btn("network", "จัดการพอร์ต", "box.close();go(1)", "gold")}`;
  const slider = $("inspector").querySelector(".segmented");
  slider.style.setProperty("--version", family === 6 ? 1 : 0);
  if (
    previous &&
    previous.style.getPropertyValue("--version") !==
      slider.style.getPropertyValue("--version") &&
    !Motion.reduced()
  ) {
    slider.dataset.change = family === 6 ? "right" : "left";
  }
}
function copyIP(i) {
  if (inspectEntries[i]) {
    Device.copy(inspectEntries[i].ip);
    toast("คัดลอก IP แล้ว");
  }
}
function routeOptions() {
  const options = new Map();
  function add(k, label, hint, icon) {
    if (!options.has(k)) options.set(k, { k, label, hint, icon });
  }
  for (let f of [4, 6]) {
    let a = net.items.filter((e) => e.kind === "tail" && e.family === f);
    add(
      "ts" + f,
      "Tailscale · IPv" + f,
      a.map((e) => e.name + "   " + e.ip).join(", ") ||
        "รอ Tailscale · ตรวจอัตโนมัติ",
      "network",
    );
  }
  for (const e of net.items.filter((e) => e.kind === "maybe"))
    add(
      e.key,
      "ตรวจสอบกับ Tailscale · " + e.name,
      e.ip + " · เลือกเฉพาะเมื่อ IP ตรงกัน",
      "shield",
    );
  for (const e of net.items.filter(
    (e) => !["tail", "maybe", "local"].includes(e.kind),
  )) {
    add(
      e.key,
      e.name + " · " + netName(e) + " IPv" + e.family,
      e.ip,
      netIcons[e.kind] || "wifi",
    );
  }
  if (editKeys.has("wifi4") || !net.items.some((e) => e.kind === "lan"))
    add("wifi4", "Wi-Fi · IPv4 อัตโนมัติ", "เครือข่ายภายในแรกที่พบ", "wifi");
  for (const e of net.items.filter((e) => e.kind === "local"))
    add(e.key, "lo · ในเครื่อง IPv" + e.family, e.ip, "smartphone");
  for (let k of editKeys)
    add(k, shortRoute(k), "ยังไม่พบเครือข่ายเดิม", "radio");
  return [...options.values()];
}
let editorOptions = [];
function markChoice() {
  const all = net.items.filter((e) => e.kind !== "maybe").map((e) => e.key);
  const keys = [["ts4", "ts6"], ["lo4"], [...new Set(all)]];
  document.querySelectorAll(".quickset button").forEach((el, i) => {
    const active =
      editKeys.size === keys[i].length && keys[i].every((k) => editKeys.has(k));
    el.setAttribute("aria-pressed", String(active));
  });
}
function renderEditor() {
  if (!$("routeEditor")) return;
  if (on("tunnel")) editKeys.add("lo4");
  editorOptions = routeOptions();
  $("routeEditor").innerHTML =
    `<div class="between"><h3>เครือข่ายที่อนุญาต</h3>${btn("refresh-cw", "", "recheck()", "plain square")}</div>
 <div class="quickset">${btn("network", "เฉพาะ Tailscale", "chooseNet('tail')") + btn("smartphone", "ในเครื่อง", "chooseNet('local')") + btn("check", "เลือกทั้งหมด", "chooseNet('all')")}</div>
 ${maybeRoutes().length && !onlineRoutes().length ? '<small class="missing">ยังยืนยัน Tailscale อัตโนมัติไม่ได้ ให้เทียบ IP กับแอป Tailscale แล้วเลือกแถวที่ตรงกันด้านล่าง</small>' : ""}
 <div class="routeitems">${editorOptions.map(({ k, label, hint, icon }, i) => `<label class="routepick"><span class="nicicon">${I(icon)}</span><span class="grow"><b>${esc(label)}</b><small>${esc(hint)}</small></span><input type="checkbox" data-route="${esc(k)}" ${editKeys.has(k) ? "checked" : ""} ${k === "lo4" && on("tunnel") ? "disabled" : ""} onchange="toggleNet(${i},this.checked)"></label>`).join("")}</div>
 <small class="routehint">ถ้าไม่พบ IP ที่เลือก พอร์ตจะรอโดยไม่เปิด Wi-Fi เพิ่มเอง การเปิดบน Wi-Fi หรือ IP สาธารณะใช้ HTTP ที่ไม่เข้ารหัส</small>
 ${on("tunnel") ? "<small>Cloudflare ใช้ 127.0.0.1 และออกลิงก์ภายนอกแยกจาก Tailscale</small>" : ""}`;
  markChoice();
  modeChange();
}
function chooseNet(which) {
  if (which === "tail") {
    editKeys = new Set(["ts4", "ts6"]);
    $("tunnel").checked = false;
  } else if (which === "local") {
    editKeys = new Set(["lo4"]);
    $("tunnel").checked = false;
  } else {
    if (
      !confirm(
        "เลือกทุกเครือข่ายที่พบตอนนี้ รวมถึง IP ที่อาจเข้าถึงได้จากอินเทอร์เน็ตหรือไม่?",
      )
    )
      return;
    editKeys = new Set(
      net.items.filter((e) => e.kind !== "maybe").map((e) => e.key),
    );
  }
  renderEditor();
  Motion.reveal($("routeEditor").querySelector(".routeitems"));
}
function toggleNet(i, checked) {
  let k = editorOptions[i].k;
  if (checked) editKeys.add(k);
  else editKeys.delete(k);
  markChoice();
  modeChange();
}
function networkSummary() {
  let a = onlineRoutes(),
    maybe = maybeRoutes();
  let msg = a.length
    ? "พบที่อยู่บน " + a[0].name
    : maybe.length
      ? "รอตรวจสอบ IP " + maybe[0].ip
      : net.installed
        ? "ติดตั้งแล้ว • ยังไม่พบ IP"
        : "ยังไม่พบ Tailscale";
  return `<div class="panel stack"><div class="between"><h2 class="row">${I("network")} Tailscale</h2>${btn("refresh-cw", "ตรวจใหม่", "recheck()", "plain detail")}</div>
 <div class="note"><b>${esc(msg)}</b>${a.map((e) => `<code>IPv${e.family}  ${esc(e.ip)}</code>`).join("")}<small>ตรวจจากข้อมูลของ VPN ในเครื่อง เทียบ IP ในแอป Tailscale ก่อนแชร์</small></div>
 ${net.installed ? btn("external-link", "เปิด Tailscale", "Device.tailscale()") : ""}
 <small>ในหน้าแก้ไขพอร์ต เลือก “เฉพาะ Tailscale” เพื่อให้รับผ่าน IP ของ Tailscale แยกจาก Wi-Fi และ Cloudflare หากแสดงว่า “รอตรวจสอบ” ให้เลือก IP ที่ตรงกันด้วยตัวเอง</small></div>`;
}
