#!/usr/bin/env node
/**
 * Publish rendered social images through Buffer.
 *
 * Commands: upload | channels | post | batch | delete | log
 *
 * Run from the project root (or set GROWTH_PROJECT_ROOT). Everything project specific comes from
 * flags or environment, never from this file:
 *
 *   BUFFER_ACCESS_TOKEN   Buffer personal access token (env, or a line in .dev.vars / .env in the project root)
 *   LEADS_DIR             local, gitignored data dir (default "leads"); the dedupe log is <LEADS_DIR>/social/published.jsonl
 *   R2_BUCKET             Cloudflare R2 bucket for `upload` (or --bucket)
 *   R2_PUBLIC_BASE        public URL prefix that maps to the bucket root, no trailing slash,
 *                         e.g. https://example.com/m (or --public-base)
 *   R2_KEY_PREFIX         object key folder (default "pins"; or --key-prefix)
 *
 * Examples:
 *   # 1) Upload a PNG to R2 and print its public URL (for Buffer MCP upload_asset + create_post):
 *   publish.mjs upload --file leads/social/pins/my-pin.png --slug my-pin
 *
 *   # 2) List connected Buffer channels and Pinterest boards:
 *   publish.mjs channels
 *
 *   # 3) Upload + queue a post via Buffer's GraphQL API (--platform pinterest|instagram|facebook|threads|tiktok):
 *   publish.mjs post --platform pinterest --file leads/social/pins/my-pin.png --channel <ID> \
 *     --board <BOARD_SERVICE_ID> --title "..." --text "..." --url "https://example.com/page" --mode addToQueue
 *
 *   # Use --image-url <https url> instead of --file to skip the upload.
 *   # First time on a channel: --mode saveToDraft, inspect the draft in Buffer, then addToQueue.
 */

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = path.resolve(process.env.GROWTH_PROJECT_ROOT || process.cwd());
const LEADS_DIR = path.resolve(REPO_ROOT, process.env.LEADS_DIR || "leads");
const LOG_PATH = path.join(LEADS_DIR, "social/published.jsonl");
const BUFFER_API_URL = "https://api.buffer.com";

function loadDevVarsToken() {
  if (process.env.BUFFER_ACCESS_TOKEN) return process.env.BUFFER_ACCESS_TOKEN;
  for (const file of [".dev.vars", ".env"]) {
    const p = path.join(REPO_ROOT, file);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*BUFFER_ACCESS_TOKEN\s*=\s*["']?([^"'\s]+)["']?/);
      if (m) return m[1];
    }
  }
  return null;
}

function r2Config(flags = {}) {
  const bucket = flags.bucket || process.env.R2_BUCKET;
  const publicBase = (flags["public-base"] || process.env.R2_PUBLIC_BASE || "").replace(/\/+$/, "");
  const keyPrefix = (flags["key-prefix"] || process.env.R2_KEY_PREFIX || "pins").replace(/^\/+|\/+$/g, "");
  if (!bucket || !publicBase) {
    throw new Error("Upload needs an R2 bucket and public URL prefix: set R2_BUCKET and R2_PUBLIC_BASE (or --bucket / --public-base), or pass --image-url.");
  }
  return { bucket, publicBase, keyPrefix };
}

function uploadToR2(localFile, slugHint = "pin", flags = {}) {
  const { bucket, publicBase, keyPrefix } = r2Config(flags);
  const absFile = path.resolve(localFile);
  if (!fs.existsSync(absFile)) {
    throw new Error(`File not found: ${absFile}`);
  }
  const datePart = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const rand = crypto.randomBytes(6).toString("hex");
  const cleanSlug = path
    .basename(slugHint, path.extname(slugHint))
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 36);

  const objectKey = `${keyPrefix}/${datePart}-${rand}-${cleanSlug}.png`;
  execFileSync(
    "npx",
    [
      "wrangler",
      "r2",
      "object",
      "put",
      `${bucket}/${objectKey}`,
      `--file=${absFile}`,
      "--content-type=image/png",
      "--remote",
    ],
    { cwd: REPO_ROOT, stdio: "pipe" },
  );

  return {
    key: objectKey,
    publicUrl: `${publicBase}/${objectKey}`,
  };
}

