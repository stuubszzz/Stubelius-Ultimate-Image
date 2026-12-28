// Stubelius Ultimate Image · 4 Finish: the winner through DLSS 5 with Color Lock or RTX VSR, saved to
// output/StubeliusImage/final. Render holds before this step; the Finish button runs only this node (the takes
// come from cache), so changing the upscaler never renders the takes again.
const { app } = window.comfyAPI.app;
const { api } = window.comfyAPI.api;
import {
  h, clear, icon, seg, button, toast, windowFrame, goToStep, injectStyles, windowOrCompact, refreshThemes,
  setWidget, widgetValue, select, toggle,
} from "./uim_ui.js";
import { MODE_NAME, takesNode, finishNode, hasNode, readJSON, writeJSON, finish, nodeDefs, options } from "./uim_common.js";
import { imageViewer } from "./uim_imgview.js";
import { noNativePreview } from "./uim_common.js";

const UPSCALERS = [
  ["dlss5", "DLSS 5 + Color Lock", "sparkles", "DLSS5EnhanceImages", "2x as in the AIOs; Color Lock keeps the original colours"],
  ["vsr", "RTX VSR", "bolt", "RTXVideoSuperResolution", "Scale 2 to 4, up to 8192 a side, fast"],
  ["none", "No upscale", "photo", null, "The take as rendered"],
];

function fileUrl(im) {
  return api.apiURL(`/view?filename=${encodeURIComponent(im.filename)}&type=${im.type || "output"}&subfolder=${encodeURIComponent(im.subfolder || "")}`);
}

class FinishWindow {
  constructor(node) {
    this.node = node;
    this.defs = null;
    this.stage = node.properties?.sim_stage || null;
    injectStyles();
    injectFinishStyles();
    const f = windowFrame({ title: "Ultimate Image · Finish", subtitle: "Upscale and save the winner", step: 4, onStep: goToStep });
    Object.assign(this, f);
    this.root.classList.add("sim-uf");
    this.status = h("div.sim-status", h("span.sim-dot"), h("span", "Waiting for a pick"));
    this.head.append(h("div.sim-spacer"), this.status);
    this.main = h("div.uf-main");
    this.body.appendChild(this.main);
    this.viewer = imageViewer({ labelA: "Take", labelB: "Finished", height: 660 });
    window.addEventListener("stubelius-image-takes", () => this.render());
    window.addEventListener("stubelius-image-changed", (e) => { if (e.detail?.what === "winner") this.render(); });
    window.addEventListener("stubelius-image-finish", () => this.render());
    nodeDefs().then((d) => { this.defs = d; this.render(); });
    this.render();
  }

  set(key, value) {
    const f = readJSON(this.node, "finish");
    if (value === undefined) delete f[key];
    else f[key] = value;
    writeJSON(this.node, "finish", f);
    this.render();
  }

  async go() {
    const run = takesNode()?.properties?.sim_last;
    if (!run?.images?.length) { toast(this.root, "Render some takes first", "bad"); return; }
    const winner = Math.min(Number(widgetValue(this.node, "winner", 1)) || 1, run.images.length) - 1;
    this.stage = { stage: "queued" };
    this.render();
    const r = await finish(run.images[winner], run.mode);
    if (!r.ok) { this.stage = { stage: "error", why: r.why }; toast(this.root, `Not queued: ${r.why}`, "bad"); this.render(); }
  }

