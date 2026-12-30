# saas-growth-kit

A Claude Code plugin that gives every new micro-SaaS project the same base: seven growth skills, a set of marketing skills and three product agents. The growth skills and the designer agent were built and tested inside one product and generalized so one founder can reuse them across many.

| Skill | What it does |
|---|---|
| `find-leads` | Scans Google Maps (gosom in Docker) and Exa, reads prospect sites, grades them on a phone screenshot, dedupes against every earlier CSV and writes ranked P1/P2 leads to a local CSV |
| `outreach` | Drafts a cold first email per lead, schedules it in the lead's local morning after founder approval, then sends FU1/FU2 in the same thread |
| `inbox-triage` | Read-only pass over the mailbox: classifies bounces, opt-outs, replies, support and billing mail, updates lead statuses, reports what needs action |
| `customer-request` | Full loop for a customer email: check against the product, PM + BA review, founder decision, design, build, QA, ship, drafted reply. Includes a support/billing branch |
| `social-autopost` | Picks pages, writes titles and descriptions, uploads images and queues posts to Pinterest / Instagram / Threads / TikTok through Buffer |
| `short-video` | Films the real app on a local demo copy with sample data and renders a 9:16 MP4 (hook, headlines, tap sounds, end card) for TikTok / Reels / Shorts. The founder reviews and posts it |
| `reel-loop` | One turn of a self-improving loop, started by hand (usually weekly): reads Reel numbers from Buffer, judges tests, updates a playbook, looks at which formats are going around, builds the next batch from stock clips (voice film, or one line on one uncut clip), checks it and schedules it on Instagram and Facebook without an approval step |

### Marketing skills

`ai-seo`, `community-marketing`, `competitor-profiling`, `competitors`, `content-strategy`, `copy-editing`, `copywriting`, `cro`, `directory-submissions`, `emails`, `free-tools`, `lead-magnets`, `link-building`, `onboarding`, `programmatic-seo`, `schema`, `seo-audit`, `social` (from [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills), MIT) and `humanizer` (Siqi Chen, MIT). Copied unchanged so they can be re-synced with upstream. They read product context from `.agents/product-marketing.md` (template in `templates/product-marketing.md`), otherwise they ask.

### Product agents

| Agent | Role |
|---|---|
| `Product Manager` | PRDs, roadmap, scope priority, GTM (from [msitarzewski/agency-agents](https://github.com/msitarzewski/agency-agents), MIT) |
| `Business Strategist` | Competitors, business model, pricing, unit economics (agency-agents, MIT) |
| `Product Designer` | Per-screen design contract, build guide, PASS/HOLD finish gate. Reads users, surfaces and design system from growth.md `Design` |

`customer-request` uses all three. Design work is better with [impeccable](https://github.com/pbakaus/impeccable), which is not bundled (it has its own installer, engine and hooks): `npx impeccable install --providers=claude --scope=project` in each project.

**Every project fact lives in one file**, `.claude/growth.md` in the project that uses the plugin. Skills read it first and ask when a field is empty.

## Safety rules built into every skill

- The founder approves each batch before anything is sent or scheduled.
- Cold email never goes through the app's transactional provider (Resend, Postmark, SES).
- Opt-out, bounce and replied leads are never contacted again, across all CSVs and areas.
- Only the listed mail tools are called: no delete, block, unsubscribe or admin tools.
- No browser for mail or lead finding; Instagram and Facebook pages are never opened.
- Production databases are read with SELECT only; refunds, cancellations and plan changes are the founder's action.
- Paid ads are out of scope.
- Leads stay local and are never committed.

## Install

The repo ships a local marketplace (`.claude-plugin/marketplace.json`):

```bash
claude plugin marketplace add /path/to/saas-growth-kit
claude plugin install saas-growth-kit@saas-growth-kit-local
```

Validate before installing: `claude plugin validate /path/to/saas-growth-kit`.

## Required tools

| Need | For | Notes |
|---|---|---|
| Docker | `find-leads` (gosom Maps scraper) | `docker run gosom/google-maps-scraper` |
| Exa MCP | `find-leads` | free tier is enough |
| Zoho Mail MCP **or** Gmail connector | `outreach`, `inbox-triage`, `customer-request` | Zoho map is from real runs; the Gmail map is **untested** and Gmail has no known scheduled send |
| Buffer (official MCP or `BUFFER_ACCESS_TOKEN`) | `social-autopost`, `reel-loop` (token only) | Free plan: 3 channels, 10 queued posts each |
| Google Chrome | `find-leads` screenshots, project image renderers, `short-video` | headless, no extension needed |
| Python venv with `kokoro-onnx` and `soundfile` at `~/.cache/saas-growth-kit/tts-venv` | `reel-loop` | the voice runs locally, free |
| `ffmpeg` and Node 22.19+ | `short-video`, `reel-loop` | `video.mjs tools` installs HyperFrames, TabRetake and GSAP at pinned versions into `~/.cache/saas-growth-kit/video-tools` |
| Node 18+, Python 3, curl | the other scripts | no packages to install |
| Cloudflare `wrangler` (optional) | `publish.mjs upload` to R2 | only if images go to R2 |

## Setup

1. In the project: `mkdir -p .claude && cp ${plugin}/templates/growth.md .claude/growth.md`, fill it in. `examples/nuzzlo-growth.md` is a filled-in sample.
2. Marketing context: `mkdir -p .agents && cp ${plugin}/templates/product-marketing.md .agents/product-marketing.md`, or ask Claude to auto-draft it from the repo and correct the draft. `examples/nuzzlo-product-marketing.md` is a filled-in sample.
3. Make sure the leads dir (default `leads/`) is gitignored. Skills refuse to run if it is not.
4. Copy `examples/gosom-rules-pet-sitters.json` to the project and edit the regexes for your ICP (chains, categories to drop, max reviews). Point to it in growth.md.
5. Copy `skills/find-leads/references/areas-template.md` to `<leads dir>/areas.md` and fill in your priority areas.
6. Connect the mail MCP (`claude mcp add ...`, then `/mcp` to authenticate) and Exa; connect Buffer if you use social.
7. Social: write your own renderer or leave "Image render command" empty (skills then produce copy and specs only). Set `R2_BUCKET` and `R2_PUBLIC_BASE` if you use `publish.mjs upload`.
8. Video: build the project's video kit once (`skills/short-video/references/video-kit.md`) and fill in the Video section of growth.md.
9. Reel loop: the first `/reel-loop` creates `.claude/growth/reel-loop/` (config and playbook) from `skills/reel-loop/assets/`.
9. Try `find-leads` on one small area first, read the CSV, then `outreach` on a batch of 3-5.

## Notes

- CSV default columns keep the original project's names (Vietnamese), because the scripts and status keywords (`mới`, `đã trả lời`, `opt-out`, `bounce`) depend on them. Pass `--header-file` / `--name-col` to the scripts for other names.
- Scripts live in each skill's `scripts/` and are called as `${CLAUDE_PLUGIN_ROOT}/skills/<skill>/scripts/...`.
- `publish.mjs` runs from the project root (`GROWTH_PROJECT_ROOT` to override) and reads `BUFFER_ACCESS_TOKEN`, `LEADS_DIR`, `R2_BUCKET`, `R2_PUBLIC_BASE`, `R2_KEY_PREFIX` from the environment.

## Cost

All free tiers: Docker and gosom (free, open source), Exa free tier, Zoho Mail Free or a Gmail account, Buffer Free, Cloudflare R2 free tier, headless Chrome, HyperFrames and TabRetake (open source, rendered locally). The only paid things are your model usage and whatever your own product already costs.