async function bufferGraphQL(query, variables = {}) {
  const token = loadDevVarsToken();
  if (!token) {
    throw new Error(
      "Missing BUFFER_ACCESS_TOKEN in env, .dev.vars or .env. Either connect Buffer MCP (https://mcp.buffer.com/mcp) via OAuth, or set BUFFER_ACCESS_TOKEN.",
    );
  }
  const res = await fetch(BUFFER_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) {
    throw new Error(`Buffer GraphQL error (${res.status}): ${JSON.stringify(json.errors || json)}`);
  }
  return json.data;
}

/** Buffer rejects videos given by URL, so the file goes to Buffer's own storage. Returns the asset id. */
async function uploadVideoToBuffer(localFile, channelId) {
  const { channel } = await bufferGraphQL(
    `query GetChannelOrg($id: ChannelId!) { channel(input: { id: $id }) { organizationId } }`,
    { id: channelId },
  );
  const body = fs.readFileSync(path.resolve(localFile));
  if (body.length > 100 * 1024 * 1024) throw new Error("Video is over 100 MB, the limit for a single upload request");
  const base64 = (value) => Buffer.from(value).toString("base64");
  const res = await fetch("https://uploads.buffer.com/uploads", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${loadDevVarsToken()}`,
      "Tus-Resumable": "1.0.0",
      "Content-Type": "application/offset+octet-stream",
      "Upload-Length": String(body.length),
      "Upload-Metadata": `filename ${base64(path.basename(localFile))},organizationId ${base64(channel.organizationId)}`,
    },
    body,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Buffer upload failed (${res.status}): ${text}`);
  const asset = JSON.parse(text);
  if (asset.status !== "ready") throw new Error(`Buffer asset ${asset.id} is ${asset.status}; retry with --asset-id ${asset.id}`);
  return asset.id;
}

async function listChannels() {
  const accountData = await bufferGraphQL(`
    query GetOrganizations {
      account {
        organizations {
          id
          name
        }
      }
    }
  `);
  const orgs = accountData?.account?.organizations || [];
  const results = [];
  for (const org of orgs) {
    const chData = await bufferGraphQL(
      `
      query GetChannels($orgId: OrganizationId!) {
        channels(input: { organizationId: $orgId }) {
          id
          name
          service
          metadata {
            ... on PinterestMetadata {
              boards {
                serviceId
                name
              }
            }
          }
        }
      }
    `,
      { orgId: org.id },
    );
    results.push({ organization: org, channels: chData?.channels || [] });
  }
  console.log(JSON.stringify(results, null, 2));
}

function appendLog(entry) {
  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.appendFileSync(LOG_PATH, `${JSON.stringify({ ...entry, loggedAt: new Date().toISOString() })}\n`, "utf8");
}

function parseFlags(argv) {
  const flags = { _: [] };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      flags._.push(a);
    }
  }
  return flags;
}

