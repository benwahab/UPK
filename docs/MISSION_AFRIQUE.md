# Mission Afrique — contrat produit et technique

**Statut :** adopté le 21 novembre 2026  
**Remplace :** le périmètre « Sahel uniquement » du `CAHIER_DES_CHARGES.md` pour les évolutions à venir.  
**Principe :** aucune fonctionnalité n'est déclarée disponible dans un pays tant que les règles de ce document ne sont pas satisfaites.

## 0. État de mise en œuvre au 2026-12-01

Les quatre pays de la vague 1 disposent désormais de leurs limites
administratives officielles. Le Bénin reste le pays le plus complet :

- `admin_boundaries` : 1 575 limites (ADM0 4, ADM1 57, ADM2 351, ADM3 1 163),
  couvrant BJ, NE, ML et BF ;
- `localites_administratives` : 5 291 localités IGN au Bénin ;
- `villes_zones` BJ : 77 ; `communes` BJ : 77 ; `arrondissements` BJ : 546 ;
- `places` BJ : 13 244 fiches OpenStreetMap, toutes rattachées à une ville et
  à un arrondissement, 1 671 avec téléphone normalisé, 13 244 avec une ligne
  `place_sources` ;
- sources : COD-AB HDX produits par l'IGNN (Niger), l'IGM (Mali) et l'IGB
  (Burkina Faso), sous CC BY-IGO ; IGN Bénin (Licence Ouverte 2.0) pour
  l'administratif béninois ; OpenStreetMap (ODbL 1.0) pour les POI. Les
  référentiels administratifs ne créent pas de commerces.

La contribution vérifie désormais le pays par point-in-polygon avant de
résoudre la ville. La hiérarchie ADM1–ADM3 est conservée dans
`places.metadata.admin` et affichée en modération ; une position hors du pays
sélectionné est refusée.

Scripts reproductibles : `infra/scripts/import-admin-boundaries.py`,
`infra/scripts/import-benin-ign.py` et `infra/scripts/import-benin-osm.py`.
Les imports sont idempotents et découpés en fichiers SQL pour
`wrangler d1 execute`.

## 1. Vision

UPK devient une plateforme africaine de découverte de lieux : trouver le bon lieu, au bon endroit, dans la bonne langue, avec une information dont la provenance est vérifiable.

La plateforme doit rester utilisable sur un Android d'entrée de gamme, avec 2 Go de RAM et une connexion 3G. Le texte, la proximité et la rapidité priment sur les effets visuels.

## 2. Règles non négociables

1. **Un pays, un contexte.** Une recherche ne doit jamais traverser une frontière sans action explicite de l'utilisateur.
2. **La position ne suffit pas.** Le pays, la ville et l'unité administrative sont résolus par les limites officielles, pas par le nom le plus proche.
3. **Aucune donnée inventée.** Un champ absent reste NULL. Une source absente n'est pas remplacée par une supposition.
4. **La provenance est obligatoire.** Chaque lieu conserve ses fournisseurs, identifiants, versions, licences et dates d'import.
5. **Rien n'est publié sans validation.** Une fiche importée automatiquement reste `source_fiable` ou `a_verifier` ; elle n'est jamais `verifie` sans preuve.
6. **Le visiteur n'a pas de compte.** Chercher, consulter, appeler et proposer un lieu restent possibles sans inscription.
7. **Trois langues minimum.** Français, anglais, arabe avec RTL. Les noms locaux et les translittérations sont conservés, pas écrasés.
8. **L'IA ne remplace pas la base.** Un assistant peut comprendre une demande, mais il ne fabrique jamais un lieu, un horaire, un téléphone ou une distance.
9. **Cloudflare uniquement.** Workers, D1, R2, KV, Queues, Workers AI et Vectorize si nécessaire. Aucun Supabase, aucun service non validé.
10. **Une seule production.** Pas de staging distant. Les tests se font en local, puis sur la production selon une procédure contrôlée.

## 3. Déploiement géographique

### Vague 1 — Sahel et Bénin

- Niger (NE)
- Mali (ML)
- Burkina Faso (BF)
- Bénin (BJ)

Le Bénin est la première extension : le référentiel IGN est chargé dans les tables administratives et ne doit pas être mélangé aux commerces, qui restent dans `places`.

### Vague 2 — Afrique de l'Ouest

