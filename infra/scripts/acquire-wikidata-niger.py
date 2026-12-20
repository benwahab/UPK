#!/usr/bin/env python3
"""Acquire a reproducible CC0 Wikidata snapshot for Niger in small resilient pages."""
from __future__ import annotations
import hashlib, json, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

ENDPOINTS = ["https://query.wikidata.org/sparql", "https://query-next.wikidata.org/sparql"]
OUT = Path("wikidata-niger")
PAGE_SIZE = 100
MAX_RECORDS = 5000
MAX_RETRIES = 5

def make_query(limit: int, offset: int) -> str:
    return f"""
SELECT ?item ?itemLabel ?description ?lat ?lon
       (GROUP_CONCAT(DISTINCT CONCAT(STR(?instance), "|", STR(?instanceLabel)); separator=";") AS ?types)
WHERE {{
  ?item wdt:P17 wd:Q1032; wdt:P625 ?coord.
  OPTIONAL {{
    ?item wdt:P31 ?instance.
    OPTIONAL {{ ?instance rdfs:label ?instanceLabel. FILTER(LANG(?instanceLabel) IN ("fr", "en")) }}
  }}
  OPTIONAL {{ ?item schema:description ?description. FILTER(LANG(?description) IN ("fr", "en")) }}
  BIND(geof:latitude(?coord) AS ?lat)
  BIND(geof:longitude(?coord) AS ?lon)
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "fr,en". }}
}}
GROUP BY ?item ?itemLabel ?description ?lat ?lon
ORDER BY ?item
LIMIT {limit}
OFFSET {offset}
"""

def fetch_page(query: str, offset: int) -> tuple[list, str]:
    params = urllib.parse.urlencode({"query": query, "format": "json"})
    last_error = None
    for attempt in range(MAX_RETRIES):
        for endpoint in ENDPOINTS:
            request = urllib.request.Request(
                f"{endpoint}?{params}",
                headers={"Accept": "application/sparql-results+json",
                         "User-Agent": "UPK-Niger-CC0-acquisition/1.1 (https://github.com/benwahab/UPK)"},
            )
            try:
                with urllib.request.urlopen(request, timeout=90) as response:
                    payload = json.loads(response.read())
                return payload.get("results", {}).get("bindings", []), endpoint
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
                last_error = exc
        delay = min(60, 5 * (2 ** attempt))
        print(f"Page offset={offset} failed (attempt {attempt + 1}/{MAX_RETRIES}); retry in {delay}s: {last_error}", flush=True)
        time.sleep(delay)
    raise RuntimeError(f"Wikidata unavailable for page offset={offset}: {last_error}")

def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    records, seen, endpoints_used, pages = [], set(), set(), []
    for offset in range(0, MAX_RECORDS, PAGE_SIZE):
        query = make_query(PAGE_SIZE, offset)
        bindings, endpoint = fetch_page(query, offset)
        endpoints_used.add(endpoint)
        pages.append({"offset": offset, "returned": len(bindings), "query_sha256": hashlib.sha256(query.encode()).hexdigest()})
        for row in bindings:
            uri = row.get("item", {}).get("value", "")
            qid = uri.rsplit("/", 1)[-1]
            if not qid.startswith("Q") or qid in seen:
                continue
            seen.add(qid)
            try:
                lat, lon = float(row["lat"]["value"]), float(row["lon"]["value"])
            except (KeyError, TypeError, ValueError):
                continue
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                continue
            name = row.get("itemLabel", {}).get("value", "").strip()
            if not name or name.startswith("Q"):
                continue
            records.append({
                "qid": qid, "name": name,
                "description": row.get("description", {}).get("value"),
                "latitude": lat, "longitude": lon,
                "types": row.get("types", {}).get("value", ""),
                "source": "Wikidata", "source_url": f"https://www.wikidata.org/wiki/{qid}",
                "license": "CC0-1.0",
            })
        print(f"Page {offset // PAGE_SIZE + 1}: {len(bindings)} rows; {len(records)} named candidates so far", flush=True)
        if len(bindings) < PAGE_SIZE:
            break
        time.sleep(2)
    records.sort(key=lambda x: x["qid"])
    data = (json.dumps(records, ensure_ascii=False, sort_keys=True, indent=2) + "\n").encode()
    (OUT / "candidates.json").write_bytes(data)
    manifest = {
        "source": "Wikidata Query Service", "endpoints_used": sorted(endpoints_used),
        "retrieved_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "payload_sha256": hashlib.sha256(data).hexdigest(), "license": "CC0-1.0",
        "country": "Niger (Wikidata Q1032)", "page_size": PAGE_SIZE,
        "max_records": MAX_RECORDS, "pages": pages,
        "unique_named_coordinate_records": len(records),
        "production_database_touched": False,
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(manifest, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
