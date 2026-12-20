#!/usr/bin/env python3
"""Import only HOT Niger candidates reconciled against production D1; publish immediately."""
import datetime, json, math, os, pathlib, urllib.request, urllib.error
from collections import Counter

ACCOUNT="e354b8c45c7d099a846d530af7e84014"
DB="3b364a13-7620-415d-8b7f-6ec9d79a6d66"
BASE=f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{DB}/query"
ROOT=pathlib.Path("hot-ner-production-audit")
OUT=ROOT/"import-report.json"
ATTR="© les contributeurs OpenStreetMap"
VERSION="2026-12-01T00:00:00Z"
ALIASES={}

def q(v):
    if v is None: return "NULL"
    if isinstance(v,bool): return "1" if v else "0"
    if isinstance(v,(int,float)): return str(v)
    return "'"+str(v).replace("\\","\\\\").replace("'","''")+"'"

def norm(s):
    import unicodedata,re
    s=unicodedata.normalize("NFKD",str(s or "").lower())
    s="".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+"," ",s).strip()

def distance(a,b):
    p=math.pi/180
    la1,lo1=a; la2,lo2=b
    x=(lo2-lo1)*p*math.cos((la1+la2)*p/2); y=(la2-la1)*p
    return 6371000*math.sqrt(x*x+y*y)

