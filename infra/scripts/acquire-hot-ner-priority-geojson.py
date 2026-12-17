#!/usr/bin/env python3
"""Download and integrity-check selected HOT Niger GeoJSON exports.

This is a read-only acquisition step: it creates local review artifacts only.
It never writes to D1 or changes UPK seed/production data.
"""
from __future__ import annotations

import hashlib
import json
import os
import time
import urllib.request
import zipfile
from pathlib import Path

CATALOG_URL = "https://production-raw-data-api.s3.amazonaws.com/ISO3/NER/catalog.json"
PRIORITY = {
    "populated_places",
    "health_facilities",
    "education_facilities",
    "financial_services",
}
OUT = Path("hot-ner-data")
USER_AGENT = "UPK-HOT-Niger-readonly-acquisition/1.0"


def get_json(url: str) -> dict:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=90) as response:
        return json.load(response)


def download(url: str, target: Path) -> tuple[str, int]:
    target.parent.mkdir(parents=True, exist_ok=True)
    temp = target.with_suffix(target.suffix + ".part")
    digest = hashlib.sha256()
    total = 0
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=180) as response, temp.open("wb") as stream:
        while True:
            chunk = response.read(1024 * 1024)
            if not chunk:
                break
            stream.write(chunk)
            digest.update(chunk)
            total += len(chunk)
    os.replace(temp, target)
    return digest.hexdigest(), total


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    catalog = get_json(CATALOG_URL)
    results = []
    seen = set()

    for link in catalog.get("links", []):
        if link.get("rel") != "child":
            continue
        collection_url = link.get("href")
        collection = get_json(collection_url)
        collection_id = collection.get("id", "")
        layer = collection_id.removeprefix("hotosm_ner_")
        if layer not in PRIORITY:
            continue

        item_link = next((x for x in collection.get("links", []) if x.get("rel") == "item"), None)
        if not item_link:
            raise RuntimeError(f"Missing STAC item link for {collection_id}")
        item = get_json(item_link["href"])
        asset = item.get("assets", {}).get("geojson")
        if not asset or not asset.get("href"):
            raise RuntimeError(f"Missing GeoJSON asset for {collection_id}")

        url = asset["href"]
        if url in seen:
            raise RuntimeError(f"Duplicate asset URL: {url}")
        seen.add(url)

        filename = url.rsplit("/", 1)[-1]
        target = OUT / layer / filename
        sha256, size = download(url, target)
        with zipfile.ZipFile(target) as archive:
            bad_member = archive.testzip()
            if bad_member:
                raise RuntimeError(f"Corrupt ZIP member {bad_member} in {target}")
            members = archive.namelist()
            if not members:
                raise RuntimeError(f"Empty ZIP archive: {target}")

        results.append({
            "layer": layer,
            "collection_id": collection_id,
            "item_id": item.get("id"),
            "item_datetime": item.get("properties", {}).get("datetime"),
            "source_url": url,
            "license": next((x.get("href") for x in collection.get("links", []) if x.get("rel") == "license"), None),
            "file": str(target),
            "bytes_downloaded": size,
            "sha256": sha256,
            "zip_members": members,
            "zip_integrity": "ok",
        })

    missing = PRIORITY - {x["layer"] for x in results}
    if missing:
        raise RuntimeError(f"Priority layers missing from STAC catalog: {sorted(missing)}")

    manifest = {
        "source_catalog": CATALOG_URL,
        "retrieved_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "scope": "priority_geojson_assets_downloaded_for_offline_review_only",
        "production_database_touched": False,
        "priority_layer_count": len(results),
        "layers": sorted(results, key=lambda x: x["layer"]),
    }
    (OUT / "acquisition-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(json.dumps({
        "status": "success",
        "layers": len(results),
        "total_bytes": sum(x["bytes_downloaded"] for x in results),
        "output": str(OUT),
    }, indent=2))


if __name__ == "__main__":
    main()
