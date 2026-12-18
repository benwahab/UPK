# État des données UPK en production — 18 décembre 2026

**Dépôt :** `benwahab/UPK`  
**Branche :** `main`  
**Base vérifiée :** Cloudflare D1 `upk` (production)  
**Périmètre :** Niger uniquement  
**Nature de la vérification :** lecture directe de D1 après intégration HOT ; aucune suppression ni modification de fiches existantes.

## 1. État actuel de la base

La table `places` contient **19 343 fiches**.

| Valeur de `source` | Fiches |
|---|---:|
| `openstreetmap` | 19 333 |
| `overture` | 5 |
| `osm+overture` | 2 |
| `soumission_utilisateur` | 3 |
| **Total** | **19 343** |

Les 2 nouvelles fiches HOT/OSM ajoutées le 18 décembre sont publiées avec contrôle encore requis :

- **Kiosque Airtel** — catégorie Transfert d’argent, Niamey III ; OSM node 10997085732.
- **Falla-Phone** — catégorie Transfert d’argent, Niamey II ; OSM node 11170207155.

Pour ces deux fiches : `statut_publication='valide'`, `statut_verification='a_verifier'`, pays `NE`, licence `ODbL-1.0`. Leurs identités OSM exactes et leur provenance sont enregistrées dans `place_sources`. Le déclencheur FTS de la table `places` a été exécuté lors des insertions.

Répartition des statuts après l'opération :

| Publication | Vérification | Fiches |
|---|---|---:|
| valide | source_fiable | 19 338 |
| valide | a_verifier | 2 |
| valide | verifie | 2 |
| en_attente | a_verifier | 1 |

La table `place_sources` contient 26 970 liens de provenance.

## 2. Imports déjà enregistrés

### Geofabrik / OpenStreetMap — snapshot du 8 décembre 2026

Le journal D1 confirme :

- 19 112 candidats lus ;
- 11 477 nouvelles fiches insérées ;
- 7 635 rapprochements/fusions ;
- 0 rejet ;
- statut du lot : `published`.

Ce lot ne doit pas être rejoué sans comparaison idempotente.

### Référentiel administratif COD-AB / IGNN

La table séparée `admin_boundaries` contient **342 géométries** :

- 1 ADM0 ;
- 8 ADM1 ;
- 67 ADM2 ;
- 266 ADM3.

Provenance enregistrée : COD-AB IGNN, version `2023-07-20-v02`, licence CC BY-IGO. Ces 342 objets sont des limites administratives, pas 342 établissements. Les 67 unités ADM2 ne doivent pas être renommées automatiquement en 67 départements : le référentiel INS de travail reste distinct.

### Overture Maps

La base contient actuellement 5 fiches dont `source='overture'` et 2 fiches OSM enrichies dont `source='osm+overture'`.

Les 5 fiches Overture présentes sont :

- Bravia Hotel Niamey ;
- École Alliance Internationale Niger ;
- Grand Hôtel du Niger ;
- Noom Hotel Niamey ;
- Université André Salifou de Zinder.

Les deux fiches enrichies sont Hotel Birni House et Université Libre de Maradi. Les fichiers de travail comportent 156 candidats nigériens ; ils ne constituent pas 156 lieux admissibles. Les autres candidats restent soumis à contrôle humain, dédoublonnage, validation géographique et vérification des sources. Le score de confiance Overture ne suffit pas à autoriser une publication.

## 3. Audit HOT du 18 décembre 2026

Le workflow GitHub Actions `Acquire HOT Niger priority GeoJSON layers` a réussi sur `main`. Il a téléchargé et vérifié les quatre archives du catalogue STAC HOT, snapshot du 1er décembre 2026. Les ZIP ont passé le contrôle d'intégrité.

| Couche HOT | Objets lus | Identités OSM exactes retrouvées dans les 19 112 candidats UPK |
|---|---:|---:|
| populated_places | 110 210 | 12 |
| health_facilities | 762 | 653 |
| education_facilities | 3 452 | 2 762 |
| financial_services | 439 | 436 |

La comparaison du workflow est volontairement stricte : type OSM + identifiant OSM exact. Elle ne fait aucune fusion automatique et ne lit ni n'écrit D1.

#### Décisions par couche

