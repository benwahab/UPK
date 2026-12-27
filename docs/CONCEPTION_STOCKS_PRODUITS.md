# Conception — Catalogue produits et disponibilités de stock

> **Mise à jour 2026-12-27 :** ce document contient des règles historiques qui peuvent contredire les décisions récentes. Pour la vérité fonctionnelle actuelle, lire impérativement `docs/MODELE_ECONOMIQUE_FACTURATION.md` et `docs/AUDIT_ECART_MODELE_ECONOMIQUE.md`. En particulier, le modèle multi-boutiques, les confirmations de stock/prix et l'exclusion temporaire des offres non confirmées priment sur les anciennes règles ci-dessous. L'audit confirme que l'historique de stock existe désormais via la migration 0024. La règle historique de plusieurs pays indiquée plus bas est également obsolète : UPK est Niger uniquement selon `AGENTS.md`.

**Projet :** UPK — Votre guide local  
**Statut :** conception fonctionnelle validée sur le principe par le commanditaire  
**Périmètre géographique :** Niger, Mali, Burkina Faso et Bénin  
**Branche de travail :** `main` uniquement

## 0. État réel du socle existant

L'audit du dépôt a révélé que le socle professionnel et le catalogue par établissement existent déjà :
- migration `0009_professional_establishments.sql` : table `professional_establishments`, avec propriétaire, établissement, statut de validation et rattachement éventuel à une fiche publique ;
- table `establishment_products` : nom, description, catégorie, prix, état de disponibilité (`available`, `unavailable`, `on_order`), quantité, unité, lot, péremption, photo et statut actif ;
- espace professionnel `/$locale/espace-pro` : gestion de la fiche, du catalogue et des disponibilités ;
- routes API professionnelles : création, modification, suppression et import CSV du catalogue ;
- fiche publique : affichage des produits d'un établissement professionnel approuvé.

Il ne faut donc **pas reconstruire** l'espace professionnel ni créer un second catalogue concurrent. Le travail à réaliser est de compléter ce socle : indexation/recherche publique des produits, classement par distance et affichage des déclarations de disponibilité. La gestion des stocks reste entièrement du ressort des professionnels. Le modèle actuel ne possède pas encore d'historique dédié des changements de stock ni de date d'actualisation distincte de `updated_at`.

## 1. Objectif

Permettre à un visiteur de rechercher un produit précis (ex. « lait Nido » ou un médicament) et de trouver les commerces ou pharmacies qui déclarent réellement ce produit disponible, classés par distance depuis sa position GPS.

