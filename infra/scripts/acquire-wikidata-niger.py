#!/usr/bin/env python3
"""Acquire complete paginated Niger Wikidata coordinate candidates under CC0."""
from __future__ import annotations
import hashlib, json, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

ENDPOINTS = ["https://query.wikidata.org/sparql", "https://query-next.wikidata.org/sparql"]
API = "https://www.wikidata.org/w/api.php"
OUT = Path("wikidata-niger")
PAGE_SIZE = 1000
MAX_ROWS = 100000
ENTITY_BATCH = 50
RETRIES = 4
HEADERS = {"User-Agent": "UPK-Niger-CC0-acquisition/3.0 (https://github.com/benwahab/UPK)"}

def request_json(url: str, timeout: int = 90) -> dict:
    req = urllib.request.Request(url, headers={**HEADERS, "Accept": "application/sparql-results+json, application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return json.loads(response.read())

def fetch_page(offset: int) -> tuple[list[dict], str, str]:
    query = f"""SELECT ?item ?coord WHERE {{
      ?item wdt:P17 wd:Q1032; wdt:P625 ?coord.
    }} ORDER BY ?item LIMIT {PAGE_SIZE} OFFSET {offset}"""
    params = urllib.parse.urlencode({"query": query, "format": "json"})
    last_error = None
    for attempt in range(RETRIES):
        for endpoint in ENDPOINTS:
            try:
                payload = request_json(f"{endpoint}?{params}")
                return payload.get("results", {}).get("bindings", []), endpoint, query
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
                last_error = exc
        delay = min(45, 5 * (2 ** attempt))
        print(f"SPARQL page offset={offset} retry {attempt + 1}/{RETRIES} in {delay}s: {last_error}", flush=True)
        time.sleep(delay)
    raise RuntimeError(f"Wikidata SPARQL page failed at offset {offset}: {last_error}")

def get_coordinates() -> tuple[dict, list[str], int]:
    coordinates = {}
    queries = []
    total_rows = 0
    endpoint_used = ""
    for offset in range(0, MAX_ROWS, PAGE_SIZE):
        rows, endpoint, query = fetch_page(offset)
        endpoint_used = endpoint
        queries.append(query)
        total_rows += len(rows)
        for row in rows:
            uri = row.get("item", {}).get("value", "")
            qid = uri.rsplit("/", 1)[-1]
            coord = row.get("coord", {}).get("value", "")
            if not qid.startswith("Q") or qid in coordinates:
                continue
            try:
                inside = coord[coord.index("(") + 1:coord.rindex(")")]
                lon, lat = (float(x) for x in inside.split())
            except (ValueError, IndexError):
                continue
            if -90 <= lat <= 90 and -180 <= lon <= 180:
                coordinates[qid] = (lat, lon)
        print(f"Coordinate rows: {total_rows}; unique items: {len(coordinates)}", flush=True)
        if len(rows) < PAGE_SIZE:
            return coordinates, queries, total_rows
    raise RuntimeError(f"Safety ceiling reached ({MAX_ROWS} rows); extraction is incomplete and will not be published.")

def resolve_entities(qids: list[str]) -> dict:
    result = {}
    for start in range(0, len(qids), ENTITY_BATCH):
        batch = qids[start:start + ENTITY_BATCH]
        params = urllib.parse.urlencode({
            "action": "wbgetentities", "ids": "|".join(batch),
            "props": "labels|descriptions|claims", "languages": "fr|en",
            "format": "json",
        })
        last_error = None
        for attempt in range(RETRIES):
            try:
                payload = request_json(f"{API}?{params}", timeout=60)
                result.update(payload.get("entities", {}))
                break
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
                last_error = exc
                time.sleep(min(30, 3 * (2 ** attempt)))
        else:
            raise RuntimeError(f"Wikidata entity API failed at batch {start // ENTITY_BATCH + 1}: {last_error}")
        print(f"Resolved labels/metadata: {min(start + ENTITY_BATCH, len(qids))}/{len(qids)}", flush=True)
    return result

def best_lang(values: dict) -> str | None:
    for lang in ("fr", "en"):
        if lang in values:
            return values[lang].get("value")
    return None

def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    coordinates, queries, total_rows = get_coordinates()
    qids = sorted(coordinates)
    entities = resolve_entities(qids)
    records = []
    for qid in qids:
        entity = entities.get(qid, {})
        name = best_lang(entity.get("labels", {}))
        if not name:
            continue
        descriptions = entity.get("descriptions", {})
        claims = entity.get("claims", {})
        types = []
        for claim in claims.get("P31", []):
            value = claim.get("mainsnak", {}).get("datavalue", {}).get("value", {})
            type_id = value.get("id")
            if type_id:
                types.append(type_id)
        lat, lon = coordinates[qid]
        records.append({"qid": qid, "name": name, "description": best_lang(descriptions),
            "latitude": lat, "longitude": lon, "types": sorted(set(types)),
            "source": "Wikidata", "source_url": f"https://www.wikidata.org/wiki/{qid}",
            "license": "CC0-1.0"})
    records.sort(key=lambda item: item["qid"])
    data = (json.dumps(records, ensure_ascii=False, sort_keys=True, indent=2) + "\n").encode()
    (OUT / "candidates.json").write_bytes(data)
    manifest = {"source": "Wikidata", "coordinate_endpoint": ENDPOINTS[0],
        "retrieved_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "payload_sha256": hashlib.sha256(data).hexdigest(),
        "coordinate_query_sha256": [hashlib.sha256(q.encode()).hexdigest() for q in queries],
        "license": "CC0-1.0", "country": "Niger (Wikidata Q1032)",
        "coordinate_rows_returned": total_rows, "unique_coordinate_items": len(qids),
        "unique_named_coordinate_records": len(records), "page_size": PAGE_SIZE,
        "pages_fetched": len(queries), "entity_batch_size": ENTITY_BATCH,
        "complete": True, "production_database_touched": False}
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(manifest, ensure_ascii=False, indent=2), flush=True)

if __name__ == "__main__":
    main()
