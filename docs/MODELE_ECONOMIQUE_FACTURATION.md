# UPK — Modèle économique, gestion multi-boutiques, facturation et paiements

| Champ | Valeur |
|---|---|
| Projet | Univers Pk (UPK) |
| Version | 1.1 |
| Date | 27 décembre 2026 |
| Statut | Décisions fonctionnelles validées ; intégration technique partielle ; multi-boutiques et abonnements non réalisés |
| Référence | Dépôt `benwahab/UPK`, branche `main` |
| Stack de référence | Cloudflare Workers, D1, R2, TanStack Start, tRPC, Drizzle |
| Périmètre géographique actuel | Niger uniquement |

> **Règle de lecture pour les IA et développeurs :** ce document consigne les décisions validées par le propriétaire et la proposition d'architecture pour les réaliser. Il ne constitue pas la preuve que les fonctionnalités sont déjà présentes dans le code. Ne jamais présenter une fonctionnalité décrite ici comme implémentée avant inspection du code et tests correspondants.

## 1. Objectif et portée

Définir un modèle économique durable pour UPK, sans rendre payants l'accès public essentiel, la recherche, la géolocalisation, la carte ou la navigation. Décrire également la gestion de plusieurs boutiques par un même compte professionnel, les quotas indépendants par boutique, les employés, les notifications internes, la fiabilité des stocks, les statistiques et la facturation.

Ce document complète les cahiers des charges et documents techniques existants. Pour le modèle multi-boutiques, il remplace les anciennes règles documentaires indiquant qu'un compte professionnel ne peut gérer qu'une seule fiche établissement, notamment la règle initiale de `docs/ESPACES_PROFESSIONNELS.md`. Toute contradiction doit être résolue en faveur des décisions plus récentes consignées ici et dans `docs/AI_HANDOFF.md`.

### 1.1 Hors périmètre de cette validation

- Aucun changement de code, migration D1, configuration Cloudflare ou activation de paiement n'est autorisé par la seule validation de ce document.
- Aucun prestataire de paiement n'est encore contractuellement choisi.
- La grille tarifaire des abonnements produits est approuvée (section 4.1).
- Photos par produit : 1 (Découverte), 3 (Essentiel), 5 (Croissance), selon l'avenant n°2 ; aucun supplément photo séparé.
- Les fréquences précises des rappels automatiques restent à définir.
- Les paiements des réservations, commandes ou achats de produits entre citoyens et commerces ne font pas partie de ce modèle. Ici, les paiements concernent les options professionnelles UPK.

## 2. Principes économiques non négociables

### 2.1 Gratuité de l'accès citoyen

Restent gratuits pour le public :
- la recherche publique ;
- l'accès à la carte et aux informations publiques essentielles ;
- la géolocalisation et la découverte par proximité ;
- les itinéraires et la navigation ;
- la consultation des fiches publiques de lieux et des informations essentielles ;
- la recherche de produits et les résultats de proximité ;
- le mode de comparaison du meilleur prix, dans le périmètre géographique choisi ;
- l'utilisation de Ben pour rechercher et consulter les informations publiques UPK.

Ne jamais conditionner ces fonctions à un abonnement citoyen, à un paiement, à une carte bancaire ou à un portefeuille mobile.

### 2.2 Sources de revenus autorisées

Les revenus peuvent provenir de :
1. fonctionnalités professionnelles facultatives et abonnements SaaS ;
2. frais uniques pour l'ajout de boutiques supplémentaires ;
3. emplacements sponsorisés clairement identifiés, sans fausser le classement organique par proximité ;
4. contrats avec municipalités, institutions, ONG et partenaires ;
5. licences API et intégrations professionnelles/entreprises ;
6. rapports territoriaux et analyses agrégées et anonymisées.

Ne jamais vendre les données personnelles, les historiques individuels de recherche ou les historiques de localisation précise des utilisateurs. Les statistiques territoriales doivent être agrégées et ne pas permettre de réidentifier une personne.

La visibilité de base d'une fiche professionnelle sur la carte et les fonctions publiques essentielles ne doivent pas devenir payantes.

## 3. Compte professionnel et modèle multi-boutiques

### 3.1 Un compte propriétaire, plusieurs boutiques

Un compte professionnel unique peut gérer plusieurs boutiques. Le propriétaire n'a pas à créer un nouveau compte ni à se déconnecter pour passer d'une boutique à l'autre.

Le dashboard présente :
- une vue globale des boutiques appartenant au propriétaire ;
- un sélecteur de boutique ;
- une vue détaillée indépendante pour la boutique sélectionnée ;
- une action « Ajouter une boutique » ;
- une vue des droits, abonnements et paiements de chaque boutique.

Chaque boutique possède :
- son propre identifiant stable ;
- son nom, sa catégorie et sa fiche publique ;
- ses coordonnées GPS exactes, son adresse et sa zone ;
- ses contacts, horaires, description et photos ;
- son propre catalogue de produits/services ;
- ses prix, disponibilités et stocks ;
- ses limites gratuites et ses options payantes ;
- ses abonnements et son historique de facturation.

Un même produit peut être proposé dans plusieurs boutiques, mais chaque boutique possède sa propre fiche produit, son propre prix, sa propre disponibilité et son propre stock. Aucune quantité ni aucun prix ne doit être partagé automatiquement entre boutiques.

Chaque boutique apparaît comme un établissement distinct sur la carte publique, à sa propre position GPS.

### 3.2 Ajout d'une boutique

