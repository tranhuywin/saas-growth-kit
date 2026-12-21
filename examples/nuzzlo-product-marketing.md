# Product Marketing Context

**Document version:** v1
**Last updated:** 2026-12-21

Sources: `docs/PRODUCT.md`, `app/routes/home.tsx`, `app/lib/plan.ts`, `app/lib/compare-pages.ts`, `.claude/growth.md`, `docs/research/usage/2026-12-21.md`. Outreach rules, offer and email templates live in `.claude/growth.md`; this file does not repeat them. Competitor facts for public pages come only from `app/lib/compare-pages.ts` (each sourced from the competitor's own site).

## Product Overview
**One-liner:** One booking link for a solo pet sitter or dog walker: bio, booking, waiver and pet report cards, $5/month.
**What it does:** A sitter gets a page at `nuzzlo.app/their-name` with services, prices and open times. A pet owner books from that link without an account, fills in the pet's details and signs the sitter's waiver in one request; the sitter accepts it from their phone. After each visit the sitter sends a report card (photos and a short note) as a link the owner opens anywhere. Clients pay the sitter directly by Venmo, Zelle, PayPal or Cash App.
**Product category:** pet sitting software / dog walking software with a booking page (how sitters search: "pet sitting software", "dog walking app", "pet sitter booking page", "pet sitting waiver").
**Product type:** mobile-web SaaS (PWA), English-speaking markets (US, Canada, Australia, UK).
**Business model:** freemium.
- Free: up to 10 clients (`FREE_CLIENT_LIMIT`), report card links last 30 days, Nuzzlo badge on pages.
- Pro: $5/month or $49/year. Unlimited clients, report card notes written for you (AI), card links that never expire, no badge.
- Team: $15/month (monthly only). Everything in Pro, up to 50 sitters (`TEAM_SITTER_LIMIT`) with their own login, visits assigned per sitter.
- Billing through Creem (merchant of record). Nuzzlo never holds client money.

## Target Audience
**Target companies:** solo pet sitters and dog walkers, part-time or recently gone independent, plus small pet sitting businesses (solo vs small team is not a filter, founder decision 2026-12-13). Typically 5-25 regular clients.
**Decision-makers:** the sitter / owner of the business, who is also the daily user.
**Primary use case:** take bookings from their own clients through one link instead of SMS and Instagram back-and-forth.
**Jobs to be done:**
- Give new clients one link to book, share pet details and sign the waiver, without chasing them.
- Show owners their pet is fine after every visit, in a way that looks professional.
- Get paid directly, with no platform cut.
**Use cases:**
- Booking link in the Instagram / TikTok / Nextdoor bio and on business cards.
- First booking from a new client: intake + waiver signed once.
- Report card link texted to the owner after a walk or drop-in.
- Small business owner assigning visits to staff sitters (Team).

## Personas
| Persona | Cares about | Challenge | Value we promise |
|---------|-------------|-----------|------------------|
| Solo sitter (buyer and user) | Time on the phone, looking legit, keeping every dollar | Juggling texts, paper waivers, double bookings; pro software costs $20-50/month | One link that books, collects pet info and a signed waiver; $5/month |
| Pet owner (sitter's client, never pays Nuzzlo) | Knowing the pet is safe, booking without hassle | Another app to download or account to make | Book from a link, no account; a report card after each visit |
| Small business owner (Team) | Staff see only their own visits, clients see who came | Enterprise tools priced per seat and full of features they don't use | $15/month for up to 50 sitters |

## Problems & Pain Points
**Core problem:** a sitter's bookings live in texts, DMs and memory: prices sent one by one, pet details scattered, waivers on paper or missing, double bookings.
**Why alternatives fall short:**
- Marketplaces take a cut from every booking and forbid moving clients met there off the platform.
- Business software is built for companies with staff and accounting; priced $25-50/month with no free tier.
- Solo-sitter apps start paid tiers at $19+, or limit free use to about 5 clients.
**What it costs them:** evenings spent texting, money lost to fees or subscriptions that eat a part-time income, risk when a pet's meds or vet info is missing.
**Emotional tension:** feeling like a hobby next to sitters on big platforms; worry about liability without a signed waiver; worry about missing a request.

## Competitive Landscape
Detailed, sourced facts: `app/lib/compare-pages.ts` (Rover, Wag, Time To Pet, Scritches, TendPets, SitterEase, PetPocketbook, SitPup, Precise Petcare, Pet Sitter Plus, PetSitClick, Pawshake, Mad Paws, Calendly, Square Appointments). Prices checked 2026-12-12 in `docs/PRODUCT.md` section 3.
**Direct:** solo-sitter SaaS (Scritches, TendPets, SitPup, SitterEase) — paid tiers $10-$79/month; SitterEase at $10 is close on price, so Nuzzlo must win on the owner experience (no account) and report cards, not price.
**Secondary:** business software (Time To Pet, PetPocketbook) — priced for companies, no free tier, staff and accounting features a solo sitter doesn't need.
**Indirect:** marketplaces (Rover, Wag, Pawshake, Mad Paws) and generic tools (Calendly, Square Appointments, texts and paper) — marketplaces take a cut and own the client relationship; generic tools have no pet intake, waiver or report cards.

## Differentiation
**Key differentiators:**
- Owner books, fills in pet details and signs the waiver in one request, no account.
- Report card as a link with photos and a note, written for you on Pro.
- $5/month Pro; Free covers 10 clients with every core feature.
**How we do it differently:** mobile-web only, built for a sitter with a phone in one hand; one link does bio, booking, intake, waiver and report cards.
**Why that's better:** fewer steps for the owner means fewer lost bookings; the sitter keeps every dollar because clients pay them directly.
**Why customers choose us:** not proven yet (no paying sitter as of 2026-12-21). Fill from real replies.
Note: paying sitters directly by Venmo/Zelle and "owners don't need an app" are no longer unique (TendPets and SitterEase have them). Do not claim them as only-us.

## Objections
| Objection | Response |
|-----------|----------|
| "I already use texts / Instagram and it works." | The link sits in the bio they already have; clients book there and the waiver comes signed. |
| "I have a lot of clients, Free won't fit." | Pilot areas get Pro free for a year; after that $5/month or $49/year, or back to Free without losing data. |
| "Moving my clients over is work." | Offer help moving (never promise to migrate data). |
| "I need staff logins." | Team, $15/month, up to 50 sitters. |

**Anti-persona:** sitters locked into dedicated pet software they are happy with (Time To Pet, PetPocketbook); sitters who only work through Rover and want to stay; large agencies needing payroll, tax invoices or payment processing.

## Switching Dynamics
**Push:** manual texting, lost details, platform fees, paying $20-50/month for software built for companies.
**Pull:** one link, signed waiver on the first booking, report cards owners love, $5/month.
**Habit:** clients already text them; existing software holds their client list.
**Anxiety:** will clients find the link odd; will a new tool from a solo founder last; moving client data.

## Customer Language
**How they describe the problem:**
- (empty: no verbatim quotes captured yet. Lead replies stay in local `leads/` and are not copied here; add short anonymised phrases with permission.)
**How they describe us:**
- (empty)
**Words to use:** booking link, booking page, waiver, pet details, report card, clients, visit, walk, drop-in, overnight, accept, pay you directly.
**Words to avoid:** see `.claude/growth.md` "Copy rules" (banned list for outreach: "Rover", "save hours", "grow your business", "look more professional", "all-in-one", "cheapest", "only", long dashes, etc.). "Rover" is fine on the fee calculator and compare pages, never in outreach. Never "we" / "our team" in email: the founder writes as "I".
**Glossary:**
| Term | Meaning |
|------|---------|
| Sitter page | `nuzzlo.app/<username>`: bio, services, prices, booking |
| Report card | `nuzzlo.app/r/<id>`: photos + status (Fed, Pee, Poop, Meds, mood) + note after a visit |
| Waiver | Liability waiver and pet info form, signed once on the first booking |
| Badge | "Powered by Nuzzlo" at the bottom of Free pages |

## Brand Values
Candidates drawn from what the product already refused; founder to confirm.

**1. Your clients pay you, not us.** Clients pay the sitter directly; Nuzzlo never holds the money.
*Costs us:* no payment revenue share, no transaction fee income.

**2. Owners never make an account.** A pet owner books and views report cards from a link.
*Costs us:* no owner email list, no owner-side growth loop beyond the badge.

**3. Not a marketplace.** Sitters bring their own clients; Nuzzlo does not sell leads or list sitters.
*Costs us:* the public sitter directory and its SEO were switched off (2026-12-14).

**4. Priced for a part-time income.** Pro is $5/month.
*Costs us:* (founder to fill)

**Where each one is enforced:**
1. Booking confirmation shows the sitter's Venmo/Zelle/PayPal/Cash App handles; no payment processing for bookings in the app.
2. `docs/PRD.md` R1: no owner account, password, OTP or app install on any route.
3. Directory `/pet-sitters/*` removed 2026-12-14 (AGENTS.md "Trạng thái").
4. (founder to fill)

## Brand Voice
| Attribute | Means | Doesn't mean | Example line |
|-----------|-------|--------------|--------------|
| Plain | Short sentences, what happens next | Bland or technical | "Only your open times show. You accept each request." |
| Warm | Talks like a person who knows sitters | Cute, pet puns, exclamation marks | "Photos and a note after each visit, as a link they open anywhere." |
| Exact | Real numbers and limits | Hype, made-up stats | "Free for up to 10 clients" |
| First person (email) | Founder writes as "I" | "We", "our team" | "I'm Winston, founder of Nuzzlo." |

**Tone by context:**
- Support: "Hi <name>,", no bullets, no abbreviations, sign "Best regards,"; help, never promise.
- Launch: one concrete change and who it helps.
- Errors: say how to recover.
- Sales (outreach): one feature matching what was seen about that person; no competitor names, no AI mention at first touch, no interview asks.
- Social: useful first (rates, waivers, finding clients); link last.
**Terms we own:** report card, booking link, sitter page.
**Never use (and why):** "litter" (report cards only track Fed, Pee, Poop, Meds); fake numbers or invented reviews (no proof yet); "only"/"cheapest" (SitterEase undercuts or matches on several points).

## Proof Points
**Metrics:** none yet. As of 2026-12-21 there is no real sitter sign-up; outreach drives visits to `/demo` but 0 sign-ups so far.
**Customers:** none to name yet.
**Testimonials:** none. Do not invent.
**Value themes:**
| Theme | Proof |
|-------|-------|
| Keep every dollar | Direct payment by Venmo/Zelle/PayPal/Cash App (product fact) |
| Cheap | $5/month vs $19-$79 for solo-sitter apps (`docs/PRODUCT.md` section 3, checked 2026-12-12) |
| Low friction for owners | No owner account (product fact) |

## Goals
**Business goal:** first real sitters using Nuzzlo and staying; then paying Pro. Phase 2 target ~$500-1,000 MRR (`docs/PRODUCT.md` section 6).
**Conversion action:** create a free sitter page (sign-up); for outreach, reply to accept the free year.
**Current metrics:** see latest `docs/research/usage/` report.

## Paid Ads (optional)
No paid ads (founder rule). Growth is outreach email, free tools and SEO, community posts by hand, social through Buffer.

## Learnings
*Decisions and tested lessons. Newest first. Keep it to about 20 active entries.*
| Date | Learning | Evidence | Applies to | Status |
|------|----------|----------|------------|--------|
| 2026-12-21 | Outreach brings people to `/demo` but almost none go on to the homepage or sign up | Usage report 2026-12-21: 19 demo views 18-19/12, 1 onward visit, 0 sign-ups | demo page, outreach, cro | watch |
| 2026-12-20 | A lead request beats MVP scope: build what leads and users ask for | A lead asked about managing staff; Team plan built and sold in a day | product, outreach replies | active |
| 2026-12-14 | Mobile visitors tap and swipe the demo sitter page inside the homepage as if it were live | Dead clicks/swipes from 3-4 different mobile visitors (usage reports 15/12, 21/12) | homepage, cro | watch |
| 2026-12-12 | No customer-interview asks; outreach is a sales email with an offer | Founder decision | outreach, emails, social | active |
| 2026-12-12 | Never suggest moving a Rover client off Rover; no Rover mention in outreach | Founder rule; subreddit rules | outreach, community posts | active |

## Changelog
*Newest first. One line per revision: what changed and why.*
- v1 (2026-12-21) — Initial context, auto-drafted from the repo for the saas-growth-kit marketing skills.