- **Localités :** ne pas importer la couche telle quelle. Elle contient 110 210 objets, dont 84 469 polygones `landuse=residential` ; ce n'est pas un inventaire propre de localités. Les géométries et le rapprochement avec le référentiel administratif INS doivent être filtrés séparément.
- **Santé :** 109 identités HOT n'apparaissent pas dans le snapshot des candidats UPK ; 82 ont un nom. Elles ne sont pas automatiquement 109 établissements nouveaux : certains objets sont sans nom, plusieurs points/polygones peuvent représenter le même centre, et des tags génériques `healthcare=yes` nécessitent une revue. Aucun de ces 109 identifiants exacts n'a été trouvé dans la table de production lors du contrôle D1. Le lot reste en revue spatiale et métier avant import.
- **Éducation :** 690 identités ne figurent pas dans le snapshot candidat ; 71 objets ont un nom et les 690 sont des polygones. Une partie représente des bâtiments internes de campus ou des bâtiments scolaires, pas des établissements distincts. Ne pas créer 690 fiches sans regroupement par établissement.
- **Services financiers :** 436 identités sont déjà présentes dans le snapshot UPK. Trois identités supplémentaires ont été trouvées absentes de D1 : deux nommées et une sans nom. Les deux nommées ont été ajoutées (Kiosque Airtel et Falla-Phone). L'objet anonyme reste en attente car il est proche d'autres kiosques et son identité commerciale n'est pas établie.

Journal D1 du lot HOT financier : 439 lus, 2 insérés, 436 déjà rapprochés, 1 maintenu en attente ; statut `published`. Les 436 correspondances sont des identités OSM déjà représentées dans UPK, pas 436 nouveaux établissements.

## 4. Sources non publiées ou soumises à restrictions

- **Wikidata :** aucune campagne d'import récente n'est confirmée dans D1 ; l'extraction Niger doit être relancée et documentée.
- **Foursquare direct :** aucun import en masse. Les conditions API ne prouvent pas le droit de constituer et redistribuer un catalogue durable.
- **Géoportail AMV-Niger :** aucun import tant que le fichier primaire, son éditeur et sa licence de réutilisation ne sont pas établis.
- **INS, ministères, GRID3, OurAirports, Natural Earth, IRH/SIGNER et autres sources institutionnelles :** les références documentaires ne valent pas preuve d'acquisition ou de publication. Les statistiques agrégées et les couches de contexte ne doivent pas être transformées en établissements.

## 5. Prochain travail

1. Revoir les 109 candidats santé HOT, avec priorité aux centres nommés, en regroupant les objets proches qui représentent le même établissement.
2. Examiner les 71 bâtiments éducatifs nommés et les rattacher à un établissement existant ou à un nouveau lieu seulement si l'identité est établie.
3. Terminer la revue des candidats Overture restants ; préserver la provenance et la licence de chaque enregistrement.
4. Relancer une extraction ciblée Wikidata Niger et produire manifeste, empreinte, rapport de doublons et liste des candidats.
5. Continuer les acquisitions institutionnelles uniquement lorsque le fichier réel et les droits de réutilisation sont vérifiés.

## 6. Limites de ce rapport

- Les deux nouvelles fiches sont bien écrites dans D1 de production et relues après écriture. Cela confirme leur enregistrement et leur statut de publication dans la base.
- Ce rapport ne prétend pas qu'un nouveau déploiement applicatif a été effectué ni qu'un contrôle visuel de leur apparition sur toutes les pages du site a été réalisé.
- Les données HOT sont des exports OSM sous ODbL ; elles ne constituent pas une source indépendante d'OSM.
- Aucun lieu sensible de protection, refuge ou population vulnérable n'a été ajouté.
- Les opérations de comparaison et d'acquisition HOT sont en lecture seule ; seules les deux fiches financières explicitement listées ci-dessus ont été ajoutées à D1 lors de cette campagne.


## Intégration Overture — mise en file de modération (18 décembre 2026)

Le fichier de revue Niger `UPK-revue-candidats-Overture_2.csv` contient 156 lignes. Elles ont été rapprochées des fiches existantes par nom normalisé et proximité des coordonnées ; les répétitions internes au lot ont également été contrôlées.

- 151 fiches candidates distinctes ont été ajoutées à la base D1 de production avec `statut_publication='en_attente'` et `statut_verification='a_verifier'` ; elles ne sont pas présentées comme validées ni publiées sur la carte.
- 151 enregistrements de provenance `place_sources` ont été créés, avec version Overture `2026-11-18.0`, licence `CDLA-Permissive-2.0` et attribution Overture Maps Foundation.
- 5 lignes ont été retenues comme doublons probables selon le rapprochement nom + proximité ; aucune fiche existante n'a été modifiée.
- Les coordonnées, catégories, noms, contacts et statuts d'activité restent à contrôler par la modération. Les champs administratifs non confirmés sont laissés vides.
- Le journal D1 `overture_candidates_moderation_2026_12_18` enregistre 156 lignes lues, 151 fiches ajoutées à la file de modération et 5 retenues pour doublon probable.

Le total de la table `places` est passé de 19 343 à **19 494**. Cette hausse correspond à 151 fiches en attente de modération, et non à 151 lieux déjà visibles sur la carte publique.
