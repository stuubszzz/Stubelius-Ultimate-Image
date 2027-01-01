# Stubelius Ultimate Image

[![Watch the Ultimate Image tutorial on YouTube](docs/video-tutorial.jpg)](https://youtu.be/0UiQ2uIZYJc)

**▶ [Watch the tutorial on YouTube](https://youtu.be/0UiQ2uIZYJc)** (26 min). It goes through all four windows and every task in the three models.

One ComfyUI workflow for three image models: MOSS, Qwen-Image 2.1 and Ideogram 4.6. It has the same four-window layout as Ultimate H3. You pick the model in Setup, the task in Compose, the best take in Takes, and Finish upscales and saves it.

![The four windows of Ultimate Image: Setup, Compose, Takes and Finish](docs/ultimate-image.jpg)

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

The example workflow has a How to use window to the left of Setup, with the steps, the tasks and the video tutorial.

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

## Models

Download only the files for the modes and tasks you use. Setup lists every file with the task that needs it, and a missing one shows in red there.

MOSS (https://huggingface.co/Comfy-Org/MOSS-Image)
- `diffusion_models/moss_image_sft_int8_convrot.safetensors` (5.4 GB) to `models/diffusion_models`
- `text_encoders/qwen3.5_9b_int8_convrot.safetensors` (9.7 GB) to `models/text_encoders`
- `vae/flux2-vae_small.safetensors` to `models/vae`
- Edit: `loras/moss_image_edit_lora_rank_64_bf16.safetensors` to `models/loras`
- Guide: `loras/moss_image_color_depth_control.safetensors` to `models/loras`, and `moge_3_vitl_fp16.safetensors` from https://huggingface.co/Comfy-Org/MoGe to `models/geometry_estimation`
- Turbo: `moss_image_sft_4step_v2.0.safetensors` from https://huggingface.co/akhaliq/MOSS-Image-SFT-4-steps to `models/loras`
- Character: `diffusion_models/moss_image_base_bf16.safetensors` (10.2 GB) to `models/diffusion_models`, and `snapref_moss_v4_fp8.safetensors` from https://huggingface.co/0ppxnhximxr/SnapRef-Moss-v4 to `ComfyUI/models/snapref_moss` (inside the ComfyUI folder, also when your other models are on another drive). Background removal needs onnxruntime in ComfyUI's Python (`python_embeded\python.exe -m pip install onnxruntime` in the portable version); the first run downloads `isnetis.onnx` by itself.

Qwen-Image 2.1 (https://huggingface.co/Comfy-Org/Qwen-Image-2.1)
- `diffusion_models/qwen_image_2.1_turbo_int8_convrot.safetensors` (7.3 GB) to `models/diffusion_models`, or the Base file `qwen_image_2.1_int8_convrot.safetensors` with the turbo switched off in Setup
- `text_encoders/qwen3vl_8b_int8_convrot.safetensors` (9.4 GB) to `models/text_encoders`
- `vae/qwen_image_2.1_vae_bf16.safetensors` (0.7 GB) to `models/vae`
- Turbo on the Base file: `loras/qwen_image_2.1_turbo_lora_avg_rank_178_bf16.safetensors` to `models/loras/Qwen2.1`
- Guide and Fix an area: `model_patches/qwen_image_2.1_fun_controlnet_union_int8_convrot.safetensors` (3.8 GB) to `models/model_patches`
- Prompt enhancer (optional): `text_encoders/qwen3.5_9b_qwen_image_2.1_pe_t2i.int8_convrot.safetensors` (9.5 GB) to `models/text_encoders`

Ideogram 4.6 (https://huggingface.co/ideogram-ai/Ideogram-4.6-dev-Comfy, accept the licence on the page first)
- `diffusion_models/ideogram_4.6_int8_convrot.safetensors` (9.6 GB) to `models/diffusion_models`
- `qwen3vl_8b_int8_convrot.safetensors`, the same text encoder as Qwen-Image 2.1
- `flux2-vae.safetensors` (0.3 GB) from https://huggingface.co/Comfy-Org/flux2-dev (`split_files/vae`) to `models/vae`
- Magic Prompt: `loras/qwen3vl_8b_ideogram_4.6_magic_prompt_lora_bf16.safetensors` (0.8 GB) to `models/loras`. Without it, switch Magic Prompt off in Setup.

Memory: MOSS Character used about 25 GB on an RTX 5090 (30 GB on its first picture). Smaller cards are not tested; Ideogram has a Low VRAM switch in Setup.

## Licence

MIT, see LICENSE. The models have their own licences.
