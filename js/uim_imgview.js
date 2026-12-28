// Stubelius Ultimate Image: a split viewer for two pictures (Takes: A/B and before/after; Finish: the take
// against the finished picture). B fills the frame, A shows left of a divider you drag. The loupe shows the
// side under the pointer at twice the size.
import { h, icon } from "./uim_ui.js";

const CSS = `
.sim .iv{position:relative;overflow:hidden;background:var(--in-b);border-radius:16px;user-select:none;isolation:isolate}
.sim .iv img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none}
.sim .iv .iv-a{clip-path:inset(0 calc(100% - var(--x,50%)) 0 0);z-index:1}
.sim .iv .iv-line{position:absolute;top:0;bottom:0;left:var(--x,50%);width:2px;margin-left:-1px;background:#fff;z-index:2;box-shadow:0 0 18px rgba(255,255,255,.55);pointer-events:none}
.sim .iv .iv-handle{position:absolute;top:50%;left:var(--x,50%);width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:#fff;color:#14101a;
  display:grid;place-items:center;z-index:3;cursor:ew-resize;box-shadow:0 0 0 6px rgba(var(--ac),.35),0 12px 30px rgba(0,0,0,.45);touch-action:none}
.sim .iv .iv-lab{position:absolute;top:14px;z-index:3}
.sim .iv .iv-lab.a{left:14px}.sim .iv .iv-lab.b{right:14px}
.sim .iv.single .iv-a,.sim .iv.single .iv-line,.sim .iv.single .iv-handle,.sim .iv.single .iv-lab.a{display:none}
.sim .iv .iv-loupe{position:absolute;width:220px;height:220px;border-radius:50%;z-index:4;pointer-events:none;display:none;border:4px solid #fff;
  box-shadow:0 0 0 6px rgba(var(--ac),.45),0 24px 60px rgba(0,0,0,.55);overflow:hidden;background:#000}
.sim .iv .iv-loupe canvas{width:100%;height:100%;display:block}
`;
let styled = false;

export function imageViewer({ labelA = "A", labelB = "B", height = 560 } = {}) {
  if (!styled) {
    styled = true;
    document.head.appendChild(h("style", { id: "stubelius-uimg-imgview", text: CSS }));
  }
  const a = h("img.iv-a", { alt: "" });
  const b = h("img.iv-b", { alt: "" });
  const line = h("div.iv-line");
  const handle = h("div.iv-handle", { title: "Drag to compare" }, icon("arrowsH", 24));
  const labA = h("div.iv-lab.a.sim-gchip", labelA);
  const labB = h("div.iv-lab.b.sim-gchip", labelB);
  const lc = h("canvas", { width: 440, height: 440 });
  const loupe = h("div.iv-loupe", lc);
  const el = h("div.iv", { style: { height: `${height}px` } }, b, a, line, handle, labA, labB, loupe);
  let x = 50, loupeOn = false;
  const setX = (p) => { x = Math.max(2, Math.min(98, p)); el.style.setProperty("--x", `${x}%`); };
  setX(50);
  handle.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    try { handle.setPointerCapture(e.pointerId); } catch (_) { /* synthetic */ }
    const r = el.getBoundingClientRect();
    const move = (ev) => setX(((ev.clientX - r.left) / r.width) * 100);
    const up = () => { handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
  });
  el.addEventListener("pointermove", (e) => {
    if (!loupeOn || !b.naturalWidth) return;
    const r = el.getBoundingClientRect();
    const scale = r.width / el.offsetWidth || 1;
    const side = el.classList.contains("single") ? 101 : x;
    const src = ((e.clientX - r.left) / r.width) * 100 < side && a.naturalWidth ? a : b;
    const iw = src.naturalWidth, ih = src.naturalHeight;
    const s = Math.min(r.width / iw, r.height / ih);
    const ox = (r.width - iw * s) / 2, oy = (r.height - ih * s) / 2;
    const px = (e.clientX - r.left - ox) / s, py = (e.clientY - r.top - oy) / s;
    const size = (220 * scale) / s / 2;
    const ctx = lc.getContext("2d");
    ctx.clearRect(0, 0, 440, 440);
    ctx.drawImage(src, Math.max(0, Math.min(iw - size, px - size / 2)), Math.max(0, Math.min(ih - size, py - size / 2)), size, size, 0, 0, 440, 440);
    loupe.style.display = "block";
    loupe.style.left = `${(e.clientX - r.left) / scale - 110}px`;
    loupe.style.top = `${(e.clientY - r.top) / scale - 110}px`;
  });
  el.addEventListener("pointerleave", () => { loupe.style.display = "none"; });
  return {
    el,
    set(srcA, srcB) {
      if (srcA !== undefined) a.src = srcA || "";
      if (srcB !== undefined) b.src = srcB || "";
      el.classList.toggle("single", !srcA);
    },
    labels(la, lb) { labA.textContent = la; labB.textContent = lb; },
    loupe(on) { loupeOn = !!on; el.style.cursor = on ? "crosshair" : ""; if (!on) loupe.style.display = "none"; },
  };
}
