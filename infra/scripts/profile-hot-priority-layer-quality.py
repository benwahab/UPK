#!/usr/bin/env python3
"""Create read-only qualitative profiles of HOT Niger layers and exact matches."""
from __future__ import annotations
import argparse, collections, csv, json
from pathlib import Path
from typing import Any

LAYERS=("populated_places","health_facilities","education_facilities","financial_services","airports","cultural_places","points_of_interest")
TAG_FIELDS={
 "populated_places":("place","landuse"),
 "health_facilities":("amenity","healthcare"),
 "education_facilities":("amenity","building"),
 "financial_services":("amenity",),
 "airports":("aeroway","amenity"),
 "cultural_places":("historic","amenity","tourism"),
 "points_of_interest":("amenity","shop","tourism","man_made"),
}
def load_features(path:Path)->list[dict[str,Any]]:
 payload=json.loads(path.read_text(encoding="utf-8"))
 if payload.get("type")!="FeatureCollection" or not isinstance(payload.get("features"),list): raise ValueError(f"Invalid GeoJSON FeatureCollection: {path}")
 return payload["features"]
def counts(values:collections.Counter)->dict[str,int]:
 return {str(k if k is not None else "(absent)"):v for k,v in sorted(values.items(),key=lambda x:(str(x[0] is None),str(x[0])))}
def main()->None:
 parser=argparse.ArgumentParser();parser.add_argument("--data-dir",type=Path,default=Path("hot-ner-data"));parser.add_argument("--audit-dir",type=Path,default=Path("hot-ner-audit"));parser.add_argument("--out",type=Path,default=Path("hot-ner-audit/quality-profile.json"));args=parser.parse_args()
 report={"scope":"read-only qualitative QA; no enrichment or database access","layers":[],"policy":"Exact OSM identity matches are candidates for review, never automatic merges."}
 for layer in LAYERS:
  features=load_features(args.data_dir/layer/"extracted"/f"{layer}.geojson")
  geometry=collections.Counter();named=0;tag_counts={field:collections.Counter() for field in TAG_FIELDS[layer]};identity_seen=set();properties_by_identity={};missing=0;duplicates=0
  for feature in features:
   props=feature.get("properties") or {};geometry[(feature.get("geometry") or {}).get("type","(absent)")]+=1
   named+=bool(props.get("name") or props.get("name_fr") or props.get("name_en"))
   for field in TAG_FIELDS[layer]:tag_counts[field][props.get(field)]+=1
   osm_id=props.get("id")
   if not isinstance(osm_id,str) or "/" not in osm_id:missing+=1
   elif osm_id in identity_seen:duplicates+=1
   else:identity_seen.add(osm_id);properties_by_identity[osm_id]=props
  with (args.audit_dir/layer/"hot-matches-upk-candidates.csv").open(encoding="utf-8",newline="") as handle:matches=list(csv.DictReader(handle))
  matched_categories=collections.Counter(row.get("upk_category") or "(absent)" for row in matches);matched_ids={row.get("osm_identity","").replace(":","/",1) for row in matches}
  unmatched=[f for f in features if (f.get("properties") or {}).get("id") not in matched_ids]
  unmatched_geometry=collections.Counter((f.get("geometry") or {}).get("type","(absent)") for f in unmatched)
  unmatched_named=sum(bool((f.get("properties") or {}).get("name") or (f.get("properties") or {}).get("name_fr") or (f.get("properties") or {}).get("name_en")) for f in unmatched)
  unmatched_tags={field:collections.Counter((f.get("properties") or {}).get(field) for f in unmatched) for field in TAG_FIELDS[layer]}
  flags=[]
  for row in matches:
   osm=row.get("osm_identity","").replace(":","/",1);props=properties_by_identity.get(osm,{});category=row.get("upk_category");amenity=props.get("amenity")
   if layer=="health_facilities" and category=="administration" and props.get("healthcare")=="blood_donation":flags.append({"osm_identity":row["osm_identity"],"reason":"blood_donation is not an administration facility"})
   elif layer=="financial_services" and category=="hotel" and amenity=="money_transfer":flags.append({"osm_identity":row["osm_identity"],"reason":"money_transfer is not a hotel"})
   elif layer=="education_facilities" and amenity=="library":flags.append({"osm_identity":row["osm_identity"],"reason":"library needs a dedicated category decision"})
   elif layer=="populated_places":flags.append({"osm_identity":row["osm_identity"],"reason":"settlement export is not a validated facility classification"})
  item={"layer":layer,"features":len(features),"named_features":named,"geometry_types":counts(geometry),"tag_value_counts":{field:counts(counter) for field,counter in tag_counts.items()},"osm_identity_missing":missing,"duplicate_osm_identity":duplicates,"exact_upk_matches":len(matches),"matched_upk_categories":dict(matched_categories),"hot_features_without_upk_candidate_match":{"count":len(unmatched),"named_features":unmatched_named,"geometry_types":counts(unmatched_geometry),"tag_value_counts":{field:counts(counter) for field,counter in unmatched_tags.items()}},"manual_review_flags":flags,"manual_review_flag_count":len(flags)}
  if layer=="populated_places":
   item["qualification"]={"meaning":"Mixed export containing place-tagged features and residential landuse polygons; not a clean settlement-only layer.","decision":"Do not import as settlement records until a documented filter and INS administrative crosswalk are validated."}
  report["layers"].append(item)
 args.out.parent.mkdir(parents=True,exist_ok=True);args.out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
 print(json.dumps({"status":"success","layers_profiled":len(report["layers"]),"manual_review_flags":sum(x["manual_review_flag_count"] for x in report["layers"]),"output":str(args.out)},ensure_ascii=False,indent=2))
if __name__=="__main__":main()
