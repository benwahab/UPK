# Assistant vocal et recherche intelligente

|                    |                                                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Version**        | 1.1                                                                                                                                               |
| **Périmètre**      | Accueil vocal, compréhension des demandes, recherche de lieux, questions complémentaires                                                          |
| **Infrastructure** | Cloudflare Workers + D1 + R2 uniquement, sans service vocal cloud                                                                                 |
| **Code**           | `packages/domain/src/assistant.ts`, `packages/i18n/src/assistant.ts`, `apps/web/src/components/voice-assistant.tsx`, `apps/web/src/lib/speech.ts` |

## 1. Ce que fait l'assistant

L'assistant est monté dans le layout `/$locale` : il est disponible sur
l'accueil, les fiches et les pages légales. Il ne remplace pas le moteur de
recherche existant : il comprend la demande, appelle `search.places`, puis
transmet la recherche au moteur principal et affiche les résultats dans la
page.

Il sait traiter :

- une catégorie : « Trouve une pharmacie près de moi » ;
- un quartier : « Je cherche le quartier Yantala » ;
- une ville : « Les restaurants à Bamako » ;
- un nom exact : « Où se trouve l'hôtel Univers ? » ;
- une faute ou une variante : « Pharmacie la fayete » ;
- une catégorie avec une ville ou un quartier : « pharmacie ouverte à
  Niamey », « restaurant au Plateau » ;
- un lieu précis après la frappe : les suggestions de la base UPK sont
  proposées dès deux caractères et ouvrent directement la fiche choisie ;
- une question complémentaire après un résultat : horaires, téléphone,
  adresse, site web, distance, résultat suivant, ouverture de la fiche ;
- une salutation : « Bonjour », « Good morning », « Fofo ».

Les intentions sont détectées dans `parseAssistantQuery`, sans appel réseau.
Le texte original est conservé : une faute de frappe n'est jamais remplacée
silencieusement par le premier résultat. Quand aucune intention n'est reconnue,
Ben interroge quand même `search.places` avec le texte saisi : si la base
retourne des lieux plausibles, il les affiche au lieu de répondre seulement
« je n'ai pas compris ».

## 2. Accueil vocal

### 2.1 Heure locale

`greetingPeriod` lit l'heure dans le fuseau de l'appareil avec
`Intl.DateTimeFormat`. Le navigateur fournit le fuseau réel (`Africa/Niamey`,
`Africa/Bamako`, `Africa/Ouagadougou`, etc.). Aucune heure serveur n'est
utilisée.

| Heure locale  | Message                            |
| ------------- | ---------------------------------- |
| 05:00 à 13:59 | « Bonjour et bienvenue sur UPK ! » |
| 14:00 à 04:59 | « Bonsoir et bienvenue sur UPK ! » |

Le message est suivi de : « Que souhaitez-vous rechercher aujourd'hui ? ».

Limite : si l'horloge ou le fuseau de l'appareil est mal réglé, la salutation
suit ce réglage. UPK ne demande pas la géolocalisation au chargement uniquement
pour corriger l'heure, afin de ne pas afficher une demande de permission non
sollicitée.

### 2.1 bis Délai d'une seconde (2026-12-11)

Le message de bienvenue est prononcé à voix haute 1 seconde après le
lancement (ouverture) de Ben (`GREETING_DELAY_MS`). Si Ben est fermé avant, le
minuteur est annulé. Si le navigateur bloque le son, la notice « Activer la
voix » existante s'affiche et le message est dit au premier toucher.

### 2.2 Une seule fois par ouverture

Un indicateur de module (`greetedThisOpen`) empêche la répétition lors des
navigations internes. Un rechargement complet de la page crée un nouveau
contexte JavaScript et peut donc relancer l'accueil, ce qui correspond à une
nouvelle ouverture effective.

L'utilisateur peut désactiver l'accueil dans le panneau. Le choix est conservé
dans `localStorage` sous `upk-assistant-greeting` (`on`/`off`).

### 2.3 Autoplay et premier geste

Les navigateurs peuvent bloquer la synthèse vocale avant une interaction. Si
la lecture automatique est bloquée, le panneau affiche « Activer la voix » et
un bouton compact apparaît près du bouton de l'assistant. Le premier
`pointerdown` ou `keydown` déclenche la lecture. L'utilisateur peut aussi
arrêter la voix à tout moment.

## 3. Voix, langues et limites réelles

