---
name: find-leads
description: Find small-business prospects for a micro-SaaS in one area (Google Maps scan with gosom in Docker, Exa search for the ones Maps misses, site scan for emails and socials, mobile screenshot to grade the website), dedupe against every earlier leads CSV, rank P1/P2 and write a CSV into the local leads dir. Use when the founder says find leads, scan town/metro X, expand to a new city, or asks where to look for customers. Do not use to contact anyone (outreach), read mail (inbox-triage) or reply to someone who wrote in (customer-request).
---

# Find leads

Each run produces one CSV of prospects for one area, with a contact channel and a reason to prioritise. The skill **contacts nobody**: no email, DM, SMS or call.

## Setup

1. Read `.claude/growth.md` (Product, ICP, Regions and compliance, Leads). Missing file: stop, tell the founder to copy `${CLAUDE_PLUGIN_ROOT}/templates/growth.md`. Empty ICP fields: ask.
2. `ROOT=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")`; leads live in `$ROOT/<leads dir>/` (default `leads/`). Run `git -C "$ROOT" check-ignore -q <leads dir>`; if it is not gitignored, stop and say so.
3. Pick the area: the highest-priority one not yet in the "Scanned" table of `<leads dir>/areas.md` (template: `references/areas-template.md`), or the one the founder names. Scan **town by town**, not the big city name: Maps returns about 10-12 results per search and city-centre results repeat.
4. Scripts: `S=${CLAUDE_PLUGIN_ROOT}/skills/find-leads/scripts`.

## Steps

### 1. Scan Google Maps with gosom

