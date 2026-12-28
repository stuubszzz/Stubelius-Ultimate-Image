// Stubelius Ultimate Image: what the four windows share. Modes and tasks (the same table as uimg_graph.py), the
// JSON the Setup and Compose nodes carry, the helper nodes behind the Compose window (one LoadImage per picture slot,
// so ComfyUI's own upload, preview and mask editor work on them, plus the two layout box editors), and queueing.
const { app } = window.comfyAPI.app;
const { api } = window.comfyAPI.api;
import { nodesOfType, widget, widgetValue, setWidget, graphNodes } from "./uim_ui.js";

export const MODES = [
  ["moss", "MOSS"], ["qwen", "Qwen-Image 2.1"], ["ideo", "Ideogram 4.6"],
];
export const MODE_NAME = Object.fromEntries(MODES);

// task: [label, icon, modes that have it, one line]
export const TASKS = {
  create: ["Create", "sparkles", ["moss", "qwen", "ideo"], "A new picture from the prompt"],
  edit: ["Edit", "wand", ["moss", "qwen", "ideo"], "Change picture 1 the way the prompt says"],
  combine: ["Combine", "layers", ["moss", "qwen", "ideo"], "Picture 1 with people, things or a style from 2 to 4"],
  character: ["Character", "user", ["moss"], "The same character from 1 to 8 pictures (SnapRef)"],
  area: ["Fix an area", "target", ["moss", "qwen", "ideo"], "Paint a mask on picture 1, only that part changes"],
  extend: ["Extend", "maximize", ["qwen"], "Picture 1 on a bigger canvas"],
  guide: ["Guide", "scan", ["moss", "qwen"], "Pose and layout from a control picture"],
  layout: ["Layout", "grid", ["moss", "ideo"], "Boxes that say what goes where, text included"],
};
export const NEW_CELLS = new Set(["moss/area"]);          // not in the AIO it comes from
export const EDIT_LIKE = new Set(["edit", "combine", "area"]);

// Picture slots a task uses: [slot, label, required]
export function slotsFor(mode, task) {
  if (task === "guide") return [["control", "Control picture", true]];
  if (task === "create" || task === "layout" || task === "character") return [];
  if (task === "edit") return [[1, "Picture to edit", true], ...(mode === "qwen" ? [] : [])];
  if (task === "area") return [[1, "Picture to fix (paint the mask)", true]];
  if (task === "extend") return [[1, "Picture to extend", true]];
  if (task === "combine") return [[1, "Picture 1", true], [2, "Picture 2", true], [3, "Picture 3", false], [4, "Picture 4", false]];
  return [];
}

// Defaults the windows show (the AIOs' own; uimg_graph.DEFAULTS has the same values)
export const DEFAULTS = {
  moss: {
    model: "moss_image_sft_int8_convrot.safetensors", base_model: "moss_image_base_bf16.safetensors",
    text_encoder: "moss_te_heretic_full_int8_convrot.safetensors", vae: "flux2-vae_small.safetensors",
    aspect: "9:16 (Portrait Widescreen)", megapixels: 1, steps: 30, cfg: 3.5, sampler: "res_2s", scheduler: "simple",
    edit_lora: "moss_image_edit_lora_rank_64_bf16.safetensors", turbo_lora: "moss_image_sft_4step_v2.0.safetensors",
    depth_lora: "moss_image_color_depth_control.safetensors", moge_model: "moge_3_vitl_fp16.safetensors",
    snapref_adapter: "snapref_moss_v4_fp8.safetensors",
    slg: true, turbo: false, turbo_steps: 6, variety: false, enhancer: false,
    guide_source: "photo", moge_output: "mask", guide_strength: 1, guide_end: 0.6, use_mask: null,
  },
  qwen: {
    model: "qwen_image_2.1_turbo_int8_convrot.safetensors", text_encoder: "qwen3vl_8b_heretic_1.3.0_int8convrot.safetensors",
    vae: "qwen_image_2.1_vae_bf16.safetensors", pe_model: "qwen3.5_9b_qwen_image_2.1_pe_t2i.int8_convrot.safetensors",
    turbo_lora: "Qwen2.1\\qwen_image_2.1_turbo_lora_avg_rank_178_bf16.safetensors",
    controlnet: "qwen_image_2.1_fun_controlnet_union_int8_convrot.safetensors",
    aspect: "1:1 (Square)", megapixels: 4, turbo: true, turbo_lora_on: false, steps: 30, canvas: true, rgba: false,
    enhancer: false, canny: true, guide_strength: 1, inpaint_grow: 8,
  },
  ideo: {
    model: "ideogram_4.6_int8_convrot.safetensors", text_encoder: "qwen3vl_8b_int8_convrot.safetensors",
    vae: "flux2-vae.safetensors", magic_lora: "qwen3vl_8b_ideogram_4.6_magic_prompt_lora_bf16.safetensors", aspect: "16:9 (Widescreen)", megapixels: 2, steps: 12, magic: true, low_vram: false,
    custom_size: null,
  },
};

