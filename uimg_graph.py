"""Graph recipes for Ultimate Image.

build_compose(s) and build_finish(...) return ComfyUI API graphs made of the same
stock and third-party nodes the three AIO workflows use (MOSS Image AIO v1.3,
Qwen 2.1 AIO, Ideogram 4.6 AIO v1.1), wired the way those AIOs wire them with the
matching options switched on. No ComfyUI imports here, so the parity test can run
in plain Python.

Links are [node_id, output_index], as in an API prompt.
"""
from __future__ import annotations

import copy
import os

HERE = os.path.dirname(os.path.abspath(__file__))


def _data(name: str) -> str:
    with open(os.path.join(HERE, "data", name), encoding="utf-8") as f:
        return f.read()


# --------------------------------------------------------------------------- builder

class G:
    def __init__(self, prefix: str = ""):
        self.prefix = prefix
        self.nodes: dict[str, dict] = {}
        self._n = 0

    def add(self, class_type: str, **inputs) -> "Ref":
        self._n += 1
        nid = f"{self.prefix}{self._n}"
        self.nodes[nid] = {"class_type": class_type, "inputs": {k: v for k, v in inputs.items() if v is not None}}
        return Ref(nid)

    def finalize(self) -> dict:
        return self.nodes


class Ref:
    __slots__ = ("id",)

    def __init__(self, nid: str):
        self.id = nid

    def __getitem__(self, i: int):
        return [self.id, i]

    @property
    def o(self):
        return [self.id, 0]


# --------------------------------------------------------------------------- tasks

MODES = ("moss", "qwen", "ideo")
TASKS = {
    # task: modes that have it. Marked "new" = not in the AIO it comes from.
    "create": ("moss", "qwen", "ideo"),
    "edit": ("moss", "qwen", "ideo"),
    "combine": ("moss", "qwen", "ideo"),
    "character": ("moss",),
    "area": ("moss", "qwen", "ideo"),
    "extend": ("qwen",),
    "guide": ("moss", "qwen"),
    "layout": ("moss", "ideo"),
}
NEW_CELLS = {("moss", "area")}  # not in the MOSS AIO v1.3
EDIT_LIKE = {"edit", "combine", "area"}

