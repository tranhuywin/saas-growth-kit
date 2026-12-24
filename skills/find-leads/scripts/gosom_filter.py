"""Filter gosom/google-maps-scraper CSV output into a TSV for dedupe.py.

Usage:
  python3 gosom_filter.py results.csv "<region name>" [--rules rules.json] > cands.tsv

<region name> is the full state/province name as Google reports it (e.g. Washington).
Pass "-" to skip the region check. Listings with no address are kept: home-based
businesses often hide their address.

Rules file (JSON, all keys optional; see examples/gosom-rules-pet-sitters.json):
  chain         regex matched against the business name (franchises, chains)
  not_in_home   regex matched against the Maps category (categories that are not your ICP)
  max_reviews   drop listings with more reviews than this (0 or missing = off)
  max_review_age_years
                drop listings whose most recent review shown is this many years old
                or older (0 or missing = off); listings with no dated review are kept
  social_hosts  regex for hosts that are not a real website (instagram, linktr...)
  free_mail     regex for free mailbox providers whose addresses are kept

Output columns: name, town, rating (reviews, last review age), website, email, social links, Maps link, phone.
Dropped rows go to stderr as "DROP<TAB>reason<TAB>name<TAB>category".
"""

import argparse
import csv
import json
import re
import sys

csv.field_size_limit(10**9)

DEFAULT_SOCIAL_HOST = r"instagram|facebook|rover|linktr|google|business\.site"
DEFAULT_FREE_MAIL = r"@(gmail|yahoo|hotmail|outlook|icloud|aol|msn|live|comcast|me)\."

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("results")
ap.add_argument("region")
ap.add_argument("--rules")
args = ap.parse_args()

rules = {}
if args.rules:
    with open(args.rules, encoding="utf-8") as f:
        rules = json.load(f)


def rx(key: str, default: str = ""):
    pattern = rules.get(key) or default
    return re.compile(pattern, re.I) if pattern else None


CHAIN = rx("chain")
NOT_IN_HOME = rx("not_in_home")
SOCIAL_HOST = rx("social_hosts", DEFAULT_SOCIAL_HOST)
FREE_MAIL = rx("free_mail", DEFAULT_FREE_MAIL)
MAX_REVIEWS = int(rules.get("max_reviews") or 0)
MAX_REVIEW_AGE_MONTHS = 12 * int(rules.get("max_review_age_years") or 0)
MONTHS_PER_UNIT = {"day": 0, "week": 0, "month": 1, "year": 12}


def domain(url: str) -> str:
    url = re.sub(r"^(https?://)?(www\.)?", "", (url or "").strip().lower())
    return url.split("/")[0].split("?")[0]


def name_key(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (name or "").lower())


def own_emails(raw: str, site: str) -> list[str]:
    """Keep free-mail addresses or addresses on the business's own domain; drop the web designer's."""
    found = [e.lower() for e in re.findall(r"[\w.%+-]+@[\w.-]+\.[a-z]{2,}", raw or "", re.I)]
    site_root = ".".join(domain(site).split(".")[-2:])
    same_site = lambda e: bool(site_root) and e.split("@")[1].endswith(site_root)
    return list(dict.fromkeys(e for e in found if FREE_MAIL.search(e) or same_site(e)))


def newest_review(raw: str) -> tuple[int, str] | None:
    """Age in months and Google's wording ("2 years ago") of the most recent review in the listing.

    Maps shows up to five "most relevant" reviews, so a business with more reviews than that
    may have a newer one; a recent date is certain, an old one is a strong hint.
    """
    newest = None
    for review in json.loads(raw or "null") or []:
        m = re.search(r"(an?|\d+) (day|week|month|year)s? ago", review.get("When") or "")
        if not m:
            continue
        count = 1 if m[1] in ("a", "an") else int(m[1])
        months = count * MONTHS_PER_UNIT[m[2]]
        if newest is None or months < newest[0]:
            newest = (months, m[0])
    return newest


region = args.region.lower()
seen: set[str] = set()
out = csv.writer(sys.stdout, delimiter="\t", lineterminator="\n")
with open(args.results, encoding="utf-8", newline="") as f:
    for r in csv.DictReader(f):
        name, site = r["title"], r["website"]
        reviews = int(r["review_count"] or 0)
        addr = json.loads(r["complete_address"] or "{}")
        last_review = newest_review(r.get("user_reviews", ""))
        if CHAIN and CHAIN.search(name):
            reason = "chain"
        elif NOT_IN_HOME and NOT_IN_HOME.search(r["category"]):
            reason = "not-in-home"
        elif MAX_REVIEWS and reviews > MAX_REVIEWS:
            reason = f">{MAX_REVIEWS} reviews"
        elif MAX_REVIEW_AGE_MONTHS and last_review and last_review[0] >= MAX_REVIEW_AGE_MONTHS:
            reason = f"last review {last_review[1]}"
        elif args.region != "-" and addr.get("state") and addr["state"].lower() != region:
            reason = "out of region"
        else:
            reason = ""
        d = domain(site)
        key = name_key(name) if not d or SOCIAL_HOST.search(d) else d
        if not reason and key in seen:
            reason = "dup in batch"
        if reason:
            print(f"DROP\t{reason}\t{name}\t{r['category']}", file=sys.stderr)
            continue
        seen.add(key)
        town = addr.get("city", "")
        rating = f'{float(r["review_rating"] or 0):.1f} ({reviews})'
        if last_review:
            rating += f", last review {last_review[1]}"
        social = " ".join(re.findall(r"https?://[^\s\"',\]]+", r["social_links"] or ""))
        out.writerow([
            name, town, rating, site,
            " ".join(own_emails(r["emails"], site)), social, r["link"], r["phone"],
        ])
