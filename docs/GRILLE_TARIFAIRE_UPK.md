# UPK — Grille tarifaire professionnelle approuvée

| Champ | Valeur |
|---|---|
| Projet | Univers Pk (UPK) |
| Version | 1.6 (avenant n°8 du 30 décembre 2026) |
| Date d'approbation | 30 décembre 2026 |
| Statut | **Approuvée par le propriétaire — quotas mis à jour pour intégration applicative** |
| Référence | Dépôt `benwahab/UPK`, branche `main` |
| Devise | FCFA (XOF) |
| Périmètre | Chaque boutique, indépendamment |

> **Source de vérité tarifaire.** Cette grille reprend les choix approuvés le 27 décembre 2026 et leur mise à jour du 30 décembre 2026 (avenant n°3). Elle décrit le comportement cible ; elle ne signifie pas que la facturation, les quotas ou les abonnements sont déjà implémentés. En cas de contradiction avec une ancienne proposition documentaire, cette grille approuvée prévaut.

## 1. Offres par boutique

| Offre | Prix mensuel | Prix annuel | Produits actifs max. | Photos par produit max. |
|---|---:|---:|---:|---:|
| Découverte | Gratuit | Gratuit | 10 | 1 |
| Essentiel | 2 500 FCFA | 24 000 FCFA | 30 | 2 |
| Croissance | 10 000 FCFA | 114 000 FCFA | 70 | 2 |
| Premium | 20 000 FCFA | 234 000 FCFA | Illimité | 3 |

Le prix annuel est exactement égal à douze mensualités : aucune réduction annuelle n'est appliquée. Il couvre 12 mois. Le renouvellement automatique ne peut être activé sans consentement explicite ; le mode de renouvellement doit être précisé avant intégration.

Les plafonds de produits actifs et de photos s'appliquent séparément à chaque boutique. Les abonnements, capacités et quotas ne sont jamais mutualisés entre les boutiques d'un même propriétaire.

Le nombre de photos par produit dépend de la formule : **1** (Découverte), **2** (Essentiel), **2** (Croissance), **3** (Premium). Aucune option photo séparée n'est prévue.

## Avenant n°5 approuvé — vidéos publicitaires des boutiques (30 décembre 2026)

Le propriétaire valide l'ajout d'un avantage vidéo associé aux formules professionnelles :

| Offre | Vidéos publicitaires actives max. par boutique |
|---|---:|
| Découverte | 0 |
| Essentiel | 0 |
| Croissance | 1 |
| Premium | Jusqu'à 3 |

- **Croissance** : une seule vidéo publicitaire active par boutique. Pour la remplacer, le professionnel doit supprimer la vidéo existante avant d'en ajouter une nouvelle.
- **Premium** : jusqu'à trois vidéos publicitaires actives par boutique. Le professionnel peut en publier une, deux ou trois et gérer chaque vidéo individuellement.
- Les vidéos sont des contenus promotionnels en **format portrait** envoyés depuis l'espace professionnel. Elles sont rattachées à leur boutique ; les quotas ne sont jamais mutualisés entre boutiques d'un même propriétaire.
- Les vidéos sont diffusées en **streaming via l'infrastructure Cloudflare Stream déjà utilisée par UPK**, après validation et traitement compatibles avec le lecteur existant.
- Les vidéos des boutiques rejoignent **le même espace publicitaire de la page d'accueil** que les contenus publicitaires existants. Croissance et Premium utilisent les mêmes règles de rotation et de diffusion : aucun rang, priorité ou emplacement réservé à Premium.
- **Contrainte de non-régression impérative :** ne modifier ni la structure, ni le format d'affichage, ni le lecteur, ni la rotation, ni le comportement de l'espace publicitaire actuel. Les vidéos entrantes doivent être préparées/adaptées pour respecter le contrat média et le rendu déjà en place ; l'espace publicitaire ne doit jamais être modifié pour s'adapter à cette fonctionnalité.
- Réutiliser les routes, le flux d'envoi, les validations et l'intégration Cloudflare Stream existants lorsque possible. Ne pas créer un second système de diffusion vidéo.
- Le prix de Premium, ses quotas de produits/photos et ses autres avantages restent **à définir**. Le présent avenant n'autorise pas à inventer ces paramètres ni à modifier les tarifs déjà approuvés de Découverte, Essentiel ou Croissance.
- Cette décision est documentaire : elle n'active pas encore les droits, l'interface de gestion des vidéos boutiques ou la publication de ces vidéos.

## 2. Boutique supplémentaire

