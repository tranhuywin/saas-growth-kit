---
name: short-video
description: Make a vertical 9:16 short video (TikTok, Reels, YouTube Shorts) of the product from its real screens. Records flows on a local demo copy with sample data, then adds a hook, headlines, tap sounds and an end card in the project's brand and renders an MP4 for the founder to review. Use when the founder says make a video, short, reel or TikTok, film or record the app, a product demo clip, a launch or feature video, or wants to turn a video script into a finished file, even if no tool is named. For scripts or hooks alone, see social. For posting images, see social-autopost. Out of scope: footage of people or places, AI avatars, paid ads, posting the video.
---

# Short video

Flow: script -> demo environment -> record -> cut -> build the film -> render -> look at it -> founder reviews. Output: 1080x1920 MP4, 15-25 seconds, at `<leads dir>/social/videos/<slug>/<slug>.mp4`. The founder posts it.

The footage is the real app, because that is what makes the video believable and keeps it true. Only the hook scene and the end card are drawn.

## Setup

1. Read `.claude/growth.md` > Video, Social (brand rules), Product, Copy rules, Leads. Missing file: stop and point to `${CLAUDE_PLUGIN_ROOT}/templates/growth.md`. Missing Video section: copy its fields from that template when you build the kit.
2. The project needs a video kit in `.claude/growth/video/`. Missing: read `references/video-kit.md` and build it with the founder's agreement, since it adds files to their repo. This is the slow part and happens once per project.
3. `V=${CLAUDE_PLUGIN_ROOT}/skills/short-video/scripts/video.mjs`. Run it from the project root. `node "$V" tools` installs the pinned recorder and renderer into `~/.cache/saas-growth-kit/video-tools` (once). Also needs Google Chrome, `ffmpeg` and Node 22.19+. If the leads dir is not `leads`, prefix every command with `LEADS_DIR=<dir>`.

## 1. Agree on the script

Write a beat table (seconds, words on screen, what is shown) and show it to the founder before filming, unless they already gave one. Re-shooting is slower than editing a table. Hook ideas and structures: `${CLAUDE_PLUGIN_ROOT}/skills/social/references/short-form-video.md`.

- One idea per video. The hook must read in the very first frame, which is also the cover.
- Headlines: sentence case, at most 2 lines, on screen long enough to read twice. Apply the banned words and style rules in growth.md.
- Claim only what the live product does today. Check prices and limits against the code, not memory.
- No invented reviews, numbers or customers shown as real. People in the footage are sample data.

## 2. Start the demo environment

Follow growth.md > Video: build the demo copy, start its server (use the session's preview tool when there is one), then `node "$V" seed` if the kit has a seed. Do not film on the founder's dev server or on production: the working tree may be half-edited, and those databases hold real people's data.

## 3. Record

```bash
node "$V" new <slug>              # project folder from the kit's template
node "$V" record <slug> <story>   # one take per file in stories/
node "$V" shot <slug> <name>      # full-length still of a page the kit names in `shots`
node "$V" shot <slug> </path> <name>   # the same for any page; both save film/assets/<name>.png
```

A story is a list of taps, typing and waits in `stories/<story>.json`. Edit or add files for a new script; the starter's `example.json` only shows the shape. Syntax: `~/.cache/saas-growth-kit/video-tools/node_modules/@gnawbit/tabretake/references/story.md`. Two additions here: `url` is a path on the demo server, and `"auth": true` records signed in. `record` ends by listing when each tap happened, which is what you need for cutting. Leave about a second of `wait` before a tap you want to cut to.

Record stories in the order the data flows, since a later one often needs what an earlier one created.

## 4. Cut

List the pieces to keep in `film.json`, then `node "$V" cut <slug>`:

```json
{ "start": 3, "segments": [{ "story": "book", "tap": "Send request", "before": 0.7, "duration": 1.8 }] }
```

Each segment is anchored to a tap: `tap` is text from the list `record` printed, `before` is how many seconds ahead of it to start. Anchoring to taps keeps the film timeline the same after a retake. Only `click` steps can be anchors, so to show typing, anchor to the next tap with a larger `before`. When a label repeats, add `"nth": 2`.

`cut` prints when each segment starts. In `film/index.html` it sets the times of `<video id="app">` and the click sounds between the `taps` markers, so leave those to it.

## 5. Build the film

Edit `film/index.html` (HyperFrames: HTML with `data-start` and `data-duration`, animated by one GSAP timeline). You own the headlines, end card, other sounds, the timeline at the bottom and the total length (`data-duration` on `#root`). Take scene times from the cut output and change them in both the attributes and the timeline.

- Apply the project's brand: its font (load a file from `film/assets/`, system fonts are swapped for another in the render), colours and forbidden imagery.
- Keep words inside TikTok's safe area: x 120-960 for y 240-840, and x 120-780 for y 840-1260. App buttons and captions cover the rest.
- Keep the phone still while taps happen, or nobody can follow them.
- A `<video>` may not sit inside another element that has `data-start`.
- Sound effects are bundled (Pixabay licence). Leave music to the founder: tracks added inside TikTok or Instagram are licensed there, files added here may not be.

## 6. Render and look

`node "$V" render <slug>` runs the checker, renders the MP4 and writes `sheet.png`, a contact sheet. The checker cannot judge the picture, so open the sheet and two or three full-size frames and look for:

- `localhost`, real emails, real customers or leads on screen
- a tap that lands on the wrong thing, a loading spinner, a half-finished transition
- text that is cut off, or gone before it can be read

Errors stop the render. Of the warnings, fix `outside_safe_zone` on text at rest; on text still sliding in it is fine. Also fine: `timeline_track_too_dense`, `nested_structure_needs_subcomposition`, and `container_overflow` on a still that scrolls inside the phone.

## 7. Hand over

Send the MP4 to the founder with its length, what was filmed and what was drawn, and that it has no music. Stop the demo server. If the script worked well, offer to save its stories and film as the kit's template.

## When a recording fails

- `TARGET_NOT_FOUND` or "Could not find a visible element": open the screenshot in `rec/<story>/diagnostics/`. Often the control has another role than expected (time slots and chips are commonly `radio`, not `button`).
- `STEP_TIMEOUT` with something covering the target: a sticky bar is in the way. Add a `scroll` step before it.
- Odd state on a retake: the first take already created the booking, order or card. Rebuild the demo environment and record again rather than patching.

## Rules

- Everything runs locally and free. Do not run `hyperframes auth`, `cloud`, `share`, `publish` or any generation command unless the founder agrees: they upload files or spend credits.
- Never publish, schedule or upload the video. The founder reviews and posts.
- `rec/`, session files and videos stay in the gitignored leads dir or `~/.cache`.
