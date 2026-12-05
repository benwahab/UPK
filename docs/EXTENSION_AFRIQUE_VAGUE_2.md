# Extension prioritaire UPK — registre des sources administratives

**État :** repérage documentaire initial, non validé pour import  
**Date de revue :** 2026-12-02  
**Périmètre :** DZ, LY, TD, NG, TG, SN, CI

Ce registre distingue les jeux de données candidats des sources autorisées à l'import. Les nombres ci-dessous sont des indications issues des fiches descriptives et catalogues secondaires qui référencent HDX/COD-AB ; ils doivent être confirmés sur les métadonnées HDX et dans les fichiers géographiques originaux avant toute utilisation.

| Pays | Jeu candidat | Niveaux annoncés | Limite / point de vigilance |
|---|---|---|---|
| DZ — Algérie | https://data.humdata.org/dataset/cod-ab-dza | ADM1 : 48 ; ADM2 : 1 541 | Données anciennes : source créée en 2020, validité humanitaire indiquée depuis 2021 ; vérifier la nomenclature administrative actuelle et la couverture. |
| LY — Libye | https://data.humdata.org/dataset/cod-ab-lby | ADM1–ADM2 annoncés | Référentiel historique ; vérifier les unités et limites actuelles, ainsi que le nombre exact d'entités dans les fichiers. |
| TD — Tchad | https://data.humdata.org/dataset/cod-ab-tcd | ADM1 : 23 provinces ; ADM2 : 70 départements | Pas d'ADM3 annoncé ; géométries d'origine anciennes (2012), même si le jeu a fait l'objet d'une revue ultérieure. |
| NG — Nigeria | https://data.humdata.org/dataset/cod-ab-nga | ADM1 : 37 États/FCT ; ADM2 : 774 LGA ; ADM3 : 714 wards | ADM3 explicitement partiel : ne pas le présenter comme une couverture nationale complète. |
| TG — Togo | https://data.humdata.org/dataset/cod-ab-tgo | ADM1 : 5 régions ; ADM2 : 40 préfectures ; ADM3 : 373 unités | Source géométrique créée en 2020 ; confronter les niveaux et noms à la nomenclature nationale actuelle. |
| SN — Sénégal | https://data.humdata.org/dataset/cod-ab-sen | ADM1 : 14 régions ; ADM2 : 46 départements ; ADM3 : 125 arrondissements | Géométries d'origine anciennes (2019) ; réconcilier les limites et codes avec les référentiels nationaux actuels. |
| CI — Côte d'Ivoire | https://data.humdata.org/dataset/cod-ab-civ | ADM1 : 33 districts / villes autonomes ; ADM2 : 108 régions ; ADM3 : 510 départements | Vérifier la nomenclature et la position des districts/villes autonomes avant de mapper les niveaux UPK. |

## Contrôles bloquants avant import

- Récupérer les métadonnées HDX originales et les ressources exactes (identifiant de ressource, format, version, date, producteur, licence, attribution).
- Télécharger les fichiers uniquement après validation des conditions de licence et de la ressource retenue.
- Vérifier les propriétés GeoJSON réelles : noms de champs, codes administratifs, géométries, système de coordonnées et niveaux présents.
- Contrôler les effectifs, les doublons de codes, les parents manquants, les géométries vides/invalides et les emprises nationales.
- Confronter les unités et codes à une source nationale actuelle ; documenter chaque écart.
- Produire les empreintes SHA-256 et un rapport qualité reproductible.
- Ne jamais fabriquer un ADM3 manquant, compléter les wards partiels du Nigeria ou convertir arbitrairement un niveau national en un autre niveau UPK.

## État d'exécution

Aucun fichier géographique n'a été importé. Aucun SQL D1 n'a été exécuté. Aucun pays n'a été activé. Aucun POI n'a été importé. Aucun déploiement n'a été effectué.

Le registre est un point de départ de recherche, pas une autorisation de publication.