"use strict";
const $ = (s) => document.getElementById(s),
  I = icon,
  box = $("box"),
  app = $("app");
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const url = (op, params = {}) =>
  "/_k/" +
  op +
  "?" +
  new URLSearchParams(params).toString().replace(/\+/g, "%20");
const join = (a, b) => (a ? a + "/" + b : b);
let me,
  files = [],
  p = "",
  chosen = new Set(),
  view = "all",
  list = false,
  clip = null,
  timer,
  busy = false;
function bytes(n) {
  if (n < 0) return "—";
  let i = 0;
  while (n >= 1024 && i < 4) {
    n /= 1024;
    i++;
  }
  return n.toFixed(i ? 1 : 0) + " " + ["B", "KB", "MB", "GB", "TB"][i];
}
function toast(m) {
  clearTimeout(timer);
  $("toast").textContent = m;
  timer = setTimeout(() => ($("toast").textContent = ""), 4500);
}
const has = (s) => [...s].every((x) => me.rights.includes(x));
async function call(op, params, body) {
  let r = await fetch(
    url(op, params),
    body == null ? {} : { method: "POST", headers: { "X-Kinoko": "1" }, body },
  );
  if (r.status === 401) location.replace("/");
  if (!r.ok) throw Error(await r.text());
  return body == null ? r.json() : r.text();
}
function b(a, ic, t = "", style = "") {
  const label =
    t ||
    {
      close: "ปิด",
      expand: "ขยายตัวอย่าง",
      previous: "ไฟล์ก่อนหน้า",
      next: "ไฟล์ถัดไป",
      collapse: "กลับไปดูด้านข้าง",
      logout: "ออกจากระบบ",
      layout: "เปลี่ยนมุมมอง",
      root: "กลับโฟลเดอร์หลัก",
      cancel: "ยกเลิก",
    }[a] ||
    a;
  return `<button data-act="${a}" aria-label="${esc(label)}" title="${esc(label)}" class="${style}">${I(ic)}${esc(t)}</button>`;
}
const kind = (f) =>
  f.d
    ? "folder"
    : /\.apk$/i.test(f.n)
      ? "apk"
      : f.t.startsWith("image/")
        ? "image"
        : f.t.startsWith("video/")
          ? "video"
          : f.t.startsWith("audio/")
            ? "audio-lines"
            : "file";
const preview = (f) =>
  has("v") &&
  /^(image\/(png|jpeg|webp|gif|avif|bmp|heif|heic)|video\/(mp4|quicktime|webm|x-matroska|3gpp|x-msvideo)|audio\/(mpeg|wav|ogg|flac|mp4))$/.test(
    f.t,
  );