  render() {
    clear(this.main);
    const run = takesNode()?.properties?.sim_last;
    const winner = Math.min(Number(widgetValue(this.node, "winner", 1)) || 1, run?.images?.length || 1) - 1;
    const take = run?.images?.[winner];
    const up = widgetValue(this.node, "upscaler", "dlss5");
    const f = readJSON(this.node, "finish");
    const done = this.node.properties?.sim_finished?.[0];
    const fresh = done && take && done.from === take.filename;
    const st = this.stage?.stage;
    this.status.className = "sim-status" + (st === "error" ? " bad" : st === "running" || st === "queued" ? " warn" : fresh ? " ok" : "");
    this.status.lastChild.textContent = st === "queued" ? "Queued" : st === "running" ? "Finishing" : st === "error" ? "Stopped"
      : fresh ? "Finished" : take ? "Ready to finish" : "Waiting for a pick";

    const left = h("div.uf-left"), right = h("div.uf-right");
    this.main.append(left, right);
    if (take) {
      this.viewer.set(fresh ? take.url : null, fresh ? done.url : take.url);
      this.viewer.labels(`Take ${winner + 1}`, fresh ? "Finished" : `Take ${winner + 1}`);
      const lt = h("label.uf-loupe", toggle(false, (v) => this.viewer.loupe(v)), h("span", "Loupe 2×"));
      left.append(this.viewer.el, h("div.uf-vbar", lt,
        h("span.sim-muted", fresh ? `${done.width || "?"} × ${done.height || "?"} · drag the divider to compare` : "Finish shows the result beside the take")));
    } else {
      left.appendChild(h("div.sim-panel.uf-empty", icon("sparkles", 40), h("div.sim-h3", "The finished picture shows up here"),
        h("div.sim-muted", "Pick a winner in Takes, then Finish.")));
    }

    // upscaler
    const cards = h("div.uf-cards");
    for (const [v, name, ic, need, line] of UPSCALERS) {
      const ok = !need || hasNode(need);
      cards.appendChild(h("button.uf-card", { type: "button", class: [v === up ? "on" : "", ok ? "" : "off"].join(" ").trim() || null,
        title: ok ? line : "Not installed", onclick: () => { if (ok) { setWidget(this.node, "upscaler", v); this.render(); } } },
      icon(ic, 20), h("b", name), h("span.sim-muted", ok ? line : "not installed")));
    }
    const extra = [];
    if (up === "dlss5") {
      const modes = options(this.defs, "DLSS5Settings", "upscaling_mode");
      const cur = f.dlss5?.upscaling_mode || "2x (Performance)";
      if (modes.length) {
        extra.push(h("div.uf-row", h("span.sim-lbl", "DLSS 5 mode"), select(modes.map((o) => [o, o]), cur, (v) => this.set("dlss5", { ...DLSS5_BASE, ...(readJSON(this.node, "finish").dlss5 || {}), upscaling_mode: v }))));
      }
    }
    if (up === "vsr") {
      extra.push(h("div.uf-row", h("span.sim-lbl", "Scale"), seg([[2, "2×"], [3, "3×"], [4, "4×"]], f.vsr_scale || 2, (v) => this.set("vsr_scale", v))));
    }
    const mode = run?.mode;
    right.append(
      h("div.sim-panel", h("div.uf-ph", h("div.sim-h2", "Upscaler"), mode ? h("span.sim-muted", MODE_NAME[mode]) : null), cards, ...extra,
        mode === "qwen" ? h("div.sim-muted.uf-small", "Qwen pictures can be RGBA: the alpha is dropped before the upscaler, as in the Qwen AIO.") : null),
      h("div.sim-panel", h("div.uf-ph", h("div.sim-h2", "The take"), take ? h("span.sim-mono", `take ${winner + 1} · seed ${take.seed ?? "?"}`) : null),
        take ? h("img.uf-timg", { src: take.url, alt: "" }) : h("div.sim-muted", "none picked yet"),
        button(fresh ? "Finish again" : "Finish", "download", "cta", () => this.go(), "Run only the finish: the takes come from cache"),
        st === "error" ? h("div.uf-err", icon("alert", 15), h("span", this.stage.why || "stopped")) : null),
      this.recent());
    this.fit?.();
  }

  recent() {
    const list = this.node.properties?.sim_finished || [];
    if (!list.length) return h("div");
    return h("div.sim-panel", h("div.uf-ph", h("div.sim-h2", "Recent")),
      h("div.uf-hist", ...list.map((d) => h("a.uf-hrun", { href: d.url, target: "_blank", rel: "noopener", title: `output/${d.subfolder}/${d.filename}` },
        h("img", { src: d.url, alt: "" }), h("span", d.filename)))));
  }
}

const DLSS5_BASE = {
  upscaling_mode: "2x (Performance)", nr_preset: "Default", nr_style: "Default", nr_intensity: 1, local_tone_strength: 1,
  local_structure_strength: 1.5, skin_structure_strength: 2, automatic_mask: true, dlss_model_preset: "M", motion: "auto",
  scene_change_threshold: 0.24, warmup_frames: 0, runtime_dir: "",
};

