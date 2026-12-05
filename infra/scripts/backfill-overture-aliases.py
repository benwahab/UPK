#!/usr/bin/env python3
"""Génère les alias Overture des lieux OSM déjà rapprochés.

Lit les correspondances fortes de `docs/overture/duplicates-osm.csv` et
`docs/overture/enrichments-osm.csv`, puis produit des INSERT idempotents dans
`place_aliases`. Les noms trop génériques (marques présentes sur plusieurs
lieux) sont ignorés. Aucune écriture distante n'est effectuée.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "overture"
GENERIC_THRESHOLD = 3
GENERIC_NAMES = {"shell", "total", "totalenergies", "totalenergie"}


def normalize_search(value: str) -> str:
    if re.search(r"[\u0600-\u06ff]", value):
        value = re.sub(r"[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]", "", value)
        value = re.sub(r"[\u0623\u0625\u0622\u0671]", "\u0627", value)
        value = value.replace("\u0649", "\u064a").replace("\u0629", "\u0647")
        value = value.replace("\u0640", "")
        return re.sub(r"\s+", " ", value).strip()
    value = unicodedata.normalize("NFD", value)
    value = "".join(ch for ch in value if not unicodedata.combining(ch))
    value = value.lower().replace("\u2019", " ").replace("'", " ")
    value = re.sub(r"[^a-z0-9\u0600-\u06ff]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def sql_string(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def stable_id(prefix: str, key: str) -> str:
    return prefix + hashlib.sha1(key.encode("utf-8")).hexdigest()[:16]


def read_matches(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8", newline="") as handle:
        return [
            row
            for row in csv.DictReader(handle)
            if row.get("osm_match_fort") == "oui" and row.get("osm_match_id")
        ]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--duplicates", type=Path, default=OUT / "duplicates-osm.csv"
    )
    parser.add_argument(
        "--enrichments", type=Path, default=OUT / "enrichments-osm.csv"
    )
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args()

    matches = read_matches(args.duplicates) + read_matches(args.enrichments)
    frequencies = Counter(normalize_search(row["nom"]) for row in matches)
    statements = ["PRAGMA foreign_keys = ON;"]
    report: Counter[str] = Counter()
    seen: set[tuple[str, str, str]] = set()

    for row in matches:
        alias = row["nom"].strip()
        normalized = normalize_search(alias)
        canonical = normalize_search(row.get("osm_match_nom", ""))
        if len(normalized) < 3:
            report["skip_short"] += 1
            continue
        if normalized == canonical:
            report["skip_canonical"] += 1
            continue
        if normalized in GENERIC_NAMES or frequencies[normalized] >= GENERIC_THRESHOLD:
            report["skip_generic"] += 1
            continue
        langue = "ar" if re.search(r"[\u0600-\u06ff]", alias) else "fr"
        key = (row["osm_match_id"], normalized, langue)
        if key in seen:
            report["skip_duplicate"] += 1
            continue
        seen.add(key)
        identifier = stable_id("overture-alias-", "|".join(key))
        statements.append(
            "INSERT INTO place_aliases "
            "(id, place_id, alias, alias_normalise, langue, source, type) VALUES "
            f"({sql_string(identifier)}, {sql_string(row['osm_match_id'])}, "
            f"{sql_string(alias)}, {sql_string(normalized)}, {sql_string(langue)}, "
            "'overture', 'alias') ON CONFLICT(place_id, alias_normalise, langue) DO NOTHING;"
        )
        report[f"langue:{langue}"] += 1

    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "alias-import.sql").write_text(
        "\n".join(statements) + "\n", encoding="utf-8"
    )
    (args.out / "alias-rollback.sql").write_text(
        "DELETE FROM place_aliases WHERE source = 'overture';\n", encoding="utf-8"
    )
    result = {
        "matches": len(matches),
        "aliases": len(statements) - 1,
        **report,
    }
    (args.out / "alias-report.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
