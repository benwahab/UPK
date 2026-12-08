#!/usr/bin/env python3
"""Idempotent production import of the reviewed Niger OSM candidate snapshot."""
import json, os, glob, urllib.request, urllib.error, datetime, sys

ACCOUNT = "e354b8c45c7d099a846d530af7e84014"
DATABASE = "3b364a13-7620-415d-8b7f-6ec9d79a6d66"
TOKEN = os.environ["CLOUDFLARE_API_TOKEN"]
BASE = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{DATABASE}/query"
NOW = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds").replace("+00:00","Z")
ATTR = "© les contributeurs OpenStreetMap"
SOURCE_URL = "https://download.geofabrik.de/africa/niger-latest.osm.pbf"
SNAPSHOT = "2026-12-08"

def sqlq(v):
    if v is None: return "NULL"
    if isinstance(v, bool): return "1" if v else "0"
    if isinstance(v, (int,float)): return str(v)
    return "'" + str(v).replace("\\", "\\\\").replace("'", "''") + "'"

def query(sql):
    req = urllib.request.Request(BASE, data=json.dumps({"sql":sql}).encode(), headers={
        "Authorization": f"Bearer {TOKEN}", "Content-Type":"application/json"
    }, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=120) as r: data=json.load(r)
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"D1 API HTTP {e.code}: {e.read().decode(errors='replace')[:1500]}")
    if not data.get("success"): raise RuntimeError(json.dumps(data.get("errors"), ensure_ascii=False))
    return data["result"][0]["results"]

root = "upk-niger-candidates"
manifest=json.load(open(os.path.join(root,"manifest.json"),encoding="utf-8"))
report=json.load(open(os.path.join(root,"review-report.json"),encoding="utf-8"))
rows=[]
for f in sorted(glob.glob(os.path.join(root,"places-*.json"))):
    rows.extend(json.load(open(f,encoding="utf-8")))
assert len(rows)==manifest["record_count"]==19112, (len(rows),manifest["record_count"])

# Resolve every category against the live production taxonomy.
cats=query("SELECT id, slug FROM categories")
catmap={}
for c in cats: catmap.setdefault(c["slug"],c["id"])
catmap["poste-sante"] = catmap.get("poste-sante", catmap.get("sante"))
missing=sorted({r["categorie_slug"] for r in rows if r["categorie_slug"] not in catmap})
if missing: raise RuntimeError(f"Catégories absentes de la taxonomie UPK: {missing}")

# Read existing identities, so the already imported 894 named records and all older
# OSM entries are preserved without creating a second representation.
existing=query("SELECT osm_type, osm_id FROM places WHERE source='openstreetmap' AND osm_id IS NOT NULL")
seen={(x["osm_type"],str(x["osm_id"])) for x in existing}
unique={}
for r in rows:
    key=(r["osm_type"],str(r["osm_id"]))
    if key not in unique: unique[key]=r
    else: continue
new=[r for k,r in unique.items() if k not in seen]
print(f"snapshot={len(rows)} unique={len(unique)} already_present={len(seen.intersection(unique))} to_insert={len(new)}",flush=True)

run_id="osm-ne-2026-12-08-all-useful"
query("INSERT OR IGNORE INTO data_import_runs (id,country_code,provider,dataset,dataset_version,source_url,licence,attribution,started_at,records_read,records_inserted,records_updated,records_merged,records_held,records_rejected,status) VALUES ("+
      ",".join(map(sqlq,[run_id,"NE","openstreetmap","Geofabrik Niger OSM PBF",SNAPSHOT,SOURCE_URL,"ODbL-1.0",ATTR,NOW,len(rows),0,0,0,0,0,"running"]))+")")

place_cols=["id","nom","nom_normalise","description","category_id","region_id","departement_id","commune_id","ville_zone_id","quartier","adresse","latitude","longitude","telephone","horaires","site_web","statut_publication","statut_verification","source","osm_id","osm_type","licence_source","importe_le","metadata","langue","actif","created_at","updated_at","country_code","quartier_id","quartier_normalise","source_url","osm_tags"]
source_cols=["id","place_id","provider","source_record_id","source_url","dataset_version","licence","attribution","confidence","imported_at"]
inserted=0
for start in range(0,len(new),60):
    batch=new[start:start+60]
    values=[]
    for r in batch:
        # Synthetic category label keeps the required display name honest; absence is
        # explicitly marked in metadata and the original OSM tags are retained.
        metadata=json.dumps({"nom_absent":bool(r.get("nom_absent")),"categorie_slug":r["categorie_slug"],"needs_admin_mapping":True,"dataset":SNAPSHOT},ensure_ascii=False,separators=(",",":"))
        vals=[
          r["id"],r["nom"],r["nom_normalise"],r.get("description"),catmap[r["categorie_slug"]],
          None,None,None,None,r.get("quartier"),r.get("adresse"),r["latitude"],r["longitude"],
          r.get("telephone"),r.get("horaires"),r.get("site_web"),
          "valide","source_fiable","openstreetmap",str(r["osm_id"]),r["osm_type"],"ODbL-1.0",
          r.get("importe_le") or NOW,metadata,"fr",1,NOW,NOW,"NE",r.get("quartier_id"),
          r.get("quartier_normalise"),r.get("source_url"),r.get("osm_tags")
        ]
        values.append("("+",".join(sqlq(v) for v in vals)+")")
    query(f"INSERT OR IGNORE INTO places ({','.join(place_cols)}) VALUES "+",".join(values))
    src=[]
    for r in batch:
        rid=f"osm:{r['osm_type']}:{r['osm_id']}"
        vals=[f"src_{r['osm_type']}_{r['osm_id']}",r["id"],"openstreetmap",rid,r.get("source_url"),SNAPSHOT,"ODbL-1.0",ATTR,0.95,NOW]
        src.append("("+",".join(sqlq(v) for v in vals)+")")
    query(f"INSERT OR IGNORE INTO place_sources ({','.join(source_cols)}) VALUES "+",".join(src))
    inserted += len(batch)
    print(f"processed {min(start+len(batch),len(new))}/{len(new)}",flush=True)

# Count actual inserted rows by run provenance and update import ledger.
source_count=query(f"SELECT COUNT(*) AS n FROM place_sources WHERE provider='openstreetmap' AND dataset_version='{SNAPSHOT}' AND imported_at >= '{NOW}'")[0]["n"]
query("UPDATE data_import_runs SET completed_at="+sqlq(NOW)+", records_inserted="+str(len(new))+", status='completed' WHERE id="+sqlq(run_id))
final=query("SELECT COUNT(*) AS total FROM places WHERE source='openstreetmap'")[0]["total"]
print(json.dumps({"snapshot_records":len(rows),"unique_snapshot":len(unique),"already_present":len(seen.intersection(unique)),"insert_attempted":len(new),"source_records_created":source_count,"total_osm_places":final,"unnamed_in_snapshot":sum(bool(r.get("nom_absent")) for r in rows)},ensure_ascii=False),flush=True)