// the Finish node ran: its own stage, and the saved picture (shown on the Finish node by the expanded SaveImage)
api.addEventListener("executed", ({ detail }) => {
  const node = finishNode();
  if (!node || String(detail?.display_node ?? detail?.node) !== String(node.id)) return;
  const out = detail.output || {};
  const stage = (out.uimg_finish || [])[0];
  if (stage && node._sim) node._sim.stage = stage.stage === "hold" ? null : stage;
  if (out.images?.length) {
    const im = out.images[0];
    const run = takesNode()?.properties?.sim_last;
    const winner = Math.min(Number(widgetValue(node, "winner", 1)) || 1, run?.images?.length || 1) - 1;
    const d = { ...im, url: fileUrl(im), from: run?.images?.[winner]?.filename, at: Date.now() };
    const img = new Image();
    img.onload = () => { d.width = img.naturalWidth; d.height = img.naturalHeight; window.dispatchEvent(new CustomEvent("stubelius-image-finish")); };
    img.src = d.url;
    node.properties = node.properties || {};
    node.properties.sim_finished = [d, ...(node.properties.sim_finished || [])].slice(0, 8);
    if (node._sim) node._sim.stage = { stage: "done" };
  }
  window.dispatchEvent(new CustomEvent("stubelius-image-finish"));
});
api.addEventListener("executing", ({ detail }) => {
  const node = finishNode();
  const id = detail?.display_node ?? detail?.node ?? detail;
  if (node?._sim && String(id) === String(node.id) && node._sim.stage?.stage === "queued") {
    node._sim.stage = { stage: "running" };
    window.dispatchEvent(new CustomEvent("stubelius-image-finish"));
  }
});
api.addEventListener("execution_error", ({ detail }) => {
  const node = finishNode();
  if (node?._sim && node._sim.stage && ["queued", "running"].includes(node._sim.stage.stage)) {
    node._sim.stage = { stage: "error", why: String(detail?.exception_message || "stopped").slice(0, 200) };
    window.dispatchEvent(new CustomEvent("stubelius-image-finish"));
  }
});

let styled = false;
function injectFinishStyles() {
  if (styled) return;
  styled = true;
  document.head.appendChild(h("style", { id: "stubelius-uimg-finish", text: `
.sim-uf .uf-main{display:grid;grid-template-columns:minmax(0,1fr) 440px;gap:18px;align-items:start}
.sim-uf .uf-left,.sim-uf .uf-right{display:flex;flex-direction:column;gap:14px;min-width:0}
.sim-uf .sim-panel{padding:18px 20px;display:flex;flex-direction:column;gap:12px}
.sim-uf .uf-ph{display:flex;align-items:center;justify-content:space-between;gap:12px}
.sim-uf .uf-empty{align-items:center;justify-content:center;min-height:500px;color:var(--text3)}
.sim-uf .uf-vbar{display:flex;align-items:center;gap:14px}
.sim-uf .uf-loupe{display:flex;align-items:center;gap:8px;color:var(--text2);font-size:13px}
.sim-uf .uf-cards{display:flex;flex-direction:column;gap:8px}
.sim-uf .uf-card{display:grid;grid-template-columns:auto auto 1fr;align-items:center;gap:10px;padding:12px 14px;border-radius:14px;background:var(--well);
  border:1px solid var(--stroke);color:var(--text);cursor:pointer;text-align:left}
.sim-uf .uf-card .sim-muted{font-size:12px;text-align:right}
.sim-uf .uf-card.on{border:2px solid rgb(var(--ac));box-shadow:0 0 0 4px rgba(var(--ac),.14)}
.sim-uf .uf-card.off{opacity:.4;cursor:not-allowed}
.sim-uf .uf-row{display:flex;align-items:center;justify-content:space-between;gap:12px}
.sim-uf .uf-small{font-size:12px}
.sim-uf .uf-timg{width:100%;max-height:300px;object-fit:contain;border-radius:12px;background:var(--in-b)}
.sim-uf .uf-err{display:flex;align-items:center;gap:8px;color:rgb(255,92,92);font-size:13px}
.sim-uf .uf-hist{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.sim-uf .uf-hrun{display:flex;flex-direction:column;gap:4px;font-size:10px;color:var(--text3);text-decoration:none;overflow:hidden}
.sim-uf .uf-hrun img{width:100%;height:70px;object-fit:cover;border-radius:6px;background:var(--in-b)}
.sim-uf .uf-hrun span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
` }));
}

app.registerExtension({
  name: "StubeliusImage.FinishWindow",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== "StubeliusImageFinish") return;
    noNativePreview(nodeType);
    windowOrCompact(nodeType, { name: "sim_finish", widgets: ["winner", "upscaler", "hold", "finish"], create: (node) => new FinishWindow(node), minHeight: 820 });
  },
  async afterConfigureGraph() {
    setTimeout(() => { for (const n of app.graph?._nodes || []) if (n.comfyClass === "StubeliusImageFinish") n._sim?.render?.(); refreshThemes(); }, 80);
  },
});
