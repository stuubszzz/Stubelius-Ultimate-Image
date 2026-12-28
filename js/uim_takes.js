// Stubelius Ultimate Image · 3 Takes: every take of the last render, side by side, A/B or against the picture
// you started from. Pick the winner for the finish, or send it on to another mode as its picture 1.
const { app } = window.comfyAPI.app;
const { api } = window.comfyAPI.api;
import {
  h, clear, icon, seg, button, iconButton, toast, windowFrame, goToStep, injectStyles, windowOrCompact,
  refreshThemes, setWidget, widgetValue, select, toggle,
} from "./uim_ui.js";
import {
  MODES, MODE_NAME, TASKS, setupNode, composeNode, takesNode, finishNode, currentMode, changed, setSlotFile,
  slotFile, viewUrl, helper, slotsFor,
} from "./uim_common.js";
import { imageViewer } from "./uim_imgview.js";
import { noNativePreview } from "./uim_common.js";

const KEEP = 8;   // earlier runs kept in the list

function fileUrl(im) {
  return api.apiURL(`/view?filename=${encodeURIComponent(im.filename)}&type=${im.type || "output"}&subfolder=${encodeURIComponent(im.subfolder || "")}`);
}

// A take's file as a LoadImage value (LoadImage reads the output folder with " [output]")
const asInput = (im) => `${im.subfolder ? im.subfolder + "/" : ""}${im.filename} [output]`;

class TakesWindow {
  constructor(node) {
    this.node = node;
    this.view = "grid";
    this.a = 0;
    this.b = 1;
    injectStyles();
    injectTakesStyles();
    const f = windowFrame({ title: "Ultimate Image · Takes", subtitle: "Pick the best one", step: 3, onStep: goToStep });
    Object.assign(this, f);
    this.root.classList.add("sim-ut");
    this.viewSeg = h("div");
    this.head.append(h("div.sim-spacer"), this.viewSeg);
    this.main = h("div.ut-main");
    this.body.appendChild(this.main);
    this.viewer = imageViewer({ height: 640 });
    window.addEventListener("stubelius-image-takes", () => this.render());
    window.addEventListener("stubelius-image-changed", (e) => { if (e.detail?.what === "winner") this.render(); });
    this.render();
  }

  last() { return this.node.properties?.sim_last || null; }
  winner() { return Number(widgetValue(finishNode(), "winner", 1)) || 1; }

  pick(i) {
    const f = finishNode();
    if (f) setWidget(f, "winner", i + 1);
    changed("winner");
    this.render();
  }