# Defaults = what the AIOs ship with.
DEFAULTS = {
    "common": {
        "prompt": "", "negative": "", "seed": 0, "takes": 1,
        "loras": [],           # Power Lora Loader entries: {"on","lora","strength"}
        "images": {},          # slot number -> input file name (image 1 = edit target)
        "use_mask": None,      # None = per task (area: yes), True/False to force
        "layout": None,        # editor_state for layout boxes / elements_data for Ideogram
        "layout_size": None,   # (width, height) of the canvas the MOSS boxes were drawn on; None = the render size
    },
    "moss": {
        "model": "moss_image_sft_int8_convrot.safetensors",
        "base_model": "moss_image_base_bf16.safetensors",
        "text_encoder": "moss_te_heretic_full_int8_convrot.safetensors",
        "vae": "flux2-vae_small.safetensors",
        "aspect": "9:16 (Portrait Widescreen)", "megapixels": 1, "multiple": 16,
        "steps": 30, "cfg": 3.5, "sampler": "res_2s", "scheduler": "simple",
        "slg": True, "attention": "comfy kitchen attention",
        "turbo": False, "turbo_steps": 6, "variety": False, "enhancer": False,
        "turbo_lora": "moss_image_sft_4step_v2.0.safetensors",
        "edit_lora": "moss_image_edit_lora_rank_64_bf16.safetensors",
        "edit_mp": 1, "edit_steps": 30, "edit_cfg": 4,
        "depth_lora": "moss_image_color_depth_control.safetensors",
        "moge_model": "moge_3_vitl_fp16.safetensors",
        "guide_source": "photo",   # photo = MoGe makes the map; map = picture is a ready map
        "moge_output": "mask", "guide_strength": 1, "guide_end": 0.6,
        "snapref_adapter": "snapref_moss_v4_fp8.safetensors",
        "snapref": {},             # SnapRefMoss widget overrides (references, weights, mode...)
        "snapref_steps": 28, "snapref_cfg": 4,
        "mask_grow": 16, "mask_blur": 12,
    },
    "qwen": {
        "model": "qwen_image_2.1_turbo_int8_convrot.safetensors",
        "text_encoder": "qwen3vl_8b_heretic_1.3.0_int8convrot.safetensors",
        "vae": "qwen_image_2.1_vae_bf16.safetensors",
        "turbo_lora": "Qwen2.1\\qwen_image_2.1_turbo_lora_avg_rank_178_bf16.safetensors",
        "aspect": "1:1 (Square)", "megapixels": 4.0, "multiple": 32,
        "turbo": True, "turbo_lora_on": False, "steps": 30,
        "canvas": True,            # off = output at image 1's size
        "rgba": False, "enhancer": False,
        "pe_model": "qwen3.5_9b_qwen_image_2.1_pe_t2i.int8_convrot.safetensors",
        "controlnet": "qwen_image_2.1_fun_controlnet_union_int8_convrot.safetensors",
        "canny": True, "canny_low": 0.15, "canny_high": 0.35,
        "guide_strength": 1.0, "inpaint_grow": 8,
        "attention": "comfy kitchen attention",
        "sigmas": "1.0, 0.978453, 0.95418, 0.926626, 0.89508, 0.845148, 0.704534, 0.414568, 0",
    },
    "ideo": {
        "model": "ideogram_4.6_int8_convrot.safetensors",
        "text_encoder": "qwen3vl_8b_int8_convrot.safetensors",
        "vae": "flux2-vae.safetensors",
        "magic_lora": "qwen3vl_8b_ideogram_4.6_magic_prompt_lora_bf16.safetensors",
        "aspect": "16:9 (Widescreen)", "megapixels": 2.0, "multiple": 32,
        "custom_size": None,       # (width, height) wins over the canvas
        "steps": 12, "magic": True, "low_vram": False,
        "snapback": (15, 8, 60, True),
        "mask_grow": 16, "mask_blur": 12.0,
        "layout_builder": None,    # Ideogram4PromptBuilderKJ widget values (dict)
    },
}


def settings(mode: str, task: str, **over) -> dict:
    s = copy.deepcopy(DEFAULTS["common"])
    s.update(copy.deepcopy(DEFAULTS[mode]))
    s.update(over)
    s["mode"], s["task"] = mode, task
    return s


def check(s: dict) -> list[str]:
    """Problems that stop a render, as plain sentences for the window."""
    out = []
    m, t = s["mode"], s["task"]
    if m not in MODES:
        out.append(f"Unknown mode {m}.")
    elif t not in TASKS or m not in TASKS[t]:
        out.append(f"{t} isn't available in {m}.")
    imgs = s.get("images") or {}
    if t in EDIT_LIKE | {"extend"} and not imgs.get(1):
        out.append("This task needs picture 1.")
    if t == "combine" and len([k for k in imgs if imgs[k]]) < 2:
        out.append("Combine needs at least two pictures.")
    if t == "guide" and not imgs.get("control"):
        out.append("Guide needs a control picture.")
    if t == "layout" and not s.get("layout") and not s.get("layout_builder"):
        out.append("Draw at least one layout box.")
    if t == "character" and not any(str((s.get("snapref") or {}).get(f"reference_{i}", "none")) != "none" for i in range(1, 9)):
        out.append("Pick at least one SnapRef picture.")
    return out


def _power_lora(g: G, model, loras, clip=None):
    inputs = {"PowerLoraLoaderHeaderWidget": {"type": "PowerLoraLoaderHeaderWidget"}}
    for i, l in enumerate(loras or [], 1):
        inputs[f"lora_{i}"] = {"on": bool(l.get("on", True)), "lora": l["lora"], "strength": l.get("strength", 1)}
    inputs["\u2795 Add Lora"] = ""
    return g.add("Power Lora Loader (rgthree)", **inputs, model=model, clip=clip)