Le parcours prévu :
1. le propriétaire choisit « Ajouter une boutique » dans son dashboard ;
2. UPK affiche clairement le prix unique, les conditions et le caractère non récurrent de l'achat ;
3. le propriétaire confirme l'achat ;
4. après confirmation serveur du paiement, UPK autorise la création de la boutique ;
5. le propriétaire renseigne les informations de la boutique et capture ses coordonnées GPS sur place ;
6. la nouvelle boutique est rattachée explicitement au compte propriétaire ;
7. la boutique reçoit son identifiant, son catalogue vide, ses quotas gratuits et son dashboard propre.

Ne jamais rattacher une boutique à un compte sur la seule base d'un nom, d'un numéro de téléphone ou d'une similarité de fiche. L'association doit être établie par l'identité authentifiée du propriétaire et une relation explicite en base.

**Nature du paiement :** paiement unique par boutique supplémentaire. Il ne s'agit pas d'un abonnement et aucun renouvellement ne doit être déclenché pour l'achat de la boutique. Le montant approuvé est de **5 000 FCFA**.

La première boutique incluse dans le compte reste gratuite. Les modalités de migration des comptes existants et de comptage de leur première boutique devront être établies avant l'activation de la facturation.

## 4. Quotas et options payantes par boutique

### 4.1 Produits

- Chaque boutique dispose de **50 produits actifs gratuits**.
- Au-delà de 50 produits actifs, un abonnement payant est nécessaire pour augmenter la capacité.
- Les offres sont indépendantes et facturées par boutique, jamais mutualisées entre les boutiques d'un même propriétaire.

| Formule | Prix mensuel | Prix annuel | Produits actifs maximum par boutique | Photos par produit |
|---|---:|---:|---:|---:|
| Découverte | Gratuit | Gratuit | 50 | 1 |
| Essentiel | 2 500 FCFA | 30 000 FCFA | 500 | 3 |
| Croissance | 5 000 FCFA | 60 000 FCFA | 1 000 | 5 |

Le tarif annuel est exactement égal à 12 mensualités, sans remise implicite. Le Super Admin peut modifier les tarifs, les quotas de produits, le coût d'une boutique supplémentaire et la durée de grâce depuis son dashboard ; toute modification publiée est validée côté serveur et devient la configuration de référence. Les plafonds photo (1 / 3 / 5) sont validés côté serveur.

Exemple : avec trois boutiques, le propriétaire dispose de 50 produits actifs gratuits dans chacune, soit 150 au total. Un abonnement souscrit pour la boutique 2 ne modifie ni le quota ni les droits des boutiques 1 et 3.

Le contrôle du quota doit être fait côté serveur et dans la même transaction logique que la création/réactivation du produit. Un contrôle uniquement dans l'interface est insuffisant. Définir précisément si les produits archivés/inactifs consomment un emplacement ; recommandation technique : le quota porte sur les produits actifs, avec règles anti-contournement et réactivation contrôlée.

### 4.2 Photos par produit

- Découverte autorise **1 photo par produit**, Essentiel **3**, Croissance **5** (avenant n°2).
- Les photos de la fiche établissement (galerie) sont distinctes des photos des produits et ne doivent pas être confondues avec ce quota.
- L'API doit refuser côté serveur toute photo au-delà du plafond de la formule, même si l'interface masque déjà cette possibilité.

### 4.3 Identifiants fonctionnels de facturation proposés

Ces identifiants sont des propositions de conception, non des codes déjà présents dans le dépôt :
- `STORE_EXTRA_LIFETIME` : achat unique d'une boutique supplémentaire ;
- `STORE_PRODUCT_PLAN` : abonnement Essentiel ou Croissance pour augmenter le plafond de produits actifs d'une boutique.

Les droits d'abonnement sont propres à chaque boutique. L'achat d'une boutique supplémentaire ne comprend pas automatiquement un abonnement payant.

### 4.4 Mensuel et annuel

Pour les abonnements récurrents de capacité produits :
- proposer un paiement mensuel ;
- proposer un paiement annuel couvrant 12 mois ;
- afficher avant paiement le montant total, la durée, la date de début, la prochaine échéance et les conditions de renouvellement ;
- ne jamais inscrire un utilisateur à un renouvellement récurrent sans consentement explicite ;
- rendre visible le statut et la date d'expiration dans le dashboard.

Une période de grâce de **7 jours** est approuvée après l'échéance. Pendant cette période, les droits payants restent disponibles. Après 7 jours sans renouvellement confirmé, la boutique revient à Découverte. Ne pas supprimer les produits, photos ou données si un abonnement expire. Bloquer les ajouts dépassant le quota gratuit et permettre au professionnel de réduire son usage ou de renouveler son option.

## 5. Employés et permissions

La gestion des employés est une fonctionnalité avancée du dashboard professionnel.

- Chaque employé dispose de ses propres identifiants de connexion.
- Le compte employé est lié explicitement à l'entreprise/propriétaire.
- Le propriétaire attribue à chaque employé une ou plusieurs boutiques précises.
- Les droits sont définis par boutique et par tâche.
- Le propriétaire conserve tous les droits sur toutes ses boutiques.
- Un employé affecté à la boutique A ne peut pas consulter ou modifier les données privées de la boutique B, sauf autorisation explicite.
- Seul le propriétaire gère les boutiques, les employés, les invitations, les rôles et les révocations.

Exemples de permissions distinctes :
- consulter les produits ;
- créer/modifier les produits ;
- modifier les prix ;
- modifier les quantités et disponibilités ;
- consulter les statistiques ;
- effectuer les tâches de confirmation demandées.

Toutes les autorisations sont vérifiées côté serveur à chaque lecture et écriture. Masquer un bouton dans l'interface n'est jamais une mesure de sécurité suffisante. Les opérations sensibles sont journalisées avec l'acteur, la boutique, l'action et l'horodatage.