async function main() {
  const flags = parseFlags(process.argv);
  const cmd = flags._[0];

  if (cmd === "upload") {
    if (!flags.file) {
      console.error("Usage: publish.mjs upload --file path/to/image.png [--slug name] [--bucket B] [--public-base URL]");
      process.exit(1);
    }
    const uploaded = uploadToR2(flags.file, flags.slug || flags.file, flags);
    console.log(JSON.stringify({ ok: true, ...uploaded }));
    return;
  }

  if (cmd === "log") {
    appendLog({
      platform: flags.platform || "pinterest",
      url: flags.url,
      title: flags.title,
      imageUrl: flags["image-url"],
      postId: flags["post-id"] || null,
      board: flags.board || null,
      via: flags.via || "buffer-mcp",
    });
    console.log(JSON.stringify({ ok: true, loggedTo: LOG_PATH }));
    return;
  }

  function isVideoPost(flags) {
    return Boolean(flags["asset-id"]) || /\.mp4$/i.test(flags.file || "");
  }

  /**
   * Buffer metadata per platform. Instagram and Threads do not make links in the caption clickable,
   * so the destination URL goes in the first comment (Instagram) or a link attachment (Threads).
   * TikTok via Buffer takes images as a photo post; title is optional.
   * A Facebook video goes out as a Reel; an image post can carry the destination URL as a link attachment.
   */
  function platformMetadata(platform, flags) {
    if (platform === "pinterest") {
      return { pinterest: { boardServiceId: flags.board, title: flags.title, url: flags.url } };
    }
    if (platform === "instagram") {
      return {
        instagram: {
          type: isVideoPost(flags) ? "reel" : "post",
          shouldShareToFeed: true,
          ...(flags["first-comment"] ? { firstComment: flags["first-comment"] } : {}),
          ...(flags["ai-generated"] ? { isAiGenerated: true } : {}),
        },
      };
    }
    if (platform === "facebook") {
      return {
        facebook: {
          type: isVideoPost(flags) ? "reel" : "post",
          ...(flags.url && !isVideoPost(flags) ? { linkAttachment: { url: flags.url } } : {}),
          ...(flags["first-comment"] ? { firstComment: flags["first-comment"] } : {}),
        },
      };
    }
    if (platform === "threads") {
      return { threads: { type: "post", ...(flags.url ? { linkAttachment: { url: flags.url } } : {}) } };
    }
    return { tiktok: { ...(flags.title ? { title: flags.title } : {}) } };
  }

  if (cmd === "channels") {
    await listChannels();
    return;
  }

  if (cmd === "post") {
    const platform = flags.platform || "pinterest";
    const required = {
      pinterest: ["channel", "board", "title", "text", "url"],
      instagram: ["channel", "text"],
      facebook: ["channel", "text"],
      threads: ["channel", "text"],
      tiktok: ["channel", "text"],
    }[platform];
    if (!required) {
      console.error(`Unknown --platform ${platform} (pinterest|instagram|facebook|threads|tiktok)`);
      process.exit(1);
    }
    for (const req of required) {
      if (!flags[req]) {
        console.error(`Missing required --${req}`);
        process.exit(1);
      }
    }
    const isVideo = isVideoPost(flags);
    if (isVideo && platform !== "instagram" && platform !== "facebook") {
      console.error("Video posts are supported for --platform instagram and facebook only");
      process.exit(1);
    }
    const imageUrl = isVideo
      ? null
      : flags["image-url"] || uploadToR2(flags.file, flags.slug || flags.file, flags).publicUrl;
    const assetId = isVideo ? flags["asset-id"] || (await uploadVideoToBuffer(flags.file, flags.channel)) : null;
    const coverMs = flags["cover-ms"] ? Number(flags["cover-ms"]) : null;
    const asset = isVideo
      ? { video: { id: assetId, ...(coverMs === null ? {} : { metadata: { thumbnailOffset: coverMs } }) } }
      : { image: { url: imageUrl } };
    const asDraft = flags.mode === "saveToDraft";
    const mode = asDraft ? "addToQueue" : flags.mode || "addToQueue";

    const data = await bufferGraphQL(
      `
      mutation CreateSocialPost($input: CreatePostInput!) {
        createPost(input: $input) {
          __typename
          ... on PostActionSuccess {
            post {
              id
              status
              dueAt
              text
            }
          }
          ... on MutationError {
            message
          }
        }
      }
    `,
      {
        input: {
          channelId: flags.channel,
          text: flags.text,
          schedulingType: "automatic",
          mode,
          ...(asDraft ? { saveToDraft: true } : {}),
          ...(flags["scheduled-at"] ? { dueAt: flags["scheduled-at"] } : {}),
          assets: [asset],
          metadata: platformMetadata(platform, flags),
        },
      },
    );

    const result = data?.createPost;
    if (!result?.post) {
      throw new Error(`Buffer createPost failed: ${result?.__typename}: ${result?.message}${assetId ? ` (retry with --asset-id ${assetId})` : ""}`);
    }

    appendLog({
      platform,
      url: flags.url || null,
      title: flags.title || null,
      ...(isVideo ? { assetId } : { imageUrl }),
      postId: result?.post?.id || null,
      dueAt: result?.post?.dueAt || null,
      board: flags.board || null,
      via: "buffer-graphql",
    });

    console.log(JSON.stringify({ ok: true, imageUrl, assetId, post: result?.post }));
    return;
  }

  if (cmd === "batch") {
    if (!flags.manifest || !flags.channel) {
      console.error(
        "Usage: publish.mjs batch --manifest path/to/manifest.json --channel <CHANNEL_ID> [--board <DEFAULT_BOARD_SERVICE_ID>] [--mode addToQueue|saveToDraft] [--limit N]",
      );
      process.exit(1);
    }
    const allItems = JSON.parse(fs.readFileSync(path.resolve(flags.manifest), "utf8"));
    const alreadyPublished = new Set();
    if (fs.existsSync(LOG_PATH)) {
      for (const line of fs.readFileSync(LOG_PATH, "utf8").split(/\r?\n/)) {
        if (!line.trim()) continue;
        try {
          const rec = JSON.parse(line);
          alreadyPublished.add(`${rec.url}::${rec.title}`);
        } catch {}
      }
    }
    const pendingItems = allItems.filter((it) => !alreadyPublished.has(`${it.url}::${it.title}`));
    const limit = flags.limit ? Number(flags.limit) : pendingItems.length;
    const items = pendingItems.slice(0, limit);
    const mode = flags.mode || "addToQueue";
    const summary = [];
    for (const item of items) {
      const boardId = item.boardServiceId || flags.board;
      if (!boardId) {
        throw new Error(`Missing boardServiceId for "${item.title}" (and no --board fallback given)`);
      }
      const imageUrl = item.imageUrl || uploadToR2(item.file, item.slug || item.file, flags).publicUrl;
      const data = await bufferGraphQL(
        `
        mutation CreateSocialPost($input: CreatePostInput!) {
          createPost(input: $input) {
            __typename
            ... on PostActionSuccess {
              post {
                id
                status
                dueAt
              }
            }
            ... on MutationError {
              message
            }
          }
        }
      `,
        {
          input: {
            channelId: flags.channel,
            text: item.text,
            schedulingType: "automatic",
            mode,
            assets: [{ image: { url: imageUrl } }],
            metadata: {
              pinterest: {
                boardServiceId: boardId,
                title: item.title,
                url: item.url,
              },
            },
          },
        },
      );
      const res = data?.createPost;
      if (res?.__typename === "MutationError") {
        throw new Error(`Failed on "${item.title}": ${res.message}`);
      }
      appendLog({
        platform: "pinterest",
        url: item.url,
        title: item.title,
        imageUrl,
        postId: res?.post?.id || null,
        dueAt: res?.post?.dueAt || null,
        board: boardId,
        via: "buffer-graphql-batch",
      });
      summary.push({ title: item.title, postId: res?.post?.id, dueAt: res?.post?.dueAt, imageUrl });
    }
    console.log(JSON.stringify({ ok: true, count: summary.length, posts: summary }, null, 2));
    return;
  }

  if (cmd === "delete") {
    if (!flags.id) {
      console.error("Usage: publish.mjs delete --id <POST_ID>");
      process.exit(1);
    }
    const ids = flags.id.split(",").map((s) => s.trim()).filter(Boolean);
    const deleted = [];
    for (const id of ids) {
      const data = await bufferGraphQL(
        `
        mutation DeleteBufferPost($input: DeletePostInput!) {
          deletePost(input: $input) {
            __typename
            ... on DeletePostSuccess {
              id
            }
            ... on MutationError {
              message
            }
          }
        }
      `,
        { input: { id } },
      );
      const res = data?.deletePost;
      if (res?.__typename === "MutationError") {
        throw new Error(`Failed to delete ${id}: ${res.message}`);
      }
      deleted.push(id);
    }
    console.log(JSON.stringify({ ok: true, deleted }));
    return;
  }

  console.error("Commands: upload | channels | post | batch | delete | log");
  process.exit(1);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
