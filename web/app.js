/* ============================================================
   AgentSmith — page behaviour
   Motion (Framer Motion, vanilla) + hand-rolled bits.
   ============================================================ */

import { createScene } from "./scene.js";

const root = document.documentElement;
root.classList.remove("no-js");
root.classList.add("js");

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

/* ───────────── copy to clipboard ───────────── */

const toast = $("#toast");
const toastText = toast ? $(".toast-text", toast) : null;
let toastTimer = 0;

function showToast(message) {
  if (!toast) return;
  if (toastText) toastText.textContent = message;
  toast.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("is-on"), 2200);
}

async function writeClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {
    /* fall through */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText =
      "position:fixed;opacity:0;pointer-events:none;top:0;left:0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch (_) {
    return false;
  }
}

const copyButtons = $$("[data-copy]");
for (const btn of copyButtons) {
  btn.addEventListener("click", async () => {
    const text = btn.getAttribute("data-copy") || "";
    const ok = await writeClipboard(text);
    if (!ok) {
      showToast("Copy failed — select the command manually");
      return;
    }
    btn.classList.add("is-copied");
    const label = $(".copy-label", btn);
    const prevLabel = label ? label.textContent : "";
    if (label) label.textContent = "Copied";
    showToast("Copied · " + text);
    window.setTimeout(() => {
      btn.classList.remove("is-copied");
      if (label) label.textContent = prevLabel || "Copy";
    }, 1700);
  });
}

/* ───────────── nav ───────────── */

const nav = $("#nav");
const progressBar = $("#nav-progress-bar");
const burger = $(".nav-burger");
const menu = $("#menu");
const menuLinks = $$(".menu-links a");

function setMenu(open) {
  document.body.classList.toggle("menu-open", open);
  if (burger) burger.setAttribute("aria-expanded", String(open));
  if (menu) menu.setAttribute("aria-hidden", String(!open));
}

if (burger) {
  burger.addEventListener("click", () => {
    setMenu(!document.body.classList.contains("menu-open"));
  });
}
for (const a of menuLinks) a.addEventListener("click", () => setMenu(false));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") setMenu(false);
});
window.matchMedia("(min-width: 1081px)").addEventListener("change", (e) => {
  if (e.matches) setMenu(false);
});

let scrollTick = false;
function onScroll() {
  if (scrollTick) return;
  scrollTick = true;
  requestAnimationFrame(() => {
    scrollTick = false;
    const y = window.scrollY;
    if (nav) nav.classList.toggle("is-stuck", y > 10);
    if (progressBar) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
      progressBar.style.transform = `scaleX(${p.toFixed(4)})`;
    }
  });
}
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

/* ───────────── stage / webgl ───────────── */

const stage = $("#stage");
const canvas = $("#gl");
let scene = null;

if (canvas) {
  try {
    scene = createScene(canvas);
  } catch (err) {
    console.warn("[agentsmith] scene failed:", err);
    scene = null;
  }
  if (!scene && stage) stage.classList.add("no-gl");
}

if (scene && stage && !reduced) {
  let frame = 0;
  stage.addEventListener(
    "pointermove",
    (e) => {
      frame = requestAnimationFrame(() => {
        const r = stage.getBoundingClientRect();
        scene.setPointer(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          ((e.clientY - r.top) / r.height) * 2 - 1,
        );
      });
    },
    { passive: true },
  );
  stage.addEventListener("pointerleave", () => scene.setPointer(0, 0));
}

/* light cursor parallax on tags */
if (stage && !reduced) {
  const tags = $$(".tag", stage);
  stage.addEventListener(
    "pointermove",
    (e) => {
      const r = stage.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      for (const tag of tags) {
        tag.style.setProperty("--tx", (nx * 8).toFixed(1) + "px");
        tag.style.setProperty("--ty", (ny * 6).toFixed(1) + "px");
      }
    },
    { passive: true },
  );
}

/* ───────────── terminal typing ───────────── */

const typedEl = $("#typed");
const termLog = $(".term-log");

