// Stubelius Ultimate Image · 2 Compose: the task (Create, Edit, Combine, Character, Fix an area, Extend, Guide,
// Layout), the prompt, the pictures and the options the mode has for that task. Each picture slot is a LoadImage
// node behind the window, so upload, preview and ComfyUI's mask editor are ComfyUI's own.
const { app } = window.comfyAPI.app;
import {
  h, clear, icon, seg, toggle, slider, select, button, iconButton, toast, windowFrame, goToStep, glideTo,
  injectStyles, windowOrCompact, refreshThemes, setWidget, widgetValue, widget,
} from "./uim_ui.js";
import {
  MODES, MODE_NAME, TASKS, NEW_CELLS, EDIT_LIKE, slotsFor, setupNode, composeNode, takesNode, currentMode, modeSettings,
  setModeSetting, changed, helper, slotFile, setSlotFile, viewUrl, uploadTo, paintMask, hasMask, composeState,
  setCompose, problems, render, nodeDefs, options, withValue, uploadFile, sizeLayoutHelper,
} from "./uim_common.js";

const WIDGETS = ["task", "prompt", "negative", "seed", "control_after_generate", "takes", "compose"];

const TASK_WHY = {
  character: "SnapRef is MOSS only",
  extend: "Qwen only: picture 1 on a bigger canvas",
  guide: "MOSS (depth) and Qwen (ControlNet)",
  layout: "MOSS and Ideogram have layout boxes",
};

class ComposeWindow {
  constructor(node) {
    this.node = node;
    this.defs = null;
    injectStyles();
    injectComposeStyles();
    const f = windowFrame({ title: "Ultimate Image · Compose", subtitle: "Task, prompt and pictures", step: 2, onStep: goToStep });
    Object.assign(this, f);
    this.root.classList.add("sim-uc");
    this.modeSeg = h("div.uc-modes");
    this.head.append(h("div.sim-spacer"), this.modeSeg);
    this.tabs = h("div.uc-tabs");
    this.cmd = h("div.uc-cmd.sim-panel");
    this.left = h("div.uc-col");
    this.right = h("div.uc-col");
    this.body.append(this.tabs, this.cmd, h("div.uc-main", this.left, this.right));
    window.addEventListener("stubelius-image-changed", (e) => { if (e.detail?.what !== "prompt") this.render(); });
    window.addEventListener("stubelius-image-takes", () => this.renderStage());
    nodeDefs().then((d) => { this.defs = d; this.render(); });
    this.render();
  }

  task() { return widgetValue(this.node, "task", "create"); }

  setTask(t) {
    setWidget(this.node, "task", t);
    changed("task");
  }

  render() {
    const mode = currentMode();
    const task = this.task();
    const s = modeSettings(mode);
    const c = composeState();

    clear(this.modeSeg);
    this.modeSeg.appendChild(seg(MODES.map(([m, n]) => [m, n]), mode, (m) => { setWidget(setupNode(), "mode", m); changed("mode"); }));

    // the tasks: the ones this mode doesn't have stay visible, greyed, with the reason
    clear(this.tabs);
    for (const [t, [labelText, ic, modes, line]] of Object.entries(TASKS)) {
      const has = modes.includes(mode);
      this.tabs.appendChild(h("button.uc-tab", {
        type: "button", class: [t === task ? "on" : "", has ? "" : "off"].join(" ").trim() || null,
        title: has ? line : `${TASK_WHY[t] || "Not in " + MODE_NAME[mode]}`,
        onclick: () => { if (has) this.setTask(t); },
      }, icon(ic, 18), h("span", labelText), NEW_CELLS.has(`${mode}/${t}`) ? h("span.uc-new", "new") : null));
    }

    this.renderCmd(mode, s);
    clear(this.left);
    clear(this.right);
    this.left.appendChild(this.promptPanel(mode, task));
    const slots = slotsFor(mode, task);
    if (slots.length) this.left.appendChild(this.picturesPanel(mode, task, slots));
    const opts = this.optionsPanel(mode, task, s, c);
    if (opts) this.left.appendChild(opts);
    this.stage = h("div.uc-stage");
    this.right.appendChild(h("div.sim-panel.uc-stagep", h("div.uc-ph", h("div.sim-h2", "Preview"), h("span.sim-muted", "picture 1, or the latest take")), this.stage));
    this.renderStage();
    this.right.appendChild(this.checkPanel());
    this.foot.replaceChildren(h("span.sim-muted", "Next:"), h("button.sim-link", { type: "button", onclick: () => goToStep(3) }, "3 Takes"),
      h("span.sim-muted", "pick the best take"));
    this.fit?.();
  }

