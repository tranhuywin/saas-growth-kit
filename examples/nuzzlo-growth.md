# Growth config: Nuzzlo (worked example)

Real values from the project the skills were built in. Copy the structure, not the facts. No secrets, lead names, customer names or MCP URLs are included; secrets are referred to by file path or env var name only.

## Product
- Name: Nuzzlo
- URL: https://nuzzlo.app
- One-line pitch: Booking page, waiver, bio page and pet report cards for solo pet sitters and dog walkers, with one booking link for the social bio.
- Price: $5/month Pro; Team $15/month (monthly only); a Free tier with limits.
- Sample / demo link: https://nuzzlo.app/demo (outreach adds `?utm_source=email&utm_medium=outreach&utm_campaign=<area>-YYYY-MM`)
- Product type: web app SaaS; the owner (pet owner) never needs an account.

## ICP (ideal customer)
- Who: pet sitters and dog walkers, solo or small business. Solo vs small team is **not** a criterion (founder decision, 2026-12-13: hard to tell, and small businesses are customers too).
- How to recognise a good lead: P1 = no website or an ugly one, plus at least one channel (email or any social account). P2 = acceptable site with no booking software, plus a channel. Best P1: no site but a small active Instagram (the booking page belongs in the bio link).
- Google Maps search terms:
  - pet sitter {town} {region}
  - dog walker {town} {region}
  - cat sitter {town} {region} (dense areas only)
- Disqualifiers: already uses booking software (Time To Pet, Precise Petcare, Scout, Pet Sitter Plus, PetSitClick, Gingr, client login portal), good site with online booking, chain or franchise, boarding/daycare/kennel/groomer/vet/trainer-only category, over 150 Maps reviews (usually a managed company), phone-only contact.
- Competitor / booking software regex for scan-site.sh: `time ?to ?pet|precise ?pet ?care|petsitclick|pet sitter plus|scout|setmore|calendly|acuity|gingr|revelation|petcheck|wix bookings`
- gosom filter rules file: `.claude/growth-gosom-rules.json` (copy of `examples/gosom-rules-pet-sitters.json`)
- Area priority list file: `leads/areas.md` (see `examples/nuzzlo-areas.md`)
- Leads CSV header file: (empty, default columns)
- Marketplace never used as a source or channel and never mentioned in copy: Rover. Also not used: Facebook/Instagram page scraping (platform terms), PSI directory (forbids solicitation), NAPPS (blocks bots).

## Regions and compliance
- Regions allowed to email: United States (CAN-SPAM), Canada (CASL, allowed because the address is published by the business and the message is relevant to its work), Australia (Spam Act, same reasoning).
- Excluded: United Kingdom (PECR requires prior consent). Nothing else.
- Compliance notes: signature must carry the postal address and an opt-out line; any refusal is an opt-out and is handled the same day (CAN-SPAM allows 10 business days); never SMS or call numbers found on Maps (TCPA).

