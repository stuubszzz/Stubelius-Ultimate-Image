# Stubelius Ultimate Image

One ComfyUI workflow for three image models: MOSS, Qwen-Image 2.1 and Ideogram 4.6. It has the same four-window layout as Ultimate H3. You pick the model in Setup, the task in Compose, the best take in Takes, and Finish upscales and saves it.

Each mode builds the graph of its AIO workflow (MOSS AIO v1.3, Qwen-Image 2.1 AIO, Ideogram 4.6 AIO v1.1) with the same nodes and settings, so a picture made here comes out the way it does in the AIO.

## What each mode can do

| Task | MOSS | Qwen-Image 2.1 | Ideogram 4.6 |
|---|---|---|---|
| Create (text to image) | yes, with Turbo, ReDiverse variety and the prompt enhancer | yes, Turbo or Base, the PE enhancer, transparent PNG | yes, with Magic Prompt, custom sizes up to 6:1 |
| Edit picture 1 | yes, mask optional | yes | yes (Snapback), mask optional |
| Combine up to 4 pictures | yes | yes | yes |
| Character (SnapRef, 1 to 8 pictures) | yes | | |
| Fix an area (painted mask) | yes | yes (ControlNet inpaint) | yes |
| Extend | | yes | |
| Guide (pose and layout from a picture) | yes (MoGe depth) | yes (Canny ControlNet) | |
| Layout boxes | yes, text boxes too | | yes (KJ prompt builder) |

## The four windows

1. Setup has the mode, its model files (a missing file shows in red, the extra ones with the task they belong to), speed-ups, sampling, your LoRAs for that mode, and the look of the windows.
2. Compose has the task, the prompt, the pictures and the task's options, then Render. Every picture slot is a LoadImage node kept behind the window, so the upload, the preview and ComfyUI's own mask editor (Paint mask) work as usual. Layout opens the box editor under the window at the mode's canvas size. The box editors need ComfyUI's Nodes 2.0 mode.
3. Takes shows every take of the run in a grid, A/B or before/after with a 2x loupe. Click one to make it the winner, or send it to another mode as its picture 1.
4. Finish runs DLSS 5 with Color Lock, RTX VSR (2x to 4x) or no upscale. A transparent PNG stays transparent. Render stops before this step. The Finish button runs only the Finish node, on the take's saved PNG, so a new seed, prompt or upscaler never renders the takes again, and a take from an earlier run can be finished too.

Takes are saved in `output/StubeliusImage/takes`, finished pictures in `output/StubeliusImage/final`.

## Install

Put this folder in `ComfyUI/custom_nodes`, restart ComfyUI and open `example_workflows/Ultimate Image.json`. It needs ComfyUI 0.50 or newer.

Packs the modes use, by task:

- RES4LYF for MOSS: its default sampler, res_2s, comes from there. Without it, pick another sampler in Setup, such as euler
- rgthree-comfy (LoRAs), ComfyUI-KJNodes (masks, Ideogram layout and low VRAM)
- ComfyUI-SnapRef-Moss (MOSS Character), ComfyUI-ReDiverse (MOSS Turbo variety)
- ComfyUI-DLSS5-Enhancer and ComfyUI_NVIDIA_RTX_Nodes (Finish)

A task whose pack is missing says which pack to install before it runs. Color Lock comes with this pack; when Ultimate H3 is installed, its Color Lock is used instead.

## Licence

MIT, see LICENSE. The models have their own licences.
