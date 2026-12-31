#!/usr/bin/env node
/**
 * Read how Reels did through Buffer, judge tests and schedule the next batch.
 *
 * Commands: pull | slots | schedule
 *
 * Run from the project root (or set GROWTH_PROJECT_ROOT). Everything project specific comes from
 * .claude/growth/reel-loop/config.json or the environment, never from this file:
 *
 *   config.json           { "channels": { "instagram": "<id>", "facebook": "<id>" }, "queueLimit": 10,
 *                           "slotsUtc": { "daily": "14:00", "extra": "00:00" }, "siteUrl": "https://..." }
 *                         Leave a channel out to skip that platform.
 *   BUFFER_ACCESS_TOKEN   Buffer personal access token (env, or a line in .dev.vars / .env in the project root)
 *   LEADS_DIR             local, gitignored data dir (default "leads"); the ledger and snapshots are in
 *                         <LEADS_DIR>/social/reel-loop/
 *
 * Examples:
 *   reels.mjs pull
 *   reels.mjs slots
 *   reels.mjs schedule --manifest path/to/manifest.json           # check and print the plan
 *   reels.mjs schedule --manifest path/to/manifest.json --apply   # create the posts
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(
  process.env.GROWTH_PROJECT_ROOT || process.cwd(),
);
const LEADS_DIR = path.resolve(REPO_ROOT, process.env.LEADS_DIR || "leads");
const DATA_DIR = path.join(LEADS_DIR, "social/reel-loop");
const LEDGER_PATH = path.join(DATA_DIR, "ledger.json");
const CONFIG_PATH = path.join(
  REPO_ROOT,
  ".claude/growth/reel-loop/config.json",
);
const PUBLISH_SCRIPT = fileURLToPath(
  new URL("../../social-autopost/scripts/publish.mjs", import.meta.url),
);
const GAP_MS = 60 * 60 * 1000; // closer than this counts as the same slot
// Instagram numbers arrive up to 48 hours late, and Facebook shows 0 until then.
const SETTLED_MS = 48 * 60 * 60 * 1000;
// Verdict thresholds are rules of thumb, not statistics.
const MIN_PLAYS = 100;
const MIN_REELS = 2;
const MIN_DIFFERENCE = 0.15;
// "voice" (or none): synthetic voice. "line": one joke or feeling, no claim. "caption": one line on screen, the sourced tip in the caption.
const FORMATS = ["voice", "line", "caption"];
const MAX_HASHTAGS = 5; // Instagram's cap per post since December 2025
const CAPTION_PREVIEW = 125; // roughly what the feed shows before "more"; reports for Reels go from 55 to 140

if (!fs.existsSync(CONFIG_PATH)) {
  console.error(`Missing config: ${CONFIG_PATH}`);
  process.exit(1);
}
const config = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
const PLATFORMS = ["instagram", "facebook"].filter((p) => config.channels?.[p]);
const HAS_IG = PLATFORMS.includes("instagram");
const HAS_FB = PLATFORMS.includes("facebook");

function loadToken() {
  if (process.env.BUFFER_ACCESS_TOKEN) return process.env.BUFFER_ACCESS_TOKEN;
  for (const file of [".dev.vars", ".env"]) {
    const p = path.join(REPO_ROOT, file);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(
        /^\s*BUFFER_ACCESS_TOKEN\s*=\s*["']?([^"'\s]+)["']?/,
      );
      if (m) return m[1];
    }
  }
  throw new Error("Missing BUFFER_ACCESS_TOKEN in env, .dev.vars or .env");
}

async function bufferGraphQL(query, variables) {
  const res = await fetch("https://api.buffer.com", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${loadToken()}`,
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) {
    throw new Error(
      `Buffer GraphQL error (${res.status}): ${JSON.stringify(json.errors || json)}`,
    );
  }
  return json.data;
}

async function fetchPosts() {
  const channelIds = PLATFORMS.map((p) => config.channels[p]);
  const { channel } = await bufferGraphQL(
    `query ($id: ChannelId!) { channel(input: { id: $id }) { organizationId } }`,
    { id: channelIds[0] },
  );
  const input = {
    organizationId: channel.organizationId,
    filter: { channelIds, status: ["sent", "scheduled", "error"] },
  };
  const posts = [];
  let after = null;
  do {
    const data = await bufferGraphQL(
      `query ($input: PostsInput!, $after: String) {
        posts(first: 100, after: $after, input: $input) {
          edges { node {
            id status dueAt sentAt channelService text metricsUpdatedAt
            error { message }
            metrics { type value }
            assets { __typename ... on VideoAsset { video { durationMs } } }
          } }
          pageInfo { hasNextPage endCursor }
        }
      }`,
      { input, after },
    );
    posts.push(...data.posts.edges.map((edge) => edge.node));
    const { hasNextPage, endCursor } = data.posts.pageInfo;
    after = hasNextPage ? endCursor : null;
  } while (after);
  return posts;
}

const readLedger = () =>
  fs.existsSync(LEDGER_PATH)
    ? JSON.parse(fs.readFileSync(LEDGER_PATH, "utf8"))
    : [];

function writeLedger(ledger) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(LEDGER_PATH, `${JSON.stringify(ledger, null, 2)}\n`);
}

const snippet = (text) => text.slice(0, 40).replace(/\s+/g, " ");

const show = (value, digits = 0) =>
  value === undefined || value === null ? "-" : Number(value).toFixed(digits);

function printTable(rows) {
  if (!rows.length) return console.log("(none)");
  const columns = Object.keys(rows[0]);
  const widths = columns.map((c) =>
    Math.max(c.length, ...rows.map((row) => String(row[c]).length)),
  );
  const line = (cells) =>
    cells.map((cell, i) => String(cell).padEnd(widths[i])).join("  ");
  console.log(line(columns));
  for (const row of rows) console.log(line(columns.map((c) => row[c])));
}

// One row per Reel: joined by ledger entry, else by identical caption.
function joinReels(posts, ledger) {
  const rows = [];
  // Stories have no video duration.
  const sent = posts
    .filter((p) => p.status === "sent" && p.assets[0]?.video?.durationMs)
    .sort((a, b) => a.sentAt.localeCompare(b.sentAt));
  for (const post of sent) {
    const platform = post.channelService;
    const entry = ledger.find((e) => e.posts?.[platform] === post.id);
    let row = rows.find(
      (r) =>
        !r[platform] &&
        (entry ? r.slug === entry.slug : !r.slug && r.text === post.text),
    );
    if (!row) {
      row = {
        slug: entry?.slug,
        name: entry?.slug ?? snippet(post.text),
        text: post.text,
        kind: entry?.kind,
        tags: entry?.tags,
        topic: entry?.topic,
        hook: entry?.hook,
        hookSeconds: entry?.hookSeconds,
        seconds: post.assets[0].video.durationMs / 1000,
        test: entry?.test,
        sentAt: post.sentAt,
      };
      rows.push(row);
    }
    row[platform] = {
      postId: post.id,
      sentAt: post.sentAt,
      metricsUpdatedAt: post.metricsUpdatedAt,
      metrics: Object.fromEntries(
        (post.metrics ?? []).map((m) => [m.type, m.value]),
      ),
    };
  }
  return rows;
}

const metric = (row, platform, type) =>
  row[platform]?.metrics[type] ?? undefined;

// Instagram only: total watch time comes in minutes, the average in seconds.
function watch(row) {
  const minutes = metric(row, "instagram", "totalTimeWatched");
  const average = metric(row, "instagram", "averageTimeWatched");
  if (minutes === undefined || !average) return {};
  const total = minutes * 60;
  return { total, average, plays: Math.round(total / average) };
}

function median(values) {
  const sorted = values.filter((v) => v !== undefined).sort((a, b) => a - b);
  if (!sorted.length) return undefined;
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function pool(rows) {
  const played = rows
    .map((row) => ({ ...watch(row), seconds: row.seconds }))
    .filter((w) => w.plays);
  const sum = (pick) => played.reduce((acc, w) => acc + pick(w), 0);
  const plays = sum((w) => w.plays);
  const total = sum((w) => w.total);
  return {
    reels: rows.length,
    playedReels: played.length,
    plays,
    avgWatch: plays ? total / plays : undefined,
    stay: plays ? (100 * total) / sum((w) => w.plays * w.seconds) : undefined,
    views: median(rows.map((r) => metric(r, "instagram", "views"))),
    impressions: median(rows.map((r) => metric(r, "facebook", "impressions"))),
  };
}

const poolColumns = (p) => ({
  reels: p.reels,
  ...(HAS_IG && {
    plays: p.plays,
    "avg watch s": show(p.avgWatch, 2),
    "stay %": show(p.stay),
    "med IG views": show(p.views),
  }),
  ...(HAS_FB && { "med FB impr": show(p.impressions) }),
});

function groupings(rows) {
  const tagKeys = new Set(rows.flatMap((r) => Object.keys(r.tags ?? {})));
  return {
    kind: (r) => r.kind,
    ...Object.fromEntries(
      [...tagKeys].map((key) => [key, (r) => r.tags?.[key]]),
    ),
    topic: (r) => r.topic,
    "hook speed": (r) => {
      if (r.hookSeconds == null) return null;
      return r.hookSeconds <= 1.6 ? "<=1.6s" : ">1.6s";
    },
    length: (r) => {
      if (r.seconds < 12) return "<12s";
      if (r.seconds < 20) return "12-20s";
      return r.seconds <= 30 ? "20-30s" : ">30s";
    },
  };
}

// Watch time and stay % both move with length mechanically, so length and format (which changes length) are judged on views.
const basisOf = (variable) =>
  variable === "length" || variable === "format"
    ? { key: "views", label: "median IG views" }
    : { key: "avgWatch", label: "avg watch time" };

function verdict(a, b, key) {
  const enough = (p) =>
    p.plays >= MIN_PLAYS && p.playedReels >= MIN_REELS && p[key] !== undefined;
  if (!enough(a) || !enough(b)) return "not enough data";
  const difference = Math.abs(a[key] - b[key]);
  const low = Math.min(a[key], b[key]);
  if (!difference || difference / low < MIN_DIFFERENCE) {
    return "no clear difference";
  }
  return a[key] > b[key] ? "A wins" : "B wins";
}

function reelColumns(row) {
  const ig = (type) => show(metric(row, "instagram", type));
  const { average, plays } = watch(row);
  return {
    sent: row.sentAt.slice(0, 10),
    slug: row.name,
    kind: row.kind ?? "-",
    sec: show(row.seconds, 1),
    "hook s": show(row.hookSeconds, 1),
    ...(HAS_IG && {
      "IG views": ig("views"),
      "IG plays": show(plays),
      "watch s": show(average, 2),
      "stay %": show(average && (100 * average) / row.seconds),
      shares: ig("shares"),
      saves: ig("saves"),
      comments: ig("comments"),
    }),
    ...(HAS_FB && {
      "FB impr": show(metric(row, "facebook", "impressions")),
      "FB reach": show(metric(row, "facebook", "reach")),
    }),
  };
}

async function pull() {
  const posts = await fetchPosts();
  const rows = joinReels(posts, readLedger());

  const date = new Date().toISOString().slice(0, 10);
  const snapshot = path.join(DATA_DIR, "snapshots", `${date}.json`);
  fs.mkdirSync(path.dirname(snapshot), { recursive: true });
  fs.writeFileSync(snapshot, `${JSON.stringify(rows, null, 2)}\n`);

  printTable(rows.map(reelColumns));

  const settled = rows.filter(
    (r) => Date.now() - Date.parse(r.sentAt) >= SETTLED_MS,
  );
  console.log(
    `\nGroups and tests use the ${settled.length} Reels posted at least 48 hours ago.`,
  );
  for (const [title, keyOf] of Object.entries(groupings(settled))) {
    const keys = [
      ...new Set(settled.map(keyOf).filter((k) => k != null)),
    ].sort();
    console.log(`\nBy ${title}`);
    printTable(
      keys.map((key) => ({
        [title]: key,
        ...poolColumns(pool(settled.filter((r) => keyOf(r) === key))),
      })),
    );
  }

  const tests = Map.groupBy(
    settled.filter((r) => r.test),
    (r) => r.test.id,
  );
  console.log("\nTests");
  if (!tests.size) console.log("(none)");
  for (const [id, members] of tests) {
    const { variable } = members[0].test;
    const [a, b] = ["A", "B"].map((arm) =>
      pool(members.filter((r) => r.test.arm === arm)),
    );
    const { key, label } = basisOf(variable);
    console.log(
      `\n${id} (${variable}, judged on ${label}): ${verdict(a, b, key)}`,
    );
    printTable([
      { arm: "A", ...poolColumns(a) },
      { arm: "B", ...poolColumns(b) },
    ]);
  }

  const failed = posts.filter(
    (p) => p.status === "error" && p.assets[0]?.__typename === "VideoAsset",
  );
  if (failed.length) {
    console.log("\nFailed posts");
    for (const p of failed) {
      console.log(
        `${p.channelService} ${p.id} ${p.dueAt}: ${p.error?.message ?? "no message"} (${snippet(p.text)})`,
      );
    }
  }
  console.log(`\nSnapshot: ${snapshot}`);
}

const waitingPosts = (posts) => posts.filter((p) => p.status === "scheduled");

const freeCount = (waiting, platform) =>
  config.queueLimit -
  waiting.filter((p) => p.channelService === platform).length;

const isTaken = (time, waiting) =>
  waiting.some((p) => Math.abs(Date.parse(p.dueAt) - time) <= GAP_MS);

// The next 7 days: the daily time on every day first, then the extra time on alternating days.
function freeSlots(waiting) {
  const free = Math.min(...PLATFORMS.map((p) => freeCount(waiting, p)));
  const today = new Date().toISOString().slice(0, 10);
  const at = (day, clock) =>
    Date.parse(`${today}T${clock}:00Z`) + day * 24 * 60 * 60 * 1000;
  const days = [1, 2, 3, 4, 5, 6, 7];
  return [
    ...days.map((day) => at(day, config.slotsUtc.daily)),
    ...days
      .filter((day) => day % 2)
      .map((day) => at(day, config.slotsUtc.extra)),
  ]
    .filter((time) => !isTaken(time, waiting))
    .slice(0, Math.max(free, 0))
    .sort((a, b) => a - b);
}

async function slots() {
  const waiting = waitingPosts(await fetchPosts());
  for (const platform of PLATFORMS) {
    const free = freeCount(waiting, platform);
    console.log(
      `${platform}: ${config.queueLimit - free}/${config.queueLimit} waiting, ${free} free`,
    );
  }
  const next = freeSlots(waiting);
  console.log("\nNext free slots (UTC):");
  if (!next.length) console.log("(none)");
  for (const time of next) console.log(new Date(time).toISOString());
}

function probe(file) {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_streams", "-show_format", "-of", "json", file],
    { encoding: "utf8", stdio: "pipe" },
  );
  const { streams, format } = JSON.parse(out);
  const video = streams.find((s) => s.codec_type === "video");
  return {
    size: `${video?.width}x${video?.height}`,
    hasAudio: streams.some((s) => s.codec_type === "audio"),
    duration: Number(format.duration),
  };
}

// Returns every problem at once, and fills entry.seconds from the file.
function validate(entries, ledger, waiting) {
  const problems = [];
  entries.forEach((entry, i) => {
    const fail = (message) =>
      problems.push(`${entry.slug || `entry ${i + 1}`}: ${message}`);

    if (!entry.file || !fs.existsSync(entry.file)) {
      fail(`file not found: ${entry.file}`);
    } else {
      try {
        const { size, hasAudio, duration } = probe(entry.file);
        if (size !== "1080x1920") fail(`video is ${size}, need 1080x1920`);
        if (!hasAudio) fail("video has no audio stream");
        if (!(duration >= 5 && duration <= 60)) {
          fail(`duration is ${duration}s, need 5 to 60`);
        }
        entry.seconds ??= Math.round(duration * 10) / 10;
      } catch {
        fail(`ffprobe cannot read ${entry.file}`);
      }
    }

    for (const field of ["slug", "topic", "hook", "caption"]) {
      if (!entry[field]?.trim()) fail(`${field} is empty`);
    }
    if (!["audience", "app"].includes(entry.kind)) {
      fail('kind must be "audience" or "app"');
    }
    const url = /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|app|net|org|io|co)\b/i;
    if (url.test(entry.caption ?? "")) fail("caption contains a URL");
    const hashtags = entry.caption?.match(/#[\p{L}\p{N}_]+/gu) ?? [];
    if (hashtags.length > MAX_HASHTAGS) {
      fail(`caption has ${hashtags.length} hashtags, at most ${MAX_HASHTAGS}`);
    }
    const format = entry.tags?.format;
    if (format !== undefined && !FORMATS.includes(format)) {
      fail(`tags.format must be one of ${FORMATS.join(", ")}`);
    }
    // A "line" Reel is a joke or a feeling and makes no claim to source.
    if (
      entry.kind === "audience" &&
      format !== "line" &&
      !entry.sources?.some((s) => /^https?:\/\//.test(s))
    ) {
      fail("audience entry needs a source URL");
    }

    const time = Date.parse(entry.dueAt);
    if (!/(Z|[+-]\d\d:\d\d)$/.test(entry.dueAt ?? "") || Number.isNaN(time)) {
      fail(`dueAt is not an ISO time with a zone: ${entry.dueAt}`);
    } else {
      if (time <= Date.now()) fail(`dueAt is in the past: ${entry.dueAt}`);
      // A resumed entry does not collide with its own post.
      const own = Object.values(entry.posts);
      const others = waiting.filter((p) => !own.includes(p.id));
      if (isTaken(time, others)) {
        fail(`dueAt ${entry.dueAt} is taken by a waiting post`);
      }
      for (const other of entries.slice(0, i)) {
        if (Math.abs(Date.parse(other.dueAt) - time) <= GAP_MS) {
          fail(`dueAt is within 60 minutes of ${other.slug}`);
        }
      }
    }

    if (entries.slice(0, i).some((other) => other.slug === entry.slug)) {
      fail("slug appears twice in the manifest");
    }
  });

  for (const platform of PLATFORMS) {
    const needed = entries.filter((e) => !e.posts[platform]).length;
    const free = freeCount(waiting, platform);
    if (needed > free) {
      problems.push(`${platform}: batch needs ${needed} slots, ${free} free`);
    }
  }

  const all = [...ledger, ...entries];
  for (const id of new Set(entries.flatMap((e) => e.test?.id ?? []))) {
    for (const arm of ["A", "B"]) {
      if (!all.some((e) => e.test?.id === id && e.test.arm === arm)) {
        problems.push(`test ${id}: no arm ${arm}`);
      }
    }
  }
  return problems;
}

function publish(entry, platform) {
  const args = [
    PUBLISH_SCRIPT,
    "post",
    ["--platform", platform],
    ["--channel", config.channels[platform]],
    entry.assetId ? ["--asset-id", entry.assetId] : ["--file", entry.file],
    ["--cover-ms", String(entry.coverMs ?? 0)],
    ["--text", entry.caption],
    ["--title", `${entry.topic} (Reel)`],
    ["--url", config.siteUrl],
    ["--mode", "customScheduled"],
    ["--scheduled-at", entry.dueAt],
    // Only the voiced format has a synthetic voice to disclose.
    platform === "instagram" && (entry.tags?.format ?? "voice") === "voice"
      ? "--ai-generated"
      : [],
  ].flat();
  const out = execFileSync(process.execPath, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  return JSON.parse(out.trim().split("\n").at(-1));
}

async function schedule(args) {
  const manifestPath = args[args.indexOf("--manifest") + 1];
  if (!args.includes("--manifest") || !manifestPath) {
    throw new Error("Usage: reels.mjs schedule --manifest <path> [--apply]");
  }
  const ledger = readLedger();
  // The ledger wins for what already exists, so a rerun resumes.
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")).map(
    (entry) => {
      const known = ledger.find((e) => e.slug === entry.slug);
      return {
        ...entry,
        assetId: known?.assetId ?? entry.assetId ?? null,
        posts: { instagram: null, facebook: null, ...known?.posts },
      };
    },
  );
  const isDone = (entry) => PLATFORMS.every((p) => entry.posts[p]);
  for (const { slug } of manifest.filter(isDone)) {
    console.log(`${slug}: already scheduled, skipped`);
  }
  const entries = manifest.filter((entry) => !isDone(entry));
  const problems = validate(entries, ledger, waitingPosts(await fetchPosts()));
  for (const { slug, caption } of entries) {
    const { length } = (caption ?? "").trim().split("\n")[0];
    if (length > CAPTION_PREVIEW) {
      console.log(
        `Warning: ${slug}: first caption line is ${length} characters, the feed shows about ${CAPTION_PREVIEW}`,
      );
    }
  }
  if (problems.length) {
    console.error(`${problems.length} problem(s):`);
    for (const problem of problems) console.error(`- ${problem}`);
    process.exit(1);
  }

  printTable(
    entries.map((e) => ({
      slug: e.slug,
      kind: e.kind,
      sec: show(e.seconds, 1),
      dueAt: e.dueAt,
      post: PLATFORMS.filter((p) => !e.posts[p]).join("+"),
      test: e.test ? `${e.test.id} ${e.test.arm}` : "-",
    })),
  );
  if (!args.includes("--apply")) {
    console.log("\nDry run. Add --apply to create the posts.");
    return;
  }

  for (const entry of entries) {
    for (const platform of PLATFORMS) {
      if (entry.posts[platform]) continue;
      const result = publish(entry, platform);
      entry.assetId = result.assetId;
      entry.posts[platform] = result.post.id;
      const { file, coverMs, ...record } = entry;
      const index = ledger.findIndex((e) => e.slug === entry.slug);
      ledger[index === -1 ? ledger.length : index] = record;
      writeLedger(ledger);
      console.log(`${entry.slug} ${platform}: ${result.post.id}`);
    }
  }
}

const [command, ...args] = process.argv.slice(2);
const run = { pull, slots, schedule }[command];
if (!run) {
  console.error(
    "Commands: pull | slots | schedule --manifest <path> [--apply]",
  );
  process.exit(1);
}
run(args).catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
