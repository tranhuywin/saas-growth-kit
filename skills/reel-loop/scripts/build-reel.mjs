#!/usr/bin/env node
/**
 * Build Reels from full-frame stock clips, in one of two shapes: many cuts with a voice, stacked captions and a
 * music bed, or one uncut clip with one line of text and music only.
 *
 *   build-reel.mjs <slug|all> --films <films.json> [--no-render]
 *
 * Run from the project root (or set GROWTH_PROJECT_ROOT). films.json is an array of { slug, kind, track, voice, beats }
 * or { slug, track, line, note, clip, from, seconds, top }: see reel() and oneLine() for the shapes and ../SKILL.md
 * for how to write one. Output: <LEADS_DIR>/social/videos/<slug>/ with
 * <slug>.mp4, sheet.png (2 frames a second), hook.png (the first 4 seconds) and meta.json { slug, hook, hookSeconds, seconds }.
 *
 * Project facts come from .claude/growth/reel-loop/config.json: `brand`, `music` and `clips`.
 * Tools: `video.mjs tools` of the short-video skill, ffmpeg, and a Python with kokoro-onnx and soundfile
 * at ~/.cache/saas-growth-kit/tts-venv (or HYPERFRAMES_PYTHON).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(process.env.GROWTH_PROJECT_ROOT || process.cwd());
const VIDEOS = path.resolve(ROOT, process.env.LEADS_DIR || "leads", "social/videos");
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, ".claude/growth/reel-loop/config.json"), "utf8"));
const BRAND = CONFIG.brand;
const MUSIC = path.resolve(ROOT, CONFIG.music);
const CLIPS = path.resolve(ROOT, CONFIG.clips);
const CACHE = path.join(os.homedir(), ".cache/saas-growth-kit");
const MODULES = path.join(CACHE, "video-tools/node_modules");
const HYPERFRAMES = path.join(MODULES, ".bin/hyperframes");
const SFX = path.join(MODULES, "hyperframes/dist/skills/media-use/audio/assets/sfx");
const ENV = {
  ...process.env,
  HYPERFRAMES_NO_TELEMETRY: "1",
  HYPERFRAMES_PYTHON: process.env.HYPERFRAMES_PYTHON || path.join(CACHE, "tts-venv/bin/python"),
};
const FONT = `brand${path.extname(BRAND.font)}`;
const MARK = `mark${path.extname(BRAND.mark)}`;
const SHARED = {
  [FONT]: path.resolve(ROOT, BRAND.font),
  [MARK]: path.resolve(ROOT, BRAND.mark),
  "gsap.min.js": path.join(MODULES, "gsap/dist/gsap.min.js"),
  "pop.mp3": path.join(SFX, "pop.mp3"),
  "whoosh-short.mp3": path.join(SFX, "whoosh-short.mp3"),
};

const esc = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const f = (seconds) => seconds.toFixed(2);

const CSS = `@font-face{font-family:"Brand";src:url("assets/${FONT}");font-weight:100 900;font-stretch:50% 200%}
:root{--accent:${BRAND.accent};--ink:${BRAND.ink}}
*{margin:0;box-sizing:border-box}body{background:var(--ink)}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:"Brand",sans-serif;color:var(--ink);background:var(--ink)}
video{position:absolute;left:0;top:0;width:1080px;height:1920px;display:block}
.kind,.sign{position:absolute;left:120px;display:flex;align-items:center;color:#fff;background:rgb(20 22 26/.7);box-shadow:inset 0 0 0 3px rgb(255 255 255/.24),inset 0 3px 0 rgb(255 255 255/.22)}
.kind{top:250px;height:84px;padding:0 32px;border-radius:42px;font-weight:600;font-size:38px}
.word{position:absolute;left:120px;top:1010px;width:660px;height:150px;display:flex;align-items:center;justify-content:center}
.word span{display:block;padding:12px 40px 20px;border-radius:999px;background:#fff;font-weight:700;line-height:1.05;letter-spacing:-.02em;white-space:nowrap;box-shadow:0 6px 11px rgb(16 24 40/.06),0 66px 133px -33px rgb(16 24 40/.3)}
.word.key span{background:var(--accent);color:#fff}
.sign{top:880px;height:110px;padding:0 38px 0 26px;gap:.3em;border-radius:55px;font-size:44px;line-height:1;${BRAND.nameStyle ?? "font-weight:800"}}
.sign img{width:1.4em;height:1.4em}`;

function seconds(file) {
  return Number(String(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file])).trim());
}

/** Splits a spoken line into caption chunks of at most 3 words and ~13 letters; a chunk with a *starred* word is drawn on key-blue. */
function chunks(text) {
  const out = [];
  let now = [];
  const flush = () => { if (now.length) out.push(now); now = []; };
  for (const word of text.split(" ")) {
    const letters = [...now, word].join(" ").replaceAll("*", "").length;
    if (now.length === 3 || (now.length && letters > 13)) flush();
    now.push(word);
    if (/[.,?!]$/.test(word)) flush();
  }
  flush();
  return out.map((words) => {
    const raw = words.join(" ");
    return { text: raw.replaceAll("*", "").replace(/[.,]$/, ""), key: raw.includes("*"), weight: words.reduce((sum, word) => sum + word.replaceAll("*", "").length + 2 + (/[.,?!]$/.test(word) ? 3 : 0), 0) };
  });
}

