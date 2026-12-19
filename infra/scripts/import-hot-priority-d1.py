#!/usr/bin/env python3
"""Publish distinct named HOT Niger health and school facilities to D1.

Insert-only. New places are public but unverified and enter normal moderation.
"""
from __future__ import annotations
import argparse, csv, datetime as dt, json, math, os, re, unicodedata, urllib.error, urllib.request
from pathlib import Path

ACCOUNT = "e354b8c45c7d099a846d530af7e84014"
DATABASE = "3b364a13-7620-415d-8b7f-6ec9d79a6d66"
API = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{DATABASE}/query"
VERSION = "2026-12-01"
ATTRIBUTION = "© OpenStreetMap contributors"
LICENSE = "ODbL-1.0"
RUN_ID = "49969811889"
LAYER_URLS = {
    "health_facilities": "https://production-raw-data-api.s3.amazonaws.com/ISO3/NER/health_facilities/hotosm_ner_health_facilities_osm_geojson.zip",
    "education_facilities": "https://production-raw-data-api.s3.amazonaws.com/ISO3/NER/education_facilities/hotosm_ner_education_facilities_osm_geojson.zip",
}
MANUAL_HOLD = {
    "node/10115972089": "co-localisé à 1,2 m avec way/1104976471 ; doublon probable",
    "way/1104976471": "co-localisé à 1,2 m avec node/10115972089 ; doublon probable",
    "node/6969114777": "Cité Fayçal : identité d'établissement ambiguë avec node/6966368511",
    "node/6966368511": "Cité Fayçal : identité d'établissement ambiguë avec node/6969114777",
    "node/11030095342": "Jardin d'enfants avec healthcare=nurse : catégorie contradictoire",
    "way/613783779": "laboratoire interne de l'hôpital de Magaria, pas un établissement autonome établi",
    "way/235437339": "Salle Chinoise : bâtiment interne, pas un établissement scolaire autonome",
    "way/300680052": "Escola Mista : même nom qu'un polygone voisin à 49 m ; doublon possible",
    "way/300680050": "Escola Mista : même nom qu'un polygone voisin à 49 m ; doublon possible",
}

def sqlq(v):
    if v is None: return "NULL"
    if isinstance(v, (int, float)): return str(v)
    return "'" + str(v).replace("'", "''") + "'"

def norm(s):
    s = unicodedata.normalize("NFKD", s.strip().lower())
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", s)).strip()

def centroid(geometry):
    points = []
    def walk(value):
        if isinstance(value, list) and value and isinstance(value[0], (int, float)):
            points.append(value[:2])
        elif isinstance(value, list):
            for child in value: walk(child)
    walk(geometry.get("coordinates"))
    if not points: return None
    return (sum(p[1] for p in points) / len(points), sum(p[0] for p in points) / len(points))

def distance_m(a, b):
    lat1, lon1 = a; lat2, lon2 = b
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dlat, dlon = math.radians(lat2-lat1), math.radians(lon2-lon1)
    h = math.sin(dlat/2)**2 + math.cos(p1)*math.cos(p2)*math.sin(dlon/2)**2
    return 6371000 * 2 * math.asin(math.sqrt(h))