// The model files of a mode: [setting, label, loader node, its input, what uses it, (task, settings) -> needed now]
export const TURBO_TASKS = new Set(["create", "guide", "layout"]);
const LORA = ["LoraLoaderModelOnly", "lora_name"];
export const FILES = {
  moss: [
    ["model", "Model", "UNETLoader", "unet_name", "", (t) => t !== "character"],
    ["text_encoder", "Text encoder", "CLIPLoader", "clip_name", "", () => true],
    ["vae", "VAE", "VAELoader", "vae_name", "", () => true],
    ["base_model", "Base model", "UNETLoader", "unet_name", "Character", (t) => t === "character"],
    ["snapref_adapter", "SnapRef", "SnapRefMoss", "adapter", "Character", (t) => t === "character"],
    ["edit_lora", "Edit LoRA", ...LORA, "Edit, Combine, Fix an area", (t) => EDIT_LIKE.has(t)],
    ["turbo_lora", "Turbo LoRA", ...LORA, "Turbo", (t, s) => s.turbo && TURBO_TASKS.has(t)],
    ["depth_lora", "Depth LoRA", ...LORA, "Guide", (t) => t === "guide"],
    ["moge_model", "MoGe", "LoadMoGeModel", "model_name", "Guide from a photo", (t, s) => t === "guide" && s.guide_source === "photo"]],
  qwen: [
    ["model", "Model (Turbo or Base)", "UNETLoader", "unet_name", "", () => true],
    ["text_encoder", "Text encoder", "CLIPLoader", "clip_name", "", () => true],
    ["vae", "VAE", "VAELoader", "vae_name", "", () => true],
    ["controlnet", "ControlNet", "ModelPatchLoader", "name", "Guide, Fix an area", (t) => t === "guide" || t === "area"],
    ["pe_model", "Prompt enhancer", "CLIPLoader", "clip_name", "Prompt enhancer", (t, s) => !!s.enhancer],
    ["turbo_lora", "Turbo LoRA", ...LORA, "Turbo on a Base file", (t, s) => !!s.turbo_lora_on]],
  ideo: [
    ["model", "Model", "UNETLoader", "unet_name", "", () => true],
    ["text_encoder", "Text encoder", "CLIPLoader", "clip_name", "", () => true],
    ["vae", "VAE", "VAELoader", "vae_name", "", () => true],
    ["magic_lora", "Magic Prompt LoRA", "LoraLoader", "lora_name", "Magic Prompt", (t, s) => !!s.magic && t !== "layout"]],
};
// The same encoder under another name, used when the default isn't there (uimg_graph.ALTERNATIVES)
const ALTERNATIVES = {
  "moss_te_heretic_full_int8_convrot.safetensors": ["qwen3.5_9b_int8_convrot.safetensors"],
  "qwen3vl_8b_heretic_1.3.0_int8convrot.safetensors": ["qwen3vl_8b_int8_convrot.safetensors"],
};
const baseName = (f) => String(f).replace(/\\/g, "/").split("/").pop().toLowerCase();