Les permissions exactes et les rôles prédéfinis restent à détailler au moment de l'implémentation.

## 6. Notifications et rappels

### 6.1 Canal unique

**Toutes les notifications UPK destinées aux professionnels restent exclusivement dans le tableau de bord professionnel.**

Interdictions explicites :
- aucune notification push sur téléphone ;
- aucun SMS ;
- aucun e-mail d'alerte ;
- aucun canal externe de notification ;
- aucune notification payante.

Les notifications sont gratuites pour tous les professionnels, sans distinction entre formule gratuite et abonnement payant.

### 6.2 Types de notifications

Le centre de notifications du dashboard peut contenir :
- stock faible ;
- rupture de stock ;
- disponibilité à confirmer ;
- prix à confirmer ;
- produit ou fiche à actualiser ;
- tâche attribuée à un employé ;
- échéance d'une option payante ou d'un abonnement ;
- paiement réussi, échoué ou à vérifier ;
- abonnement arrivé à expiration ou renouvellement nécessaire.

Les alertes de paiement sont elles aussi consultables dans le dashboard ; elles ne doivent pas déclencher de SMS, e-mail ou push.

### 6.3 Visibilité

- Le propriétaire voit les notifications de toutes ses boutiques et peut filtrer par boutique.
- Un employé voit uniquement les notifications et tâches liées aux boutiques et responsabilités qui lui ont été attribuées.
- Les notifications restent consultables après la première connexion et disposent d'un état (non lue/lue, ouverte/traitée selon le type).
- Les rappels et tâches ne doivent pas être facturés.

Les fréquences (quotidienne, hebdomadaire ou autre) ne sont pas encore décidées. Elles doivent être paramétrables et ne doivent pas être présentées comme des règles validées avant accord du propriétaire.

## 7. Fiabilité des prix, disponibilités et stocks

Chaque boutique gère son propre stock.

Règles validées :
- état de disponibilité par produit ;
- quantité et unité propres à chaque boutique ;
- alerte de stock faible et de rupture ;
- rappels de confirmation de la disponibilité ;
- rappels de confirmation des prix ;
- possibilité d'attribuer les tâches de stock aux employés autorisés ;
- exclusion temporaire des offres non confirmées des comparaisons de prix de Ben jusqu'à reconfirmation ;
- priorité aux offres récemment confirmées ;
- si aucune offre fiable n'est confirmée, Ben le dit clairement au lieu d'affirmer qu'un produit est disponible ou qu'un prix est actuel.

Statuts fonctionnels envisagés : confirmé, à confirmer, indisponible. Le détail des durées de validité et des règles d'expiration doit être fixé avant codage.

La décrémentation automatique du stock ne peut concerner que les ventes enregistrées dans UPK. Une vente réalisée en dehors d'UPK est inconnue du système, sauf mise à jour manuelle ou intégration ultérieure. Ne jamais prétendre que le stock est automatiquement exact pour les ventes externes.

Ben doit distinguer les produits comparables : type, variété, marque, conditionnement, quantité et unité. Si la demande est ambiguë, il demande une précision utile avant comparaison. Le mode « meilleur prix » reste limité au périmètre géographique choisi par l'utilisateur et ne remplace pas le classement de proximité.

## 8. Statistiques et tendances professionnelles

Le dashboard doit distinguer trois indicateurs qui ne sont pas interchangeables :
1. **Produits les plus recherchés** : demande exprimée par les recherches publiques ;
2. **Produits les plus consultés** : fiches produits ouvertes ou vues ;
3. **Produits les plus vendus** : ventes effectivement enregistrées dans UPK.

Ne jamais calculer les produits les plus vendus à partir des vues ou recherches. Si les ventes ne sont pas enregistrées dans UPK, afficher « données de ventes non disponibles » plutôt qu'une estimation trompeuse.

Autres indicateurs envisagés :
- demande par catégorie et zone ;
- recherches sans résultat ;
- produits recherchés mais absents des catalogues ;
- tendances sur 7, 30 et 90 jours ;
- évolution des consultations et des ventes enregistrées.

Les statistiques de base peuvent rester gratuites. Les tendances avancées et outils d'analyse plus poussés peuvent faire partie des options payantes, sous réserve d'une grille tarifaire ultérieure.

Toutes les analyses doivent être agrégées. Ne jamais révéler aux professionnels l'identité des visiteurs, leurs historiques individuels de recherche, leurs déplacements ou leur position GPS précise. Appliquer des seuils d'agrégation suffisants pour éviter la réidentification.

## 9. Paiement et encaissement

### 9.1 Objectif validé

Le propriétaire préfère que les recettes professionnelles UPK soient centralisées sur **un compte bancaire professionnel au nom de l'entreprise chez Ecobank Niger**, avec reversement automatique des paiements encaissés, plutôt que de recevoir manuellement chaque paiement.

L'objectif est qu'un professionnel puisse payer avec une carte Visa émise par une autre banque ou un autre pays, si le réseau, l'émetteur, le pays et le prestataire acquéreur autorisent la transaction. Les clients n'ont pas à posséder un compte Ecobank.

**Important :** l'acceptation de toutes les cartes Visa, l'éligibilité des cartes internationales, le contrat marchand, le reversement automatique sur le compte Ecobank Niger, les frais, les délais et les API disponibles doivent être confirmés par écrit par Ecobank et/ou son prestataire acquéreur. Ce n'est pas encore une capacité vérifiée pour le compte UPK.

