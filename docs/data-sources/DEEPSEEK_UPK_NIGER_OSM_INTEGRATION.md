# UPK Niger — dossier complet de reprise DeepSeek (OSM, catalogue des lieux et intégration)

**Dépôt :** `benwahab/UPK`  
**Branche :** `main` uniquement  
**Document de référence :** 17 décembre 2026  
**Périmètre :** UPK au Niger (`NE`) et intégration du snapshot national OpenStreetMap du 8 décembre 2026.

> Ce dossier est le point d'entrée de DeepSeek. Il décrit les décisions métier, l'architecture utile, le jeu de données complet, les fichiers exacts qui contiennent les 19 112 lieux, les règles d'import et l'état réellement vérifié. Les fichiers JSON référencés ci-dessous constituent les données détaillées : ne pas remplacer leurs coordonnées, tags, identifiants ou provenance par une liste reconstruite à partir de ce résumé.

---

## 1. Mission confiée à DeepSeek

Reprendre le travail d'intégration du catalogue OSM Niger dans UPK, auditer le code et les données existantes, corriger uniquement les défauts prouvés, puis préparer et exécuter l'import de production selon les autorisations déjà données par le propriétaire.

Objectifs :
1. exploiter l'intégralité du snapshot Niger de **19 112 lieux candidats** ;
2. préserver l'identité OSM et toutes les informations sources disponibles ;
3. rendre chaque nouvelle fiche OSM immédiatement publique à l'import, tout en la laissant explicitement non vérifiée ;
4. conserver les fiches dans la file de modération jusqu'à vérification ;
5. ne jamais écraser une fiche existante ni fusionner sur la seule base du nom ou de la proximité ;
6. vérifier les écritures en relisant réellement D1 après import.

**Important :** le propriétaire a autorisé la publication immédiate de tous les candidats admissibles lors de l'import. Il ne faut pas réintroduire une attente de validation avant publication. La publication et la vérification sont deux états indépendants.

## 2. Gouvernance et règles de travail

- Dépôt unique : `benwahab/UPK`.
- Branche unique : `main`. Ne créer aucune branche, PR ou tag.
- Ne pas utiliser Lovable ni Supabase.
- Ne pas créer de staging : l'environnement distant de référence est la production UPK.
- Ne pas faire de reset, push forcé, rebase ou amendement d'un commit publié.
- Ne pas changer les règles métier sans demande explicite.
- Ne pas supprimer des lieux ou données sources pour « nettoyer » le catalogue.
- Les migrations D1 déjà appliquées ne sont pas modifiées ; toute évolution de schéma éventuelle doit être additive.
- Ne jamais afficher, copier ou enregistrer de secret, token ou mot de passe dans Git.
- Ne pas annoncer un déploiement ou un import terminé sans preuve du run correspondant et contrôle post-écriture en production.
- En cas de doute sur un rapprochement, garder l'objet en attente de décision plutôt que d'inventer une information.

## 3. Référentiel géographique et périmètre

UPK est réservé au Niger pour le catalogue actif actuel :
- code pays : `NE` ;
- nom : Niger ;
- le snapshot OSM fourni ici couvre le Niger uniquement.

Attention aux notes historiques du dépôt : certaines sections anciennes de `AGENTS.md` mentionnent encore des pays activés lors de vagues antérieures. Pour le périmètre opérationnel actuel, respecter la décision plus récente du propriétaire et le document `docs/AI_HANDOFF.md` : Niger uniquement. Ne pas réactiver ML, BF, BJ ni importer leurs jeux de données dans cette opération.

Les identifiants administratifs (région, département, commune, ville/zone, quartier) ne doivent jamais être inventés. Le snapshot porte volontairement des champs administratifs nuls et `needs_admin_mapping=true` lorsque le rattachement doit encore être résolu.

## 4. Source et inventaire complet des 19 112 lieux

### Source

- Fournisseur : Geofabrik, extrait OpenStreetMap Niger.
- Instantané : **2026-12-08**.
- URL source : https://download.geofabrik.de/africa/niger-latest.osm.pbf
- Licence : **ODbL-1.0**.
- Attribution à conserver : **© les contributeurs OpenStreetMap**.
- Nombre annoncé par le manifeste : **19 112** enregistrements.
- Découpage : 28 fichiers JSON, 700 enregistrements par fichier sauf le dernier (212).
- Taille logique totale : 27 × 700 + 212 = 19 112.