// The file as this ComfyUI lists it: the same name, the same file in another subfolder, or its stock twin
export function findFile(list, name) {
  if (list.includes(name)) return name;
  for (const want of [name, ...(ALTERNATIVES[baseName(name)] || [])]) {
    const hit = list.find((f) => baseName(f) === baseName(want));
    if (hit) return hit;
  }
  return null;
}

// [row, missing?] for each file of the mode; a loader ComfyUI doesn't have is the node check's business
export function fileRows(mode, s = modeSettings(mode)) {
  return FILES[mode].map((row) => {
    const [key, , type, input] = row;
    if (!defs?.[type]) return { row, list: [], value: s[key], missing: false };
    const list = options(defs, type, input);
    const hit = findFile(list, s[key]);
    return { row, list, value: hit || s[key], missing: !hit };
  });
}

// The sampler RES4LYF brings (MOSS's default), or any other one this ComfyUI doesn't list
export function samplerMissing(mode, s = modeSettings(mode)) {
  if (mode !== "moss" || !defs?.KSamplerSelect) return "";
  return options(defs, "KSamplerSelect", "sampler_name").includes(s.sampler) ? "" : s.sampler;
}
export const samplerHelp = (name) => `${/^res_/.test(name) ? `${name} comes with the RES4LYF pack: install it,` : `${name} isn't installed:`} or pick another sampler in Setup (euler works without it).`;

// Node types each mode needs, by pack, and when: (task, settings, compose) -> needed now
const always = () => true;
const loras = (t, s) => Array.isArray(s.loras) && s.loras.some((l) => l.on !== false);
const masked = (t, s, c) => t === "area" || ((t === "edit" || t === "combine") && c.use_mask === true);
export const NEEDS = {
  moss: [["SnapRefMoss", "ComfyUI-SnapRef-Moss", "Character", (t) => t === "character"],
    ["ReDiverseApply", "ComfyUI-ReDiverse", "Turbo variety", (t, s) => TURBO_TASKS.has(t) && s.turbo && s.variety],
    ["MOSSImageControl", "ComfyUI 0.50 or newer", "Guide", (t) => t === "guide"],
    ["LoadMoGeModel", "ComfyUI 0.50 or newer", "Guide", (t, s) => t === "guide" && s.guide_source === "photo"],
    ["GrowMaskWithBlur", "ComfyUI-KJNodes", "Fix an area", masked],
    ["CreateBoundingBoxes", "ComfyUI 0.50 or newer", "Layout", (t) => t === "layout"],
    ["Power Lora Loader (rgthree)", "rgthree-comfy", "LoRAs", always]],
  qwen: [["TextEncodeQwenImage21", "ComfyUI 0.50 or newer", "everything", always],
    ["ZImageFunControlnet", "ComfyUI 0.50 or newer", "Guide, Fix an area", (t) => t === "guide" || t === "area"],
    ["Power Lora Loader (rgthree)", "rgthree-comfy", "LoRAs", always]],
  ideo: [["Ideogram46MagicPrompt", "ComfyUI 0.50 or newer", "Magic Prompt", (t, s) => !!s.magic && t !== "layout"],
    ["Ideogram4PromptBuilderKJ", "ComfyUI-KJNodes", "Layout", (t) => t === "layout"],
    ["Ideogram4OptimizationsKJ", "ComfyUI-KJNodes", "Low VRAM", (t, s) => !!s.low_vram],
    ["GrowMaskWithBlur", "ComfyUI-KJNodes", "Fix an area", masked],
    ["Power Lora Loader (rgthree)", "rgthree-comfy", "LoRAs", always]],
  finish: [["DLSS5EnhanceImages", "ComfyUI-DLSS5-Enhancer", "DLSS 5"], ["RTXVideoSuperResolution", "ComfyUI_NVIDIA_RTX_Nodes", "RTX VSR"]],
};

