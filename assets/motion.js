"use strict";
// Shared by the private control screen, cloud and login. No gesture is intercepted.
const Motion = (() => {
  const root = document.documentElement,
    system = matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => system.matches || root.hasAttribute("data-still");
  function prefer(value, persist = false) {
    root.toggleAttribute("data-still", value);
    if (persist) window.Device?.setReducedMotion?.(value);
  }
  prefer(!!window.Device?.reducedMotion?.());

  const presses = new Map(),
    releases = new WeakMap();
  function release(id, immediate = false) {
    const press = presses.get(id);
    if (!press) return;
    presses.delete(id);
    const { target, start } = press;
    const remove = () => {
      target.classList.remove("pushed");
      releases.delete(target);
    };
    clearTimeout(releases.get(target));
    // Keep even a very short tap visible, without holding up the action itself.
    if (immediate || !target.isConnected || performance.now() - start >= 88)
      remove();
    else
      releases.set(
        target,
        setTimeout(remove, 88 - (performance.now() - start)),
      );
  }
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      const target = e.target.closest("button, .btn, .switch, .routepick");
      if (!target || target.disabled || target.querySelector("input:disabled"))
        return;
      release(e.pointerId, true);
      clearTimeout(releases.get(target));
      presses.set(e.pointerId, { target, start: performance.now() });
      target.classList.add("pushed");
    },
    { passive: true, capture: true },
  );
  const reset = () => {
    for (const id of presses.keys()) release(id, true);
  };
  document.addEventListener("pointerup", (e) => release(e.pointerId), true);
  document.addEventListener(
    "pointercancel",
    (e) => release(e.pointerId, true),
    true,
  );
  document.addEventListener("visibilitychange", reset);
  window.addEventListener("blur", reset);

  // Only animate deliberate view changes. Polling and per-keystroke filtering stay still.
  const deadlines = new WeakMap();
  function reveal(target, direction = 0) {
    if (!target || reduced()) return;
    const previous = deadlines.get(target);
    clearTimeout(previous);
    target.style.setProperty("--direction", String(direction));
    target.dataset.enter = target.dataset.enter === "a" ? "b" : "a";
    deadlines.set(
      target,
      setTimeout(() => {
        delete target.dataset.enter;
        deadlines.delete(target);
      }, 360),
    );
  }

  // Native close restores focus immediately. Keep the last frame just for the CSS exit.
  const dialog = document.getElementById("box");
  let cleanup;
  if (dialog)
    dialog.addEventListener("close", () => {
      if (dialog.open) return;
      dialog.querySelectorAll("video,audio").forEach((el) => el.pause());
      dialog.querySelectorAll("input[type=password]").forEach((el) => {
        el.value = "";
      });
      clearTimeout(cleanup);
      cleanup = setTimeout(
        () => {
          if (!dialog.open) dialog.replaceChildren();
        },
        reduced() ? 0 : 165,
      );
    });
  function opened() {
    clearTimeout(cleanup);
    if (!dialog.open) dialog.showModal();
    else reveal(dialog.firstElementChild);
    dialog.scrollTop = 0;
  }
  return { reveal, opened, prefer, reduced };
})();