## Sender
- Name: Winston
- Mailbox: winston@nuzzlo.app (alias hello@nuzzlo.app is the app's own sender; do not use it for outreach)
- Signature: "Winston - outreach", stored in the mail provider, contains the postal address and the opt-out line
- Postal address: (as stored in the Zoho signature)
- Opt-out line: (as stored in the Zoho signature)
- Sending timezone: founder works from Vietnam/Bali; schedule in the lead's local morning and write the founder-time equivalent in the send file.

## Mail provider
- Provider: zoho
- MCP server name: `zoho-mail` (local scope, only on the founder's machine)
- Account id: `me`
- Folder ids: read once with `ZohoMail_list_folders` (Inbox, Sent, Outbox, Spam) and paste here in the project's private copy
- Daily send cap: 30 until Zoho Free's real limit is checked
- Never use for cold email: Resend (the app's transactional provider: login codes and booking mail)

## Offer
- Current offer: Pro free for a year: unlimited clients, report card links that never expire, notes written for you (AI). Switched on by hand once the lead's page is up.
- Offer end date / FU2 deadline: set per batch by the founder; ask if not given.
- Who may get it: the pilot area leads (first 15 from Austin got a founding offer; Team pilot is free for 6 months).

## Outreach copy
- First email subject: `A booking link for <business>`
- First email body (v5, 2026-12-12):
  ```
  Hi <name>,

  I read that <one true thing about them>.

  I'm Winston, founder of Nuzzlo. Nuzzlo gives you one booking link: a new client picks a service, adds their pet's details and signs your waiver in one request, and you accept it from your phone. Here's [a sample page for Riley](<sample link>), a made-up Austin sitter.

  I'm starting with a few sitters in the <area> area, and I'm giving them Pro free for a year: unlimited clients, report card links that never expire, and notes written for you. If you'd like that, reply and I'll switch it on once your page is up.
  ```
- FU1 (day +3, plain text, same thread):
  ```
  Hi <name>,

  Following up on my note about Nuzzlo. If now isn't a good time, no reply needed. The sample is still here: https://nuzzlo.app/demo

  Winston
  ```
- FU2 (day +7, plain text, same thread):
  ```
  Hi <name>,

  Last note from me on this. If a booking link with a signed waiver would help later, it's at nuzzlo.app, and the free year for <area> sitters stays open until <date>. Thanks for reading.

  Winston
  ```
- Never mention: Rover, competitor names or prices, AI at first touch, interviews.

## Copy rules
- Banned words: "Rover", "save hours", "grow your business", "look more professional", "all-in-one", "we", "our team", "in a few minutes", "litter" (report cards only have Fed, Pee, Poop, Meds), "cheapest", "only", "simpler than", "Quick heads-up", "I'd love to", long dashes.
- Style rules: first person singular ("I"), one feature per email, the one matching what was observed about that person; never ask for a customer interview; replies: "Hi <name>,", no bullets, no abbreviations, sign "Best regards,"; never firmly promise to migrate data (say "help").
- Copy skills to run: humanizer, copy-editing, my-writing-style (for replies).

## Leads
- Leads dir: `leads/` (gitignored in the Nuzzlo repo)
- Status values: default (`mới`, `đã hẹn ...`, `FU1 <date>`, `FU2 <date>`, `đã trả lời`, `opt-out`, `bounce`).

## Social
- Channels: Pinterest connected; Instagram and TikTok proposed (Buffer Free allows 3 channels with 10 waiting posts each, Pinterest takes one).
- Buffer access: official Buffer MCP (OAuth) or env var `BUFFER_ACCESS_TOKEN` in `.dev.vars`
- Queue limit per channel: 10
- Destination URL catalog: `examples/nuzzlo-social-urls.md` (copy it into the project, e.g. `docs/social-urls.md`)
- Image render command: `node .claude/growth/render-pin.mjs --spec leads/social/specs/<slug>.json --out leads/social/pins/<slug>.png [--format ig]` (templates `cover-checklist`, `figure-rows`, `visit-report`; spec examples in `.claude/growth/render-pin.md`)
- Image storage: `R2_BUCKET=nuzzlo-media`, `R2_PUBLIC_BASE=https://nuzzlo.app/m`, `R2_KEY_PREFIX=pins`
- Brand rules: visual system v2 (`docs/design/visual-system-v2.md` section 2, `docs/design/visual-system-v2-assets.md` sections 0 and 4; logo in `docs/design-system.md`); font Archivo Variable, width 125 only in the wordmark; never draw dogs, cats, paw prints or hearts, pet images are photos with a source and licence line in `leads/social/specs/SOURCES.md` (no AI images); manila only on price tags for service prices; sentence-case headlines.
- Out of scope: paid ads (TikTok Ads etc.): the founder decides budget and clicks.

## Video
- Video kit: `.claude/growth/video/` (`setup.sh`, `project.mjs`, `template/`)
- Build the demo copy: `.claude/growth/video/setup.sh <plugin>/skills/short-video/assets/touch-dot.css` (exports `HEAD` to `~/.cache/nuzzlo-video/app`, new database and keys each run; stop the server first)
- Start the demo server: preview server `nuzzlo-video`, port 5199
- Seed steps: `video.mjs seed`, read the 6-digit code in the server log ("is your Nuzzlo code"), then `video.mjs seed <code>`
- Order to record the template's stories in: `book`, `accept`, `card`, then `shot <slug> owner`
- Claims allowed on screen: "Free for up to 10 clients" = `FREE_CLIENT_LIMIT` in `app/lib/plan.ts`
- Extra brand rules for motion (`docs/design/visual-system-v2-assets.md` section 5): flat `page` background for app and text scenes, full-frame photo for opening, end and title frames, headlines in ink on `page` or on a `glass-light` plate, Archivo; cut before the "Report published" screen, it shows a local URL. Sample people: Riley Parker (sitter), Nora Hill (client), Biscuit (dog).

## Billing
- Provider: creem
- Lookup, read-only:
  - Account lookup by email:
    ```bash
    npx wrangler d1 execute nuzzlo --remote --json --command \
      "SELECT id, username, plan, plan_period_end, plan_cancel_at_period_end, mor_customer_id, created_at FROM sitters WHERE lower(email)=lower('<email>')"
    ```
  - Subscription status:
    ```bash
    curl -s -H "x-api-key: $(cat ~/.creem/live.key)" \
      "https://api.creem.io/v1/customers/<mor_customer_id>/subscriptions?page_number=1&page_size=10"
    ```
    (key file is `chmod 600`, never printed, never committed)
  - Analytics events to check (PostHog): `plan_activation_slow`, `billing_webhook_unmatched`, `payment_past_due`, `checkout_error` for that sitter; Workers Logs lines `"at":"billing_webhook"` show whether the webhook arrived.
- Founder changes plans here: Creem dashboard (refunds, cancellations); in-app cancel route: Settings -> Plan -> Manage billing (cancels at period end).
- Manual plan activation: `UPDATE sitters SET plan='pro' WHERE id=...` and clear `report_cards.expires_at` for that sitter, with `plan_period_end` taken from Creem (founder runs it).

## Product docs
- Product spec / scope: `docs/PRODUCT.md` (MVP scope section 5, later phases section 6)
- PRD: `docs/PRD.md`
- Design docs dir: `docs/design/`
- Places that state features or limits: `app/routes/home.tsx`, `app/lib/compare-pages.ts`, `app/routes/blog/`, `app/routes/dashboard/plan.tsx`, the upgrade sheet, Settings -> Team screen, `public/llms.txt`, `CLAUDE.md`, `docs/PRD.md`, `docs/design/`. Limit constants (e.g. `TEAM_SITTER_LIMIT` in `app/lib/plan.ts`) are reused in copy, never typed.
- Agents: `Product Manager`, `Business Strategist` (BA), `Product Designer`

## Design
- Approved design system: visual system v2, approved 2026-12-25. Rules, tokens and components: `docs/DESIGN.md`. Logo, photo sources and voice: `docs/design-system.md`. Which spec and contract covers a screen: `docs/design/visual-system.md`. Why each rule exists: `docs/design/visual-system-v2.md`; emails, tool outputs, Pins, video and brand images: `docs/design/visual-system-v2-assets.md`. Tokens in `app/app.css`. No hex in components. v2 in one line: Archivo at normal width, one accent (`accent`, blue), white cards on a light grey page, capsule buttons, manila only as the price tag, glass only over a photo.
- Mobile-first (390px first).
- Users:
  | User | Device & context | What they need from a screen |
  |---|---|---|
  | Sitter (primary, pays) | Phone browser, on the move, often one-handed, patchy mobile data | Today's visits, accept/decline fast, report card done in under 60 seconds |
  | Pet owner (client, never signs up) | Taps an SMS/Instagram link, first visit, no account | Trust the sitter, book without friction, see their pet is happy |
  | Prospective sitter (growth loop) | Sees "Powered by Nuzzlo" badge or lands from SEO tools | Understand the offer in one screen, start a free page |
- Surfaces:
  | Surface | Route | First-read object | Primary action |
  |---|---|---|---|
  | Sitter bio & booking | `/[username]` | Sitter face + services with prices + next free slot | Book a service |
  | Intake & waiver | inside booking flow | Pet's critical info fields, then signature | Sign and send request |
  | Booking confirmation | after submit | Request status + exact amount + sitter's payment handles | Pay via Venmo/Zelle/PayPal/CashApp |
  | Sitter dashboard | `/dashboard` | Today's visits and pending requests | Accept / Decline |
  | Report card editor | dashboard | Photo upload + status chips (fed, potty, meds, mood) | Publish and copy link |
  | Report card page | `/r/[id]` | Pet photo + short warm summary of the visit | (owner) none; (visitor) badge -> sign up |
  | Marketing & tools | `/`, `/tools/*` | What Nuzzlo is, $5/mo, vs Rover fees | Create free page |
- Private data: lockbox/door codes, vet info and medication are visible only to the sitter. Never on `/r/[id]`, the public bio or a link preview.
- Product-specific rules: owners never create an account (zero friction is a hard rule); compress images client-side before upload; the report card reads well before photos load; alt text on pet photos from pet name + status; button copy in plain US English, warm but not cute; the one bold element on the report card is the pet photo. Recurring bookings, GPS walk maps and reviews are later phases in `docs/PRODUCT.md`.
- Forbidden here: paw-print clipart, cartoon dog mascots, bone icons as decoration; stock "happy dog with owner" hero when real sitter/pet photos can be used.
- impeccable installed: yes (`.claude/skills/impeccable`; design hook in `.claude/settings.local.json`).


## Ship process
- Steps: `pnpm lint` and `pnpm typecheck` pass; commit to `main` and `git push origin main`; if `drizzle/` has a new migration run `pnpm db:migrate:remote` before deploying; `pnpm deploy`. One developer, no branches, no staging: code done goes straight to production without asking again.
- Needs founder approval before: a migration that drops or retypes a column; changing a price on Creem.
- Delegate builds to a subagent: yes, a Sonnet subagent; the main session plans and reviews.
- QA extras (Cloudflare Workers Free + D1):
  - 10 ms CPU per request: measure new JS with the large dataset.
  - 100 bound parameters per query: `inArray` with a possibly long list fails; prefer join/subquery; `inChunks` (`app/lib/db.server.ts`) only for small id lists.
  - 50 queries per invocation: query count must not grow with row count.
  - Changing an API response shape: bump `CACHE_PREFIX` in `app/lib/api.client.ts`.
  - Design system: no direct hex in components, tag-gold never for text, Archivo for all text.
  - Team plan: members see only the permitted window (next 14 days, previous 7: `docs/design/team-v1.md`).
  - Local D1: `DB=$(ls .wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite | head -1)`; owner booking endpoint `POST /api/public/<username>/bookings` with any `turnstileToken` (dev uses the Turnstile test secret).