| Langue   | Code reconnaissance | Synthèse                    | État           |
| -------- | ------------------- | --------------------------- | -------------- |
| Français | `fr-FR`             | Voix système                | Pris en charge |
| Anglais  | `en-US`             | Voix système                | Pris en charge |
| Arabe    | `ar-SA`             | Voix système, interface RTL | Pris en charge |
| Haoussa  | `ha-NG`             | Voix système si installée   | Expérimental   |
| Zarma    | `dje`               | Voix système si installée   | Expérimental   |

Pour la voix de Ben, la sélection privilégie désormais une voix masculine
lorsque le système expose cette information ou un nom de voix identifiable
comme masculin. Les voix explicitement féminines sont écartées lorsqu'une
alternative existe ; le pitch est légèrement abaissé. **Limite :** l'API Web
Speech ne normalise pas le genre des voix. Si Android ou le navigateur ne
fournit aucun indice exploitable, UPK ne peut pas garantir à lui seul le genre
réel de la voix système ; une vérification sur le téléphone cible reste
nécessaire.

La reconnaissance et la synthèse utilisent uniquement les API du navigateur
(`SpeechRecognition` / `webkitSpeechRecognition` et `speechSynthesis`). Aucun
enregistrement audio n'est envoyé à UPK, aucun service tiers n'est ajouté et
aucune clé d'API vocale n'est nécessaire. Le navigateur peut toutefois envoyer
l'audio à son propre service de reconnaissance ; ce comportement dépend du
navigateur et du système.

**Limite vérifiée :** les tests automatisés simulent `SpeechRecognition` et
`speechSynthesis` pour vérifier le comportement de l'interface. Ils ne prouvent
pas la qualité acoustique réelle sur un téléphone Android 2 Go en 3G. La
qualité haoussa et zarma doit être validée sur les appareils cibles avec des
locuteurs natifs avant de la présenter comme une prise en charge complète. Si
la voix ou la reconnaissance n'est pas disponible, l'assistant l'indique et
propose la saisie écrite ; il ne prétend pas avoir compris.

## 4. Compréhension des demandes

Le parseur normalise les accents, la casse, les apostrophes et l'arabe
(diacritiques, alef, ya, ta marbuta). Il retire les formules de politesse, les
verbes introductifs et les articles, puis cherche :

1. une salutation et les formules de politesse ;
2. une catégorie, via des alias français, anglais, arabes, haoussa et zarma,
   y compris avec une faute sur un mot au milieu de la phrase ;
3. une intention de proximité (« près de moi », « la plus proche », « near
   me », « kusa da ni », « sambu ») ;
4. une question complémentaire quand aucun lieu n'est demandé ;
5. le texte restant, nettoyé des modificateurs (« ouverte », « pas cher »,
   « 24h ») puis transmis au moteur.

Exemples testés :

| Demande                              | Interprétation                                |
| ------------------------------------ | --------------------------------------------- |
| `Trouve une pharmacie près de moi.`  | catégorie `pharmacie`, proximité              |
| `Où se trouve l'hôtel Univers ?`     | catégorie `hotel`, critère `univers`          |
| `Trouve un restorant à Niamey`       | catégorie `restaurant`, ville `niamey`        |
| `Pharmacie ouverte`                  | catégorie `pharmacie`, sans critère parasite  |
| `Je cherche le quartier Yantala.`    | nom `yantala` (le moteur détecte le quartier) |
| `Pharmacie la fayete`                | nom complet conservé, correction proposée     |
| `Ina neman kantin magani kusa da ni` | catégorie `pharmacie`, proximité              |
| `Quels sont les horaires ?`          | question complémentaire `hours`               |

## 5. Recherche renforcée

Le moteur existant est conservé. Les ajouts sont les suivants.

- **Alias de catégories** : anglais, arabe, haoussa et zarma en plus du
  français. Un alias ne s'applique à une requête écrite que si la requête
  entière est une catégorie ; « Pharmacie du Plateau » reste un nom.
- **Fautes et variantes** : FTS5 en préfixe, puis repli `LIKE` sur les
  premiers caractères, puis `isFuzzyMatch` (distance d'édition adaptée à la
  longueur). Le repli s'exécute aussi quand FTS renvoie des résultats mais
  aucun nom exact.
- **Quartiers et villes fautifs** : préfixe SQL puis comparaison floue en
  TypeScript, avec priorité au quartier exact et sans transformer une recherche
  de proximité en recherche de quartier.
