# MastomMind — Règles de référence

Document normatif. Il précède le code : le moteur, le serveur et le client
doivent s'y conformer, et les tests doivent citer les règles par leur numéro
(`R12`, `P3`...) dans leur intitulé.

Chaque règle est atomique et vérifiable. En cas de contradiction entre ce
document et une implémentation, ce document a raison.

---

## Sommaire

1. [Vocabulaire et domaine](#1-vocabulaire-et-domaine) — R1 à R12
2. [Options de partie](#2-options-de-partie) — R13 à R24
3. [Le marquage](#3-le-marquage) — R25 à R52
4. [Propriétés générales du marquage](#4-propriétés-générales-du-marquage) — P1 à P8
5. [Machine à états d'une manche](#5-machine-à-états-dune-manche) — R53 à R64
6. [Mode simultané](#6-mode-simultané-duel) — R65 à R76
7. [Mode alterné](#7-mode-alterné-chacun-son-tour) — R77 à R89
8. [Le match](#8-le-match) — R90 à R97
9. [Visibilité et secret](#9-visibilité-et-secret) — R98 à R106
10. [Actions, légalité, erreurs](#10-actions-légalité-erreurs) — R107 à R122
11. [Événements](#11-événements) — R123 à R133
12. [Déconnexion et abandon](#12-déconnexion-et-abandon) — R134 à R142
13. [Déterminisme et RNG](#13-déterminisme-et-rng) — R143 à R147
14. [Le temps à la table](#14-le-temps-à-la-table) — R148 à R156

---

## 1. Vocabulaire et domaine

**R1.** Une partie oppose **exactement deux joueurs**. Il n'existe ni solo, ni
table à trois, ni spectateur jouant.

**R2.** Un joueur occupe un **siège** (`seat`) : `0` ou `1`. Le siège est
l'identité du joueur pour le moteur ; le pseudo et l'identifiant réseau
appartiennent au serveur.

**R3.** Le **siège adverse** de `s` vaut `1 - s`.

**R4.** Une **couleur** est un entier `c` tel que `0 <= c < couleurs`. Le moteur
ne connaît aucune teinte, aucun nom, aucun symbole : seul l'index existe.

**R5.** Le nommage, la teinte, le motif d'accessibilité et l'ordre d'affichage
des couleurs relèvent du client seul et n'entrent jamais dans l'état de jeu.

**R6.** Un **code** est un tableau d'entiers de longueur `colonnes`, chaque
élément étant une couleur au sens de R4.

**R7.** Une **proposition** (`guess`) est un tableau soumis au même domaine et à
la même longueur qu'un code.

**R8.** Un code n'a **jamais** de case vide, de trou ni de valeur nulle : toutes
les positions sont remplies (voir `DECISIONS.md`).

**R9.** Le **codeur** est le joueur qui compose un code ; le **décodeur** est
celui qui le cherche. Un même joueur peut être les deux au cours d'une manche.

**R10.** Une **manche** (`round`) est l'unité qui produit un vainqueur, un
perdant, ou un nul. Un **match** est une suite de manches.

**R11.** Un **essai** est une proposition marquée. Les essais se comptent par
décodeur et par code cherché ; le compteur repart à zéro à chaque manche.

**R12.** Les propositions d'un décodeur sont indexées à partir de `0`
(`index` dans `guess-made`). Le **nombre d'essais consommés** après la
proposition d'index `i` vaut `i + 1` (c'est la valeur de `attempts` dans
`code-cracked`).

---

## 2. Options de partie

**R13.** Les options sont fixées **au salon, par l'hôte**, avant le début du
match. Elles sont figées pour toute la durée du match (R14).

**R14.** Aucune option ne change en cours de match, même entre deux manches.
Changer une option impose de créer un nouveau match.

**R15.** Table des options :

| id | libellé UI | défaut | domaine |
|---|---|---|---|
| `mode` | Mode de jeu | `'simultane'` | `'simultane'` \| `'alterne'` |
| `manches` | Match en | `3` | `1`, `3`, `5`, `7` |
| `colonnes` | Longueur du code | `4` | `3`, `4`, `5`, `6` |
| `couleurs` | Nombre de couleurs | `6` | `4`, `5`, `6`, `7`, `8` |
| `essais` | Essais par code | `10` | `8`, `10`, `12`, `15` |
| `doublons` | Couleurs répétables | `true` | booléen |

**R16.** `sanitizeOptions(input)` accepte n'importe quelle entrée non fiable et
rend un objet d'options **valide**. Toute valeur absente, du mauvais type ou
hors domaine est remplacée par le défaut de R15.

**R17.** `manches` est toujours **impair**. Une valeur paire est hors domaine et
retombe sur le défaut.

**R18.** **Contrainte de cohérence.** Si `doublons === false`, alors
`couleurs >= colonnes` doit être vrai, sinon aucun code n'existe.

**R19.** Correction de R18 par `sanitizeOptions` : si `doublons === false` et
`couleurs < colonnes`, on relève `couleurs` à la plus petite valeur du domaine
supérieure ou égale à `colonnes`. Le domaine des couleurs (max 8) couvre
toujours le domaine des colonnes (max 6), la correction aboutit donc toujours.

**R20.** Le serveur ne laisse **jamais** passer une combinaison d'options
invalide : soit il la corrige via `sanitizeOptions`, soit il refuse la création
du salon. Une partie ne démarre jamais sur des options non assainies.

**R21.** `sanitizeOptions` est idempotent :
`sanitizeOptions(sanitizeOptions(x))` est structurellement égal à
`sanitizeOptions(x)`.

**R22.** `essais` s'applique **par code et par décodeur** : chaque décodeur
dispose de `essais` propositions sur le code qu'il cherche.

**R23.** Si `doublons === true`, toutes les répétitions sont permises, y compris
un code monochrome.

**R24.** Si `doublons === false`, un code et une proposition doivent tous deux
être sans répétition. Une proposition contenant un doublon est illégale (R112),
elle ne consomme pas d'essai.

---

## 3. Le marquage

C'est le cœur du jeu. Tout le reste en découle.

### 3.1 Définition

**R25.** `mark(code, guess) -> { exact, colour }` est une fonction **pure**,
**exportée publiquement** par le moteur, indépendante de l'état de partie.

**R26.** `exact` (« bien placé ») est le nombre d'index `i` tels que
`guess[i] === code[i]`.

**R27.** Soit `total = Σ_c min(occurrences de c dans guess, occurrences de c dans code)`,
la somme portant sur toutes les couleurs du domaine.
Alors `colour` (« mal placé ») vaut `total - exact`.

**R28.** `mark` n'utilise que les deux tableaux qu'on lui passe. Elle ne dépend
ni des options, ni du siège, ni de l'historique, ni de l'horloge.

**R29.** `mark` ne modifie ni `code` ni `guess`. Aucun effet de bord, aucune
mutation, y compris interne aux tableaux reçus.

### 3.2 Ce que les indices disent, et ne disent pas

**R30.** Le marquage rend **deux nombres**, jamais des positions. Le moteur
n'émet aucune information positionnelle (voir `DECISIONS.md`).

**R31.** L'ordre des indices ne signifie rien : ils disent **combien**, jamais
**où**.

**R32.** Le client doit afficher les indices **triés** : d'abord tous les
« bien placé », puis tous les « mal placé ».

**R33.** Le client ne doit **jamais** aligner un indice sur la colonne d'une
proposition, ni par la position, ni par la couleur, ni par une animation qui
suggérerait une correspondance.

**R34.** Les indices non attribués (`colonnes - exact - colour`) sont affichés
comme des emplacements vides ou neutres, toujours après les autres.

### 3.3 Doublons — cas nommés

Chaque cas ci-dessous est un test obligatoire. Notation : `R` `V` `B` `J` sont
des couleurs distinctes ; en pratique `0`, `1`, `2`, `3`.

**R35.** `code [R,R,V,B]` / `prop [R,V,R,J]` → `{ exact: 1, colour: 2 }`.
Une couleur jouée deux fois ne rapporte que ce que le code contient.

**R36.** `code [R,V,B,J]` / `prop [R,R,R,R]` → `{ exact: 1, colour: 0 }`.
Quatre `R` proposés, un seul `R` dans le code : un seul indice, et il est déjà
consommé par le bien placé.

**R37.** `code [R,R,R,R]` / `prop [R,V,B,J]` → `{ exact: 1, colour: 0 }`.
Cas miroir de R36 : la saturation peut venir de la proposition comme du code.

**R38.** `code [R,V,B,J]` / `prop [V,R,J,B]` → `{ exact: 0, colour: 4 }`.
Permutation complète sans point fixe.

**R39.** `code [R,R,V,V]` / `prop [V,V,R,R]` → `{ exact: 0, colour: 4 }`.
Permutation complète avec doublons des deux côtés.

**R40.** `code [R,V,B,J]` / `prop [R,V,B,J]` → `{ exact: 4, colour: 0 }`.
Identité.

**R41.** `code [R,R,R,R]` / `prop [R,R,R,R]` → `{ exact: 4, colour: 0 }`.
Identité monochrome.

**R42.** `code [R,R,R,R]` / `prop [V,V,V,V]` → `{ exact: 0, colour: 0 }`.
Aucune couleur commune.

**R43.** `code [R,R,V,J]` / `prop [R,R,J,V]` → `{ exact: 2, colour: 2 }`.
Doublon entièrement bien placé, puis transposition du reste.

**R44.** `code [R,R,V,J]` / `prop [V,J,R,R]` → `{ exact: 0, colour: 4 }`.
Doublon entièrement mal placé.

**R45.** `code [R,R,V,J]` / `prop [R,V,R,R]` → `{ exact: 1, colour: 2 }`.
Trois `R` proposés pour deux `R` dans le code : le troisième ne compte pas.

**R46.** `code [R,V,V,V]` / `prop [V,R,R,R]` → `{ exact: 0, colour: 2 }`.
Un `R` dans le code, trois `R` proposés → 1 ; trois `V` dans le code, un `V`
proposé → 1 ; total 2, aucun bien placé.

**R47.** `code [R,R,V,V]` / `prop [R,V,V,R]` → `{ exact: 2, colour: 2 }`.
Deux points fixes au milieu du chevauchement.

**R48.** `code [R,V,V,B]` / `prop [V,V,R,R]` → `{ exact: 1, colour: 2 }`.
`V` : min(2 dans le code, 2 proposés) = 2 ; `R` : min(1, 2) = 1 ; `B` : 0.
Total 3, dont 1 bien placé.

**R49.** Sur `colonnes = 3`, `code [R,R,V]` / `prop [V,R,R]` →
`{ exact: 1, colour: 2 }`. Le marquage ne dépend pas de la longueur 4.

**R50.** Sur `colonnes = 6`, `code [R,R,R,V,V,B]` / `prop [R,V,B,R,R,R]` →
`{ exact: 1, colour: 4 }`. `R` : min(3, 4) = 3 ; `V` : min(2, 1) = 1 ;
`B` : min(1, 1) = 1 ; total 5, dont 1 bien placé (index 0).

**R51.** Une proposition **identique** au code rend exactement
`{ exact: colonnes, colour: 0 }`, quelle que soit la structure du code.

**R52.** Réciproquement, `exact === colonnes` implique que la proposition est
égale au code : c'est le seul critère de découverte (R70, R81).

---

## 4. Propriétés générales du marquage

Vérifiables par fuzz sur codes et propositions aléatoires, pour toutes les
combinaisons d'options du domaine R15.

**P1.** `0 <= exact <= colonnes` et `0 <= colour <= colonnes`.

**P2.** `exact + colour <= colonnes`, **toujours**. C'est l'invariant central.

**P3.** `mark` est **symétrique** :
`mark(a, b)` est structurellement égal à `mark(b, a)`.
(R36 et R37 en sont l'illustration.)

**P4.** `exact + colour` est invariant par toute permutation appliquée
**simultanément** aux deux tableaux, et `exact` l'est aussi.

**P5.** Appliquer une permutation à `guess` seul laisse `exact + colour`
inchangé et ne peut faire varier que `exact`.

**P6.** `exact === colonnes` ⟺ `guess` est égal à `code` (R51, R52), et alors
`colour === 0`.

**P7.** `mark` est déterministe : deux appels sur les mêmes entrées rendent des
résultats structurellement égaux.

**P8.** `exact + colour === colonnes` signifie que la proposition est une
permutation du code (mêmes couleurs, mêmes multiplicités).

---

## 5. Machine à états d'une manche

**R53.** Les phases d'une manche sont : `'composing'`, `'guessing'`,
`'round-over'`, `'match-over'`.

**R54.** `'composing'` : les joueurs concernés composent leur code. En
simultané, les deux (R65) ; en alterné, uniquement le codeur du temps courant
(R78).

**R54 bis.** **Composition en retard.** Le serveur laisse 60 secondes pour
composer (`COMPOSE_TIMEOUT_MS`). À l'échéance, un joueur **présent** qui n'a
rien soumis reçoit un code tiré par le serveur — jamais par le moteur, dont le
`rng` ne fabrique aucun code (R145) — et **le serveur le dit** : un avis
`AUTO_CODE` à l'intéressé, un avis en clair à l'adversaire, et
`RoomView.autoCoded[siège]` vrai jusqu'à la fin du temps courant, pour qui
recharge. Un joueur absent n'est pas concerné : la table gèle (R137), et le
battement de cœur (R135 bis) repère la connexion morte qui se faisait passer
pour présente.

**R55.** `'guessing'` : les décodeurs proposent. Chaque proposition est marquée
**immédiatement** par le moteur, dans la même transition.

**R56.** `'round-over'` : la manche est jouée, le résultat et le score sont
annoncés, les codes sont révélés (R101).

**R57.** `'match-over'` : un joueur a atteint le nombre de manches nécessaires
(R91), ou un forfait a été prononcé (R138).

**R58.** Les transitions autorisées sont exactement :
`composing -> guessing`, `guessing -> round-over`, `round-over -> composing`
(manche suivante), `round-over -> match-over`.
En mode alterné s'ajoute `guessing -> composing` (passage au temps 2, R83).

**R59.** Aucune transition ne part de `'match-over'` : l'état est terminal. Une
revanche est un nouveau match créé par le salon.

**R60.** Une transition n'a lieu que par `applyAction`. Le temps qui passe ne
change jamais la phase, à la seule exception des délais arbitrés par le
serveur — absence (R135) et manche réclamée (R73 bis) —, qui produisent une
action serveur explicite (`forfeit`, `claimRound`).

**R61.** `applyAction` est **immuable** : elle rend `{ state, events }` sans
modifier l'état reçu. L'état d'entrée reste utilisable et inchangé après
l'appel.

**R62.** Les `events` d'un appel sont ordonnés : ils décrivent, dans l'ordre
chronologique, ce qui s'est produit pendant cette transition.

**R63.** Une action légale produit au moins un événement. Une action illégale
n'en produit aucun et ne change rien : elle lève (R108).

**R64.** L'entrée en `'round-over'` incrémente le score du vainqueur, s'il y en
a un, avant l'émission de `round-over` (R129).

---

## 6. Mode simultané (« duel »)

C'est le mode par défaut. Il existe parce que le Mastermind en ligne classique
condamne un joueur à regarder l'autre réfléchir. En simultané, personne
n'attend.

**R65.** En phase `'composing'`, les **deux** joueurs composent chacun un code
destiné à l'adversaire, en même temps, sans ordre imposé.

**R66.** Un joueur qui a soumis son code attend l'autre. Il ne peut pas soumettre
une seconde fois (R114).

**R67.** La phase passe en `'guessing'` quand les **deux** codes sont soumis, et
pas avant.

**R68.** En `'guessing'`, les deux joueurs proposent **en même temps**, chacun
sur le code de l'adversaire. Il n'y a ni tour de rôle ni attente.

**R69.** Un joueur peut proposer même si l'adversaire n'a fait aucune
proposition, et peut le distancer de plusieurs essais.

**R70.** Un décodeur **trouve** quand sa proposition rend `exact === colonnes`
(R52). Le moteur émet alors `code-cracked` avec `attempts = index + 1`.

**R71.** **Le premier qui trouve gagne la manche.** La manche passe
immédiatement en `'round-over'`, même si l'adversaire n'a pas épuisé ses essais.

**R72.** Corollaire de R71 : une proposition arrivée après la découverte
adverse est refusée (R117). Elle ne peut ni égaliser, ni renverser le résultat.

**R73.** Si un décodeur épuise ses `essais` sans trouver, le moteur émet
`attempts-exhausted` pour son siège. Ce joueur ne peut plus proposer, mais
**la manche continue** : l'adversaire joue seul jusqu'à trouver ou épuiser.

**R73 bis.** **Réclamer la manche.** Quand un joueur est à court d'essais et
que l'adversaire, resté connecté, ne propose plus depuis `CLAIM_IDLE_MS`
(2 minutes), le premier peut **réclamer la manche** (`game:claim`).
L'adversaire dispose alors de `CLAIM_GRACE_MS` (60 secondes), affichées comme
une échéance ; une proposition annule la réclamation et remet l'attente à
zéro. Sans proposition, la manche revient à celui qui l'a réclamée : elle
compte comme une manche gagnée (`round-over.claimedBy`), et le match peut se
terminer. Ce n'est pas un chronomètre sur un coup (H6) : rien ne court tant
que personne ne réclame, et deux joueurs qui cherchent encore n'ont rien à
réclamer. Une coupure annule la réclamation, et l'attente repart au retour.

**R74.** Si les **deux** épuisent leurs essais sans trouver, la manche est
**nulle** (`winner: null`).

**R75.** **Double découverte au même numéro de proposition.** Si les deux
joueurs trouvent tous deux à la proposition d'index `n`, c'est celui dont la
proposition a été **validée en premier par le serveur** qui l'emporte. Le
serveur arbitre avec son propre horodatage ; l'horloge des clients n'est jamais
consultée.

**R76.** Le serveur estampille chaque proposition d'un compteur **monotone
strictement croissant**. Deux propositions ne peuvent donc jamais être
exactement contemporaines : R75 tranche toujours, il n'existe pas d'égalité
temporelle non résolue.

---

## 7. Mode alterné (« chacun son tour »)

**R77.** Une manche se joue en **deux temps**. Temps 1 : le joueur A compose, B
cherche. Temps 2 : les rôles s'échangent, B compose, A cherche.

**R78.** En `'composing'`, seul le codeur du temps courant compose. L'autre
joueur n'a aucune action à jouer et toute action de sa part est illégale
(R116).

**R79.** Le codeur du temps 1 de la **première manche** est tiré par le `rng`
(R143). Il alterne ensuite à chaque manche, afin que l'avantage éventuel du
second décodeur (R84) soit également partagé.

**R80.** Une manche nulle rejouée (R94) alterne elle aussi le codeur initial.

**R81.** Le décodeur du temps courant propose jusqu'à trouver (`exact ===
colonnes`) ou épuiser ses `essais`.

**R81 bis.** **Réclamer la manche, en alterné.** Le codeur du temps courant n'a
rien à jouer pendant que l'autre cherche. Si le décodeur ne propose plus depuis
`CLAIM_IDLE_MS`, le codeur peut réclamer la manche, dans les termes de R73 bis.
Sans proposition dans `CLAIM_GRACE_MS`, la manche entière revient au codeur,
temps 2 compris.

**R82.** À la fin du temps 1, le code du temps 1 est **révélé aux deux
joueurs**, ainsi que le nombre d'essais consommés par le décodeur.

**R83.** La manche revient alors en `'composing'` pour le temps 2 (transition
`guessing -> composing`, R58). Le nouveau codeur compose, puis le temps 2 se
joue.

**R84.** **Arrêt anticipé du temps 2.** Si le décodeur du temps 1 a trouvé en
`k` essais, le décodeur du temps 2 dispose d'au plus `min(essais, k)`
propositions : au-delà, il ne peut plus ni gagner ni égaliser. S'il n'a pas
trouvé à sa `k`-ième proposition, le moteur émet `attempts-exhausted` et clôt
la manche sans attendre.

**R85.** Si le décodeur du temps 1 n'a pas trouvé, le décodeur du temps 2
dispose de ses `essais` complets.

**R86.** **Vainqueur de la manche** : celui qui a trouvé en **moins d'essais**.

**R87.** **Trouver bat ne pas trouver**, quel que soit le nombre d'essais : un
joueur qui trouve en 15 essais bat un joueur qui n'a pas trouvé en 8.

**R88.** **Égalité stricte** : si les deux ont trouvé au **même** nombre
d'essais, la manche est **nulle** et ne compte pour personne (R94).

**R89.** Si **aucun** des deux n'a trouvé, la manche est également **nulle**,
même si l'un a été « plus près » : la proximité n'est pas un critère.

---

## 8. Le match

**R90.** On joue au **meilleur des N manches**, `N = manches`, toujours impair
(R17).

**R91.** Le match s'arrête dès qu'un joueur atteint `⌈N/2⌉` manches gagnées.
Pour `N = 1, 3, 5, 7`, le seuil vaut respectivement `1, 2, 3, 4`.

**R92.** Le match s'arrête **immédiatement** à l'atteinte du seuil : les manches
restantes ne se jouent pas.

**R93.** Le score est un tableau `scores` indexé par siège, initialisé à
`[0, 0]`. Seules les manches gagnées l'incrémentent.

**R94.** Une **manche nulle** ne compte pour personne et **ne consomme pas de
manche** : le compteur de manches jouées n'avance pas, on rejoue. Le match ne
peut donc pas se terminer sur un nul (sauf forfait, R138).

**R95.** Le vainqueur du match est le siège qui atteint le seuil.
`match-over` porte `winner` et `scores` finaux.

**R96.** `winner` de `match-over` ne vaut `null` que dans le cas dégradé où le
match s'arrête sans vainqueur (abandon des deux côtés, R141).

**R97.** Après `round-over`, la manche suivante ne démarre que lorsque les
**deux** joueurs ont envoyé `ready` (R118). Cela laisse aux deux le temps de
lire le code révélé.

---

## 9. Visibilité et secret

**R98.** **Le code secret n'est jamais envoyé au décodeur avant la fin de la
manche.** C'est le point de sécurité central du jeu.

**R99.** `viewFor(state, seat)` rend la vue destinée à ce siège. Elle ne doit
contenir, sous aucune forme — champ, dérivé, indice, longueur, statistique —
le code que ce siège doit deviner, tant que la manche n'est pas finie.

**R100.** Le serveur n'envoie **jamais** l'état brut à un client : il n'envoie
que `viewFor(state, seat)`. Aucun chemin d'envoi ne contourne `viewFor`.

**R101.** Les codes sont révélés à **tous** quand la manche se termine, quel
qu'en soit le motif : découverte, épuisement, nul, forfait. `round-over` porte
`codes`.

**R102.** `codes[i]` est le code **composé** par le siège `i`, donc celui que le
siège `1 - i` devait deviner.

**R103.** En mode alterné, le code du temps 1 est révélé dès la fin du temps 1
(R82) ; celui du temps 2 l'est à `round-over`.

**R104.** Un joueur voit toujours **son propre code** dès qu'il l'a soumis.

**R105.** Un joueur voit **l'intégralité des propositions faites sur son propre
code**, avec leurs marques. C'est sans risque : il connaît déjà ce code, et cela
rend le duel lisible.

**R106.** Un joueur voit, du côté adverse, l'historique de **ses propres**
propositions et marques, et — en simultané — le **nombre** de propositions déjà
faites par l'adversaire. Jamais le contenu du code cherché.

---

## 10. Actions, légalité, erreurs

**R107.** Les actions sont exactement :

```ts
type Action =
  | { type: 'submit-code'; code: number[] }   // composition
  | { type: 'guess'; guess: number[] }        // proposition
  | { type: 'ready' }                         // enchaîner sur la manche suivante
```

**R108.** Tout coup invalide lève `IllegalActionError`. L'état n'est pas
modifié, aucun événement n'est émis, aucun essai n'est consommé.

**R109.** `applyAction(state, action, rng, actor?)` : `actor` est le siège
prétendu de l'auteur. Le serveur le renseigne toujours à partir de la connexion
authentifiée, jamais à partir du contenu du message client.

**R110.** **Mauvaise longueur** : `code.length !== colonnes` ou
`guess.length !== colonnes` → `IllegalActionError`.

**R111.** **Couleur hors domaine** : une valeur non entière, négative,
supérieure ou égale à `couleurs`, `NaN`, `null`, `undefined` ou non numérique →
`IllegalActionError`.

**R112.** **Doublon interdit** : si `doublons === false` et que le tableau
contient deux fois la même couleur → `IllegalActionError`.

**R113.** **Action hors phase** : `submit-code` en `'guessing'`, `guess` en
`'composing'`, `guess` ou `submit-code` en `'round-over'` ou `'match-over'` →
`IllegalActionError`.

**R114.** **Double composition** : un second `submit-code` du même siège pour le
même code → `IllegalActionError`. Un code soumis est **figé** : le codeur ne
peut plus le changer, ni l'adapter aux propositions reçues.

**R115.** **Proposition après découverte ou épuisement** : un décodeur qui a
déjà trouvé, ou qui a consommé tous ses essais, ne peut plus proposer →
`IllegalActionError`.

**R116.** **Joueur qui n'a rien à jouer** : en mode alterné, une action du
joueur qui n'est ni codeur ni décodeur du temps courant →
`IllegalActionError`.

**R117.** **Action après fin de manche** : toute action reçue après le passage
en `'round-over'`, autre que `ready`, est refusée (cas de R72 : la proposition
arrivée trop tard).

**R118.** `ready` n'est légal qu'en `'round-over'`. Il est idempotent : un
second `ready` du même siège ne produit aucun événement supplémentaire et ne
lève pas.

**R119.** `ready` en `'match-over'` est illégal : le match est terminé, la
revanche est un nouveau match (R59).

**R120.** `IllegalActionError` porte un code machine stable (par exemple
`BAD_LENGTH`, `BAD_COLOUR`, `DUPLICATE_FORBIDDEN`, `WRONG_PHASE`,
`NOT_YOUR_TURN`, `ALREADY_SUBMITTED`, `NO_ATTEMPTS_LEFT`) afin que le client
affiche un message utile sans analyser du texte.

**R121.** Une action illégale n'est **jamais** punie par une perte d'essai ni
par une perte de manche : c'est une erreur de protocole, pas un coup joué.

**R122.** Le moteur valide **toute** action, y compris celles qui viennent du
serveur. Il ne fait confiance à aucun appelant.

---

## 11. Événements

**R123.** Les événements sont exactement :

```ts
type Mark = { exact: number; colour: number }   // bien placé, mal placé

type GameEvent =
  | { type: 'code-submitted'; seat: number }
  | { type: 'round-started'; round: number; codersSeat: number[] }
  | { type: 'guess-made'; seat: number; guess: number[]; mark: Mark; index: number }
  | { type: 'code-cracked'; seat: number; attempts: number }
  | { type: 'attempts-exhausted'; seat: number }
  | { type: 'round-over'; round: number; winner: number | null; codes: number[][] }
  | { type: 'match-over'; winner: number | null; scores: number[] }
```

**R124.** `code-submitted` ne porte **que** le siège. Jamais le code : cet
événement est diffusé aux deux joueurs.

**R125.** `round-started.codersSeat` liste les sièges qui doivent composer
maintenant : les deux en simultané, un seul en alterné.

**R126.** `guess-made.seat` est le siège du **décodeur**. `index` est l'index
0-fondé de la proposition dans la série de ce décodeur (R12).

**R127.** `guess-made` n'est transmis intégralement qu'aux joueurs autorisés à
le voir (R105, R106) ; le filtrage est la responsabilité du serveur, qui
s'appuie sur `viewFor`.

**R128.** `code-cracked.attempts` est le nombre d'essais **consommés**, donc
`index + 1`. Il vaut `1` si le décodeur trouve du premier coup.

**R129.** `round-over` est émis après mise à jour du score (R64). `winner` vaut
`null` pour une manche nulle.

**R130.** `round-over.codes` révèle tous les codes de la manche (R101, R102).

**R131.** `match-over` suit immédiatement le `round-over` qui a fait atteindre
le seuil, dans le même lot d'événements.

**R132.** Les événements décrivent des faits accomplis. Rejouer la suite
complète des événements depuis le début reconstitue le résultat du match.

**R133.** Aucun événement ne contient de code secret non encore révélé.

---

## 12. Déconnexion et abandon

**R134.** Le moteur ignore le réseau. La déconnexion est traitée par le
**serveur**, qui reste l'unique détenteur de l'état autoritatif.

**R135.** À la déconnexion d'un joueur, le serveur ouvre un **délai de
reconnexion de 60 secondes**. Pendant ce délai, l'état est gelé et conservé :
aucune phase ne change, aucun essai n'est perdu, l'adversaire est prévenu.

**R135 bis.** **Battement de cœur.** Sur le canal natif, le client envoie un
`ping` toutes les 15 secondes (`HEARTBEAT_MS`). Une connexion **qui a déjà
battu** et reste muette 35 secondes (`SERVER_SILENCE_MS`) est fermée par le
serveur : le joueur passe absent, et R135 s'applique. Le client, de son côté,
ferme et rouvre une connexion dont le serveur s'est tu 35 secondes
(`CLIENT_SILENCE_MS`). Un client qui ne bat pas n'est jamais fermé pour son
silence, et un serveur qui répond « Demande inconnue » au `ping` est tenu pour
vivant : les deux bouts restent compatibles avec leurs anciennes versions.

**R136.** Une reconnexion dans le délai restitue au joueur exactement
`viewFor(state, seat)`. La partie reprend là où elle s'était arrêtée, sans
rejouer ni perdre quoi que ce soit.

**R137.** **Déconnexion pendant `'composing'`.** Le joueur absent n'ayant pas
soumis de code, la manche ne peut pas commencer. L'attente est gelée (R135). Si
l'adversaire avait déjà soumis son code, ce code reste valable en cas de
reprise et n'est jamais révélé pendant l'attente.

**R138.** **Délai dépassé.** La manche en cours est **annulée** : elle ne compte
pour personne et n'entre pas dans le score. Le match est perdu par **forfait**
pour l'absent : `match-over` est émis avec `winner` = siège présent, et
`scores` inchangé — un forfait ne fabrique pas de manches gagnées.

**R139.** En simultané, une déconnexion pendant `'guessing'` ne donne aucun
avantage : le compteur d'essais de l'adversaire ne progresse que par ses propres
propositions, et le résultat reste régi par R71.

**R140.** Un abandon explicite produit le même effet qu'un délai dépassé (R138),
sans attendre les 60 secondes.

**R141.** Si les deux joueurs sont absents à l'expiration du délai, le match
s'arrête avec `winner: null` (R96) et n'est classé pour personne.

**R142.** Les codes de la manche annulée sont révélés à la clôture (R101) : rien
ne reste secret une fois le match terminé.

---

## 13. Déterminisme et RNG

**R143.** Le `rng` est **injecté** dans `applyAction`. Le moteur n'appelle jamais
`Math.random`, `Date.now`, ni aucune source d'entropie ambiante.

**R144.** À graine égale et suite d'actions égale, l'état final et la suite
d'événements sont identiques, bit à bit. Toute partie est rejouable.

**R145.** Le `rng` ne sert qu'aux arbitrages internes du moteur — notamment le
tirage du premier codeur en mode alterné (R79). Il ne sert **jamais** à
fabriquer un code à la place d'un joueur.

**R146.** L'horodatage d'arbitrage de R75 appartient au serveur, pas au moteur :
il est fourni au moteur sous forme d'ordre d'application des actions. Le moteur
tranche par l'ordre dans lequel les actions lui parviennent.

**R147.** L'état est sérialisable en JSON, sans classe, sans fonction, sans
référence cyclique. Un état sérialisé puis relu se comporte à l'identique.

---

## 14. Le temps à la table

Ces règles appartiennent au serveur et au client : le moteur ne mesure aucun
temps (R60, R143). Elles sont rassemblées ici pour qu'aucun chiffre ne vive
d'un seul côté. Les durées sont dans `packages/engine/src/pacing.ts` et
`protocol.ts`, partagées par le serveur, le Worker et le client.

**R148.** Aucune échéance sur une proposition (H6), ni en local ni en ligne.
Seules la composition (R54 bis), l'enchaînement (R97, 60 s), l'absence (R135,
60 s) et la manche réclamée (R73 bis) sont bornées.

**R149.** Une proposition se révèle **dans cet ordre** : les pions, un à un
(`PACE.pegStepMs`), puis les pastilles, une à une, après le dernier pion
(`PACE.markStepMs`), puis les deux chiffres, après la dernière pastille
(`revealSchedule(colonnes).countAt`). Le verdict ne double jamais la
proposition.

**R150.** La durée d'affichage d'un évènement est `eventHoldMs(event,
colonnes)`, et celle d'un lot `narrationMs(events, colonnes)` : le client
cadence son récit dessus, le serveur s'en sert pour estimer quand l'écran a
fini de raconter.

**R151.** Le robot ne voit que sa `GameView` (R98) et ne joue jamais à la place
d'un humain : il occupe un siège que l'hôte lui a donné au salon.

**R152.** Le robot **réfléchit comme un humain** : après le récit du lot qui
l'a fait attendre (R150), il prend un temps tiré selon une loi log-normale, de
8 à 40 secondes par proposition, d'autant plus long qu'il reste de codes
compatibles ; quelques secondes pour composer ou pour enchaîner.

**R153.** La réflexion du robot est un **rendez-vous par siège** : un coup de
l'adversaire ne la remet pas à zéro. Elle se fige avec la table (R135) et
reprend avec le temps qui lui restait.

**R154.** Le robot a trois niveaux, choisis au salon par l'hôte, qui diffèrent
par la **qualité du raisonnement** et non par la vitesse :
`redoutable` ne joue que des codes compatibles avec toutes ses marques ;
`joueur` (le défaut) perd de vue certaines marques anciennes et se trompe
parfois d'un pion ; `debutant` le fait plus souvent. La dernière marque reçue
n'est jamais oubliée, et une proposition déjà faite n'est jamais rejouée.

**R155.** Le robot ne réclame jamais une manche (R73 bis) : il attend.

**R156.** Le Worker de production (`packages/worker`) monte le même câblage
que le serveur (`wireGame` sur `ChannelIO`) : ces règles y valent dès qu'il est
redéployé. Il ne se déploie pas avec Vercel.