Cette recherche est distincte de la recherche de lieux :
- « pharmacie » recherche les pharmacies les plus proches, sans supposer qu'elles ont un médicament donné ;
- « lait Nido » recherche d'abord les commerces qui déclarent ce produit disponible, puis classe ces commerces par proximité ;
- « [nom d'un médicament] » recherche les pharmacies qui déclarent ce médicament disponible, puis les classe par proximité.

Un établissement proche sans stock déclaré disponible ne doit jamais remonter comme résultat positif à la place d'un établissement plus éloigné qui en possède.

## 2. Gestion par les professionnels

1. Un professionnel crée son compte et demande l'accès à la gestion de sa fiche.
2. UPK vérifie et valide la fiche de l'établissement ainsi que le lien entre le compte et cet établissement.
3. Une fois autorisé, le professionnel gère uniquement les produits et les stocks de son ou ses établissements validés.
4. Il décide seul de ses quantités et de l'état de disponibilité qu'il déclare (disponible, indisponible ou sur commande), puis actualise ces informations quand il le souhaite.
5. UPK affiche la déclaration et sa date de mise à jour, sans imposer de délai, modifier le stock, ni désactiver automatiquement une déclaration.
6. Un professionnel ne peut ni modifier la fiche d'un autre établissement, ni publier des informations au nom d'un autre commerce.

Les autorisations sont contrôlées côté serveur à chaque opération. Aucun identifiant d'établissement transmis par le navigateur ne suffit à accorder un droit.

## 3. Catalogue des produits

Le catalogue doit permettre :
- un nom principal et des appellations/variantes de recherche ;
- la marque lorsqu'elle est connue ;
- une catégorie de produit ;
- une présentation ou variante (par exemple format ou conditionnement), lorsque cela permet de distinguer deux références ;
- une normalisation des accents, de la casse et des variantes linguistiques utiles.

Les professionnels doivent pouvoir sélectionner un produit existant. La création d'une nouvelle référence ou d'une variante inconnue passe par un processus de validation UPK afin d'éviter les doublons et les faux rapprochements.

## 4. Déclarations de stock

Chaque déclaration relie un produit à un établissement précis et contient au minimum :
- l'établissement ;
- la référence du produit ;
- l'état déclaré par le professionnel : disponible, indisponible ou sur commande ;
- la date et l'heure de la dernière actualisation ;
- le compte professionnel auteur de la déclaration.

La quantité peut être facultative : elle ne doit pas être inventée ni exigée si le professionnel ne souhaite pas l'indiquer.

UPK ne fixe aucune durée de validité et ne fait pas passer automatiquement une déclaration à « à reconfirmer ». Le professionnel reste responsable de la mise à jour de ses propres informations. UPK affiche la date de dernière actualisation afin que le visiteur puisse apprécier lui-même cette information.

## 5. Règles de recherche

Pour une recherche de produit :
1. obtenir la position GPS actuelle, comme pour les autres recherches UPK ;
2. identifier la référence produit et ses variantes pertinentes ;
3. ne retenir que les établissements publiés, actifs et autorisés à gérer leur fiche ;
4. filtrer les déclarations que le professionnel a lui-même placées à l'état disponible, sans appliquer de durée de validité automatique ;
5. classer les établissements retenus par distance croissante depuis le GPS réel ;
6. afficher clairement l'état déclaré et l'heure/date de dernière actualisation.

Les établissements sans déclaration, déclarés indisponibles ou sur commande ne sont pas mélangés aux résultats annoncés comme disponibles. Si aucun stock confirmé n'est trouvé, UPK affiche clairement qu'aucune disponibilité n'a été confirmée plutôt que de présenter un commerce proche comme s'il avait le produit.

Une recherche de produit ne doit pas être limitée silencieusement au rayon de proximité ordinaire si cela masque un établissement plus éloigné qui déclare le produit disponible. La portée géographique et les éventuels filtres par pays/destination doivent respecter le périmètre de recherche choisi et le GPS doit rester l'origine du calcul de distance et de l'itinéraire.

La recherche de produit affiche pour l'instant les cinq établissements disponibles les plus proches, avec la possibilité d'ajuster ce plafond si l'usage le justifie.

## 6. Affichage et transparence

Chaque résultat de produit doit présenter au minimum :
- le nom de l'établissement ;
- le nom et la variante du produit correspondant ;
- la distance depuis la position GPS ;
- l'état de disponibilité déclaré ;
- la date/heure de dernière actualisation ;
- l'adresse/localité et les moyens de contact disponibles ;
- l'action pour obtenir un itinéraire.

UPK indique qu'il s'agit d'une déclaration du professionnel et non d'une garantie de disponibilité au moment de l'arrivée. Cette précaution est particulièrement importante pour les médicaments : UPK informe sur une disponibilité déclarée et ne recommande ni traitement, ni dosage, ni substitution.

## 7. Sécurité, qualité et audit

- Toutes les écritures sont authentifiées, autorisées côté serveur, validées et limitées contre les abus.
- Un professionnel ne gère que les établissements qui lui sont explicitement rattachés et validés.
- Les créations de références produits et les changements sensibles du catalogue sont soumis à validation UPK.
- Les modifications de stock sont historisées avec auteur et horodatage.
- Les recherches publiques ne révèlent aucune donnée privée de compte.
- Les données de stock ne sont pas déduites de la proximité, d'une ancienne fiche ou d'une supposition.
- Les opérations de gestion sont inscrites dans le journal d'audit.

## 8. Modèle de données à concevoir

Le modèle existant contient déjà les produits locaux via `establishment_products` et le rattachement propriétaire via `professional_establishments.owner_id`. Il faut le faire évoluer sans doublon :
- ajouter une normalisation et des index adaptés au nom/à la catégorie du produit ;
- ajouter un horodatage explicite de dernière déclaration de disponibilité ;
- ajouter un historique des changements de disponibilité et de quantité ;
- décider si un catalogue canonique partagé et ses alias sont nécessaires, puis l'introduire sans casser les produits déjà saisis par les professionnels.

Les contraintes d'unicité et index doivent rester compatibles avec D1/SQLite. La recherche publique filtre les produits déclarés disponibles et les établissements approuvés avant le classement géographique ; la date affichée informe le visiteur, sans expiration ni changement automatique de statut.

## 9. Critères d'acceptation

- Rechercher « pharmacie » retourne des pharmacies proches sans prétendre connaître leur stock de médicaments.
- Rechercher « lait Nido » ne retourne comme résultats disponibles que les établissements ayant une déclaration de stock valide pour la référence correspondante, déclarée disponible par le professionnel.
- Un commerce proche sans stock déclaré ne remplace pas un commerce plus éloigné qui déclare le produit disponible.
- Une déclaration marquée « indisponible » ou « sur commande » n'apparaît pas dans les résultats annoncés comme disponibles.
- Une déclaration est affichée avec sa date d'actualisation ; UPK ne change pas son état automatiquement.
- Un professionnel A ne peut consulter/modifier les stocks privés du professionnel B ni ceux d'un établissement qui ne lui appartient pas.
- Un visiteur sans compte peut rechercher et consulter les résultats.
- Une recherche sans GPS autorisé ne retourne aucun résultat, conformément à la règle GPS actuelle d'UPK.
- Les distances et itinéraires sont calculés depuis le GPS réel de l'utilisateur, même si la recherche porte sur une localité explicitement demandée.

## 10. Points à fixer avant l'implémentation publique

- Finaliser les tests de recherche produit et vérifier les rattachements des fiches professionnelles publiées.
- Vérifier l'expérience de gestion du catalogue pour les pharmacies, sans modifier la responsabilité du professionnel sur ses déclarations.