async function init() {
  me = await call("me");
  app.innerHTML = `<header class="between top"><div class="brand">${I("kinoko")}<span>Kinoko Cloud</span></div><div class="row grow" style="justify-content:flex-end"><span class="avatar wideOnly">${I("user-round")}</span><b class="clip">${esc(me.user)}</b>${b("logout", "log-out", "", "square plain")}</div></header>
 <div class="shell">
 <aside><span class="wideOnly railTitle">คลังไฟล์</span><div class="toolset">${has("u") ? b("upload", "upload", "อัปโหลด", "gold") : ""}${has("c") ? b("mkdir", "folder-plus", "สร้างโฟลเดอร์") : ""}${has("u") ? b("new", "file-plus", "สร้างไฟล์") : ""}</div>
 ${has("l") ? `<div class="filters">${b("all", "hard-drive", "ไฟล์ของฉัน", "plain") + b("image", "image", "รูปภาพ", "plain") + b("video", "video", "วิดีโอ", "plain") + b("apk", "package", "แอป APK", "plain") + (has("x") ? b("trash", "trash-2", "ถังขยะ", "plain") : "")}</div>` : ""}<div class="railFoot wideOnly" aria-hidden="true"><div class="inkPortrait"></div></div></aside>
 <section class="stack library">
 <div class="hero"><div class="stack tight"><span class="issue">${esc(me.name)}</span><h1 id="head">ไฟล์ของฉัน</h1><small id="count"></small></div></div>
 <input id="pick" type="file" multiple hidden><div id="progress" class="panel" hidden></div>
 ${has("l") ? `<div class="row browserbar"><div class="row wrap grow" id="crumbs"></div><div class="search row">${I("search")}<input class="grow" id="query" type="search" placeholder="ค้นหาไฟล์"></div><select id="sort" aria-label="จัดเรียง"><option value="name">ชื่อไฟล์</option><option value="date">ใหม่ล่าสุด</option><option value="size">ขนาด</option></select>${b("layout", "list", "", "square")}</div>` : '<p class="panel">บัญชีนี้ไม่มีสิทธิ์ดูรายชื่อไฟล์ เมนูด้านบนแสดงสิ่งที่ทำได้</p>'}
 <div id="actions" class="row wrap actions tight"></div><div id="shelf"></div><div id="gallery"></div><div hidden id="emptyResults" class="panel center">${I("search")} ไม่พบรายการ</div></section></div>`;
  const toolbar = app.querySelector(".toolset"),
    aside = app.querySelector("aside");
  function arrange() {
    if (wide.matches) app.querySelector(".hero").append(toolbar);
    else
      aside.insertBefore(
        toolbar,
        aside.querySelector(".filters") || aside.lastElementChild,
      );
  }
  wide.addEventListener("change", arrange);
  arrange();
  if (has("l")) {
    $("query").oninput = () => {
      dismissPreview();
      chosen.clear();
      render();
    };
    $("sort").onchange = () => {
      dismissPreview();
      render();
    };
  }
  $("pick").onchange = (e) => upload([...e.target.files]);
  await reload();
}
let serial = 0,
  loadedPath = null,
  fetching = false;
