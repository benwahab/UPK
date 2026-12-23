# Cahier des charges — UPK v2

| | |
| --- | --- |
| **Produit** | UPK — Votre guide local |
| **Version du document** | 1.0 |
| **Statut** | À valider |
| **Périmètre** | Reconstruction complète (web desktop + application Android) |
| **Documents liés** | `docs/ARCHITECTURE.md`, `docs/PLAN_DE_TRAVAIL.md` |

---

## 1. Objet

Ce document définit ce que UPK v2 doit faire, pour qui, dans quelles limites et
selon quels critères on considérera le travail terminé. Il sert de référence
contractuelle entre le commanditaire et l'équipe de réalisation. Toute
fonctionnalité absente de ce document est hors périmètre et doit faire l'objet
d'un avenant.

## 2. Contexte

UPK v1 est une application TanStack Start adossée à Supabase. L'audit de
novembre 2026 a établi :

- backend Supabase injoignable (NXDOMAIN) ;
- PWA non installable (service worker non servi, manifeste non déclaré) ;
- modération déconnectée de la publication ;
- régression de langue sur l'authentification ;
- permissions granulaires non appliquées en base ;
- aucun test automatisé ;
- deux systèmes de migrations concurrents.

La décision est prise de **reconstruire sur des bases neuves**, avec un canal
assumé : **la PWA installable desktop et mobile**. L'application Play Store est
différée en v1.1 (TWA ou Expo). Les données OpenStreetMap déjà intégrées sont
conservées dans `seed/`.

## 3. Vision et principes directeurs

**Vision.** Permettre à toute personne au Niger, au Mali, au Burkina Faso et au Bénin de trouver, en moins de trente
secondes, où se trouve ce dont elle a besoin, et d'agir immédiatement : appeler,
écrire, s'y rendre depuis sa position GPS réelle.

**Principes non négociables.**

1. **Le visiteur n'a pas de compte.** Chercher, consulter, appeler, itinéraire,
   proposer un lieu et signaler une erreur fonctionnent sans inscription.
2. **Le texte d'abord.** Sur un réseau lent, l'information utile arrive avant
   l'image.
3. **La proximité prime.** Une recherche sans destination explicite affiche les lieux pertinents les plus proches. Si une destination est précisée, les lieux de cette destination sont recherchés, mais la distance et le guidage restent calculés depuis le GPS réel de l'utilisateur.
4. **Le GPS est obligatoire.** Aucun résultat de recherche n'est fourni si l'accès à la position est refusé ou si la position est indisponible. Le pays et la localité de départ sont détectés automatiquement ; aucun sélecteur de pays/localité n'est demandé à l'ouverture.
5. **Rien n'est publié sans validation.** Une proposition reste invisible
   publiquement jusqu'à décision d'un modérateur.
6. **Trois langues au lancement : français, anglais, arabe**, avec le RTL
   natif. Rien n'est codé en dur : le haoussa et le zarma pourront être ajoutés
   sans refonte.
7. **Aucune donnée personnelle pour un visiteur anonyme.** Les consultations
   sont comptées de façon agrégée.
8. **Tout est testé.** Une fonctionnalité sans test n'est pas terminée.

## 4. Personas

| Persona | Contexte | Besoin principal |
| --- | --- | --- |
| **Amina, 24 ans, étudiante** | Android bas de gamme, forfait data limité, 3G | Trouver une pharmacie de garde proche, appeler |
| **Moussa, 38 ans, chauffeur** | Utilise son téléphone toute la journée | Itinéraire fiable, horaires, WhatsApp |
| **Hadiza, 45 ans, gérante de restaurant** | Ordinateur au bureau + téléphone | Créer et tenir sa fiche, voir ses statistiques |
| **Ibrahim, 30 ans, modérateur terrain** | Se déplace, valide sur place | Liste de lieux assignés, validation GPS |
| **Fatou, 35 ans, administratrice** | Ordinateur | Suivre l'activité, gérer les comptes et les signalements |
| **Visiteur presse / partenaire** | Ordinateur | Vérifier la crédibilité du service |

## 5. Parcours utilisateurs clés

### P1 — Recherche immédiate (visiteur, mobile)
Ouvre UPK → le système obtient sa position GPS (condition obligatoire) → tape « pharmacie » → voit les établissements pertinents les plus proches → appuie sur « Appeler » ou « Itinéraire ». Si la position est refusée ou indisponible, aucune recherche ni fiche de résultat n'est fournie.

### P2 — Recherche desktop (visiteur, ordinateur)
Ouvre le site → tape une requête → voit la liste des lieux et la carte à côté (ordinateur uniquement) → peut rechercher une destination éloignée dans les quatre pays ; la distance et le guidage restent calculés depuis le GPS réel de départ.

### P3 — Proposition de lieu (visiteur)
Appuie sur « Proposer un lieu » → remplit le formulaire → ajoute une photo →
valide un CAPTCHA → reçoit un accusé de réception → le lieu part en modération.

### P4 — Validation terrain (modérateur)
Reçoit un lot de lieux → se rend sur place → l'app vérifie qu'il est à moins de
20 m → valide ou rejette avec motif.