def _ref_slots(s):
    imgs = s.get("images") or {}
    return [imgs[k] for k in (1, 2, 3, 4) if imgs.get(k)]


def _use_mask(s):
    if s.get("use_mask") is not None:
        return bool(s["use_mask"])
    return s["task"] == "area"


# --------------------------------------------------------------------------- MOSS

def _moss(g: G, s: dict):
    t = s["task"]
    edit = t in EDIT_LIKE
    res = g.add("ResolutionSelector", aspect_ratio=s["aspect"], megapixels=s["megapixels"], multiple=s["multiple"])
    unet = g.add("UNETLoader", unet_name=s["base_model"] if t == "character" else s["model"], weight_dtype="default")
    clip = g.add("CLIPLoader", clip_name=s["text_encoder"], type="moss_image", device="default")
    vae = g.add("VAELoader", vae_name=s["vae"])

    model = _power_lora(g, unet.o, s["loras"]).o
    if edit:
        model = g.add("LoraLoaderModelOnly", lora_name=s["edit_lora"], strength_model=1, model=model).o
    depth = None
    if t == "guide":
        ctrl = g.add("LoadImage", image=s["images"]["control"])
        if s["guide_source"] == "photo":
            mm = g.add("LoadMoGeModel", model_name=s["moge_model"])
            geo = g.add("MoGeInference", resolution_level=9, fov_x_degrees=0, batch_size=4, force_projection=True,
                        apply_mask=True, refine_steps=3, moge_model=mm.o, image=ctrl.o)
            mp = g.add("MoGeRender", output=s["moge_output"], moge_geometry=geo.o).o
        else:
            mp = ctrl.o
        depth = g.add("ImageScale", upscale_method="lanczos", width=res[0], height=res[1], crop="center", image=mp)
        model = g.add("LoraLoaderModelOnly", lora_name=s["depth_lora"], strength_model=1, model=model).o
    if t == "character":
        sr = {"adapter": s["snapref_adapter"], "reference_1": "none", "strength": 1, "fidelity": 1,
              "weight_1": 1, "reference_2": "none", "weight_2": 1, "reference_3": "none", "weight_3": 1,
              "reference_4": "none", "weight_4": 1, "mode": "Character", "style_share": -1, "mix_roles": "",
              "reference_5": "none", "weight_5": 1, "reference_6": "none", "weight_6": 1, "reference_7": "none",
              "weight_7": 1, "reference_8": "none", "weight_8": 1, "multi_character": False,
              "character_strength": 1, "style_strength": 1}
        sr.update(s.get("snapref") or {})
        model = g.add("SnapRefMoss", **sr, model=model, vae=vae.o).o
    model = g.add("ModelAttentionBackend", attention=s["attention"], model=model).o
    if s["slg"]:
        model = g.add("SkipLayerGuidanceDiTSimple", double_layers="", single_layers="22", start_percent=0,
                      end_percent=1, model=model).o
    samp_model = model

    canvas = g.add("EmptyFlux2LatentImage", width=res[0], height=res[1], batch_size=1)
    if edit:
        scaled = []
        for name in _ref_slots(s):
            li = g.add("LoadImage", image=name)
            sc = g.add("ImageScaleToTotalPixels", upscale_method="lanczos", megapixels=s["edit_mp"], resolution_steps=16, image=li.o)
            scaled.append((li, sc))
        imgs = {f"images.image_{i}": sc.o for i, (_, sc) in enumerate(scaled)}
        pos = g.add("TextEncodeMOSSImageEdit", prompt=s["prompt"], edit_format="Moss-Image-Edit", image_strength=1,
                    clip=clip.o, **imgs, vae=vae.o).o
        neg = g.add("TextEncodeMOSSImageEdit", prompt=s["negative"], edit_format="Moss-Image-Edit", image_strength=1,
                    clip=clip.o, **imgs, vae=vae.o).o
        size = g.add("GetImageSize", image=scaled[0][1].o)
        latent = g.add("EmptyFlux2LatentImage", width=size[0], height=size[1], batch_size=1).o
        sigmas = g.add("BasicScheduler", scheduler="normal", steps=s["edit_steps"], denoise=1, model=samp_model).o
        guider = g.add("CFGGuider", cfg=s["edit_cfg"], model=samp_model, positive=pos, negative=neg).o
    else:
        text = s["prompt"]
        if t == "layout":
            bw, bh = (s["layout_size"] if s.get("layout_size") else (res[0], res[1]))
            boxes = g.add("CreateBoundingBoxes", width=bw, height=bh,
                          editor_state={"__value__": s["layout"] or []}, last_incoming={"__value__": []})
            text = g.add("MOSSImageLayoutPrompt", prompt=s["prompt"], width=res[0], height=res[1],
                         character_boxes="", element=boxes[2]).o
        if s["enhancer"] and t != "layout":
            text = g.add("TextGenerate", prompt=text, max_length=4096, sampling_mode="on",
                         **{"sampling_mode.temperature": 0.7, "sampling_mode.top_k": 64, "sampling_mode.top_p": 0.95,
                            "sampling_mode.min_p": 0.05, "sampling_mode.repetition_penalty": 1,
                            "sampling_mode.seed": 0, "sampling_mode.presence_penalty": 0},
                         thinking=True, use_default_template=True, mtp="auto", clip=clip.o,
                         system_prompt=_data("moss_enhancer_system.txt")).o
        pos = g.add("CLIPTextEncode", text=text, clip=clip.o).o
        neg = g.add("CLIPTextEncode", text=s["negative"], clip=clip.o).o
        if depth is not None:
            c = g.add("MOSSImageControl", strength=s["guide_strength"], start_percent=0, end_percent=s["guide_end"],
                      positive=pos, negative=neg, vae=vae.o, depth_map=depth.o)
            pos, neg = c[0], c[1]
        latent = canvas.o
        if t == "character":
            sigmas = g.add("BasicScheduler", scheduler="simple", steps=s["snapref_steps"], denoise=1, model=samp_model).o
            guider = g.add("CFGGuider", cfg=s["snapref_cfg"], model=samp_model, positive=pos, negative=neg).o
        elif s["turbo"]:
            tl = g.add("LoraLoaderModelOnly", lora_name=s["turbo_lora"], strength_model=1, model=samp_model)
            sigmas = g.add("BasicScheduler", scheduler="simple", steps=s["turbo_steps"], denoise=1, model=tl.o).o
            gm = tl.o
            if s["variety"]:
                d = g.add("ReDiverseTeacherDirections", block=31, teacher_steps=50, tau=12, cfg=s["cfg"], sampler_name="euler",
                          scheduler="sgm_uniform", noises=25, components=8, seed=100, teacher=samp_model,
                          positive=pos, negative=neg, latent=canvas.o)
                gm = g.add("ReDiverseApply", band=2, strength=1, steps_active=1, salt=0, model=tl.o, directions=d.o).o
            guider = g.add("CFGGuider", cfg=1, model=gm, positive=pos, negative=neg).o
        else:
            sigmas = g.add("BasicScheduler", scheduler=s["scheduler"], steps=s["steps"], denoise=1, model=samp_model).o
            guider = g.add("CFGGuider", cfg=s["cfg"], model=samp_model, positive=pos, negative=neg).o

    sampler = g.add("KSamplerSelect", sampler_name=s["sampler"]).o

    def take(seed):
        noise = g.add("RandomNoise", noise_seed=seed)
        out = g.add("SamplerCustomAdvanced", noise=noise.o, guider=guider, sampler=sampler, sigmas=sigmas, latent_image=latent)
        img = g.add("VAEDecode", samples=out[0], vae=vae.o).o
        if edit and _use_mask(s):   # new for MOSS: original pasted back outside the painted area
            li, sc = scaled[0]
            gm_ = g.add("GrowMaskWithBlur", expand=s["mask_grow"], incremental_expandrate=0, tapered_corners=True,
                        flip_input=False, blur_radius=s["mask_blur"], lerp_alpha=1, decay_factor=1, fill_holes=False, mask=li[1])
            img = g.add("ImageCompositeMasked", x=0, y=0, resize_source=False, destination=img, source=sc.o, mask=gm_[1]).o
        return img
    return take