Ecobank présente une offre e-commerce pour entreprises clientes et mentionne des fournisseurs partenaires tiers (notamment iPay, Flutterwave et DPO), ainsi que EcobankPay, QR et paiements par carte. Cela indique qu'un parcours marchand via Ecobank peut impliquer un prestataire technique tiers ; cela ne prouve pas qu'Ecobank fournit directement à UPK une API Visa universelle. Référence à vérifier au moment du contrat : https://ecobank.com/cf/commercial-banking/ecommerce

La présence d'Ecobank dans la liste BCEAO des API Business PI-SPI homologuées au Niger est une piste pour les paiements instantanés interopérables, mais **PI-SPI ne doit pas être confondu avec l'acquisition de cartes Visa e-commerce**. Référence : https://www.bceao.int/sites/default/files/2026-12/liste_des_api-business_pi-spi_homologuees_2%20D%C3%A9c%202026.pdf

### 9.2 Questions à faire confirmer avant choix du prestataire

Obtenir une réponse contractuelle sur :
1. acceptation Visa et Mastercard en ligne ;
2. acceptation des cartes internationales et des pays émetteurs concernés ;
3. paiement en FCFA/XOF et éventuelle conversion ;
4. reversement vers le compte professionnel Ecobank Niger ;
5. fréquence, délais et seuils de reversement ;
6. frais d'installation, commissions, frais fixes, remboursements et contestations ;
7. API serveur, environnement de test, webhooks signés et documentation développeur ;
8. gestion des paiements ponctuels et des abonnements mensuels/annuels ;
9. renouvellement récurrent : prise en charge technique et consentement requis ;
10. remboursements, annulations, litiges, chargebacks et rapprochement comptable ;
11. exigences KYC, RCCM/NIF, documents de l'entreprise et contrat marchand.

Ne pas engager l'intégration finale sur la base d'une brochure commerciale ou d'une simple confirmation orale.

### 9.3 Parcours de paiement attendu

1. Le professionnel choisit une option pour une boutique donnée.
2. Le serveur calcule le montant à partir d'un tarif enregistré côté serveur. Ne jamais faire confiance au montant envoyé par le navigateur.
3. UPK crée une commande de paiement avec un identifiant interne unique, le propriétaire, la boutique, le produit de facturation, la devise XOF et la durée.
4. Le serveur demande au prestataire de créer une session de paiement.
5. Le navigateur redirige vers la page sécurisée hébergée par le prestataire ou utilise son composant sécurisé approuvé.
6. Le client autorise le paiement et, si nécessaire, l'authentification forte/3-D Secure.
7. Le prestataire envoie un webhook serveur-à-serveur.
8. UPK vérifie la signature, l'identifiant de transaction, le montant, la devise, la commande, le bénéficiaire marchand et l'état final auprès du prestataire si nécessaire.
9. UPK traite l'événement de manière idempotente et enregistre la transaction.
10. Seulement après confirmation fiable, UPK active le droit correspondant et inscrit la notification dans le dashboard.
11. Le tableau de bord affiche reçu, montant, boutique, date, référence et état.

La page de retour du navigateur n'est jamais une preuve de paiement. Ne jamais activer un droit sur la seule base d'un paramètre URL ou d'un message client.

### 9.4 Sécurité des paiements

- Ne jamais stocker le numéro complet de carte, le CVV ou les données d'authentification.
- Utiliser une page hébergée ou un composant de paiement conforme PCI-DSS fourni par le prestataire.
- Garder les clés API et secrets webhook dans les secrets Cloudflare, jamais dans Git, D1, le code client ou les logs.
- Vérifier la signature des webhooks et empêcher les rejeux.
- Rendre le traitement idempotent : un même webhook reçu plusieurs fois ne doit jamais prolonger ou facturer deux fois un droit.
- Vérifier côté serveur le montant, la devise XOF, la référence de commande et le statut final.
- Journaliser les événements financiers sans stocker de données de carte.
- Prévoir rapprochement, remboursement, contestation, échec, annulation et audit.
- Appliquer contrôle d'accès strict aux écrans d'administration financière.

## 10. Conception technique proposée

### 10.1 Architecture à respecter

Conserver exclusivement le socle existant :
- TanStack Start pour l'application web/PWA ;
- routes serveur Cloudflare Workers et API tRPC ;
- Cloudflare D1/SQLite avec Drizzle pour les données ;
- Cloudflare R2 pour les photos ;
- tâches planifiées/queues Cloudflare uniquement si un besoin concret le justifie.

Ne pas introduire Supabase, un deuxième backend, un nouveau fournisseur de base de données ou une dépendance de paiement avant validation explicite.

Le fournisseur de paiement doit être encapsulé derrière une interface serveur afin de pouvoir changer de prestataire sans réécrire les règles de facturation.

### 10.2 État du modèle existant et travaux requis

L'inspection du dépôt montre :
- `professional_establishments` contient actuellement `owner_id` et la migration `0009_professional_establishments.sql` crée un index unique `professional_establishments_owner_idx` sur `owner_id` ;
- les routes professionnelles existantes récupèrent plusieurs fois une seule fiche par `owner_id = ? LIMIT 1` ;
- `establishment_products` et `establishment_photos` sont déjà rattachées à `establishment_id` ;
- les photos de produits sont actuellement associées à un champ photo principal `photo_key` dans le produit ; l'extension multi-photos devra réutiliser le stockage R2 et un modèle de relation contrôlé ;
- le modèle existant ne comporte pas encore le système de droits commerciaux, commandes de paiement, abonnements et événements webhook décrit ici.

