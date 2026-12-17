#!/usr/bin/env python3
"""Discover HOT Niger STAC collections and latest export assets; download metadata only."""
from __future__ import annotations
import json
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin

ROOT = "https://production-raw-data-api.s3.amazonaws.com/ISO3/NER/catalog.json"
OUT = Path("hot-ner-stac")
TIMEOUT = 45
HEADERS = {"User-Agent": "UPK-data-discovery/1.0 (public dataset metadata audit)"}

def get_json(url: str):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=TIMEOUT) as response:
        body = response.read()
    return json.loads(body.decode("utf-8")), body

def links_by_rel(doc, rel, base_url):
    return [urljoin(base_url, link["href"])
            for link in doc.get("links", []) if link.get("rel") == rel and link.get("href")]

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    errors, collections, items = [], [], []
    country, raw = get_json(ROOT)
    (OUT / "NER-catalog.json").write_bytes(raw)

    for href in links_by_rel(country, "child", ROOT):
        try:
            collection, raw_collection = get_json(href)
            cid = collection.get("id", href.rsplit("/", 1)[-1])
            safe = "".join(c if c.isalnum() or c in "-_." else "_" for c in cid)
            (OUT / f"collection-{safe}.json").write_bytes(raw_collection)
            collections.append({"id": cid, "url": href, "title": collection.get("title"),
                                "license": collection.get("license"),
                                "description": collection.get("description")})
            item_links = links_by_rel(collection, "item", href)
            # Some static catalogs expose the item as a child link.
            item_links += links_by_rel(collection, "child", href)
            for item_url in dict.fromkeys(item_links):
                try:
                    item, raw_item = get_json(item_url)
                    iid = item.get("id", item_url.rsplit("/", 1)[-1])
                    (OUT / f"item-{safe}-{len(items)+1}.json").write_bytes(raw_item)
                    assets = []
                    for key, asset in item.get("assets", {}).items():
                        assets.append({
                            "key": key, "href": urljoin(item_url, asset.get("href", "")),
                            "type": asset.get("type"), "roles": asset.get("roles"),
                            "title": asset.get("title"), "file:size": asset.get("file:size")
                        })
                    items.append({"collection_id": cid, "item_id": iid, "url": item_url,
                                  "datetime": item.get("properties", {}).get("datetime"),
                                  "assets": assets})
                except Exception as exc:
                    errors.append({"url": item_url, "error": str(exc)})
        except Exception as exc:
            errors.append({"url": href, "error": str(exc)})

    report = {
        "source": ROOT,
        "country": "NER",
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "scope": "metadata_discovery_only_no_dataset_assets_downloaded",
        "collection_count": len(collections),
        "item_count": len(items),
        "collections": collections,
        "items": items,
        "errors": errors,
    }
    (OUT / "manifest.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: report[k] for k in ("retrieved_at", "collection_count", "item_count", "errors")}, ensure_ascii=False))
    if not collections or errors:
        sys.exit(1)

if __name__ == "__main__":
    main()