- **Correction non silencieuse** : l'accueil affiche « Vouliez-vous dire
  “…” ? » et l'assistant demande confirmation. Le clic ou la confirmation est
  nécessaire avant de relancer sur le nom corrigé.
- **Nom exact prioritaire** : un nom exact reste devant un résultat plus
  proche ; le tri par distance ne s'applique qu'après l'intention et l'exactitude.
- **Catégorie + lieu** : le parseur sépare la catégorie du quartier, de la
  ville ou du nom. Le moteur applique le filtre géographique avant la
  catégorie ; un nom exact reste prioritaire sur une interprétation
  catégorie + quartier.
- **Modificateurs** : « ouverte », « pas cher », « 24h » ne deviennent plus des
  critères textuels qui masquent les résultats.
- **Limite de page** : le repli flou peut ajouter des candidats, mais la
  réponse est toujours tronquée à `limit`; le total affiché avec `+` reste
  volontairement approximatif quand D1 n'est pas compté.
- **Aucun résultat** : message exact « Je n'ai pas trouvé cet endroit dans
  UPK… » avec un lien vers le formulaire de contribution existant. Aucun
  nouveau circuit de contribution n'est créé.

## 6. GPS et distances

- **Le GPS est obligatoire pour toute recherche**, pas seulement pour une
  demande de proximité ou une catégorie seule. Cela inclut les recherches par
  nom, ville, quartier, les suggestions et les recherches lancées par Ben.
- Chaque recherche récupère une position fraîche via
  `navigator.geolocation.getCurrentPosition` avec `maximumAge: 0` et
  `enableHighAccuracy: true`. Une ancienne position ne doit pas servir de
  contournement.
- Les coordonnées `lat`/`lng` de l'URL ne constituent jamais une preuve
  d'autorisation GPS. Le loader SSR renvoie toujours une liste vide ; les
  recherches et suggestions client restent désactivées jusqu'à ce que la
  position fraîche de la session corresponde aux coordonnées de navigation.
  Une URL forgée ou partagée ne doit donc jamais afficher des résultats avant
  la vérification GPS du navigateur. Si une nouvelle demande GPS échoue, la
  position autorisée en mémoire est invalidée ; un changement de coordonnées
  via navigation interne déclenche une nouvelle vérification.
- Sans position autorisée et disponible, aucune recherche ni suggestion ne
  doit afficher de résultat. L'interface explique le problème et permet de
  réessayer ; aucun repli par ville/adresse/IP ou recherche sans GPS n'est
  autorisé.
- Le bouton « Fermer » de l'avis GPS masque uniquement cet avis. Il ne donne
  pas accès à la recherche ; celle-ci reste bloquée tant que le GPS n'est pas
  disponible.
- Le tri et le calcul des distances utilisent les coordonnées GPS réellement
  obtenues ; aucune distance n'est inventée.
- Dans le panneau de Ben, `originFor` récupère la position avant chaque
  recherche et bloque la requête si elle échoue.

Depuis le 2026-12-04, les résultats et suggestions de Ben ne portent que sur
le pays où se trouve la personne (pays déduit de la position, voir
`docs/AI_HANDOFF.md` §11).

## 7. Interface et accessibilité

- Bouton flottant avec `aria-label`, panneau `role="dialog"`, messages
  `aria-live="polite"`.
- Champ texte toujours disponible dans le panneau, même quand la voix échoue.
- États visibles : écoute, recherche, parole, erreur, voix indisponible.
- Reconnaissance vocale : jusqu'à 5 hypothèses par énoncé, choisies par
  confiance puis par capacité de l'assistant à reconnaître la catégorie ou la
  proximité. La transcription intermédiaire s'affiche dans le champ pendant
  l'écoute ; seule la transcription finale déclenche la recherche.
- Suggestions écrites : liste accessible `role="listbox"` alimentée par
  `search.suggest` après 220 ms ; un clic ouvre la fiche du lieu.
- Bouton d'arrêt de la voix.
- Sélecteur de langue de l'assistant indépendant de l'URL de recherche ; la
  langue de l'interface reste `fr`, `en` ou `ar`.
- En arabe, le panneau passe en `dir="rtl"` et utilise la police arabe des
  tokens.

## 8. Poids et performance

Mesure du build client après intégration :

| Élément                                       | Taille                           |
| --------------------------------------------- | -------------------------------- |
| Total `apps/web/dist/client`                  | 853 681 octets                   |
| Total avant l'assistant (référence)           | 765 334 octets                   |
| Écart total                                   | +88 347 octets (+11,5 %)         |
| Chunk contenant l'assistant (`distance-*.js`) | 15 901 octets, 5 116 octets gzip |

