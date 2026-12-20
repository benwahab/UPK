#!/usr/bin/env python3
"""Import eligible Wikidata Niger POIs into UPK D1, with strict duplicate checks."""
import argparse, datetime, json, math, os, re, unicodedata, urllib.request, urllib.error
from pathlib import Path

ACCOUNT="e354b8c45c7d099a846d530af7e84014"
DATABASE="3b364a13-7620-415d-8b7f-6ec9d79a6d66"
API=f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{DATABASE}/query"
SOURCE="https://www.wikidata.org"
VERSION="2026-12-20"
ATTR="Wikidata contributors; structured data released under CC0 1.0"
BATCH=20

# Explicit classes mapped to categories already present in UPK.
TYPE_CATEGORY={
 "Q16917":"cat-hopital", "Q27686":"cat-hotel", "Q3914":"cat-ecole",
 "Q3918":"cat-universite", "Q32815":"cat_lieu-culte",
 "Q11707":"cat_restaurant", "Q132510":"cat_marche", "Q330284":"cat_marche",
 "Q483110":"cat-sport", "Q1154710":"cat-sport",
 "Q1248784":"cat_transport", "Q1774898":"cat-clinique",
 "Q569500":"cat-centre-sante-integre", "Q98968256":"cat-clinique",
 "Q134726180":"cat-centre-sante-integre", "Q13107184":"cat_pharmacie",
 "Q30559504":"cat-service-public", "Q327333":"cat-service-public",
 "Q277845":"cat-ecole", "Q1935049":"cat-ecole",
 "Q7075":"cat-services-professionnels", "Q1021645":"cat-commerce",
 "Q2128165":"cat_marche", "Q37654":"cat_marche",
 "Q2085381":"cat-service-public", "Q17456916":"cat-service-public",
 "Q4375976":"cat-service-public", "Q31855":"cat-maternite",
}
# Natural/cultural destination classes; settlement/admin/natural generic types are intentionally absent.
TOURISM_TYPES={"Q23397","Q8502","Q46831","Q75520","Q839954","Q107425","Q37654"}
WATER_TYPES={"Q43483","Q3177968"}

def norm(s):
 s=unicodedata.normalize("NFKD",s or "").encode("ascii","ignore").decode().lower()
 return re.sub(r"[^a-z0-9]+"," ",s).strip()

def dist_m(a,b,c,d):
 p=math.radians((a+c)/2)
 return 111320*math.sqrt((a-c)**2+(math.cos(p)*(b-d))**2)

def sqlq(v):
 if v is None:return "NULL"
 if isinstance(v,(int,float)):return str(v)
 return "'"+str(v).replace("'","''")+"'"

