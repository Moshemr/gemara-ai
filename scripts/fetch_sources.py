"""Refresh pinned, credited Hebrew editions. Stops on edition or pagination changes."""
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
from concurrent.futures import ThreadPoolExecutor

def fetch(ref):
    rashi = ref.startswith("Rashi")
    title = "Vilna Edition" if rashi else "William Davidson Edition - Vocalized Aramaic"
    query = urlencode({"version": "hebrew|" + title, "return_format": "text_only"})
    with urlopen("https://www.sefaria.org/api/v3/texts/" + ref + "?" + query, timeout=30) as response:
        data = json.load(response)
    v = data["versions"][0]
    assert v["versionTitle"] == title and not data["warnings"], ref
    assert v["license"] == ("Public Domain" if rashi else "CC-BY-NC")
    return v["text"]

pages = {"4a": (11, 10), "4b": (24, 24), "5a": (19, 18), "5b": (18, 18)}
refs = ["Megillah.3b", "Megillah.6a"]
for page in pages:
    refs.extend(["Megillah." + page, "Rashi_on_Megillah." + page])
with ThreadPoolExecutor(3) as pool:
    sources = dict(zip(refs, pool.map(fetch, refs)))
prev, nxt = (sources[ref] for ref in refs[:2])
assert len(prev) == 17 and len(nxt) == 19
texts = {}
for page, lengths in pages.items():
    lines = sources["Megillah." + page]
    comments = sources["Rashi_on_Megillah." + page]
    assert (len(lines), len(comments)) == lengths, page
    for i, source in enumerate(lines):
        texts[f"{page}.{i+1}"] = {"source": source, "rashi": comments[i] if i < len(comments) else []}
# Only finish the sentence of R. Yohanan at the end of 5b.
data = {"prev": prev[-1], "next": nxt[0].split(". ")[0] + ".", "texts": texts}
(Path(__file__).resolve().parents[1] / "src/data/megillah/texts.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
