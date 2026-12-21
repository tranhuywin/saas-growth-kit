"""Drop candidates that already exist in any CSV under the leads directory.

Usage: python3 dedupe.py <leads_dir> [--name-col COL] [--site-col COL] < candidates.tsv > new.tsv

candidates.tsv: one row per line, "name<TAB>town<TAB>rating<TAB>website[<TAB>more...]"
(website may be empty). Matches on website domain and on business name (case-insensitive,
punctuation ignored). Columns after the fourth are passed through untouched.
Dropped rows go to stderr prefixed with DUP.
Defaults match update_csv.py's default header ("Doanh nghiệp" = business, "Website").
"""

import argparse
import csv
import pathlib
import re
import sys

NOT_A_SITE = r"instagram|facebook|rover|linktr|google"

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("leads_dir")
ap.add_argument("--name-col", default="Doanh nghiệp")
ap.add_argument("--site-col", default="Website")
args = ap.parse_args()


def domain(url: str) -> str:
    url = re.sub(r"^(https?://)?(www\.)?", "", (url or "").strip().lower())
    return url.split("/")[0].split("?")[0]


def name_key(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (name or "").lower())


seen_domains: set[str] = set()
seen_names: set[str] = set()
for path in pathlib.Path(args.leads_dir).rglob("*.csv"):
    with path.open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            # A social or marketplace URL is shared by many businesses: never match on it.
            d = domain(row.get(args.site_col, ""))
            if d and not re.search(NOT_A_SITE, d):
                seen_domains.add(d)
            n = name_key(row.get(args.name_col, ""))
            if n:
                seen_names.add(n)

seen_in_batch: set[str] = set()
for line in sys.stdin:
    parts = line.rstrip("\n").split("\t")
    if len(parts) < 4:
        continue
    name, _, _, url = parts[:4]
    d, n = domain(url), name_key(name)
    social_or_empty = not d or re.search(NOT_A_SITE, d)
    key = n if social_or_empty else d
    if n in seen_names or (not social_or_empty and d in seen_domains) or key in seen_in_batch:
        print(f"DUP\t{name}", file=sys.stderr)
        continue
    seen_in_batch.add(key)
    sys.stdout.write(line)
