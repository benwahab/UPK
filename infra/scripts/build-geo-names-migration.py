#!/usr/bin/env python3
"""Génère la migration des noms arabes/anglais des zones à partir de
seed/geonames-names-ne-*.json (GeoNames CC BY 4.0, Wikidata CC0).

Garde-fou : si le libellé anglais ne ressemble pas au nom UPK de l'entité, on
écarte les valeurs issues de Wikidata pour cette entité (lien P1566 douteux).
Usage : build-geo-names-migration.py seed/geonames-niger-*.json seed/geonames-names-ne-*.json sortie.sql
"""
import difflib
import json
import re
import sys
import unicodedata

STOP = {"region", "departement", "commune", "department", "urbaine", "de", "du", "la", "le", "des"}


def norm(text: str) -> str:
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9 ]", " ", text)


def tokens(text: str) -> set[str]:
    return {w for w in norm(text).split() if len(w) > 2 and w not in STOP}


def similar(a: str, b: str) -> bool:
    ta, tb = tokens(a), tokens(b)
    if ta & tb:
        return True
    return difflib.SequenceMatcher(None, " ".join(sorted(ta)), " ".join(sorted(tb))).ratio() >= 0.7



def valid_arabic_label(kind: str, value: str) -> bool:
    """Écarte les libellés arabes manifestement d'un autre niveau administratif."""
    if not re.search(r"[\u0600-\u06ff]", value):
        return False
    normalized = value.strip()
    if kind in ("ville", "quartier") and normalized.startswith(("مقاطعة", "ولاية")):
        return False
    if kind == "region" and normalized.startswith("مقاطعة"):
        return False
    return True

def q(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def main(seed_path: str, names_path: str, out_path: str) -> None:
    seed = json.load(open(seed_path, encoding="utf-8"))
    names = json.load(open(names_path, encoding="utf-8"))
    base = {}
    for key, kind in (("regions", "region"), ("departements", "departement"), ("communes", "commune"), ("villes", "ville"), ("quartiers", "quartier")):
        for row in seed[key]:
            base[(kind, row["id"])] = row["nom"]

    rows, dropped = [], []
    for kind, entities in sorted(names.items()):
        for entity_id, value in sorted(entities.items()):
            original = base.get((kind, entity_id))
            if original is None:
                continue
            for lang in ("ar", "en"):
                if lang not in value:
                    continue
                source = value.get(lang + "_source", "unknown")
                # Contrôles indépendants : un anglais erroné ne fait pas rejeter l'arabe.
                suspicious = (
                    lang == "en" and source == "wikidata" and not similar(original, value[lang])
                ) or (
                    lang == "ar" and source == "wikidata" and not valid_arabic_label(kind, value[lang])
                )
                if suspicious:
                    dropped.append((kind, entity_id, original, lang, value[lang]))
                    continue
                rows.append((kind, entity_id, lang, value[lang], source))

    lines = [
        "-- Noms arabes et anglais des zones du Niger.",
        "-- Sources : GeoNames (CC BY 4.0) et Wikidata (CC0), voir seed/ATTRIBUTION.md.",
        "-- Une zone sans nom connu n'a pas de ligne : l'interface garde alors son nom d'origine.",
        "CREATE TABLE IF NOT EXISTS geo_name_translations (",
        "  entity_type TEXT NOT NULL CHECK (entity_type IN ('region', 'departement', 'commune', 'ville', 'quartier')),",
        "  entity_id   TEXT NOT NULL,",
        "  langue      TEXT NOT NULL CHECK (langue IN ('en', 'ar')),",
        "  nom         TEXT NOT NULL,",
        "  source      TEXT NOT NULL,",
        "  PRIMARY KEY (entity_type, entity_id, langue)",
        ");",
        "",
    ]
    for kind, entity_id, lang, name, source in rows:
        lines.append(
            "INSERT OR IGNORE INTO geo_name_translations (entity_type, entity_id, langue, nom, source) "
            f"VALUES ({q(kind)}, {q(entity_id)}, {q(lang)}, {q(name)}, {q(source)});"
        )
    open(out_path, "w", encoding="utf-8").write("\n".join(lines) + "\n")
    print("lignes:", len(rows), "écartées:", len(dropped))
    for item in dropped:
        print("  écartée", item)


if __name__ == "__main__":
    main(*sys.argv[1:4])