### Manifeste et rapport

- Manifeste avec les nombres et empreintes SHA-256 : [upk-niger-candidates/manifest.json](../../upk-niger-candidates/manifest.json)
- Rapport de revue et statistiques : [upk-niger-candidates/review-report.json](../../upk-niger-candidates/review-report.json)

### Les 28 fichiers contenant toutes les fiches

Les chemins sont relatifs à la racine du dépôt. Tous sont sur `main`.

| Fichier | Nombre de lieux |
|---|---:|
| [places-01.json](../../upk-niger-candidates/places-01.json) | 700 |
| [places-02.json](../../upk-niger-candidates/places-02.json) | 700 |
| [places-03.json](../../upk-niger-candidates/places-03.json) | 700 |
| [places-04.json](../../upk-niger-candidates/places-04.json) | 700 |
| [places-05.json](../../upk-niger-candidates/places-05.json) | 700 |
| [places-06.json](../../upk-niger-candidates/places-06.json) | 700 |
| [places-07.json](../../upk-niger-candidates/places-07.json) | 700 |
| [places-08.json](../../upk-niger-candidates/places-08.json) | 700 |
| [places-09.json](../../upk-niger-candidates/places-09.json) | 700 |
| [places-10.json](../../upk-niger-candidates/places-10.json) | 700 |
| [places-11.json](../../upk-niger-candidates/places-11.json) | 700 |
| [places-12.json](../../upk-niger-candidates/places-12.json) | 700 |
| [places-13.json](../../upk-niger-candidates/places-13.json) | 700 |
| [places-14.json](../../upk-niger-candidates/places-14.json) | 700 |
| [places-15.json](../../upk-niger-candidates/places-15.json) | 700 |
| [places-16.json](../../upk-niger-candidates/places-16.json) | 700 |
| [places-17.json](../../upk-niger-candidates/places-17.json) | 700 |
| [places-18.json](../../upk-niger-candidates/places-18.json) | 700 |
| [places-19.json](../../upk-niger-candidates/places-19.json) | 700 |
| [places-20.json](../../upk-niger-candidates/places-20.json) | 700 |
| [places-21.json](../../upk-niger-candidates/places-21.json) | 700 |
| [places-22.json](../../upk-niger-candidates/places-22.json) | 700 |
| [places-23.json](../../upk-niger-candidates/places-23.json) | 700 |
| [places-24.json](../../upk-niger-candidates/places-24.json) | 700 |
| [places-25.json](../../upk-niger-candidates/places-25.json) | 700 |
| [places-26.json](../../upk-niger-candidates/places-26.json) | 700 |
| [places-27.json](../../upk-niger-candidates/places-27.json) | 700 |
| [places-28.json](../../upk-niger-candidates/places-28.json) | 212 |
| **Total** | **19 112** |

**Instruction d'exploitation :** DeepSeek doit lire les 28 fichiers, pas seulement `places-01.json`, et vérifier leur nombre total contre `manifest.json`. Les empreintes SHA-256 du manifeste servent à détecter toute altération. Ne pas considérer le tableau de ce document comme un substitut aux données JSON : les 28 JSON contiennent les fiches intégrales, y compris les coordonnées et les tags OSM.

## 5. Statistiques de couverture du jeu de données

Le rapport `review-report.json` indique :
- objets/features GeoJSON lus dans le PBF : **3 582 740** ;
- candidats retenus : **19 112** ;
- objets OSM dupliqués écartés au cours de la préparation : **5 192** ;
- objets ignorés car catégorie non mappée : **3 558 334** ;
- objets sans identité OSM exploitable : **102**.

Les 5 192 doublons mentionnés ici sont des objets du pool source éliminés pendant la préparation du snapshot. Ils ne doivent pas être soustraits une deuxième fois des 19 112 candidats et ne doivent pas être présentés comme des doublons internes aux 19 112 fiches.

### Répartition par catégorie UPK

| Catégorie | Nombre |
|---|---:|
| administration | 776 |
| banque | 210 |
| commerce | 1 974 |
| distributeur | 49 |
| ecole | 2 813 |
| garage | 143 |
| hotel | 251 |
| lieu-culte | 1 387 |
| loisirs | 755 |
| marche | 432 |
| ong-association | 323 |
| parking | 235 |
| patrimoine | 4 445 |
| pharmacie | 189 |
| point-eau | 2 737 |
| poste-sante | 80 |
| restaurant | 293 |
| sante | 475 |
| services-professionnels | 256 |
| station-service | 495 |
| toilettes | 302 |
| tourisme | 137 |
| transfert-argent | 150 |
| transport | 205 |
| **Total** | **19 112** |

