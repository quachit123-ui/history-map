#!/usr/bin/env bash
# Đồng bộ skill/map-storytelling với engine hiện tại của repo (chạy sau khi sửa engine/ hoặc tools/).
set -euo pipefail
cd "$(dirname "$0")/.."
T=skill/map-storytelling/assets/project-template
rm -rf "$T" && mkdir -p "$T/tools" "$T/stories"
cp -r engine player.html "$T/"
cp tools/render.js tools/fetch_image.py tools/cliopatria.js "$T/tools/"
mkdir -p "$T/data" && cp -r data/cliopatria "$T/data/"
cp -r stories/great-northern-war "$T/stories/"
rm -rf "$T/stories/great-northern-war/frames" "$T/stories/great-northern-war/video"
cp docs/story-format.md docs/storytelling-framework.md skill/map-storytelling/references/
echo "Đã đồng bộ skill/map-storytelling"