### P5 — Gestion de fiche (professionnel)
Crée un compte → revendique sa fiche → ajoute photos et horaires → consulte ses
statistiques.

## 6. Périmètre

### 6.1 MVP — v1.0 (obligatoire pour la mise en ligne)

| # | Fonctionnalité |
| --- | --- |
| 1 | Recherche texte + géolocalisée + filtres (région, ville, catégorie) |
| 2 | Fiche lieu complète (infos, photos, appel, WhatsApp, itinéraire) |
| 3 | Proposition de lieu avec photo et CAPTCHA |
| 4 | Signalement d'erreur |
| 5 | Favoris locaux (sans compte) |
| 6 | PWA installable desktop et mobile, hors-ligne sur les dernières fiches |
| 7 | Installation mobile de la PWA (WebAPK, mode standalone), sans Play Store |
| 8 | Modération minimale (valider / rejeter avec motif) |
| 9 | Administration minimale (comptes, catégories, signalements) |
| 10 | SEO : SSR, sitemap, données structurées `LocalBusiness` |
| 11 | Journal d'audit en écriture seule |
| 12 | Attribution ODbL visible |

### 6.2 Vagues suivantes

| Version | Contenu |
| --- | --- |
| **v1.1** | Comptes professionnels, revendication de fiche, photos gérées, statistiques ; application Play Store (TWA ou Expo selon besoin natif) |
| **v1.2** | Modules métier : pharmacie de garde, restaurant (menu), hôtel (chambres) |
| **v1.3** | Alertes médicament, assignations par zone, fusion de doublons |
| **v2.0** | Haoussa et zarma (après FR/EN/AR), paiement, API publique |

### 6.3 Hors périmètre explicite

- iOS (à réévaluer après la v1.1).
- Application native Play Store : **différée en v1.1**. La v1.0 est une PWA
  mobile-first ; un TWA peut être ajouté ensuite sans réécrire l'application.
- Chat, réservation, paiement en ligne.
- Import CSV de menus/chambres.
- Recherche vocale.
- Temps réel.
- Extension à des pays autres que le Niger, le Mali, le Burkina Faso et le Bénin.

## 7. Exigences fonctionnelles

Chaque exigence est identifiée, priorisée (M = must, S = should, C = could) et
assortie de critères d'acceptation vérifiables.

### 7.1 E1 — Recherche

| ID | Exigence | Prio |
| --- | --- | --- |
| EF-RCH-01 | Rechercher par texte libre sur le nom, la description et le quartier | M |
| EF-RCH-02 | Recherche de proximité triée par distance et pertinence ; destination explicite recherchée sans changer l'origine GPS | M |
| EF-RCH-03 | Filtrer par catégorie, région, ville, quartier | M |
| EF-RCH-04 | Filtrer par rayon (1, 5, 10, 25 km) quand la position est connue | S |
| EF-RCH-05 | Bloquer toute recherche et tout résultat sans position GPS autorisée | M |
| EF-RCH-06 | Paginer par curseur, 20 résultats par page | M |
| EF-RCH-07 | Proposer des recherches suggérées quand zéro résultat | S |
| EF-RCH-08 | Ignorer les accents et la casse (« ecOle » = « École ») | M |
| EF-RCH-09 | Répondre en moins de 400 ms côté serveur (p95) | M |
| EF-RCH-10 | Résoudre une localité inconnue via un service géographique | C |

**Critères d'acceptation.**

- *Étant donné* « pharmacie » saisi, *quand* je valide, *alors* j'obtiens au
  moins un résultat si une pharmacie existe dans le rayon, triée par distance.
- *Étant donné* une position refusée ou indisponible, *quand* j'ouvre UPK ou tente une recherche, *alors* aucun résultat ni fiche de lieu n'est affiché ; UPK explique que la géolocalisation est nécessaire et permet de réessayer.
- *Étant donné* une requête sans résultat, *alors* un message explicite et des
  suggestions s'affichent.

### 7.2 E2 — Fiche lieu

| ID | Exigence | Prio |
| --- | --- | --- |
| EF-FIC-01 | Afficher nom, catégorie, adresse, quartier, horaires, description | M |
| EF-FIC-02 | Bouton d'appel (`tel:`) et WhatsApp si disponibles | M |
| EF-FIC-03 | Itinéraire ouvrant l'application de cartes dans un nouvel onglet | M |
| EF-FIC-04 | Galerie de photos avec texte alternatif | M |
| EF-FIC-05 | Badge de vérification (vérifié / à vérifier / source fiable) | M |
| EF-FIC-06 | Signaler une erreur depuis la fiche | M |
| EF-FIC-07 | Ajouter aux favoris | S |
| EF-FIC-08 | Partage (lien canonique) | S |
| EF-FIC-09 | Ne jamais exposer `osm_id` ni les données internes de modération | M |

### 7.3 E3 — Contribution

| ID | Exigence | Prio |
| --- | --- | --- |
| EF-CON-01 | Proposer un lieu sans compte | M |
| EF-CON-02 | Exiger au moins une photo | M |
| EF-CON-03 | Valider par CAPTCHA (Turnstile) | M |
| EF-CON-04 | Limiter à 5 propositions par heure et par IP | M |
| EF-CON-05 | Accuser réception avec un identifiant de suivi | S |
| EF-CON-06 | Signaler une erreur sans compte | M |
| EF-CON-07 | Statut initial `en_attente`, invisible publiquement | M |