Le rapport donne également un inventaire de tags fréquents non mappés. Exemples : `natural=tree`, `natural=water`, `natural=wetland`, `natural=wood`, `natural=bare_rock`, `natural=scrub`, `natural=sand`, `leisure=pitch`, `sport=soccer`, `amenity=grave_yard`, `healthcare=yes`, `office=insurance`, `amenity=community_centre`, `natural=spring`, `tourism=artwork`. Ne pas ajouter ces catégories au catalogue UPK automatiquement : les analyser séparément et n'étendre la taxonomie qu'avec accord explicite.

## 6. Structure des enregistrements JSON

Les objets du snapshot comprennent notamment les champs suivants (certains peuvent être nuls) :

- identité interne candidate : `id` ;
- nom : `nom`, `nom_normalise`, `nom_absent` ;
- catégorie : `categorie_slug` ;
- GPS : `latitude`, `longitude` ;
- identité OSM : `osm_id`, `osm_type` ;
- pays : `country` (`niger`) et `pays` (`NE`) ;
- rattachement administratif : `region_id`, `departement_id`, `commune_id`, `ville_zone_id`, `quartier_id`, `quartier`, `quartier_normalise` ;
- coordonnées d'adresse et de contact : `adresse`, `telephone`, `site_web`, `horaires`, `description` ;
- source : `source_url`, `osm_tags`, `importe_le`, `source`, `licence_source` ;
- langue et état : `langue`, `actif`, `statut_publication`, `statut_verification` ;
- contrôle de géographie : `gps_precision_m`, `needs_admin_mapping`.

Les JSON bruts sont le snapshot source et peuvent encore contenir `statut_publication='en_attente'`. L'importeur de production doit appliquer la décision actuelle au moment de l'insertion : `statut_publication='valide'` et `statut_verification='a_verifier'`. Ne pas modifier silencieusement les fichiers source pour confondre snapshot et état de publication en base.

### Lieux sans nom

- Conserver `nom_absent=true`.
- Ne pas inventer un nom officiel.
- Utiliser, si l'interface l'exige, un libellé générique explicite construit à l'affichage (ex. « Commerce sans nom »), sans écrire ce libellé comme un nom officiel OSM.
- Ne pas fabriquer de `nom_normalise` qui ferait passer un libellé générique pour un nom réel.
- Conserver l'identifiant, la catégorie, les coordonnées, les tags et la provenance.

## 7. Catégories et mapping

- Résoudre les catégories par le `slug` réellement présent dans la table `categories`, jamais par un ID codé en dur.
- Mapping spécifique déjà documenté : `poste-sante` vers la catégorie existante `sante`, tout en conservant le slug OSM original dans les métadonnées.
- Ne pas inventer de nouveaux slugs.
- Si une catégorie attendue est absente de la base, ne pas la créer implicitement : signaler le problème et isoler les fiches concernées.
- Ne pas confondre les catégories « sante » et « poste-sante » dans les statistiques source.

## 8. Règles impératives de publication et de modération

Pour toute nouvelle fiche OSM effectivement insérée :
- `statut_publication = 'valide'` ;
- `statut_verification = 'a_verifier'` ;
- `source = 'openstreetmap'` ;
- `actif = 1`.

La fiche doit être consultable publiquement après insertion, sous réserve des filtres normaux de pays, GPS, catégorie et activité. L'interface doit afficher clairement qu'elle est **publiée mais non vérifiée**. Ne jamais laisser entendre qu'elle a été vérifiée par UPK.

La file de modération doit inclure les lieux OSM dont la publication est déjà `valide` mais la vérification reste `a_verifier`. Après approbation, conserver `statut_publication='valide'` et passer la vérification à `verifie`. Après rejet, dépublier et désactiver sans supprimer : `statut_publication='refuse'`, `actif=0`, motif conservé et audit préservé.

Ne pas changer le workflow des contributions citoyennes pour appliquer cette règle OSM. Les soumissions utilisateur gardent leur processus normal.

## 9. Déduplication, préservation et champs inconnus