export function hasNode(type) {
  return !!(window.LiteGraph?.registered_node_types?.[type]);
}

// Every node type of the mode that isn't installed (the Setup window lists them all)
export function missingFor(mode) {
  return (NEEDS[mode] || []).filter(([t]) => !hasNode(t));
}

// The ones the task in use needs now (Compose stops on these only)
export function missingNow(mode, task, s, c) {
  return (NEEDS[mode] || []).filter(([t, , , when]) => !hasNode(t) && (!when || when(task, s, c)));
}

// ------------------------------------------------------------------------------------------- the nodes

export const setupNode = () => nodesOfType("StubeliusImageSetup")[0] || null;
export const composeNode = () => nodesOfType("StubeliusImageCompose")[0] || null;
export const takesNode = () => nodesOfType("StubeliusImageTakes")[0] || null;
export const finishNode = () => nodesOfType("StubeliusImageFinish")[0] || null;

export function readJSON(node, name) {
  try {
    const v = JSON.parse(widgetValue(node, name, "{}") || "{}");
    return v && typeof v === "object" ? v : {};
  } catch (e) {
    return {};
  }
}

export function writeJSON(node, name, obj) {
  setWidget(node, name, JSON.stringify(obj, null, 1));
}

export function currentMode() {
  return widgetValue(setupNode(), "mode", "moss") || "moss";
}

// The mode's settings: the AIO defaults with the Setup window's changes on top
export function modeSettings(mode = currentMode()) {
  const s = readJSON(setupNode(), "setup");
  return { ...DEFAULTS[mode], ...(s[mode] || {}) };
}

export function setModeSetting(mode, key, value) {
  const node = setupNode();
  if (!node) return;
  const s = readJSON(node, "setup");
  s[mode] = { ...(s[mode] || {}) };
  if (value === undefined || JSON.stringify(value) === JSON.stringify(DEFAULTS[mode][key])) delete s[mode][key];
  else s[mode][key] = value;
  writeJSON(node, "setup", s);
  changed("setup");
}

export function changed(what) {
  window.dispatchEvent(new CustomEvent("stubelius-image-changed", { detail: { what } }));
}

// ------------------------------------------------------------------------------------------- helper nodes

// The helper node for a slot ("1".."4", "control", "moss_layout", "ideo_layout"), made on first use behind the
// Compose window, collapsed. Not wired to anything, so ComfyUI never runs it: the Compose node reads its value.
export function helper(slot, make = true) {
  const g = app.graph;
  const found = graphNodes(g).find((n) => n.properties?.sim_slot === String(slot));
  if (found || !make) return found || null;
  const type = slot === "moss_layout" ? "CreateBoundingBoxes" : slot === "ideo_layout" ? "Ideogram4PromptBuilderKJ" : "LoadImage";
  if (!hasNode(type)) return null;
  const n = window.LiteGraph.createNode(type);
  if (!n) return null;
  n.properties = { ...(n.properties || {}), sim_slot: String(slot) };
  n.title = slot === "moss_layout" ? "Layout boxes (MOSS)" : slot === "ideo_layout" ? "Layout (Ideogram)"
    : slot === "control" ? "Control picture" : `Picture ${slot}`;
  const c = composeNode();
  const i = ["1", "2", "3", "4", "control", "moss_layout", "ideo_layout"].indexOf(String(slot));
  n.pos = c ? [c.pos[0] + 48, c.pos[1] + 140 + Math.max(0, i) * 56] : [0, 0];
  g.add(n);
  n.flags = { ...(n.flags || {}), collapsed: true };
  return n;
}

export function slotFile(slot) {
  const n = helper(slot, false);
  const v = widgetValue(n, "image", "");
  return v && v !== "example.png" ? v : "";
}

