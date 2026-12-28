// Stubelius Ultimate Image · 1 Setup: the mode (MOSS, Qwen-Image 2.1, Ideogram 4.6), its model files, its
// speed-ups and defaults, your LoRAs and the look. Everything here is the AIO's own setting for that mode.
const { app } = window.comfyAPI.app;
import {
  h, clear, icon, seg, toggle, slider, select, button, iconButton, badge, toast, windowFrame, goToStep,
  injectStyles, windowOrCompact, refreshThemes, THEMES, THEME_SWATCHES, setWidget, widgetValue, fmtBytes,
} from "./uim_ui.js";
import {
  MODES, MODE_NAME, TASKS, NEEDS, DEFAULTS, missingFor, hasNode, setupNode, currentMode, modeSettings,
  setModeSetting, changed, nodeDefs, options, withValue,
} from "./uim_common.js";

const CARD_TEXT = {
  moss: "Photo-real and illustration. Edit with up to 4 pictures, SnapRef characters, depth guide, layout boxes, 4-step turbo.",
  qwen: "Native 2K. Combine up to 4 pictures, extend, ControlNet guide, inpaint, transparent PNG, the official prompt enhancer.",
  ideo: "Text and design. Magic Prompt, edit with Snapback, up to 4 pictures, layout boxes with text, sizes up to 6:1.",
};

// model pickers per mode: [key, label, node type, input name]
const MODEL_ROWS = {
  moss: [["model", "Model", "UNETLoader", "unet_name"], ["base_model", "Base (SnapRef)", "UNETLoader", "unet_name"],
    ["text_encoder", "Text encoder", "CLIPLoader", "clip_name"], ["vae", "VAE", "VAELoader", "vae_name"]],
  qwen: [["model", "Model (Turbo or Base)", "UNETLoader", "unet_name"], ["text_encoder", "Text encoder", "CLIPLoader", "clip_name"],
    ["vae", "VAE", "VAELoader", "vae_name"], ["pe_model", "Prompt enhancer", "CLIPLoader", "clip_name"]],
  ideo: [["model", "Model", "UNETLoader", "unet_name"], ["text_encoder", "Text encoder", "CLIPLoader", "clip_name"],
    ["vae", "VAE", "VAELoader", "vae_name"]],
};

class SetupWindow {
  constructor(node) {
    this.node = node;
    this.defs = null;
    injectStyles();
    injectSetupStyles();
    const f = windowFrame({ title: "Ultimate Image · Setup", subtitle: "Mode, models and speed-ups", step: 1, onStep: goToStep });
    Object.assign(this, f);
    this.root.classList.add("sim-us");
    this.status = h("div.sim-status", h("span.sim-dot"), h("span", "Ready"));
    this.head.append(h("div.sim-spacer"), this.status,
      iconButton("refresh", "Read the model folders again", () => { this.defs = null; this.load(true); }));
    this.main = h("div.us-main");
    this.body.appendChild(this.main);
    window.addEventListener("stubelius-image-changed", () => this.render());
    this.load(false);
  }

  async load(force) {
    if (!this.defs || force) {
      this.defs = await nodeDefs();
      if (force) {
        try {
          const r = await window.comfyAPI.api.api.fetchApi("/object_info");
          this.defs = r.ok ? await r.json() : this.defs;
        } catch (e) { /* keep the old list */ }
        toast(this.root, "Model folders read again");
      }
    }
    this.render();
  }

  setMode(m) {
    setWidget(setupNode(), "mode", m);
    changed("mode");
  }

