#!/usr/bin/env python3
"""Tải ảnh (chân dung danh nhân, cờ, huy hiệu) từ Wikimedia Commons kèm thông tin bản quyền.

Dùng:
  python3 tools/fetch_image.py "File:Karl XII 1706.jpg" stories/<tên>/images/charles12.jpg
  python3 tools/fetch_image.py "Charles XII portrait" stories/<tên>/images/charles12.jpg   # tìm kiếm
  python3 tools/fetch_image.py "File:Flag of Sweden.svg" stories/<tên>/images/flag-sweden.png --width 400

In ra dòng credit (tác giả – giấy phép) để dán vào trường `credit` trong story.js,
và ghi thêm vào images/CREDITS.md. Ưu tiên ảnh Public domain / CC; ghi credit theo đúng giấy phép.
"""
import json, re, sys, time, os, html, urllib.parse, urllib.request

UA = "MapStorytellingSkill/1.0 (educational map renderer)"
API = "https://commons.wikimedia.org/w/api.php"


def get(url, binary=False, tries=5):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
                return data if binary else json.loads(data)
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503) and i < tries - 1:
                wait = 3 * (2 ** i)
                print(f"  HTTP {e.code}, thử lại sau {wait}s…", file=sys.stderr)
                time.sleep(wait)
                continue
            raise


def strip(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s or "")).strip()


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    query, out = sys.argv[1], sys.argv[2]
    width = int(sys.argv[sys.argv.index("--width") + 1]) if "--width" in sys.argv else 960
    # Wikimedia only serves thumbnails at standard widths (https://w.wiki/GHai)
    std = [250, 330, 500, 960, 1280, 1920]
    width = min(std, key=lambda w: abs(w - width))
    params = {"action": "query", "format": "json", "prop": "imageinfo",
              "iiprop": "url|extmetadata|mime", "iiurlwidth": str(width)}
    if query.startswith("File:"):
        params["titles"] = query
    else:
        params.update({"generator": "search", "gsrsearch": query + " filetype:bitmap|drawing",
                       "gsrnamespace": "6", "gsrlimit": "5"})
    data = get(API + "?" + urllib.parse.urlencode(params))
    pages = sorted((data.get("query") or {}).get("pages", {}).values(), key=lambda p: p.get("index", 0))
    pages = [p for p in pages if p.get("imageinfo")]
    if not pages:
        print("Không tìm thấy ảnh cho:", query, file=sys.stderr)
        sys.exit(2)
    if not query.startswith("File:"):
        print("Kết quả tìm kiếm (dùng ảnh đầu tiên; chỉ định 'File:…' để chọn ảnh khác):", file=sys.stderr)
        for p in pages:
            print("  -", p["title"], file=sys.stderr)
    p = pages[0]
    info = p["imageinfo"][0]
    meta = info.get("extmetadata", {})
    artist = strip(meta.get("Artist", {}).get("value")) or "Unknown"
    lic = strip(meta.get("LicenseShortName", {}).get("value")) or "see Commons"
    url = info.get("thumburl") or info["url"]
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with open(out, "wb") as f:
        f.write(get(url, binary=True))
    credit = f"{artist} – {lic}"
    if len(credit) > 60:
        credit = credit[:57] + "…"
    with open(os.path.join(os.path.dirname(os.path.abspath(out)), "CREDITS.md"), "a", encoding="utf-8") as f:
        f.write(f"- {os.path.basename(out)}: {p['title']} — {artist} — {lic} — {info.get('descriptionurl', '')}\n")
    print(json.dumps({"file": out, "title": p["title"], "credit": credit,
                      "source": info.get("descriptionurl")}, ensure_ascii=False))


if __name__ == "__main__":
    main()