/** Cuts the silence Kokoro leaves at both ends, so the hook starts on frame 0 and the next beat follows at once. */
function trimSilence(wav) {
  const cut = "silenceremove=start_periods=1:start_threshold=-40dB";
  const tmp = wav.replace(".wav", ".trim.wav");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", wav, "-af", `${cut},areverse,${cut},areverse`, tmp]);
  fs.renameSync(tmp, wav);
}

function setup({ slug, track }) {
  const dir = path.join(VIDEOS, slug);
  const filmDir = path.join(dir, "film");
  const assets = path.join(filmDir, "assets");
  fs.mkdirSync(assets, { recursive: true });
  for (const [name, source] of Object.entries(SHARED)) fs.copyFileSync(source, path.join(assets, name));
  fs.writeFileSync(path.join(filmDir, "hyperframes.json"), JSON.stringify({ name: slug }));
  fs.copyFileSync(path.join(MUSIC, `${track}.mp3`), path.join(assets, "music.mp3"));
  return { slug, dir, filmDir, assets };
}

/** Cuts part of a stock clip to a full 9:16 frame without sound. */
function cutClip(clip, from, length, out) {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(from), "-t", String(length), "-i", path.join(CLIPS, `${clip}.mp4`),
    "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30", "-an", "-c:v", "libx264", "-crf", "16", "-g", "10", "-pix_fmt", "yuv420p", out]);
}

