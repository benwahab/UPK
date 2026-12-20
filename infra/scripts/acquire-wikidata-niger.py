#!/usr/bin/env python3
"""Acquire a bounded, reproducible CC0 Wikidata place snapshot for Niger."""
from __future__ import annotations
import hashlib, json, os, time, urllib.parse, urllib.request
from pathlib import Path

ENDPOINT = "https://query.wikidata.org/sparql"
OUT = Path("wikidata-niger")
QUERY = """
SELECT ?item ?itemLabel ?description ?lat ?lon
       (GROUP_CONCAT(DISTINCT CONCAT(STR(?instance), "|", STR(?instanceLabel)); separator=";") AS ?types)
WHERE {
  ?item wdt:P17 wd:Q1032;
        wdt:P625 ?coord.
  OPTIONAL {
    ?item wdt:P31 ?instance.
    OPTIONAL {
      ?instance rdfs:label ?instanceLabel.
      FILTER(LANG(?instanceLabel) IN ("fr", "en"))
    }
  }
  OPTIONAL {
    ?item schema:description ?description.
    FILTER(LANG(?description) IN ("fr", "en"))
  }
  BIND(geof:latitude(?coord) AS ?lat)
  BIND(geof:longitude(?coord) AS ?lon)
  SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en". }
}
GROUP BY ?item ?itemLabel ?description ?lat ?lon
ORDER BY ?item
LIMIT 5000
"""

def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    params = urllib.parse.urlencode({"query": QUERY, "format": "json"})
    request = urllib.request.Request(
        f"{ENDPOINT}?{params}",
        headers={
            "Accept": "application/sparql-results+json",
            "User-Agent": "UPK-Niger-CC0-acquisition/1.0 (data integration; contact via repository)",
        },
    )
    with urllib.request.urlopen(request, timeout=240) as response:
        raw = response.read()
    payload = json.loads(raw)
    bindings = payload.get("results", {}).get("bindings", [])
    records = []
    seen = set()
    for row in bindings:
        uri = row.get("item", {}).get("value", "")
        qid = uri.rsplit("/", 1)[-1]
        if not qid.startswith("Q") or qid in seen:
            continue
        seen.add(qid)
        try:
            lat = float(row["lat"]["value"])
            lon = float(row["lon"]["value"])
        except (KeyError, TypeError, ValueError):
            continue
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            continue
        name = row.get("itemLabel", {}).get("value", "").strip()
        if not name or name.startswith("Q"):
            continue
        records.append({
            "qid": qid,
            "name": name,
            "description": row.get("description", {}).get("value"),
            "latitude": lat,
            "longitude": lon,
            "types": row.get("types", {}).get("value", ""),
            "source": "Wikidata",
            "source_url": f"https://www.wikidata.org/wiki/{qid}",
            "license": "CC0-1.0",
        })
    records.sort(key=lambda x: x["qid"])
    data = (json.dumps(records, ensure_ascii=False, sort_keys=True, indent=2) + "\n").encode()
    (OUT / "candidates.json").write_bytes(data)
    manifest = {
        "source": "Wikidata Query Service",
        "endpoint": ENDPOINT,
        "retrieved_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "query_sha256": hashlib.sha256(QUERY.encode()).hexdigest(),
        "payload_sha256": hashlib.sha256(data).hexdigest(),
        "license": "CC0-1.0",
        "country": "Niger (Wikidata Q1032)",
        "records_returned": len(bindings),
        "unique_named_coordinate_records": len(records),
        "limit": 5000,
        "production_database_touched": False,
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(manifest, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
