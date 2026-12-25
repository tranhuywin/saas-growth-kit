---
name: social-autopost
description: Pick pages of the product's site, write search-friendly titles and descriptions without AI tells, produce on-brand images, upload them for Buffer to fetch, and queue posts for Pinterest, Instagram, Facebook, Threads or TikTok through Buffer (MCP or GraphQL API), with a duplicate log. Use when the founder says create pins, post to Pinterest/Instagram/Facebook/TikTok, fill the Buffer queue for the week, run social marketing, or promote pages of the site. Out of scope: paid ads of any kind, creating social accounts, replying to comments.
---

# Social autopost

Flow: choose destination pages -> write titles and descriptions -> render images -> upload to public storage -> queue in Buffer -> log. Nothing goes live until the founder approves the batch.

## Setup

1. Read `.claude/growth.md` > Social, Product, Copy rules, Leads. Missing file: stop and point to `${CLAUDE_PLUGIN_ROOT}/templates/growth.md`. Empty Social fields: ask.
2. Publisher: `P=${CLAUDE_PLUGIN_ROOT}/skills/social-autopost/scripts/publish.mjs`. Run it from the project root. It needs `BUFFER_ACCESS_TOKEN` (env, `.dev.vars` or `.env`) for API commands, and for `upload`: `R2_BUCKET`, `R2_PUBLIC_BASE` (and optional `R2_KEY_PREFIX`) or the matching flags. Its dedupe log is `<leads dir>/social/published.jsonl` (set `LEADS_DIR` if the dir is not `leads`). The leads dir must be gitignored.
3. The image renderer is the project's own script (growth.md "Image render command"). This plugin ships none. Without one, produce copy and a JSON spec per post and stop before rendering.

## Principles

1. **True to each page.** Before writing about a URL, read the real page source/route (or fetch the page) so the copy matches what the page actually does and the site's voice. Check every number on an image against the page.
2. **No AI tells.** Run the project's copy skills (growth.md Copy rules) over every title, description and every word printed on an image: no long dashes, no trailing negations ("..., no app"), no dramatic openers ("Stop doing X"), no fragment taglines, no empty adjectives (seamless, elevate, game-changer, clean), sentence-case headlines, no decorative arrows.
3. **On brand.** Follow the brand rules in growth.md for fonts, colours and forbidden imagery. Check the PNG visually for overflowing text before posting.
4. **Buffer Free limits.** The queue limit per channel is in growth.md (Free = 10 waiting posts per channel, 3 channels). Count waiting posts first and add only enough to fill the free slots.
5. **No duplicates.** Read `published.jsonl` and the URL catalog before choosing. Rotate evenly through the catalog. The same URL may get a new pin with a different angle (headline, template, keywords) at least 7 days later.

## Steps

### 1. Check Buffer and the queue

Prefer the official Buffer MCP (`https://mcp.buffer.com/mcp`, OAuth): list connected channels, ids, Pinterest boards (`boardServiceId`, name) and the waiting-post count per channel. No MCP in the session: `node "$P" channels` (needs the token). Neither configured: still do steps 2-3 (copy + specs/images saved under `<leads dir>/social/`), then tell the founder how to connect Buffer (see Buffer setup).

### 2. Choose destinations and write the posts

Read the URL catalog from growth.md and the log. Default 3 posts per run unless the founder says otherwise; alternate high-intent pages (tools/calculators) with guides. Per Pinterest pin:
- `board`: the board matching the topic.
- `title`: max 100 chars, best 45-75, main search keyword first, a concrete benefit.
- `text`: 150-400 chars, 2-3 natural sentences, 2-3 long-tail keywords woven in, ending with an invitation to try the product free if true. At most 3 hashtags.
- `url`: full URL of a route that really exists (verify).

### 3. Render images

Use the project's render command with a JSON spec per post, saved to `<leads dir>/social/specs/<slug>.json` and the PNG to `<leads dir>/social/pins/<slug>.png`. Pinterest is 1000x1500 (2:3); Instagram, Threads and TikTok photo posts are 1080x1350 (4:5). Vary the template between adjacent pins. Open each PNG and check it.