# --------------------------------------------------------------------------- Qwen

def _qwen(g: G, s: dict):
    t = s["task"]
    res = g.add("ResolutionSelector", aspect_ratio=s["aspect"], megapixels=s["megapixels"], multiple=s["multiple"])
    unet = g.add("UNETLoader", unet_name=s["model"], weight_dtype="default")
    clip = g.add("CLIPLoader", clip_name=s["text_encoder"], type="qwen_image", device="default")
    vae = g.add("VAELoader", vae_name=s["vae"])
    model = unet.o
    if s["turbo_lora_on"]:
        model = g.add("LoraLoaderModelOnly", lora_name=s["turbo_lora"], strength_model=1.0, model=model).o
    model = _power_lora(g, model, s["loras"]).o
    model = g.add("ModelSamplingFlux", max_shift=0.6935, base_shift=0.5, width=res[0], height=res[1], model=model).o
    if t == "guide":
        ci = g.add("LoadImage", image=s["images"]["control"]).o
        if s["canny"]:
            ci = g.add("Canny", low_threshold=s["canny_low"], high_threshold=s["canny_high"], image=ci).o
        mp = g.add("ModelPatchLoader", name=s["controlnet"])
        model = g.add("ZImageFunControlnet", strength=s["guide_strength"], start_percent=0, end_percent=1,
                      model=model, model_patch=mp.o, vae=vae.o, image=ci).o
    inpaint = None
    if t == "area":
        inpaint = g.add("LoadImage", image=s["images"][1])
        grow = g.add("GrowMask", expand=s["inpaint_grow"], tapered_corners=True, mask=inpaint[1])
        mp = g.add("ModelPatchLoader", name=s["controlnet"])
        model = g.add("ZImageFunControlnet", strength=1, start_percent=0, end_percent=1, model=model,
                      model_patch=mp.o, vae=vae.o, inpaint_image=inpaint.o, mask=grow.o).o
    model = g.add("QwenImage21Cache", device="auto", dtype="default", model=model).o
    model = g.add("ModelAttentionBackend", attention=s["attention"], model=model).o

    text = s["prompt"]
    if s["enhancer"]:
        pe = g.add("CLIPLoader", clip_name=s["pe_model"], type="stable_diffusion", device="default")
        gen = g.add("TextGenerate", prompt=text, max_length=8192, sampling_mode="on",
                    **{"sampling_mode.temperature": 1, "sampling_mode.top_k": 20, "sampling_mode.top_p": 0.95,
                       "sampling_mode.min_p": 0, "sampling_mode.repetition_penalty": 1, "sampling_mode.seed": 0,
                       "sampling_mode.presence_penalty": 1.5},
                    thinking=False, use_default_template=True, mtp="auto", clip=pe.o,
                    system_prompt=_data("qwen_pe_system.txt"))
        text = g.add("JsonExtractString", json_string=gen.o, key="rewritten_prompt").o
    if s["rgba"]:
        import json as _j
        w = _j.loads(_data("qwen_rgba.json"))
        a = g.add("StringConcatenate", string_a=w["prefix"], string_b=text, delimiter=" ")
        text = g.add("StringConcatenate", string_a=a.o, string_b=w["suffix"], delimiter=" ").o

    refs = [] if t in ("create", "guide", "area") else _ref_slots(s)
    loads = [g.add("LoadImage", image=n) for n in refs]
    enc = g.add("TextEncodeQwenImage21", prompt=text, negative_prompt="", resolution=1024, targets=1, clip=clip.o,
                **{f"images.image_{i}": li.o for i, li in enumerate(loads, 1)}, vae=vae.o)
    if inpaint is not None:
        size = g.add("GetImageSize", image=inpaint.o)
        latent = g.add("EmptyLatentImage", width=size[0], height=size[1], batch_size=1).o
    elif s["canvas"] or not loads:
        latent = g.add("EmptyLatentImage", width=res[0], height=res[1], batch_size=1).o
    else:
        latent = enc[2]
    if s["turbo"]:
        sigmas = g.add("ManualSigmas", sigmas=s["sigmas"]).o
    else:
        sigmas = g.add("BasicScheduler", scheduler="simple", steps=s["steps"], denoise=1, model=model).o
    guider = g.add("CFGGuider", cfg=1, model=model, positive=enc[0], negative=enc[1]).o
    sampler = g.add("KSamplerSelect", sampler_name="euler").o

    def take(seed):
        noise = g.add("RandomNoise", noise_seed=seed)
        out = g.add("SamplerCustomAdvanced", noise=noise.o, guider=guider, sampler=sampler, sigmas=sigmas, latent_image=latent)
        img = g.add("VAEDecode", samples=out[0], vae=vae.o).o
        if inpaint is not None:
            img = g.add("ImageCompositeMasked", x=0, y=0, resize_source=True, destination=inpaint.o, source=img, mask=grow.o).o
        return img
    return take


