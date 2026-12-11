#!/usr/bin/env python3
"""Extrait les noms arabes et anglais (GeoNames alternateNamesV2, CC BY 4.0) des
entités du Niger déjà présentes dans seed/geonames-niger-*.json.

Usage : fetch-geonames-names.py NE.txt seed/geonames-niger-2026-11-27.json sortie.json
Règles : on ignore les noms historiques et colloquiaux ; on préfère le nom marqué
« préféré », puis un nom non abrégé. L'arabe doit contenir des lettres arabes.
Les noms manquants sont complétés par les libellés Wikidata (CC0) reliés à GeoNames
(propriété P1566). Rien n'est inventé : une entité sans nom GeoNames n'apparaît pas dans la sortie.
"""
import json
import re
import sys
import time
import urllib.parse
import urllib.request

ARABIC = re.compile(r"[؀-ۿ]")
LANGS = ("ar", "en")

def valid_arabic_label(kind: str, value: str) -> bool:
    """Écarte les libellés arabes manifestement d'un autre niveau administratif."""
    if not ARABIC.search(value):
        return False
    normalized = value.strip()
    if kind in ("ville", "quartier") and normalized.startswith(("مقاطعة", "ولاية")):
        return False
    if kind == "region" and normalized.startswith("مقاطعة"):
        return False
    return True


def fetch_wikidata(geoname_ids: list[str]) -> dict[tuple[str, str], str]:
    """Libellés ar/en de Wikidata pour des identifiants GeoNames (P1566)."""
    labels: dict[tuple[str, str], str] = {}
    for start in range(0, len(geoname_ids), 80):
        batch = geoname_ids[start:start + 80]
        values = " ".join('"%s"' % gid for gid in batch)
        query = (
            "SELECT ?gid ?ar ?en WHERE { VALUES ?gid { %s } ?item wdt:P1566 ?gid . "
            'OPTIONAL { ?item rdfs:label ?ar FILTER(lang(?ar) = "ar") } '
            'OPTIONAL { ?item rdfs:label ?en FILTER(lang(?en) = "en") } }' % values
        )
        request = urllib.request.Request(
            "https://query.wikidata.org/sparql",
            data=urllib.parse.urlencode({"query": query, "format": "json"}).encode(),
            headers={"User-Agent": "UPK-geo-names/1.0 (https://universpk.com)", "Accept": "application/sparql-results+json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                rows = json.load(response)["results"]["bindings"]
        except Exception as error:  # le résultat GeoNames reste utilisable sans Wikidata
            print("Wikidata indisponible pour un lot :", error)
            continue
        for row in rows:
            gid = row["gid"]["value"]
            for lang in LANGS:
                if lang in row and row[lang]["value"].strip():
                    value = row[lang]["value"].strip()
                    # Validation arabe effectuée ensuite séparément, par niveau administratif.
                    labels[(gid, lang)] = value
        time.sleep(1)
    return labels


def main(alt_path: str, seed_path: str, out_path: str) -> None:
    seed = json.load(open(seed_path, encoding="utf-8"))
    kinds = {"regions": "region", "departements": "departement", "communes": "commune", "villes": "ville", "quartiers": "quartier"}
    by_geoname: dict[str, list[tuple[str, str]]] = {}
    for key, kind in kinds.items():
        for row in seed.get(key, []):
            gid = str(row.get("geonames_id") or "")
            if gid:
                by_geoname.setdefault(gid, []).append((kind, row["id"]))

    best: dict[tuple[str, str], tuple[int, str]] = {}
    with open(alt_path, encoding="utf-8") as handle:
        for line in handle:
            cols = line.rstrip("\n").split("\t")
            if len(cols) < 4:
                continue
            gid, lang, name = cols[1], cols[2], cols[3].strip()
            if gid not in by_geoname or lang not in LANGS or not name:
                continue
            preferred = len(cols) > 4 and cols[4] == "1"
            short = len(cols) > 5 and cols[5] == "1"
            colloquial = len(cols) > 6 and cols[6] == "1"
            historic = len(cols) > 7 and cols[7] == "1"
            if colloquial or historic:
                continue
            if lang == "ar" and not ARABIC.search(name):
                continue
            score = (2 if preferred else 0) + (0 if short else 1)
            current = best.get((gid, lang))
            if current is None or score > current[0]:
                best[(gid, lang)] = (score, name)

    wikidata = fetch_wikidata(sorted(by_geoname))
    out: dict[str, dict[str, dict[str, str]]] = {}
    for gid, entities in by_geoname.items():
        for lang in LANGS:
            name, source = None, None
            if (gid, lang) in best:
                name, source = best[(gid, lang)][1], "geonames"
            elif (gid, lang) in wikidata:
                name, source = wikidata[(gid, lang)], "wikidata"
            if not name:
                continue
            for kind, entity_id in entities:
                if lang == "ar" and source == "wikidata" and not valid_arabic_label(kind, name):
                    continue
                entry = out.setdefault(kind, {}).setdefault(entity_id, {})
                entry[lang] = name
                entry[lang + "_source"] = source
    json.dump(out, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1, sort_keys=True)
    for kind in kinds.values():
        entities = out.get(kind, {})
        print(kind, "ar:", sum(1 for v in entities.values() if "ar" in v), "en:", sum(1 for v in entities.values() if "en" in v))


if __name__ == "__main__":
    main(*sys.argv[1:4])
