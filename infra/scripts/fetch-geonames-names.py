#!/usr/bin/env python3
"""Extrait les noms arabes et anglais (GeoNames alternateNamesV2, CC BY 4.0) des
entités du Niger déjà présentes dans seed/geonames-niger-*.json.

Usage : fetch-geonames-names.py NE.txt seed/geonames-niger-2026-11-27.json sortie.json
Règles : on ignore les noms historiques et colloquiaux ; on préfère le nom marqué
« préféré », puis un nom non abrégé. L'arabe doit contenir des lettres arabes.
Rien n'est inventé : une entité sans nom GeoNames n'apparaît pas dans la sortie.
"""
import json
import re
import sys

ARABIC = re.compile(r"[؀-ۿ]")
LANGS = ("ar", "en")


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

    out: dict[str, dict[str, dict[str, str]]] = {}
    for (gid, lang), (_, name) in sorted(best.items()):
        for kind, entity_id in by_geoname[gid]:
            out.setdefault(kind, {}).setdefault(entity_id, {})[lang] = name
    json.dump(out, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1, sort_keys=True)
    for kind in kinds.values():
        entities = out.get(kind, {})
        print(kind, "ar:", sum(1 for v in entities.values() if "ar" in v), "en:", sum(1 for v in entities.values() if "en" in v))


if __name__ == "__main__":
    main(*sys.argv[1:4])