# --------------------------------------------------------------------------- Ideogram

def _ideo(g: G, s: dict):
    t = s["task"]
    edit = t in EDIT_LIKE
    if s.get("custom_size"):
        w, h = s["custom_size"]
    else:
        res = g.add("ResolutionSelector", aspect_ratio=s["aspect"], megapixels=s["megapixels"], multiple=s["multiple"])
        w, h = res[0], res[1]
    unet = g.add("UNETLoader", unet_name=s["model"], weight_dtype="default")
    clip = g.add("CLIPLoader", clip_name=s["text_encoder"], type="ideogram4", device="default")
    vae = g.add("VAELoader", vae_name=s["vae"])
    model = _power_lora(g, unet.o, s["loras"]).o
    if s["low_vram"]:
        model = g.add("Ideogram4OptimizationsKJ", chunk_ffn=True, ffn_chunks=2, ffn_seq_threshold=1024, bf16_rope=True, model=model).o

    raw = [g.add("LoadImage", image=n) for n in (_ref_slots(s) if edit else [])]
    text = s["prompt"]
    if t == "layout":
        lb = dict(s.get("layout_builder") or {})
        text = g.add("Ideogram4PromptBuilderKJ", width=w, height=h, **lb).o
    if s["magic"]:
        ml = g.add("LoraLoader", lora_name=s["magic_lora"], strength_model=0, strength_clip=1, model=unet.o, clip=clip.o)
        text = g.add("Ideogram46MagicPrompt", prompt=text, seed=0, max_length=8192, temperature=0.7, top_k=20, top_p=0.8,
                     clip=ml[1], width=w, height=h, **{f"images.image{i}": li.o for i, li in enumerate(raw, 1)}).o
    cond = g.add("CLIPTextEncode", text=text, clip=clip.o).o
    if edit:
        sized = [g.add("ResizeImageMaskNode", resize_type="stretch to multiple", **{"resize_type.multiple": 32},
                       scale_method="lanczos", input=li.o) for li in raw]
        size = g.add("GetImageSize", image=sized[0].o)
        rml = g.add("ReferenceMultiLatent", resolution="keep resolution", positive=cond, vae=vae.o,
                    **{f"images.image{i}": r.o for i, r in enumerate(sized)})
        cond, latent, sw, sh = rml[0], rml[2], size[0], size[1]
    else:
        latent = g.add("EmptyFlux2LatentImage", width=w, height=h, batch_size=1).o
        sw, sh = w, h
    sigmas = g.add("Ideogram4Scheduler", steps=s["steps"], width=sw, height=sh, mu=1.25, std=2.25, alpha=0.25).o
    guider = g.add("BasicGuider", model=model, conditioning=cond).o
    sampler = g.add("KSamplerSelect", sampler_name="euler").o

    def take(seed):
        noise = g.add("RandomNoise", noise_seed=seed)
        out = g.add("SamplerCustomAdvanced", noise=noise.o, guider=guider, sampler=sampler, sigmas=sigmas, latent_image=latent)
        img = g.add("VAEDecode", samples=out[0], vae=vae.o).o
        if edit:
            c, b, f, sm = s["snapback"]
            mask = raw[0][1]
            grow = None
            if _use_mask(s):
                grow = g.add("GrowMaskWithBlur", expand=s["mask_grow"], incremental_expandrate=0.0, tapered_corners=True,
                             flip_input=False, blur_radius=s["mask_blur"], lerp_alpha=1.0, decay_factor=1.0,
                             fill_holes=False, mask=raw[0][1])
                mask = grow.o
            img = g.add("Ideogram46Snapback", change_threshold=c, blur=b, feather=f, shade_match=sm,
                        image=img, reference=raw[0].o, mask=mask).o
            if grow is not None:
                img = g.add("ImageCompositeMasked", x=0, y=0, resize_source=False, destination=img,
                            source=raw[0].o, mask=grow[1]).o   # raw: Snapback gives picture 1's own size, the sized copy is stretched to 32s
        return img
    return take


