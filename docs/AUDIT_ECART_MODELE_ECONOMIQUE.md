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
| Quota de 50 produits | Aucun contrôle payant/free observé dans les routes du catalogue | Ajouter quota serveur par boutique |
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

Aucun contrôle de 50 produits par boutique ni aucun système de droits d'abonnement n'a été trouvé dans les handlers inspectés. Le quota devra être contrôlé côté serveur lors :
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
- 50 produits actifs gratuits ;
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
| 2 | Service de droits, quota 50 produits, quota photo gratuit à fixer, import soumis aux quotas | Tests de limites par boutique | Phase 1 |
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


## 11. Phase 0 — inventaire approfondi des dépendances (2026-12-27)

### 11.1 Toutes les routes professionnelles identifiées

| Fichier | Dépendance actuelle | Adaptation nécessaire |
|---|---|---|
| `api/professional-establishment.ts` | Charge, crée, modifie et synchronise la boutique par `owner_id`; plusieurs lectures utilisent `LIMIT 1` | Exiger un `establishment_id` explicite pour les opérations ciblant une boutique ; conserver une sélection par défaut uniquement si elle est déterministe et contrôlée |
| `api/professional-catalog.ts` | Résout la boutique du propriétaire puis filtre produits/services par `establishment_id` | Résoudre le contexte boutique et vérifier la permission pour chaque action |
| `api/professional-photos.ts` | Résout la boutique par propriétaire ; photos de boutique et photo produit filtrées par boutique | Même contexte boutique ; préserver les contrôles d'appartenance des produits/photos et le nettoyage R2 |
| `api/professional-catalog-import.ts` | Résout une seule boutique ; crée/met à jour les produits par établissement | Ajouter le contexte boutique et appliquer le quota sur chaque ligne importée |
| `api/professional-reports.ts` | Les signalements sont retrouvés par `places.owner_id` | Agréger par propriétaire pour la vue globale ; filtrer par boutique quand le rapport concerne une boutique précise |
| `api/public-professional-details.ts` | Lecture publique à partir du lieu lié à une fiche professionnelle | Garder une fiche publique par boutique et garantir que le lien place ↔ boutique reste unique |
| `api/public-product-search.ts` | Jointure produit → boutique → demande professionnelle ; recherche publique | Conserver l'identité boutique dans les résultats et ajouter ultérieurement le mode meilleur prix sans altérer le tri proximité |
| `api/admin/professional-establishments.ts`, `api/admin/professionals.ts` | Outils administratifs de gestion des comptes/fiches | Vérifier les vues globales, les actions de suspension et les décomptes avec plusieurs boutiques par propriétaire |

### 11.2 Couche données et relations à préserver

- `professional_establishments.owner_id` est actuellement non nul et unique ; la suppression de l'unicité est une évolution de schéma, pas une simple correction de requête.
- `establishment_products.establishment_id`, `establishment_services.establishment_id`, `establishment_photos.establishment_id`, `establishment_product_stock_history.establishment_id` et `professional_activity_log.establishment_id` fournissent déjà l'isolation par boutique.
- `professional_establishments.place_id` est unique dans le schéma Drizzle et la migration 0009 : cette contrainte protège l'association d'une fiche publique à une seule boutique et doit être conservée, sauf décision technique démontrant un autre modèle.
- `places.owner_id` est un propriétaire de lieu, pas un identifiant de boutique. Les rapports et tableaux de bord qui utilisent ce champ ne peuvent donc pas être considérés comme des vues multi-boutiques sans définir explicitement la relation avec `professional_establishments.place_id`.
- Les photos de boutique sont liées à l'identifiant de boutique et les produits conservent leur propre `photo_key`. Les clés R2 ne doivent jamais être copiées entre boutiques.

### 11.3 Interface professionnelle

Le fichier `apps/web/src/routes/$locale/espace-pro.tsx` contient le tableau de bord et affiche encore le message « Ce compte gère un seul établissement. Chaque annexe doit disposer de son propre compte et de sa propre position GPS. ».