export function setSlotFile(slot, name) {
  const n = helper(slot, true);
  if (!n) return false;
  const w = widget(n, "image");
  if (!w) return false;
  if (name && w.options?.values && !w.options.values.includes(name)) w.options.values.push(name);
  setWidget(n, "image", name || "");
  return true;
}

// /view URL for a LoadImage value ("sub/name.png", "name.png [output]")
export function viewUrl(value) {
  if (!value) return "";
  let type = "input";
  let v = String(value);
  const m = v.match(/^(.*) \[(input|output|temp)\]$/);
  if (m) { v = m[1]; type = m[2]; }
  const cut = v.lastIndexOf("/");
  const sub = cut >= 0 ? v.slice(0, cut) : "";
  const file = cut >= 0 ? v.slice(cut + 1) : v;
  return api.apiURL(`/view?filename=${encodeURIComponent(file)}&type=${type}&subfolder=${encodeURIComponent(sub)}`);
}

export async function uploadFile(file, subfolder = "StubeliusImage") {
  const body = new FormData();
  body.append("image", file);
  body.append("subfolder", subfolder);
  const r = await api.fetchApi("/upload/image", { method: "POST", body });
  if (r.status !== 200) throw new Error(`upload failed (${r.status})`);
  const d = await r.json();
  return d.subfolder ? `${d.subfolder}/${d.name}` : d.name;
}

export async function uploadTo(slot, file) {
  const name = await uploadFile(file);
  setSlotFile(slot, name);
  return name;
}

// The mask editor on a slot's helper node. Resolves when the editor is closed (the node's value is then the
// painted file, its alpha = the mask).
export async function paintMask(slot) {
  const n = helper(slot, false);
  if (!n || !slotFile(slot)) throw new Error("Add the picture first");
  const before = slotFile(slot);
  app.canvas.selectNode(n);
  await app.extensionManager.command.execute("Comfy.MaskEditor.OpenMaskEditor");
  await new Promise((resolve) => {
    let seen = false;
    const t = setInterval(() => {
      const open = document.querySelector("[role=dialog] canvas");
      if (open) seen = true;
      if (seen && !open) { clearInterval(t); resolve(); }
    }, 300);
    setTimeout(() => { clearInterval(t); resolve(); }, 30 * 60 * 1000);
  });
  return slotFile(slot) !== before;
}

export const hasMask = (slot) => /clipspace-painted-masked|clipspace-mask/.test(slotFile(slot));

// ------------------------------------------------------------------------------------------- compose state

// Compose JSON = task options; pictures and layouts are copied in from the helper nodes before each queue
export function composeState() {
  return readJSON(composeNode(), "compose");
}

export function setCompose(key, value) {
  const node = composeNode();
  if (!node) return;
  const s = readJSON(node, "compose");
  if (value === undefined || value === null) delete s[key];
  else s[key] = value;
  writeJSON(node, "compose", s);
  changed("compose");
}

const LAYOUT_KEYS = ["high_level_description", "background", "style", "aesthetics", "lighting", "medium",
  "style_palette_data", "elements_data", "bg_brightness", "import_mode", "output_format", "coord_mode", "bbox_order"];

