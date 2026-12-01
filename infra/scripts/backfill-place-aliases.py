#!/usr/bin/env python3
"""Génère les alias de recherche des lieux OSM déjà importés.

Lit l'export JSON de `places` (id, nom, osm_tags), extrait les noms
alternatifs OSM et produit des INSERT idempotents dans `place_aliases`.
Aucune écriture distante n'est effectuée.

Usage :
  python3 infra/scripts/backfill-place-aliases.py \
    --places /tmp/upk-places.json --out /tmp/upk-aliases
"""

from __future__ import annotations

import argparse
import importlib.util
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_module(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Module introuvable : {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


OSM = load_module(ROOT / "infra/scripts/import-benin-osm.py", "upk_benin_osm")


def rows_from_export(path: Path):
    data = json.loads(path.read_text(encoding="utf-8"))
    blocks = data if isinstance(data, list) else [data]
    for block in blocks:
        for row in block.get("results", []):
            yield row


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--places", type=Path, required=True)
    parser.add_argument("--out", type=Path, default=Path("/tmp/upk-aliases"))
    parser.add_argument("--chunk", type=int, default=400)
    args = parser.parse_args()
    if args.chunk < 1:
        parser.error("--chunk doit être supérieur à zéro")

    statements = ["PRAGMA foreign_keys = ON;"]
    counters: Counter[str] = Counter()
    places_with_aliases = 0
    for row in rows_from_export(args.places):
        raw = row.get("osm_tags")
        if not raw:
            counters["missing_tags"] += 1
            continue
        try:
            tags = json.loads(raw)
        except (TypeError, json.JSONDecodeError):
            counters["invalid_tags"] += 1
            continue
        aliases = OSM.aliases_for(tags, row["nom"])
        if not aliases:
            counters["without_alias"] += 1
            continue
        places_with_aliases += 1
        for alias in aliases:
            statements.append(OSM.alias_sql(row["id"], alias))
            counters[f"langue:{alias['langue']}"] += 1

    args.out.mkdir(parents=True, exist_ok=True)
    for old in args.out.glob("*.sql"):
        old.unlink()
    chunks: list[str] = []
    for offset in range(0, len(statements), args.chunk):
        chunk = args.out / f"aliases-{offset // args.chunk:03d}.sql"
        chunk.write_text("\n".join(statements[offset:offset + args.chunk]) + "\n", encoding="utf-8")
        chunks.append(str(chunk))

    report = {
        "places_with_aliases": places_with_aliases,
        "aliases": len(statements) - 1,
        "sql_chunks": chunks,
        **counters,
    }
    (args.out / "report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
