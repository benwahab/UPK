# Benchmark du moteur de recherche UPK

## Objectif

Mesurer le moteur actuel avant d'en changer l'architecture. Le moteur de référence reste SQLite FTS5 + index normalisés + alias + repli flou + filtres géographiques + classement par proximité. Ce protocole ne modifie ni les résultats métier ni les seuils de recherche.

## Règles de comparaison

- Comparer les moteurs sur exactement le même instantané de données et le même jeu de requêtes.
- Garder les mêmes coordonnées GPS, le même pays, les mêmes filtres et la même limite de résultats.
- Séparer les mesures sans GPS, avec GPS, par nom exact, par catégorie et par alias.
- Exécuter un échauffement avant les mesures ; répéter chaque requête au moins 30 fois.
- Rapporter médiane (P50), P95, débit, mémoire et qualité des résultats. Ne jamais présenter une mesure synthétique comme une mesure de production D1.
- Ne pas faire échouer la CI sur un seuil de durée absolu : les runners GitHub ont une variabilité matérielle.

## Jeux de données

Générer des instantanés déterministes de 10 000, 50 000 et 100 000 lieux, avec une graine fixe. Chaque lieu doit avoir un identifiant stable, un nom, un nom normalisé, une catégorie, un pays, une position, un statut de publication et un statut de vérification.

Répartition indicative à conserver entre tailles :

- 55 % commerces et services courants ;
- 15 % santé ;
- 10 % éducation et administrations ;
- 10 % transport et hébergement ;
- 10 % autres catégories.

Ajouter des alias multilingues pour une partie des lieux (français, anglais, arabe, haoussa et zarma), des noms proches, des noms partagés, des doublons potentiels et des lieux sans coordonnées. Les mêmes enregistrements doivent être importés dans chaque moteur testé.

## Jeu de requêtes de référence

| Famille | Exemples | Ce qu'on vérifie |
| --- | --- | --- |
| Nom exact | Pharmacie du Plateau | précision et priorité du nom exact |
| Préfixe | phar, rest | rapidité des suggestions |
| Faute de frappe | farmacie, pharmachie du plateu | rappel et qualité du meilleur résultat |
| Alias | Comptoir de santé, Plateau Pharmacy | rappel des alias et langue |
| Arabe | صيدلية, صيدلية النور | normalisation et rappel |
| Haoussa / zarma | requêtes validées par locuteurs natifs | couverture réelle, sans traductions inventées |
| Catégorie | pharmacie, restaurant | précision de catégorie |
| Catégorie + zone | pharmacie à Niamey, restaurant au Plateau | exactitude du filtre géographique |
| Proximité GPS | pharmacie près de moi | distance, ordre et extension du rayon |
| Aucun résultat | chaîne inexistante | absence de faux positifs et coût du repli |

Les requêtes haoussa et zarma doivent être relues par des locuteurs natifs avant d'entrer dans le jeu de référence.

## Mesures à publier

Pour chaque taille de jeu et famille de requêtes :

1. P50 et P95 du temps de réponse, séparément pour recherche et suggestions.
2. Nombre de requêtes SQL exécutées et temps passé en base, si le driver permet de le mesurer proprement.
3. Precision@5 et Recall@20 sur un jeu de résultats attendus annoté.
4. Taux de premier résultat correct pour les noms exacts et les fautes.
5. Erreur de classement géographique : vérifier que les distances calculées correspondent aux coordonnées et que les règles de pertinence restent respectées.
6. Taille de l'index, mémoire consommée et temps d'import / synchronisation.

Ne pas agréger toutes les familles dans une seule moyenne : une bonne moyenne peut masquer une régression sur l'arabe, les fautes ou la proximité.

## Comparaison des solutions

### Référence A — UPK actuel

SQLite FTS5, index existants, alias et repli flou. C'est la référence obligatoire.

### Candidat B — Meilisearch

Tester la tolérance aux fautes, les synonymes, les filtres et la recherche géographique. Mesurer aussi le coût opérationnel : hébergement, synchronisation D1, latence réseau, sauvegardes et cohérence des données.

### Candidat C — Typesense

Alternative à Meilisearch, pas un second moteur à déployer en parallèle. Répéter exactement le même protocole et le même jeu de données.

### Optimisation géographique — H3

Évaluer H3 comme index spatial complémentaire uniquement si les mesures montrent que les filtres géographiques ou les recherches de proximité sont un goulot d'étranglement. H3 ne remplace pas le moteur textuel et ne doit pas dégrader le calcul exact des distances.

## Critères de décision

Ne retenir un candidat externe que s'il améliore nettement P95 et/ou la qualité sur les requêtes difficiles, sans dégrader les résultats GPS, le fonctionnement hors réseau externe, la cohérence des données ni les coûts d'exploitation.

Une amélioration de latence seule ne suffit pas si les résultats deviennent moins pertinents. Toute modification du classement doit être couverte par des tests métier avant intégration.

## État initial

- Le dépôt contient déjà des tests fonctionnels pour FTS5, fautes, alias, arabe, filtres de zone, pagination et proximité.
- L'extension progressive du rayon de proximité (25, 50 puis 100 km) est déjà intégrée.
- Les temps P50/P95 sur D1 en production ne sont pas encore mesurés.
- Aucun résultat de benchmark comparatif SQLite / Meilisearch / Typesense n'est disponible à ce stade.
- Ce document définit le protocole ; il ne constitue pas un résultat de performance ni la preuve qu'un moteur externe est nécessaire.


## Exécuter le benchmark local

Depuis la racine du dépôt, avec les dépendances installées :

```bash
UPK_SEARCH_BENCHMARK=1 pnpm --filter @upk/api benchmark:search
```

Par défaut, le runner teste 10 000, 50 000 et 100 000 lieux, avec 30 répétitions par requête et 5 échauffements. Pour un essai plus court :

```bash
UPK_SEARCH_BENCHMARK=1 UPK_SEARCH_BENCHMARK_SIZES=10000 UPK_SEARCH_BENCHMARK_ITERATIONS=10 pnpm --filter @upk/api benchmark:search
```

Le runner crée une base SQLite locale temporaire, applique les migrations nécessaires et appelle directement le dépôt de recherche UPK. Il mesure les recherches et les suggestions, puis écrit un rapport JSON dans les logs Vitest. Les données sont synthétiques et déterministes ; elles ne sont pas injectées dans D1 ni publiées.

Le runner actuel mesure les latences et expose le nombre de résultats ainsi que le premier résultat pour inspection. Il ne calcule pas encore Precision@5 / Recall@20 et ne compare pas automatiquement Meilisearch ou Typesense. Ces étapes nécessitent un jeu de vérité terrain annoté et des instances comparables des moteurs. Les mesures locales ne doivent pas être assimilées aux performances D1 ou à celles de l'application en production.
