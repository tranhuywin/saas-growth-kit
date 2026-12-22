#!/usr/bin/env node
// Shoots and cuts a vertical product video. Run from the project root. Steps: ../SKILL.md
// Project facts come from the video kit: ../references/video-kit.md
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = process.env.GROWTH_PROJECT_ROOT ?? process.cwd();
const KIT = path.join(ROOT, ".claude/growth/video");
const VIDEOS = path.resolve(ROOT, process.env.LEADS_DIR ?? "leads", "social/videos");
const TOOLS = path.join(os.homedir(), ".cache/saas-growth-kit/video-tools");
const STARTER = path.join(path.dirname(fileURLToPath(import.meta.url)), "../assets/template");
const PACKAGES = ["hyperframes@0.10.59", "@gnawbit/tabretake@0.7.3", "gsap@3.15.1"];
const FPS = 30;

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const seconds = (file) =>
  Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]));
const bin = (name) => path.join(TOOLS, "node_modules/.bin", name);

async function loadKit() {
  const file = path.join(KIT, "project.mjs");
  if (!fs.existsSync(file)) throw new Error(`No video kit at ${file}: see references/video-kit.md`);
  const { default: kit } = await import(pathToFileURL(file));
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(kit.baseUrl ?? ""))
    throw new Error("Kit baseUrl must be a local demo server, like http://localhost:5199");
  return { viewport: { width: 390, height: 600 }, scale: 3, ...kit };
}

function videoDir(slug) {
  if (!/^[a-z0-9-]+$/.test(slug ?? "")) throw new Error("Give a slug: a-z, 0-9 and dashes");
  return path.join(VIDEOS, slug);
}

function installTools() {
  fs.mkdirSync(TOOLS, { recursive: true });
  if (!fs.existsSync(path.join(TOOLS, "package.json"))) fs.writeFileSync(path.join(TOOLS, "package.json"), "{}");
  execFileSync("npm", ["install", "--save-exact", "--no-audit", "--no-fund", ...PACKAGES], { cwd: TOOLS, stdio: "inherit" });
}

async function create(slug) {
  const dir = videoDir(slug);
  if (fs.existsSync(dir)) throw new Error(`${dir} already exists`);
  try {
    execFileSync("git", ["-C", ROOT, "check-ignore", "-q", dir]);
  } catch {
    throw new Error(`${VIDEOS} is not gitignored: footage and session files must stay local`);
  }
  const kit = await loadKit();
  const own = path.join(KIT, "template");
  fs.cpSync(fs.existsSync(own) ? own : STARTER, dir, { recursive: true });
  const assets = path.join(dir, "film/assets");
  fs.mkdirSync(assets, { recursive: true });
  const sfx = path.join(TOOLS, "node_modules/hyperframes/dist/skills/media-use/audio/assets/sfx");
  for (const name of ["pop", "click", "whoosh-short", "notification", "chime"])
    fs.copyFileSync(path.join(sfx, `${name}.mp3`), path.join(assets, `${name}.mp3`));
  fs.copyFileSync(path.join(TOOLS, "node_modules/gsap/dist/gsap.min.js"), path.join(assets, "gsap.min.js"));
  for (const [name, source] of Object.entries(kit.assets ?? {})) fs.copyFileSync(source, path.join(assets, name));
  console.log(dir);
}

async function seed(...args) {
  const kit = await loadKit();
  if (!kit.seed) throw new Error("This kit has no seed()");
  await kit.seed(args, { screenshot: (page, out) => screenshot(kit, page, out) });
}

/** The taps of a take, at the moment the page has reacted to each one. */
function readTake(slug, name) {
  const dir = path.join(videoDir(slug), "rec", name);
  const { videoOffset, events } = readJson(path.join(dir, "record.json"));
  const taps = events
    .filter((e) => e.action === "click")
    .map((e) => ({ label: e.label, at: e.tEnd / 1000 + videoOffset }));
  return { file: path.join(dir, "recording.webm"), begins: videoOffset, ends: seconds(path.join(dir, "recording.webm")), taps };
}

