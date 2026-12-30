#!/bin/sh
# MyFamilyTree.command - on a Mac, double-click this to start MyFamilyTree-Browser: it opens in the
# browser, and adds itself to Applications for next time. This Terminal window can then be closed.
cd "$(dirname "$0")" && nohup python3 tree.py >/dev/null 2>&1 &
echo "MyFamilyTree-Browser is starting, and will open in your browser. You can close this window."