  renderCmd(mode, s) {
    clear(this.cmd);
    const aspects = options(this.defs, "ResolutionSelector", "aspect_ratio");
    const ideoCustom = mode === "ideo" && Array.isArray(s.custom_size);
    const mpOut = h("b.sim-mono", `${s.megapixels} MP`);
    const seedW = widget(this.node, "seed");
    const seedIn = h("input.sim-input.uc-seed", { type: "number", value: String(seedW?.value ?? 0), min: 0,
      onchange: (e) => setWidget(this.node, "seed", Math.max(0, Math.floor(Number(e.target.value) || 0))) });
    const ctl = widget(this.node, "control_after_generate");
    this.cmd.append(
      h("div.uc-cg", h("span.sim-lbl", "Aspect"), ideoCustom ? h("span.sim-muted", "custom size") :
        select(withValue(aspects, s.aspect).map((o) => [o, o]), s.aspect, (v) => setModeSetting(mode, "aspect", v))),
      h("div.uc-cg", h("span.sim-lbl", "Size"), ideoCustom ? h("span.sim-muted", `${s.custom_size[0]} × ${s.custom_size[1]}`) :
        h("div.uc-mp", slider({ min: 0.5, max: 4, step: 0.25, value: s.megapixels, onInput: (v) => { mpOut.textContent = `${v} MP`; },
          onChange: (v) => setModeSetting(mode, "megapixels", v) }), mpOut)),
      h("div.uc-cg", h("span.sim-lbl", "Seed"), h("div.uc-seedrow", seedIn,
        iconButton("dice", "A new random seed", () => { const v = Math.floor(Math.random() * 2 ** 48); setWidget(this.node, "seed", v); seedIn.value = String(v); }),
        ctl ? select([["fixed", "fixed"], ["increment", "+1 a run"], ["randomize", "random a run"]], ctl.value, (v) => setWidget(this.node, "control_after_generate", v)) : null)),
      h("div.uc-cg", h("span.sim-lbl", "Takes"), seg([[1, "1"], [2, "2"], [4, "4"], [8, "8"]], Number(widgetValue(this.node, "takes", 1)),
        (v) => { setWidget(this.node, "takes", v); })),
      h("div.sim-spacer"),
      button("Render", "play", "cta", () => this.go(), "Render the takes (the finish waits for your pick)"));
  }

  async go() {
    const p = problems();
    if (p.length) { toast(this.root, p[0], "bad"); this.render(); return; }
    const r = await render();
    toast(this.root, r.ok ? "Queued" : `Not queued: ${r.why}`, r.ok ? "" : "bad");
  }

  promptPanel(mode, task) {
    const pw = widget(this.node, "prompt");
    const nw = widget(this.node, "negative");
    const hint = {
      create: "What the picture shows", edit: "The change, and what to keep", combine: mode === "qwen" ? "Name the pictures as <image1> ... <image4>" : "What to take from each picture",
      character: "The scene for your character", area: "What goes in the painted area", extend: "What the new space shows",
      guide: "What the picture shows; the control picture sets pose and layout", layout: "The whole picture; the boxes say what goes where",
    }[task];
    const ta = h("textarea.sim-text.uc-prompt", { placeholder: hint, rows: 6, spellcheck: true });
    ta.value = pw?.value || "";
    ta.addEventListener("input", () => { if (pw) { pw.value = ta.value; this.node.setDirtyCanvas?.(true); } });
    ta.addEventListener("change", () => { setWidget(this.node, "prompt", ta.value); changed("prompt"); });
    const kids = [h("div.uc-ph", h("div.sim-h2", "Prompt"), h("span.sim-muted", hint)), ta];
    if (mode === "moss") {
      const na = h("textarea.sim-text.uc-neg", { placeholder: "What to keep out (MOSS reads it)", rows: 2 });
      na.value = nw?.value || "";
      na.addEventListener("change", () => { setWidget(this.node, "negative", na.value); changed("prompt"); });
      kids.push(h("div.uc-sub", h("span.sim-lbl", "Negative")), na);
    } else {
      kids.push(h("div.sim-muted.uc-small", `${MODE_NAME[mode]} runs without CFG, so it has no negative prompt.`));
    }
    return h("div.sim-panel", ...kids);
  }

