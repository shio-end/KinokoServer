"use strict";

// Desktop presentation only. The shared account, profile and port editors keep
// their validation, while this shell owns navigation, selection and shortcuts.
function startWorkspace({ system, hasTunnel, quit, poll }) {
  // Reuse the validated inputs and handlers, arranging them into a desktop
  // editor with a persistent action bar. Always keep the shared error area.
  function arrangeEditor() {
    const stack = box.querySelector(".stack"),
      boundary = stack.querySelector(":scope > #routeEditor, :scope > .title");
    if (!boundary || !stack.querySelector(":scope > button.gold")) return;
    const form = document.createElement("div"),
      footer = document.createElement("div");
    form.className = "deskForm";
    footer.className = "deskSave";
    const left = document.createElement("div"),
      right = document.createElement("div");
    form.append(left, right);
    let target = left;
    for (const node of Array.from(stack.children)) {
      if (node.matches(".sheethead,#err")) continue;
      if (node === boundary) target = right;
      if (node.matches("label:has(#idle)")) target = left;
      if (node.tagName === "BUTTON") footer.append(node);
      else target.append(node);
    }
    stack.querySelector("#err").before(form, footer);
    box.scrollTop = 0;
  }
  const portEditor = editPort,
    accountEditor = editUser;
  editPort = (id) => {
    portEditor(id);
    arrangeEditor();
  };
  editUser = (id) => {
    accountEditor(id);
    arrangeEditor();
  };
  const tabs = [
    ["house", "ภาพรวม"],
    ["network", "พอร์ต"],
    ["users", "ผู้ใช้"],
    ["settings", "ตั้งค่า"],
  ];
  let chosen = "",
    userID = "",
    query = "",
    filter = "all",
    order = "default",
    lastTab = -1;
  const byId = (id) => cfg.ports.find((p) => p.id === id);
  const total = (rows, f) => rows.reduce((v, row) => v + f(row), 0);
  const trigger = (op, ic, label, style = "", id = "") =>
    `<button type="button" data-do="${op}" data-id="${esc(id)}" class="${style}" title="${esc(label)}" aria-label="${esc(label)}">${ic ? I(ic) : ""}${style.includes("only") ? "" : esc(label)}</button>`;
  const square = (op, ic, label, id = "") => trigger(op, ic, label, "only", id);
  const panelTitle = (text, action = "") =>
    `<div class="desk-heading"><h2>${text}</h2>${action}</div>`;
  const dot = (text, status = "") =>
    `<span class="condition ${status}"><i></i>${text}</span>`;
  const netLink = (p) => run[p.id]?.link || run[p.id]?.endpoints?.[0]?.url;
  const enabledUser = (p) =>
    cfg.users.some((u) => !u.disabled && u.grants[p.id]);
  const portState = (p) =>
    connections(p)
      ? dot("ออนไลน์", "on")
      : run[p.id]
        ? dot("รอเครือข่าย", "wait")
        : dot("ปิดอยู่");
  const clip = (value, tag = "b") =>
    `<${tag} class="cut" title="${esc(value)}">${esc(value)}</${tag}>`;
  const menu = (id, label, options, current) =>
    `<select id="${id}" aria-label="${label}">${options.map(([v, k]) => `<option value="${esc(v)}" ${v === current ? "selected" : ""}>${esc(k)}</option>`).join("")}</select>`;
  const profileSelect = () =>
    menu(
      "activeProfile",
      "โปรไฟล์",
      cfg.profiles.map((p) => [p.id, p.name]),
      profile,
    );
  const start = () => {
    const active = ports().some((p) => run[p.id]);
    if (!ports().length)
      return page === 0
        ? trigger("addPort", "plus", "สร้างพอร์ต", "primary")
        : "";
    return trigger(
      "power",
      active ? "circle-stop" : "power",
      active ? "หยุดโปรไฟล์" : "เริ่มโปรไฟล์",
      "primary" + (active ? " dark" : ""),
    );
  };
  function mast() {
    return `<header class="desk-top"><div class="lineup">
  <div class="desk-logo">${I("kinoko")}<strong>Kinoko</strong><span>DESKTOP</span></div>
  <nav id="rail" aria-label="หน้าหลัก">${tabs.map(([k, t], i) => trigger("tab", k, t, "", i)).join("")}</nav>
  <div class="desk-tools"><button type="button" data-do="palette" class="finder" aria-label="ค้นหาหรือเรียกคำสั่ง" title="ค้นหาหรือเรียกคำสั่ง (Ctrl+K)">${I("search")}<span>ค้นหา</span><kbd>Ctrl K</kbd></button>
  ${square("logs", "logs", "บันทึกการทำงาน")}</div></div></header>
  <div class="desk-wrap"><div id="workspace"></div>
  <footer class="desk-foot"><span>${I("laptop")} Kinoko Desktop &nbsp; 1.5.0 &nbsp; / &nbsp; ${system} x64</span><span id="footState"></span></footer></div>`;
  }
  function profileArt() {
    return `<section class="spread" aria-label="โปรไฟล์ที่ใช้งาน">
   <div class="spread-art"></div>
   <div class="spread-body"><div class="micro">${I("layers")} โปรไฟล์ปัจจุบัน</div>
    <div class="pickProfile"><h1>${esc(cur().name)}</h1>${I("chevron-down")}${profileSelect()}</div>
    <div class="spread-controls">${start()}${square("profileEdit", "pencil", "แก้ไขโปรไฟล์") + square("profileAdd", "plus", "เพิ่มโปรไฟล์")}</div>
   </div></section>`;
  }
  function traffic() {
    return `<section class="bandwidth"><div class="desk-heading"><h2>การรับส่งข้อมูล</h2><span>60 วินาทีล่าสุด</span></div>
  <div class="rates"><div>${I("arrow-up")}<span>อัปโหลด</span><b id="rateUp"></b></div><div>${I("arrow-down")}<span>ดาวน์โหลด</span><b id="rateDown"></b></div></div>
  <canvas id="bandChart" role="img" aria-label="อัตราการส่งและรับข้อมูลทุกพอร์ตใน 60 วินาทีล่าสุด"></canvas></section>`;
  }
  function summary() {
    const [free, space] = Device.storage().split(",").map(Number);
    const unit = (i, t, d) =>
      `<div class="unit">${I(i)}<div><small>${t}</small>${d}</div></div>`;
    return `<section class="sheet indicators" aria-label="สถานะทุกโปรไฟล์">
  ${unit("server", "พอร์ตออนไลน์", `<b>${cfg.ports.filter(connections).length}<em> / ${cfg.ports.length}</em></b>`)}
  ${unit("users", "เซสชันที่เชื่อมต่อ", '<b id="liveUsers"></b>')}
  ${unit("activity", "เวลาทำงานสูงสุด", '<b class="digits" id="liveTime"></b>')}
  ${unit("hard-drive", "พื้นที่ว่างในเครื่อง", space ? `<b>${bytes(free)}<em> / ${bytes(space)}</em></b><progress aria-label="สัดส่วนพื้นที่ที่ใช้" max="${space}" value="${space - free}"></progress>` : "<b>—</b>")}</section>`;
  }
  function network() {
    const first = onlineRoutes()[0] || maybeRoutes()[0],
      lan = lanAddress();
    const ipLine = (icon, name, addr, fallback) =>
      `<div class="netItem">${I(icon)}<div><b>${esc(name)}</b><small>${esc(addr?.ip || fallback)}</small></div>${addr ? square("ip", "copy", "คัดลอก IP", addr.ip) : ""}</div>`;
    return `<section class="sheet paper">${panelTitle("เครือข่าย", trigger("network", "radio", "ดู IP", "quiet"))}
  ${ipLine("wifi", "Wi-Fi / LAN", lan, "ไม่พบที่อยู่ LAN")}
  ${ipLine("network", first?.kind === "maybe" ? "ตรวจสอบ IP ของ VPN" : "Tailscale", first, "ยังไม่พบการเชื่อมต่อ")}
  ${ipLine("laptop", "ในเครื่อง", net.items.find((x) => x.key === "lo4") || { ip: "127.0.0.1" })}</section>`;
  }
  function activity(full = false) {
    return `<section class="sheet paper activity-list">${panelTitle(full ? "บันทึกการทำงาน" : "กิจกรรมล่าสุด", trigger("logs", null, "ดูทั้งหมด", "quiet"))}<div id="eventList" data-full="${full}"></div></section>`;
  }
  function filterBar(users = false) {
    return `<div class="filterRow"><div class="quicksearch">${I("search")}<input type="search" id="listQuery" value="${esc(query)}" placeholder="${users ? "ค้นหาชื่อผู้ใช้" : "ค้นหาชื่อ พอร์ต หรือโฟลเดอร์"}" aria-label="ค้นหาในตาราง"></div>
  ${menu(
    "statusFilter",
    "กรองสถานะ",
    users
      ? [
          ["all", "ทุกบัญชี"],
          ["up", "เปิดใช้งาน"],
          ["off", "ระงับ"],
        ]
      : [
          ["all", "ทุกสถานะ"],
          ["up", "ออนไลน์"],
          ["wait", "รอเครือข่าย"],
          ["off", "ปิดอยู่"],
        ],
    filter,
  )}</div>`;
  }
  function visiblePorts() {
    let list = ports().filter(
      (p) =>
        [p.name, p.port, p.root, p.target, types[p.type]]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()) &&
        (filter === "all" ||
          filter === (connections(p) ? "up" : run[p.id] ? "wait" : "off")),
    );
    if (order !== "default")
      list.sort((a, b) =>
        order === "name"
          ? a.name.localeCompare(b.name, "th", { numeric: true })
          : order === "asc"
            ? a.port - b.port
            : b.port - a.port,
      );
    return list;
  }
  function portTable(full) {
    const list = full ? visiblePorts() : ports();
    if (full && !list.some((p) => p.id === chosen)) chosen = list[0]?.id || "";
    const totalCount = list.length;
    if (!list.length)
      return blank(
        ports().length ? "ไม่พบพอร์ตที่ตรงกัน" : "ยังไม่มีพอร์ตในโปรไฟล์นี้",
        ports().length
          ? "ลองเปลี่ยนคำค้นหาหรือตัวกรอง"
          : "เลือกโฟลเดอร์เพื่อแชร์ไฟล์ หรือเปิดเว็บจากเครื่องนี้",
        ports().length
          ? trigger("reset", null, "ล้างตัวกรอง", "quiet")
          : trigger("addPort", "plus", "เพิ่มพอร์ต", "primary"),
        "folder-open",
      );
    const head = (label, by) =>
      full
        ? trigger(
            "sort",
            order === by
              ? "arrow-up"
              : by === "asc" && order === "desc"
                ? "arrow-down"
                : null,
            label,
            "sortBtn",
            by,
          )
        : label;
    return `<div class="tableSpace"><table class="services"><thead><tr><th>${head("บริการ", "name")}</th><th>${head("พอร์ต", "asc")}</th><th>สถานะ</th><th class="clientCol">เซสชัน</th><th class="buttonsCol">จัดการ</th></tr></thead>
   <tbody>${list
     .map((p) => {
       const live = !!run[p.id],
         url = netLink(p),
         needs = p.auth && !enabledUser(p);
       return `<tr data-service="${p.id}" class="${full && chosen === p.id ? "focused" : ""}">
   <td><button class="titleLink" data-do="port" data-id="${p.id}"><span class="spot">${I(symbols[p.type])}</span><span>${clip(p.name)}<small>${types[p.type]}</small></span></button></td>
   <td class="number">${p.port}</td><td>${needs && !live ? trigger("access", null, "เพิ่มสิทธิ์", "needs", p.id) : portState(p)}</td>
   <td class="clientCol digits" data-sessions="${p.id}">${live ? run[p.id].users : "—"}</td>
   <td><div class="cellactions"><label class="switch" title="${live ? "หยุด" : "เปิด"}พอร์ต ${p.port}"><input type="checkbox" data-port="${p.id}" aria-label="พอร์ต ${p.port}" ${live ? "checked" : ""}><i></i></label>
   ${url ? `<span class="urlrow">${square("url", "copy", "คัดลอกลิงก์", p.id)}</span>` : square("edit", "pencil", "แก้ไขพอร์ต", p.id)}
   ${square("port", "chevron-right", "รายละเอียดพอร์ต", p.id)}</div></td></tr>`;
     })
     .join("")}</tbody></table></div>
   <div class="desk-table-end"><span>${totalCount} บริการ</span>${full ? "" : trigger("tab", "arrow-up-right", "จัดการพอร์ต", "quiet", 1)}</div>`;
  }
  function blank(h, t, b, ic) {
    return `<div class="deskBlank"><div class="ghostIcon">${I(ic)}</div><h3>${h}</h3><p>${t}</p>${b}</div>`;
  }
  function overview() {
    return `<div class="split"><div class="artspace">${profileArt()}</div>${traffic()}</div>${summary()}
  <div class="split workarea"><section class="sheet records">${panelTitle("พอร์ตในโปรไฟล์", ports().length ? trigger("addPort", "plus", "เพิ่มพอร์ต", "inkBtn") : "")}
  ${portTable(false)}</section><div class="sidelist">${network()}${activity()}</div></div>`;
  }
  function property(name, value) {
    return `<div class="property"><small>${name}</small><b>${esc(value)}</b></div>`;
  }
  function portDetails() {
    let p = byId(chosen);
    if (!p)
      return `<div class="sheet">${blank("รายละเอียดพอร์ต", "เลือกบริการในตารางเพื่อดูข้อมูล", "", "network")}</div>`;
    const authTotal = cfg.users.filter(
      (u) => !u.disabled && u.grants[p.id],
    ).length;
    return `<section class="sheet paper detailPane">
    ${panelTitle("รายละเอียดพอร์ต", square("edit", "pencil", "แก้ไขพอร์ต", p.id))}
    <div class="focusSummary"><span class="spot">${I(symbols[p.type])}</span><div>${clip(p.name)}<small>${types[p.type]} · ${p.port}</small></div></div>
    ${property(p.type === "proxy" ? "ปลายทาง" : "โฟลเดอร์", p.type === "proxy" ? "127.0.0.1:" + p.target : p.root)}
    ${property("เครือข่าย", routeLabel(p))}
    ${property("การเข้าถึง", p.auth ? authTotal + " บัญชี" : "ไม่บังคับเข้าสู่ระบบ")}
    ${p.type === "web" ? property("หน้าแรก", p.index) : ""}
    <div class="actionsLine">${trigger("edit", "pencil", "ตั้งค่าพอร์ต", "light", p.id)}${trigger("access", "users", "จัดการสิทธิ์", "light", p.id)}</div>
    ${run[p.id] ? `<div class="connectionList"><h3>ลิงก์เชื่อมต่อ</h3>${links(p)}</div>` : ""}
  </section>`;
  }
  function toolbar(label, actions) {
    return `<div class="deskToolbar"><h1>${label}</h1><div class="desk-buttons">${actions}</div></div>`;
  }
  function services() {
    return (
      toolbar(
        "จัดการพอร์ต",
        profileSelect() +
          square("profileEdit", "pencil", "แก้ไขโปรไฟล์") +
          square("profileAdd", "plus", "เพิ่มโปรไฟล์") +
          start(),
      ) +
      `<div class="split"><section class="sheet records">${panelTitle("บริการในโปรไฟล์", trigger("addPort", "plus", "เพิ่มพอร์ต", "inkBtn"))}${filterBar()}<div id="rows">${portTable(true)}</div></section><div id="insight">${portDetails()}</div></div>`
    );
  }
  function visibleUsers() {
    return cfg.users.filter(
      (u) =>
        u.name.toLowerCase().includes(query.trim().toLowerCase()) &&
        (filter === "all" || filter === (u.disabled ? "off" : "up")),
    );
  }
  function userRows() {
    const rows = visibleUsers();
    if (!rows.some((u) => u.id === userID)) userID = rows[0]?.id || "";
    if (!rows.length)
      return cfg.users.length
        ? blank(
            "ไม่พบบัญชี",
            "ลองเปลี่ยนคำค้นหาหรือตัวกรอง",
            trigger("reset", null, "ล้างตัวกรอง", "quiet"),
            "search",
          )
        : blank(
            "ยังไม่มีผู้ใช้",
            "สร้างบัญชีเพื่อกำหนดสิทธิ์แยกตามบริการ",
            trigger("newUser", "user-plus", "เพิ่มผู้ใช้", "primary"),
            "users",
          );
    return `<div class="tableSpace"><table class="people"><thead><tr><th>บัญชี</th><th>สิทธิ์ในพอร์ตที่เลือก</th><th>สถานะ</th><th></th></tr></thead><tbody>
  ${rows
    .map((u) => {
      const p = byId(accessPort);
      const grant = p && u.grants[accessPort];
      const text = !p
        ? "ยังไม่มีพอร์ต"
        : !p.auth
          ? "ไม่บังคับเข้าสู่ระบบ"
          : u.disabled
            ? "ระงับบัญชี"
            : !grant
              ? "ไม่มีสิทธิ์"
              : p.type !== "cloud"
                ? "เข้าใช้งานได้"
                : grant.r === "lv"
                  ? "ดูอย่างเดียว"
                  : grant.r.length + " สิทธิ์";
      return `<tr data-user="${u.id}" class="${userID === u.id ? "focused" : ""}"><td><button class="titleLink" data-do="user" data-id="${u.id}"><span class="spot">${I("user-round")}</span>${clip(u.name)}</button></td><td>${text}</td><td>${u.disabled ? dot("ระงับ") : dot("เปิดใช้งาน", "on")}</td><td>${square("editUser", "pencil", "แก้ไขผู้ใช้", u.id)}</td></tr>`;
    })
    .join(
      "",
    )}</tbody></table></div><div class="desk-table-end">${rows.length} บัญชี</div>`;
  }
  function userDetails() {
    const u = cfg.users.find((v) => v.id === userID);
    if (!u) return network();
    const p = byId(accessPort),
      g = u.grants[accessPort];
    return `<section class="sheet paper detailPane">${panelTitle("สิทธิ์ของบัญชี", square("editUser", "pencil", "แก้ไขผู้ใช้", u.id))}
  <div class="focusSummary"><span class="spot">${I("user-round")}</span><div>${clip(u.name)}<small>${u.disabled ? "บัญชีถูกระงับ" : "เปิดใช้งาน"}</small></div></div>
  ${p ? property("บริการ", p.name + " · " + p.port) : ""}
  ${
    p?.type === "cloud" && g
      ? property("โฟลเดอร์ย่อย", g.path || "โฟลเดอร์หลัก") +
        `<div class="permissionGrid">${Object.entries(rights)
          .map(
            ([key, value]) =>
              `<span class="${g.r.includes(key) && !u.disabled ? "yes" : ""}">${I(g.r.includes(key) && !u.disabled ? "check" : "x")}${value}</span>`,
          )
          .join("")}</div>`
      : `<p class="noGrant">${!p ? "สร้างพอร์ตเพื่อกำหนดสิทธิ์" : !p.auth ? "พอร์ตนี้ไม่บังคับเข้าสู่ระบบ" : g && !u.disabled ? "เข้าใช้งานเว็บได้" : "ไม่มีสิทธิ์เข้าถึงพอร์ตนี้"}</p>`
  }
  ${trigger("editUser", "pencil", "แก้ไขสิทธิ์", "inkBtn", u.id)}</section>`;
  }
  function accounts() {
    if (!byId(accessPort))
      accessPort =
        (cfg.ports.find((p) => run[p.id]?.loginIssue) || cfg.ports[0])?.id ||
        "";
    const select = cfg.ports.length
      ? menu(
          "accessPort",
          "ตรวจสิทธิ์ตามพอร์ต",
          cfg.ports.map((p) => [p.id, p.name + " · " + p.port]),
          accessPort,
        )
      : "";
    return (
      toolbar(
        "ผู้ใช้และสิทธิ์",
        trigger("newUser", "user-plus", "เพิ่มผู้ใช้", "primary"),
      ) +
      `<div class="split"><section class="sheet records">${panelTitle("ตรวจสิทธิ์เข้าถึง", select)}<div id="accessIssue" role="status" hidden></div>${filterBar(true)}<div id="rows">${userRows()}</div></section><div id="insight">${userDetails()}</div></div>`
    );
  }
  function preferences() {
    return (
      toolbar(
        "ตั้งค่า",
        trigger("refresh", "refresh-cw", "ตรวจเครือข่ายใหม่", "light"),
      ) +
      `<div class="split"><div class="sidelist"><section class="sheet paper settingsBox">
  ${panelTitle("หน้าต่างและเซิร์ฟเวอร์")}
  ${sw("reduce", "ลดการเคลื่อนไหว", document.documentElement.hasAttribute("data-still"), "ลดเอฟเฟกต์การเปิดหน้าต่างและเปลี่ยนมุมมอง")}
  ${property("แพลตฟอร์ม", system + " x64 · Kinoko Desktop 1.5.0")}
  ${property("Cloudflare Tunnel", hasTunnel ? "ติดตั้งแล้ว" : "ต้องติดตั้ง cloudflared เพิ่ม")}
  <div class="actionsLine">${trigger("stop", "circle-stop", "หยุดทุกพอร์ต", "light")}${trigger("exit", "log-out", "หยุดทุกพอร์ตและออกจากโปรแกรม", "desktopExit")} </div></section>
  ${activity(true)}</div><div class="sidelist">${network()}<section class="sheet paper guide">
  <div class="miniArt"></div><h2>เริ่มต้นใช้งาน</h2><ol><li>สร้างพอร์ตแล้วเลือกโฟลเดอร์</li><li>เพิ่มผู้ใช้และกำหนดสิทธิ์รายพอร์ต</li><li>เริ่มโปรไฟล์แล้วคัดลอกลิงก์แชร์</li></ol>
  ${trigger("licenses", "book-open", "ใบอนุญาต", "quiet")}</section></div></div>`
    );
  }

  function plot() {
    const canvas = $("bandChart");
    if (!canvas) return;
    const { width: w, height: h } = canvas.getBoundingClientRect();
    if (!w || !h) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    const top = Math.max(1, ...ticks.flat()),
      latest = ticks.at(-1) || [0, 0];
    $("rateUp").textContent = bytes(latest[0]) + "/s";
    $("rateDown").textContent = bytes(latest[1]) + "/s";
    ctx.strokeStyle = "#ffffff20";
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    for (let y = 0; y < 4; y++) {
      ctx.beginPath();
      ctx.moveTo(0, 4 + (y * (h - 9)) / 3);
      ctx.lineTo(w, 4 + (y * (h - 9)) / 3);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const [k, color] of [
      [1, "#f5f4eb"],
      [0, "#ff7459"],
    ]) {
      const y = h - 5 - k * 3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let i = 0; i < ticks.length; i++)
        ctx.lineTo(
          w - ((ticks.length - 1 - i) * w) / 30,
          y - (ticks[i][k] * (h - 15)) / top,
        );
      ctx.lineTo(w, y - (latest[k] * (h - 15)) / top);
      ctx.lineWidth = 2;
      ctx.strokeStyle = color;
      ctx.stroke();
      const gradient = ctx.createLinearGradient(0, 0, 0, h);
      gradient.addColorStop(0, color + "50");
      gradient.addColorStop(1, color + "00");
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();
    }
  }
  const clearFilter = () => {
    query = "";
    filter = "all";
    order = "default";
  };
  function redrawList() {
    if (!$("rows")) return;
    $("rows").innerHTML = page === 1 ? portTable(true) : userRows();
    $("insight").innerHTML = page === 1 ? portDetails() : userDetails();
    paintPending();
    metrics();
  }
  function revealDetails() {
    if (window.matchMedia("(max-width:860px)").matches)
      $("insight")?.scrollIntoView({ block: "start" });
  }
  function selectPort(id) {
    const p = byId(id);
    if (!p) return;
    chosen = id;
    profile = p.profile;
    if (page === 1) redrawList();
    else go(1);
    revealDetails();
  }
  function showAccount(id) {
    userID = id;
    if (page === 2) redrawList();
    else go(2);
    revealDetails();
  }
  function execute(op, id) {
    switch (op) {
      case "tab":
        return go(Number(id));
      case "logs":
        return showLog();
      case "network":
        return inspectNet();
      case "palette":
        return palette();
      case "profileEdit":
        return editProfile(true);
      case "profileAdd":
        return editProfile(false);
      case "power":
        return action(
          ports().some((p) => run[p.id]) ? "groupOff" : "groupOn",
          profile,
        );
      case "addPort":
        return editPort();
      case "newUser":
        return editUser();
      case "edit":
        return editPort(id);
      case "editUser":
        return editUser(id);
      case "port":
        return selectPort(id);
      case "user":
        return showAccount(id);
      case "access":
        accessPort = id;
        userID = cfg.users.find((u) => u.grants[id])?.id || "";
        go(2);
        if (!cfg.users.length) editUser();
        return;
      case "url": {
        const url = netLink(byId(id));
        if (url) copyLink(url);
        return;
      }
      case "ip":
        return copyLink(id);
      case "sort":
        order =
          id === "name"
            ? order === "name"
              ? "default"
              : "name"
            : order === "asc"
              ? "desc"
              : order === "desc"
                ? "default"
                : "asc";
        return redrawList();
      case "reset":
        clearFilter();
        return draw();
      case "refresh":
        return poll().then((updated) => {
          if (updated && page === 3) {
            draw();
            toast("อัปเดตเครือข่ายแล้ว");
          }
        });
      case "stop":
        return stopAll();
      case "exit":
        return quit();
      case "licenses":
        return license();
    }
  }
  function palette() {
    const entries = [
      ...tabs.map(([ic, label], i) => ["tab", i, ic, label, "หน้าหลัก"]),
      ["addPort", "", "plus", "เพิ่มพอร์ต", "คำสั่ง"],
      ["newUser", "", "user-plus", "เพิ่มผู้ใช้", "คำสั่ง"],
      ["network", "", "radio", "ดู IP และ Tailscale", "เครือข่าย"],
      ["logs", "", "logs", "บันทึกการทำงาน", "เซิร์ฟเวอร์"],
      ...cfg.ports.map((p) => [
        "port",
        p.id,
        symbols[p.type],
        p.name,
        types[p.type] + " · " + p.port,
      ]),
      ...cfg.users.map((u) => [
        "user",
        u.id,
        "user-round",
        u.name,
        "บัญชีผู้ใช้",
      ]),
    ];
    dialog(
      "ค้นหาและเรียกคำสั่ง",
      `<div class="quicksearch">${I("search")}<input id="commandTerm" aria-label="ค้นหาคำสั่ง" placeholder="ชื่อบริการ เลขพอร์ต ผู้ใช้ หรือคำสั่ง" autocomplete="off"></div>
   <div id="commands"></div><small>↑ ↓ เลือก &nbsp; · &nbsp; Enter เปิด &nbsp; · &nbsp; Esc ปิด</small>`,
    );
    const input = $("commandTerm"),
      results = $("commands");
    let selection = 0,
      shown = [];
    function highlight() {
      Array.from(results.children).forEach((b, i) =>
        b.classList.toggle("picked", i === selection),
      );
      results.children[selection]?.scrollIntoView({ block: "nearest" });
    }
    function render() {
      const q = input.value.trim().toLowerCase();
      shown = entries.filter((a) =>
        (a[3] + " " + a[4]).toLowerCase().includes(q),
      );
      selection = 0;
      results.innerHTML =
        shown
          .map(
            (a, i) =>
              `<button data-index="${i}">${I(a[2])}${clip(a[3])}<small>${esc(a[4])}</small></button>`,
          )
          .join("") || "<p>ไม่พบรายการ</p>";
      highlight();
    }
    function launch(i) {
      if (!shown[i]) return;
      const [op, id] = shown[i];
      box.close();
      if (op === "user" || op === "port") {
        clearFilter();
        if (op === "port") {
          chosen = id;
          profile = byId(id).profile;
          page = 1;
        } else {
          userID = id;
          page = 2;
        }
        draw();
        window.scrollTo(0, 0);
        app.querySelector("tr.focused")?.scrollIntoView({ block: "nearest" });
      } else execute(op, id);
    }
    input.oninput = render;
    input.onkeydown = (e) => {
      if (e.isComposing) return;
      if (e.key === "Enter") {
        e.preventDefault();
        launch(selection);
        return;
      }
      if (!shown.length || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault();
      selection =
        (selection + (e.key === "ArrowDown" ? 1 : -1) + shown.length) %
        shown.length;
      highlight();
    };
    results.onclick = (e) => {
      const b = e.target.closest("button");
      if (b) launch(+b.dataset.index);
    };
    render();
    input.focus();
  }
  app.addEventListener("click", (event) => {
    const b = event.target.closest("[data-do]");
    if (b) {
      execute(b.dataset.do, b.dataset.id);
      return;
    }
    if (event.target.closest("button,input,label,select,a")) return;
    const row = event.target.closest("tr");
    if (row?.dataset.service) selectPort(row.dataset.service);
    if (row?.dataset.user) showAccount(row.dataset.user);
  });
  app.addEventListener("input", (event) => {
    if (event.target.id === "listQuery") {
      query = event.target.value;
      redrawList();
    }
  });
  app.addEventListener("change", (event) => {
    const x = event.target;
    if (x.dataset.port) {
      action(x.checked ? "portOn" : "portOff", x.dataset.port);
      return;
    }
    switch (x.id) {
      case "statusFilter":
        filter = x.value;
        redrawList();
        break;
      case "activeProfile":
        profile = x.value;
        chosen = "";
        clearFilter();
        draw();
        break;
      case "accessPort":
        accessPort = x.value;
        redrawList();
        break;
      case "reduce":
        Motion.prefer(x.checked, true);
        break;
    }
  });
  document.addEventListener("keydown", (e) => {
    if (!app.querySelector("#workspace") || e.repeat) return;
    if (
      (e.ctrlKey || e.metaKey) &&
      e.code === "KeyK" &&
      !e.altKey &&
      !document.querySelector("dialog[open]")
    ) {
      e.preventDefault();
      palette();
    }
  });
  go = function (dest) {
    if (dest !== page) clearFilter();
    page = dest;
    draw();
    window.scrollTo(0, 0);
  };
  const pendingOriginal = paintPending;
  paintPending = function () {
    pendingOriginal();
    app.querySelectorAll('[data-do="power"],[data-do="stop"]').forEach((b) => {
      b.disabled = !!pending;
    });
  };
  metrics = function () {
    if ($("liveTime")) {
      const active = Object.values(run),
        sec = Math.max(0, ...active.map((s) => s.since));
      $("liveUsers").textContent = total(active, (s) => s.users);
      $("liveTime").textContent = [
        Math.floor(sec / 3600),
        Math.floor(sec / 60) % 60,
        Math.floor(sec % 60),
      ]
        .map((x) => String(x).padStart(2, "0"))
        .join(":");
      plot();
    }
    if ($("eventList")) {
      const list = $("eventList"),
        rows = state.logs.slice(0, list.dataset.full === "true" ? 60 : 4);
      const events =
        rows
          .map((s) => {
            const i = s.indexOf(" · ");
            return `<div><time>${i > 0 ? esc(s.slice(0, i)) : ""}</time><span>${esc(i > 0 ? s.slice(i + 3) : s)}</span></div>`;
          })
          .join("") || "<p>ยังไม่มีกิจกรรมในรอบนี้</p>";
      if (
        list.dataset.first !== (rows[0] || "") ||
        list.dataset.size !== String(rows.length)
      ) {
        list.innerHTML = events;
        list.dataset.first = rows[0] || "";
        list.dataset.size = rows.length;
      }
    }
    if (page === 2 && $("accessIssue")) {
      const problem = run[accessPort]?.loginIssue || "";
      $("accessIssue").hidden = !problem;
      $("accessIssue").textContent = problem
        ? "เข้าสู่ระบบครั้งล่าสุดไม่สำเร็จ · " + problem
        : "";
    }
    document
      .querySelectorAll("[data-sessions]")
      .forEach(
        (cell) => (cell.textContent = run[cell.dataset.sessions]?.users ?? "—"),
      );
  };
  draw = function () {
    if (!$("workspace")) app.innerHTML = mast();
    const focus = document.activeElement,
      position = focus?.id === "listQuery" ? focus.selectionStart : null;
    const switched = lastTab !== page;
    lastTab = page;
    app.dataset.page = page;
    Array.from($("rail").children).forEach((item, i) =>
      i === page
        ? item.setAttribute("aria-current", "page")
        : item.removeAttribute("aria-current"),
    );
    const warning = state.logs[0]?.includes("⚠")
      ? `<div role="alert" class="desk-alert">${esc(state.logs[0])}</div>`
      : "";
    $("workspace").innerHTML =
      warning + [overview, services, accounts, preferences][page]();
    $("footState").innerHTML = Object.keys(run).length
      ? trigger("stop", "circle-stop", "หยุดทุกพอร์ต", "quiet")
      : "ควบคุมจากเครื่องนี้";
    paintPending();
    metrics();
    if (switched) Motion.reveal($("workspace"));
    if (!switched && position != null && $("listQuery")) {
      $("listQuery").focus({ preventScroll: true });
      $("listQuery").setSelectionRange(position, position);
    }
  };
  window.addEventListener("resize", () => {
    if (page === 0) plot();
  });
}