/** Writes the page hyperframes renders, and meta.json. */
function writeFilm({ slug, dir, filmDir }, { css = "", body, tweens = [], total, hook, hookSeconds }) {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><title>${esc(slug)}</title><style>${CSS}${css}</style></head><body>
<div id="root" data-composition-id="root" data-start="0" data-duration="${f(total)}" data-width="1080" data-height="1920" data-fps="30">
${body.join("\n")}
</div><script src="assets/gsap.min.js"></script><script>
const tl=gsap.timeline({paused:true});
${tweens.join("\n")}
window.__timelines=window.__timelines||{};window.__timelines["root"]=tl;
</script></body></html>`;
  fs.writeFileSync(path.join(filmDir, "index.html"), html);
  fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify({ slug, hook, hookSeconds, seconds: Number(f(total)) }, null, 2));
  return { slug, dir, filmDir, total };
}

/**
 * One Reel: `beats` are { say, clips: [{ clip, from }] }. The voice sets each beat's length; its clips share it evenly.
 * The first beat can be { hook: "line|*line" } in place of `say`: at most 6 words, spoken faster, every line on screen from frame 0.
 * `top` moves the last hook line (default 1010) when the lines would cover what the clip shows.
 */
function reel({ slug, kind, track, voice, beats }) {
  const film = setup({ slug, track });
  const { filmDir, assets } = film;

  const videos = [];
  const overlays = [];
  const audio = [];
  const tweens = [];
  let at = 0;
  let shot = 0;
  let word = 0;
  let hookSeconds = 0;
  beats.forEach((beat, index) => {
    const spoken = (beat.hook ?? beat.say).replaceAll("*", "").replaceAll("|", " ");
    const speed = beat.hook ? "1.25" : "1.15";
    const wav = path.join(assets, `v${index + 1}.wav`);
    const stamp = path.join(assets, `v${index + 1}.txt`);
    const key = beat.hook ? `${voice}|${speed}|trim|${spoken}` : `${voice}|${spoken}`;
    if (!fs.existsSync(wav) || !fs.existsSync(stamp) || fs.readFileSync(stamp, "utf8") !== key) {
      execFileSync(HYPERFRAMES, ["tts", spoken, "-o", `assets/v${index + 1}.wav`, "--voice", voice, "--speed", speed], { cwd: filmDir, stdio: ["ignore", "ignore", "inherit"], env: ENV });
      if (beat.hook) trimSilence(wav);
      fs.writeFileSync(stamp, key);
    }
    const voiced = seconds(wav);
    if (index === 0) hookSeconds = voiced;
    const last = index === beats.length - 1;
    const length = voiced + (last ? 1.4 : 0.1);
    audio.push(`<audio id="v${index + 1}" src="assets/v${index + 1}.wav" data-start="${f(at)}" data-duration="${f(voiced)}" data-volume="1"></audio>`);

    const each = length / beat.clips.length;
    beat.clips.forEach((cut, n) => {
      shot += 1;
      const id = `c${shot}`;
      cutClip(cut.clip, cut.from, each + 0.1, path.join(assets, `${id}.mp4`));
      const start = at + n * each;
      // runs 0.05s into the next shot, which is drawn on top: rounded times otherwise leave one empty frame at a cut
      videos.push(`<video id="${id}" class="clip" src="assets/${id}.mp4" data-start="${f(start)}" data-duration="${f(each + 0.05)}" data-track-index="${shot}" muted playsinline></video>`);
      const [from, to] = shot % 2 ? [1.02, 1.14] : [1.16, 1.04];
      tweens.push(`tl.fromTo("#${id}",{scale:${from}},{scale:${to},duration:${f(each)},ease:"none"},${f(start)});`);
      if (shot > 1) audio.push(`<audio id="s${shot}" src="assets/${n === 0 ? "whoosh-short.mp3" : "pop.mp3"}" data-start="${f(start)}" data-duration="0.4" data-volume="${n === 0 ? 0.14 : 0.1}"></audio>`);
    });

    if (beat.hook) {
      const lines = beat.hook.split("|");
      lines.forEach((line, n) => {
        word += 1;
        const text = line.replaceAll("*", "").replace(/[.,]$/, "");
        const size = Math.min(110, Math.floor(590 / (text.length * 0.7)));
        overlays.push(`<div id="w${word}" class="word clip${line.includes("*") ? " key" : ""}" style="top:${(beat.top ?? 1010) - (lines.length - 1 - n) * 156}px" data-start="0.00" data-duration="${f(length)}" data-track-index="${70 + n}"><span id="w${word}t" style="font-size:${size}px">${esc(text)}</span></div>`);
      });
      at += length;
      return;
    }

    const parts = chunks(beat.say);
    const sum = parts.reduce((total, part) => total + part.weight, 0);
    const speech = voiced - 0.2;
    let clock = at + 0.04;
    parts.forEach((part, n) => {
      word += 1;
      const span = (part.weight / sum) * speech;
      const until = n === parts.length - 1 ? at + length : clock + span;
      const size = Math.min(96, Math.floor(590 / (part.text.length * 0.7)));
      overlays.push(`<div id="w${word}" class="word clip${part.key ? " key" : ""}" data-start="${f(word === 1 ? 0 : clock)}" data-duration="${f(until - (word === 1 ? 0 : clock))}" data-track-index="60"><span id="w${word}t" style="font-size:${size}px">${esc(part.text)}</span></div>`);
      // the opening chunk is on screen from frame 0, so the first frame reads as a cover
      if (word > 1) tweens.push(`tl.fromTo("#w${word}t",{scale:.96,opacity:0},{scale:1,opacity:1,duration:.18,ease:"power2.out"},${f(clock)});`);
      clock += span;
    });
    if (last) {
      overlays.push(`<div id="sign" class="sign clip" data-start="${f(at)}" data-duration="${f(length)}" data-track-index="61"><img src="assets/${MARK}" alt=""/>${esc(BRAND.name)}</div>`);
      tweens.push(`tl.fromTo("#sign",{opacity:0,y:30},{opacity:1,y:0,duration:.25,ease:"power2.out"},${f(at + 0.3)});`);
    }
    at += length;
  });
  const total = at;
  const hook = (beats[0].hook ?? beats[0].say).replaceAll("*", "").replaceAll("|", " ");
  return writeFilm(film, {
    body: [
      videos.join("\n"),
      `<div id="kind" class="kind clip" data-start="0" data-duration="${f(total)}" data-track-index="59">${esc(kind)}</div>`,
      overlays.join("\n"),
      `<audio id="music" src="assets/music.mp3" data-start="0" data-duration="${f(total)}" data-fade-out="1.2" data-volume="0.13"></audio>`,
      audio.join("\n"),
    ],
    tweens,
    total,
    hook,
    hookSeconds: Number(f(hookSeconds)),
  });
}

/**
 * One-line Reel: one uncut clip and one `line` of text ("First row|second row") on screen for the whole video, music only.
 * `note` is a smaller second box under it. `top` moves the boxes (default 300) when they would cover what the clip shows.
 */
function oneLine({ slug, track, line, note, clip, from, seconds: total, top = 300 }) {
  const film = setup({ slug, track });
  const source = seconds(path.join(CLIPS, `${clip}.mp4`));
  if (from + total > source) throw new Error(`${slug}: clip ${clip} is ${f(source)}s long, too short for from ${from} + seconds ${total}`);
  cutClip(clip, from, total, path.join(film.assets, "c1.mp4"));
  // the music is the only sound here, so it is brought to social loudness; the voiced shape keeps it as a quiet bed
  execFileSync("ffmpeg", ["-v", "error", "-y", "-t", String(total), "-i", path.join(MUSIC, `${track}.mp3`), "-af", "loudnorm=I=-16:TP=-1.5", "-ar", "48000", path.join(film.assets, "music.mp3")]);

  const rows = line.split("|");
  // TikTok's safe area narrows below y=840
  const width = top + (rows.length + (note ? 2 : 0)) * 66 + 70 <= 840 ? 840 : 660;
  const longest = Math.max(...rows.map((row) => row.length));
  const size = Math.min(54, Math.floor((width - 72) / (longest * 0.5)));
  const box = (attribute, text) => `<span ${attribute}>${text.split("|").map(esc).join("<br/>")}</span>`;
  return writeFilm(film, {
    css: `
.line{position:absolute;left:120px;width:${width}px;display:flex;flex-direction:column;align-items:flex-start;gap:16px}
.line span{max-width:100%;padding:24px 36px 28px;border-radius:33px;background:#fff;font-weight:700;line-height:1.2;letter-spacing:-.02em;text-align:left;box-shadow:0 6px 11px rgb(16 24 40/.06),0 66px 133px -33px rgb(16 24 40/.3)}
.line .note{font-size:38px;font-weight:600}`,
    body: [
      `<video id="c1" class="clip" src="assets/c1.mp4" data-start="0" data-duration="${f(total)}" data-track-index="1" muted playsinline></video>`,
      `<div id="line" class="line clip" style="top:${top}px" data-start="0" data-duration="${f(total)}" data-track-index="60">${box(`style="font-size:${size}px"`, line)}${note ? box('class="note"', note) : ""}</div>`,
      `<audio id="music" src="assets/music.mp3" data-start="0" data-duration="${f(total)}" data-fade-out="1.2" data-volume="1"></audio>`,
    ],
    total,
    hook: rows.join(" "),
    hookSeconds: null,
  });
}

function render({ slug, dir, filmDir, total }) {
  const run = (args, stdio) => execFileSync(HYPERFRAMES, args, { cwd: filmDir, stdio, env: ENV });
  run(["check", "--safe-zone=tiktok"], "inherit");
  const out = path.join(dir, `${slug}.mp4`);
  run(["render", "-q", "delivery", "--video-frame-format", "png", "-o", out], ["ignore", "ignore", "inherit"]);
  const rows = Math.ceil((total * 2) / 10);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", out, "-vf", `fps=2,scale=216:-1,tile=10x${rows}:padding=4`, "-frames:v", "1", path.join(dir, "sheet.png")]);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", out, "-vf", "fps=4,scale=240:-1,tile=8x2:padding=4", "-frames:v", "1", path.join(dir, "hook.png")]);
  console.log(`${out} (${total.toFixed(1)}s)`);
}

const args = process.argv.slice(2);
const filmsAt = args.indexOf("--films");
if (!args[0] || filmsAt < 0) throw new Error("Usage: build-reel.mjs <slug|all> --films <films.json> [--no-render]");
const films = JSON.parse(fs.readFileSync(args[filmsAt + 1], "utf8"));
const picked = args[0] === "all" ? films : films.filter((film) => film.slug === args[0]);
if (!picked.length) throw new Error(`No film "${args[0]}". Known: ${films.map((film) => film.slug).join(", ")}`);
for (const film of picked) {
  if (!film.line && !film.beats) throw new Error(`Film "${film.slug}" needs "line" or "beats"`);
  const built = film.line ? oneLine(film) : reel(film);
  console.log(`${film.slug}: ${built.total.toFixed(1)}s`);
  if (!args.includes("--no-render")) render(built);
}
