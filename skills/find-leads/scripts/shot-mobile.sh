#!/bin/bash
# Screenshot a site's home page at phone size (390x844, iPhone user agent) with headless Chrome.
# Usage: shot-mobile.sh <url> <out.png>
# Parallel: xargs -P 4 -n 2 shot-mobile.sh < pairs.txt   (each line: "url out.png")
set -u
url="$1"
out="$2"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
[ -x "$chrome" ] || chrome=$(command -v google-chrome || command -v chromium || true)
[ -n "$chrome" ] || { echo "Chrome not found" >&2; exit 1; }

profile=$(mktemp -d)
trap 'rm -rf "$profile"' EXIT
ua="Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"

# --virtual-time-budget waits for JS-built sites (Wix, Squarespace) to render before the shot.
HOME="$profile" "$chrome" --headless=new --disable-gpu --hide-scrollbars --no-first-run \
  --no-default-browser-check --user-data-dir="$profile/p" --force-device-scale-factor=1 \
  --window-size=390,844 --user-agent="$ua" --virtual-time-budget=8000 \
  --screenshot="$out" "$url" >/dev/null 2>&1

[ -s "$out" ] && echo "$url	$out" || { echo "screenshot failed: $url" >&2; exit 1; }