### 7.4 E4 — Comptes et authentification

| ID | Exigence | Prio |
| --- | --- | --- |
| EF-CPT-01 | Inscription et connexion par e-mail + mot de passe | M (personnel en v1.0, public en v1.1) |
| EF-CPT-02 | Confirmation d'e-mail | M (personnel en v1.0, public en v1.1) |
| EF-CPT-03 | Réinitialisation du mot de passe | M (personnel en v1.0, public en v1.1) |
| EF-CPT-04 | Session web en cookie `HttpOnly`, `Secure`, `SameSite=Lax` | M |
| EF-CPT-05 | Session mobile en stockage sécurisé natif | M (v1.1) |
| EF-CPT-06 | Aucune inscription obligatoire pour un visiteur | M |
| EF-CPT-07 | Connexion Google (plus tard) | C |

### 7.5 E5 — Espace professionnel

| ID | Exigence | Prio |
| --- | --- | --- |
| EF-PRO-01 | Créer un compte professionnel et accéder immédiatement au dashboard, sans approbation préalable | M (v1.1) |
| EF-PRO-02 | Modifier sa fiche, sans changer son statut de publication | M |
| EF-PRO-03 | Téléverser et supprimer ses photos | M |
| EF-PRO-04 | Revendiquer une fiche non revendiquée | M |
| EF-PRO-05 | Voir ses statistiques agrégées | S |
| EF-PRO-06 | Un professionnel ne voit que ses fiches et les modules correspondant à son activité | M |

| EF-PRO-07 | Tous les comptes professionnels sont consultables dans l'administration avec état, signalements et historique | M |\n| EF-PRO-08 | Les signalements sérieux ou répétés peuvent déclencher un état « en alerte », sans suspension automatique | M |\n| EF-PRO-09 | Un compte suspendu conserve un accès restreint pour consulter le motif, répondre et demander un réexamen ; les fonctions publiques/commerciales sont suspendues | M |\n| EF-PRO-10 | Suspension, rétablissement et suppression sont des décisions administratives motivées et journalisées | M |\n\n### 7.6 E6 — Modération et administration

| ID | Exigence | Prio |
| --- | --- | --- |
| EF-MOD-01 | File des propositions en attente | M |
| EF-MOD-02 | Valider une proposition → elle devient publique | M |
| EF-MOD-03 | Rejeter avec motif obligatoire (5 à 400 caractères) | M |
| EF-MOD-04 | Vérifier la présence physique à moins de 20 m (GPS serveur) | M |
| EF-MOD-05 | Traiter les signalements | M |
| EF-MOD-06 | Gérer les comptes et les rôles | M |
| EF-MOD-07 | Journal d'audit en lecture seule, filtrable | M |
| EF-MOD-08 | Toute action sensible est journalisée (acteur, avant, après) | M |
| EF-MOD-09 | Les permissions sont vérifiées côté serveur à chaque appel | M |
| EF-MOD-10 | Le Super Administrateur peut activer et désactiver un mode maintenance global depuis son dashboard | M |
| EF-MOD-11 | En maintenance, les pages publiques et API non-authentification renvoient une indisponibilité temporaire (HTTP 503) | M |
| EF-MOD-12 | Le Super Administrateur autorisé conserve l'accès à son espace pour désactiver la maintenance ; connexion et ressources statiques restent accessibles | M |
| EF-MOD-13 | Chaque activation ou désactivation est inscrite dans le journal d'administration | M |

### 7.7 E7 — Modules métier (v1.2)

| ID | Exigence | Prio |
| --- | --- | --- |
| EF-MET-01 | Pharmacies de garde par groupe et par période | S |
| EF-MET-02 | Menu de restaurant | S |
| EF-MET-03 | Chambres et tarifs d'hôtel | S |
| EF-MET-04 | Médicaments et alertes de disponibilité | C |
| EF-MET-05 | Un module n'est visible que si le lieu a des données | M |

### 7.8 E8 — PWA installable (desktop et mobile)

| ID | Exigence | Prio |
| --- | --- | --- |
| EF-PWA-01 | Manifeste déclaré, icônes 192/512 + maskable | M |
| EF-PWA-02 | Service worker enregistré et servi à la racine | M |
| EF-PWA-03 | App-shell disponible hors-ligne | M |
| EF-PWA-04 | 20 dernières fiches consultées disponibles hors-ligne | S |
| EF-PWA-05 | Notification de mise à jour avec bouton « Recharger » | M |
| EF-PWA-06 | Bouton d'installation affiché sur desktop et mobile | M |

### 7.9 E9 — PWA mobile et installation