Sénégal, Côte d'Ivoire, Ghana, Togo, Guinée, Sierra Leone, Liberia, Gambie, Cap-Vert, Mauritanie, Guinée-Bissau.

### Vague 3 — Afrique centrale, de l'Est, du Nord et australe

Les pays sont ajoutés par lots, avec la même procédure : limites officielles, référentiel administratif, source POI, rapport qualité, import contrôlé.

Aucun pays n'est ajouté uniquement parce qu'une bbox OSM ou Overture contient des points. Le pays doit être prouvé par une géométrie officielle ou un identifiant de source officiel.

## 4. Modèle de données cible

Le socle actuel (`countries`, `regions`, `departements`, `communes`, `villes_zones`, `quartiers`, `places`) est conservé. Il est complété par :

- `admin_boundaries` : polygones officiels par pays et niveau administratif, avec source, licence, version et géométrie ;
- `arrondissements` et `localites_administratives` : référentiel détaillé, déjà prévu pour le Bénin ;
- `place_sources` : une ligne par fournisseur et identifiant source, jamais une licence globale ;
- `data_import_runs` : un journal par lot, avec volumes lus, ajoutés, mis à jour, fusionnés, retenus et rejetés ;
- `place_aliases` : noms alternatifs, translittérations et langues ;
- `search_documents` ou une table FTS enrichie : nom, alias, catégorie, ville, pays et vocabulaire local.

`places.country_code` est obligatoire pour toute fiche publiée. Une fiche sans pays résolu reste invisible.

État au 2026-12-01 : `place_aliases` est alimenté depuis les tags OSM (`name:fr`, `name:en`, `name:ar`, `alt_name`, `official_name`, `old_name`, `short_name`, `loc_name`, `int_name`). L'extraction ignore les alias de moins de trois caractères et les doublons du nom canonique. `backfill-place-aliases.py` rejoue l'extraction depuis `places.osm_tags`.

## 5. Recherche

### 5.1 Résolution géographique

Pour une position GPS :

1. trouver le pays par point-in-polygon officiel ;
2. trouver la région, la commune et l'arrondissement par point-in-polygon ;
3. trouver la ville/zone la plus proche dans ce pays ;
4. ne jamais utiliser un résultat d'un autre pays pour « compléter » la page.

Pour une requête textuelle :

1. résoudre le pays si l'URL ou la session le fournit ;
2. chercher un alias exact dans ce pays ; un alias exact est traité comme un nom ;
3. résoudre la ville ou le quartier dans ce pays ;
4. en cas d'homonyme, demander une désambiguïsation au lieu de choisir la plus grande population.

Les alias complètent les suggestions par préfixe. La recherche tente le préfixe puis la sous-chaîne d'alias uniquement quand elle n'a aucun résultat. Un filtre pays ou catégorie s'applique aussi aux alias.

### 5.2 Rayon et pagination

- Une recherche « près de moi » utilise un rayon explicite ou un rayon par défaut borné.
- Le rayon par défaut est **25 km**.
- Le rayon maximum demandé par l'utilisateur est **100 km**.
- Aucune expansion automatique au-delà du rayon demandé.
- Si aucun résultat n'existe dans le rayon, l'interface l'indique et propose d'élargir explicitement.
- La pagination est en keyset, pas en offset profond.
- Le total exact n'est pas obligatoire ; un total approximatif est acceptable s'il est annoncé.

### 5.3 Index

Les index doivent couvrir au minimum :

- `(country_code, statut_publication, actif)`
- `(country_code, ville_zone_id, category_id, statut_publication, actif)`
- `(country_code, quartier_id, category_id, statut_publication, actif)`
- `(country_code, nom_normalise)`
- `place_aliases(alias_normalise)` pour le préfixe d'alias ;
- un index géographique par pays ou par tuile.

## 6. Données et qualité

### 6.1 Hiérarchie des sources

1. référentiel officiel national (limites, localités, identifiants) ;
2. OpenStreetMap pour les POI ;
3. Overture Maps en complément ;
4. autres sources ouvertes après revue de licence.

### 6.2 Règles d'import

- contrôle du pays et de l'emprise avant insertion ;
- contrôle des coordonnées WGS84 ;
- contrôle des identifiants et des doublons ;
- conservation de la licence par fournisseur ;
- rapport qualité reproductible ;
- import idempotent ;
- aucun lot publié si un contrôle bloquant échoue.

### 6.3 Déduplication

La déduplication ne repose jamais sur le seul nom. Elle utilise, dans l'ordre :