const locationKey = () => (view === "trash" ? "trash:" : "files:") + p;
function revealFiles(dir = 0) {
  // Avoid compositing a single layer the size of a large directory.
  if (files.length < 40) {
    Motion.reveal($("gallery"), dir);
    Motion.reveal($("shelf"), dir);
  }
  Motion.reveal($("head"), dir);
}
async function reload(direction = 0) {
  dismissPreview();
  chosen.clear();
  const request = ++serial,
    target = locationKey();
  if (has("l")) {
    fetching = true;
    const library = app.querySelector(".library");
    library.setAttribute("aria-busy", "true");
    for (const id of ["shelf", "gallery", "actions"]) $(id).inert = true;
    try {
      const result = await call(view === "trash" ? "trash" : "list", { p });
      if (request !== serial) return;
      files = result;
      loadedPath = target;
      $("query").value = "";
    } catch (err) {
      if (request !== serial) return;
      files = [];
      loadedPath = null;
      render();
      throw err;
    } finally {
      if (request === serial) {
        fetching = false;
        library.removeAttribute("aria-busy");
        for (const id of ["shelf", "gallery", "actions"]) $(id).inert = false;
      }
    }
  }
  render();
  revealFiles(direction);
}
// A complete, already rendered directory can be filtered in place without
// requesting replacement covers or losing thumbnails on short tab changes.
let displayedFiles, displayedSort;
function render() {
  let trash = view === "trash",
    q = ($("query")?.value || "").toLocaleLowerCase(),
    sort = $("sort")?.value;
  let shown = files.filter(
    (f) =>
      (["all", "trash"].includes(view) || kind(f) === view || f.d) &&
      f.n.toLocaleLowerCase().includes(q),
  );
  shown.sort(
    (a, b) =>
      b.d - a.d ||
      (sort === "date"
        ? b.m - a.m
        : sort === "size"
          ? b.s - a.s
          : a.n.localeCompare(b.n, "th", { numeric: true })),
  );
  $("head").textContent = {
    all: "ไฟล์ของฉัน",
    image: "รูปภาพ",
    video: "วิดีโอ",
    apk: "แอป APK",
    trash: "ถังขยะ",
  }[view];
  $("count").textContent = has("l") ? shown.length + " รายการ" : "";
  document.querySelectorAll("aside button").forEach((el) => {
    el.classList.toggle("on", el.dataset.act === view);
    if (el.closest(".filters"))
      el.setAttribute("aria-pressed", String(el.dataset.act === view));
    el.hidden = trash && ["upload", "mkdir", "new"].includes(el.dataset.act);
  });
  if ($("crumbs"))
    $("crumbs").innerHTML = trash
      ? "<small>กู้คืนไปยังโฟลเดอร์หลักของบัญชี หรือเลือกลบถาวร</small>"
      : b("root", "house", "", "square plain") +
        (p
          ? p
              .split("/")
              .map((n, i) => b("jump" + i, "chevron-right", n, "mint plain"))
              .join("")
          : "<b>โฟลเดอร์หลัก</b>");
  let folders = shown.filter((f) => f.d),
    docs = shown.filter((f) => !f.d);
  orderedFiles = docs;
  const indexes = new Map(files.map((f, i) => [f, i]));
  if (displayedFiles === files && displayedSort === sort && files.length) {
    const visible = new Set(shown.map((f) => indexes.get(f)));
    for (const [container, count] of [
      [$("shelf"), folders.length],
      [$("gallery"), docs.length],
    ]) {
      container.hidden = !count;
      const badge = container.querySelector(".collection span");
      if (badge) badge.textContent = count;
      for (const input of container.querySelectorAll("input[data-id]")) {
        const index = +input.dataset.id,
          item = input.parentElement;
        const selected = chosen.has(index);
        input.checked = selected;
        item.classList.toggle("selected", selected);
        item.hidden = !visible.has(index);
      }
    }
    $("emptyResults").hidden = shown.length > 0;
    controls();
    return;
  }
  displayedFiles =
    shown.length === files.length && files.length <= 250 ? files : null;
  displayedSort = sort;
  $("gallery").hidden = $("shelf").hidden = false;
  $("emptyResults").hidden = !!shown.length || !has("l");
  const heading = (t, n) =>
    `<div class="collection"><h2>${t}</h2><span>${n}</span><i></i></div>`;
  function tile(f) {
    const i = indexes.get(f),
      k = kind(f),
      label = f.n.includes(".")
        ? f.n.split(".").pop().toUpperCase().slice(0, 7)
        : "FILE";
    let image =
      has("lv") &&
      !trash &&
      (k === "apk" || (preview(f) && ["video", "image"].includes(k)));
    let fallback = I(k === "apk" ? "package" : k);
    let art = image
      ? `<img class="cover" alt="" data-file="${i}" loading="lazy" decoding="async" src="${esc(cover(f))}">`
      : "";
    let badge = !f.d ? `<span class="ext">${esc(label)}</span>` : "";
    let play =
      k === "video" && image ? `<span class="play">${I("play")}</span>` : "";
    return `<div class="tile ${k} ${chosen.has(i) ? "selected" : ""}"><input type="checkbox" data-id="${i}" aria-label="เลือก ${esc(f.n)}" ${chosen.has(i) ? "checked" : ""}><button class="file" data-act="open${i}"><span class="thumb">${fallback}${art}${play}${badge}</span><span class="label"><b class="clip" title="${esc(f.n)}">${esc(f.n)}</b>${f.d ? "" : `<small>${bytes(f.s)}</small>`}</span>${f.d ? I("chevron-right") : ""}</button></div>`;
  }
  $("shelf").innerHTML = folders.length
    ? heading("โฟลเดอร์", folders.length) +
      `<div class="shelves">${folders.map(tile).join("")}</div>`
    : "";
  $("gallery").innerHTML = docs.length
    ? heading("ไฟล์", docs.length) +
      `<div id="tiles" class="tiles ${list ? "list" : ""}">${docs.map(tile).join("")}</div>`
    : "";
  controls();
}
function cover(f) {
  return url("cover", { p: join(p, f.n), m: f.m, s: f.s });
}
app.addEventListener(
  "error",
  (e) => {
    let img = e.target;
    if (!img.matches?.("img.cover")) return;
    const f = files[Number(img.dataset.file)];
    if (!f || !img.isConnected) return;
    const k = kind(f),
      u = url("view", { p: join(p, f.n) });
    if (
      !img.dataset.retry &&
      k === "image" &&
      f.s >= 0 &&
      f.s < 12 * 1024 * 1024
    ) {
      img.dataset.retry = 1;
      img.src = u;
      return;
    }
    if (k === "video") {
      const v = document.createElement("video");
      v.muted = true;
      v.preload = "metadata";
      v.playsInline = true;
      v.setAttribute("aria-hidden", "true");
      v.onerror = () => v.remove();
      v.onloadedmetadata = () => {
        if (isFinite(v.duration)) v.currentTime = Math.min(1, v.duration * 0.1);
      };
      img.replaceWith(v);
      v.src = u + "#t=0.2";
      return;
    }
    img.remove();
  },
  true,
);
function controls() {
  let n = chosen.size,
    one = n === 1,
    first = files[[...chosen][0]],
    trash = view === "trash",
    a = "";
  if (n)
    a =
      b("clear", "x", String(n), "plain") +
      (trash
        ? (has("xu") ? b("restore", "rotate-ccw", "กู้คืน") : "") +
          b("purge", "trash-2", "ลบถาวร", "red")
        : (one && !first.d && has("d")
            ? b("download", "download", "ดาวน์โหลด")
            : "") +
          (has("ld") ? b("zip", "file-archive", "ZIP") : "") +
          (one && has("r") ? b("rename", "pencil", "เปลี่ยนชื่อ") : "") +
          (has("du") && [...chosen].every((i) => !files[i].d)
            ? b("copy", "copy", "คัดลอก")
            : "") +
          (has("rxu") ? b("move", "scissors", "ตัด") : "") +
          (has("x") ? b("delete", "trash-2", "ลบ", "red") : ""));
  if (clip && !trash)
    a +=
      b("paste", "clipboard", "วาง " + clip.paths.length, "mint") +
      b("cancel", "x", "", "plain");
  $("actions").innerHTML = a;
  $("actions").hidden = !a;
}
const wide = matchMedia(
  "(min-width:760px), (min-width:620px) and (orientation:landscape)",
);
const dockable = matchMedia("(min-width:960px)");
let orderedFiles = [],
  currentFile = null,
  expanded = false;