En conséquence, l'évolution multi-boutiques nécessite au minimum :
1. retirer/remplacer la contrainte unique propriétaire-boutique, après étude des données existantes et migration réversible/sécurisée ;
2. faire évoluer les API et interfaces pour sélectionner explicitement une boutique ;
3. remplacer les requêtes qui supposent une seule boutique par des listes et des accès par identifiant ;
4. vérifier la propriété ou l'affectation de chaque boutique côté serveur à chaque opération ;
5. créer les tables de facturation et de droits ;
6. ajouter les contrôles de quota par boutique ;
7. adapter les photos produit à plusieurs images par produit ;
8. ajouter le centre de notifications interne et les tâches/rappels ;
9. ajouter les permissions d'employés et les statistiques agrégées.

Ne jamais simplement supprimer l'index unique sans adapter toutes les routes, car cela pourrait faire sélectionner une boutique arbitraire ou exposer les données d'une autre boutique.

### 10.3 Modèle de données cible — proposition

Les noms ci-dessous sont indicatifs et doivent être adaptés au schéma Drizzle existant avant toute migration.

**Boutiques et accès**
- `professional_establishments` : une ligne par boutique ; propriétaire, GPS, profil et statut.
- `professional_store_members` : utilisateur, boutique, rôle/permissions, état de l'affectation.
- éventuellement `professional_store_invitations` : invitation d'employé, expiration, état et jeton stocké sous forme hachée.

**Catalogue et photos**
- conserver `establishment_products` avec `establishment_id` ;
- conserver `establishment_photos` pour les photos de la fiche ;
- créer une relation dédiée du type `establishment_product_photos` : produit, boutique, clé R2, ordre, métadonnées et date ;
- vérifier que chaque photo appartient au même produit et à la même boutique.

**Catalogue tarifaire et droits**
- `billing_catalog` : identifiant de produit de facturation, prix XOF, période, limites et état actif ;
- `billing_orders` : commande, propriétaire, boutique cible, option, montant attendu, devise, état, référence unique et dates ;
- `billing_payments` : transaction prestataire, commande, montant confirmé, frais connus, état, référence de reversement si fournie ;
- `billing_subscriptions` : boutique, option, période mensuelle/annuelle, dates, statut, consentement de renouvellement et référence prestataire ;
- `store_entitlements` : droits effectifs d'une boutique, source, limites, début, fin et état ;
- `payment_webhook_events` : identifiant événement unique, prestataire, statut de traitement, date et métadonnées non sensibles.

**Notifications et tâches**
- `professional_notifications` : destinataire/portée boutique, type, titre/contenu, état de lecture, dates et lien vers la tâche ;
- `professional_tasks` : boutique, responsable, type, échéance, état et auteur ;
- les notifications doivent rester consultables dans le dashboard et gratuites.

**Audit**
- réutiliser le journal d'activité professionnel et le journal d'administration si approprié ;
- tracer les changements de propriétaire, affectations, quotas, droits, abonnements, commandes, remboursements et décisions administratives.

Ne pas créer toutes ces tables à l'identique sans examiner les tables existantes. Éviter les doublons, préférer des migrations D1 compatibles SQLite et définir les index/contraintes nécessaires.

### 10.4 Contrôle des droits

Créer une fonction serveur centrale de type `getStoreEntitlements(storeId)` qui :
- vérifie le compte propriétaire et l'état du compte ;
- vérifie le statut de la boutique ;
- charge les droits gratuits et payants actifs ;
- calcule le nombre de produits actifs et les quotas applicables ;
- calcule la limite de photos par produit ;
- vérifie les dates d'effet et d'expiration ;
- retourne les capacités effectives.

Toutes les routes de création/modification doivent utiliser le même service. L'interface peut afficher les limites mais ne décide jamais des droits.

### 10.5 Couche d'abstraction du prestataire

Définir une interface serveur indépendante du prestataire, par exemple :
- créer une session de paiement ;
- vérifier une transaction ;
- vérifier une signature webhook ;
- récupérer l'état d'une transaction ;
- initier un remboursement si le contrat l'autorise ;
- consulter les informations de reversement disponibles.

Le code métier ne doit pas dépendre directement des formats Ecobank/iPay/Flutterwave/DPO. Le premier adaptateur sera choisi seulement après réception des informations contractuelles et techniques.

### 10.6 Abonnements

Pour chaque abonnement :
- associer explicitement le droit à une boutique ;
- stocker la période mensuelle ou annuelle ;
- calculer les dates côté serveur ;
- traiter les événements de renouvellement, échec, annulation et expiration ;
- ne pas dupliquer une période si un webhook est rejoué ;
- garder un historique des paiements et périodes précédentes.

Si le prestataire ne prend pas en charge le prélèvement récurrent, proposer une expérience de renouvellement manuel avec notification dans le dashboard. Ne pas inventer une capacité de paiement automatique.

## 11. Ordre d'intégration recommandé

### Phase 0 — vérifications et décisions préalables
- auditer toutes les routes qui supposent un seul établissement ;
- inventorier les données professionnelles existantes et leur propriétaire ;
- confirmer avec Ecobank les conditions d'encaissement et choisir le prestataire technique ;
- fixer les prix, quotas photo, capacités produits, renouvellement, remboursement et règles d'expiration ;
- définir les permissions employés et les fréquences des rappels.

**Aucune migration ni transaction réelle pendant cette phase.**

### Phase 1 — modèle multi-boutiques
- concevoir les migrations D1 ;
- faire évoluer les relations propriétaire/boutiques ;
- adapter les API et le dashboard ;
- isoler les données par boutique ;
- ajouter tests de non-fuite entre propriétaires, boutiques et employés.

Cette phase doit être livrée avant d'activer les paiements, car les droits commerciaux sont portés par boutique.