  picturesPanel(mode, task, slots) {
    const grid = h("div.uc-slots", { class: slots.length === 1 ? "one" : null });
    for (const [slot, labelText, req] of slots) grid.appendChild(this.slotCard(mode, task, slot, labelText, req));
    const note = task === "area" ? "Paint the area to change with the mask editor. Outside it the original is pasted back."
      : EDIT_LIKE.has(task) ? (mode === "qwen" ? "Picture 1 is the one being edited." : "Picture 1 is the one being edited. Paint a mask on it to change only that part.")
      : task === "guide" ? (mode === "moss" ? "A photo (MoGe makes the depth map) or a ready map." : "A photo (Canny makes the edges) or a ready map.") : "";
    return h("div.sim-panel", h("div.uc-ph", h("div.sim-h2", "Pictures"), h("span.sim-muted", note)), grid);
  }

  slotCard(mode, task, slot, labelText, req) {
    const file = slotFile(slot);
    const input = h("input", { type: "file", accept: "image/*", style: { display: "none" } });
    const up = async (f) => {
      if (!f) return;
      try { await uploadTo(slot, f); this.render(); } catch (e) { toast(this.root, String(e.message || e), "bad"); }
    };
    input.addEventListener("change", () => up(input.files?.[0]));
    const thumb = h("div.uc-thumb", file ? h("img", { src: viewUrl(file), alt: "" }) : h("div.uc-empty", icon("upload", 26), h("span", "Drop a picture or click")));
    thumb.addEventListener("click", () => input.click());
    thumb.addEventListener("dragover", (e) => { e.preventDefault(); thumb.classList.add("over"); });
    thumb.addEventListener("dragleave", () => thumb.classList.remove("over"));
    thumb.addEventListener("drop", (e) => { e.preventDefault(); thumb.classList.remove("over"); up(e.dataTransfer?.files?.[0]); });
    const canMask = String(slot) === "1" && (task === "area" || (mode !== "qwen" && EDIT_LIKE.has(task)));
    const masked = canMask && hasMask(slot);
    const actions = h("div.uc-sact",
      canMask && file ? button(masked ? "Mask again" : "Paint mask", "hand", masked ? "" : (task === "area" ? "primary" : ""), async () => {
        try { await paintMask(slot); this.render(); } catch (e) { toast(this.root, String(e.message || e), "bad"); }
      }, "ComfyUI's mask editor on this picture") : null,
      file ? iconButton("x", "Take the picture out", () => { setSlotFile(slot, ""); this.render(); }) : null,
      iconButton("external", "Show the picture's node", () => { const n = helper(slot, true); if (n) { const c = composeNode(); if (c) n.pos = [c.pos[0], c.pos[1] + c.size[1] + 90]; n.flags = { ...(n.flags || {}), collapsed: false }; glideTo(n); } }));
    return h("div.uc-slot", { class: req && !file ? "need" : null },
      h("div.uc-slab", h("b", labelText), masked ? h("span.sim-chip.on", icon("hand", 12), "mask") : null, req ? null : h("span.sim-muted", "optional")),
      thumb, actions, input);
  }