# --------------------------------------------------------------------------- entry points

def build_compose(s: dict, prefix: str = "") -> tuple[dict, list]:
    """Return (graph, image_link). image_link holds every take, in seed order."""
    g = G(prefix)
    take = {"moss": _moss, "qwen": _qwen, "ideo": _ideo}[s["mode"]](g, s)
    n = max(1, int(s.get("takes", 1)))
    imgs = [take(int(s["seed"]) + i) for i in range(n)]
    if n == 1:
        return g.finalize(), imgs[0]
    batch = g.add("BatchImagesNode", **{f"images.image{i}": im for i, im in enumerate(imgs)})
    return g.finalize(), batch.o


FINISH_DEFAULT = {
    "upscaler": "dlss5",   # dlss5 | vsr | none
    "dlss5": {"upscaling_mode": "2x (Performance)", "nr_preset": "Default", "nr_style": "Default", "nr_intensity": 1,
              "local_tone_strength": 1, "local_structure_strength": 1.5, "skin_structure_strength": 2,
              "automatic_mask": True, "dlss_model_preset": "M", "motion": "auto", "scene_change_threshold": 0.24,
              "warmup_frames": 0, "runtime_dir": ""},
    "vsr_scale": 2, "vsr_quality": "ULTRA",
}


def node_types(graph: dict) -> set[str]:
    return {n["class_type"] for n in graph.values()}