Le changement d'interface devra donc remplacer cette règle par :
- une vue globale du propriétaire ;
- un sélecteur de boutique explicite ;
- une action « Ajouter une boutique » ;
- un formulaire GPS distinct pour chaque nouvelle boutique ;
- un état vide clair pour un compte sans boutique ;
- une indication visible de la boutique active dans les écrans catalogue, stock, photos et rapports.

Le sélecteur ne doit pas seulement changer le nom affiché : toutes les lectures et écritures API doivent recevoir l'identifiant de la boutique active.

### 11.4 Tests et limites de couverture

- Le dépôt possède des tests D1 pour les comptes professionnels (`packages/api/src/professional-accounts.d1.test.ts`) et des tests unitaires correspondants, mais aucun test multi-boutiques ou de séparation de données entre deux boutiques d'un même propriétaire n'a été identifié dans les fichiers ciblés.
- Le script de test de `apps/web` exécute actuellement des tests ciblés de sécurité, météo, carte et politique d'exploration ; il ne lance pas de tests dédiés aux routes professionnelles.
- Le monorepo expose `pnpm test`, `pnpm typecheck`, `pnpm build` et `pnpm e2e`. Ces commandes n'ont pas été exécutées dans cette phase de lecture distante.
- L'audit n'a pas interrogé la D1 de production : aucun chiffre de boutiques, produits, photos ou liens orphelins ne peut être affirmé à partir de cette phase.

### 11.5 Stratégie de migration — proposition, non exécutée

1. **Inventaire réel en lecture seule** : compter les propriétaires professionnels, boutiques, liens `place_id`, produits, services, photos et stocks ; relever les anomalies sans modifier les lignes.
2. **Snapshot et correspondance** : pour chaque boutique existante, conserver son ID actuel ; ne pas recréer ni déplacer les produits, photos ou stocks. Le propriétaire existant reste propriétaire de cette boutique.
3. **Nouvelle boutique** : générer un nouvel ID, rattacher explicitement au propriétaire authentifié, collecter un nouveau GPS et créer son propre lieu public selon les règles de publication existantes.
4. **Contrainte** : remplacer l'index unique propriétaire par un index non unique après adaptation des accès et tests ; garder l'unicité de `place_id`.
5. **Compatibilité** : pendant la transition, une requête sans identifiant boutique ne doit jamais choisir silencieusement une ligne arbitraire. Elle peut rediriger vers la boutique principale uniquement si une règle de sélection stable est définie et contrôlée côté serveur.
6. **Vérification** : comparer avant/après les comptes et relations ; vérifier qu'aucun produit, service, photo, historique ou lieu public n'a changé de boutique.
7. **Retour arrière** : préparer une stratégie qui ne supprime aucune boutique ajoutée ; ne pas rétablir une unicité propriétaire tant que plusieurs boutiques existent. La procédure de rollback doit donc être définie avant l'application.

Aucune de ces étapes n'a été exécutée sur la D1. Le mapping réel reste à produire à partir d'une lecture autorisée de la base, puis à faire valider avant toute migration.

### 11.6 Décisions et prérequis qui bloquent encore la phase d'implémentation

- Les tarifs exacts des boutiques supplémentaires, des capacités produits et des photos restent à fixer.
- Les règles de comptage des produits actifs/inactifs et la durée de grâce restent à fixer.
- Les permissions détaillées des employés par boutique restent à spécifier.
- Les fréquences de rappel restent à confirmer ; les notifications restent exclusivement internes et gratuites.
- Le flux de vente à enregistrer dans UPK reste à concevoir avant toute statistique « plus vendus » ou décrément automatique de stock.
- Le prestataire d'acquisition Visa, ses conditions, ses webhooks et le reversement Ecobank ne sont pas confirmés contractuellement.

**Conclusion phase 0 statique :** les dépendances applicatives et le plan de migration logique sont maintenant recensés. La partie « inventaire réel des données » et la validation commerciale/fournisseur restent ouvertes. Aucun code applicatif, aucune donnée D1 et aucun déploiement n'ont été modifiés.


### 11.7 Inventaire réel D1 de production — lecture seule (2026-12-27)

**Base interrogée :** base Cloudflare D1 nommée `upk` (et non les bases des autres projets). Les requêtes exécutées sont exclusivement des lectures SQL ; les métadonnées D1 indiquent une taille de fichier de 53 432 320 octets. Le catalogue SQLite interrogé directement expose 65 tables/vues applicatives et techniques.