  render() {
    const mode = currentMode();
    const s = modeSettings(mode);
    clear(this.main);
    const miss = missingFor(mode);
    const missFiles = this.missingFiles(mode, s);
    this.status.className = "sim-status" + (miss.length || missFiles.length ? " warn" : " ok");
    this.status.lastChild.textContent = miss.length ? "Nodes missing" : missFiles.length ? "Files missing" : `${MODE_NAME[mode]} ready`;

    // the three modes
    const cards = h("div.us-cards");
    for (const [m, name] of MODES) {
      const tasks = Object.entries(TASKS).filter(([, t]) => t[2].includes(m));
      const bad = missingFor(m).length;
      cards.appendChild(h("button.us-card", { type: "button", class: m === mode ? "on" : null, onclick: () => this.setMode(m) },
        h("div.us-art", { dataset: { mode: m } }, h("div.us-art-name", name), m === mode ? h("div.us-check", icon("check", 16)) : null),
        h("div.us-card-b",
          h("div.us-card-t", CARD_TEXT[m]),
          h("div.us-chips", ...tasks.map(([, t]) => h("span.sim-chip", icon(t[1], 13), t[0]))),
          bad ? h("div.us-warn", icon("alert", 14), `${bad} node type${bad > 1 ? "s" : ""} not installed`) : null)));
    }
    this.main.appendChild(h("div.sim-panel.us-modes", h("div.us-ph", h("div.sim-h2", "Mode"),
      h("span.sim-muted", "Each mode is one of your AIO workflows, with all of its options")), cards));

    const left = h("div.us-col"), right = h("div.us-col");
    this.main.appendChild(h("div.us-grid", left, right));

    // models
    const rows = h("div.us-models");
    for (const [key, labelText, type, input] of MODEL_ROWS[mode]) {
      const opts = options(this.defs, type, input);
      const v = s[key];
      const ok = !opts.length || opts.includes(v);
      const list = ok ? opts : [v, ...opts];
      rows.appendChild(h("div.us-mrow", { class: ok ? null : "bad" },
        h("span.us-mlabel", labelText),
        select(list.map((o) => [o, o]), v, (nv) => setModeSetting(mode, key, nv)),
        ok ? null : h("span.us-mmiss", { title: "Not in your models folder: pick another file or download it" }, icon("alert", 14), "missing")));
    }
    left.appendChild(h("div.sim-panel", h("div.us-ph", h("div.sim-h2", "Models"), h("span.sim-muted", "the AIO's files are the defaults")), rows));

    // speed-ups and tools
    left.appendChild(h("div.sim-panel", h("div.us-ph", h("div.sim-h2", "Speed-ups and tools")), ...this.tools(mode, s)));

    // sampling
    right.appendChild(h("div.sim-panel", h("div.us-ph", h("div.sim-h2", "Sampling"), h("span.sim-muted", "Create; Edit and SnapRef keep their own")),
      ...this.sampling(mode, s)));

    // LoRAs
    right.appendChild(this.loras(mode, s));

    // missing nodes
    if (miss.length) {
      right.appendChild(h("div.sim-panel.us-miss", h("div.us-ph", h("div.sim-h2", "Not installed")),
        ...miss.map(([t, pack, what]) => h("div.us-mrow", h("span.us-mlabel", what), h("span.sim-mono", t), h("span.sim-muted", pack)))));
    }
    const fmiss = (NEEDS.finish || []).filter(([t]) => !hasNode(t));
    if (fmiss.length) {
      right.appendChild(h("div.sim-panel.us-miss", h("div.us-ph", h("div.sim-h2", "Finish upscalers")),
        ...fmiss.map(([t, pack, what]) => h("div.us-mrow", h("span.us-mlabel", what), h("span.sim-muted", `needs ${pack}`)))));
    }

    // look
    right.appendChild(this.look());
    this.foot.replaceChildren(h("span.sim-muted", "Next:"), h("button.sim-link", { type: "button", onclick: () => goToStep(2) }, "2 Compose"),
      h("span.sim-muted", "the task, the prompt and the pictures"));
    this.fit?.();
  }

  missingFiles(mode, s) {
    const out = [];
    for (const [key, , type, input] of MODEL_ROWS[mode]) {
      const opts = options(this.defs, type, input);
      if (opts.length && !opts.includes(s[key])) out.push(key);
    }
    return out;
  }

  row(labelText, control, hint) {
    return h("div.us-trow", h("div.us-tlabel", h("b", labelText), hint ? h("span.sim-muted", hint) : null), control);
  }

  tog(mode, s, key, labelText, hint) {
    return this.row(labelText, toggle(!!s[key], (v) => setModeSetting(mode, key, v)), hint);
  }

  tools(mode, s) {
    if (mode === "moss") {
      return [
        this.tog(mode, s, "turbo", "Turbo (4-step LoRA)", "Create only. CFG 1, 4 steps at 1 MP, 6 at 1.5 MP, 8 at 4 MP"),
        s.turbo ? this.row("Turbo steps", seg([[4, "4"], [6, "6"], [8, "8"]], s.turbo_steps, (v) => setModeSetting(mode, "turbo_steps", v))) : null,
        s.turbo ? this.tog(mode, s, "variety", "Turbo variety (ReDiverse)", "More different seeds; a new prompt takes about 3 min") : null,
        this.tog(mode, s, "enhancer", "Prompt enhancer", "Create only, the official skill on the same text encoder"),
        this.tog(mode, s, "slg", "Skip layer guidance (layer 22)", "On in the AIO"),
      ].filter(Boolean);
    }
    if (mode === "qwen") {
      return [
        this.tog(mode, s, "turbo", "Turbo (8-step schedule)", "Off = Base: steps from Sampling"),
        this.tog(mode, s, "turbo_lora_on", "Turbo LoRA on a Base file", "Only with the Base model file and Turbo on"),
        this.tog(mode, s, "enhancer", "Prompt enhancer (PE)", "Rewrites the prompt, thinking off"),
        this.tog(mode, s, "rgba", "Transparent PNG", "The RGBA prompt wrapper; PNG keeps the alpha"),
        this.tog(mode, s, "canvas", "Canvas size", "Off = the size of picture 1 (Edit, Combine)"),
      ];
    }
    return [
      this.tog(mode, s, "magic", "Magic Prompt", "Writes the JSON caption, +13-15 s. Off for Layout"),
      this.tog(mode, s, "low_vram", "Low VRAM (KJ)", "Chunks the feed-forward, a little slower"),
    ];
  }