async function record(slug, name) {
  const kit = await loadKit();
  const dir = videoDir(slug);
  let story = readJson(path.join(dir, "stories", `${name}.json`));
  if (kit.prepareStory) story = (await kit.prepareStory(name, story)) ?? story;
  const { auth, ...rest } = story;
  const config = { viewport: kit.viewport, scale: kit.scale, ...rest, url: new URL(rest.url, kit.baseUrl).href };
  const out = path.join(dir, "rec", name);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const configFile = path.join(dir, "rec", `${name}.json`);
  fs.writeFileSync(configFile, JSON.stringify(config, null, 2));
  const session = auth ? ["--storage-state", kit.storageState] : [];
  execFileSync(bin("tabretake"), ["record", "--config", configFile, "--out", out, "--browser", "chrome", ...session], {
    stdio: ["ignore", "ignore", "inherit"],
  });
  const take = readTake(slug, name);
  console.log(`${name}: usable from ${take.begins.toFixed(2)}s to ${take.ends.toFixed(2)}s`);
  for (const tap of take.taps) console.log(`  ${tap.at.toFixed(2)}s  ${tap.label}`);
}

async function screenshot(kit, { url, auth = false, fullPage = false }, out) {
  const { chromium } = createRequire(path.join(TOOLS, "package.json"))("playwright");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const context = await browser.newContext({
      viewport: kit.viewport,
      deviceScaleFactor: kit.scale,
      isMobile: true,
      hasTouch: true,
      ...(auth ? { storageState: kit.storageState } : {}),
    });
    const page = await context.newPage();
    await page.goto(new URL(url, kit.baseUrl).href, { waitUntil: "networkidle" });
    await page.addStyleTag({ content: "*{animation:none!important}" });
    await page.waitForTimeout(600);
    await page.screenshot({ path: out, fullPage });
  } finally {
    await browser.close();
  }
}

/** Full-length still of a page, for scrolling inside the phone. `page` is a kit shot name or a /path. */
async function shot(slug, page, name = page ?? "/") {
  const kit = await loadKit();
  const target = page?.startsWith("/") ? { url: page } : await kit.shots?.[page]?.();
  if (!target || name.startsWith("/")) throw new Error("Use: shot <slug> <kit shot name> or shot <slug> </path> <name>");
  await screenshot(kit, { fullPage: true, ...target }, path.join(videoDir(slug), `film/assets/${name}.png`));
}

/**
 * Cuts film/assets/app.mp4 from film.json. A segment starts `before` seconds ahead of a
 * tap and lasts `duration`, so retakes keep the same film timeline. Every tap inside a
 * segment gets a click sound, written between the taps markers in film/index.html.
 */