# Model files a graph loads: node type -> (input, models folder)
LOADERS = {
    "UNETLoader": ("unet_name", "diffusion_models"), "CLIPLoader": ("clip_name", "text_encoders"),
    "VAELoader": ("vae_name", "vae"), "LoraLoaderModelOnly": ("lora_name", "loras"), "LoraLoader": ("lora_name", "loras"),
    "ModelPatchLoader": ("name", "model_patches"), "LoadMoGeModel": ("model_name", "geometry_estimation"),
}
# The same encoder under another name: used when the default isn't in the folder (uim_common.js has the same table)
ALTERNATIVES = {
    "moss_te_heretic_full_int8_convrot.safetensors": ["qwen3.5_9b_int8_convrot.safetensors"],
    "qwen3vl_8b_heretic_1.3.0_int8convrot.safetensors": ["qwen3vl_8b_int8_convrot.safetensors"],
}


def _base(name: str) -> str:
    return str(name).replace("\\", "/").rsplit("/", 1)[-1].lower()


def find_file(name: str, have: list[str]) -> str | None:
    """The file as this ComfyUI lists it: the same name, the same file in another subfolder, or its stock twin."""
    if name in have:
        return name
    for want in [name, *ALTERNATIVES.get(_base(name), [])]:
        for f in have:
            if _base(f) == _base(want):
                return f
    return None


