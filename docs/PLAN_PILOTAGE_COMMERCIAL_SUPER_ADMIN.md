# UPK — Plan d'intégration du pilotage commercial depuis le Super Admin

| Champ | Valeur |
|---|---|
| Projet | Univers Pk (UPK) |
| Version | 1.0 — plan d'architecture |
| Date | 27 décembre 2026 |
| Statut | Proposition technique à valider avant implémentation |
| Branche cible future | `main` |
| Source tarifaire approuvée | `docs/GRILLE_TARIFAIRE_UPK.md` |
| Périmètre de cette étape | Analyse et documentation uniquement |

## 1. Objectif

Le propriétaire doit pouvoir administrer depuis le dashboard Super Admin les tarifs et les règles commerciales de UPK, sans modification du code à chaque changement.

Le système ne doit pas simplement modifier les textes affichés : chaque changement publié doit être pris en compte par les services serveur qui contrôlent les achats, abonnements, quotas, catalogues, imports, photos, échéances et droits professionnels.

Le présent document décrit l'architecture cible. Il n'affirme pas que cette fonction existe déjà et n'autorise pas son implémentation.

## 2. Constat sur l'existant

L'inventaire statique des routes administratives consultées montre des pages dans `apps/web/src/routes/$locale/admin/` pour notamment les activités, l'analytique, les délégués, la modération, les partenaires, les professionnels, les publicités, les statistiques et la supervision. Les API administratives recensées comprennent notamment `apps/web/src/routes/api/admin/`.

Dans les listes de routes consultées, aucun écran ou endpoint spécifiquement consacré à la configuration des tarifs, des formules et des droits commerciaux n'a été identifié. Cette observation est limitée aux chemins inspectés : elle ne constitue pas une preuve exhaustive de l'absence de tout mécanisme de configuration ailleurs dans le dépôt.

L'audit antérieur a déjà établi que les quotas, abonnements, paiements et la gestion multi-boutiques ne sont pas implémentés dans les parcours professionnels audités. Le modèle actuel impose encore une boutique par propriétaire dans le schéma et plusieurs routes. Le plan multi-boutiques et le moteur de droits doivent donc rester coordonnés.

## 3. Principe d'architecture : une seule source de vérité

Mettre en place un registre central de configuration commerciale, stocké côté serveur dans D1 et lu par un service métier commun.

Flux cible :

1. Le Super Admin ouvre « Paramètres commerciaux ».
2. Il modifie une formule, un prix, un quota ou une règle.
3. L'interface présente un récapitulatif avant/après et l'impact attendu.
4. Après confirmation, le serveur valide et publie une nouvelle version de configuration.
5. Les API métier lisent cette version via un service central de droits et de tarification.
6. Les pages publiques et professionnelles affichent les valeurs servies par l'API, jamais des montants codés en dur.
7. Chaque publication est historisée et peut être auditée.

Aucune valeur envoyée par le navigateur ne fait autorité pour déterminer un prix, un quota ou un droit. Le serveur calcule et vérifie toujours ces valeurs.

## 4. Éléments modifiables depuis le Super Admin

### 4.1 Formules professionnelles

Le Super Admin doit pouvoir activer/désactiver une formule et modifier, dans les limites de validation :
- nom et description de la formule ;
- prix mensuel en FCFA/XOF ;
- prix annuel en FCFA/XOF ;
- nombre maximal de produits actifs par boutique ;
- nombre maximal de photos par produit ;
- fonctionnalités incluses ;
- disponibilité de la formule pour les nouvelles souscriptions.

Valeurs initiales approuvées :

| Offre | Mensuel | Annuel | Produits actifs/boutique | Photos/produit |
|---|---:|---:|---:|---:|
| Découverte | 0 FCFA | 0 FCFA | 10 | 1 |
| Essentiel | 2 500 FCFA | 30 000 FCFA | 30 | 2 |
| Croissance | 5 000 FCFA | 60 000 FCFA | Illimité | 3 |

Le prix annuel initial est égal à douze mensualités. Si le propriétaire souhaite un jour modifier séparément le prix annuel ou appliquer une remise, le dashboard doit permettre de le faire explicitement, sans calcul implicite non visible.

### 4.2 Boutique supplémentaire

Paramètre modifiable : prix unique d'ajout d'une boutique supplémentaire. Valeur initiale : 5 000 FCFA. Le dashboard doit afficher clairement « paiement unique » et empêcher de le confondre avec un abonnement.

Le principe « première boutique gratuite » reste un paramètre métier protégé et visible.

### 4.3 Règles d'abonnement

Paramètres à administrer :
- durée de la période de grâce (valeur initiale : 7 jours) ;
- durée des périodes mensuelles et annuelles ;
- comportement après expiration ;
- mode de renouvellement autorisé par le prestataire (manuel/automatique) ;
- règles de suspension et de réactivation ;
- politique de remboursement, lorsqu'elle aura été formellement définie.