**Comptages observés au moment de l'audit :**

| Élément | Nombre |
|---|---:|
| Boutiques professionnelles (`professional_establishments`) | 1 |
| Propriétaires distincts | 1 |
| Produits | 1 |
| Services | 1 |
| Photos de boutique (`establishment_photos`) | 6 |
| Lignes d'historique de stock | 1 |
| Boutiques sans `place_id` | 0 |

**Contrôles de cohérence :**

- Aucun produit sans boutique correspondante.
- Aucun service sans boutique correspondante.
- Aucune photo sans boutique correspondante.
- Aucune ligne d'historique sans produit ou boutique correspondante.
- Aucun lien boutique → lieu pointant vers un lieu inexistant.
- Une seule boutique par propriétaire actuellement ; le maximum observé est donc une.
- Le seul produit observé est marqué `available`.

**Conséquence pour la migration :** le jeu de données professionnel actuellement présent est très réduit. La migration devra néanmoins conserver l'identifiant actuel de la boutique, son `place_id`, son produit, son service, ses six photos et sa ligne d'historique de stock sans recréation ni déplacement. Les contrôles d'orphelins devront être rejoués après migration et comparés à ces valeurs de référence.

**Limites :** ces chiffres sont un instantané au moment de la lecture, pas une garantie permanente ; ils ne préjugent pas des fichiers objets présents dans R2 ni de toutes les données non professionnelles. Aucun contenu personnel (nom, email, téléphone ou coordonnées précises) n'a été extrait ou consigné dans cette documentation. Aucun changement D1 n'a été effectué.

**Statut phase 0 :** l'inventaire D1 en lecture seule est maintenant réalisé. Les éléments encore bloquants sont les décisions tarifaires qui restent à finaliser et la confirmation contractuelle du prestataire Visa/Ecobank. L'implémentation multi-boutiques n'est pas commencée.


### 11.8 Vérification documentaire du paiement Ecobank/Visa (2026-12-27)

**Sources publiques consultées :**
- Page Ecobank e-commerce : https://ecobank.com/cf/commercial-banking/ecommerce
- Page Ecobank Niger — paiements et transferts : https://ecobank.com/ne/personal-banking/payments-transfers
- Coordonnées officielles Ecobank Niger : https://www.ecobank.com/group/contact

**Ce qui est publiquement établi :**
- Ecobank présente une offre e-commerce destinée à ses clients entreprises et cite des prestataires tiers tels que iPay, Flutterwave et DPO ; la page évoque également les paiements par carte, Mobile Money et EcobankPay.
- La page demande de sélectionner le pays pour vérifier les services disponibles et indique que certaines solutions peuvent ne pas être disponibles dans un pays donné. Elle ne constitue donc pas une confirmation que chaque prestataire ou l'acquisition Visa e-commerce est disponible pour un marchand UPK domicilié au Niger.
- La page Ecobank Niger publique présente les paiements par carte en TPE, les paiements en ligne via Ecobank Online et les services mobiles, mais les éléments consultés ne décrivent pas un contrat d'acquisition e-commerce Visa, une API marchande, des webhooks, des frais ou un calendrier de reversement pour UPK.
- La page EcobankPay décrit des paiements QR et mentionne Visa/Mastercard dans le parcours de paiement, mais cela ne prouve pas l'existence d'une API de paiement web intégrable à UPK ni les conditions d'encaissement et de reversement du compte UPK.

**Conclusion prudente :** le modèle souhaité (carte Visa, puis reversement vers un compte professionnel Ecobank Niger) paraît être une piste à instruire, mais il n'est pas confirmé pour UPK. Il serait incorrect de promettre qu'une carte Visa quelconque sera acceptée ou que les fonds arriveront automatiquement sur le compte Ecobank sans contrat marchand et confirmation du prestataire acquéreur.