def resolve_files(graph: dict, listing) -> list[str]:
    """Point every loader at a file that exists. listing(folder) -> file names, or None when unknown.
    Returns "file (models/folder)" for each one that isn't there."""
    missing = []

    def one(name, folder):
        have = listing(folder)
        if have is None:
            return name
        hit = find_file(name, have)
        if hit is None:
            missing.append(f"{name} (models/{folder})")
        return hit or name

    for n in graph.values():
        if n["class_type"] in LOADERS:
            key, folder = LOADERS[n["class_type"]]
            n["inputs"][key] = one(n["inputs"][key], folder)
        elif n["class_type"] == "Power Lora Loader (rgthree)":
            for v in n["inputs"].values():
                if isinstance(v, dict) and v.get("lora") and v.get("on"):
                    v["lora"] = one(v["lora"], "loras")
    return list(dict.fromkeys(missing))


# Where a missing node type comes from, for the Setup window's message.
PACKS = {
    "SnapRefMoss": "ComfyUI-SnapRef-Moss", "ReDiverseApply": "ComfyUI-ReDiverse",
    "ReDiverseTeacherDirections": "ComfyUI-ReDiverse", "DLSS5Settings": "ComfyUI-DLSS5-Enhancer",
    "DLSS5EnhanceImages": "ComfyUI-DLSS5-Enhancer", "RTXVideoSuperResolution": "ComfyUI_NVIDIA_RTX_Nodes",
    "GrowMaskWithBlur": "ComfyUI-KJNodes", "Ideogram4OptimizationsKJ": "ComfyUI-KJNodes",
    "Ideogram4PromptBuilderKJ": "ComfyUI-KJNodes", "Power Lora Loader (rgthree)": "rgthree-comfy",
}


def build_finish(image_link, mode: str, f: dict | None = None, prefix: str = "",
                 color_lock: str = "StubeliusColorLock", alpha=None) -> tuple[dict, list]:
    """alpha = a mask link (1 = see-through, as LoadImage gives it): the finished picture keeps that transparency."""
    f = {**copy.deepcopy(FINISH_DEFAULT), **(f or {})}
    g = G(prefix)
    if f["upscaler"] == "none":
        if alpha is None:
            return {}, image_link
        out = g.add("JoinImageWithAlpha", image=image_link, alpha=alpha).o
        return g.finalize(), out
    img = image_link
    if mode == "qwen":   # Qwen can be RGBA; the upscalers take RGB
        img = g.add("SplitImageWithAlpha", image=img).o
    if f["upscaler"] == "dlss5":
        st = g.add("DLSS5Settings", **f["dlss5"])
        en = g.add("DLSS5EnhanceImages", verify_neural_rendering=True, images=img, settings=st.o)
        out = g.add(color_lock, detail_radius=1, batch_size=16, enhanced=en.o, reference=img).o
    else:
        kw = {"resize_type.scale": f["vsr_scale"]}
        out = g.add("RTXVideoSuperResolution", resize_type="scale by multiplier", **kw, quality=f["vsr_quality"],
                    strength=1, image_encoding="8-bit RGB", images=img).o
    if alpha is not None:
        out = g.add("JoinImageWithAlpha", image=out, alpha=alpha).o   # resizes the mask to the picture
    return g.finalize(), out
