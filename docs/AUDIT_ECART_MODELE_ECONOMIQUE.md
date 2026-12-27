# UPK — Audit d'écart : modèle économique et intégration professionnelle

| Champ | Valeur |
|---|---|
| Date | 27 décembre 2026 |
| Dépôt / branche | `benwahab/UPK` / `main` |
| Commit audité | `d78486c277577ed8e63768024afa36546fab7dc5` |
| Référence fonctionnelle | `docs/MODELE_ECONOMIQUE_FACTURATION.md` |
| Nature | Audit statique du code et plan d'intégration |
| Modifications applicatives | Aucune |
| Migration D1 / déploiement | Aucun |

## 1. Résumé exécutif

Le socle professionnel UPK existe déjà : comptes professionnels, fiche établissement, catalogue, disponibilité/stock, historique des modifications de stock, photos de fiche et une photo par produit, import de catalogue, recherche publique de produits, prix promotionnels et journal d'activité.

En revanche, le code est encore construit autour d'une relation **un propriétaire → une seule boutique**. Les principales routes chargent la boutique avec `WHERE owner_id = ? LIMIT 1`. Le schéma Drizzle et la migration initiale imposent aussi un index unique sur `professional_establishments.owner_id`.

Le modèle commercial validé ne peut donc pas être activé par simple ajout d'un écran. Il faut faire évoluer la couche de données, l'autorisation serveur et toutes les routes qui supposent une boutique unique, puis ajouter un moteur de droits/quota et une couche de paiement.

À la date de cet audit, aucun module de facturation, abonnement, paiement Visa/Ecobank, webhook marchand, gestion des employés par boutique ou centre de notifications professionnelles répondant aux règles validées n'a été trouvé dans l'arborescence et les fichiers inspectés.

## 2. État vérifié par fonctionnalité

| Domaine | État du code observé | Écart avec la décision validée |
|---|---|---|
| Compte professionnel | Présent via `account_applications` et Better Auth | À conserver |
| Boutique professionnelle | Une fiche par propriétaire | Passer au multi-boutiques |
| Carte / GPS boutique | Latitude, longitude, précision GPS, rattachement à une fiche publique | Chaque boutique doit conserver son GPS indépendant |
| Catalogue produits | `establishment_products` rattaché à `establishment_id` | Le rattachement par boutique est déjà un bon socle |
| Quota de 100 produits | Aucun contrôle payant/free observé dans les routes du catalogue | Ajouter quota serveur par boutique |
| Photos de boutique | `establishment_photos`, couverture + galerie | Quota actuel galerie : 8 ; à distinguer du futur abonnement photo produit |
| Photos de produit | Champ unique `photo_key` sur le produit | Ajouter plusieurs photos par produit et quotas |
| Import catalogue | Route d'import CSV existante | Elle devra respecter les quotas et permissions par boutique |
| Stock | Disponibilité, quantité, unité et historique | Garder le socle ; ajouter rappels et états de confirmation validés |
| Ventes enregistrées | Pas de journal de vente trouvé dans les migrations inspectées | Ne pas afficher de « produits les plus vendus » avant un vrai registre de ventes |
| Prix promotionnel | Migration `0050_product_sales.sql` ajoute prix remisé et date de fin | Ce n'est pas un registre de ventes ni une preuve de vente |
| Recherche publique produits | Route `/api/public-product-search`, GPS requis, disponibilité et classement distance | Ajouter filtre de confirmation récente et mode meilleur prix si non déjà présent ailleurs |
| Employés par boutique | Aucun modèle d'appartenance/permission trouvé | À créer |
| Notifications dashboard | Aucun centre de notifications professionnel dédié trouvé dans les routes inspectées | À créer ; canal dashboard uniquement |
| Paiement | Aucun modèle de commande, transaction, abonnement ou webhook trouvé | À créer après accord Ecobank/prestataire |
| Statistiques produits | Analytics générales présentes dans le dépôt, mais pas les trois métriques professionnelles validées | Ajouter les métriques agrégées distinctes |

Cette table décrit les fichiers inspectés et ne remplace pas un test fonctionnel exhaustif de chaque écran de production.

## 3. Constat technique détaillé

### 3.1 Relation propriétaire / boutique

