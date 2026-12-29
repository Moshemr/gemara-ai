"""Refresh pinned, credited Hebrew editions. Stops on edition or pagination changes."""
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen


directory = Path(__file__).resolve().parents[1] / "src/data/megillah"
api = "https://www.sefaria.org/api/v3/texts/"
editions = {
    "Megillah": ("William Davidson Edition - Vocalized Aramaic", "CC-BY-NC", "texts.json"),
    "Rashi_on_Megillah": ("Vilna Edition", "Public Domain", "texts.json"),
    "Tosafot_on_Megillah": ("Vilna Edition", "Public Domain", "tosafot.json"),
}
pages = {
    "4a": (11, 10),
    "4b": (24, 24),
    "5a": (19, 18),
    "5b": (18, 18),
    "6a": (19, 19),
    "6b": (29, 28),
    "7a": (21, 21),
    "7b": (22, 22),
    "8a": (18, 18),
    "8b": (23, 22),
    "9a": (16, 16),
    "9b": (19, 18),
    "10a": (11, 10),
    "10b": (30, 29),
    "11a": (24, 24),
    "11b": (14, 14),
    "12a": (19, 19),
    "12b": (20, 20),
    "13a": (24, 22),
    "13b": (22, 21),
    "14a": (22, 22),
    "14b": (13, 13),
    "15a": (22, 22),
    "15b": (22, 22),
}
# Counts by Gemara segment, including two separate comments with the same heading at 4b:21.
tosafot_layout = {
    "4a": {1: 1, 2: 1, 5: 4, 6: 1, 8: 1},
    "4b": {21: 2, 23: 1},
    "5a": {2: 1, 14: 1},
    "5b": {1: 2, 3: 1, 4: 1, 11: 1, 12: 2},
    "6a": {4: 1, 8: 1, 14: 1},
    "6b": {14: 1, 19: 1, 26: 1},
    "7a": {8: 1, 15: 1, 19: 1},
    "7b": {7: 1, 10: 1, 15: 1, 21: 1},
    "8a": {1: 1, 3: 1, 4: 1, 18: 1},
    "8b": {22: 1},
    "9a": {5: 1, 6: 1, 8: 1, 12: 1, 15: 1, 16: 1},
    "9b": {6: 1, 7: 1, 13: 1, 17: 1},
    "10a": {2: 1, 5: 1, 8: 1, 10: 1},
    "10b": {18: 1, 29: 1},
    "11a": {23: 1},
    "11b": {},
    "12a": {13: 1, 17: 1},
    "12b": {5: 1, 7: 1, 11: 1},
    "13a": {2: 1, 9: 1, 16: 1},
    "13b": {7: 1, 22: 1},
    "14a": {17: 1, 18: 1},
    "14b": {1: 1, 2: 2, 13: 1},
    "15a": {7: 1, 14: 1, 16: 1},
    "15b": {4: 1, 10: 1},
}


def references(work):
    folios = ["3b", *pages, "16a"] if work == "Megillah" else pages
    return [f"{work}.{page}" for page in folios]


def provenance(retrieved_on):
    return {
        work: {
            "source": f"https://www.sefaria.org/{work}.{next(iter(pages))}?lang=he",
            "references": references(work),
            "edition": title,
            "license": license_name,
            "file": filename,
            "retrievedOn": retrieved_on,
        }
        for work, (title, license_name, filename) in editions.items()
    }


def fetch(ref):
    title, license_name, _ = editions[ref.split(".")[0]]
    query = urlencode({"version": "hebrew|" + title, "return_format": "text_only"})
    with urlopen(api + ref + "?" + query, timeout=30) as response:
        data = json.load(response)
    v = data["versions"][0]
    if data["ref"] != ref.replace("_", " ").replace(".", " ") or data["warnings"]:
        raise ValueError(f"Unexpected Sefaria reference or warnings for {ref}")
    if v["versionTitle"] != title or v["license"] != license_name:
        raise ValueError(f"Unexpected edition or license for {ref}")
    return v["text"]


def fetch_tosafot():
    # Query the actual folios. The links endpoint also includes a cross-reference to 3b.
    # A bare 11b has no Vilna comments and Sefaria returns an error for it.
    # Verify the empty middle amud in the surrounding range instead.
    refs = references("Tosafot_on_Megillah")
    refs[refs.index("Tosafot_on_Megillah.11b")] = "Tosafot_on_Megillah.11a-12a"
    comments = {}
    with ThreadPoolExecutor(3) as pool:
        for page, segments in zip(pages, pool.map(fetch, refs)):
            if page == "11b":
                assert len(segments) == 3 and not segments[1]
                segments = segments[1]
            counts = {i: len(group) for i, group in enumerate(segments, 1) if group}
            if counts != tosafot_layout[page]:
                raise ValueError(f"Unexpected Tosafot segments at {page}: {counts}")
            for i, group in enumerate(segments, 1):
                for j, text in enumerate(group, 1):
                    key = f"{page}.{i}.{j}"
                    if key in comments or not isinstance(text, str) or not text.strip():
                        raise ValueError(f"Invalid Tosafot segment {key}")
                    comments[key] = text
    if len(comments) != 76:
        raise ValueError("Expected 76 distinct Tosafot segments")
    return comments


def fetch_gemara():
    refs = references("Megillah") + references("Rashi_on_Megillah")
    with ThreadPoolExecutor(3) as pool:
        sources = dict(zip(refs, pool.map(fetch, refs)))
    prev, nxt = sources["Megillah.3b"], sources["Megillah.16a"]
    assert len(prev) == 17 and len(nxt) == 24
    texts = {}
    for page, lengths in pages.items():
        lines = sources["Megillah." + page]
        comments = sources["Rashi_on_Megillah." + page]
        assert (len(lines), len(comments)) == lengths, page
        for i, source in enumerate(lines):
            texts[f"{page}.{i+1}"] = {"source": source, "rashi": comments[i] if i < len(comments) else []}
    # Finish only the interrupted sentence about the royal chronicle.
    return {"prev": prev[-1], "next": nxt[0].split(". ")[0] + ".", "texts": texts}


def save(name, data):
    (directory / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    gemara = fetch_gemara()
    tosafot = fetch_tosafot()
    retrieved_on = datetime.now(timezone.utc).date().isoformat()
    save("texts.json", gemara)
    save("tosafot.json", tosafot)
    save("provenance.json", provenance(retrieved_on))