| ID | Exigence | Prio |
| --- | --- | --- |
| EF-MOB-01 | Recherche et fiche identiques au web en contenu | M |
| EF-MOB-02 | Géolocalisation navigateur obligatoire ; aucune recherche sans position | M |
| EF-MOB-03 | Appel, WhatsApp, itinéraire via liens natifs | M |
| EF-MOB-04 | 50 dernières fiches consultées hors-ligne | S |
| EF-MOB-05 | Installation WebAPK et mode standalone | M |
| EF-MOB-06 | Compatible Android 8 et appareils 2 Go de RAM | M |
| EF-MOB-07 | Mise à jour instantanée via service worker | M |
| EF-MOB-08 | Bandeau « Installer l'application » sur mobile | S |
| EF-MOB-09 | Recherche utilisable sans JavaScript (Opera Mini, réseaux lents) | M |
| EF-MOB-10 | Aucune carte affichée sur téléphone ; résultats en liste et guidage depuis le GPS | M |

**Critères d'acceptation.**

- *Étant donné* un Android 2 Go en 3G, *quand* j'ouvre la recherche, *alors*
  le premier résultat utile s'affiche en moins de 2,5 s.
- *Étant donné* Chrome Android, *quand* j'accepte l'invite, *alors* la PWA
  s'installe en mode standalone (WebAPK).
- *Étant donné* le mode avion, *quand* j'ouvre une fiche déjà consultée,
  *alors* elle reste lisible.
- *Étant donné* JavaScript désactivé, *quand* je recherche « pharmacie »,
  *alors* les résultats s'affichent en HTML.

### 7.10 E10 — Internationalisation

| ID | Exigence | Prio |
| --- | --- | --- |
| EF-I18N-01 | Trois langues : français, anglais, arabe | M |
| EF-I18N-02 | Bascule de langue sans perte de contexte ni rechargement complet | M |
| EF-I18N-03 | RTL complet en arabe (web et mobile) | M |
| EF-I18N-04 | URL localisées (`/fr`, `/en`, `/ar`) et `hreflang` réciproques | M |
| EF-I18N-05 | Traduction des catégories, de l'interface et des pages légales | M |
| EF-I18N-06 | Repli automatique si une clé de traduction manque | M |
| EF-I18N-07 | Détection de la langue du système sur mobile | S |
| EF-I18N-08 | Numérotation latine conservée pour téléphones et distances | M |
| EF-I18N-09 | Aucun débordement de mise en page en arabe (test visuel) | M |

## 8. Exigences non fonctionnelles

### 8.1 Performance

| ID | Exigence | Cible |
| --- | --- | --- |
| ENF-PERF-01 | LCP web (Android milieu de gamme, 3G) | < 2,5 s |
| ENF-PERF-02 | INP web | < 200 ms |
| ENF-PERF-03 | CLS web | < 0,1 |
| ENF-PERF-04 | JavaScript initial web (gzip) | < 180 Ko |
| ENF-PERF-05 | Réponse API p95 | < 400 ms |
| ENF-PERF-06 | Poids APK | < 30 Mo |
| ENF-PERF-07 | Démarrage à froid Android | < 3 s |

### 8.2 Disponibilité et résilience

- Disponibilité cible : **99,9 %** mensuelle.
- Si la géolocalisation échoue ou est refusée, aucune recherche ni fiche de lieu n'est fournie ; un message explique comment réactiver la position et réessayer.
- Sur téléphone, aucune carte n'est affichée : les résultats sont présentés en liste compacte avec distance et action de guidage. La carte est réservée à l'ordinateur.
- Si l'API est indisponible, le web affiche le cache et un message explicite.

### 8.3 Accessibilité

- Conformité **WCAG 2.1 niveau AA**.
- Navigation complète au clavier sur le web.
- Contrastes vérifiés en thème clair et sombre.
- Toutes les images ont un texte alternatif utile.
- Les états de chargement sont annoncés (`aria-live`).

### 8.4 SEO

- Rendu serveur des pages publiques (recherche, fiche, pages légales).
- `sitemap.xml` généré, `robots.txt` correct.
- Données structurées `LocalBusiness` sur chaque fiche.
- URL canoniques, pas de contenu dupliqué entre web et app.
- Balises Open Graph et image de partage.

### 8.5 Internationalisation

Langues au lancement : **français (`fr`), anglais (`en`), arabe (`ar`)**.

- Aucune chaîne en dur : tout passe par un catalogue versionné.
- Détection : segment d'URL sur le web (`/fr`, `/en`, `/ar`), langue du système
  sur mobile, choix manuel persistant dans les deux cas.
- Repli : `ar → en → fr`, `en → fr`.
- L'arabe impose le **sens droite-à-gauche (RTL)** : mise en page miroir,
  propriétés CSS logiques, icônes directionnelles inversées.
- Les chiffres restent en numération latine (`latn`) pour les téléphones, les
  distances et les coordonnées, y compris en arabe.
- Formats de date, de nombre, de devise (FCFA) et de téléphone localisés via
  `Intl`.
