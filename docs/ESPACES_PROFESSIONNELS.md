# Espaces professionnels UPK

## Décision structurante

Un compte professionnel gère une seule fiche établissement. Il n'existe pas de compte parent capable de gérer plusieurs annexes.

Chaque annexe est enregistrée comme un établissement autonome :
- compte propriétaire distinct ;
- fiche et identifiant distincts ;
- coordonnées GPS, adresse et zone propres ;
- téléphone, WhatsApp, horaires et photos propres ;
- catalogue, stock et services propres ;
- visibilité et classement selon sa propre position.

Aucune donnée d'une annexe ne doit être héritée ou partagée automatiquement avec une autre.

## Types d'espaces

### Commerce
Pharmacies, alimentations, boutiques et supermarchés.
- profil et coordonnées ;
- catalogue des produits ;
- prix en FCFA, disponibilité et quantité en stock ;
- unité de stock ;
- numéro de lot et date de péremption facultatifs ;
- photos de produits facultatives.

### Hébergement
Hôtels, auberges et résidences meublées.
- profil et présentation ;
- photos des chambres, façade et espaces communs ;
- équipements et services (Wi-Fi, restaurant, piscine, parking, climatisation, etc.) ;
- téléphone, WhatsApp, horaires d'accueil et itinéraire.
- aucune réservation ni aucun paiement dans UPK.

### Automobile et mécanique
Garages, mécaniciens, électriciens auto, spécialistes pneus, carrosserie et mécanique moto.
- profil et présentation ;
- types de véhicules pris en charge ;
- liste des réparations et services ;
- téléphone, WhatsApp, horaires et itinéraire.
- aucune réservation ni aucun paiement dans UPK.

## Règles de sécurité et de publication

- Le visiteur consulte les fiches publiques sans créer de compte.
- Un espace professionnel est activé dès la fin de l'inscription, sans approbation préalable du Super Administrateur.
- Un professionnel ne peut lire ou modifier que les données rattachées à son propre identifiant propriétaire.
- Les photos, produits, services et journaux sont rattachés à une seule fiche établissement.
- Les actions de gestion sont journalisées.
- L'accès immédiat au compte ne vaut pas validation de conformité des informations, produits ou du lieu ; les contrôles et signalements sont traités selon le dispositif de surveillance continue ci-dessous.
- Les données manquantes ne sont jamais inventées.
- Les images doivent être compressées, optimisées WebP et stockées dans R2 avant leur mise en production.
- Les pages doivent rester rapides sur mobile et les connexions lentes.

## Surveillance, alertes et sanctions administratives (décision du propriétaire, 2026-12-22)

- Tous les comptes professionnels sont visibles et consultables dans l'administration, avec l'état du compte, les signalements reçus, leur nature, les pièces disponibles et l'historique des décisions.
- Le dashboard professionnel est accessible dès l'inscription. Ses modules sont adaptés aux choix et à l'activité déclarés.
- Un compte peut être actif, en alerte ou suspendu. La suppression est distincte et ne doit jamais être assimilée à une suspension.
- Des signalements répétés ou sérieux (produits non conformes, établissement ou lieu non conforme, informations trompeuses ou autre manquement) peuvent placer le compte en alerte. Aucun seuil numérique automatique n'est fixé à ce stade.
- Les signalements ne suspendent ni ne suppriment automatiquement le compte. L'administration étudie les faits et les éléments, puis décide de maintenir, suspendre ou supprimer le compte.
- Pendant une suspension, le professionnel conserve un accès restreint pour consulter le motif, répondre aux signalements et demander un réexamen. Les fonctions publiques et commerciales sont suspendues.
- Chaque décision doit être motivée et inscrite dans le journal d'administration.

## Modèle de données

- `professional_establishments` : une ligne par compte propriétaire, avec contrainte unique sur `owner_id`.
- `establishment_products` : produits et stock d'un commerce.
- `establishment_services` : services d'un hébergement, garage ou autre professionnel.
- `establishment_photos` : photos propres à la fiche.
- `professional_activity_log` : journal des actions.

Les contraintes uniques et les clés étrangères empêchent le partage accidentel de données entre annexes.

## État d'implémentation

La migration de base, les modèles Drizzle, le premier espace professionnel et les API de profil/catalogue sont ajoutés sur `main`. La revue préalable des demandes professionnelles est une ancienne règle, remplacée par l'activation immédiate et la surveillance continue décidées le 2026-12-22.

Restent à terminer et vérifier avant toute ouverture :
- formulaires métier complets pour hébergements et automobile ;
- gestion des photos avec compression et stockage R2 ;
- liaison contrôlée entre la fiche professionnelle et la fiche publique de recherche ;
- contrôle après inscription des signalements, alertes, suspensions, réexamens et suppressions ;
- affichage public des produits/services ;
- tests d'isolation entre comptes, annexes et catégories métier ;
- application de la migration en production uniquement après CI vert et accord explicite.

Aucun déploiement de production n'est autorisé par ce document.


### Réponses aux signalements et demandes de réexamen
- Le professionnel consulte les signalements liés à ses lieux, leur motif, leur description et leur état de traitement depuis son tableau de bord.
- Il peut transmettre une réponse écrite ou demander formellement un réexamen, y compris lorsque son compte est suspendu.
- Les réponses et demandes de réexamen sont historisées séparément des signalements ; elles ne ferment ni ne modifient automatiquement le signalement.
- L’administration doit consulter ces éléments avant toute décision. Un signalement, une réponse ou une demande de réexamen ne déclenche jamais automatiquement une suspension ou une suppression.