Fichiers :
- `packages/db/src/schema.ts`, déclaration `professionalEstablishments` ;
- `packages/db/migrations/0009_professional_establishments.sql` ;
- `apps/web/src/routes/api/professional-establishment.ts` ;
- `apps/web/src/routes/api/professional-catalog.ts` ;
- `apps/web/src/routes/api/professional-photos.ts` ;
- `apps/web/src/routes/api/professional-catalog-import.ts`.

Constats :
- `professional_establishments.owner_id` est non nul ;
- le schéma Drizzle déclare `uniqueIndex("professional_establishments_owner_idx").on(table.ownerId)` ;
- la migration 0009 crée la relation initiale avec l'hypothèse explicite d'une seule fiche par compte ;
- les routes établissement, catalogue, photos et import retrouvent la fiche avec `WHERE owner_id = ? LIMIT 1` ;
- des opérations de publication/synchronisation mettent à jour la fiche publique liée à cette boutique.

Conséquence : il faudra passer d'un accès implicite « ma boutique » à un accès explicite « la boutique sélectionnée ». Chaque route devra vérifier que la boutique appartient au propriétaire ou que l'utilisateur possède une permission active sur cette boutique.

**Risque majeur :** retirer seulement l'index unique ferait choisir arbitrairement une boutique dans les requêtes `LIMIT 1`. Cela pourrait mélanger les catalogues, photos, stocks et fiches publiques. Interdiction de faire cette modification isolément.

### 3.2 Catalogue, quotas et import

Le catalogue est déjà séparé par `establishment_id`. Les routes de création, modification, archivage et import utilisent ce lien.

Aucun contrôle de 100 produits par boutique ni aucun système de droits d'abonnement n'a été trouvé dans les handlers inspectés. Le quota devra être contrôlé côté serveur lors :
- de la création d'un produit ;
- de la réactivation d'un produit archivé ;
- de chaque ligne d'import CSV ;
- de toute opération en lot ou API alternative.

L'import devra répondre précisément si le quota est atteint : nombre importé, nombre ignoré, motif et possibilité de compléter après activation d'une option. Il ne doit pas contourner le quota par import.

### 3.3 Photos

Le modèle actuel stocke une seule clé `photo_key` par produit. La route de photos remplace cette photo et programme le nettoyage R2 de l'ancienne clé. Il n'existe donc pas encore de galerie multi-photos pour chaque produit.

Les photos de la fiche établissement sont différentes : elles sont stockées dans `establishment_photos`, avec une couverture et une galerie. La route limite actuellement la galerie de la fiche à 8 photos. Ce plafond ne doit pas être confondu avec le futur quota de photos **par produit**.

L'évolution doit préserver R2, le mécanisme de nettoyage différé et la synchronisation des photos de la fiche publique. Les quotas payants ne doivent pas empêcher la lecture ni provoquer la suppression de photos existantes en cas d'expiration.

### 3.4 Stocks et ventes

Le modèle possède :
- `availability` avec `available`, `unavailable`, `on_order` ;
- `availability_updated_at` ;
- `stock_quantity` et `stock_unit` ;
- `establishment_product_stock_history`, alimenté lors des créations/modifications et initialisé par la migration 0024.

La migration 0050 appelée `product_sales` ne crée pas de ventes : elle ajoute seulement `sale_price_xof` et `sale_ends_on` pour les prix promotionnels. Aucun registre transactionnel de ventes (ticket, lignes, quantités vendues, date, boutique, auteur) n'a été trouvé dans les fichiers/migrations inspectés.

Conséquence : le compteur « produits les plus vendus » ne peut pas être calculé actuellement de façon fiable. Il faudra d'abord une fonctionnalité de vente réellement enregistrée dans UPK ou afficher l'indicateur comme indisponible.

Le décrément automatique ne sera fiable que pour les ventes enregistrées dans UPK. Les ventes réalisées hors plateforme ne sont pas connues du système.

### 3.5 Recherche publique et Ben

La route `apps/web/src/routes/api/public-product-search.ts` :
- exige une requête produit et des coordonnées GPS valides ;
- filtre les produits actifs, les établissements approuvés et la disponibilité `available` ;
- calcule la distance et trie par proximité ;
- limite les résultats à 50 ;
- garde un seul résultat produit par établissement.