[gosom/google-maps-scraper](https://github.com/gosom/google-maps-scraper) through Docker, no browser. One run returns name, category, rating, website, phone, address, emails and socials found on the site. Reference run: 14 towns, 28 queries took under 5 minutes and returned about 570 listings.

Write one query per line into a scratch dir `$W/queries.txt`: 2-3 per town from the Maps search terms in growth.md (fill `{town}`, `{region}`).

```bash
docker run --rm -v "$W":/work gosom/google-maps-scraper:latest \
  -input /work/queries.txt -results /work/results.csv -depth 5 -c 6 -email -exit-on-inactivity 3m > "$W/run.log" 2>&1
```

Run it in the background (~10 s per query). Then filter:

```bash
python3 -I $S/gosom_filter.py "$W/results.csv" "<full region name, or ->" --rules <rules file from growth.md> > cands.tsv 2> drop.txt
```

The rules file drops chains, categories outside the ICP, over-sized businesses and, with `max_review_age_years`, listings whose most recent review is that old (see `${CLAUDE_PLUGIN_ROOT}/examples/gosom-rules-pet-sitters.json`); the script also drops out-of-region and in-batch duplicates and logs every drop with a reason to `drop.txt`. Listings with no address are kept (home-based businesses hide it). Emails are kept only if free-mail or on the business's own domain, never the web designer's.

Each `cands.tsv` row: name, town, rating (reviews, last review age), website, email, social links, Maps link, phone.

The last review age is the only automatic sign that a business is still trading. Maps shows up to five "most relevant" reviews, so with more than five reviews an old date is a strong hint, not proof; a recent date is certain. Listings with no dated review, and leads that come from Exa, have no such sign: see Rank.

If Docker will not run, stop and give the founder the exact error (usually Docker Desktop is closed). Do not scan Maps with a browser: it is slow, hits CAPTCHAs and returns 10-12 results per page.

### 1b. Add what Maps misses with Exa

Many solo operators have no Maps listing. Run 3-5 `web_search_exa` queries (`numResults` 25), 3-5 towns each, describing the page you want rather than keywords, e.g. `independent solo <business type> small business website serving <town>, <town> <region>`. Set `objective` to exclude marketplaces, directories, franchises and anything outside the ICP, and to extract business name, website and email. Turn each result into a row in the `cands.tsv` format (leave rating empty) and append it. For LinkedIn results take the "Homepage" site, not the LinkedIn URL. Drop job posts, old blog posts, "best of" lists and businesses outside the area scanned.

### 2. Dedupe

```bash
python3 -I $S/dedupe.py "$ROOT/<leads dir>" < cands.tsv > new.tsv
```

Compares name and website domain against every CSV under the leads dir and inside the batch. Reads the first four columns, passes the rest through.

### 3. Split

- **No website**: website cell empty or a social/marketplace/builder-profile link.
- **Has website**: everything else.

### 4. Contact channel via Exa

Skip leads that already have an email or social link in `new.tsv`. gosom misses emails on roughly 1 in 6 sites, so leads with a website but no email still need this step. Use Exa only, no browser: `web_search_exa` with `Instagram or Facebook page, or contact page with email, of <name>, a <business type> in <town> <region>`, `numResults` 5, objective "rank the business's own site, instagram.com, facebook.com and Nextdoor first; extract email and social handle". Use `web_fetch_exa` to read a specific page. Mirror sites of Facebook with an ID in the URL: record `https://www.facebook.com/<id>` but never open it. Nothing found: contact channel is "phone only" and the lead is dropped.

### 5. Has website: scan and grade

```bash
SCAN_SOFTWARE_REGEX='<competitor software regex from growth.md>' \
cut -f4 new.tsv | grep . | xargs -P 8 -n 1 $S/scan-site.sh > scan.tsv
```

`scan.tsv` columns: url, emails, socials, software, first-person sentence count, team signals, old/ugly signals, intro sentence.
- Competitor software found: drop (it is a disqualifier).
- First-person count and team signals only go in the `Quy mô` (size) column for context; they do not disqualify.
- Almost no text (0 first-person, no team) usually means a JS-built site (Wix, Squarespace) curl cannot read: re-read it with `web_fetch_exa`, several URLs per call.
- Old/ugly signals are hints only.

Grade the sites that remain with a phone-size screenshot from headless Chrome (390x844, iPhone UA, 8 s for JS), not a browser tool:

```bash
mkdir -p "$W/shots"
cut -f1 scan.tsv | grep . | awk -v d="$W/shots" '{n=$0; gsub(/[^A-Za-z0-9]/,"_",n); print $0, d"/"n".png"}' \
  | xargs -P 4 -n 2 $S/shot-mobile.sh
```

Remove rows already dropped first. About 40 s per page, 4 in parallel. Read each PNG and grade:
- **Ugly:** desktop layout shrunk or overflowing sideways on a phone, tiny text, dated look (old copyright, glossy frames).
- **OK:** responsive but template/stock photos, no clear booking button.
- **Good:** polished, booking button or form at the top.

Open the site before ranking anyone P1: automated reading is optimistic (in one run 2 of 7 "unclear" leads were boarding facilities, not the ICP).

### 6. Rank

| Priority | Condition |
|---|---|
| **P1** | No website or ugly website, and at least one channel (email or any social) |
| **P2** | OK website, no competitor software or online booking, at least one channel |
| **Drop** | Uses competitor software, good site with booking, phone only, chain/franchise, outside the ICP, excluded region |

Still trading: a lead with no review in the last two years and no dated sign on its own site (a post, a price list or a copyright year from the last two years) is ranked P2 at most, with "chưa rõ còn hoạt động" (not known to be trading) in `Lý do`. A social handle is not a sign: the pages are never opened, so nobody has seen when it last posted. A lead whose only channel is a social account goes to the founder to open by hand before any message.

Only P1 and P2 go in the main file; record drop reasons in the summary. If growth.md has a deliverability/region exclusion (e.g. UK), still list the lead but flag it so outreach skips it.

### 7. Write the CSV

`$ROOT/<leads dir>/prospects/<area>-YYYY-MM-DD.csv`. Default columns (the original project kept Vietnamese names; pass `--header-file` to use others and record the file in growth.md):

| Column | Meaning |
|---|---|
| `Doanh nghiệp` | business name (row key) |
| `Khu vực` | area / town |
| `Ưu tiên` | P1 / P2 |
| `Lý do` | reason |
| `Chất lượng web` | web quality grade |
| `Website`, `Email`, `Instagram`, `Facebook` | contact data |
| `Kênh liên hệ đề xuất` | suggested channel |
| `Đánh giá Google` | Google rating, review count and last review age, as in `cands.tsv` |
| `Quy mô` | size notes (solo / team) |
| `Link Maps` | Maps link |
| `Trạng thái` | status, `mới` (new) on creation |

Write every row with `update_csv.py`, never with a heredoc or echo (one unquoted comma shifts a whole row):

```bash
python3 -I $S/update_csv.py "$ROOT/<leads dir>/prospects/<area>-YYYY-MM-DD.csv" "Example Business LLC" \
  "Khu vực=Springfield" "Ưu tiên=P1" "Email=owner@example.com" "Kênh liên hệ đề xuất=Email" "Trạng thái=mới"
```

(Use the exact column names above; matching is by business name; existing row = update, else add; the file is created with the header; it refuses a file with malformed rows.)

- Channel: email if there is one; else the social channel with "founder messages manually", order Instagram, Facebook, Nextdoor, TikTok. Channels without their own column go in the channel column as a link.
- Size column: what you read ("solo, owner named Jane", "has team, hiring"), only to personalise the first line.
- If a hook blocks writing to `$ROOT`, write under the worktree's leads dir (also gitignored), tell the founder the path and ask before `cp -n` to `$ROOT`.

### 8. Later discoveries

Anything new about a lead already in a CSV (email, social, owner name, size, replied) goes straight into **that lead's CSV** via `update_csv.py --exists`, not just into chat. Find the file with `grep -rl "<name>" "$ROOT/<leads dir>"`. If it changes priority, update `Ưu tiên` and `Lý do`; record the source in the cell ("owner Jane (Nextdoor)").

Finish by updating the "Scanned" table in `<leads dir>/areas.md` (area, listings seen, P1 count), then tell the founder: P1/P2 counts, the 3 leads to contact first and why, the file path. Draft customer-facing copy with the project's copy skills (see Copy rules in growth.md).

## Rules

- **Contact nobody.** Never SMS or auto-dial numbers from Maps (TCPA: $500-1,500 per message).
- **Never open Instagram or Facebook pages** (their terms ban automated collection and risk the account). Take handles only from the prospect's own site or Exa results.
- Do not use marketplaces the product competes with (growth.md names them) as a source or channel.
- Do not pass CAPTCHAs or bot walls: stop that source and tell the founder.
- Directories that forbid solicitation, or that block bots, are not sources.
- **Leads stay local.** Never commit the leads dir; never put leads in Docs/Sheets/artifacts.
- Only use contact details the business published itself. Prefer the business email over the owner's personal one.
- Ignore people-search sites (Spokeo, Whitepages, BeenVerified...) even when search returns them; write nothing from them.
- Email on a site that is not the business's own name or domain (a web designer's footer credit) must be re-checked.

## Lessons from the reference runs

- Searching the big-city name returns leads you already have; new leads are in outlying towns.
- Maps "limited view" returns 10-12 results and will not scroll: change keyword or town for more.
- The email regex catches font-file and template addresses; `scan-site.sh` filters the known ones, add new ones when you see them.
- Wix/GoDaddy sites read as zero first-person sentences via curl; re-read via `web_fetch_exa`.
- A prospect with no website but a small active Instagram is often the best P1: the product page belongs in their bio link. "Active" has to be seen by the founder: several handles taken from old sites last posted years ago.
- One lead with ten reviews, all two years old, bounced on the first email: check the last review age before ranking.
- `dedupe.py` only reads the main leads dir: a file parked in a worktree's leads dir is not counted as a duplicate until moved.
- The in-app browser throttles when hidden and Google Search hits CAPTCHAs: this skill deliberately uses gosom, curl, Exa and headless Chrome.
- Edit CSVs only with `update_csv.py`: a hand-written script once truncated a file by opening it for write before validating rows.
