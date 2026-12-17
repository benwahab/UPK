#!/usr/bin/env python3
"""Offline, read-only QA and exact OSM identity reconciliation for HOT priority layers."""
from __future__ import annotations
import json
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path("hot-ner-data")
AUDIT = Path("hot-ner-audit")
LAYERS = ("populated_places", "health_facilities", "education_facilities", "financial_services")
CANDIDATES = Path("upk-niger-candidates/manifest.json")
RECONCILER = Path("infra/scripts/reconcile-hot-layer-with-upk-candidates.py")


def main() -> None:
    manifest_path = ROOT / "acquisition-manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    AUDIT.mkdir(parents=True, exist_ok=True)
    outcomes = []
    for layer in LAYERS:
        record = next((x for x in manifest["layers"] if x["layer"] == layer), None)
        if not record:
            raise RuntimeError(f"Missing acquired layer: {layer}")
        archive = Path(record["file"])
        extract_dir = ROOT / layer / "extracted"
        extract_dir.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(archive) as zf:
            bad = zf.testzip()
            if bad:
                raise RuntimeError(f"Corrupt ZIP member: {bad}")
            geojson_member = next((n for n in zf.namelist() if n.endswith(".geojson")), None)
            if not geojson_member:
                raise RuntimeError(f"No GeoJSON member in {archive}")
            zf.extract(geojson_member, extract_dir)
        geojson = extract_dir / geojson_member
        out_dir = AUDIT / layer
        command = [
            sys.executable, str(RECONCILER),
            "--candidates", str(CANDIDATES),
            "--hot-geojson", str(geojson),
            "--layer", layer,
            "--version", str(record.get("item_datetime") or "unknown"),
            "--out", str(out_dir),
        ]
        subprocess.run(command, check=True)
        summary = json.loads((out_dir / "summary.json").read_text(encoding="utf-8"))
        summary["source_archive_sha256"] = record["sha256"]
        summary["source_archive_bytes"] = record["bytes_downloaded"]
        (out_dir / "summary.json").write_text(
            json.dumps(summary, ensure_ascii=False, indent=2) + "\\n", encoding="utf-8"
        )
        outcomes.append(summary)

    report = {
        "scope": "offline read-only exact OSM identity audit",
        "layers": outcomes,
        "matching_policy": "OSM type + OSM ID only; no name or coordinate matching",
        "automatic_enrichment": False,
        "automatic_deletions": 0,
        "d1_reads": 0,
        "d1_writes": 0,
    }
    (AUDIT / "combined-summary.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\\n", encoding="utf-8"
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
