"""Rebuild src/data/cards.json + public/illustrations from the source sheet.

Usage: python3 -I scripts/import_sheet.py <cards.json from sheet> <dir with vol1/ vol2/ vol3/ svgs> <project root>
"""
import json, os, re, shutil, sys, unicodedata, urllib.parse as u

src, svgdir, root = sys.argv[1:4]
# The sheet breaks this address the way the printed card does, which would cut the link short.
sheet = json.loads(open(src).read().replace("innovatorscompass.org/ resources", "innovatorscompass.org/resources"))
nfc = lambda s: unicodedata.normalize("NFC", s)

def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")

def paras(s):
    return [p.strip() for p in (s or "").split("\n") if p.strip()]

def stanzas(s):
    """Verse keeps its line breaks: one string per stanza, lines joined with \\n."""
    return ["\n".join(l.strip() for l in st.split("\n") if l.strip()) for st in re.split(r"\n\s*\n", s or "") if st.strip()]

# Cards laid out as verse, whose first column has its own heading in print.
VERSE = {"the-limerick-finale": "Byline"}

# Drawings that fill their canvas as a solid block and need more air round them in a tile.
SHRINK = {"the-limerick-finale": 0.91}

def shrink(svg, k):
    """Scale everything after <title> by k. normalize-illustrations.mjs then re-centres it."""
    return svg.replace("</title>", f'</title>\n<g transform="scale({k})">', 1).replace("</svg>", "</g>\n</svg>")

# Only the volumes in the input are rebuilt; the others keep their cards and drawings.
data = os.path.join(root, "src", "data", "cards.json")
old = json.load(open(data)) if os.path.exists(data) else []
cards = []
for vi in (1, 2, 3):
    # The tabs are named "VOL 1", "VOL 2" and "VOL3".
    rows = next((sheet[k] for k in (f"VOL {vi}", f"VOL{vi}") if k in sheet), None)
    if rows is None:
        cards += [c for c in old if c["vol"] == vi]
        continue
    folder = f"vol{vi}"
    files = {nfc(f): f for f in os.listdir(os.path.join(svgdir, folder))}
    outdir = os.path.join(root, "public", "illustrations", folder)
    os.makedirs(outdir, exist_ok=True)
    for i, r in enumerate(rows, 1):
        link = u.urlparse(r["Illustration (Dropbox)"])
        s = slug(r["Title"])
        preview = u.parse_qs(link.query).get("preview")
        if preview:
            fn = files[nfc(preview[0])]
        else:  # a link straight to one file, whose name in the URL has dashes for spaces
            stem = slug(os.path.splitext(u.unquote(os.path.basename(link.path)))[0])
            fn = next(f for f in files.values() if slug(os.path.splitext(f)[0]) == stem)
        shutil.copy(os.path.join(svgdir, folder, fn), os.path.join(outdir, s + ".svg"))
        if s in SHRINK:
            out = os.path.join(outdir, s + ".svg")
            art = open(out).read()
            open(out, "w").write(shrink(art, SHRINK[s]))
        text = stanzas if s in VERSE else paras
        card = {
            "id": f"v{vi}-{s}", "vol": vi, "no": i,
            "title": r["Title"].strip(), "author": r["Author"].strip(),
            "instructions": text(r.get("Instructions")),
            "benefits": text(r.get("Benefits")),
            "tips": text(r.get("Pro Tips")),
            "image": f"/illustrations/{folder}/{s}.svg",
        }
        if s in VERSE:
            card["instructionsLabel"] = VERSE[s]
        cards.append(card)

json.dump(cards, open(data, "w"), indent=1, ensure_ascii=False)
print(len(cards), "cards")
