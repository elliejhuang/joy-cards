"""Rebuild src/data/cards.json + public/illustrations from the source sheet.

Usage: python3 -I scripts/import_sheet.py <cards.json from sheet> <dir with vol1/ vol2/ svgs> <project root>
"""
import json, os, re, shutil, sys, unicodedata, urllib.parse as u

src, svgdir, root = sys.argv[1:4]
sheet = json.load(open(src))
nfc = lambda s: unicodedata.normalize("NFC", s)

def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")

def paras(s):
    return [p.strip() for p in (s or "").split("\n") if p.strip()]

cards = []
for vi, (sheet_name, folder) in enumerate([("VOL 1", "vol1"), ("VOL 2", "vol2")], 1):
    files = {nfc(f): f for f in os.listdir(os.path.join(svgdir, folder))}
    outdir = os.path.join(root, "public", "illustrations", folder)
    os.makedirs(outdir, exist_ok=True)
    for i, r in enumerate(sheet[sheet_name], 1):
        fn = nfc(u.parse_qs(u.urlparse(r["Illustration (Dropbox)"]).query)["preview"][0])
        s = slug(r["Title"])
        shutil.copy(os.path.join(svgdir, folder, files[fn]), os.path.join(outdir, s + ".svg"))
        cards.append({
            "id": f"v{vi}-{s}", "vol": vi, "no": i,
            "title": r["Title"].strip(), "author": r["Author"].strip(),
            "instructions": paras(r.get("Instructions")),
            "benefits": paras(r.get("Benefits")),
            "tips": paras(r.get("Pro Tips")),
            "image": f"/illustrations/{folder}/{s}.svg",
        })

json.dump(cards, open(os.path.join(root, "src", "data", "cards.json"), "w"), indent=1, ensure_ascii=False)
print(len(cards), "cards")