- Première boutique du compte professionnel : gratuite.
- **Avantage Premium :** lorsqu'une boutique dispose d'un abonnement Premium actif, l'ajout de sa **deuxième boutique** est gratuit (aucun paiement unique de 5 000 FCFA). Cet avantage porte uniquement sur les frais d'ajout/création de cette deuxième boutique.
- À partir de la troisième boutique, les frais habituels de **5 000 FCFA par boutique supplémentaire**, en paiement unique, s'appliquent.
- Pour un compte sans Premium, chaque boutique supplémentaire après la première reste soumise aux frais habituels de 5 000 FCFA en paiement unique.
- Le paiement unique d'ajout n'est pas un abonnement et ne se renouvelle pas.
- **Indépendance obligatoire :** la deuxième boutique gratuite reste une boutique distincte. Elle possède son propre identifiant, sa propre position GPS, sa fiche publique, son catalogue, son stock, ses quotas et ses droits.
- L'abonnement Premium de la première boutique **ne couvre pas** la deuxième boutique et ne lui transmet aucun droit Premium. La deuxième boutique commence avec l'offre Découverte et doit souscrire séparément à une formule payante si elle souhaite ses avantages.
- Chaque boutique conserve son propre abonnement, sa propre échéance et son propre historique de paiement. Aucun abonnement, quota ou droit n'est mutualisé entre boutiques d'un même propriétaire.

## 3. Période de grâce et expiration

À l'échéance d'un abonnement mensuel ou annuel, une période de grâce de **7 jours** est accordée. Pendant cette période, les droits payants restent temporairement actifs.

À la fin des 7 jours sans renouvellement confirmé, la boutique revient à l'offre Découverte. Les données, produits, photos et historiques ne sont pas supprimés du fait de l'expiration.

Le système doit appliquer les limites de l'offre gratuite au catalogue public et masquer les produits excédentaires selon une règle stable et explicable. La règle de sélection précise des 10 produits visibles doit être définie avant développement ; elle ne doit pas être choisie arbitrairement au moment de l'implémentation.

## 4. Dépassement du quota après retour à l'offre gratuite

Lorsque la boutique dépasse les limites de l'offre Découverte après expiration :
- seuls les produits retenus dans la limite de 10 restent visibles publiquement ;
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
1. règle déterministe de sélection des produits visibles lorsque le quota repasse à 10 ;
2. comportement exact de consultation et de modification des produits masqués dans le dashboard ;
3. date, heure et fuseau de calcul des échéances et de fin de période de grâce (référence métier : Africa/Niamey) ;
4. renouvellement manuel ou automatique, consentement, annulation et remboursements ;
5. permissions détaillées des employés et limites de chaque rôle ;
6. présentation des formules, factures et historique de paiement.

Aucune de ces précisions ne doit être inventée comme une décision déjà approuvée.

## 10. Limite d'autorisation

L'approbation initiale de cette grille autorisait sa consignation documentaire. Le propriétaire a ensuite demandé explicitement la poursuite de l'intégration technique. À ce stade, les valeurs par défaut et la validation Super Admin de la limite photo sont partiellement intégrées au code. Le moteur d'abonnement, le multi-boutiques et les droits payants ne sont pas encore opérationnels. Aucune migration D1, activation de paiement ou transaction réelle n'a été effectuée dans cette phase ; le déploiement reste conditionné à la réussite de la CI sur le commit final.

## Avenant n°2 approuvé — photos par produit 1 / 3 / 5 (27 décembre 2026)

Le propriétaire révise la règle photo. **Cet avenant prévaut sur toute mention antérieure « 1 photo pour toutes les formules ».**

| Offre | Produits actifs/boutique | Photos par produit |
|---|---:|---:|
| Découverte | 10 | 1 |
| Essentiel | 500 | 3 |
| Croissance | 1 000 | 5 |

- Les prix, la grâce de 7 jours, la boutique supplémentaire à 5 000 FCFA (paiement unique) et les 10 produits gratuits par boutique restent inchangés.
- Le plafond photo est désormais propre à chaque formule et applicable par boutique ; il reste vérifié côté serveur. Une boutique qui repasse à Découverte conserve ses photos en base et dans R2 ; seule la première photo de chaque produit reste affichée publiquement.
- Règle de visibilité après retour à Découverte : les **10 produits actifs les plus anciens** (date de création croissante, puis identifiant) restent visibles ; les autres sont masqués et conservés.
- Les abonnements sont activés manuellement par le Super Admin tant qu'aucun prestataire de paiement n'est contractualisé ; le paiement en ligne appellera plus tard la même activation.
- Statut : décision documentaire ; l'implémentation applicative suit dans les commits suivants.


## Avenant n°4 approuvé — Essentiel à 30 produits (30 décembre 2026)