  optionsPanel(mode, task, s, c) {
    const rows = [];
    const row = (labelText, control, hint) => h("div.uc-trow", h("div.uc-tl", h("b", labelText), hint ? h("span.sim-muted", hint) : null), control);
    const num = (val, min, max, step, onChange) => {
      const out = h("b.sim-mono", String(val));
      return h("div.uc-num", slider({ min, max, step, value: val, onInput: (v) => { out.textContent = String(v); }, onChange }), out);
    };
    if (mode !== "qwen" && (task === "edit" || task === "combine")) {
      rows.push(row("Use the painted mask", toggle(c.use_mask === true, (v) => setCompose("use_mask", v ? true : undefined)),
        mode === "moss" ? "Outside the mask on picture 1 the original is pasted back"
          : "Snapback changes only the painted part of picture 1"));
    }
    if (mode === "moss" && task === "character") rows.push(...this.snaprefRows(c, row, num));
    if (mode === "moss" && task === "guide") {
      rows.push(row("Control picture is", seg([["photo", "a photo"], ["map", "a ready map"]], s.guide_source, (v) => setModeSetting(mode, "guide_source", v))));
      if (s.guide_source === "photo") rows.push(row("MoGe map", seg([["mask", "silhouette"], ["depth", "depth"]], s.moge_output, (v) => setModeSetting(mode, "moge_output", v)), "depth holds shapes tighter"));
      rows.push(row("Strength", num(s.guide_strength, 0, 1.5, 0.05, (v) => setModeSetting(mode, "guide_strength", v))));
      rows.push(row("Ends at", num(s.guide_end, 0.1, 1, 0.05, (v) => setModeSetting(mode, "guide_end", v)), "0.6 = shapes, free finish"));
    }
    if (mode === "qwen" && task === "guide") {
      rows.push(row("Canny edges", toggle(!!s.canny, (v) => setModeSetting(mode, "canny", v)), "off for a ready map"));
      rows.push(row("Strength", num(s.guide_strength, 0, 1.5, 0.05, (v) => setModeSetting(mode, "guide_strength", v)), "1.0 strict, 0.6 loose"));
    }
    if (mode === "qwen" && task === "area") rows.push(row("Grow the mask", num(s.inpaint_grow, 0, 64, 1, (v) => setModeSetting(mode, "inpaint_grow", v)), "pixels"));
    if (mode === "qwen" && (task === "edit" || task === "combine")) {
      rows.push(row("Canvas size", toggle(!!s.canvas, (v) => setModeSetting(mode, "canvas", v)), "off = the size of picture 1"));
    }
    if (mode === "ideo" && task === "create") {
      const on = Array.isArray(s.custom_size);
      rows.push(row("Custom size", toggle(on, (v) => setModeSetting(mode, "custom_size", v ? [3072, 512] : undefined)), "wins over the canvas, up to 6:1"));
      if (on) {
        const wIn = h("input.sim-input.uc-wh", { type: "number", value: s.custom_size[0], step: 32, min: 256, max: 8192 });
        const hIn = h("input.sim-input.uc-wh", { type: "number", value: s.custom_size[1], step: 32, min: 256, max: 8192 });
        const set = () => setModeSetting(mode, "custom_size", [Math.round(Number(wIn.value) / 32) * 32, Math.round(Number(hIn.value) / 32) * 32]);
        wIn.addEventListener("change", set);
        hIn.addEventListener("change", set);
        rows.push(row("Width × height", h("div.uc-whr", wIn, h("span", "×"), hIn), "multiples of 32"));
      }
    }
    if (task === "layout") {
      const slot = mode === "moss" ? "moss_layout" : "ideo_layout";
      rows.push(row(mode === "moss" ? "Layout boxes" : "Layout builder",
        button(helper(slot, false) ? "Open the editor" : "Make the editor", "grid", "primary", () => {
          const n = sizeLayoutHelper(slot);
          if (!n) { toast(this.root, "The layout node isn't installed", "bad"); return; }
          glideTo(n);
        }), mode === "moss" ? "Draw boxes; text boxes render their text." : "Draw boxes, type each box's text. Magic Prompt stays off here."));
    }
    if (!rows.length) return null;
    return h("div.sim-panel", h("div.uc-ph", h("div.sim-h2", "Options"), h("span.sim-muted", `${MODE_NAME[mode]} · ${TASKS[task][0]}`)), ...rows);
  }

