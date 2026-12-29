#!/bin/sh
# tests/line-fault-royal.sh: saves the chart "Line fault - royal cousins", which shows a line that
# skips a row crossing other families' lines. Pick it from Saved charts on the page to see it.
#
# From Queen Victoria (the example docs/royal-cousins.ged) with every family below her open, the ▲
# on Queen Alexandra (her parents, Christian IX of Denmark and Louise) and on Prince Andrew of
# Greece (his, King George I of Greece and Olga), and Christian IX's other child, George I, shown.
# George I is in the second row and his son Andrew in the fourth, beside his wife: the line
# between them runs along with Louis IV and Princess Alice's line to their daughter, then down
# through Prince Louis of Battenberg and Princess Victoria's marriage, so Andrew looks like their son.
#
#     sh tests/line-fault-royal.sh [page]      # page: http://localhost:9505 at first
here=$(dirname "$0")/..
page=${1:-http://localhost:9505}
ged="$HOME/Documents/MyFamilyTree/GEDCOM"
[ -f "$ged/royal-cousins.ged" ] || { mkdir -p "$ged" && cp "$here/docs/royal-cousins.ged" "$ged/"; }
curl -sf -X POST "$page/api/charts" -H "Content-Type: application/json" -d '{
  "name": "Line fault - royal cousins", "tree": "ged:royal-cousins.ged", "root": "I1", "start": "I1",
  "open": ["F1", "F2", "F3", "F4", "F6", "F7", "F8", "F9", "F10"], "ups": ["I8", "I18"]
}' >/dev/null && echo "Saved: choose \"Line fault - royal cousins\" under Saved charts at $page" \
              || echo "Couldn't save it: is MyFamilyTree-Browser running at $page?"
