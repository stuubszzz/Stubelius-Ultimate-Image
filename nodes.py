"""Stubelius Ultimate Image nodes.

Setup    the mode (MOSS, Qwen-Image 2.1, Ideogram 4.6) and its model files and defaults.
Compose  the task, prompt, pictures and options; at run time it expands into the same
         stock and third-party nodes the AIO for that mode uses (uimg_graph.py).
Takes    saves every take and shows them in the Takes window.
Finish   the picked take through DLSS 5 + Color Lock or RTX VSR, saved. It holds until the
         Finish window's button runs it, so Render doesn't upscale every take.
"""
import json
import logging

import comfy.samplers
import folder_paths
import nodes as comfy_nodes

from . import uimg_graph as U

log = logging.getLogger(__name__)
CAT = "Stubelius/Ultimate Image"


def _json(text, what):
    try:
        v = json.loads(text or "{}")
    except json.JSONDecodeError as e:
        raise ValueError(f"[Ultimate Image] the {what} settings aren't valid JSON ({e}).") from e
    if not isinstance(v, dict):
        raise ValueError(f"[Ultimate Image] the {what} settings should be an object.")
    return v


def _missing(graph):
    have = comfy_nodes.NODE_CLASS_MAPPINGS
    out = []
    for t in sorted(U.node_types(graph)):
        if t not in have:
            out.append(f"{t} ({U.PACKS[t]})" if t in U.PACKS else t)
    return out


def _listing(folder):
    try:
        return folder_paths.get_filename_list(folder)
    except KeyError:
        return None


def _stop_if_missing(graph):
    """Nodes, model files and samplers the graph needs and this ComfyUI doesn't have, said in one message."""
    miss = _missing(graph)
    if miss:
        raise ValueError("[Ultimate Image] these nodes aren't installed: " + ", ".join(miss)
                         + ". Install the packs in brackets with ComfyUI-Manager, then restart ComfyUI.")
    files = U.resolve_files(graph, _listing)
    if files:
        raise ValueError("[Ultimate Image] these files aren't there: " + ", ".join(files)
                         + ". Download them or pick another file in the Setup window.")
    for n in graph.values():
        name = n["inputs"].get("sampler_name") if n["class_type"] == "KSamplerSelect" else None
        if name and name not in comfy.samplers.SAMPLER_NAMES:
            raise ValueError(f"[Ultimate Image] the sampler {name} isn't installed. "
                             + ("It comes with the RES4LYF pack: install it with ComfyUI-Manager and restart, or pick "
                                if name.startswith("res_") else "Pick ")
                             + "another sampler, such as euler, in the Setup window.")


def _see_through(path):
    """True when a saved take has real transparency (Qwen saves an alpha channel on every picture, mostly solid)."""
    from PIL import Image
    try:
        with Image.open(path) as im:
            return im.mode == "RGBA" and im.getchannel("A").getextrema()[0] < 250
    except OSError:
        return False


def _color_lock():
    return "StubeliusColorLock" if "StubeliusColorLock" in comfy_nodes.NODE_CLASS_MAPPINGS else "StubeliusImageColorLock"


class StubeliusImageSetup:
    """The Setup window's choices: mode, model files and each mode's defaults."""

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "mode": (list(U.MODES), {"default": "moss"}),
            "setup": ("STRING", {"default": "{}", "multiline": True,
                                 "tooltip": "Written by the Setup window: per-mode settings as JSON."}),
        }}

    RETURN_TYPES = ("UIMG_SETUP",)
    RETURN_NAMES = ("setup",)
    FUNCTION = "run"
    CATEGORY = CAT

    def run(self, mode, setup):
        data = _json(setup, "Setup")
        return ({"mode": mode, "modes": {m: dict(data.get(m) or {}) for m in U.MODES}},)