  snaprefRows(c, row, num) {
    const sr = { ...(c.snapref || {}) };
    const refs = options(this.defs, "SnapRefMoss", "reference_1");
    const modes = options(this.defs, "SnapRefMoss", "mode");
    const set = (k, v) => { sr[k] = v; setCompose("snapref", sr); };
    const out = [];
    const grid = h("div.uc-refs");
    for (let i = 1; i <= 8; i++) {
      const v = sr[`reference_${i}`] || "none";
      if (i > 1 && v === "none" && (sr[`reference_${i - 1}`] || "none") === "none") break;
      const pick = h("input", { type: "file", accept: "image/*", style: { display: "none" } });
      pick.addEventListener("change", async () => {
        const f = pick.files?.[0];
        if (!f) return;
        try { set(`reference_${i}`, await uploadFile(f, "")); } catch (e) { toast(this.root, String(e.message || e), "bad"); }
      });
      grid.appendChild(h("div.uc-ref", h("span.sim-lbl", `Picture ${i}`),
        select(withValue(refs, v).map((o) => [o, o]), v, (nv) => set(`reference_${i}`, nv)),
        iconButton("upload", "Upload a picture for this slot", () => pick.click()),
        num(sr[`weight_${i}`] ?? 1, 0, 2, 0.05, (nv) => set(`weight_${i}`, nv)), pick));
    }
    out.push(row("SnapRef pictures", grid, "from SnapRef's own folder, 1 to 8"));
    if (modes.length) out.push(row("Mode", select(withValue(modes, sr.mode || "Character").map((o) => [o, o]), sr.mode || "Character", (v) => set("mode", v))));
    out.push(row("Strength", num(sr.strength ?? 1, 0, 2, 0.05, (v) => set("strength", v))));
    out.push(row("Fidelity", num(sr.fidelity ?? 1, 0, 1, 0.05, (v) => set("fidelity", v))));
    out.push(h("div.sim-muted.uc-small", "SnapRef loads the MOSS Base model itself: 25 to 30 GB of video memory, 28 steps at CFG 4."));
    return out;
  }

  renderStage() {
    if (!this.stage) return;
    clear(this.stage);
    const last = takesNode()?.properties?.sim_last;
    const first = slotFile(1);
    const src = last?.images?.[0] ? last.images[0].url : first ? viewUrl(first) : "";
    if (src) this.stage.appendChild(h("img", { src, alt: "" }));
    else this.stage.appendChild(h("div.uc-empty", icon("photo", 34), h("span", "Your takes show up here")));
  }

  checkPanel() {
    const p = problems();
    const mode = currentMode();
    const task = this.task();
    const kids = [h("div.uc-ph", h("div.sim-h2", p.length ? "Before you render" : "Ready"), h("span.sim-muted", `${MODE_NAME[mode]} · ${TASKS[task][0]}`))];
    if (p.length) kids.push(...p.map((t) => h("div.uc-prob", icon("alert", 15), h("span", t))));
    else kids.push(h("div.uc-ok", icon("circleCheck", 15), h("span", "Everything this task needs is there.")));
    if (NEW_CELLS.has(`${mode}/${task}`)) kids.push(h("div.uc-prob.new", icon("info", 15), h("span", "New here: the MOSS AIO doesn't have it. It's MOSS Edit with the original pasted back outside the mask.")));
    if (mode === "moss" && task === "combine") kids.push(h("div.uc-prob.new", icon("info", 15), h("span", "MOSS can blend the pictures into each other. Say what each one is for (\"image 1 is the scene, image 2 is the person\"), or use Qwen or Ideogram for this.")));
    return h("div.sim-panel", ...kids);
  }
}