def request(sql, token):
 req=urllib.request.Request(API,data=json.dumps({"sql":sql}).encode(),headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"},method="POST")
 try:
  with urllib.request.urlopen(req,timeout=120) as r: data=json.load(r)
 except urllib.error.HTTPError as e: raise RuntimeError(f"D1 HTTP {e.code}: {e.read().decode(errors='replace')[:1200]}")
 if not data.get("success"): raise RuntimeError(json.dumps(data.get("errors"),ensure_ascii=False))
 return data["result"][0]

def d1_all(sql,token):
 out=[]; offset=0
 while True:
  rows=request(sql+f" LIMIT 1000 OFFSET {offset}",token).get("results",[])
  out.extend(rows)
  if len(rows)<1000: return out
  offset+=1000

def choose_category(r):
 types=set(r.get("types") or [])
 for t in sorted(types):
  if t in TYPE_CATEGORY:return TYPE_CATEGORY[t]
 if types & TOURISM_TYPES:return "cat_tourisme"
 if types & WATER_TYPES:return "cat-point-eau"
 d=norm(r.get("description") or "")
 if any(k in d for k in ("hotel","auberge")):return "cat-hotel"
 if any(k in d for k in ("hospital","hopital","hôpital")):return "cat-hopital"
 if any(k in d for k in ("clinic","clinique","health centre","centre de sante","centre de santé")):return "cat-clinique"
 if any(k in d for k in ("school","ecole","école","college","lycee","lycée")):return "cat-ecole"
 if any(k in d for k in ("university","universite","université")):return "cat-universite"
 if any(k in d for k in ("mosque","mosquee","mosquée")):return "cat_lieu-culte"
 if any(k in d for k in ("market","marche","marché")):return "cat_marche"
 if any(k in d for k in ("restaurant",)):return "cat_restaurant"
 if any(k in d for k in ("government office","government building","administration")):return "cat-service-public"
 return None

def main():
 ap=argparse.ArgumentParser()
 ap.add_argument("--apply",action="store_true")
 ap.add_argument("--source-dir",default="wikidata-niger")
 args=ap.parse_args()
 token=os.environ.get("CLOUDFLARE_API_TOKEN")
 if not token: raise SystemExit("CLOUDFLARE_API_TOKEN absent")
 root=Path(args.source_dir)
 manifest=json.loads((root/"manifest.json").read_text())
 records=json.loads((root/"candidates.json").read_text())
 if manifest.get("complete") is not True or manifest.get("license")!="CC0-1.0" or len(records)!=manifest.get("unique_named_coordinate_records"):
  raise SystemExit("Snapshot Wikidata incomplet ou manifest incohérente")
 categories={x["slug"]:x["id"] for x in request("SELECT id,slug FROM categories",token)["results"]}
 places=d1_all("SELECT id,nom_normalise,latitude,longitude FROM places WHERE actif=1",token)
 sources=d1_all("SELECT provider,source_record_id FROM place_sources WHERE provider='wikidata'",token)
 existing_qids={x["source_record_id"] for x in sources}
 candidates=[]; excluded={"non_poi_or_unmapped":0,"outside_or_invalid":0,"obvious_non_niger":0}
 for r in records:
  if not (-90<=r["latitude"]<=90 and -180<=r["longitude"]<=180):
   excluded["outside_or_invalid"]+=1; continue
  desc=(r.get("description") or "").lower()
  if "nigeria" in desc and "niger" not in desc:
   excluded["obvious_non_niger"]+=1; continue
  cat=choose_category(r)
  if not cat or cat not in categories:
   excluded["non_poi_or_unmapped"]+=1; continue
  if r["qid"] in existing_qids: continue
  candidates.append((r,cat))
 # Confirm duplicates by same normalized name within 150m; identical coordinates only if names also match.
 ready=[]; duplicates=[]
 for r,cat in candidates:
  n=norm(r["name"])
  match=None
  for p in places:
   if p.get("nom_normalise")==n and dist_m(r["latitude"],r["longitude"],p["latitude"],p["longitude"])<=150:
    match=p; break
  if match: duplicates.append({"qid":r["qid"],"name":r["name"],"existing_place_id":match["id"]})
  else: ready.append((r,cat))
 report={"mode":"apply" if args.apply else "dry-run","source_records":len(records),"complete":manifest["complete"],
  "eligible_candidates":len(candidates),"confirmed_duplicates":len(duplicates),"ready_to_insert":len(ready),
  "excluded":excluded,"production_writes_enabled":args.apply,"writes_performed":0}
 print(json.dumps(report,ensure_ascii=False),flush=True)
 if not args.apply:return
 now=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds").replace("+00:00","Z")
 inserted=links=0
 place_cols=["id","nom","nom_normalise","description","category_id","latitude","longitude","statut_publication","statut_verification","source","licence_source","importe_le","metadata","langue","actif","created_at","updated_at","country_code","source_url"]
 src_cols=["id","place_id","provider","source_record_id","source_url","dataset_version","licence","attribution","confidence","imported_at"]
 for start in range(0,len(ready),BATCH):
  batch=ready[start:start+BATCH]
  values=[]; src=[]
  for r,cat in batch:
   pid="wikidata_"+r["qid"].lower()
   meta=json.dumps({"wikidata_qid":r["qid"],"wikidata_types":r.get("types",[]),"description_source":r.get("description"),"dataset_version":VERSION,"license":"CC0-1.0","import_status":"published_unverified"},ensure_ascii=False,separators=(",",":"))
   vals=[pid,r["name"],norm(r["name"]),r.get("description"),categories[cat],r["latitude"],r["longitude"],"valide","a_verifier","wikidata","CC0-1.0",now,meta,"fr",1,now,now,"NE",r["source_url"]]
   values.append("("+",".join(sqlq(v) for v in vals)+")")
   sid="src_wikidata_"+r["qid"].lower()
   sv=[sid,pid,"wikidata",r["qid"],r["source_url"],VERSION,"CC0-1.0",ATTR,0.9,now]
   src.append("SELECT "+",".join(sqlq(v) for v in sv)+" WHERE EXISTS (SELECT 1 FROM places WHERE id="+sqlq(pid)+")")
  res=request("INSERT OR IGNORE INTO places ("+",".join(place_cols)+") VALUES "+",".join(values),token)
  inserted+=res.get("meta",{}).get("changes",0)
  sr=request("INSERT OR IGNORE INTO place_sources ("+",".join(src_cols)+") "+" UNION ALL ".join(src),token)
  links+=sr.get("meta",{}).get("changes",0)
  print(f"Inserted batch {min(start+BATCH,len(ready))}/{len(ready)}",flush=True)
 # Read-after-write verification
 verified=request("SELECT COUNT(*) AS n FROM places WHERE source='wikidata' AND statut_publication='valide' AND actif=1",token)["results"][0]["n"]
 linked=request("SELECT COUNT(*) AS n FROM place_sources WHERE provider='wikidata'",token)["results"][0]["n"]
 print(json.dumps({"places_inserted_this_run":inserted,"source_links_created_this_run":links,"total_active_published_wikidata_places":verified,"total_wikidata_source_links":linked,"read_after_write":True},ensure_ascii=False),flush=True)

if __name__=="__main__":main()
