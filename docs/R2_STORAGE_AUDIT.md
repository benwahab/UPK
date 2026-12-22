# Audit du stockage R2 — partenaires, publicités et photos professionnelles

Date de l'audit : 2026-12-23  
Dépôt : `benwahab/UPK`, branche `main`

## État des lieux initial — risques avant corrections

Les constats de cette section décrivent les risques identifiés avant l'implémentation détaillée ci-dessous ; ils ne décrivent plus tous le code actuel.

### Photos professionnelles

Les remplacements et suppressions de photos professionnelles utilisent la file durable `professional_r2_cleanup`. Les uploads compensent un échec D1 en tentant de supprimer le nouvel objet R2 ; si cette compensation échoue, une tâche est ajoutée à la file. Les mises à jour de références publiques sont groupées dans un batch D1.

Cette file reste exclusivement réservée aux ressources professionnelles et à leur cycle de vie. Ne pas y inscrire les partenaires ou les publicités.

### Partenaires et publicités — `apps/web/src/routes/api/partners.ts`

- L'upload multipart crée directement un objet sous `partners/` ou `ads/`. La route retourne sa clé au client ; la sauvegarde ultérieure du contenu est une étape séparée. Un client qui abandonne le formulaire peut donc laisser un objet non référencé. Une compensation de requête seule ne résout pas ce cas d'abandon.
- La suppression d'une publicité image enregistre d'abord le contenu sans l'annonce, puis supprime l'objet R2. Si la suppression R2 échoue, l'annonce a déjà disparu et le fichier reste orphelin.
- La suppression directe d'un fichier partenaire/publicité appelle R2 sans file de reprise.
- La suppression d'une publicité vidéo utilise Cloudflare Stream et ne relève pas d'une file R2.

### Publicités expirées — `apps/web/src/server.ts`

Le cron supprime les images R2 avant de retirer les annonces expirées de `site_content`. Une panne après suppression de l'image et avant mise à jour D1 peut laisser une annonce qui référence un média absent. Le prochain cron peut retenter le traitement, mais la cohérence reste différée.

## Conception recommandée

Créer une file générique distincte, par exemple `r2_object_cleanup`, avec au minimum :

- identifiant stable ;
- clé d'objet R2 ;
- domaine propriétaire contrôlé (`partners`, `ads`, etc.) ;
- état `pending/done`, compteur de tentatives, erreur générique et horodatages ;
- index sur l'état et la date de création.

Le processor doit être idempotent, traiter un lot borné, ne jamais exposer les clés R2 dans les journaux destinés à l'interface et conserver les tâches terminées comme historique. En cas d'échec R2 ou D1, la tâche doit rester rejouable.

### Intégrité des suppressions

Pour supprimer une annonce image, la modification de `site_content`, la suppression des événements associés et l'insertion de la tâche R2 doivent être enregistrées dans un même batch D1. L'insertion dans la file doit être conditionnée à la réussite effective de la modification du contenu. Les suppressions directes doivent passer par la même file.

Pour les annonces expirées, enregistrer les clés R2 dans la file et retirer les annonces dans une opération D1 cohérente ; éviter de supprimer les objets avant que l'état D1 soit durablement enregistré. Préserver les annonces vidéo et leur traitement Cloudflare Stream existant.

### Cycle de vie des uploads

Une file de nettoyage de suppression ne suffit pas à traiter les uploads abandonnés. Il faut un protocole de staging/finalisation avec expiration : les objets nouvellement téléversés restent temporaires jusqu'à leur référencement durable dans le contenu ; un nettoyage périodique ne supprime que les uploads temporaires expirés et non finalisés. Ne jamais balayer/supprimer arbitrairement les préfixes `partners/` ou `ads/`.

## Tests indispensables avant intégration

- échec de suppression R2 puis reprise réussie ;
- échec d'écriture D1 après suppression R2 et rejeu idempotent ;
- rollback D1 : aucune tâche orpheline ne doit être créée ;
- concurrence de deux mises à jour de `site_content` : aucune annonce ajoutée simultanément ne doit être perdue ;
- suppression directe, suppression d'annonce image et expiration d'annonce ;
- upload abandonné, upload finalisé et expiration d'un staging ;
- séparation stricte des files professionnelle et générique.

## Garde-fous de production

- La migration générique éventuelle (proposition : `0048`) ne doit pas être appliquée en production sans sauvegarde R2 fraîche, vérifiée, puis autorisation explicite distincte.
- Ne pas déployer le Worker dans le cadre de cet audit sans cette même procédure et autorisation.
- Aucun changement de logique métier, aucune suppression de données de production et aucune modification de la file professionnelle ne sont autorisés par ce document.
- L'interface d'administration générique devra afficher des compteurs et états sûrs, sans exposer les clés R2 ni les erreurs internes brutes.

## Implémentation dans le dépôt (branche main)

Les éléments suivants sont désormais codés dans le dépôt :

- migration proposée 0048_shared_r2_cleanup_outbox.sql : file générique et table de staging des uploads ;
- processor packages/api/src/r2-object-cleanup.ts : reprise idempotente, lots bornés, tentatives et mise en file des uploads temporaires expirés ;
- export du processor et branchement sur le cron Worker existant ;
- upload partenaires/publicités : inscription en staging après dépôt R2, compensation si l'inscription D1 échoue ;
- sauvegarde du contenu : finalisation des uploads référencés et mise en file des anciennes images retirées, avec garde contre les mises à jour concurrentes ;
- suppression d'annonce image et suppression directe d'un fichier : mise en file durable au lieu d'un appel R2 direct ;
- expiration des annonces : retrait D1 et mise en file des images dans un batch cohérent ; les vidéos gardent leur traitement Cloudflare Stream ;
- endpoint d'administration protégé et panneau de suivi des files dans l'espace professionnel admin, sans exposer les clés R2.

Les tests unitaires du processor et un test d'intégration `workerd` avec D1 réel sont ajoutés. Le test d'intégration vérifie la suppression d'un upload expiré ainsi que le rollback du batch lorsque le retrait de la ligne de staging échoue. Le commit de base `69242f3d` a passé la CI complète (lint, typecheck, tests, build et E2E). Les corrections et tests ajoutés après ce commit sont encore en cours de validation CI ; suivre le dernier run du dépôt avant toute mise en production.

## État de production

Migration 0048 non appliquée ; aucun déploiement Worker effectué. Le code de production ne peut donc pas encore utiliser ces tables ou ce processor. Ne pas appliquer la migration ni déployer sans sauvegarde R2 fraîche vérifiée et autorisation explicite distincte.