def main():
    token=os.environ["CLOUDFLARE_API_TOKEN"]
    def query(sql):
        req=urllib.request.Request(BASE,data=json.dumps({"sql":sql}).encode(),headers={"Authorization":f"Bearer {token}","Content-Type":"application/json"},method="POST")
        try:
            with urllib.request.urlopen(req,timeout=120) as response: d=json.load(response)
        except urllib.error.HTTPError as exc:
            detail=exc.read().decode(errors="replace")
            raise RuntimeError(f"D1 HTTP {exc.code}: {detail[:4000]}") from exc
        if not d.get("success") or not d.get("result") or not d["result"][0].get("success",True):
            raise RuntimeError(json.dumps(d,ensure_ascii=False)[:2500])
        return d["result"][0]
    candidates=json.loads((ROOT/"ready-to-insert.json").read_text(encoding="utf-8"))
    if len(candidates)!=187: raise RuntimeError(f"Unexpected candidate count: {len(candidates)}")
    cats={x["slug"]:x["id"] for x in query("SELECT id,slug FROM categories")["results"]}
    existing=[]; offset=0
    while True:
        rows=query(f"SELECT id,nom_normalise,latitude,longitude,osm_type,osm_id FROM places ORDER BY id LIMIT 1000 OFFSET {offset}")["results"]
        existing.extend(rows)
        if len(rows)<1000: break
        offset+=1000
    by_osm={(str(x.get("osm_type")),str(x.get("osm_id"))):x for x in existing if x.get("osm_type") and x.get("osm_id")}
    by_name={}
    for x in existing:
        n=norm(x.get("nom_normalise"))
        if n: by_name.setdefault(n,[]).append(x)
    ready=[]; excluded=Counter()
    for r in candidates:
        tags=json.loads(r["osm_tags"])
        if tags.get("adm0_name")!="Niger" or r.get("pays")!="NE":
            excluded["not_confirmed_niger"]+=1; continue
        if not r.get("nom") or not r.get("nom_normalise") or r.get("nom_absent"):
            excluded["unnamed"]+=1; continue
        if r.get("osm_type") not in ("node","way","relation") or not str(r.get("osm_id","")).isdigit():
            excluded["invalid_osm_identity"]+=1; continue
        if r["categorie_slug_upk"] not in cats:
            excluded["category_missing_in_d1"]+=1; continue
        if not (11.0<=float(r["latitude"])<=24.0 and -1.0<=float(r["longitude"])<=17.0):
            excluded["outside_niger_bounds"]+=1; continue
        key=(r["osm_type"],str(r["osm_id"]))
        if key in by_osm:
            excluded["exact_osm_duplicate_since_audit"]+=1; continue
        if any(x["id"]==("hot_"+r["osm_type"]+"_"+str(r["osm_id"])) for x in existing):
            raise RuntimeError("Internal ID collision: "+r["osm_type"]+"/"+str(r["osm_id"]))
        duplicate=False
        n=norm(r["nom_normalise"])
        for old in by_name.get(n,[]):
            try: d=distance((float(r["latitude"]),float(r["longitude"])),(float(old["latitude"]),float(old["longitude"])))
            except (TypeError,ValueError): continue
            if d<=30:
                duplicate=True; break
        if duplicate:
            excluded["same_name_within_30m_since_audit"]+=1; continue
        ready.append(r)
    # Guard against candidate-to-candidate same-name proximity before any write.
    for i,a in enumerate(ready):
        for b in ready[i+1:]:
            if norm(a["nom_normalise"])==norm(b["nom_normalise"]) and distance((a["latitude"],a["longitude"]),(b["latitude"],b["longitude"]))<=30:
                raise RuntimeError("Candidate-to-candidate same-name duplicate: "+a["id"]+" / "+b["id"])
    now=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds").replace("+00:00","Z")
    place_cols=["id","nom","nom_normalise","description","category_id","region_id","departement_id","commune_id","ville_zone_id","quartier","adresse","latitude","longitude","telephone","horaires","site_web","statut_publication","statut_verification","source","osm_id","osm_type","licence_source","importe_le","metadata","langue","actif","created_at","updated_at","country_code","quartier_id","quartier_normalise","source_url","osm_tags"]
    source_cols=["id","place_id","provider","source_record_id","source_url","dataset_version","source_updated_at","licence","attribution","confidence","imported_at"]
    inserted=source_inserted=0
    for start in range(0,len(ready),20):
        batch=ready[start:start+20]; pvals=[]; svals=[]
        for r in batch:
            pid="hot_"+r["osm_type"]+"_"+str(r["osm_id"])
            sid="hot_"+r["osm_type"]+"_"+str(r["osm_id"])
            metadata={"provider":"HOT","layer":r["layer_hot"],"dataset_version":VERSION,"original_category_slug":r["categorie_slug"],"category_slug_upk":r["categorie_slug_upk"],"osm_tags":json.loads(r["osm_tags"]),"import_status":"published_unverified","moderation_note":"Publié dès import; vérification terrain à effectuer."}
            vals=[pid,r["nom"],r["nom_normalise"],r.get("description"),cats[r["categorie_slug_upk"]],None,None,None,None,r.get("quartier"),r.get("adresse"),r["latitude"],r["longitude"],r.get("telephone"),r.get("horaires"),r.get("site_web"),"valide","a_verifier","hot",str(r["osm_id"]),r["osm_type"],"ODbL-1.0",VERSION,json.dumps(metadata,ensure_ascii=False,separators=(",",":")),"fr",1,now,now,"NE",r.get("quartier_id"),r.get("quartier_normalise"),r["source_url"],r["osm_tags"]]
            pvals.append("("+",".join(q(v) for v in vals)+")")
            svals.append("("+",".join(q(v) for v in [sid,pid,"hot","osm:"+r["osm_type"]+":"+str(r["osm_id"]),r["source_url"],VERSION,None,"ODbL-1.0",ATTR,0.95,now])+")")
        pr=query(f"INSERT OR IGNORE INTO places ({','.join(place_cols)}) VALUES "+",".join(pvals))
        inserted+=pr.get("meta",{}).get("changes",0)
        sr=query(f"INSERT OR IGNORE INTO place_sources ({','.join(source_cols)}) VALUES "+",".join(svals))
        source_inserted+=sr.get("meta",{}).get("changes",0)
    ids=["hot_"+r["osm_type"]+"_"+str(r["osm_id"]) for r in ready]
    verified=source_verified=0
    for start in range(0,len(ids),40):
        batch=ids[start:start+40]; ins=",".join(q(x) for x in batch)
        verified+=len(query(f"SELECT id FROM places WHERE id IN ({ins}) AND statut_publication='valide' AND statut_verification='a_verifier' AND source='hot' AND actif=1")["results"])
        source_verified+=len(query(f"SELECT place_id FROM place_sources WHERE provider='hot' AND place_id IN ({ins})")["results"])
    report={"dataset_version":VERSION,"candidates_from_audit":len(candidates),"eligible_after_live_recheck":len(ready),"excluded_live_recheck":dict(excluded),"places_inserted":inserted,"source_links_inserted":source_inserted,"places_read_after_write_verified":verified,"source_links_read_after_write_verified":source_verified,"publication_status":"valide","verification_status":"a_verifier","license":"ODbL-1.0","attribution":ATTR,"writes_performed":True,"category_counts":dict(Counter(r["categorie_slug_upk"] for r in ready))}
    OUT.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False,indent=2))
    if verified!=len(ready) or source_verified!=len(ready): raise RuntimeError("Read-after-write verification mismatch")
if __name__=="__main__": main()