À compléter selon la décision validée :
- confirmer que la date de disponibilité est récente/confirmée avant d'afficher le produit comme disponible ;
- exclure les offres non confirmées ;
- créer le classement alternatif « meilleur prix » à l'intérieur de la zone géographique sélectionnée, sans remplacer le classement de proximité ;
- comparer uniquement des produits réellement comparables (variété, marque, quantité, conditionnement) ;
- ne pas inventer de prix ni de stock.

L'implémentation du mode meilleur prix doit être vérifiée dans toutes les interfaces et toutes les routes de recherche avant de conclure qu'il est absent globalement.

### 3.6 Notifications et employés

Les alertes existantes repérées dans le code sont principalement des alertes administratives liées au compte professionnel (`alert_message`, migration 0042), pas un centre de notifications métier pour le stock, les prix et les tâches.

Aucune table d'affectation d'employés à des boutiques et aucun modèle de permissions professionnelles par boutique n'ont été trouvés dans le schéma inspecté.

À créer :
- centre de notifications D1 consultable dans le dashboard ;
- tâches affectées par boutique ;
- permissions employé par boutique et par action ;
- vues filtrées par rôle ;
- aucune notification push, SMS ou e-mail ;
- aucune facturation des notifications.

### 3.7 Paiement

Aucune table de facturation/abonnement/commande, aucun adaptateur marchand ni endpoint webhook de paiement n'a été trouvé dans les chemins professionnels inspectés.

L'intégration doit rester bloquée jusqu'à confirmation écrite d'Ecobank et/ou du prestataire acquéreur : cartes Visa locales/internationales acceptées, API, webhook signé, XOF, frais, reversement vers le compte professionnel Ecobank Niger, délais, remboursement, récurrence.

Le retour navigateur n'est jamais une preuve de paiement. Les droits ne s'activent qu'après validation serveur d'un webhook signé ou d'une vérification transactionnelle auprès du prestataire.

## 4. Architecture cible recommandée

### 4.1 Un service de contexte boutique

Toutes les routes professionnelles doivent recevoir une boutique explicite, par exemple via un identifiant opaque dans l'URL ou le corps, puis appeler un service serveur unique qui :
1. authentifie l'utilisateur ;
2. vérifie le statut du compte professionnel ;
3. charge la boutique par ID ;
4. vérifie le propriétaire ou l'affectation employé ;
5. vérifie la permission correspondant à l'action ;
6. retourne le contexte boutique et ses capacités effectives.

Ne jamais accepter un `owner_id` envoyé par le navigateur. Ne jamais faire confiance à un identifiant boutique sans contrôle d'appartenance.

### 4.2 Droits et facturation

Le catalogue tarifaire est géré côté serveur. Les prix ne sont jamais calculés à partir d'un montant transmis par le client.

Les droits effectifs sont calculés par boutique :
- 100 produits actifs gratuits ;
- option capacité produits mensuelle ou annuelle ;
- quota photo gratuit à définir ;
- option photos supplémentaires par produit mensuelle ou annuelle ;
- boutique additionnelle : achat unique.

Chaque droit a sa boutique cible, son identifiant d'option, sa période et son état. Les options produits et photos sont indépendantes.

### 4.3 Paiement

Créer une interface fournisseur neutre (création de session, vérification, signature webhook, remboursement, rapprochement), puis un adaptateur seulement après validation contractuelle. Aucun secret ne doit apparaître dans le dépôt. Utiliser une page de paiement hébergée par le fournisseur ou son composant sécurisé ; UPK ne stocke jamais les données de carte.

### 4.4 Notifications

Créer une boîte de réception interne au dashboard, gratuite et seule voie d'alerte. Les alertes de paiement et d'abonnement y figurent aussi. Aucun canal externe n'est à implémenter.

## 5. Plan de réalisation ordonné