  render() {
    clear(this.viewSeg);
    this.viewSeg.appendChild(seg([["grid", "Grid", "grid"], ["ab", "A / B", "columns"], ["before", "Before / after", "arrowsH"], ["full", "Full size", "maximize"]],
      this.view, (v) => { this.view = v; this.render(); }));
    clear(this.main);
    const run = this.last();
    if (!run?.images?.length) {
      this.main.appendChild(h("div.sim-panel.ut-empty", icon("photo", 40), h("div.sim-h3", "The takes show up here"),
        h("div.sim-muted", "Render in Compose. Every take is saved in output/StubeliusImage/takes.")));
      this.fit?.();
      return;
    }
    const win = Math.min(this.winner(), run.images.length) - 1;
    const left = h("div.ut-left");
    const right = h("div.ut-right");
    this.main.append(left, right);
    const head = h("div.ut-ph", h("div.sim-h2", `${MODE_NAME[run.mode] || run.mode} · ${TASKS[run.task]?.[0] || run.task}`),
      h("span.sim-muted", `${run.images.length} take${run.images.length > 1 ? "s" : ""}`), run.new ? h("span.sim-chip", icon("info", 12), "new, untested cell") : null);

    if (this.view === "grid") {
      const grid = h("div.ut-grid", { class: run.images.length === 1 ? "one" : run.images.length <= 4 ? "four" : "eight" });
      run.images.forEach((im, i) => {
        grid.appendChild(h("div.ut-take", { class: i === win ? "win" : null, onclick: () => this.pick(i) },
          h("img", { src: im.url, alt: "" }),
          h("div.ut-tbar", h("b", `Take ${i + 1}`), h("span.sim-mono", `seed ${im.seed ?? "?"}`),
            i === win ? h("span.ut-crown", icon("crown", 14), "winner") : h("span.sim-muted", "click to pick"))));
      });
      left.append(head, grid);
    } else {
      const n = run.images.length;
      let srcA = null, srcB = run.images[win].url, la = "", lb = `Take ${win + 1}`;
      if (this.view === "ab" && n > 1) {
        const a = Math.min(this.a, n - 1), b = Math.min(this.b, n - 1);
        srcA = run.images[a].url; srcB = run.images[b].url; la = `Take ${a + 1}`; lb = `Take ${b + 1}`;
        const opts = run.images.map((_, i) => [String(i), `Take ${i + 1}`]);
        left.appendChild(h("div.ut-abbar", h("span.sim-lbl", "A"), select(opts, String(a), (v) => { this.a = Number(v); this.render(); }),
          h("span.sim-lbl", "B"), select(opts, String(b), (v) => { this.b = Number(v); this.render(); })));
      }
      if (this.view === "before") {
        const first = run.picture1 || "";
        if (first) { srcA = viewUrl(first); la = "Picture 1"; } else { la = ""; }
      }
      this.viewer.set(srcA, srcB);
      this.viewer.labels(la, lb);
      const lt = h("label.ut-loupe", toggle(false, (v) => this.viewer.loupe(v)), h("span", "Loupe 2×"));
      left.prepend(head);
      left.append(this.viewer.el, h("div.ut-vbar", lt, this.view === "before" && !run.picture1 ? h("span.sim-muted", "This task had no picture 1") : null));
    }

    // the winner and where it goes next
    const im = run.images[win];
    right.append(
      h("div.sim-panel.ut-win", h("div.ut-ph", h("div.sim-h2", "Winner"), h("span.sim-mono", `take ${win + 1} · seed ${im.seed ?? "?"}`)),
        h("img.ut-wimg", { src: im.url, alt: "" }),
        button("Finish this one", "sparkles", "cta", () => goToStep(4), "Upscale and save it in the Finish window"),
        h("div.sim-muted.ut-small", `Saved as output/${im.subfolder ? im.subfolder + "/" : ""}${im.filename}`)),
      h("div.sim-panel", h("div.ut-ph", h("div.sim-h2", "Send it on"), h("span.sim-muted", "as picture 1, task set for you")),
        ...this.sendRows(run, im)),
      this.history(run));
    this.fit?.();
  }

  sendRows(run, im) {
    const rows = [];
    const send = (mode, task) => {
      setWidget(setupNode(), "mode", mode);
      setWidget(composeNode(), "task", task);
      setSlotFile(1, asInput(im));
      changed("send");
      toast(this.root, `Take sent to ${MODE_NAME[mode]} · ${TASKS[task][0]}`);
      goToStep(2);
    };
    for (const [m, name] of MODES) rows.push(h("button.ut-send", { type: "button", onclick: () => send(m, "edit") }, icon("wand", 16), h("span", `${name} · Edit`)));
    rows.push(h("button.ut-send", { type: "button", onclick: () => send("qwen", "extend") }, icon("maximize", 16), h("span", "Qwen-Image 2.1 · Extend")));
    rows.push(h("button.ut-send", { type: "button", onclick: () => send(run.mode, "area") }, icon("target", 16), h("span", `Fix an area here (${MODE_NAME[run.mode]}, mask)`)));
    return rows;
  }

  history(run) {
    const list = this.node.properties?.sim_history || [];
    if (list.length < 2) return h("div");
    return h("div.sim-panel", h("div.ut-ph", h("div.sim-h2", "Earlier runs")),
      h("div.ut-hist", ...list.slice(1).map((r) => h("button.ut-hrun", { type: "button", title: `${MODE_NAME[r.mode]} · ${TASKS[r.task]?.[0]}`,
        onclick: () => { this.node.properties.sim_last = r; this.render(); window.dispatchEvent(new CustomEvent("stubelius-image-takes")); } },
      h("img", { src: r.images[0]?.url || "", alt: "" }), h("span", `${MODE_NAME[r.mode]} · ${r.images.length}`)))));
  }
}