  sampling(mode, s) {
    const num = (key, min, max, step) => {
      const out = h("b.sim-mono", String(s[key]));
      const sl = slider({ min, max, step, value: s[key], onInput: (v) => { out.textContent = String(v); },
        onChange: (v) => setModeSetting(mode, key, v) });
      return h("div.us-num", sl, out);
    };
    if (mode === "moss") {
      const samplers = options(this.defs, "KSamplerSelect", "sampler_name");
      return [
        this.row("Steps", num("steps", 4, 80, 1), "official 50, the AIO 30"),
        this.row("CFG", num("cfg", 1, 8, 0.1), "official 3, the AIO 3.5"),
        this.row("Sampler", select(withValue(samplers, s.sampler).map((o) => [o, o]), s.sampler, (v) => setModeSetting(mode, "sampler", v))),
      ];
    }
    if (mode === "qwen") return [this.row("Base steps", num("steps", 8, 60, 1), "Turbo uses its own 8")];
    return [this.row("Steps", num("steps", 4, 40, 1), "the 4.6 preset is 12")];
  }

  loras(mode, s) {
    const list = Array.isArray(s.loras) ? s.loras : [];
    const all = options(this.defs, "LoraLoaderModelOnly", "lora_name");
    const set = (next) => setModeSetting(mode, "loras", next.length ? next : undefined);
    const rows = list.map((l, i) => h("div.us-lrow",
      toggle(l.on !== false, (v) => set(list.map((x, j) => (j === i ? { ...x, on: v } : x)))),
      select((all.includes(l.lora) ? all : [l.lora, ...all]).map((o) => [o, o]), l.lora, (v) => set(list.map((x, j) => (j === i ? { ...x, lora: v } : x)))),
      h("div.us-num", slider({ min: -2, max: 2, step: 0.05, value: l.strength ?? 1,
        onChange: (v) => set(list.map((x, j) => (j === i ? { ...x, strength: v } : x))) }), h("b.sim-mono", String(l.strength ?? 1))),
      iconButton("trash", "Remove", () => set(list.filter((_, j) => j !== i)))));
    const add = button("Add a LoRA", "plus", "", () => {
      if (!all.length) { toast(this.root, "No LoRA files found", "bad"); return; }
      set([...list, { on: true, lora: all[0], strength: 1 }]);
    });
    return h("div.sim-panel", h("div.us-ph", h("div.sim-h2", `Your LoRAs · ${MODE_NAME[mode]}`),
      h("span.sim-muted", "one list per mode")), ...rows, h("div", add));
  }

  look() {
    const cur = this.node.properties?.sim_theme || "ComfyUI default";
    const grid = h("div.us-themes");
    for (const name of Object.keys(THEMES)) {
      const [stripe, dots] = THEME_SWATCHES[name];
      grid.appendChild(h("button.us-theme", { type: "button", class: name === cur ? "on" : null, onclick: () => {
        this.node.properties = this.node.properties || {};
        this.node.properties.sim_theme = name;
        refreshThemes();
        this.render();
      } }, h("div.us-stripe", { style: { background: stripe } }),
      h("div.us-dots", ...dots.map((c) => h("span", { style: { background: c } }))), h("b", name)));
    }
    return h("div.sim-panel", h("div.us-ph", h("div.sim-h2", "Look")), grid);
  }
}