let styled = false;
function injectComposeStyles() {
  if (styled) return;
  styled = true;
  document.head.appendChild(h("style", { id: "stubelius-uimg-compose", text: `
.sim-uc .sim-body{display:flex;flex-direction:column;gap:18px}
.sim-uc .sim-panel{padding:18px 20px;display:flex;flex-direction:column;gap:12px}
.sim-uc .uc-ph{display:flex;align-items:center;justify-content:space-between;gap:12px}
.sim-uc .uc-tabs{display:grid;grid-template-columns:repeat(8,1fr);gap:10px}
.sim-uc .uc-tab{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px 8px;border-radius:18px;background:var(--glass);
  border:1px solid var(--stroke);color:var(--text);cursor:pointer;font-weight:600;font-size:13px}
.sim-uc .uc-tab:hover{border-color:var(--stroke2)}
.sim-uc .uc-tab.on{border:2px solid rgb(var(--ac));box-shadow:0 0 0 4px rgba(var(--ac),.14);background:linear-gradient(180deg,rgba(var(--ac),.14),transparent)}
.sim-uc .uc-tab.off{opacity:.35;cursor:not-allowed}
.sim-uc .uc-new{position:absolute;top:6px;right:8px;font-size:10px;padding:1px 6px;border-radius:8px;background:rgba(255,201,61,.2);color:rgb(255,201,61)}
.sim-uc .uc-cmd{flex-direction:row;align-items:flex-end;gap:18px;flex-wrap:wrap}
.sim-uc .uc-cg{display:flex;flex-direction:column;gap:6px}
.sim-uc .uc-mp,.sim-uc .uc-num{display:flex;align-items:center;gap:10px;min-width:200px}
.sim-uc .uc-mp .sim-range,.sim-uc .uc-num .sim-range{flex:1}
.sim-uc .uc-seedrow{display:flex;gap:8px;align-items:center}
.sim-uc .uc-seed{width:170px}
.sim-uc .uc-main{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:18px;align-items:start}
.sim-uc .uc-col{display:flex;flex-direction:column;gap:18px;min-width:0}
.sim-uc .uc-prompt{min-height:140px;resize:vertical;width:100%;box-sizing:border-box}
.sim-uc .uc-neg{min-height:54px;resize:vertical;width:100%;box-sizing:border-box}
.sim-uc .uc-small{font-size:12px}
.sim-uc .uc-slots{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.sim-uc .uc-slots.one{grid-template-columns:minmax(0,1fr)}
.sim-uc .uc-slot{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:16px;background:var(--well);border:1px solid var(--stroke)}
.sim-uc .uc-slot.need{border-color:rgba(var(--ac),.55)}
.sim-uc .uc-slab{display:flex;align-items:center;gap:8px}
.sim-uc .uc-slab .sim-muted{margin-left:auto;font-size:12px}
.sim-uc .uc-thumb{height:200px;border-radius:12px;overflow:hidden;background:var(--in-b);display:grid;place-items:center;cursor:pointer;border:1px dashed var(--stroke2)}
.sim-uc .uc-slots.one .uc-thumb{height:300px}
.sim-uc .uc-thumb.over{border-color:rgb(var(--ac))}
.sim-uc .uc-thumb img{width:100%;height:100%;object-fit:contain}
.sim-uc .uc-empty{display:flex;flex-direction:column;align-items:center;gap:8px;color:var(--text3);font-size:13px}
.sim-uc .uc-sact{display:flex;gap:8px;align-items:center;justify-content:flex-end}
.sim-uc .uc-trow{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:10px 14px;border-radius:14px;background:var(--well);border:1px solid var(--stroke)}
.sim-uc .uc-tl{display:flex;flex-direction:column;gap:2px;min-width:0}
.sim-uc .uc-tl b{font-weight:600}
.sim-uc .uc-tl .sim-muted{font-size:12px}
.sim-uc .uc-whr{display:flex;align-items:center;gap:8px}
.sim-uc .uc-wh{width:100px}
.sim-uc .uc-refs{display:flex;flex-direction:column;gap:8px;min-width:420px}
.sim-uc .uc-ref{display:grid;grid-template-columns:70px minmax(0,1fr) auto 180px;gap:10px;align-items:center}
.sim-uc .uc-ref .sim-select{width:100%;min-width:0}
.sim-uc .uc-stage{height:520px;border-radius:16px;overflow:hidden;background:var(--in-b);display:grid;place-items:center}
.sim-uc .uc-stage img{width:100%;height:100%;object-fit:contain}
.sim-uc .uc-prob,.sim-uc .uc-ok{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text2)}
.sim-uc .uc-prob svg{color:rgb(255,92,92);flex:none}
.sim-uc .uc-prob.new svg{color:rgb(255,201,61)}
.sim-uc .uc-ok svg{color:rgb(61,242,176)}
` }));
}

app.registerExtension({
  name: "StubeliusImage.ComposeWindow",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== "StubeliusImageCompose") return;
    windowOrCompact(nodeType, { name: "sim_compose", widgets: WIDGETS, create: (node) => new ComposeWindow(node), minHeight: 1000 });
  },
  async afterConfigureGraph() {
    setTimeout(() => { for (const n of app.graph?._nodes || []) if (n.comfyClass === "StubeliusImageCompose") n._sim?.render?.(); refreshThemes(); }, 80);
  },
});