// Pictures and layout from the helper nodes into the Compose node's JSON, for the task in use
export function syncHelpers() {
  const node = composeNode();
  if (!node) return;
  const mode = currentMode();
  const task = widgetValue(node, "task", "create");
  const s = readJSON(node, "compose");
  const images = {};
  for (const [slot] of slotsFor(mode, task)) {
    const f = slotFile(slot);
    if (f) images[slot] = f;
  }
  s.images = images;
  if (mode === "qwen" || !(task === "edit" || task === "combine")) delete s.use_mask;
  delete s.layout;
  delete s.layout_size;
  delete s.layout_builder;
  if (task === "layout" && mode === "moss") {
    const h = helper("moss_layout", false);
    const st = h && widgetValue(h, "editor_state");
    const v = st && (st.__value__ ?? st);
    if (Array.isArray(v)) s.layout = v;
    const w = widgetValue(h, "width"), hh = widgetValue(h, "height");
    if (w && hh) s.layout_size = [w, hh];
  }
  if (task === "layout" && mode === "ideo") {
    const h = helper("ideo_layout", false);
    if (h) {
      const lb = {};
      for (const k of LAYOUT_KEYS) {
        const w = (h.widgets || []).find((x) => x.name === k);
        if (w) lb[k] = w.value;
      }
      // the dynamic "style" combo keeps its own sub-value in a widget named style.<key>
      for (const w of h.widgets || []) if (w.name?.startsWith("style.")) lb[w.name] = w.value;
      s.layout_builder = lb;
    }
  }
  const text = JSON.stringify(s, null, 1);
  if (widgetValue(node, "compose") !== text) setWidget(node, "compose", text);
}

// What stops a render, in the window's words (same rules as uimg_graph.check)
export function problems() {
  const out = [];
  const node = composeNode();
  if (!setupNode()) out.push("The Setup node is missing.");
  if (!node) return ["The Compose node is missing."];
  const mode = currentMode();
  const task = widgetValue(node, "task", "create");
  if (!TASKS[task][2].includes(mode)) out.push(`${TASKS[task][0]} isn't in ${MODE_NAME[mode]}.`);
  for (const [slot, label, req] of slotsFor(mode, task)) if (req && !slotFile(slot)) out.push(`Add ${label.toLowerCase()}.`);
  if (task === "area" && !hasMask(1)) out.push("Paint the mask on picture 1.");
  if (task === "character") {
    const refs = composeState().snapref || {};
    if (![1, 2, 3, 4, 5, 6, 7, 8].some((i) => refs[`reference_${i}`] && refs[`reference_${i}`] !== "none")) out.push("Pick at least one SnapRef picture.");
  }
  if (task === "layout" && mode === "moss") {
    const hl = helper("moss_layout", false);
    const st = hl && widgetValue(hl, "editor_state");
    const v = st && (st.__value__ ?? st);
    if (!Array.isArray(v) || !v.length) out.push("Draw at least one layout box.");
  }
  if (task === "layout" && mode === "ideo" && !helper("ideo_layout", false)) out.push("Fill in the layout first.");
  const miss = missingNow(mode, task, modeSettings(mode), composeState());
  if (miss.length) out.push(`Not installed: ${miss.map((m) => m[1]).filter((v, i, a) => a.indexOf(v) === i).join(", ")}.`);
  const s = modeSettings(mode);
  for (const { row, value, missing } of fileRows(mode, s)) if (missing && row[5](task, s)) out.push(`Missing file: ${value} (${row[1]}). Pick another one in Setup or download it.`);
  const smp = samplerMissing(mode, s);
  if (smp) out.push(samplerHelp(smp));
  return out;
}

// ------------------------------------------------------------------------------------------- queueing

// Render: the takes, with the finish held. Finish: only the Finish node (Compose and Takes come from cache).
export async function render() {
  syncHelpers();
  const f = finishNode();
  if (f) setWidget(f, "hold", true);
  const r = await queue();
  changed("queued");            // the seed may have moved on (control after generate)
  return r;
}

// Only the Finish node runs, on the picked take's saved file: nothing upstream is asked for (its inputs are lazy),
// so a changed seed, prompt or setting doesn't render the takes again, and an earlier run's take can be finished.
export async function finish(take, mode) {
  const f = finishNode();
  if (!f) return { ok: false, why: "the Finish node is missing" };
  if (!take?.filename) return { ok: false, why: "no take picked" };
  const fin = readJSON(f, "finish");
  fin.source = { filename: take.filename, subfolder: take.subfolder || "", type: take.type || "output", mode, seed: take.seed ?? 0 };
  writeJSON(f, "finish", fin);
  setWidget(f, "hold", false);
  let r;
  try {
    r = await queue([String(f.id)]);
  } finally {
    setWidget(f, "hold", true);
    delete fin.source;
    writeJSON(f, "finish", fin);
  }
  return r;
}