let styled = false;
function injectSetupStyles() {
  if (styled) return;
  styled = true;
  document.head.appendChild(h("style", { id: "stubelius-uimg-setup", text: `
.sim-us .us-main{display:flex;flex-direction:column;gap:20px}
.sim-us .sim-panel{padding:20px 22px;display:flex;flex-direction:column;gap:14px}
.sim-us .us-ph{display:flex;align-items:center;justify-content:space-between;gap:12px}
.sim-us .us-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.sim-us .us-card{border-radius:20px;overflow:hidden;background:var(--glass);border:1px solid var(--stroke);padding:0;text-align:left;display:flex;
  flex-direction:column;color:var(--text);cursor:pointer}
.sim-us .us-card:hover{border-color:var(--stroke2)}
.sim-us .us-card.on{border:2px solid rgb(var(--ac));box-shadow:0 0 0 5px rgba(var(--ac),.15),0 18px 50px rgba(var(--ac),.28)}
.sim-us .us-art{position:relative;height:118px;background:radial-gradient(120% 90% at 20% 0%,rgba(var(--ac),.24),transparent 60%),
  radial-gradient(90% 80% at 100% 100%,rgba(var(--ac2),.18),transparent 60%),var(--in-b)}
.sim-us .us-art[data-mode="qwen"]{background:radial-gradient(120% 90% at 80% 0%,rgba(63,213,255,.24),transparent 60%),
  radial-gradient(90% 80% at 0% 100%,rgba(143,123,255,.2),transparent 60%),var(--in-b)}
.sim-us .us-art[data-mode="ideo"]{background:radial-gradient(120% 90% at 50% 0%,rgba(255,201,61,.22),transparent 60%),
  radial-gradient(90% 80% at 100% 100%,rgba(var(--ac),.16),transparent 60%),var(--in-b)}
.sim-us .us-art-name{position:absolute;left:18px;bottom:14px;font-family:var(--fh);font-weight:700;font-size:28px;color:#fff;text-shadow:0 4px 20px rgba(0,0,0,.6)}
.sim-us .us-check{position:absolute;right:12px;top:12px;width:28px;height:28px;border-radius:50%;background:var(--brand);color:var(--on);display:grid;place-items:center}
.sim-us .us-card-b{padding:14px 16px 16px;display:flex;flex-direction:column;gap:10px}
.sim-us .us-card-t{color:var(--text2);font-size:13px;line-height:1.45;min-height:38px}
.sim-us .us-chips{display:flex;flex-wrap:wrap;gap:6px}
.sim-us .us-warn{display:flex;align-items:center;gap:6px;color:rgb(255,92,92);font-size:12px}
.sim-us .us-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:start}
.sim-us .us-col{display:flex;flex-direction:column;gap:20px;min-width:0}
.sim-us .us-models{display:flex;flex-direction:column;gap:10px}
.sim-us .us-mrow{display:grid;grid-template-columns:150px minmax(0,1fr) auto;gap:12px;align-items:center}
.sim-us .us-mrow .sim-select{width:100%;min-width:0}
.sim-us .us-mrow.bad .sim-select{border-color:rgba(255,92,92,.7)}
.sim-us .us-mlabel{color:var(--text2);font-size:13px}
.sim-us .us-mmiss{display:flex;align-items:center;gap:4px;color:rgb(255,92,92);font-size:12px}
.sim-us .us-trow{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:10px 14px;border-radius:14px;background:var(--well);
  border:1px solid var(--stroke)}
.sim-us .us-tlabel{display:flex;flex-direction:column;gap:2px;min-width:0}
.sim-us .us-tlabel b{font-weight:600}
.sim-us .us-tlabel .sim-muted{font-size:12px}
.sim-us .us-num{display:flex;align-items:center;gap:10px;min-width:220px}
.sim-us .us-num .sim-range{flex:1}
.sim-us .us-num b{min-width:36px;text-align:right}
.sim-us .us-lrow{display:grid;grid-template-columns:auto minmax(0,1fr) 220px auto;gap:12px;align-items:center}
.sim-us .us-lrow .sim-select{width:100%;min-width:0}
.sim-us .us-miss{border-color:rgba(255,92,92,.45)}
.sim-us .us-themes{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.sim-us .us-theme{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:14px;background:var(--glass);border:1px solid var(--stroke);
  color:var(--text);text-align:left;cursor:pointer}
.sim-us .us-theme.on{border:2px solid rgb(var(--ac))}
.sim-us .us-stripe{height:8px;border-radius:4px}
.sim-us .us-dots{display:flex;gap:5px}
.sim-us .us-dots span{width:12px;height:12px;border-radius:50%}
.sim-us .us-theme b{font-weight:600;font-size:13px}
` }));
}

app.registerExtension({
  name: "StubeliusImage.SetupWindow",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== "StubeliusImageSetup") return;
    windowOrCompact(nodeType, { name: "sim_setup", widgets: ["mode", "setup"], create: (node) => new SetupWindow(node), minHeight: 900 });
  },
  async afterConfigureGraph() {
    setTimeout(() => { for (const n of window.comfyAPI.app.app.graph?._nodes || []) if (n.comfyClass === "StubeliusImageSetup") n._sim?.render?.(); refreshThemes(); }, 60);
  },
});