function markPreview() {
  app.querySelector(".file[aria-current]")?.removeAttribute("aria-current");
  if (currentFile)
    app
      .querySelector(`.file[data-act="open${files.indexOf(currentFile)}"]`)
      ?.setAttribute("aria-current", "true");
}
function dismissPreview() {
  currentFile = null;
  markPreview();
  expanded = false;
  document.body.classList.remove("inspecting");
  if (box.open) box.close();
}
function positionPreview(full) {
  if (!currentFile) return;
  const dock = dockable.matches && !full;
  expanded = full;
  if (box.open && box.classList.contains("docked") !== dock) box.close();
  document.body.classList.toggle("inspecting", dock);
  box.classList.toggle("docked", dock);
  if (!box.open) {
    if (dock) box.show();
    else Motion.opened();
  }
  box.scrollTop = 0;
}
dockable.addEventListener("change", () => {
  if (currentFile && box.open) positionPreview(expanded);
});
box.addEventListener("close", () => {
  if (!box.open) dismissPreview();
});
function movePreview(step) {
  let i = orderedFiles.indexOf(currentFile);
  if (i === -1 || orderedFiles.length < 2) return;
  show(orderedFiles[(i + orderedFiles.length + step) % orderedFiles.length]);
}
document.addEventListener("keydown", (e) => {
  if (!box.open || !currentFile || e.defaultPrevented) return;
  if (e.key === "Escape") {
    e.preventDefault();
    return dismissPreview();
  }
  if (
    e.target.closest("input,select,textarea,video,audio") ||
    e.metaKey ||
    e.altKey ||
    e.ctrlKey
  )
    return;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();
    movePreview(e.key === "ArrowLeft" ? -1 : 1);
  }
});
function show(f) {
  const already = box.open;
  if (!already) expanded = false;
  currentFile = f;
  markPreview();
  let target = join(p, f.n),
    u = esc(url("view", { p: target })),
    tag = kind(f) === "audio-lines" ? "audio" : "video";
  box.classList.add("media");
  box.setAttribute("aria-label", "ตัวอย่าง " + f.n);
  const poster = esc(cover(f));
  const stamp =
    f.m > 0
      ? new Date(f.m).toLocaleDateString("th-TH", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "";
  const sequence =
    orderedFiles.length > 1
      ? `<div class="previewNav between wideOnly">${b("previous", "chevron-left", "", "square")}<span>${orderedFiles.indexOf(f) + 1} / ${orderedFiles.length}</span>${b("next", "chevron-right", "", "square")}</div>`
      : "";
  box.innerHTML = `<div class="stack"><div class="between previewHead"><b class="clip" title="${esc(f.n)}">${esc(f.n)}</b><div class="row tight">${b("expand", "expand", "", "square plain") + b("collapse", "columns-2", "", "square plain") + b("close", "x", "", "square plain")}</div></div>
 ${kind(f) === "apk" && has("lv") ? `<div class="appicon"><img src="${poster}" alt="ไม่พบไอคอน APK"><b>Android APK · ${bytes(f.s)}</b></div>` : preview(f) ? (kind(f) === "image" ? `<img src="${u}" alt="">` : `<${tag} ${tag === "video" ? `poster="${poster}"` : ""} controls controlslist="nodownload" playsinline autoplay src="${u}"></${tag}>`) : "<small>ไม่มีตัวอย่างที่แสดงได้</small>"}
 ${sequence}
 <div class="wideOnly fileFacts"><div><small>ขนาดไฟล์</small><b>${bytes(f.s)}</b></div>${stamp ? `<div><small>แก้ไขล่าสุด</small><b>${esc(stamp)}</b></div>` : ""}</div>
 ${has("d") ? `<a class="btn gold" style="padding:12px" href="${esc(url("download", { p: target }))}">ดาวน์โหลด</a>` : ""}</div>`;
  positionPreview(expanded);
  if (already) Motion.reveal(box.firstElementChild);
}
async function upload(items) {
  if (!items.length || busy) return;
  busy = true;
  let done = 0,
    progress = $("progress");
  const total = items.reduce((n, f) => n + f.size, 0);
  let sent = 0;
  progress.innerHTML = `<b role="status"></b><div class="meter" role="progressbar" aria-label="การอัปโหลด" aria-valuemin="0" aria-valuemax="100"><div style="transform:scaleX(0)"></div></div><small></small>`;
  const meter = progress.querySelector(".meter");
  const updateProgress = (f, part) => {
    const pct = Math.floor(
      100 * (total ? (sent + part) / total : done / items.length),
    );
    progress.firstElementChild.textContent = "กำลังส่ง " + f.name;
    meter.firstElementChild.style.transform = "scaleX(" + pct / 100 + ")";
    meter.setAttribute("aria-valuenow", pct);
    progress.lastElementChild.textContent = `${done + 1} / ${items.length} ไฟล์ · ${pct}%`;
  };
  progress.hidden = false;
  try {
    for (let f of items) {
      updateProgress(f, 0);
      if (f.size > 8388608) {
        let ref = await call("begin", { p, name: f.name, size: f.size }, "");
        try {
          for (let offset = 0; offset < f.size; offset += 8388608) {
            let part = f.slice(offset, offset + 8388608);
            await call("part", { ref, offset, bytes: part.size }, part);
            updateProgress(f, offset + part.size);
          }
        } catch (e) {
          try {
            await call("abort", { ref }, "");
          } catch (_) {}
          throw e;
        }
      } else {
        await call("upload", { p, name: f.name }, f);
      }
      sent += f.size;
      done++;
    }
    toast("อัปโหลดแล้ว " + done + " ไฟล์");
  } catch (e) {
    toast(e.message);
  } finally {
    busy = false;
    $("pick").value = "";
    progress.hidden = true;
    reload().catch((e) => toast(e.message));
  }
}
document.addEventListener("change", (e) => {
  if (e.target.dataset.id != null) {
    let i = +e.target.dataset.id;
    e.target.checked ? chosen.add(i) : chosen.delete(i);
    e.target.parentElement.classList.toggle("selected", e.target.checked);
    controls();
  }
});
async function act(a) {
  if (a === "close") return dismissPreview();
  if (a === "expand" || a === "collapse")
    return positionPreview(a === "expand");
  if (a === "next" || a === "previous")
    return movePreview(a === "next" ? 1 : -1);
  if (busy) return toast("รออัปโหลดให้เสร็จก่อน");
  const filters = ["all", "image", "video", "apk", "trash"];
  if (fetching && a !== "logout" && !filters.includes(a)) return;
  let names = [...chosen].map((i) => files[i].n),
    paths = names.map((n) => join(p, n)),
    name;
  if (a === "logout") {
    await call("logout", {}, "");
    return location.replace("/");
  }
  if (a === "upload") return $("pick").click();
  if (a === "layout") {
    list = !list;
    document.querySelector("[data-act=layout]").innerHTML = I(
      list ? "layout-grid" : "list",
    );
    $("tiles")?.classList.toggle("list", list);
    if (files.length < 40) Motion.reveal($("gallery"));
    return;
  }
  if (a === "clear") {
    dismissPreview();
    chosen.clear();
    return render();
  }
  if (a === "cancel") {
    clip = null;
    return controls();
  }
  if (a === "root") {
    p = "";
    return reload(-1);
  }
  if (a.startsWith("jump")) {
    p = p
      .split("/")
      .slice(0, +a.slice(4) + 1)
      .join("/");
    return reload(-1);
  }
  if (filters.includes(a)) {
    dismissPreview();
    const dir = Math.sign(filters.indexOf(a) - filters.indexOf(view));
    view = a;
    p = "";
    // An explicit second tap on the same category still re-reads the folder.
    if (dir && loadedPath === locationKey() && !fetching) {
      chosen.clear();
      $("query").value = "";
      render();
      revealFiles(dir);
      return;
    }
    return reload(dir);
  }
  if (a.startsWith("open")) {
    let i = +a.slice(4),
      f = files[i];
    if (view === "trash")
      return document.querySelector('[data-id="' + i + '"]').click();
    if (!f.d) return show(f);
    p = join(p, f.n);
    return reload(1);
  }
  if (a === "download")
    return (location.href = url("download", { p: paths[0] }));
  if (a === "zip")
    return (location.href = url("zip", { p, files: JSON.stringify(names) }));
  if (a === "copy" || a === "move") {
    clip = { op: a, paths };
    chosen.clear();
    return render();
  }
  if (a === "paste") {
    for (let from of clip.paths) await call(clip.op, { p: from, to: p }, "");
    clip = null;
  }
  if (a === "mkdir" || a === "new" || a === "rename") {
    name = prompt(
      { new: "ชื่อไฟล์ใหม่", mkdir: "ชื่อโฟลเดอร์", rename: "เปลี่ยนชื่อเป็น" }[
        a
      ],
      a === "rename" ? names[0] : "",
    )?.trim();
    if (!name) return;
    let text = a === "new" ? prompt("เนื้อหาไฟล์ข้อความ", "") : "";
    if (text === null) return;
    await call(
      a === "new" ? "upload" : a,
      { p: a === "rename" ? paths[0] : p, name },
      text,
    );
  }
  if (["delete", "purge", "restore"].includes(a)) {
    if (
      !confirm(
        {
          delete: "ย้ายไปถังขยะ",
          restore: "กู้คืนไปยังโฟลเดอร์หลัก",
          purge: "ลบถาวร รวมเนื้อหาข้างในทั้งหมด",
        }[a] +
          " จำนวน " +
          names.length +
          " รายการ?",
      )
    )
      return;
    for (let n of names) await call(a, { p: join(p, n), name: n }, "");
  }
  await reload();
}
document.addEventListener("click", (e) => {
  let el = e.target.closest("[data-act]");
  if (el)
    act(el.dataset.act).catch((err) => {
      toast(err.message);
      reload().catch(() => {
        p = "";
        reload().catch(() => {});
      });
    });
});
init().catch((e) => toast(e.message));