- Clé d'identité source : couple exact `(osm_type, osm_id)`.
- Idempotence : une identité OSM déjà importée ne doit pas être insérée une deuxième fois.
- Ne jamais fusionner sur le seul nom, le nom normalisé, la distance ou la proximité.
- Une collision de nom peut correspondre à deux lieux différents.
- Une proximité spatiale est un signal à examiner, pas une preuve automatique de doublon.
- Ne jamais écraser une fiche créée manuellement ou déjà enrichie.
- Ne jamais supprimer les objets sources ni les fiches existantes.
- Les champs inconnus restent `NULL` ; ne pas déduire arbitrairement téléphone, horaires, adresse, quartier, commune, nom ou catégorie.
- Préserver les tags OSM bruts, l'URL OSM, l'ID et le type OSM, la licence, l'attribution, la date du snapshot et les métadonnées.
- Enregistrer la provenance dans `place_sources` de manière idempotente.
- Enregistrer le bilan réel de l'exécution dans `data_import_runs`.

## 10. Importeur et infrastructure existants

Importeur de production :
- [infra/scripts/import-niger-osm-production.py](../../infra/scripts/import-niger-osm-production.py)

Il :
- lit le manifeste et les 28 fichiers `places-*.json` ;
- vérifie le total attendu de 19 112 lignes ;
- déduplique strictement par identité OSM ;
- contrôle les coordonnées, les désignations, les catégories et les métadonnées source ;
- lit les catégories existantes dans D1 ;
- ignore les identités OSM déjà présentes ;
- évite les collisions d'identifiants internes ;
- écrit dans `places`, `place_sources` et `data_import_runs` ;
- utilise le run ID `osm-ne-2026-12-08-published-unverified`.

Le script nécessite `--apply` et `CLOUDFLARE_API_TOKEN` pour écrire. Sans `--apply`, il effectue seulement le précontrôle local et n'écrit rien. Ne jamais mettre le token dans le dépôt, dans les logs ou dans ce document.

### Références Cloudflare de production

- Compte : `e354b8c45c7d099a846d530af7e84014`
- Base D1 : `upk`
- ID D1 : `3b364a13-7620-415d-8b7f-6ec9d79a6d66`
- Worker de production : `upk`
- Site : https://universpk.com

Ne pas demander au propriétaire de reconnecter les services. Réutiliser les connexions existantes et vérifier les capacités disponibles. D1 Studio est en lecture seule ; les écritures doivent passer par une voie d'exécution autorisée (workflow GitHub ou endpoint D1 Cloudflare avec autorisation adéquate).

## 11. État exact connu de l'import

Dernier workflow d'import connu :
- Run GitHub Actions : `50050861565`.
- Job : `preflight-and-import`.
- Validation du snapshot : succès.
- Précontrôle sans écriture de production : succès.
- Étape « Publish imported OSM places immediately as unverified » : **skipped**.
- Conclusion du workflow : succès, mais ce succès ne signifie pas que les lieux ont été écrits en production.

Dernière CI connue :
- Run `50050861658` : job `quality` terminé avec succès.
- Lint, typecheck, tests, build et E2E : succès sur ce run.

**Conclusion à respecter :** au moment de la rédaction, il n'existe pas de preuve post-écriture que les 19 112 lieux sont présents dans D1. Ne pas annoncer l'import comme terminé. Après une véritable exécution, relire D1 et comparer les nombres réels : lignes insérées, identités déjà présentes, fiches retenues, provenance, états de publication et de vérification.

## 12. Tests et contrôles à refaire avant de conclure

1. Vérifier que les 28 fichiers existent sur `main`.
2. Vérifier le total 19 112 et les SHA-256 du manifeste.
3. Vérifier les identités OSM et identifiants internes uniques dans le snapshot.
4. Vérifier toutes les coordonnées et les champs source obligatoires.
5. Vérifier les 24 catégories et leurs correspondances réelles en D1.
6. Vérifier les filtres publics : recherche, suggestions, détail par ID, carte et autres endpoints de lieux.
7. Confirmer qu'un lieu OSM `valide` + `a_verifier` reste public et visible dans la modération.
8. Confirmer qu'un lieu rejeté `refuse` + inactif n'est plus public.
9. Confirmer qu'une approbation marque `verifie` sans dépublier.
10. Vérifier que les fiches citoyennes conservent leur workflow.
11. Vérifier l'idempotence d'un second passage.
12. Exécuter lint, typecheck, tests, build et E2E.
13. Après écriture, faire une lecture D1 indépendante et comparer les nombres attendus/réels.

