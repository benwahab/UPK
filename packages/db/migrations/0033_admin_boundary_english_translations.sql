-- Raccorde les traductions anglaises GeoNames/Wikidata existantes aux identifiants
-- COD-AB actuellement utilisés par l'API des sélecteurs d'inscription.
-- Correspondances vérifiées en lecture seule dans D1 : 8 régions + 67 départements.
-- Les libellés et leur source sont repris tels quels depuis geo_name_translations.
-- Aucune traduction nouvelle n'est inventée ; aucun nom administratif n'est modifié.
-- Les éventuelles traductions déjà présentes sur les identifiants cibles sont préservées.
-- Migration idempotente : INSERT OR IGNORE.

WITH mapping (entity_type, old_entity_id, target_code, target_level) AS (
  VALUES
    ('region', 'geo_NE_r_01', 'NE001', 'ADM1'),
    ('region', 'geo_NE_r_02', 'NE002', 'ADM1'),
    ('region', 'geo_NE_r_03', 'NE003', 'ADM1'),
    ('region', 'geo_NE_r_04', 'NE004', 'ADM1'),
    ('region', 'geo_NE_r_06', 'NE005', 'ADM1'),
    ('region', 'geo_NE_r_09', 'NE006', 'ADM1'),
    ('region', 'geo_NE_r_07', 'NE007', 'ADM1'),
    ('region', 'geo_NE_r_08', 'NE008', 'ADM1'),
    ('departement', 'geo_NE_d_11996009', 'NE001001', 'ADM2'),
    ('departement', 'geo_NE_d_8624000', 'NE001002', 'ADM2'),
    ('departement', 'geo_NE_d_2446795', 'NE001003', 'ADM2'),
    ('departement', 'geo_NE_d_11996022', 'NE001004', 'ADM2'),
    ('departement', 'geo_NE_d_11996007', 'NE001005', 'ADM2'),
    ('departement', 'geo_NE_d_8624001', 'NE001006', 'ADM2'),
    ('departement', 'geo_NE_d_11996019', 'NE002001', 'ADM2'),
    ('departement', 'geo_NE_d_2445703', 'NE002002', 'ADM2'),
    ('departement', 'geo_NE_d_11996010', 'NE002003', 'ADM2'),
    ('departement', 'geo_NE_d_2441446', 'NE002004', 'ADM2'),
    ('departement', 'geo_NE_d_11996024', 'NE002005', 'ADM2'),
    ('departement', 'geo_NE_d_2440494', 'NE002006', 'ADM2'),
    ('departement', 'geo_NE_d_11204211', 'NE003001', 'ADM2'),
    ('departement', 'geo_NE_d_11996008', 'NE003002', 'ADM2'),
    ('departement', 'geo_NE_d_2445552', 'NE003003', 'ADM2'),
    ('departement', 'geo_NE_d_2445487', 'NE003004', 'ADM2'),
    ('departement', 'geo_NE_d_11996020', 'NE003005', 'ADM2'),
    ('departement', 'geo_NE_d_2444487', 'NE003006', 'ADM2'),
    ('departement', 'geo_NE_d_2441629', 'NE003007', 'ADM2'),
    ('departement', 'geo_NE_d_11996027', 'NE003008', 'ADM2'),
    ('departement', 'geo_NE_d_8624179', 'NE004001', 'ADM2'),
    ('departement', 'geo_NE_d_11996004', 'NE004002', 'ADM2'),
    ('departement', 'geo_NE_d_2446266', 'NE004003', 'ADM2'),
    ('departement', 'geo_NE_d_11996006', 'NE004004', 'ADM2'),
    ('departement', 'geo_NE_d_8299475', 'NE004005', 'ADM2'),
    ('departement', 'geo_NE_d_8624180', 'NE004006', 'ADM2'),
    ('departement', 'geo_NE_d_2441290', 'NE004007', 'ADM2'),
    ('departement', 'geo_NE_d_2441193', 'NE004008', 'ADM2'),
    ('departement', 'geo_NE_d_2438821', 'NE004009', 'ADM2'),
    ('departement', 'geo_NE_d_8624181', 'NE005001', 'ADM2'),
    ('departement', 'geo_NE_d_11996032', 'NE005002', 'ADM2'),
    ('departement', 'geo_NE_d_2446752', 'NE005003', 'ADM2'),
    ('departement', 'geo_NE_d_2446465', 'NE005004', 'ADM2'),
    ('departement', 'geo_NE_d_2443303', 'NE005005', 'ADM2'),
    ('departement', 'geo_NE_d_2442477', 'NE005006', 'ADM2'),
    ('departement', 'geo_NE_d_2441528', 'NE005007', 'ADM2'),
    ('departement', 'geo_NE_d_11996034', 'NE005008', 'ADM2'),
    ('departement', 'geo_NE_d_2439375', 'NE005009', 'ADM2'),
    ('departement', 'geo_NE_d_11996025', 'NE005010', 'ADM2'),
    ('departement', 'geo_NE_d_2438973', 'NE005011', 'ADM2'),
    ('departement', 'geo_NE_d_11996028', 'NE005012', 'ADM2'),
    ('departement', 'geo_NE_d_11996030', 'NE005013', 'ADM2'),
    ('departement', 'geo_NE_d_11996015', 'NE006001', 'ADM2'),
    ('departement', 'geo_NE_d_11996016', 'NE006002', 'ADM2'),
    ('departement', 'geo_NE_d_11996031', 'NE006003', 'ADM2'),
    ('departement', 'geo_NE_d_11996013', 'NE006004', 'ADM2'),
    ('departement', 'geo_NE_d_11996005', 'NE006005', 'ADM2'),
    ('departement', 'geo_NE_d_2444994', 'NE006006', 'ADM2'),
    ('departement', 'geo_NE_d_11996021', 'NE006007', 'ADM2'),
    ('departement', 'geo_NE_d_8334578', 'NE006008', 'ADM2'),
    ('departement', 'geo_NE_d_2440370', 'NE006009', 'ADM2'),
    ('departement', 'geo_NE_d_2439811', 'NE006010', 'ADM2'),
    ('departement', 'geo_NE_d_8334577', 'NE006011', 'ADM2'),
    ('departement', 'geo_NE_d_8334576', 'NE006012', 'ADM2'),
    ('departement', 'geo_NE_d_11996029', 'NE006013', 'ADM2'),
    ('departement', 'geo_NE_d_11996014', 'NE007001', 'ADM2'),
    ('departement', 'geo_NE_d_11996017', 'NE007002', 'ADM2'),
    ('departement', 'geo_NE_d_11996018', 'NE007003', 'ADM2'),
    ('departement', 'geo_NE_d_2444218', 'NE007004', 'ADM2'),
    ('departement', 'geo_NE_d_2441216', 'NE007005', 'ADM2'),
    ('departement', 'geo_NE_d_11204206', 'NE007006', 'ADM2'),
    ('departement', 'geo_NE_d_10943048', 'NE007007', 'ADM2'),
    ('departement', 'geo_NE_d_11996023', 'NE007008', 'ADM2'),
    ('departement', 'geo_NE_d_2439154', 'NE007009', 'ADM2'),
    ('departement', 'geo_NE_d_11996026', 'NE007010', 'ADM2'),
    ('departement', 'geo_NE_d_11996011', 'NE007011', 'ADM2'),
    ('departement', 'geo_NE_d_2440482', 'NE008001', 'ADM2')
)
INSERT OR IGNORE INTO geo_name_translations (entity_type, entity_id, langue, nom, source)
SELECT
  mapping.entity_type,
  ab.id,
  'en',
  existing.nom,
  existing.source
FROM mapping
JOIN admin_boundaries ab
  ON ab.code = mapping.target_code
  AND ab.country_code = 'NE'
  AND ab.level = mapping.target_level
JOIN geo_name_translations existing
  ON existing.entity_type = mapping.entity_type
  AND existing.entity_id = mapping.old_entity_id
  AND existing.langue = 'en';