def d1(sql, token):
    req = urllib.request.Request(API, data=json.dumps({"sql": sql}).encode(), headers={
        "Authorization": f"Bearer {token}", "Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=120) as response: body = json.load(response)
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"D1 HTTP {exc.code}: {exc.read().decode(errors='replace')[:2000]}")
    if not body.get("success"):
        raise RuntimeError(json.dumps(body.get("errors"), ensure_ascii=False))
    return body["result"][0]

def read_candidates(root):
    output = {}
    for layer in ("health_facilities", "education_facilities"):
        geo = root / "hot-ner-data" / layer / "extracted" / f"{layer}.geojson"
        audit = root / "hot-ner-audit" / layer / "hot-matches-upk-candidates.csv"
        features = json.loads(geo.read_text(encoding="utf-8"))["features"]
        with audit.open(encoding="utf-8", newline="") as f:
            matched = {r["osm_identity"] for r in csv.DictReader(f)}
        unmatched = [f for f in features if f["properties"].get("id", "").replace("/", ":") not in matched]
        selected = []
        for feature in unmatched:
            p = feature["properties"]; osm = p.get("id", "")
            if not osm or not p.get("name") or osm in MANUAL_HOLD: continue
            if layer == "health_facilities":
                category_slug = {
                    "birthing_centre": "maternite",
                    "laboratory": "laboratoire-analyses",
                    "centre_de_santé_integré": "centre-sante-integre",
                }.get(p.get("healthcare"), "sante")
            else:
                if p.get("building") not in ("school", "college", "kindergarten"): continue
                category_slug = "centre-formation" if "formation professionnelle" in norm(p["name"]) else "ecole"
            xy = centroid(feature.get("geometry") or {})
            if not xy or not (-90 <= xy[0] <= 90 and -180 <= xy[1] <= 180): continue
            osm_type, osm_id = osm.split("/", 1)
            tags = {k: p.get(k) for k in ("amenity", "healthcare", "building", "operator_type", "source") if p.get(k) is not None}
            selected.append({
                "osm": osm, "osm_type": osm_type, "osm_id": osm_id,
                "name": p["name"].strip(), "normalised": norm(p["name"]),
                "category_slug": category_slug, "lat": xy[0], "lon": xy[1],
                "tags": tags, "source_properties": p,
                "geometry_type": (feature.get("geometry") or {}).get("type"),
                "admin": {k: p.get(k) for k in ("adm1_pcode","adm1_name","adm2_pcode","adm2_name","adm3_pcode","adm3_name") if p.get(k)},
                "layer": layer,
            })
        output[layer] = {"read": len(unmatched), "features": selected}
    return output

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--artifact-dir", default="hot-artifact")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--offline-preview", action="store_true")
    args = ap.parse_args()
    groups = read_candidates(Path(args.artifact_dir))
    counts = {k: {"unmatched_read": v["read"], "named_candidates": len(v["features"])} for k,v in groups.items()}
    if args.offline_preview:
        print(json.dumps({"mode":"offline-preview","counts":counts,"manual_holds":MANUAL_HOLD},ensure_ascii=False,indent=2))
        return
    token = os.environ.get("CLOUDFLARE_API_TOKEN")
    if not token: raise SystemExit("CLOUDFLARE_API_TOKEN missing")
    categories = {r["slug"]:r["id"] for r in d1("SELECT slug,id FROM categories",token)["results"]}
    candidates = []
    for layer, group in groups.items():
        for item in group["features"]:
            item["category_id"] = categories.get(item["category_slug"])
            if not item["category_id"]: item["hold_reason"] = "catégorie UPK absente de la taxonomie"
            candidates.append(item)
    values = []
    for c in candidates:
        pid = f"hot_osm_{c['osm_type']}_{c['osm_id']}"
        values.append("(" + ",".join(map(sqlq,[pid,c["osm_type"],c["osm_id"],c["category_id"],c["lat"],c["lon"]])) + ")")
    preflight = {}
    if values:
        sql = ("WITH c(id,osm_type,osm_id,category_id,lat,lon) AS (VALUES "+",".join(values)+") "
               "SELECT c.id AS candidate_id,p.id AS place_id,p.osm_type,p.osm_id,p.category_id,p.latitude,p.longitude "
               "FROM c JOIN places p ON (p.osm_type=c.osm_type AND p.osm_id=c.osm_id) OR p.id=c.id "
               "OR (p.country_code='NE' AND p.category_id=c.category_id AND abs(p.latitude-c.lat)<=0.00025 AND abs(p.longitude-c.lon)<=0.00025)")
        for row in d1(sql,token)["results"]: preflight.setdefault(row["candidate_id"],[]).append(row)
    for i,a in enumerate(candidates):
        for b in candidates[i+1:]:
            if a["category_id"] and a["category_id"]==b["category_id"] and distance_m((a["lat"],a["lon"]),(b["lat"],b["lon"]))<20:
                a["hold_reason"]="doublon spatial probable avec "+b["osm"]
                b["hold_reason"]="doublon spatial probable avec "+a["osm"]
    ready, held, already = [], [], []
    for c in candidates:
        if c.get("hold_reason"): held.append(c); continue
        pid=f"hot_osm_{c['osm_type']}_{c['osm_id']}"
        rows=preflight.get(pid,[])
        exact=[r for r in rows if r.get("osm_type")==c["osm_type"] and str(r.get("osm_id"))==c["osm_id"]]
        if exact: already.append(c); continue
        if any(r.get("place_id")==pid for r in rows):
            c["hold_reason"]="collision d'identifiant interne"; held.append(c); continue
        near=[r for r in rows if r.get("latitude") is not None and distance_m((c["lat"],c["lon"]),(r["latitude"],r["longitude"]))<20]
        if near:
            c["hold_reason"]="lieu UPK de même catégorie à moins de 20 m: "+", ".join(r["place_id"] for r in near)
            held.append(c); continue
        ready.append(c)
    if ready:
        nv=",".join("("+",".join(map(sqlq,[c["normalised"],c["lat"],c["lon"]]))+")" for c in ready)
        rows=d1("WITH c(n,lat,lon) AS (VALUES "+nv+") SELECT c.n,p.id,p.nom,p.latitude,p.longitude FROM c JOIN places p ON p.country_code='NE' AND abs(p.latitude-c.lat)<=0.001 AND abs(p.longitude-c.lon)<=0.001",token)["results"]
        by_name={c["normalised"]:c for c in ready}
        for r in rows:
            c=by_name.get(norm(r["nom"] or ""))
            if c and distance_m((c["lat"],c["lon"]),(r["latitude"],r["longitude"]))<100:
                c["hold_reason"]="même nom normalisé à moins de 100 m: "+r["id"]
        kept=[]
        for c in ready:
            if c.get("hold_reason"): held.append(c)
            else: kept.append(c)
        ready=kept
    now=dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00","Z")
    report={"dataset_version":VERSION,"source_workflow_run":RUN_ID,"counts":counts,
            "ready":len(ready),"already_present":len(already),
            "held":sum(v["read"] for v in groups.values())-len(ready)-len(already),
            "manual_hold_reasons":{**MANUAL_HOLD,**{c["osm"]:c.get("hold_reason") for c in held}},
            "inserted":0,"verified_readback":0,"mode":"apply" if args.apply else "dry-run"}
    print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)
    if not args.apply: return
    if not ready:
        report["status"]="no_new_records"
        Path("hot-import-report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
        return
    for layer,group in groups.items():
        layer_ready=[c for c in ready if c["layer"]==layer]
        if not layer_ready: continue
        run_id=f"hot_{layer}_2026_12_01"; source_url=LAYER_URLS[layer]
        layer_already=sum(1 for c in already if c["layer"]==layer)
        layer_held=max(0,group["read"]-len(layer_ready)-layer_already)
        d1("INSERT OR IGNORE INTO data_import_runs (id,country_code,provider,dataset,dataset_version,source_url,licence,attribution,started_at,completed_at,records_read,records_inserted,records_updated,records_merged,records_held,records_rejected,status) VALUES ("+
           ",".join(map(sqlq,[run_id,"NE","HOT / OpenStreetMap",f"Niger {layer} unmatched named venues",VERSION,source_url,LICENSE,ATTRIBUTION,now,None,group["read"],len(layer_ready),0,0,layer_held,0,"running"]))+")",token)
        place_rows=[]; source_rows=[]
        cols=["id","nom","nom_normalise","description","category_id","region_id","departement_id","commune_id","ville_zone_id","quartier","adresse","latitude","longitude","telephone","telephone_normalise","whatsapp","horaires","site_web","statut_publication","statut_verification","owner_id","source","osm_id","osm_type","licence_source","importe_le","metadata","contact_email","gps_precision_m","motif_refus","modere_par","modere_le","langue","country_code","quartier_id","quartier_normalise","source_url","osm_tags","arrondissement_id","localite_administrative_id","actif","created_at","updated_at"]
        for c in layer_ready:
            pid=f"hot_osm_{c['osm_type']}_{c['osm_id']}"
            object_url=f"https://www.openstreetmap.org/{c['osm_type']}/{c['osm_id']}"
            tags=json.dumps(c["tags"],ensure_ascii=False,separators=(",",":"))
            meta=json.dumps({"hot":{"layer":layer,"dataset_version":VERSION,"source_url":source_url,"licence":LICENSE,"attribution":ATTRIBUTION,"geometry_type":c["geometry_type"],"administrative_names":c["admin"],"osm_tags":c["tags"],"source_properties":c["source_properties"],"verification":"a_verifier"}},ensure_ascii=False,separators=(",",":"))
            vals=[pid,c["name"],c["normalised"],None,c["category_id"],None,None,None,None,None,None,c["lat"],c["lon"],None,None,None,None,None,"valide","a_verifier",None,"openstreetmap",c["osm_id"],c["osm_type"],LICENSE,now,meta,None,None,None,None,None,"fr","NE",None,None,object_url,tags,None,None,1,now,now]
            place_rows.append("("+",".join(map(sqlq,vals))+")")
            source_record=f"{VERSION}:{layer}:{c['osm_type']}/{c['osm_id']}"
            source_rows.append("("+",".join(map(sqlq,[f"hot_source_{c['osm_type']}_{c['osm_id']}",pid,"HOT / OpenStreetMap",source_record,source_url,VERSION,None,LICENSE,ATTRIBUTION,None,now]))+")")
        d1("INSERT OR IGNORE INTO places ("+",".join(cols)+") VALUES "+",".join(place_rows),token)
        d1("INSERT OR IGNORE INTO place_sources (id,place_id,provider,source_record_id,source_url,dataset_version,source_updated_at,licence,attribution,confidence,imported_at) VALUES "+",".join(source_rows),token)
        d1("UPDATE data_import_runs SET completed_at="+sqlq(now)+",status='published' WHERE id="+sqlq(run_id),token)
        report["inserted"]+=len(layer_ready)
    ids=[f"hot_osm_{c['osm_type']}_{c['osm_id']}" for c in ready]
    for start in range(0,len(ids),40):
        batch=ids[start:start+40]
        sql="SELECT p.id,p.statut_publication,p.statut_verification,p.actif,s.id AS source_id FROM places p LEFT JOIN place_sources s ON s.place_id=p.id WHERE p.id IN ("+",".join(map(sqlq,batch))+")"
        rows=d1(sql,token)["results"]
        report["verified_readback"]+=sum(1 for r in rows if r["statut_publication"]=="valide" and r["statut_verification"]=="a_verifier" and r["actif"]==1 and r["source_id"])
    report["status"]="published_and_verified" if report["verified_readback"]==report["inserted"] else "readback_mismatch"
    Path("hot-import-report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"status":report["status"],"inserted":report["inserted"],"readback":report["verified_readback"],"held":report["held"]},ensure_ascii=False),flush=True)
    if report["status"]!="published_and_verified": raise SystemExit("D1 read-after-write verification failed")

if __name__=="__main__": main()