// a Takes node ran: keep its pictures on the node (they come back with the workflow)
api.addEventListener("executed", ({ detail }) => {
  const node = takesNode();
  if (!node || String(detail?.display_node ?? detail?.node) !== String(node.id)) return;
  const out = detail.output || {};
  const meta = (out.uimg_takes || [])[0] || {};
  const images = (out.images || []).map((im, i) => ({ ...im, url: fileUrl(im), seed: meta.seeds?.[i] }));
  if (!images.length) return;
  const usesOne = slotsFor(meta.mode, meta.task).some(([slot]) => String(slot) === "1");
  const run = { mode: meta.mode, task: meta.task, new: !!meta.new, images, picture1: usesOne ? slotFile(1) : "", at: Date.now() };
  node.properties = node.properties || {};
  node.properties.sim_last = run;
  node.properties.sim_history = [run, ...(node.properties.sim_history || [])].slice(0, KEEP);
  const f = finishNode();
  if (f && Number(widgetValue(f, "winner", 1)) > images.length) setWidget(f, "winner", 1);
  window.dispatchEvent(new CustomEvent("stubelius-image-takes"));
});

let styled = false;
function injectTakesStyles() {
  if (styled) return;
  styled = true;
  document.head.appendChild(h("style", { id: "stubelius-uimg-takes", text: `
.sim-ut .ut-main{display:grid;grid-template-columns:minmax(0,1fr) 420px;gap:18px;align-items:start}
.sim-ut .ut-left,.sim-ut .ut-right{display:flex;flex-direction:column;gap:14px;min-width:0}
.sim-ut .sim-panel{padding:18px 20px;display:flex;flex-direction:column;gap:12px}
.sim-ut .ut-ph{display:flex;align-items:center;gap:12px}
.sim-ut .ut-ph .sim-h2{margin-right:auto}
.sim-ut .ut-empty{align-items:center;justify-content:center;min-height:420px;grid-column:1/-1;color:var(--text3)}
.sim-ut .ut-grid{display:grid;gap:12px}
.sim-ut .ut-grid.one{grid-template-columns:minmax(0,1fr)}
.sim-ut .ut-grid.four{grid-template-columns:repeat(2,minmax(0,1fr))}
.sim-ut .ut-grid.eight{grid-template-columns:repeat(4,minmax(0,1fr))}
.sim-ut .ut-take{position:relative;border-radius:16px;overflow:hidden;background:var(--in-b);border:1px solid var(--stroke);cursor:pointer}
.sim-ut .ut-take img{display:block;width:100%;height:300px;object-fit:contain}
.sim-ut .ut-grid.one .ut-take img{height:620px}
.sim-ut .ut-grid.eight .ut-take img{height:200px}
.sim-ut .ut-take.win{border:2px solid rgb(var(--ac));box-shadow:0 0 0 4px rgba(var(--ac),.18)}
.sim-ut .ut-tbar{display:flex;align-items:center;gap:10px;padding:8px 12px;font-size:13px}
.sim-ut .ut-tbar .sim-muted,.sim-ut .ut-crown{margin-left:auto}
.sim-ut .ut-crown{display:flex;align-items:center;gap:4px;color:rgb(var(--ac));font-weight:600}
.sim-ut .ut-abbar,.sim-ut .ut-vbar{display:flex;align-items:center;gap:10px}
.sim-ut .ut-loupe{display:flex;align-items:center;gap:8px;color:var(--text2);font-size:13px}
.sim-ut .ut-wimg{width:100%;max-height:360px;object-fit:contain;border-radius:12px;background:var(--in-b)}
.sim-ut .ut-small{font-size:12px;word-break:break-all}
.sim-ut .ut-send{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:12px;background:var(--well);border:1px solid var(--stroke);
  color:var(--text);cursor:pointer;text-align:left;font-size:13px}
.sim-ut .ut-send:hover{border-color:rgb(var(--ac))}
.sim-ut .ut-hist{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.sim-ut .ut-hrun{display:flex;flex-direction:column;gap:4px;padding:6px;border-radius:10px;background:var(--well);border:1px solid var(--stroke);color:var(--text2);
  cursor:pointer;font-size:11px}
.sim-ut .ut-hrun img{width:100%;height:80px;object-fit:cover;border-radius:6px}
` }));
}

app.registerExtension({
  name: "StubeliusImage.TakesWindow",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== "StubeliusImageTakes") return;
    noNativePreview(nodeType);
    windowOrCompact(nodeType, { name: "sim_takes", widgets: [], create: (node) => new TakesWindow(node), minHeight: 820 });
  },
  async afterConfigureGraph() {
    setTimeout(() => { for (const n of app.graph?._nodes || []) if (n.comfyClass === "StubeliusImageTakes") n._sim?.render?.(); refreshThemes(); }, 80);
  },
});