- Le contenu utilisateur (nom et description d'un lieu) n'est pas traduit
  automatiquement : la langue d'origine est indiquée.
- Les catégories, les libellés d'interface et les pages légales sont traduits.
- SEO : `hreflang` réciproques, `lang` et `dir` sur `<html>`, sitemaps par
  langue, URL canoniques par langue.

**Critères d'acceptation.**

- *Étant donné* la locale `ar`, *quand* j'ouvre n'importe quelle page, *alors*
  la mise en page est en RTL, le texte est en arabe et aucun élément ne déborde.
- *Étant donné* une fiche en français, *quand* je passe en anglais, *alors*
  l'interface change de langue mais le nom du lieu reste inchangé.
- *Étant donné* un numéro de téléphone, *quand* la locale est `ar`, *alors* il
  s'affiche en chiffres latins et reste cliquable.

### 8.6 Hors-ligne

- Web : app-shell + 20 dernières fiches.
- Mobile : 50 dernières fiches + favoris.
- Les actions d'écriture hors-ligne sont **refusées** avec un message clair
  (pas de file d'attente en v1).

### 8.7 Sécurité

- Autorisation vérifiée **côté serveur** sur chaque procédure (aucune RLS
  disponible avec D1).
- Aucun secret dans le client.
- Rate limiting sur toutes les écritures publiques.
- Turnstile sur les formulaires anonymes.
- Validation Zod de toutes les entrées.
- Requêtes SQL paramétrées uniquement.
- Journal d'audit append-only.
- En-têtes de sécurité (CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`).
- Téléversements : type MIME, taille, chemin contrôlés côté serveur.

### 8.8 Vie privée

- Aucun identifiant personnel pour un visiteur anonyme.
- Statistiques agrégées uniquement.
- Pas de cookie de suivi publicitaire.
- Durée de conservation des journaux : 13 mois.
- Politique de confidentialité et mentions légales publiées.

### 8.9 Observabilité

- Erreurs front et back remontées (Sentry).
- Latence et taux d'erreur par procédure API.
- Métrique « recherches sans résultat ».
- Alertes sur pic d'erreurs et sur chute du taux de succès.

### 8.10 Compatibilité

- Web : Chrome, Edge, Firefox, Safari (2 dernières versions majeures).
- Android : 8.0 minimum, test sur 2 Go de RAM.
- Écrans : 360 px à 1920 px de large.

## 9. Modèle de données (vue d'ensemble)

Base **D1 (SQLite)**. Identifiants `text` (UUID v4 générés côté application),
booléens `integer` 0/1, dates ISO 8601 en `text`.

### 9.1 Référentiels

| Table | Colonnes principales |
| --- | --- |
| `regions` | `id`, `nom`, `slug` |
| `departements` | `id`, `region_id`, `nom`, `slug` |
| `communes` | `id`, `departement_id`, `nom`, `slug` |
| `villes_zones` | `id`, `commune_id`, `nom`, `slug`, `latitude`, `longitude` |
| `categories` | `id`, `nom`, `slug`, `icone`, `ordre`, `parent_id` |
| `category_translations` | `category_id`, `langue`, `nom` |

### 9.2 Lieux

| Table | Colonnes principales |
| --- | --- |
| `places` | `id`, `nom`, `nom_normalise`, `description`, `category_id`, `region_id`, `departement_id`, `commune_id`, `ville_zone_id`, `quartier`, `adresse`, `latitude`, `longitude`, `telephone`, `telephone_normalise`, `whatsapp`, `horaires`, `site_web`, `statut_publication`, `statut_verification`, `owner_id`, `source`, `osm_id`, `osm_type`, `licence_source`, `importe_le`, `metadata`, `langue`, `actif`, `created_at`, `updated_at` |
| `place_photos` | `id`, `place_id`, `cle_r2`, `url_publique`, `alt`, `ordre`, `created_at` |
| `place_aliases` | `id`, `place_id`, `alias`, `alias_normalise`, `langue`, `source` |
| `places_fts` | table virtuelle FTS5 (`nom`, `description`, `quartier`, `content='places'`) |

### 9.3 Comptes et autorisations

| Table | Rôle |
| --- | --- |
| `user` | Comptes Better Auth |
| `session` | Sessions |
| `account` | Fournisseurs d'authentification |
| `verification` | Jetons de vérification |
| `profiles` | Prénom, nom, téléphone, `admin_suspendu` |
| `user_roles` | `user_id`, `role` (`professionnel`, `moderateur`, `administrateur`, `super_admin`) |
| `user_permissions` | `user_id`, `permission` |

### 9.4 Contribution et modération

| Table | Rôle |
| --- | --- |
| `signalements` | `place_id`, `type_probleme`, `description`, `traite`, `created_at` |
| `revendications` | `place_id`, `user_id`, `statut`, `created_at` |
| `lots_assignation` | `nom`, `moderateur_id`, `centre_lat`, `centre_lng`, `rayon_m` |
| `assignations_moderation` | `lot_id`, `place_id`, `moderateur_id`, `statut`, `motif_refus`, `traite_le` |
| `journal_admin` | `acteur_id`, `acteur_role`, `action`, `section`, `cible_*`, `resultat`, `avant`, `apres`, `created_at` |

### 9.5 Modules métier (v1.2)

`pharmacie_gardes`, `groupes_garde`, `groupe_garde_membres`, `medicaments`,
`plats`, `chambres`, `favoris`, `alertes_medicament`.

### 9.6 Index obligatoires

- `places(latitude, longitude)` — préfiltre géographique.
- `places(category_id)`, `places(ville_zone_id)`, `places(statut_publication)`.
- `places(telephone_normalise)` — détection de doublons.
- `places(nom_normalise)`.
- `places_fts` (FTS5).
- `assignations_moderation(place_id)` unique partiel sur `statut='a_verifier'`.

## 10. Contrats d'API

API **tRPC** exposée sur `/api/trpc`, consommée par le web et le mobile.

### 10.1 Public

```
search.places({ q?, lat?, lng?, categorySlug?, regionSlug?, villeSlug?,
                quartier?, radiusKm?, limit?, cursor? })
places.byId({ id })
places.bySlug({ slug })
categories.list()
geo.resolve({ q })
geo.reverse({ lat, lng })
```

### 10.2 Contribution

```
proposals.create({ nom, categorieId, latitude, longitude, adresse?, quartier?,
                   telephone?, horaires?, photoKey, turnstileToken })
reports.create({ placeId, typeProbleme, description?, turnstileToken })
```

### 10.3 Compte

```
auth.*                     (Better Auth)
me.profile()
me.favorites.list() / toggle({ placeId })
me.alerts.list() / create() / delete()
```

### 10.4 Professionnel

```
pro.places.list()
pro.places.create() / update({ id, ... })
pro.photos.list({ placeId }) / add({ placeId, key, ordre }) / remove({ id })
pro.stats({ placeId })
pro.claims.create({ placeId })
```

### 10.5 Administration

```
admin.moderation.queue({ cursor })
admin.moderation.approve({ placeId, lat, lng })
admin.moderation.reject({ placeId, lat, lng, motif })
admin.reports.list() / resolve({ id })
admin.claims.list() / approve({ id }) / reject({ id })
admin.accounts.search({ q }) / grantRole() / revokeRole() / setPermissions()
admin.categories.list() / create() / update() / remove()
admin.journal.list({ acteurId?, section?, action?, from?, to?, cursor })
admin.assignments.create() / list()
```

### 10.6 Règles de contrat

- Toute entrée est validée par un schéma Zod partagé dans `packages/domain`.
- Toute procédure renvoie soit une donnée typée, soit une erreur
  `{ code, message }` normalisée.
- Aucune procédure ne renvoie un champ interne (`osm_id`, `owner_id`,
  `statut_publication` d'un lieu non publié).
- Les procédures d'écriture exigent une session valide **et** une permission.

## 11. Rôles et permissions

### 11.1 Comptes de modération, modérateur simple et superviseur (règle validée le 23/12/2026)

- Les comptes destinés à recevoir des tâches sont créés via « Création de compte modération ». Leur approbation ne leur attribue pas automatiquement une responsabilité.
- Tant qu'aucun rôle/responsabilité n'est attribué, le compte ne voit dans son espace que « Prochaine tâche à venir ».
- L'« Espace superviseur » est réservé exclusivement aux comptes auxquels le Super Admin a attribué le rôle superviseur.
- Le rôle de modérateur simple ne donne pas accès à l'Espace superviseur. Un modérateur simple ne voit aucun lieu par défaut ; il ne voit que les lieux explicitement affectés par le Super Admin ou un superviseur. Sans affectation, aucun lieu à traiter ni file générale ne lui est présenté.
- L'attribution du rôle et l'affectation des lieux sont indépendantes. Le superviseur conserve les fonctions de gestion de ses territoires, de son équipe et des missions.
- Ces restrictions doivent être vérifiées côté serveur, en plus de l'affichage conditionnel de l'interface.


| Permission | Visiteur | Professionnel | Modérateur | Administrateur | Super admin |
| --- | --- | --- | --- | --- | --- |
| Rechercher / consulter | ✅ | ✅ | ✅ | ✅ | ✅ |
| Proposer / signaler | ✅ | ✅ | ✅ | ✅ | ✅ |
| Gérer ses fiches | — | ✅ (les siennes) | — | — | ✅ |
| Valider / rejeter un lieu | — | — | ✅ | ✅ | ✅ |
| Traiter les signalements | — | — | — | ✅ | ✅ |
| Traiter les revendications | — | — | — | ✅ | ✅ |
| Gérer les catégories | — | — | — | ✅ (permission) | ✅ |
| Gérer les comptes | — | — | — | ✅ (permission) | ✅ |
| Lire le journal | — | — | — | ✅ (permission) | ✅ |
| Attribuer des rôles | — | — | — | ✅ (permission) | ✅ |

**Règles.**

1. Personne ne peut s'attribuer un rôle à soi-même.
2. Un super administrateur peut tout, sans exception.
3. Les permissions sont vérifiées **dans la couche service**, jamais uniquement
   dans l'interface.
4. Toute action sensible écrit une ligne dans `journal_admin`.

## 12. Règles métier

### 12.1 Publication

- `statut_publication ∈ { en_attente, en_examen, valide, refuse }`.
- Seuls les lieux `valide` **et** `actif = 1` sont visibles publiquement.
- Un lieu importé d'OSM est `valide` à l'import (source fiable, tracée).
- Une proposition humaine est `en_attente`.
- Le rejet enregistre un motif obligatoire.

### 12.2 Distance

- Calculée uniquement depuis la position GPS autorisée de l'utilisateur.
- La position est requise pour accéder aux résultats et aux distances.
- Formule de Haversine, arrondie à 50 m sous 1 km, sinon au km.

### 12.3 Vérification terrain

- Un modérateur ne peut valider ou rejeter que s'il se trouve à **20 m maximum**
  du lieu, position vérifiée côté serveur.

### 12.4 Doublons

- Deux lieux sont candidats au doublon si même téléphone normalisé, ou nom
  similaire (≥ 0,8) et distance < 100 m.
- La fusion conserve la fiche la plus complète et archive l'autre.

### 12.5 Téléphone

- Normalisation au format international `+227XXXXXXXX`.
- Un numéro invalide n'est jamais affiché comme cliquable.

### 12.6 Recherche

Le classement suit deux règles selon l'intention :
- Recherche de proximité sans destination : distance croissante depuis le GPS, après filtrage par pertinence/catégorie.
- Recherche textuelle ou destination explicite : correspondance exacte, pertinence textuelle, puis distance depuis le GPS ; vérification et présence d'un téléphone ne sont que des critères secondaires et ne doivent pas faire remonter un résultat moins pertinent.
Le préfiltre géographique par boîte englobante précède le calcul de distance.

**Normalisation multilingue.** Avant indexation et avant requête :

- latin : minuscules, suppression des accents ;
- arabe : suppression des diacritiques (harakat), unification des variantes de
  alef (`أ إ آ ا`), de ya (`ي ى`) et de ta marbuta (`ة ه`) ;
- les alias (`place_aliases`) sont indexés avec leur langue, ce qui permet de
  trouver un lieu par son nom arabe, français ou anglais.

## 13. Contraintes techniques

- Hébergement **Cloudflare Workers** (web + API).
- Base **D1** (SQLite), accès via **Drizzle**.
- Fichiers **R2**, URLs signées, contrôle type/taille côté serveur.
- Authentification **Better Auth**.
- CAPTCHA **Turnstile**, rate limiting natif Workers.
- Import OSM via **Cron Triggers + Queues**.
- Aucun serveur permanent, aucun conteneur.
- Limites Workers/D1 à valider avant la mise en production (taille de base,
  nombre de paramètres par requête, temps CPU).

## 14. Conformité et obligations légales

- **ODbL** : attribution « © les contributeurs OpenStreetMap » visible et
  provenance conservée pour chaque lieu.
- **Mentions légales**, **politique de confidentialité**, **CGU** publiées.
- **Play Store (v1.1)** : politique de confidentialité accessible, formulaire
  Data Safety, classification de contenu, signature Play App Signing.
- Aucune donnée personnelle collectée sans base légale identifiable.

## 15. Definition of Done

Une fonctionnalité est terminée lorsque :

1. le code est relu (auto-revue documentée) et poussé sur `main` ;
2. les tests unitaires et d'intégration passent ;
3. le typecheck et le lint passent sans erreur ;
4. les critères d'acceptation sont vérifiés manuellement ;
5. la documentation est à jour ;
6. le comportement est vérifié sur un appareil Android réel ;
7. aucune régression n'est constatée sur les parcours existants.

## 16. Indicateurs de succès

| Indicateur | Cible à 3 mois |
| --- | --- |
| Taux de recherches avec clic sur un résultat | > 40 % |
| Taux de recherches sans résultat | < 15 % |
| Temps jusqu'au premier résultat | < 1,5 s |
| Sessions sans plantage (mobile) | > 99,5 % |
| Fiches publiées et vérifiées | > 2 000 |
| Installations PWA / sessions en mode standalone | > 1 000 |
| Complétude des traductions (fr, en, ar) | 100 % |

## 17. Risques

| Risque | Impact | Mitigation |
| --- | --- | --- |
| Perte définitive des données v1 | Élevé | Données OSM déjà extraites dans `seed/` ; export runtime à tenter avant coupure |
| Dérive de périmètre | Élevé | Ce document fait foi ; tout ajout passe par un avenant |
| Limites D1/Workers découvertes tard | Moyen | POC en sprint 0, tests de charge avant production |
| Faible qualité des données OSM (3 % de téléphones, 5 % d'adresses, 0,06 % de quartiers) | Élevé | Enrichissement terrain et partenaires, signalements, modération |
| Coût de la review Play Store (v1.1) | Faible | Décision TWA, compte développeur seulement si GO |
| Réseau lent / appareils faibles | Élevé | Budgets de performance, offline, texte d'abord |
| Perte de SEO au changement de domaine | Moyen | Plan de redirections 301, sitemap, canoniques |

## 18. Gouvernance

- **Décisions techniques** : consignées dans `docs/ARCHITECTURE.md` (section
  ADR). Toute décision structurante fait l'objet d'un ADR.
- **Changements de périmètre** : avenant écrit, validé par le commanditaire.
- **Dépôt et branche** : un seul dépôt, une seule branche (`main`). Aucune
  branche de fonctionnalité, aucune pull request.
- **Historique** : jamais de `push --force`, jamais de réécriture de commits
  déjà poussés.
- **Contrôle qualité** : le pipeline s'exécute à chaque push. Un commit rouge
  est corrigé par un commit suivant, jamais par un reset.
- **Retour arrière** : `git revert` puis redéploiement du dernier état stable.
- **Tags** : aucun. Le repère de version est le SHA du commit, consigné dans
  `docs/RELEASES.md`.
- **Lovable** : aucune dépendance, aucun artefact, aucun service.
- **Livraison** : chaque fin de sprint produit une version déployable.

## 19. Livrables

1. Ce cahier des charges.
2. `docs/ARCHITECTURE.md`.
3. `docs/PLAN_DE_TRAVAIL.md`.
4. `seed/niamey-2026-08-30.json` + `seed/ATTRIBUTION.md`.
5. Monorepo initialisé avec CI.
6. Web déployé sur Workers.
7. PWA mobile installée et vérifiée sur Android 2 Go / 3G.
8. Documentation d'exploitation (runbook).

## 20. Glossaire

| Terme | Définition |
| --- | --- |
| **Lieu** | Établissement ou point d'intérêt référencé |
| **Proposition** | Lieu soumis par un visiteur, en attente de contrôle selon les règles de contribution |
| **Publication** | Action de rendre un lieu visible dans la recherche |
| **Vérification** | Contrôle terrain confirmant l'existence et la position du lieu |
| **Lot d'assignation** | Groupe de lieux confié à un modérateur dans un rayon donné |
| **PWA** | Application web installable sur ordinateur |
| **AAB** | Android App Bundle, format de publication Play Store |
| **ODbL** | Licence Open Database License d'OpenStreetMap |
| **Turnstile** | CAPTCHA invisible de Cloudflare |


## Avenant fonctionnel — comptes professionnels (décision du propriétaire, 2026-12-22)

L'approbation préalable d'un compte professionnel est supprimée. L'inscription active immédiatement le compte et ouvre le dashboard, dont les modules sont déterminés par le type d'activité et les choix déclarés. Cette activation ne constitue pas une certification de conformité du professionnel, de ses produits ou de son établissement.

Tous les comptes sont visibles dans l'administration. Les signalements sérieux ou répétés peuvent placer un compte en alerte, mais ne provoquent pas de sanction automatique. Après étude contradictoire des éléments et, lorsque possible, de la réponse du professionnel, l'administration peut maintenir le compte, le suspendre ou le supprimer. En cas de suspension, un accès restreint permet de consulter le motif, répondre et demander un réexamen ; les fonctionnalités publiques et commerciales sont suspendues. Les décisions sont motivées et journalisées. Aucun seuil chiffré de signalements n'est défini à ce stade.


### Séparation stricte des responsabilités de modération (2026-12-23)
- Un compte créé via « Création de compte modération » n'est pas automatiquement un modérateur de lieux après approbation.
- Seul un compte auquel la responsabilité explicite « Modération des lieux » (`moderation:write`) est attribuée peut figurer dans les listes de modérateurs de lieux, recevoir une affectation directe ou être membre d'une équipe de modération.
- Un compte affecté à une autre responsabilité (gestion des comptes, publicité et partenaires, traitement des signalements, gestion des professionnels ou contenu) ne doit jamais apparaître dans ces listes ni recevoir de lieux du seul fait qu'il possède un compte de modération.
- Le rôle de superviseur est distinct : il est accordé explicitement dans la supervision et n'est pas assimilé à un modérateur simple.
- Lorsqu'on retire la responsabilité « Modération des lieux » ou qu'on la remplace par une autre responsabilité, les affectations directes et missions actives de modération sont clôturées, et le compte est retiré de l'équipe de modération.
- Ces règles doivent être appliquées côté serveur dans les listes, les affectations et les accès, pas seulement masquées dans l'interface.

### Exclusivité de la prise en charge des lieux (décision confirmée le 23/12/2026)
- Un lieu pris en charge par un superviseur ou un modérateur ne peut pas être traité simultanément par une autre personne.
- Cette exclusivité couvre les missions d'équipe et les affectations directes ; elle doit être garantie en base, pas uniquement par une vérification préalable dans l'API.
- Le lieu redevient disponible lorsque la mission ou l'affectation active est clôturée/annulée.
- Le Super Admin conserve un mécanisme explicite de reprise/réaffectation, qui clôt l'ancienne prise en charge avant d'en créer une nouvelle.


## Gestion évolutive des activités professionnelles (23/12/2026)

- Les activités choisies lors de l'inscription constituent la sélection initiale du compte professionnel.
- Le professionnel peut ensuite ajouter ou retirer des activités depuis une rubrique dédiée « Gérer mes activités », séparée des informations générales de l'établissement.
- Après enregistrement, les rubriques et capacités du tableau de bord (notamment les catalogues produits et services) sont recalculées à partir des activités enregistrées.
- La mise à jour des activités utilise une requête dédiée et conserve les autres informations de l'établissement sans exiger une nouvelle saisie du profil.
- Retirer une activité masque les fonctions correspondantes ; les produits, services et autres données déjà enregistrés ne sont pas supprimés. Si l'activité est réactivée, ses données restent disponibles.
- Un compte suspendu ne peut pas modifier ses activités.
- Stockage existant réutilisé : `professional_establishments.details_json.activitySectors` et `account_applications.activity_sectors_json`. Aucune migration de base n'est nécessaire pour cette évolution.