Le découpage des routes déplace une partie du code entre `index` et
`_locale` ; l'écart total est donc plus fiable que la variation d'un seul
fichier. Aucune dépendance npm n'a été ajoutée. Le code vocal reste dans un
chunk chargé avec le layout, ce qui permet de l'utiliser sur toutes les pages
sans nouvelle requête au moment de l'ouverture du panneau.

## 9. Tests

```bash
pnpm --filter @upk/domain test   # 41 tests
pnpm --filter @upk/i18n test     # 10 tests
pnpm --filter @upk/api test      # 44 tests
pnpm typecheck                   # 6 projets
pnpm lint
pnpm e2e                         # 49 passés, 3 ignorés
```

Les 12 parcours E2E de l'assistant (24 exécutions desktop + mobile) couvrent :
accueil du matin, accueil du soir, absence de répétition après navigation,
désactivation, autoplay bloqué et activation au premier geste, recherche vocale
de catégorie avec GPS frais, suggestions écrites dès la frappe, modificateur
ignoré, incompréhension puis saisie écrite, message de lieu introuvable,
correction non silencieuse, question complémentaire et changement de langue.

## 10. Fichiers à modifier

| Besoin                                              | Fichier                                                                     |
| --------------------------------------------------- | --------------------------------------------------------------------------- |
| Ajouter un alias ou une intention                   | `packages/domain/src/assistant.ts`                                          |
| Modifier un message dans les trois langues          | `packages/i18n/src/assistant.ts`                                            |
| Modifier le panneau ou le flux                      | `apps/web/src/components/voice-assistant.tsx`                               |
| Modifier la reconnaissance ou la synthèse           | `apps/web/src/lib/speech.ts`                                                |
| Modifier le message « aucun résultat » de l'accueil | `packages/i18n/src/assistant.ts` et `apps/web/src/routes/$locale/index.tsx` |

## Demandes mal formulées (2026-12-11)

- `NEED_PHRASES` (`packages/domain/src/assistant.ts`) traduit des besoins sans catégorie nommée en catégorie : « j'ai faim » → restaurant, « mal à la tête » → pharmacie, « je suis malade » → santé, « en panne » → garage, « plus d'essence » → station-service, « dormir » → hôtel, « du pain » → commerce/boulangerie (fr, en, ar). Appliqué seulement si aucune catégorie n'a été reconnue ; une nouvelle expression se teste dans `assistant-needs.test.ts`.
- « proche », « pas loin » valent « près de moi » ; « أريد », « أحتاج », « أرغب في » sont retirés de la requête ; « aide moi », « help me », « ساعدني » déclenchent l'intention `help` (message `assistant.help` + exemples).
- Les questions complémentaires de distance sont reconnues par des formulations explicites (« quelle distance », « combien de km », « how far », « كم تبعد »). Le mot isolé « combien » ne suffit plus : une question de prix ne doit pas être classée comme une distance.
- La correction vocale approximative applique un seuil maximal de 20 % de différence afin de limiter les substitutions hasardeuses de noms propres. Les tests vérifient notamment que « Niamey » reste inchangé.
- Si l'accueil vocal est bloqué puis Ben est fermé, le bouton « Activer la voix » reste visible dans le lanceur. Les écouteurs automatiques ne restent actifs que lorsque le panneau est ouvert.
- Les messages exacts « lieu introuvable » et « incompréhension » sont **inchangés** (décision du propriétaire, testés). Le guidage s'ajoute dessous : boutons d'exemples (`assistantExamples`, libellé `assistant.tryExamples`) qui lancent la recherche au toucher.


## Proximité progressive (2026-12-18)

- Les recherches de proximité sans rayon demandé commencent par le périmètre
  historique de 25 km. Pour une recherche de catégorie ou une liste autour
  de moi qui ne remplit pas la page, le dépôt élargit progressivement à
  50 km puis 100 km.
- L'élargissement est désactivé lorsqu'un rayon explicite est fourni ou qu'une
  pagination est en cours. Le GPS reste la référence du tri par distance et
  le filtre pays Niger (NE) reste obligatoire.
- Les recherches par nom exact et les recherches géographiques explicites
  (ville/quartier) ne sont pas élargies : leur sens ne doit pas être altéré.
- Tests dédiés : expansion progressive et respect du rayon explicite.
