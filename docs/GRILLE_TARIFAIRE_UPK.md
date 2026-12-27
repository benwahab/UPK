# UPK — Grille tarifaire professionnelle approuvée

| Champ | Valeur |
|---|---|
| Projet | Univers Pk (UPK) |
| Version | 1.1 (avenant du 27 décembre 2026) |
| Date d'approbation | 27 décembre 2026 |
| Statut | **Approuvée par le propriétaire — intégration applicative partielle** |
| Référence | Dépôt `benwahab/UPK`, branche `main` |
| Devise | FCFA (XOF) |
| Périmètre | Chaque boutique, indépendamment |

> **Source de vérité tarifaire.** Cette grille reprend les choix expressément approuvés par le propriétaire le 27 décembre 2026. Elle décrit le comportement cible ; elle ne signifie pas que la facturation, les quotas ou les abonnements sont déjà implémentés. En cas de contradiction avec une ancienne proposition documentaire, cette grille approuvée prévaut.

## 1. Offres par boutique

| Offre | Prix mensuel | Prix annuel | Produits actifs max. | Photos par produit max. |
|---|---:|---:|---:|---:|
| Découverte | Gratuit | Gratuit | 50 | 1 |
| Essentiel | 2 500 FCFA | 30 000 FCFA | 500 | 1 |
| Croissance | 5 000 FCFA | 60 000 FCFA | 1 000 | 1 |

Le prix annuel est exactement égal à douze mensualités : aucune réduction annuelle n'est appliquée. Il couvre 12 mois. Le renouvellement automatique ne peut être activé sans consentement explicite ; le mode de renouvellement doit être précisé avant intégration.

Les plafonds de produits actifs et de photos s'appliquent séparément à chaque boutique. Les abonnements, capacités et quotas ne sont jamais mutualisés entre les boutiques d'un même propriétaire.

Chaque produit est limité à **une seule photo**, quelle que soit la formule. Les abonnements payants augmentent la capacité du catalogue, pas le nombre de photos par produit. Aucune option photo supplémentaire n'est prévue.

## 2. Boutique supplémentaire

- Première boutique du compte professionnel : gratuite.
- Chaque boutique supplémentaire : **5 000 FCFA en paiement unique**.
- Ce paiement n'est pas un abonnement et ne se renouvelle pas.
- Chaque boutique supplémentaire possède son propre identifiant, sa propre position GPS, sa fiche publique, son catalogue, son stock et ses droits.
- Chaque nouvelle boutique bénéficie de l'offre Découverte (50 produits actifs et 1 photo par produit) ; elle peut souscrire séparément à Essentiel ou Croissance.
- L'achat d'une boutique supplémentaire ne comprend pas d'abonnement payant.

## 3. Période de grâce et expiration

À l'échéance d'un abonnement mensuel ou annuel, une période de grâce de **7 jours** est accordée. Pendant cette période, les droits payants restent temporairement actifs.

À la fin des 7 jours sans renouvellement confirmé, la boutique revient à l'offre Découverte. Les données, produits, photos et historiques ne sont pas supprimés du fait de l'expiration.

Le système doit appliquer les limites de l'offre gratuite au catalogue public et masquer les produits excédentaires selon une règle stable et explicable. La règle de sélection précise des 50 produits visibles doit être définie avant développement ; elle ne doit pas être choisie arbitrairement au moment de l'implémentation.

## 4. Dépassement du quota après retour à l'offre gratuite

Lorsque la boutique dépasse les limites de l'offre Découverte après expiration :
- seuls les produits retenus dans la limite de 50 restent visibles publiquement ;
- les produits excédentaires sont masqués du catalogue public, mais conservés en base et dans l'espace de gestion selon les droits définis ;
- aucune donnée n'est supprimée automatiquement ;
- les ajouts et imports qui dépasseraient le quota applicable sont refusés côté serveur ;
- le renouvellement d'une formule rétablit la visibilité dans les limites de cette formule, après recalcul contrôlé.

Les règles de sélection des produits visibles, de réactivation et d'import doivent être cohérentes entre toutes les API et l'interface.

## 5. Gestion des employés

La gestion des employés est incluse dans **les trois offres**, y compris Découverte. Elle ne constitue pas une option payante séparée dans cette grille.

Chaque employé dispose de ses propres identifiants. Le propriétaire attribue des boutiques et des permissions précises. Un employé ne peut consulter ou modifier les données d'une boutique qui ne lui est pas attribuée, sauf autorisation explicite. Le propriétaire conserve le contrôle des boutiques, employés, rôles et révocations. Les autorisations sont vérifiées côté serveur.

## 6. Notifications

Toutes les notifications et tous les rappels professionnels restent :
- gratuits, quelle que soit l'offre ;
- exclusivement dans le tableau de bord professionnel ;
- sans SMS, e-mail d'alerte ni notification push.

Cela inclut les alertes de stock, disponibilité, prix, tâches, paiements et abonnements.

## 7. Fonctions citoyennes toujours gratuites

La recherche publique, la géolocalisation, la carte, la navigation, la consultation des lieux et produits, le comparateur de prix et l'utilisation publique de Ben restent gratuits. Aucun abonnement professionnel ne doit conditionner l'accès citoyen essentiel ni fausser le classement organique par proximité.

## 8. Règles de paiement et sécurité

- Les prix doivent être déterminés côté serveur, jamais à partir d'un montant fourni par le navigateur.
- Les droits payants ne sont activés qu'après vérification serveur fiable du paiement (webhook signé ou vérification auprès du prestataire).
- UPK ne stocke pas les données de carte bancaire.
- Les paiements uniques de boutiques supplémentaires sont distincts des abonnements.
- Les abonnements mensuels et annuels sont attachés à une boutique déterminée.
- L'intégration Visa/Ecobank reste conditionnée à une confirmation contractuelle écrite concernant l'acquisition au Niger, les cartes internationales, les frais, les délais de reversement, les API et les webhooks.
- Aucun prestataire ni contrat de paiement n'est réputé validé par la présente grille.

## 9. Décisions complémentaires à spécifier avant le développement

Les tarifs et principes ci-dessus sont approuvés. Les détails opérationnels suivants restent à spécifier sans modifier les prix :
1. règle déterministe de sélection des produits visibles lorsque le quota repasse à 50 ;
2. comportement exact de consultation et de modification des produits masqués dans le dashboard ;
3. date, heure et fuseau de calcul des échéances et de fin de période de grâce (référence métier : Africa/Niamey) ;
4. renouvellement manuel ou automatique, consentement, annulation et remboursements ;
5. permissions détaillées des employés et limites de chaque rôle ;
6. présentation des formules, factures et historique de paiement.

Aucune de ces précisions ne doit être inventée comme une décision déjà approuvée.

## 10. Limite d'autorisation

L'approbation initiale de cette grille autorisait sa consignation documentaire. Le propriétaire a ensuite demandé explicitement la poursuite de l'intégration technique. À ce stade, les valeurs par défaut et la validation Super Admin de la limite photo sont partiellement intégrées au code. Le moteur d'abonnement, le multi-boutiques et les droits payants ne sont pas encore opérationnels. Aucune migration D1, activation de paiement ou transaction réelle n'a été effectuée dans cette phase ; le déploiement reste conditionné à la réussite de la CI sur le commit final.