**Questions à poser par écrit à Ecobank Niger :**
1. Le compte professionnel UPK peut-il être activé comme compte de règlement pour des paiements e-commerce collectés par carte Visa ?
2. L'acquisition e-commerce Visa est-elle ouverte aux sociétés enregistrées au Niger, et les cartes Visa émises hors UEMOA ou à l'international sont-elles acceptées ?
3. Quel prestataire/acquéreur est effectivement activable au Niger parmi les partenaires proposés, et qui signe le contrat marchand ?
4. Le reversement est-il automatique vers le compte Ecobank Niger du marchand ? Sous quel délai, dans quelle devise, avec quels frais, retenues et seuils ?
5. Existe-t-il une API serveur, un environnement sandbox, une documentation d'intégration et des webhooks signés pour les paiements ponctuels et récurrents ?
6. Les abonnements mensuels/annuels peuvent-ils être débités automatiquement, ou faut-il demander au client de renouveler manuellement ?
7. Quels documents KYC, RCCM/NIF et justificatifs sont requis ?

**Contact public affiché par Ecobank pour le Niger :** Angle Boulevard de la Liberté et Rue des Bâtisseurs, BP 13 804, Niamey ; tél. +227 20 73 71 81/82. Demander à être orienté vers la banque commerciale / équipe e-commerce ou monétique. Ces coordonnées sont celles de la page groupe officielle ; vérifier avant déplacement.

Aucun compte bancaire n'a été consulté, aucun contrat demandé ou signé, aucun prestataire choisi et aucun paiement testé. Cette recherche documentaire ne modifie pas l'état de réalisation du projet.


## 11.9 Grille tarifaire approuvée (2026-12-27)

La grille tarifaire est désormais approuvée par le propriétaire. Source de vérité : `docs/GRILLE_TARIFAIRE_UPK.md`.

| Offre | Prix mensuel | Prix annuel | Produits actifs/boutique | Photos/produit |
|---|---:|---:|---:|---:|
| Découverte | Gratuit | Gratuit | 50 | 1 |
| Essentiel | 2 500 FCFA | 30 000 FCFA | 500 | 3 |
| Croissance | 5 000 FCFA | 60 000 FCFA | 1 000 | 5 |

Autres règles approuvées : première boutique gratuite ; boutique supplémentaire 5 000 FCFA en paiement unique ; annuel sans remise (12 mensualités) ; photos incluses dans les forfaits ; gestion des employés dans les trois offres ; période de grâce de 7 jours ; après expiration, retour à Découverte et masquage public des produits excédentaires sans suppression ; notifications gratuites et uniquement dans le dashboard.

Cette décision ferme les questions tarifaires qui étaient ouvertes dans les sections précédentes. Les précisions opérationnelles (sélection des produits visibles, renouvellement/annulation/remboursement, permissions détaillées et calcul exact des échéances) restent à spécifier avant codage.

L'audit technique antérieur reste valable : les fonctionnalités de facturation, quotas et multi-boutiques ne sont pas réputées implémentées par leur seule approbation. Cette mise à jour est documentaire uniquement : aucun code, schéma ou contenu D1 n'a été modifié et aucun paiement n'a été activé.


## 11.10 Pilotage des tarifs et règles commerciales par le Super Admin

Le propriétaire demande que les tarifs et paramètres commerciaux puissent être modifiés depuis le dashboard Super Admin et que le système applique automatiquement chaque configuration publiée. Le plan détaillé est dans `docs/PLAN_PILOTAGE_COMMERCIAL_SUPER_ADMIN.md`.

**Constat statique limité :** les répertoires administratifs consultés contiennent déjà des pages de gestion (professionnels, statistiques, modération, supervision, etc.) et des API admin. Dans les listes de routes consultées, aucun module clairement dédié à la configuration centralisée des tarifs et quotas n'a été identifié. Cette vérification n'est pas une preuve exhaustive de l'absence de tout mécanisme ailleurs dans le dépôt.

**Architecture recommandée :** registre D1 versionné de configuration commerciale ; service serveur central de tarification et d'éligibilité ; API Super Admin strictement autorisées ; aperçu avant/après ; confirmation renforcée et motif pour les changements sensibles ; journal d'audit immuable ; version publiée consommée par toutes les routes de produits, photos, imports, abonnements et paiements ; API commune pour les prix affichés dans les interfaces.