async function queue(targets) {
  try {
    const ok = await app.queuePrompt(0, 1, targets);
    if (ok === false) {
      const nodes = Object.keys(app.lastNodeErrors || {}).map((id) => app.graph?.getNodeById?.(id)).filter(Boolean);
      return { ok: false, why: nodes.length ? `ComfyUI stopped at ${nodes.slice(0, 2).map((n) => n.title || n.type).join(", ")}` : "ComfyUI didn't take it" };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, why: String(e?.message || e) };
  }
}

// ComfyUI's own Run button: the pictures still come from the helper nodes
const _g2p = app.graphToPrompt;
if (_g2p && !app.__simWrapped) {
  app.__simWrapped = true;
  app.graphToPrompt = async function () {
    try { syncHelpers(); } catch (e) { console.warn("[Ultimate Image] sync:", e); }
    return _g2p.apply(this, arguments);
  };
}

// File lists for model pickers (from ComfyUI's node definitions)
let defs = null;
export async function nodeDefs(again = false) {
  if (defs && !again) return defs;
  try {
    const r = await api.fetchApi("/object_info");
    defs = r.ok ? await r.json() : defs || {};
  } catch (e) {
    defs = defs || {};
  }
  return defs;
}

export function options(defsObj, type, input) {
  const d = defsObj?.[type]?.input;
  const spec = d?.required?.[input] || d?.optional?.[input];
  if (!spec) return [];
  if (Array.isArray(spec[0])) return spec[0];
  return spec[1]?.options || [];
}

// The Takes and Finish windows show the pictures: ComfyUI's own preview under the node is switched off
export function noNativePreview(nodeType) {
  const created = nodeType.prototype.onNodeCreated;
  nodeType.prototype.onNodeCreated = function () {
    const r = created ? created.apply(this, arguments) : undefined;
    Object.defineProperty(this, "imgs", { get: () => undefined, set: () => {}, configurable: true });
    return r;
  };
}

// A picker's list with the current value in it (a file or sampler the server doesn't list stays visible)
export function withValue(list, v) {
  const l = Array.isArray(list) ? list : [];
  return v === undefined || v === null || v === "" || l.includes(v) ? (l.length ? l : [v ?? ""]) : [v, ...l];
}

// The canvas size a mode renders at (ResolutionSelector's sum: megapixels at the aspect, to the multiple)
export function canvasSize(mode = currentMode()) {
  const s = modeSettings(mode);
  if (mode === "ideo" && Array.isArray(s.custom_size)) return s.custom_size;
  const m = String(s.aspect || "1:1").match(/(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)/);
  const [aw, ah] = m ? [Number(m[1]), Number(m[2])] : [1, 1];
  const step = mode === "moss" ? 16 : 32;
  const px = Number(s.megapixels || 1) * 1024 * 1024;
  const w = Math.round(Math.sqrt((px * aw) / ah) / step) * step;
  const h = Math.round(Math.sqrt((px * ah) / aw) / step) * step;
  return [Math.max(step * 4, w), Math.max(step * 4, h)];
}

// A layout editor drawn at the mode's canvas: its boxes land where they were drawn
export function sizeLayoutHelper(slot) {
  const n = helper(slot, true);
  if (!n) return null;
  const [w, h] = canvasSize(slot === "moss_layout" ? "moss" : "ideo");
  if (widgetValue(n, "width") !== w) setWidget(n, "width", w);
  if (widgetValue(n, "height") !== h) setWidget(n, "height", h);
  // out from behind the Compose window, just under it, so it can be drawn on
  const c = composeNode();
  if (c) n.pos = [c.pos[0], c.pos[1] + c.size[1] + 90];
  n.flags = { ...(n.flags || {}), collapsed: false };
  return n;
}
