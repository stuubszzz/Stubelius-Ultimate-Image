# Ultimate Image, how to use

Four windows, left to right: **1 Setup → 2 Compose → 3 Takes → 4 Finish**. The step bar at the top of every window jumps to the others, and so does **Open** on the sections below.

**First picture:** pick MOSS in Setup, check that no model row is red, choose **Create** in Compose, write what the picture shows and press **Render**. Click the take you like, then **Finish this one**.

## 1 · SETUP — the model and how it runs
- **Mode**: MOSS, Qwen-Image 2.1 or Ideogram 4.6. Click a card to switch.
- **Models**: a missing file shows in red. Download it (the links are in README.md) or pick another file in the list. **Extra files** are only needed for the task or switch named next to them. After a download, the round arrow at the top reads the folders again.
- You don't need all three models. Get the files for one and leave the other two red.
- **Speed-ups and tools**: what's here depends on the mode, for example the MOSS turbo, Qwen's transparent PNG or Ideogram's Magic Prompt.
- **Your LoRAs**: every mode has its own list.
- **Look**: seven colour themes.

## 2 · COMPOSE — what you want
Pick the task on top. A grey one isn't in this mode, and its tooltip says which mode has it.

| Task | MOSS | Qwen | Ideogram | What it does |
|---|---|---|---|---|
| Create | yes | yes | yes | a new picture from the prompt |
| Edit | yes | yes | yes | changes picture 1 the way the prompt says |
| Combine | yes | yes | yes | picture 1 with people or things from pictures 2 to 4 |
| Character | yes | | | the same character from 1 to 8 pictures (SnapRef) |
| Fix an area | yes | yes | yes | changes only the part you paint |
| Extend | | yes | | picture 1 on a bigger canvas |
| Guide | yes | yes | | takes the shape from another picture |
| Layout | yes | | yes | boxes that say what goes where, text too |

- **Aspect**, **Size** and **Seed** set the shape, the megapixels and the starting seed. With seed 100 and four takes you get seeds 100 to 103.
- **Takes**: up to eight per run.
- **Before you render** lists what's still missing for the task.
- **Paint mask** on a picture opens ComfyUI's mask editor. Paint a little past the edges of the thing you're changing.
- **Open the editor** in Layout shows the box editor under the window. It needs ComfyUI's **Nodes 2.0** setting.

## 3 · TAKES — pick the best one
- Look at the takes in a grid, side by side with **A/B**, or **Before / after** against picture 1. The loupe shows the part under the mouse twice as big.
- Click a take to make it the winner, then **Finish this one**.
- **Send it on** puts the take into another model as picture 1, with the task already set.
- **Earlier runs** lets you go back. Every take is saved in `output/StubeliusImage/takes`.

## 4 · FINISH — upscale and save
- **DLSS 5 + Color Lock** makes the picture twice as big and adds detail. **RTX VSR** goes from 2x to 4x. **No upscale** saves the take as it is and works on any card.
- **Render** never upscales. Only the **Finish** button does, and it doesn't render the takes again.
- Finished pictures are in `output/StubeliusImage/final`.

## 5 · WHICH MODEL FOR WHAT
- **MOSS**: photos, drawn styles and a character that has to stay the same. The turbo is the fastest way to try ideas.
- **Qwen-Image 2.1**: 2048x2048 without an upscaler, transparent PNGs, Extend and Combine.
- **Ideogram 4.6**: posters, exact text in boxes, banners up to 6:1, and edits that leave the rest of the picture alone.

## 6 · GOOD TO KNOW
- **MOSS says res_2s is missing:** that sampler comes with the RES4LYF pack. Install it, or pick **euler** under Sampling in Setup.
- **A Qwen edit changes the shape of the picture:** switch **Canvas size** off, and the result keeps the size of picture 1.
- **Combine in MOSS** can blend the pictures into each other. Use Qwen or Ideogram for it.
- **Ideogram adds words you didn't ask for:** switch **Magic Prompt** off in Setup. For exact words use Layout, where it's always off.
- **The MOSS turbo gives nearly the same picture on every seed:** switch on **Turbo variety**. A new prompt then takes about a minute longer the first time.
- **Edits:** ask for one change at a time, then send the result on for the next one.
- **MOSS Character** is the heaviest task: about 25 GB of video memory on an RTX 5090, 30 GB on the first picture. Smaller cards haven't been tested.
- **Licences:** MOSS is Apache 2.0. Ideogram 4.6 allows commercial use while your yearly revenue is under 1 million US dollars.
