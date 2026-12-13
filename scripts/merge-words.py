"""Merge enriched word chunks into data/words.json and report anything suspicious.

Usage: python3 -I scripts/merge-words.py <chunk_dir> data/words.json
Source word lists (lesson, hanzi, pinyin, English gloss): github.com/joelypoley/hsk_standard_course_vocab
"""
import json, sys, glob, re

src, out = sys.argv[1], sys.argv[2]
words, problems = [], []
for f in sorted(glob.glob(f"{src}/out_*.json"), key=lambda x: int(re.search(r"out_(\d+)", x).group(1))):
    words += json.load(open(f))

# The books sometimes list the same word with the same meaning twice (e.g. 暖 twice in HSK4 L14,
# 父母 in L9 and L15). Keep the first one.
deduped, first = [], set()
for w in words:
    k = (w["level"], w["h"], w["en"].lower())
    if k in first:
        print(f"dropped duplicate {w['id']} {w['h']} ({w['en']})")
        continue
    first.add(k)
    deduped.append(w)
words = deduped

KEEP = ["id", "level", "lesson", "h", "p", "pos", "en", "vi", "ex", "exp", "exvi"]
seen = {}
for w in words:
    for k in KEEP:
        if k not in w or w[k] in ("", None):
            if k != "pos": problems.append(f"{w.get('id')}: missing {k}")
    if w["h"] not in w["ex"]:
        # Separable words (e.g. 见面 -> 见了面) can legitimately split; flag for a look.
        problems.append(f"{w['id']} {w['h']}: example doesn't contain the word: {w['ex']}")
    if re.search(r"[一-鿿]", w["exp"] + w["p"]):
        problems.append(f"{w['id']}: hanzi inside pinyin")
    key = (w["level"], w["h"])
    if key in seen:
        problems.append(f"{w['id']} {w['h']}: also in {seen[key]} (same level)")
    seen[key] = w["id"]

clean = [{k: w[k] for k in KEEP} for w in words]
json.dump(clean, open(out, "w"), ensure_ascii=False, separators=(",", ":"))
print(f"{len(clean)} words -> {out}")
print(f"{len(problems)} to look at:")
print("\n".join(problems))