Ne pas lancer l'import si une vérification critique échoue. Ne pas modifier la taxonomie, les fiches existantes ou les règles métier pour faire passer artificiellement un test.

## 13. Fichiers de code et documents à lire en priorité

- `AGENTS.md` — conventions générales du dépôt.
- `docs/AI_HANDOFF.md` — règles de reprise et décisions métier.
- `docs/data-sources/HOT_NIGER_INCREMENTAL_D1_IMPORT_POLICY.md` — politique de provenance et import ; attention, son périmètre de lots HOT documentaires est distinct du snapshot national Geofabrik de 19 112 fiches.
- `upk-niger-candidates/manifest.json` — inventaire, nombre et empreintes des 28 blocs.
- `upk-niger-candidates/review-report.json` — rapport et catégories.
- `infra/scripts/import-niger-osm-production.py` — importeur.
- `packages/api/src/contribution-repositories.ts` — file et décisions de modération.
- `packages/api/src/contribution-repositories.test.ts` — tests associés.
- `apps/web/src/routes/$locale/admin/moderation.tsx` — interface de modération et pagination.
- `.github/workflows/import-niger-osm-production.yml` — workflow de précontrôle/import.
- `packages/db` — schéma Drizzle et migrations D1.
- Les routes/repositories de recherche et de carte — vérifier la visibilité publique des fiches non vérifiées.

## 14. Consigne finale à DeepSeek

Travaille directement sur `main`, dans `benwahab/UPK`. Commence par lire ce document, `AGENTS.md`, `docs/AI_HANDOFF.md`, le manifeste, le rapport et les 28 JSON. Vérifie le code actuel avant de supposer qu'une ancienne description est encore vraie.

Le jeu de données complet est constitué des 28 fichiers JSON listés en section 4. Il ne faut pas demander au propriétaire de les renvoyer : ils sont déjà versionnés dans le dépôt. Ne crée pas une liste approximative, ne complète pas les informations manquantes par déduction et ne réduis pas le périmètre à quelques villes.

Poursuis l'audit de la visibilité publique et de la modération, puis prépare l'import idempotent des 19 112 candidats avec publication immédiate et état « à vérifier ». Utilise les connexions GitHub et Cloudflare déjà disponibles ; ne demande aucune reconnexion. Termine uniquement après contrôle read-after-write en D1 et rapporte les nombres exacts, les éventuels éléments non importés et les SHA des commits/runs réellement vérifiés.


---

## 15. Sources complémentaires hors OSM — mise à jour du 17 décembre 2026

Le dossier OSM ne constitue pas l'inventaire de toutes les sources potentielles du catalogue UPK. Lire également le document complémentaire :

- [UPK_NIGER_NON_OSM_SOURCES_AND_INTEGRATION.md](./UPK_NIGER_NON_OSM_SOURCES_AND_INTEGRATION.md)

Décisions issues de la vérification documentaire :
- **Overture Maps Places** : source ouverte prioritaire, extraction Niger requise depuis la release STAC courante ; licences et fournisseurs doivent être conservés au niveau des enregistrements. Le thème Places est annoncé comme ne contenant pas de données OSM et inclut déjà une contribution Foursquare.
- **Wikidata** : données structurées CC0 ; extraction géographique ciblée à préparer, avec manifeste et dédoublonnage.
- **Foursquare direct** : ne pas importer un catalogue en masse sans contrat couvrant stockage durable, redistribution et affichage public ; l'API est soumise à des restrictions et tarifs.
- **Géoportail AMV-Niger** : accès, éditeur officiel et licence non établis par cette vérification ; aucune ingestion avant preuve documentaire.
- Les nombres exploratoires historiques Overture (1 737), Foursquare (399) et Wikidata (382) ne sont pas des comptes d'import validés et ne doivent pas être additionnés ni présentés comme publiés.

**État exact :** aucun import D1 hors OSM n'est confirmé. La publication coordonnée Overture + Wikidata reste à effectuer après acquisition des jeux candidats, validation des licences, manifeste, contrôles qualité et dédoublonnage. Ne pas annoncer leur publication avant lecture post-écriture de D1.