class StubeliusImageCompose:
    """Task, prompt, pictures and options. Expands into the mode's AIO graph for that task."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "setup": ("UIMG_SETUP",),
                "task": (list(U.TASKS), {"default": "create"}),
                "prompt": ("STRING", {"default": "", "multiline": True}),
                "negative": ("STRING", {"default": "", "multiline": True,
                                        "tooltip": "MOSS reads it; Qwen and Ideogram run without CFG and don't."}),
                "seed": ("INT", {"default": 0, "min": 0, "max": 0xFFFFFFFFFFFFFFFF, "control_after_generate": True}),
                "takes": ("INT", {"default": 1, "min": 1, "max": 8,
                                  "tooltip": "Seeds in a row from the seed: take 1 = seed, take 2 = seed + 1, ..."}),
                "compose": ("STRING", {"default": "{}", "multiline": True,
                                       "tooltip": "Written by the Compose window: pictures and task options as JSON."}),
            },
            "hidden": {"unique_id": "UNIQUE_ID"},
        }

    RETURN_TYPES = ("IMAGE", "UIMG_INFO")
    RETURN_NAMES = ("takes", "info")
    FUNCTION = "run"
    CATEGORY = "Stubelius/Ultimate Image"

    def run(self, setup, task, prompt, negative, seed, takes, compose, unique_id=None):
        mode = setup["mode"]
        c = _json(compose, "Compose")
        images = c.pop("images", {}) or {}
        images = {(int(k) if str(k).isdigit() else k): v for k, v in images.items() if v}
        over = dict(setup["modes"].get(mode) or {})
        over.update(c)
        s = U.settings(mode, task, **over)
        if task == "layout":
            s["magic"] = False       # Magic Prompt would rewrite the boxes
        s.update(prompt=prompt, negative=negative, seed=int(seed), takes=int(takes), images=images)
        problems = U.check(s)
        if problems:
            raise ValueError("[Ultimate Image] " + " ".join(problems))
        graph, link = U.build_compose(s, prefix=f"{unique_id}.uimg.")
        _stop_if_missing(graph)
        info = {"mode": mode, "task": task, "seeds": [int(seed) + i for i in range(int(takes))],
                "new": (mode, task) in U.NEW_CELLS}
        return {"result": (link, info), "expand": graph}


class StubeliusImageTakes:
    """Saves every take (output/StubeliusImage/takes) and shows them in the Takes window."""

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"takes": ("IMAGE",), "info": ("UIMG_INFO",)},
                "hidden": {"prompt": "PROMPT", "extra_pnginfo": "EXTRA_PNGINFO"}}

    RETURN_TYPES = ("IMAGE", "UIMG_INFO")
    RETURN_NAMES = ("takes", "info")
    FUNCTION = "run"
    OUTPUT_NODE = True
    CATEGORY = CAT

    def run(self, takes, info, prompt=None, extra_pnginfo=None):
        saved = comfy_nodes.SaveImage().save_images(takes, f"StubeliusImage/takes/{info['mode']}_{info['task']}",
                                                    prompt, extra_pnginfo)
        ui = dict(saved["ui"])
        ui["uimg_takes"] = [{"seeds": info["seeds"], "mode": info["mode"], "task": info["task"], "new": info["new"]}]
        return {"ui": ui, "result": (takes, info)}


class StubeliusImageFinish:
    """The picked take through the upscaler, saved to output/StubeliusImage/final."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                # lazy: the Finish button names the picked take's saved file, so the takes aren't asked for again
                "takes": ("IMAGE", {"lazy": True}),
                "info": ("UIMG_INFO", {"lazy": True}),
                "winner": ("INT", {"default": 1, "min": 1, "max": 8}),
                "upscaler": (["dlss5", "vsr", "none"], {"default": "dlss5"}),
                "hold": ("BOOLEAN", {"default": True, "label_on": "wait for Finish", "label_off": "run",
                                     "tooltip": "On: Render stops before the finish. The Finish button runs it."}),
                "finish": ("STRING", {"default": "{}", "multiline": True,
                                      "tooltip": "Written by the Finish window: upscaler settings as JSON."}),
            },
            "hidden": {"unique_id": "UNIQUE_ID", "dynprompt": "DYNPROMPT"},
        }

    RETURN_TYPES = ()
    FUNCTION = "run"
    OUTPUT_NODE = True
    CATEGORY = CAT

    def check_lazy_status(self, winner, upscaler, hold, finish, takes=None, info=None, **kw):
        if hold:
            return []
        try:
            if (json.loads(finish or "{}") or {}).get("source"):
                return []
        except (ValueError, AttributeError):
            pass
        return ["takes", "info"]

    def run(self, winner, upscaler, hold, finish, takes=None, info=None, unique_id=None, dynprompt=None):
        if hold:
            return {"ui": {"uimg_finish": [{"stage": "hold"}]}}
        f = _json(finish, "Finish")
        f["upscaler"] = upscaler
        source = f.pop("source", None)
        g = U.G(f"{unique_id}.fin.")
        if source:
            # the Finish button: the picked take as Takes saved it (an 8-bit PNG), nothing upstream runs again
            sub = str(source.get("subfolder") or "").strip("/")
            name = f"{sub}/{source['filename']}" if sub else str(source["filename"])
            file = f"{name} [{source.get('type') or 'output'}]"
            load = g.add("LoadImage", image=file)
            one = load.o
            alpha = load[1] if _see_through(folder_paths.get_annotated_filepath(file)) else None
            mode, seed = source.get("mode") or "image", source.get("seed", 0)
        else:
            # a plain Run with hold off: the winner straight from the batch
            n = int(takes.shape[0])
            pick = min(max(1, int(winner)), n) - 1
            src = dynprompt.get_node(unique_id)["inputs"]["takes"]   # the link into this node
            one = g.add("ImageFromBatch", image=src, batch_index=pick, length=1).o
            alpha = None
            if takes.shape[-1] == 4 and float(takes[pick, ..., 3].min()) < 0.98:
                split = g.add("SplitImageWithAlpha", image=one)
                one, alpha = split.o, split[1]
            mode = info["mode"]
            seed = info["seeds"][pick] if pick < len(info["seeds"]) else 0
        graph, out = U.build_finish(one, mode, f, prefix=f"{unique_id}.fin.up.", color_lock=_color_lock(),
                                     alpha=alpha)
        graph.update(g.finalize())
        _stop_if_missing(graph)
        save = U.G(f"{unique_id}.fin.save.")
        save.add("SaveImage", images=out, filename_prefix=f"StubeliusImage/final/{mode}_{seed}")
        graph.update(save.finalize())
        return {"ui": {"uimg_finish": [{"stage": "done", "seed": seed, "upscaler": upscaler}]}, "result": (), "expand": graph}


from .color_lock import NODE_CLASS_MAPPINGS as _CL, NODE_DISPLAY_NAME_MAPPINGS as _CLN  # noqa: E402

NODE_CLASS_MAPPINGS = {
    "StubeliusImageSetup": StubeliusImageSetup,
    "StubeliusImageCompose": StubeliusImageCompose,
    "StubeliusImageTakes": StubeliusImageTakes,
    "StubeliusImageFinish": StubeliusImageFinish,
    **_CL,
}
NODE_DISPLAY_NAME_MAPPINGS = {
    "StubeliusImageSetup": "Ultimate Image · 1 Setup",
    "StubeliusImageCompose": "Ultimate Image · 2 Compose",
    "StubeliusImageTakes": "Ultimate Image · 3 Takes",
    "StubeliusImageFinish": "Ultimate Image · 4 Finish",
    **_CLN,
}