### 4. Upload and queue (only after the founder approves the batch)

Show the batch first (title, board/channel, destination, planned image). Then:

1. Upload for a public URL:
   ```bash
   node "$P" upload --file <leads dir>/social/pins/<slug>.png --slug <slug>
   ```
   (calls `wrangler r2 object put --remote`; needs network access).
2. Create the post:
   - **Buffer MCP:** `upload_asset` with the returned `publicUrl`, then `create_post` for the channel with the asset, board, title, text, destination URL, queue mode; then log: `node "$P" log --platform pinterest --url "<DEST>" --title "<TITLE>" --image-url "<URL>" --board "<BOARD>"`.
   - **CLI (`BUFFER_ACCESS_TOKEN`, good for cron):**
     ```bash
     node "$P" post --platform pinterest --file <png> --channel "<CHANNEL_ID>" --board "<BOARD_SERVICE_ID>" \
       --title "<TITLE>" --text "<DESCRIPTION>" --url "<DEST>" --mode addToQueue
     ```
     (`post` logs by itself.) `batch --manifest <json> --channel <ID> [--board <ID>] [--limit N]` posts a manifest of pins and skips ones already in the log. `delete --id <POST_ID>[,<id>...]` removes Buffer posts: use it only on posts this skill created, when the founder asks.
3. Report a short table: title, board, destination, expected time in Buffer.

## Other platforms

Same flow, different shape:

| Channel | Image | Text | Link | Command |
|---|---|---|---|---|
| Instagram | 1080x1350 | caption 125-300 chars, benefit first, 3-5 niche hashtags at the end | links in captions are not clickable: write "link in bio", put the URL in `--first-comment` | `post --platform instagram --channel <ID> --text "..." --first-comment "<URL>"` |
| Instagram Reel | 1080x1920 MP4 (make it with `short-video`) | same as Instagram | same as Instagram | `post --platform instagram --channel <ID> --file <mp4> --cover-ms <ms> --text "..." --first-comment "<URL>"` (uploads to Buffer, no R2); add `--ai-generated` when the voice is synthetic; `--first-comment` needs a paid Buffer plan |
| Facebook Reel | the same MP4 as the Instagram Reel | same caption as Instagram | no link on a Reel | `post --platform facebook --channel <ID> --file <mp4> --cover-ms <ms> --text "..."`; after the Instagram post, pass `--asset-id <id>` from its output in place of `--file` to skip a second upload |
| Threads | 1080x1350 | under 500 chars, conversational, max 1 topic | `--url` becomes a link card | `post --platform threads --channel <ID> --text "..." --url "<URL>"` |
| TikTok | 1080x1350 (photo post) | short `--title`, 1-2 sentences + 3 hashtags | no link: print the domain on the image | `post --platform tiktok --channel <ID> --title "..." --text "..."` |

Every command also takes `--file <png>` (or `--image-url`) and `--mode addToQueue`. Write a separate post per channel for the same URL; never reuse one caption. Run `channels` first: no connected channel means stop and tell the founder to create the account and connect it in Buffer (this skill never creates accounts). Buffer schema fields were checked for Instagram (`type`, `shouldShareToFeed`, `firstComment`), Facebook (`type` post, reel or story, `linkAttachment{url}`, `firstComment`; Reels were posted for real), Threads (`type`, `linkAttachment{url}`) and TikTok (`title`), but a first real post on each channel was not tried: the first time use `--mode saveToDraft`, inspect the draft in Buffer, then use `addToQueue`.

## Buffer setup (once)

- **Official MCP (recommended, OAuth):** `claude mcp add --transport http buffer https://mcp.buffer.com/mcp`, then `/mcp` to log in.
- **Personal access token (cron/headless):** create it in Buffer (Settings -> API) and put `BUFFER_ACCESS_TOKEN=...` in a gitignored env file. Never echo it.

## Rules

- **Nothing is queued before the founder approves the batch.**
- **No paid ads, boosts or promotion that spends money.** The founder decides budget and clicks in the ad platform.
- Do not create social accounts or reply to comments.
- Never print or log the Buffer token or storage credentials.