### Phase 2 — droits et quotas gratuits
- ajouter le service central de droits ;
- appliquer les 50 produits actifs gratuits par boutique ;
- imposer une photo maximum par produit dans toutes les formules ;
- tester création, archivage, suppression et réactivation de produits ;
- afficher les limites et l'usage dans le dashboard.

### Phase 3 — facturation et paiement
- ajouter le catalogue de tarifs et les commandes ;
- intégrer l'adaptateur du prestataire choisi ;
- vérifier les webhooks, signatures et idempotence ;
- activer l'achat unique d'une boutique supplémentaire ;
- activer les abonnements de capacité produits mensuels/annuels ;
- tester paiements réussis, refusés, annulés, remboursés, doublons et expiration.

### Phase 4 — employés et notifications
- invitations et comptes employés ;
- permissions par boutique ;
- centre de notifications exclusivement dans le dashboard ;
- tâches, rappels et vues filtrées propriétaire/employé ;
- tests de confidentialité et de gratuité.

### Phase 5 — stocks et statistiques
- confirmation périodique prix/disponibilité ;
- alertes stock faible/rupture ;
- exclusion des offres non confirmées des comparaisons de Ben ;
- statistiques distinctes recherches/vues/ventes enregistrées ;
- agrégation et protection contre la réidentification.

## 12. Sécurité, migration et compatibilité

- La branche unique reste `main` ; aucun nouveau dépôt ou branche.
- Aucun service Supabase.
- Aucune clé ou donnée bancaire sensible dans Git.
- Toute migration D1 est une étape à risque : elle exige une autorisation explicite distincte du propriétaire, une sauvegarde vérifiée, un plan de retour arrière et des tests locaux.
- Ne pas appliquer de migration en production sur la seule base de ce document.
- Ne jamais supprimer ni écraser les boutiques, produits, photos ou stocks existants pendant la conversion multi-boutiques.
- Avant migration, vérifier les relations actuelles propriétaire/fiche publique et les données orphelines.
- Les requêtes et index doivent être compatibles D1/SQLite.
- Contrôler les autorisations côté serveur et les accès directs par identifiant.
- Limiter les tentatives de paiement et les créations de commandes.
- Les pages publiques et le classement de proximité ne doivent pas dépendre de la formule payante d'une boutique, sauf options sponsorisées explicitement identifiées et isolées du classement organique.

## 13. Tests d'acceptation obligatoires

### Multi-boutiques
- un propriétaire peut gérer plusieurs boutiques depuis un seul compte ;
- chaque boutique possède son identifiant, GPS, catalogue, prix et stock ;
- modifier une boutique ne modifie pas les autres ;
- les boutiques apparaissent séparément sur la carte ;
- aucun propriétaire ne peut accéder aux boutiques d'un autre compte.

### Quotas et paiements
- chaque boutique possède 50 produits actifs gratuits indépendamment ;
- les formules Essentiel et Croissance augmentent uniquement le quota produits ;
- toutes les formules sont limitées à une photo par produit ;
- l'achat d'une boutique supplémentaire est facturé une seule fois ;
- un paiement non confirmé n'active jamais de droit ;
- un webhook dupliqué n'active pas deux fois un droit ;
- l'abonnement annuel dure 12 mois et le mensuel un mois selon la règle de calendrier définie ;
- expiration et échec de paiement ne suppriment aucune donnée ;
- aucun montant fourni par le navigateur n'est accepté comme source de vérité.

### Employés
- un employé ne voit que les boutiques assignées ;
- ses permissions sont appliquées côté serveur ;
- révocation d'accès immédiate ;
- toutes les actions sensibles sont journalisées.

### Notifications
- toutes les notifications sont uniquement dans le dashboard ;
- aucun push, SMS ou e-mail d'alerte n'est envoyé ;
- aucune notification n'est payante ;
- propriétaire et employés voient uniquement leur périmètre autorisé.

### Stocks, Ben et statistiques
- Ben n'annonce pas comme disponible une offre non confirmée ;
- les prix comparés portent sur des produits comparables ;
- les produits les plus vendus proviennent uniquement des ventes enregistrées ;
- aucune statistique n'expose l'identité ou la localisation précise d'un visiteur.

### Paiement et conformité
- cartes refusées, expirées, internationales et authentification forte testées selon le périmètre contractuel du prestataire ;
- signature invalide rejetée ;
- webhook rejoué sans effet secondaire ;
- transaction avec montant ou devise incorrects rejetée ;
- reçu et historique affichés dans le dashboard ;
- aucune donnée de carte stockée par UPK ;
- rapprochement du total des transactions et des reversements vérifié.

## 14. Décisions validées et points encore ouverts

### Validé par le propriétaire

- L'accès public essentiel de UPK reste gratuit.
- Le profil professionnel de base et sa visibilité de base restent gratuits.
- Un même compte professionnel peut gérer plusieurs boutiques.
- Chaque boutique est indépendante (GPS, fiche, produits, prix, stocks, quotas, abonnements).
- La première boutique est incluse ; une boutique supplémentaire est payée une seule fois.
- Chaque boutique a 50 produits actifs gratuits.
- Au-delà de 50 produits, un abonnement mensuel ou annuel par boutique est requis ; Essentiel permet 500 produits et Croissance 1 000 produits.
- Toutes les formules autorisent exactement une photo par produit ; aucune option photo supplémentaire n'est prévue.
- Les notifications sont gratuites et exclusivement dans le dashboard.
- Les employés ont des accès distincts et limités aux boutiques et tâches attribuées.
- Les statistiques distinguent recherches, consultations et ventes réellement enregistrées.
- Les données de statistiques ne révèlent pas les identités ni les historiques individuels.
- Les alertes et confirmations de stock/prix/disponibilité sont prévues dans le dashboard.
- Les offres non confirmées sont écartées temporairement des comparaisons de Ben.
- Le propriétaire préfère centraliser les recettes sur un compte bancaire professionnel Ecobank Niger avec reversement automatique, si les conditions techniques et commerciales le permettent.