La modification de la période de grâce ne doit pas réécrire rétroactivement les échéances déjà calculées sans décision explicite et mécanisme de migration contrôlé.

### 4.4 Quotas et visibilité

Paramètres :
- limite de produits actifs par formule et par boutique ;
- limite de photos par produit ;
- règle de masquage public après retour à une formule inférieure ;
- règle de sélection stable des produits visibles ;
- limites d'import et d'ajout en lot.

Le comportement approuvé après expiration est de masquer les produits excédentaires du catalogue public, sans les supprimer. La règle exacte de sélection des produits visibles dans le quota doit encore être définie avant codage.

### 4.5 Fonctionnalités et droits

Le Super Admin doit pouvoir gérer les fonctionnalités incluses dans chaque formule (feature flags commerciaux) sans confondre ces droits avec les permissions de sécurité des rôles.

La gestion des employés est incluse dans les trois offres selon la grille approuvée. Les autorisations individuelles et l'accès par boutique restent gérés par le système de permissions, côté serveur.

Les fonctions citoyennes essentielles, la visibilité organique de base et les notifications professionnelles internes gratuites ne doivent pas pouvoir être rendues payantes par une simple modification de formule.

## 5. Interface Super Admin proposée

Créer une entrée dédiée « Paramètres commerciaux » dans le dashboard Super Admin, avec les sections :

1. **Formules et tarifs** : cartes Découverte, Essentiel, Croissance ; édition des prix mensuels/annuels et quotas.
2. **Boutiques supplémentaires** : prix unique, première boutique gratuite.
3. **Abonnements** : période de grâce, durée, renouvellement et expiration.
4. **Quotas et catalogue** : produits, photos, imports, masquage public.
5. **Fonctionnalités** : droits inclus par formule.
6. **Historique des modifications** : auteur, date, ancienne valeur, nouvelle valeur, version, motif.
7. **Aperçu public** : aperçu de la page de tarifs telle qu'elle sera présentée aux professionnels.

Pour chaque changement, présenter une prévisualisation avant/après, les boutiques ou abonnements potentiellement concernés, puis demander une confirmation explicite. Une modification de prix doit exiger une confirmation renforcée et un motif obligatoire.

## 6. Publication, prise en compte automatique et cohérence

Le système doit utiliser une configuration versionnée et publiée côté serveur.

- Toute publication crée une version immuable et horodatée.
- Les services métier lisent la dernière version publiée, avec invalidation maîtrisée des caches.
- Les pages de tarifs publiques et le dashboard professionnel utilisent la même API de configuration.
- Les routes de création, mise à jour, import, activation et réactivation de produits vérifient les quotas côté serveur.
- Les routes d'ajout/remplacement de photos vérifient la limite de photos par produit.
- Le paiement récupère le prix depuis la configuration serveur et enregistre un instantané du montant, de la devise, de la formule, de la boutique et de la version tarifaire.
- Les droits d'un abonnement actif sont calculés à partir de l'abonnement enregistré et des règles applicables ; ne jamais recalculer un paiement historique à partir du prix actuel.
- Les changements doivent être cohérents sur tous les points d'entrée : interface, API, import CSV/Excel/PDF, tâches et opérations administratives.

« Automatiquement compris par le système » signifie donc qu'une nouvelle configuration publiée devient la règle commune des services concernés, pas qu'un modèle d'IA interprète librement un texte. Les règles commerciales doivent être structurées, validées et non ambiguës.

## 7. Politique recommandée pour les changements de prix

Règle de protection recommandée, à faire approuver avant développement :

- Une modification de prix ne change jamais le montant d'une période déjà payée.
- Les nouveaux prix s'appliquent aux nouveaux achats après publication.
- Pour les renouvellements futurs, le nouveau prix s'applique à la prochaine échéance seulement si le client en a été informé et que les conditions de renouvellement le permettent ; sinon, conserver l'ancien prix jusqu'à une acceptation explicite.
- Conserver pour chaque abonnement le prix et la version tarifaire acceptés lors de l'achat.
- Ne jamais débiter automatiquement une carte à la suite d'une simple modification du tarif dans le Super Admin.
- Toute notification de changement destinée au professionnel reste dans son dashboard et gratuite.

Cette politique est une recommandation technique et commerciale, pas encore une décision approuvée.

## 8. Sécurité du Super Admin

- Accès strictement réservé au rôle Super Admin autorisé ; ne pas se fier à un contrôle d'interface.
- Vérification du rôle et de la session côté serveur sur chaque endpoint.
- Protection CSRF et validation stricte des entrées.
- Montants entiers en XOF, bornes et contrôles de cohérence.
- Confirmation renforcée pour publier, désactiver une formule, changer un prix ou une règle qui affecte les droits.
- Motif obligatoire et journal d'audit non modifiable depuis l'interface ordinaire.
- Prévoir une restauration d'une version précédente avec création d'une nouvelle version ; ne pas effacer l'historique.
- Interdire au Super Admin de modifier les montants d'une transaction déjà confirmée.
- Prévoir des tests d'accès refusé pour tout utilisateur non autorisé.

