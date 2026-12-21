"""Add or update one lead row in a CSV without corrupting the file.

Usage:
  python3 update_csv.py [--exists] [--header-file FILE] [--name-col COL] <file.csv> "<business>" "Column=value" ["Column=value" ...]

- Matches the row by the name column (default "Doanh nghiệp" = business), case-insensitive.
- --exists: error instead of adding a row when nothing matches (use for status updates on existing leads).
- No match: a new row is appended. File missing: it is created with the default header.
- Unknown columns are an error; columns are never added silently.
- --header-file: one column name per line, used instead of the default header when creating a file.
- Writes to a temp file and replaces the real one, so a failure cannot lose data.
- Commas and quotes in values are quoted by the csv module.
"""

import argparse
import csv
import os
import sys

# Default columns (kept from the original project):
# business, area, priority, reason, web quality, website, email, Instagram, Facebook,
# suggested channel, Google rating, size, Maps link, status.
HEADER = [
    "Doanh nghiệp", "Khu vực", "Ưu tiên", "Lý do", "Chất lượng web", "Website",
    "Email", "Instagram", "Facebook", "Kênh liên hệ đề xuất", "Đánh giá Google",
    "Quy mô", "Link Maps", "Trạng thái",
]

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("--exists", action="store_true")
ap.add_argument("--header-file")
ap.add_argument("--name-col", default="Doanh nghiệp")
ap.add_argument("path")
ap.add_argument("name")
ap.add_argument("pairs", nargs="+")
args = ap.parse_args()

default_header = HEADER
if args.header_file:
    with open(args.header_file, encoding="utf-8") as f:
        default_header = [line.strip() for line in f if line.strip()]

updates = {}
for pair in args.pairs:
    key, sep, value = pair.partition("=")
    if not sep:
        sys.exit(f"Bad syntax, expected Column=value: {pair}")
    updates[key.strip()] = value

if os.path.exists(args.path):
    with open(args.path, encoding="utf-8-sig", newline="") as f:
        rows = list(csv.reader(f))
    header, body = rows[0], rows[1:]
else:
    header, body = default_header, []

bad_rows = [r[0] for r in body if len(r) != len(header)]
if bad_rows:
    sys.exit(f"File has rows with the wrong column count, fix by hand first: {bad_rows}")
unknown = [k for k in updates if k not in header]
if unknown:
    sys.exit(f"Columns not in header: {unknown}")
if args.name_col not in header:
    sys.exit(f"Name column '{args.name_col}' not in header")

col = header.index(args.name_col)
match = [r for r in body if r[col].strip().lower() == args.name.strip().lower()]
if len(match) > 1:
    sys.exit(f"{len(match)} rows share the name '{args.name}', fix by hand.")
if match:
    row, action = match[0], "updated"
elif args.exists:
    sys.exit(f"No row named '{args.name}' in {args.path}. Copy the exact name from the name column and retry.")
else:
    row, action = [""] * len(header), "added"
    row[col] = args.name
    body.append(row)
for key, value in updates.items():
    row[header.index(key)] = value

tmp = args.path + ".tmp"
with open(tmp, "w", encoding="utf-8", newline="") as f:
    csv.writer(f).writerows([header, *body])
os.replace(tmp, args.path)
print(f"{action.capitalize()} '{args.name}': {', '.join(updates)}")