### À confirmer avant développement

- politique précise de renouvellement automatique ou manuel, consentement, annulation et remboursements ;
- fréquence exacte des rappels ;
- rôles et permissions détaillés des employés ;
- contrat marchand Ecobank, acquéreur/agrégateur retenu, cartes et pays acceptés, frais, reversements et API ;
- exigences légales, fiscales, KYC et facturation applicables à l'entreprise.

## 15. État de réalisation au 27 décembre 2026

| Élément | État |
|---|---|
| Décisions métier consignées | Validées selon la section 14 |
| Modèle multi-boutiques en base | Non implémenté ; le schéma actuel impose encore une boutique par propriétaire |
| Sélecteur et dashboard multi-boutiques | Non vérifiés / à développer |
| Quota de 50 produits actifs par boutique | Non implémenté / à vérifier dans le code |
| Options payantes et droits | Non implémentés |
| Abonnements mensuels/annuels | Non implémentés |
| Paiement Ecobank / Visa | Non intégré ; contrat et API à confirmer |
| Webhooks et rapprochement | Non implémentés |
| Gestion employés par boutique | Concept validé ; non implémenté |
| Centre de notifications interne exclusif | Concept validé ; état du code à auditer |
| Notifications push/SMS/e-mail | Interdites pour ces alertes |
| Statistiques avancées | Concept validé ; non implémenté |
| Rappels et confirmation des stocks/prix | Concept validé ; règles de fréquence à fixer |

**Instruction à toute IA intervenant sur UPK :** lire d'abord `AGENTS.md` et `docs/AI_HANDOFF.md`, puis ce document et les documents spécialisés. Auditer le code actuel avant toute affirmation sur l'implémentation. Respecter la séparation entre décision validée, proposition technique et fonctionnalité réellement livrée. Ne pas effectuer de migration, de transaction réelle ou d'activation du paiement sans autorisation explicite.


## 12. Grille tarifaire approuvée (2026-12-27)

La grille officielle approuvée est consignée dans **`docs/GRILLE_TARIFAIRE_UPK.md`**, qui constitue la source de vérité pour les montants et quotas tarifaires. Elle remplace les mentions antérieures indiquant que les prix, paliers et quotas photo restent à définir.

Récapitulatif approuvé, par boutique :
- **Découverte :** 0 FCFA ; 50 produits actifs maximum ; 1 photo par produit.
- **Essentiel :** 2 500 FCFA/mois ou 30 000 FCFA/12 mois ; 500 produits actifs maximum ; 3 photos par produit.
- **Croissance :** 5 000 FCFA/mois ou 60 000 FCFA/12 mois ; 1 000 produits actifs maximum ; 5 photos par produit.
- Le prix annuel est égal à 12 mensualités, sans remise.
- Première boutique gratuite ; chaque boutique supplémentaire coûte **5 000 FCFA en paiement unique**, sans renouvellement.
- Les photos incluses sont celles du forfait ; aucune option photo séparée n'est prévue dans cette grille.
- La gestion des employés est incluse dans les trois offres.
- À l'expiration : période de grâce de **7 jours**, puis retour à Découverte si aucun renouvellement n'est confirmé.
- Après retour à Découverte, les produits excédentaires sont masqués du catalogue public et conservés ; aucune suppression automatique. La règle déterministe de sélection des produits visibles reste à spécifier avant développement.
- Les notifications professionnelles restent gratuites et exclusivement dans le dashboard.

Les services citoyens essentiels restent gratuits. Tous les quotas et abonnements sont indépendants pour chaque boutique. Les règles opérationnelles non encore spécifiées sont listées dans le document tarifaire ; elles ne doivent pas être inventées par les développeurs.

**Statut d'implémentation au 27 décembre 2026 :** documentation synchronisée ; valeurs par défaut du code serveur corrigées ; validation Super Admin verrouillée à une photo par produit ; API catalogue/import avec repli Découverte à 50. Le moteur d'abonnement par boutique, le multi-boutiques, les droits Essentiel/Croissance effectifs, les employés multi-boutiques et le parcours de paiement ne sont pas encore intégrés. Aucune migration D1 ni activation de paiement n'a été effectuée dans cette phase.


## 13. Administration centralisée des tarifs

Le pilotage des formules, prix, quotas, périodes de grâce et fonctionnalités incluses depuis le dashboard Super Admin est défini dans `docs/PLAN_PILOTAGE_COMMERCIAL_SUPER_ADMIN.md`. La configuration devra être versionnée côté serveur et appliquée par un moteur central commun à toutes les routes concernées. Le document est un plan, pas une fonctionnalité implémentée. Toute modification des tarifs depuis le dashboard devra préserver les paiements et périodes déjà engagés ; la politique précise de renouvellement après changement de prix reste à approuver.


## 12. Avenant approuvé — quotas révisés (27 décembre 2026)

Cet avenant prévaut sur toute valeur antérieure de quota ou de photo mentionnée dans les sections historiques du présent document :