Le propriétaire fixe désormais le plafond de la formule **Essentiel à 30 produits actifs par boutique**, au lieu de 100. Cet avenant prévaut sur les valeurs antérieures de 100 ou 500 produits pour Essentiel. Les autres conditions restent inchangées : Découverte 10 produits et 1 photo ; Essentiel 30 produits et 2 photos ; Croissance 50 produits et 3 photos. Les tarifs restent inchangés : 2 500 FCFA/mois ou 30 000 FCFA/an pour Essentiel. Les quotas sont indépendants pour chaque boutique.


## Avenant n°6 approuvé — formule Premium à 10 000 FCFA/mois (30 décembre 2026)

Le propriétaire fixe le prix de la formule **Premium à 10 000 FCFA par mois et par boutique**.

Premium reprend **tous les avantages et droits des formules inférieures**, notamment :
- les avantages de Découverte, Essentiel et Croissance ;
- produits illimités par boutique ;
- jusqu'à 3 photos par produit ;
- gestion des employés et permissions ;
- toutes les fonctions et notifications professionnelles prévues dans les offres inférieures, sans frais supplémentaires ;
- l'avantage vidéo de Croissance, étendu à **jusqu'à 3 vidéos publicitaires actives par boutique**.

Règles vidéo Premium :
- de 1 à 3 vidéos portrait par boutique ; publier trois vidéos n'est pas obligatoire ;
- ajout, suppression et remplacement indépendants ;
- diffusion en streaming via Cloudflare Stream et intégration au même espace publicitaire de la page d'accueil ;
- mêmes règles de rotation et de diffusion que Croissance ; aucune priorité ou emplacement réservé à Premium ;
- aucune modification de la structure, du format d'affichage, du lecteur, de la rotation ou du fonctionnement de l'espace publicitaire existant. Les vidéos doivent être compatibles avec le contrat média déjà utilisé.

Le tarif annuel Premium n'est **pas encore défini**. Ne pas le calculer automatiquement ni appliquer une réduction sans décision expresse du propriétaire. Les tarifs des autres formules restent inchangés.

Les droits Premium sont indépendants pour chaque boutique. Cet avenant fixe la décision commerciale et documentaire ; il n'active pas à lui seul les droits dans le code et n'autorise aucune migration D1 ou modification de l'espace publicitaire.


## Avenant n°7 approuvé — deuxième boutique gratuite avec Premium (30 décembre 2026)

Lorsqu'un propriétaire dispose d'une boutique avec un abonnement Premium actif à 10 000 FCFA/mois, les frais uniques d'ajout de sa deuxième boutique sont offerts. Cette gratuité concerne uniquement les frais de création/ajout : la deuxième boutique est totalement indépendante et n'est pas incluse dans l'abonnement Premium de la première. Elle démarre avec ses propres droits Découverte et peut souscrire séparément à son propre abonnement. Les abonnements, quotas, échéances, catalogues, stocks et droits restent isolés par boutique. À partir de la troisième boutique, les frais d'ajout habituels de 5 000 FCFA en paiement unique s'appliquent. Cette règle ne modifie pas le prix Premium ni les droits attachés à chaque abonnement.


## Avenant n°8 approuvé — Croissance à 50 produits et Premium à 20 000 FCFA/mois (30 décembre 2026)

Cet avenant prévaut sur toute mention antérieure contradictoire, notamment les avenants n°6 et n°7 pour le prix Premium, ainsi que les anciennes mentions de produits illimités pour Croissance.

| Offre | Prix mensuel | Produits actifs maximum par boutique | Photos par produit maximum |
|---|---:|---:|---:|
| Découverte | Gratuit | 10 | 1 |
| Essentiel | 2 500 FCFA | 30 | 2 |
| Croissance | 5 000 FCFA | 50 | 3 |
| Premium | **20 000 FCFA** | **Illimité** | 3 |

- La formule Croissance est plafonnée à **50 produits actifs par boutique**. Elle n'est plus illimitée.
- La formule Premium coûte **20 000 FCFA par mois et par boutique** et conserve les produits **illimités**. Le libellé commercial à afficher est simplement « Illimité » ; aucun plafond numérique ne doit être présenté au client.
- Le tarif annuel Premium reste non défini : ne pas le calculer automatiquement.
- Les autres tarifs, quotas photo, quotas vidéo, avantages et règles d'indépendance entre boutiques restent inchangés.
- L'avantage de gratuité des frais d'ajout de la deuxième boutique s'applique toujours lorsque la première boutique dispose d'un abonnement Premium actif. Cette deuxième boutique reste indépendante, commence en Découverte et doit avoir son propre abonnement pour bénéficier des droits payants.
- Cette décision met à jour la grille documentaire. Elle ne signifie pas à elle seule que les contrôles applicatifs, l'interface ou les paramètres commerciaux en production ont déjà été modifiés.
