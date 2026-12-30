# Growth config

Copy this file to `.claude/growth.md` in the project that uses saas-growth-kit and fill it in.
Every skill reads it first. A field left empty means "ask the founder", never "guess".
Keep secrets out of this file: name the env var or file path where a secret lives, never the value.

## Product
- Name:
- URL:
- One-line pitch:
- Price:
- Sample / demo link (used in outreach; include UTM params if you track them):
- Product type (one line, so skills can phrase "what it does"):

## ICP (ideal customer)
- Who:
- How to recognise a good lead (P1 / P2 criteria):
- Google Maps search terms (one per line, `{town}` and `{region}` are filled per run):
  -
- Disqualifiers (already uses software X, chains, wrong category...):
- Competitor / booking software names to flag when scanning a site (regex, `a|b|c`):
- gosom filter rules file (JSON, see `examples/gosom-rules-pet-sitters.json`):
- Area priority list file (default `<leads dir>/areas.md`, see `skills/find-leads/references/areas-template.md`):
- Leads CSV header file (leave empty to use the default columns of `update_csv.py`):

## Regions and compliance
- Regions allowed to email (CAN-SPAM US, CASL Canada, Spam Act Australia):
- Excluded (UK PECR requires prior consent: keep UK excluded for cold email; add EU/other if applicable):
- Compliance notes (opt-out handling deadline, identification rules, anything the founder decided):

## Sender
- Name:
- Mailbox (from address):
- Signature: must contain the postal address and an opt-out line. Where it is configured (mail provider signature id/name):
- Postal address (as it appears in the signature):
- Opt-out line (as it appears in the signature):
- Sending timezone of the founder, and how to convert to the lead's local time:

## Mail provider
- Provider: `zoho` or `gmail`
- MCP server name (not the URL):
- Account id (`me` for Zoho):
- Folder ids (Zoho: Inbox, Sent; Outbox/Spam via `list_folders`. Gmail: label names):
- Daily send cap (default 30 until the provider's real limit is checked):
- Never use for cold email: the app's transactional provider (Resend / Postmark / SES / ...). Name it here:

## Offer
- Current offer (text, as sent to leads):
- Offer end date / follow-up deadline (FU2 uses it; ask the founder if empty):
- Who may get it (e.g. first N leads in a pilot region):

## Outreach copy
- First email subject:
- First email body (placeholders: `<name>`, `<one true observation>`, `<area>`, `<sample link>`):
- FU1 (day +3 business days, plain text):
- FU2 (day +7 business days, plain text):
- Never mention (competitors, AI at first touch, interviews...):

## Copy rules
- Banned words and phrases:
- Style rules (person, tone, dashes, one feature per email):
- Skills to run over drafts if installed (humanizer, copy-editing, your writing-style skill):

## Leads
- Leads dir (default `leads/`; must be gitignored):
- Status values: default CSV uses `mới` (new), `đã hẹn ...` (scheduled), `FU1 <date>`, `FU2 <date>`, `đã trả lời` (replied), `opt-out`, `bounce`. List any change here.

## Social
- Channels connected in Buffer (pinterest / instagram / threads / tiktok) and their Buffer channel ids if known:
- Buffer access: MCP server name, or env var `BUFFER_ACCESS_TOKEN` (never the value):
- Queue limit per channel (Buffer Free = 10):
- Destination URL catalog file (pages to promote, one row per URL with keywords and board):
- Image render command (project script that turns a JSON spec into a PNG; empty = skills only drafts copy and specs):
- Image storage for Buffer to fetch: R2 bucket, public URL prefix, key prefix (`R2_BUCKET`, `R2_PUBLIC_BASE`, `R2_KEY_PREFIX`):
- Brand rules for images (fonts, colours, what is forbidden):
- Reel loop (the `reel-loop` skill): files in `.claude/growth/reel-loop/`. Reel mix, cadence and topics the loop must follow:
- Out of scope: paid ads. The founder runs those in the ad platform.

## Video
- Video kit: `.claude/growth/video/` (what goes in it: the plugin's `skills/short-video/references/video-kit.md`). Empty = the short-video skill offers to build it.
- Build the demo copy (command):
- Start the demo server (preview server name or command, and port):
- Seed steps (sample data; how to get past sign-in):
- Order to record the template's stories in:
- Claims allowed on screen and where each one is checked in the code:
- Extra brand rules for motion:

## Billing
- Provider: `creem` / `stripe` / `none`
- How to look up a customer, read-only (exact commands; SELECT / GET only):
  - Account lookup by email:
  - Subscription status at the provider:
  - Analytics events to check (name them):
- Where the founder changes a plan / cancels / refunds (dashboard URL or path):
- Manual plan activation (instructions for the founder, not run by skills):

## Product docs (requests are checked against these)
- Product spec / scope:
- PRD:
- Design docs dir:
- Other places that state features or limits and must stay in sync (pricing page, blog, FAQ, llms.txt, upgrade UI):
- Agents for PM / business analysis / design: the plugin ships `Product Manager`, `Business Strategist` (BA) and `Product Designer`; name project agents here only to override them:

## Design (read by the Product Designer agent)
- Approved design system files (tokens, fonts, colours), or empty if none yet:
- Desktop-first or mobile-first:
- Users (who, device and context, what they need from a screen):
- Surfaces (screen, route, first-read object, primary action):
- Private data that never appears on public pages or link previews:
- Product-specific rules and forbidden defaults:
- impeccable installed (`npx impeccable install --providers=claude --scope=project`): yes / no

## Ship process
- Steps from "code done" to production (lint, typecheck, commit target, migration, deploy):
- Needs founder approval before: (migrations that drop columns, price changes, ...)
- Delegate builds to a subagent? model:
- QA extras: project-specific limits and checks to add to the generic QA checklist:
