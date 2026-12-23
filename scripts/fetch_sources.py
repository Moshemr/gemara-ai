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

refs = ["Megillah.3b", "Megillah.4a", "Megillah.4b", "Megillah.5a", "Rashi_on_Megillah.4a", "Rashi_on_Megillah.4b"]
with ThreadPoolExecutor(3) as pool:
    prev, a, b, nxt, ra, rb = pool.map(fetch, refs)
assert [len(x) for x in (prev, a, b, ra, rb)] == [17, 11, 24, 10, 24]
texts = {}
for page, sources, comments in [("4a", a, ra), ("4b", b, rb)]:
    for i, source in enumerate(sources):
        texts[f"{page}.{i+1}"] = {"source": source, "rashi": comments[i] if i < len(comments) else []}
data = {"prev": prev[-1], "next": nxt[0], "texts": texts}
(Path(__file__).resolve().parents[1] / "src/data/megillah/texts.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
