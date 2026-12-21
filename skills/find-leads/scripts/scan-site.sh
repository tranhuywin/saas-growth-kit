#!/bin/bash
# Read one prospect's website and print one TSV line:
# url, emails, social links, software found, first-person sentence count, team signals, old/ugly signals, intro sentence
# Usage: scan-site.sh <url>   (parallel: xargs -P 8 -n 1 scan-site.sh < urls.txt)
# Env: SCAN_SOFTWARE_REGEX  extended regex of competitor / booking software names to flag
#      (take it from the "disqualify" list in .claude/growth.md; default: generic booking tools)
set -u
url="$1"
base="${url%/}"
software_re="${SCAN_SOFTWARE_REGEX:-calendly|acuity|setmore|square appointments|booksy|vagaro}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

i=0
for p in "" contact contact-us about about-us about-me; do
  curl -sL -m 12 -A "Mozilla/5.0" "$base/$p" -o "$tmp/$i.html" -w "%{url_effective} %{http_code}\n" >> "$tmp/codes"
  i=$((i + 1))
done
home="$tmp/0.html"
raw=$(cat "$tmp"/*.html 2>/dev/null)
text=$(printf '%s' "$raw" | LC_ALL=C sed -e 's/<script[^>]*>.*<\/script>//g' -e 's/<[^>]*>/ /g' | LC_ALL=C tr -s ' \n\t' ' ')

# Filters out font-file, template and site-builder addresses that the regex picks up by mistake.
emails=$(printf '%s' "$raw" | LC_ALL=C grep -oiE '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' | tr 'A-Z' 'a-z' \
  | LC_ALL=C grep -viE '\.(png|jpg|jpeg|webp|gif|svg|js|css)$|sentry|wixpress|wix\.com|example|godaddy|squarespace|domain\.com|yourname|myemail|email\.com|@2x|user@|fonts?\.com|foundry|design\.com|typedesign|^%' \
  | sort -u | head -3 | tr '\n' ' ')

social=$(printf '%s' "$raw" | LC_ALL=C grep -oiE 'https?://(www\.)?(instagram\.com|facebook\.com|tiktok\.com|linktr\.ee)/[A-Za-z0-9_.-]+' \
  | LC_ALL=C grep -viE '/(sharer|share|tr|plugins|dialog|groups|pages|hashtag|p|wix|squarespace|godaddy|[0-9]{4})$' | sort -u | head -3 | tr '\n' ' ')

software=$(printf '%s' "$text" | LC_ALL=C grep -oiE "$software_re" | tr 'A-Z' 'a-z' | sort -u | tr '\n' ',')

first_person=$(printf '%s' "$text" | LC_ALL=C grep -oE "\b(I'm|I am|I have|My name is|my name is|I've)\b" | wc -l | tr -d ' ')
team=$(printf '%s' "$text" | LC_ALL=C grep -oiE "our (team|staff|people)|meet the team|join our team|now hiring|careers|team of" \
  | tr 'A-Z' 'a-z' | sort -u | tr '\n' ',')

# Old/ugly signals are hints only: look at the screenshot before deciding.
ugly=""
case "$url" in
  *wixsite.com*|*godaddysites.com*|*weebly.com*|*square.site*|*business.site*|*carrd.co*|*webs.com*|*wordpress.com*) ugly+="builder subdomain," ;;
esac
grep -qi 'name="viewport"' "$home" 2>/dev/null || ugly+="no mobile viewport,"
head -1 "$tmp/codes" | grep -q '^http://' && ugly+="no https,"
year=$(printf '%s' "$text" | LC_ALL=C grep -oE '(©|&copy;|Copyright) ?(19|20)[0-9]{2}' | grep -oE '(19|20)[0-9]{2}' | sort -n | tail -1)
[ -n "$year" ] && [ "$year" -le 2021 ] && ugly+="copyright $year,"
if [ ! -s "$home" ]; then
  ugly+="page did not load,"
elif [ "$(wc -c < "$home" | tr -d ' ')" -lt 3000 ]; then
  ugly+="page nearly empty,"
fi

intro=$(printf '%s' "$text" | LC_ALL=C grep -oiE "(my name is|hi,? I'?m|I am the owner)[^.]{0,80}" | head -1)

printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$url" "$emails" "$social" "$software" "$first_person" "$team" "$ugly" "$intro"