async function cut(slug) {
  const { viewport, scale } = await loadKit();
  const dir = videoDir(slug);
  const { start, segments } = readJson(path.join(dir, "film.json"));
  const stories = [...new Set(segments.map((s) => s.story))];
  const takes = Object.fromEntries(stories.map((story) => [story, readTake(slug, story)]));
  let film = start;
  const taps = [];
  const filters = segments.map((segment, i) => {
    const take = takes[segment.story];
    const anchor = take.taps.filter((e) => e.label.includes(segment.tap))[(segment.nth ?? 1) - 1];
    if (!anchor) throw new Error(`No tap "${segment.tap}" in ${segment.story}: ${take.taps.map((e) => e.label).join(" | ")}`);
    const from = anchor.at - segment.before;
    if (from < take.begins || from + segment.duration > take.ends)
      throw new Error(
        `${segment.story} "${segment.tap}" needs ${from.toFixed(2)}-${(from + segment.duration).toFixed(2)}s, ` +
          `the take has ${take.begins.toFixed(2)}-${take.ends.toFixed(2)}s: shorten the segment, or add a wait to the story and record again`,
      );
    for (const e of take.taps)
      if (e.at > from && e.at < from + segment.duration) taps.push({ label: e.label, at: film + e.at - from - 0.04 });
    console.log(`${film.toFixed(2)}s  ${segment.story}: ${segment.tap}`);
    film += segment.duration;
    const frames = Math.round(segment.duration * FPS);
    return `[${stories.indexOf(segment.story)}:v]fps=${FPS},trim=start=${from.toFixed(3)},setpts=PTS-STARTPTS,trim=end_frame=${frames}[s${i}]`;
  });
  console.log(`${film.toFixed(2)}s  footage ends`);
  const size = `${viewport.width * scale}:${viewport.height * scale}`;
  const concat = `${segments.map((_, i) => `[s${i}]`).join("")}concat=n=${segments.length},scale=${size},format=yuv420p`;
  execFileSync("ffmpeg", [
    "-v", "error", "-y",
    ...stories.flatMap((s) => ["-i", takes[s].file]),
    "-filter_complex", [...filters, concat].join(";"),
    "-an", "-c:v", "libx264", "-crf", "12", "-preset", "slow", "-g", "15", path.join(dir, "film/assets/app.mp4"),
  ]);

  const file = path.join(dir, "film/index.html");
  const html = fs.readFileSync(file, "utf8");
  const block = /(<!-- taps:start[^>]*-->)[\s\S]*?(\n\s*<!-- taps:end -->)/;
  const video = /(<video id="app"[^>]*?data-start=")[\d.]+(" data-duration=")[\d.]+/;
  if (!block.test(html) || !video.test(html)) throw new Error("film/index.html lost its taps markers or <video id=\"app\">");
  const tags = taps.map(
    (t, i) => `\n  <audio id="tap${i + 1}" src="assets/click.mp3" data-start="${t.at.toFixed(2)}" data-duration="0.35" data-volume="0.6"></audio>`,
  );
  fs.writeFileSync(
    file,
    html
      .replace(block, (_, open, close) => open + tags.join("") + close)
      .replace(video, (_, a, b) => `${a}${start}${b}${+(film - start).toFixed(2)}`),
  );
  console.log(`${taps.length} taps: ${taps.map((t) => `${t.at.toFixed(2)} ${t.label}`).join(", ")}`);
}

function render(slug) {
  const dir = videoDir(slug);
  const html = fs.readFileSync(path.join(dir, "film/index.html"), "utf8");
  const length = Number(html.match(/data-composition-id="root"[^>]*data-duration="([\d.]+)"/)?.[1]);
  const [, start, duration] = html.match(/<video id="app"[^>]*data-start="([\d.]+)" data-duration="([\d.]+)"/).map(Number);
  // HyperFrames only warns about this and cuts the footage off.
  if (!(length >= start + duration))
    throw new Error(`The film is ${length}s but its footage runs to ${start + duration}s: raise data-duration on #root`);
  const hyperframes = (args, stdio) =>
    execFileSync(bin("hyperframes"), args, {
      cwd: path.join(dir, "film"),
      stdio,
      env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1" },
    });
  hyperframes(["check", "--safe-zone=tiktok"], "inherit");
  const out = path.join(dir, `${slug}.mp4`);
  // Its progress bar would bury the warnings above.
  hyperframes(["render", "-q", "delivery", "--video-frame-format", "png", "-o", out], ["ignore", "ignore", "inherit"]);
  const sheet = path.join(dir, "sheet.png");
  const rows = Math.ceil((length * 1.5) / 9);
  const tile = `fps=1.5,scale=270:-1,tile=9x${rows}:padding=4`;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", out, "-vf", tile, "-frames:v", "1", sheet]);
  console.log(`${out} (${seconds(out).toFixed(1)}s)\n${sheet}`);
}

const commands = { tools: installTools, new: create, seed, record, shot, cut, render };
const [command, ...args] = process.argv.slice(2);
if (!Object.hasOwn(commands, command ?? "")) {
  console.error(`Usage: video.mjs ${Object.keys(commands).join("|")} …`);
  process.exit(1);
}
try {
  await commands[command](...args);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