- **Découverte : 50 produits actifs gratuits par boutique**, avec **1 photo maximum par produit**.
- Au-delà de 50 produits actifs, un abonnement payant est nécessaire. Les plafonds payants restent : Essentiel 500 produits à 2 500 FCFA/mois ou 30 000 FCFA/an ; Croissance 1 000 produits à 5 000 FCFA/mois ou 60 000 FCFA/an.
- **Toutes les formules sont limitées à 1 photo par produit**, y compris Essentiel et Croissance. Les abonnements payants augmentent uniquement le nombre de produits autorisés ; ils n'augmentent pas le nombre de photos par produit.
- Les autres règles déjà approuvées restent inchangées : 5 000 FCFA en paiement unique par boutique supplémentaire, période de grâce de 7 jours, quotas indépendants par boutique, masquage des produits excédentaires sans suppression, notifications gratuites dans le dashboard et accès citoyen gratuit.
- Le quota gratuit de chaque nouvelle boutique supplémentaire est également de 50 produits.

## Avenant n°2 approuvé — photos par produit 1 / 3 / 5 (27 décembre 2026)

Le propriétaire révise la règle photo. **Cet avenant prévaut sur toute mention antérieure « 1 photo pour toutes les formules ».**

| Offre | Produits actifs/boutique | Photos par produit |
|---|---:|---:|
| Découverte | 50 | 1 |
| Essentiel | 500 | 3 |
| Croissance | 1 000 | 5 |

- Les prix, la grâce de 7 jours, la boutique supplémentaire à 5 000 FCFA (paiement unique) et les 50 produits gratuits par boutique restent inchangés.
- Le plafond photo est désormais propre à chaque formule et applicable par boutique ; il reste vérifié côté serveur. Une boutique qui repasse à Découverte conserve ses photos en base et dans R2 ; seule la première photo de chaque produit reste affichée publiquement.
- Règle de visibilité après retour à Découverte : les **50 produits actifs les plus anciens** (date de création croissante, puis identifiant) restent visibles ; les autres sont masqués et conservés.
- Les abonnements sont activés manuellement par le Super Admin tant qu'aucun prestataire de paiement n'est contractualisé ; le paiement en ligne appellera plus tard la même activation.
- Statut : décision documentaire ; l'implémentation applicative suit dans les commits suivants.


## Avenant tarifaire du 30 décembre 2026 — mise à jour des plafonds et de Premium

La grille tarifaire détaillée de référence est `docs/GRILLE_TARIFAIRE_UPK.md`, avenant n°8. Les valeurs approuvées par boutique sont désormais :

- Découverte : 10 produits actifs maximum, 1 photo par produit, gratuit.
- Essentiel : 30 produits actifs maximum, 2 photos par produit, 2 500 FCFA/mois ou 30 000 FCFA/an.
- Croissance : **50 produits actifs maximum**, 3 photos par produit, 5 000 FCFA/mois ou 60 000 FCFA/an.
- Premium : **20 000 FCFA/mois**, produits **illimités** (afficher uniquement « Illimité », sans plafond numérique), 3 photos par produit.

Le tarif annuel Premium n'est pas défini. Les quotas et abonnements restent indépendants par boutique. Les avantages vidéo restent : Croissance 1 vidéo active, Premium jusqu'à 3 vidéos actives. La deuxième boutique bénéficie toujours de la gratuité des seuls frais de création si la première est sous Premium actif ; elle démarre en Découverte et n'hérite pas de Premium.

## Avenant n°9 approuvé — Croissance à 10 000 FCFA, 70 produits, 2 photos (31 décembre 2026)

Cet avenant prévaut sur toute mention antérieure contradictoire pour Croissance (notamment l'avenant n°8).

| Formule | Prix mensuel | Produits actifs | Photos par produit |
|---|---|---|---|
| Découverte | Gratuit | 10 | 1 |
| Essentiel | 2 500 FCFA | 30 | 2 |
| Croissance | **10 000 FCFA** | **70** | **2** |
| Premium | 20 000 FCFA | Illimité | 3 |

- Prix annuel Croissance : **120 000 FCFA** (12 × le mensuel, règle déjà appliquée aux autres formules payantes). Le propriétaire n'a pas fixé de prix annuel spécifique : à confirmer.
- Premium à 20 000 FCFA nécessite la migration D1 `0061_premium_price_20000.sql` (la contrainte de la base fixait Premium à 10 000). Les abonnements Premium déjà enregistrés à 10 000 FCFA sont conservés.
- Les quotas sont indépendants pour chaque boutique ; les produits au-delà du quota restent conservés mais masqués au public (les plus anciens restent visibles).

## Avenant n°10 approuvé — tarifs annuels et pilotage par le Super Admin (31 décembre 2026)

- **Réduction annuelle : 500 FCFA par mois** sur chaque formule payante. Prix annuel = (prix mensuel − 500) × 12.

| Formule | Mensuel | Annuel |
|---|---|---|
| Essentiel | 2 500 FCFA | 24 000 FCFA |
| Croissance | 10 000 FCFA | 114 000 FCFA |
| Premium | 20 000 FCFA | 234 000 FCFA |

- Premium est désormais proposé au mois **et** à l'année (cet avenant prévaut sur la mention « Premium mensuel uniquement » des avenants précédents et sur le prix annuel de Croissance de l'avenant n°9).
- Le Super Admin pilote depuis son tableau de bord (Paramètres commerciaux) : prix mensuels et annuels, quotas de produits, photos et vidéos par formule, activation/désactivation d'une formule pour les nouveaux abonnements, délai de grâce, prix de la boutique supplémentaire. La plateforme applique exactement ce qui est publié.
- À la fin de la période de grâce sans renouvellement, la boutique revient aux droits de Découverte : seuls les produits les plus anciens dans la limite de Découverte restent visibles du public, 1 photo par produit est publiée, les vidéos promotionnelles sortent de l'accueil. **Rien n'est supprimé** : tout réapparaît dès le renouvellement.

