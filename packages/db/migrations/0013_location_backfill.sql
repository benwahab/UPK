PRAGMA foreign_keys = ON;

-- Rattachement des fiches importées avant le résolveur de ville (rayon 150 km).
UPDATE places SET ville_zone_id = 'osm_city_node_473698984' WHERE id = 'osm_node_5058899621' AND ville_zone_id IS NULL;
UPDATE places SET ville_zone_id = 'osm_city_node_277930250' WHERE id = 'osm_node_5056488721' AND ville_zone_id IS NULL;
UPDATE places SET ville_zone_id = 'osm_city_node_277930250' WHERE id = 'osm_node_5056488723' AND ville_zone_id IS NULL;
UPDATE places SET ville_zone_id = 'geo_NE_v_2447938' WHERE id = 'osm_node_5131394822' AND ville_zone_id IS NULL;
UPDATE places SET ville_zone_id = 'osm_city_node_7123445546' WHERE id = 'osm_way_1570677160' AND ville_zone_id IS NULL;