function typeTerminal() {
  if (!typedEl || !termLog) return;
  const full = typedEl.dataset.command || typedEl.textContent || "";
  const lines = $$(".term-line", termLog);
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));

  typedEl.textContent = "";
  termLog.classList.add("is-typing");
  for (const line of lines) line.classList.remove("is-in");

  (async () => {
    await wait(520);
    for (let i = 0; i < full.length; i++) {
      typedEl.textContent = full.slice(0, i + 1);
      await wait(i === 0 ? 220 : 34 + Math.random() * 30);
    }
    await wait(260);
    for (const line of lines) {
      line.classList.add("is-in");
      await wait(line.classList.contains("term-out") ? 340 : 470);
    }
  })();
}

if (!reduced && typedEl && termLog) {
  const firstView = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting) {
        firstView.disconnect();
        window.setTimeout(typeTerminal, 420);
      }
    },
    { threshold: 0.35 },
  );
  firstView.observe(termLog);
} else if (typedEl) {
  typedEl.textContent = typedEl.dataset.command || typedEl.textContent;
}

/* ───────────── motion enhancements ───────────── */

let animate = null;
let inView = null;

try {
  const mod = await import("https://cdn.jsdelivr.net/npm/motion@15.0.3/+esm");
  animate = mod.animate || null;
  inView = mod.inView || null;
} catch (err) {
  console.warn("[agentsmith] motion unavailable, static page", err);
}

const EASE = [0.16, 1, 0.3, 1];

if (animate && !reduced) {
  /* hero montage */
  const heroBits = $$("[data-hero]").sort(
    (a, b) => Number(a.dataset.hero) - Number(b.dataset.hero),
  );
  heroBits.forEach((el, i) => {
    animate(
      el,
      { opacity: [0, 1], y: [el.classList.contains("scene") ? 34 : 18, 0] },
      { duration: 1.05, delay: 0.08 + i * 0.075, ease: EASE },
    );
  });

  /* section reveals */
  const reveal = (selector, opts = {}) => {
    const items = $$(selector);
    items.forEach((el, i) => {
      inView(
        el,
        () => {
          animate(
            el,
            { opacity: [0, 1], y: [opts.y ?? 22, 0] },
            {
              duration: opts.duration ?? 0.9,
              delay: (opts.stagger ?? 0.07) * (i % (opts.chunk ?? 6)),
              ease: EASE,
            },
          );
        },
        { margin: "0px 0px -12% 0px" },
      );
    });
  };

  reveal(".sec-head", { y: 26, stagger: 0.04, chunk: 3 });
  reveal(".card", { y: 28, stagger: 0.06, chunk: 6 });
  reveal(".flow-steps li", { y: 20, stagger: 0.05, chunk: 3 });
  reveal(".flow-code", { y: 30 });
  reveal(".cli-row", { y: 14, stagger: 0.04, chunk: 6 });
  reveal(".cta-card", { y: 30 });

  /* magnetic primary buttons */
  if (window.matchMedia("(pointer: fine)").matches) {
    for (const btn of $$(".cta-links .btn--ink, .hero-actions .btn--ink")) {
      btn.addEventListener("pointermove", (e) => {
        const r = btn.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        animate(
          btn,
          { x: x * 7, y: y * 5 },
          { duration: 0.35, ease: "easeOut" },
        );
      });
      btn.addEventListener("pointerleave", () => {
        animate(btn, { x: 0, y: 0 }, { duration: 0.7, ease: EASE });
      });
    }
  }

  /* stats count-up */
  if (inView) {
    inView(
      $(".stats"),
      () => {
        for (const num of $$(".stat-num")) {
          const target = Number(num.textContent) || 0;
          if (!target) continue;
          animate(0, target, {
            duration: 1.2,
            ease: EASE,
            onUpdate: (v) => {
              num.textContent = String(Math.round(v)).padStart(2, "0");
            },
          });
        }
      },
      { margin: "0px 0px -20% 0px" },
    );
  }
}

/* feature card spotlight */
for (const card of $$("[data-card]")) {
  card.addEventListener("pointermove", (e) => {
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - r.left}px`);
    card.style.setProperty("--my", `${e.clientY - r.top}px`);
  });
}

/* anchor links: close the menu, respect reduced motion */
for (const a of $$('a[href^="#"]')) {
  a.addEventListener("click", () => {
    const id = a.getAttribute("href");
    if (id && id.length > 1) {
      const target = document.querySelector(id);
      if (target && reduced) {
        target.scrollIntoView({ block: "start" });
      }
    }
  });
}
