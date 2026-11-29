#!/bin/bash
# The print matrix: Chrome and the system WebKit (Safari's engine and print path), Letter landscape and portrait,
# WebKit under three host margin settings (0, 0.25 and 0.6 in: Safari's own are not known to the page).
#   test/witness/print/matrix.sh <out dir> [url]
# Needs: NODE_PATH at a node_modules with playwright, the machine's Chrome, Xcode's command line tools (swiftc),
# poppler (pdftotext, pdftoppm). Serve the repo first (schema/scripts/nocache-serve.py 8831).
# What it must show: on every line no section cut, disclaimerPages 1; on every ruler line the column whole on
# the sheet (18 → 774 pt landscape, 18 → 594 pt portrait) at the same pt per column px in both engines.
set -e
H=$(cd "$(dirname "$0")" && pwd); O=${1:?out dir}; U=${2:-http://localhost:8831/objectivepro.html}
mkdir -p "$O"
[ -x "$O/wkprint" ] || swiftc -O -o "$O/wkprint" "$H/wkprint.swift" 2>/dev/null
for o in landscape portrait; do
  u=$U; [ $o = portrait ] && u="$U?anyorientation"
  node "$H/chrome-print.cjs" "$u" "$O/chrome-$o.pdf" $o >/dev/null 2>&1 || true
  node "$H/analyse.cjs" "$O/chrome-$o.pdf"
  for m in 0 0.25 0.6; do
    "$O/wkprint" "$u" "$O/webkit-$o-m$m.pdf" $o "$H/prep.js" $m >/dev/null 2>&1 || true
    node "$H/analyse.cjs" "$O/webkit-$o-m$m.pdf"
  done
done
node "$H/ruler.cjs" "$O"/chrome-landscape.pdf "$O"/webkit-landscape-m*.pdf "$O"/chrome-portrait.pdf "$O"/webkit-portrait-m*.pdf
for f in chrome-landscape webkit-landscape-m0.25 chrome-portrait webkit-portrait-m0.25; do node "$H/sheet.cjs" "$O/$f.pdf" "$O/$f.png" 5 42 >/dev/null; done
echo "contact sheets: $O/{chrome,webkit}-*.png"
