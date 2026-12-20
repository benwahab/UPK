#!/usr/bin/env python3
"""Read-only HOT Niger candidate reconciliation against production D1."""
import importlib.util,json,math,os,pathlib,urllib.request
from collections import Counter
ROOT=pathlib.Path("hot-ner-data"); OUT=pathlib.Path("hot-ner-production-audit"); OUT.mkdir(exist_ok=True)
ACCOUNT="e354b8c45c7d099a846d530af7e84014"; DB="3b364a13-7620-415d-8b7f-6ec9d79a6d66"; TOKEN=os.environ["CLOUDFLARE_API_TOKEN"]
BASE=f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{DB}/query"
spec=importlib.util.spec_from_file_location("osm_converter","infra/scripts/convert-osm-geojson-to-upk.py")
mod=importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
ALIASES={"poste-sante":"sante"}
LAYERS=["points_of_interest","health_facilities","education_facilities","financial_services","cultural_places","airports"]
def query(sql):
 req=urllib.request.Request(BASE,data=json.dumps({"sql":sql}).encode(),headers={"Authorization":f"Bearer {TOKEN}","Content-Type":"application/json"},method="POST")
 with urllib.request.urlopen(req,timeout=90) as r: payload=json.load(r)
 if not payload.get("success") or not payload.get("result") or not payload["result"][0].get("success",True): raise RuntimeError(json.dumps(payload,ensure_ascii=False)[:3000])
 return payload["result"][0].get("results",[])
def norm(s): return mod.normalize(str(s or ""))
def dist(a,b):
 lat1,lon1=a; lat2,lon2=b; p=math.pi/180
 x=(lon2-lon1)*p*math.cos((lat1+lat2)*p/2); y=(lat2-lat1)*p
 return 6371000*math.sqrt(x*x+y*y)
cats={r["slug"]:r["id"] for r in query("SELECT id,slug FROM categories")}
production=[]; offset=0; limit=1000
while True:
 batch=query(f"SELECT id,nom_normalise,latitude,longitude,osm_type,osm_id FROM places ORDER BY id LIMIT {limit} OFFSET {offset}")
 production.extend(batch)
 if len(batch)<limit: break
 offset+=limit
by_osm={(str(r["osm_type"]),str(r["osm_id"])):r for r in production if r.get("osm_type") and r.get("osm_id")}
by_name={}
for r in production:
 n=norm(r.get("nom_normalise"))
 if n: by_name.setdefault(n,[]).append(r)
candidates={}; excluded={}; layer_counts={}
for layer in LAYERS:
 path=ROOT/layer/"extracted"/f"{layer}.geojson"
 data=json.loads(path.read_text(encoding="utf-8")); layer_counts[layer]=len(data.get("features",[]))
 for feature in data.get("features",[]):
  props=feature.get("properties") or {}; rawid=str(props.get("id") or "")
  if "/" not in rawid: excluded["missing_osm_identity"]=excluded.get("missing_osm_identity",0)+1; continue
  typ,oid=rawid.split("/",1)
  if typ not in ("node","way","relation") or not oid.isdigit(): excluded["invalid_osm_identity"]=excluded.get("invalid_osm_identity",0)+1; continue
  tags={k:v for k,v in props.items() if v not in (None,"")}
  if tags.get("name_fr"): tags["name:fr"]=tags["name_fr"]
  if tags.get("name_latin") and not tags.get("name"): tags["name"]=tags["name_latin"]
  if tags.get("name") is None and tags.get("name_en"): tags["name"]=tags["name_en"]
  category=mod.category_for(tags)
  if not category: excluded["unmapped_category"]=excluded.get("unmapped_category",0)+1; continue
  name=tags.get("name:fr") or tags.get("name") or tags.get("official_name")
  if not name or not str(name).strip(): excluded["unnamed"]=excluded.get("unnamed",0)+1; continue
  resolved=ALIASES.get(category,category)
  if resolved not in cats: excluded["category_not_in_upk"]=excluded.get("category_not_in_upk",0)+1; continue
  f2={"type":"Feature","properties":{"type":typ,"id":oid,"tags":tags},"geometry":feature.get("geometry")}
  record,reason=mod.make_record(f2,"2026-12-01")
  if reason: excluded[reason]=excluded.get(reason,0)+1; continue
  key=(typ,oid); record["categorie_slug_upk"]=resolved; record["layer_hot"]=layer
  old=candidates.get(key)
  if old is None or len(record.get("osm_tags",""))>len(old.get("osm_tags","")): candidates[key]=record
ready=[]; exact=[]; near=[]
for key,row in candidates.items():
 if key in by_osm: exact.append(row); continue
 n=norm(row["nom"]); match=None
 for old in by_name.get(n,[]):
  try: d=dist((float(row["latitude"]),float(row["longitude"])),(float(old["latitude"]),float(old["longitude"])))
  except (TypeError,ValueError): continue
  if d<=30: match=(old,round(d,1)); break
 if match: row["duplicate_existing_place_id"]=match[0]["id"]; row["duplicate_distance_m"]=match[1]; near.append(row)
 else: ready.append(row)
summary={"dataset_version":"2026-12-01T00:00:00Z","license":"ODbL-1.0","layers_read":layer_counts,"production_places_read":len(production),"production_osm_identities":len(by_osm),"candidate_unique_osm_identities":len(candidates),"already_in_production_exact_osm_identity":len(exact),"confirmed_near_duplicates_same_normalized_name_within_30m":len(near),"ready_to_insert":len(ready),"excluded_by_reason":excluded,"category_counts_ready":dict(Counter(r["categorie_slug_upk"] for r in ready)),"read_only":True,"writes_performed":0,"comparison":"exact OSM type+ID; then same normalized name within 30m"}
for name,rows in [("ready-to-insert.json",ready),("exact-osm-duplicates.json",exact),("near-duplicates.json",near)]:
 (OUT/name).write_text(json.dumps(rows,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
(OUT/"summary.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2)+"\n")
print(json.dumps(summary,ensure_ascii=False,indent=2))