1. identifiant stable (OSM, GERS, identifiant officiel) ;
2. même fournisseur et même identifiant source ;
3. nom normalisé + coordonnées + catégorie + téléphone/site ;
4. revue humaine pour les cas ambigus.

Une fusion doit être traçable et réversible.

### 6.4 Téléphones

Le préfixe dépend du pays du lieu, jamais d'une valeur par défaut globale. Un numéro dont le pays est inconnu reste non normalisé et signalé.

## 7. Assistant et IA

L'assistant a deux couches :

1. **compréhension** : langue, intention, lieu, catégorie, contraintes ;
2. **outils** : recherche, fiche, proximité, itinéraire, horaires, téléphone.

L'IA peut utiliser Workers AI et Vectorize. Elle ne peut pas :

- inventer un lieu ou un attribut ;
- exécuter du SQL libre ;
- publier une fiche ;
- contourner les permissions ;
- répondre à une demande hors du périmètre « lieux et services locaux » sans le dire.

Toute réponse factuelle doit être adossée à une ligne de la base ou à un outil. En cas de doute, l'assistant propose une recherche et affiche les résultats au lieu d'affirmer.

Les demandes hors sujet reçoivent un refus poli et une proposition de recherche de lieu.

## 8. Performance et exploitation

- Budget de recherche : p95 < 400 ms côté serveur pour une requête courante.
- Cache edge/KV pour les suggestions et les recherches fréquentes.
- Rate limiting sur `search`, `suggest`, `contributions`, `reports` et `account-applications`.
- Sitemap index découpé par pays/ville ; aucun sitemap unique de plus de 50 000 URLs.
- Sauvegarde D1 avant toute migration ou import.
- Migration obligatoire avant déploiement du code qui en dépend.
- Un seul Worker de production.

## 9. Critères d'acceptation de la première vague

- un lieu à Niamey ne peut pas apparaître dans une recherche « près de moi » à Bamako ;
- une recherche « pharmacie » depuis Agadez ne renvoie pas Zinder ou Tahoua sans action explicite ;
- un lieu béninois importé n'apparaît pas dans une recherche nigérienne ;
- un numéro malien est normalisé avec +223, un numéro burkinabè avec +226, un numéro béninois avec +229 ;
- une fiche sans pays résolu n'est pas publiée ;
- les tests d'isolation pays, de rayon et de téléphone passent en CI ;
- les migrations 0005, 0006 et 0007 sont appliquées avant le déploiement du code correspondant.

## 10. Hors périmètre immédiat

- paiement ;
- réservation ;
- chat généraliste ;
- application iOS native ;
- import de données sans licence vérifiée ;
- publication automatique d'un lot Overture non revu.

## 11. Lot prioritaire d'extension demandé

Le prochain lot de préparation porte sur les sept pays suivants :

- Algérie (DZ)
- Libye (LY)
- Tchad (TD)
- Nigeria (NG)
- Togo (TG)
- Sénégal (SN)
- Côte d'Ivoire (CI)

Ce lot est un périmètre de préparation prioritaire ; il ne modifie pas à lui seul le classement général des vagues du catalogue.

État de départ dans `packages/domain/src/countries.ts` : les sept pays existent déjà au catalogue et restent `planned`. Aucun ne doit être activé avant la validation de ses limites administratives, de ses identifiants, de sa hiérarchie, de sa couverture et de sa licence.

Ordre obligatoire avant tout import :

1. retrouver le jeu de données officiel ou COD-AB le plus récent pour chaque pays ;
2. vérifier la ressource exacte, sa date/version, son producteur, sa licence et son attribution ;
3. contrôler les niveaux ADM réellement fournis et leur complétude (ne jamais assimiler un niveau partiel à une couverture nationale) ;
4. valider les codes, noms, relations parent-enfant, géométries et emprises ;
5. produire un rapport qualité et des empreintes SHA-256 ;
6. préparer les SQL D1 idempotents et les faire relire avant toute exécution.

Les références HDX/COD-AB sont des pistes de recherche, pas une validation automatique. Les ressources, licences et versions doivent être relues dans les métadonnées au moment de la préparation. Une ressource candidate ne doit jamais être téléchargée/importée ou considérée comme officielle sur la seule base de son identifiant de dataset.

Cette préparation ne déclenche ni import dans D1, ni activation d'un pays, ni modification de POI, ni déploiement Cloudflare.