Le navigateur ne doit jamais faire autorité sur les prix et quotas. Le système doit appliquer une même configuration à toutes les voies d'accès, sans valeurs tarifaires codées en dur. « Comprendre automatiquement » signifie charger et appliquer des paramètres structurés, validés et versionnés ; il ne s'agit pas de laisser un modèle interpréter librement des consignes textuelles.

Le plan propose de protéger les périodes déjà payées : une modification de prix ne doit jamais modifier rétroactivement une transaction ou une période en cours. La politique applicable aux renouvellements futurs reste à approuver avant développement.

**Statut :** plan documenté uniquement. Aucune interface, API, table D1, migration ou règle applicative de tarification n'a été créée ou modifiée.


## 11.11 Vérification du code après intégration initiale (2026-12-27)

Les fichiers applicatifs consultés sur `main` confirment désormais les éléments suivants :

- La page Super Admin `apps/web/src/routes/$locale/admin/parametres-commerciaux.tsx` et l'API `apps/web/src/routes/api/admin/commercial-settings.ts` existent.
- `apps/web/src/lib/commercial-config.server.ts` lit la configuration structurée `commercial_pricing` dans `site_content`, avec validation serveur et valeurs par défaut conformes à la grille approuvée.
- Le catalogue manuel et l'import CSV consultent cette configuration, mais appliquent uniquement le plafond Découverte, faute d'abonnements rattachés à chaque boutique.
- La route `professional-catalog.ts` résout encore l'établissement par propriétaire avec `WHERE owner_id = ? LIMIT 1`.
- L'import CSV fait de même. La route établissement et la route photos utilisent également l'établissement résolu par propriétaire.
- La migration `0009_professional_establishments.sql` crée toujours `professional_establishments_owner_idx` en UNIQUE. Ne pas supprimer cet index avant adaptation de tous les points d'accès et contrôle serveur du magasin sélectionné.
- Les produits conservent une seule colonne `photo_key`. Les photos de couverture/galerie de l'établissement sont gérées séparément dans `establishment_photos`; elles ne constituent pas les photos d'un produit.
- La route de photos produit remplace actuellement la photo unique et place l'ancienne clé R2 dans la file de nettoyage. Le futur modèle multi-photos devra conserver les objets et leur association pendant le backfill.
- Le moteur d'abonnement, le paiement et le masquage public selon les droits effectifs ne sont pas encore opérationnels.

**Conséquence :** l'étape suivante doit être une adaptation cohérente des routes et des autorisations par boutique, puis une migration additive de données et de schéma. Une migration supprimant l'unicité propriétaire maintenant rendrait les routes ambiguës et pourrait exposer le mauvais catalogue. Aucune migration n'a été exécutée dans cette étape.


## 11.12 Avenant commercial approuvé — 27 décembre 2026

Le propriétaire a remplacé le quota Découverte de 100 par **50 produits actifs gratuits par boutique**. Au-delà, un abonnement payant est requis. Les capacités payantes restent Essentiel 500 produits (2 500 FCFA/mois ou 30 000 FCFA/an) et Croissance 1 000 produits (5 000 FCFA/mois ou 60 000 FCFA/an). Le quota photo est désormais **1 photo par produit dans toutes les formules** ; les offres payantes n'augmentent plus le nombre de photos. Le paiement unique de boutique supplémentaire reste 5 000 FCFA et chaque boutique dispose indépendamment de ses 50 produits gratuits. Cet avenant prévaut sur les anciens tableaux et paragraphes de cet audit. Les tarifs et autres règles déjà approuvés restent inchangés.

## 12. Avenant n°2 et état après audit du 27 décembre 2026

Photos par produit : **1 / 3 / 5** (Découverte / Essentiel / Croissance). Les tableaux 11.9 et 11.12 sont remplacés par `docs/GRILLE_TARIFAIRE_UPK.md`.

Audit du multi-boutiques poussé le 27/12 : autorisation par boutique saine (refus par défaut), typecheck et lint verts. Manques constatés : employé non bloqué si le propriétaire est suspendu ; parcours « Ajouter une boutique » absent ; tests d'isolation uniquement simulés ; `photoLimit` imposé à 1 dans la validation ; migration 0051 non appliquée en production (déploiements bloqués par le garde-fou).