## 9. Modèle de données cible (à concevoir, non créé)

La conception D1 devra au minimum couvrir :
- catalogue des formules ;
- versions de configuration commerciale ;
- paramètres de quotas et fonctionnalités ;
- historique des publications ;
- journal d'audit des changements ;
- abonnements par boutique ;
- instantanés de prix et de conditions acceptés ;
- paiements et événements de prestataire ;
- achats uniques de boutiques supplémentaires.

Les clés étrangères doivent rattacher abonnements, achats, produits, photos et employés à une boutique précise. Les règles multi-boutiques et les contrôles d'autorisation par boutique doivent être traités ensemble.

Aucune table ni migration n'est créée par ce document.

## 10. Phasage d'intégration recommandé

| Phase | Livrable | Dépendance / contrôle |
|---|---|---|
| 0 | Inventaire complet des routes, rôles Super Admin, schémas et points d'application des quotas | Audit statique complété avant conception détaillée |
| 1 | Conception D1 versionnée et service central de configuration/droits | Schéma à faire valider avant migration |
| 2 | Interface Super Admin « Paramètres commerciaux » et API sécurisées | Maquette et permissions à valider |
| 3 | Application des règles sur produits, photos, imports, multi-boutiques et affichage public | Tests serveur et isolation par boutique |
| 4 | Abonnements, achats uniques, historique, factures et webhooks | Contrat prestataire et sandbox disponibles |
| 5 | Période de grâce, masquage, réactivation, renouvellement | Tests temporels et cas limites |
| 6 | Audit de sécurité, tests de non-régression, sauvegarde et déploiement | Approbations requises pour migration et paiement réel |

Chaque phase doit être terminée et testée avant de déclarer la fonction disponible. Le déploiement ne doit intervenir qu'après les contrôles requis.

## 11. Tests d'acceptation indispensables

1. Une modification de prix publiée apparaît sur l'écran de tarifs et est utilisée par le serveur pour le prochain achat.
2. Le navigateur ne peut pas imposer un prix inférieur ou un quota supérieur.
3. Une boutique A ne peut pas utiliser le quota ou l'abonnement de la boutique B.
4. Les limites s'appliquent de la même manière à l'ajout manuel, aux imports et aux opérations en lot.
5. Le nombre maximal de photos est vérifié côté serveur.
6. Une modification de tarif ne change pas rétroactivement un paiement ou une période payée.
7. La période de grâce respecte la durée publiée et les échéances déjà engagées.
8. Après expiration, les produits excédentaires sont masqués mais conservés.
9. Un retour à une formule supérieure restaure la visibilité dans les limites autorisées sans dupliquer les produits.
10. Un utilisateur non Super Admin ne peut ni lire ni modifier la configuration commerciale.
11. Toute publication est historisée et peut être restaurée sans effacer l'audit.
12. Les fonctions citoyennes gratuites et les notifications internes gratuites restent gratuites après tout changement de formule.

## 12. Décisions à confirmer avant développement

Les points suivants nécessitent une validation explicite :
- politique de prix pour les abonnements déjà actifs lors d'un changement de tarif ;
- sélection des produits qui restent visibles dans le quota gratuit ;
- droits de consultation et modification des produits masqués ;
- renouvellement manuel ou automatique, annulation et remboursements ;
- confirmation du niveau de sécurité supplémentaire requis pour publier des changements commerciaux ;
- prestataire de paiement et conditions contractuelles pour le Niger.

## 13. Limite de la présente étape

Cette note est un plan d'architecture et d'intégration. Aucun fichier applicatif, schéma, migration, donnée D1, paramètre Cloudflare, prestataire de paiement ou environnement de production n'a été modifié. Une autorisation explicite distincte sera demandée avant toute migration D1, action destructive, activation de paiement ou déploiement.

> **Mise à jour (avenant n°3, 30/12/2026) :** Découverte = 10 produits et 1 photo ; Essentiel = 30 produits et 2 photos ; Croissance = produits illimités et 3 photos. Les abonnements sont activés manuellement par le Super Admin avant tout paiement en ligne. Voir `docs/GRILLE_TARIFAIRE_UPK.md`.


> **Avenant n°4 (30/12/2026) :** le plafond Essentiel est désormais de 30 produits actifs par boutique (2 photos par produit). Découverte reste à 10 produits/1 photo et Croissance reste illimitée/3 photos. Les prix ne changent pas. Cette décision remplace les plafonds Essentiel antérieurs.
