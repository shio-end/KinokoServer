"use strict";
(async () => {
  const el = (id) => document.getElementById(id);
  const token =
    location.hash.slice(1) || sessionStorage.getItem("kinoko-desktop");
  history.replaceState(null, "", "/");
  const opening = el("opening");
  let model,
    revision,
    closed = false,
    busy = false,
    step = 0;
  async function call(op, data = {}) {
    const res = await fetch("/control/" + op, {
      method: "POST",
      credentials: "omit",
      headers: {
        "X-Kinoko-Admin": token || "",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw Error(await res.text());
    return res.json();
  }
  function stop(text) {
    closed = true;
    opening.textContent = text;
    opening.hidden = false;
    for (const d of document.querySelectorAll("dialog[open]")) d.close();
    el("app").replaceChildren();
    sessionStorage.removeItem("kinoko-desktop");
  }
  function script(file) {
    return new Promise((ok, failed) => {
      const s = document.createElement("script");
      s.src = file + ".js";
      s.onload = ok;
      s.onerror = failed;
      document.body.append(s);
    });
  }
  try {
    model = await call("load");
    revision = model.revision;
    sessionStorage.setItem("kinoko-desktop", token);
  } catch (e) {
    return stop(
      "เปิดหน้าควบคุมจากลิงก์ส่วนตัวในหน้าต่าง Kinoko Desktop บนเครื่องนี้",
    );
  }
  const folder = el("chooseFolder"),
    field = el("locationInput"),
    list = el("directory"),
    use = el("useFolder"),
    message = el("folderMessage");
  let selected = "",
    lastPath = "";
  el("dismiss").innerHTML = icon("x");
  el("upDir").innerHTML = icon("chevron-left");
  el("dismiss").onclick = () => folder.close();
  function dirButton(text, path, parent, inside) {
    const b = document.createElement("button");
    b.type = "button";
    if (inside) {
      b.className = "plain";
      b.innerHTML = icon("folder");
    }
    b.append(document.createTextNode(text));
    if (inside) b.insertAdjacentHTML("beforeend", icon("chevron-right"));
    b.onclick = () => loadDir(path);
    parent.append(b);
  }
  async function loadDir(path) {
    const order = ++step;
    message.textContent = "กำลังอ่านโฟลเดอร์…";
    use.disabled = true;
    try {
      const item = await call("folders", { path });
      if (order !== step) return;
      field.value = selected = item.path;
      el("upDir").disabled = item.parent === item.path;
      el("upDir").onclick = () => loadDir(item.parent);
      const shortcuts = el("volumes");
      shortcuts.replaceChildren();
      dirButton("โฟลเดอร์ส่วนตัว", item.home, shortcuts);
      for (const drive of item.drives || []) dirButton(drive, drive, shortcuts);
      list.replaceChildren();
      for (const f of item.folders) dirButton(f.name, f.path, list, true);
      if (!item.folders.length) list.textContent = "ไม่มีโฟลเดอร์ย่อย";
      list.scrollTop = 0;
      use.disabled = !item.allowed;
      message.textContent = item.allowed
        ? "ไฟล์และโฟลเดอร์ย่อยจะเข้าถึงได้ตามสิทธิ์ของบัญชีที่เลือก"
        : "โปรดเลือกโฟลเดอร์ย่อยที่แยกจากการตั้งค่า Kinoko";
    } catch (e) {
      message.textContent = e.message;
      field.value = path;
    }
  }
  field.oninput = () => {
    use.disabled = field.value !== selected;
    if (use.disabled) message.textContent = "กด ไป เพื่อตรวจสอบพาธก่อนเลือก";
  };
  el("place").onsubmit = (e) => {
    e.preventDefault();
    loadDir(field.value);
  };
  use.onclick = () => {
    if (!use.disabled && selected === field.value) {
      lastPath = selected;
      picked(selected, selected);
      folder.close();
    }
  };
  async function poll() {
    if (closed || busy || document.hidden) return;
    const before = revision;
    try {
      const update = await call("status");
      if (closed || busy || before !== revision) return;
      if (update.revision !== revision) {
        if (el("box").open) {
          toast("ข้อมูลเปลี่ยนจากหน้าต่างอื่น กรุณาโหลดหน้าใหม่");
          return;
        }
        return location.reload();
      }
      if (update.status.completed < model.status.completed) return;
      Object.assign(model, update);
      refresh();
    } catch (e) {
      if (!closed)
        toast("ติดต่อ Kinoko Desktop ไม่ได้ โปรดตรวจสอบว่าโปรแกรมยังเปิดอยู่");
    }
  }
  window.Device = {
    load: () => JSON.stringify(model.config),
    status: () => JSON.stringify(model.status),
    networks: () => JSON.stringify(model.network),
    storage: () => model.storage,
    reducedMotion: () => localStorage.getItem("motion") === "less",
    setReducedMotion: (v) =>
      localStorage.setItem("motion", v ? "less" : "normal"),
    folder: () => {
      folder.showModal();
      loadDir(draft?.root || lastPath);
    },
    copy: (t) =>
      navigator.clipboard.writeText(t).catch(() => prompt("คัดลอกที่อยู่", t)),
    browse: (url) => window.open(url, "_blank", "noopener,noreferrer"),
    save: async (data) => {
      if (busy) return;
      busy = true;
      try {
        model = await call("save", { config: JSON.parse(data), revision });
        revision = model.revision;
        saved("");
        refresh();
      } catch (e) {
        saved(e.message);
      } finally {
        busy = false;
      }
    },
    action: async (action, id) => {
      if (busy) throw Error("busy");
      busy = true;
      model.status.busy = true;
      try {
        Object.assign(model, await call("action", { action, id, revision }));
      } catch (e) {
        pending = null;
        toast(e.message);
        model.status.busy = false;
      } finally {
        busy = false;
        await poll();
        refresh();
      }
    },
  };
  for (const f of ["motion", "qrcode", "network", "admin"]) await script(f);
  const drawOriginal = draw,
    editOriginal = editPort;
  editPort = (id) => {
    editOriginal(id);
    if (draft.root) el("folder").textContent = draft.root;
    if (!model.tunnelAvailable) {
      const check = el("tunnel");
      if (!check.checked) check.disabled = true;
      const tip = check.closest("label")?.querySelector("small");
      if (tip)
        tip.textContent =
          "ติดตั้ง cloudflared ใน PATH แล้วเปิด Kinoko ใหม่เพื่อใช้ลิงก์ภายนอก";
    }
  };
  draw = () => {
    drawOriginal();
    const rail = document.querySelector(".railFoot span");
    if (rail)
      rail.textContent =
        (model.os === "windows" ? "WINDOWS" : "LINUX") + " / 1.4.0";
    const heading = document.querySelector(".hero h1");
    if (page === 0 && heading) heading.textContent = "Kinoko Desktop";
    if (page === 3) {
      const panels = document.querySelectorAll("#bodyPane .pad>.panel");
      const about = panels[panels.length - 1];
      if (about) {
        const label = about.querySelector("small");
        if (label)
          label.innerHTML = label.innerHTML.replace(
            "Cloudflared 2026.12.2 · Termux / Apache 2.0",
            "Desktop · " +
              (model.os === "windows" ? "Windows" : "Linux") +
              " x64",
          );
        const quit = document.createElement("button");
        quit.className = "desktopExit red";
        quit.textContent = "หยุดทุกพอร์ตและออกจากโปรแกรม";
        quit.onclick = async () => {
          if (confirm("หยุดการแชร์ทั้งหมดและปิด Kinoko Desktop?")) {
            await call("shutdown");
            stop("ปิด Kinoko Desktop แล้ว ปิดแท็บนี้ได้เลย");
          }
        };
        about.append(quit);
      }
    }
  };
  opening.hidden = true;
  draw();
  setInterval(poll, 2000);
  document.addEventListener("visibilitychange", poll);
})().catch(() => {
  document.getElementById("opening").textContent =
    "เปิด Kinoko Desktop ไม่สำเร็จ กรุณาโหลดหน้าใหม่";
});