| Phase | Travaux | Livrable vérifiable | Dépendance |
|---|---|---|---|
| 0 | Inventaire complet des requêtes `owner_id`, des écrans et des données réelles ; décision des prix/quotas manquants ; réponse Ecobank | Matrice de migration et décisions signées | Aucune |
| 1 | Contexte boutique et multi-boutiques ; migration du lien propriétaire ; sélecteur dashboard ; adaptation de toutes les routes | Plusieurs boutiques isolées sans fuite de données | Phase 0 |
| 2 | Service de droits, quota 100 produits, quota photo gratuit à fixer, import soumis aux quotas | Tests de limites par boutique | Phase 1 |
| 3 | Galerie photo par produit et limites gratuites/payantes | Tests stockage R2 et nettoyage | Phase 2 |
| 4 | Adaptateur marchand, commandes, webhooks, abonnements et achat unique | Paiement sandbox vérifié de bout en bout | Contrat fournisseur + prix |
| 5 | Comptes employés, permissions et affectations | Tests d'accès croisés | Phase 1 |
| 6 | Notifications dashboard, tâches et rappels | Aucune émission externe ; tests propriétaire/employé | Phase 1 |
| 7 | Confirmation de prix/stock, meilleur prix, statistiques et registre des ventes si approuvé | Tests de fraîcheur, comparabilité et agrégation | Phases 1–6 |

L'ordre peut être ajusté pour livrer les fondations indépendamment, mais les paiements ne doivent pas être activés avant que les identifiants boutique et les droits soient stables.

## 6. Garde-fous de migration

La phase multi-boutiques touchera des données existantes et la contrainte d'unicité de propriétaire. Avant toute migration :
- inventorier le nombre de boutiques, comptes, fiches publiques, photos, produits, services et stocks ;
- vérifier les boutiques sans fiche publique ou avec lien incohérent ;
- sauvegarder D1 et vérifier la restauration ;
- établir le mapping exact des propriétaires existants ;
- préparer migration et retour arrière ;
- tester sur une copie des données, jamais avec de fausses boutiques dans la production ;
- vérifier que chaque route lit/écrit la boutique ciblée ;
- demander une autorisation explicite distincte avant toute migration D1 ou action destructive.

La documentation ou l'audit ne vaut pas autorisation de migration.

## 7. Tests de sécurité et de non-régression

Minimum obligatoire :
- un propriétaire avec trois boutiques, catalogues et stocks distincts ;
- un deuxième propriétaire inaccessible au premier ;
- un employé affecté à une seule boutique ;
- tentative d'accès à une autre boutique en modifiant l'ID ;
- quota produit contrôlé en API directe, import et réactivation ;
- quota photo contrôlé sur chaque produit ;
- paiements falsifiés, doublons webhook, mauvais montant/devise, signature invalide ;
- expiration d'abonnement sans suppression des données ;
- notifications strictement internes au dashboard ;
- recherche GPS, proximité, meilleur prix et offres non confirmées ;
- aucun historique individuel d'utilisateur révélé dans les statistiques.

## 8. Décisions encore nécessaires avant le code commercial

1. Prix unique d'une boutique supplémentaire.
2. Paliers et tarifs mensuel/annuel pour produits au-delà de 100.
3. Quota gratuit de photos par produit et plafond payant.
4. Tarifs mensuel/annuel pour les photos supplémentaires.
5. Renouvellement automatique ou manuel, délai de grâce, remboursement.
6. Règles de comptage des produits archivés/inactifs.
7. Confirmation écrite d'Ecobank et identification du fournisseur technique.
8. Permissions précises des employés.
9. Fréquence des rappels dans le dashboard.
10. Définition d'une vente enregistrée dans UPK et du flux de vente associé.

## 9. Limites de cet audit

- Audit statique des sources et migrations listées, pas un audit exhaustif de chaque écran sur navigateur.
- Pas d'accès ni de requête à la base de production dans le cadre de ce travail.
- Pas de migration, aucun paiement réel, aucune configuration de prestataire.
- L'absence d'un résultat dans une recherche de code n'est pas une preuve universelle d'absence : chaque phase doit commencer par une vérification ciblée des routes et composants concernés.
- Les éléments « non trouvés » doivent être revalidés avant le début de leur phase d'implémentation.

## 10. Consigne aux outils suivants

Lire ce document avec `docs/MODELE_ECONOMIQUE_FACTURATION.md`, `docs/AI_HANDOFF.md`, `AGENTS.md` et `docs/CONCEPTION_STOCKS_PRODUITS.md`. Commencer par la phase 0. Ne pas coder les paiements tant que les tarifs et le fournisseur ne sont pas confirmés. Ne pas exécuter de migration D1 sans autorisation explicite du propriétaire.
