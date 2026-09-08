# Audit — MastomMind (TBP-004)

Audit mené le 8 septembre 2026 sur le dépôt local `MastomMind/` (branche de
travail propre), moteur + serveur + client, une partie complète jouée à deux
contextes navigateur, plus une vérification de la production.

## Verdict en 5 lignes

**État général : c'est le jeu le mieux tenu de la collection sur le plan
technique** — 251 tests verts, zéro `any`, zéro `TODO`, zéro erreur console sur
un match entier, moteur réellement pur, et une grammaire mobile appliquée à la
lettre. **Le pire défaut n'est pas dans le code mais dans son contrat :** un
chronomètre de 60 s par proposition, qui joue un essai au hasard à votre place,
existe dans le serveur alors que `DECISIONS.md` H6 l'exclut explicitement du
périmètre et que `RULES.md` — qui se déclare normatif — n'en dit pas un mot.
**La meilleure qualité :** la traduction état → affichage est extraite dans un
module pur (`lib/duel.ts`) et testée en citant les règles, c'est-à-dire que
l'angle mort classique de la maison est ici traité mieux qu'ailleurs.
**Priorité : corrections ciblées + passe UI/UX** — l'ossature est saine, mais
l'information la plus importante du jeu (le verdict) est la moins lisible de
l'écran, et les bandeaux d'annonce recouvrent le tableau des scores.
**Note globale : 7,5/10.**

## Chiffres

| Mesure | Valeur |
|---|---|
| LOC moteur (`packages/engine/src`, hors tests) | 2 056 |
| LOC serveur (hors tests et sondes) | 1 999 |
| LOC client (TS + TSX + CSS) | 5 927 |
| LOC worker (Durable Object) | 216 |
| LOC `api/socket.ts` | 14 |
| **Total code** | **10 212** |
| LOC de tests | 3 943 (engine 2 169 · server 1 293 · client 481) |
| LOC de sondes de bout en bout (`smoke*.ts`) | 906 |
| Documentation (`docs/`) | 767 lignes (147 règles numérotées + 22 décisions) |
| Tests exécutés par `npm run test` | **199 passés / 0 échec** (146 moteur + 53 serveur) |
| Tests **non** exécutés par `npm run test` | **52** (client — 4 fichiers) |
| Total réel si l'on lance tout | 251 passés / 0 échec |
| Durée de la suite | 28,3 s (dont 27,6 s pour le fuzz de 2 000 matchs) |
| `npm run typecheck` | propre, 4 paquets, 0 avertissement |
| Erreurs / avertissements console (match complet, 2 contextes) | **0** |
| Erreurs console en production | **0** |
| Poids `dist/` | 756 Ko — JS 432 Ko (gzip 137 Ko), CSS 50 Ko (gzip 22 Ko), polices 272 Ko |
| Polices réellement téléchargées (latin seul) | ~75 Ko |
| Cibles tactiles sous 44 px (accueil, salon, duel, 390 px) | **0** |
| Débordement horizontal à 390 / 360 / 320 / 820 px | **aucun** (`scrollWidth === innerWidth`) |
| Pastilles de marquage | **9 px** (indice) et **5 px** (muet) |
| Recouvrement annonce / tableau des scores | **252 × 37 px, soit 9 203 px²** |
| Bouton « Lancer le match » à 1280×800 | `top: 973` pour une fenêtre de 800 — **hors écran** |
| `any` · `TODO` · `@ts-ignore` · `console.log` en production | 0 · 0 · 0 · 0 |
| Fichiers > 600 lignes | 2 (`rooms.ts` 1 358, `styles.css` 771) |
| Durée d'une partie jouée (match en 3, 2–0) | ~2 min 10 s |

---

## A. Technique

### Ce qui est remarquable

**Le moteur est réellement pur.** Aucun `Date.now`, aucun `Math.random`, aucun
`process`, aucun `window` dans `packages/engine/src` hors tests — vérifié par
grep. L'aléa est injecté (`Rng`), l'horodatage d'arbitrage appartient au serveur
et n'arrive au moteur que sous forme d'ordre d'application (R146). Le fuzz de
2 000 matchs complets (`invariants.test.ts`) couvre les deux modes et vérifie
que chaque partie se termine proprement.

**Le secret est protégé par un seul chemin, et ce chemin est testé.**
`viewFor` est l'unique sortie de l'état (D15, R100), et `leak.test.ts` — 554
lignes, 8 tests — s'y consacre entièrement. Les sondes `smoke-ws.ts` et
`smoke.ts` inspectent en plus les trames réseau réelles pour vérifier qu'aucun
code adverse ne passe sur le fil avant révélation. C'est le niveau de rigueur
qu'on attend d'un jeu à information cachée, et il est là.

**L'angle mort « état → affichage » est traité.** C'est le point que le brief
signale comme classique, et c'est justement celui qui est le mieux couvert ici :
toute la traduction est sortie des composants et posée dans `lib/duel.ts`
(`pegsOf`, `markSentence`, `taskOf`, `outcomeOf`, `roundReason`, `matchReason`),
puis testée en citant les règles — `describe('pastilles d'indice (R32, R33,
R34)')`, `it('dit « le premier » en simultané (R71)')`, `it('n'invente pas de
manches gagnées après un abandon (R138, D10)')`. Un jeu qui teste la phrase que
son écran va prononcer est rare.

**La documentation précède le code et le code la cite.** 147 règles atomiques,
22 décisions argumentées, et des intitulés de tests qui portent les numéros. Les
commentaires de tête de fichier expliquent *pourquoi* plutôt que *quoi*, et
plusieurs consignent une erreur déjà payée (le `overflow-hidden` du `Burst`, la
référence synchrone du brouillon, le chemin de canal écrasé par une variable
d'environnement d'un jeu voisin). C'est de la documentation qui sert.

### Ce qui cloche

**`npm run test` ne lance pas les tests du client.** Le script racine
enchaîne `engine` puis `server` et s'arrête là (`package.json` racine, ligne
`"test"`). Les 4 fichiers de `packages/client/src/lib/` — 52 tests — ne sont
lancés par aucune commande du dépôt ; il faut aller faire `npx vitest run` dans
le paquet. Or ce sont **précisément** les tests qui protègent la traduction
état → affichage décrite ci-dessus. La meilleure idée du projet n'est pas
gardée. (Constaté : `npm run test` affiche « 199 passed » ; `npx vitest run`
dans `packages/client` en affiche 52 de plus.)

**Aucun test de composant React.** Pas de `@testing-library`, aucun
`*.test.tsx`. La couche pure est prouvée, le câblage ne l'est pas : rien ne
vérifie que `GuessGrid` appelle bien `pegsOf`, ni que `Marks` ne se retrouve pas
un jour aligné sur les colonnes de la proposition — ce que R33 interdit
formellement et qui serait la faute la plus grave que cet écran puisse commettre.
Le test existe pour la fonction, pas pour le DOM qu'elle alimente.

**`rooms.ts` fait 1 358 lignes.** C'est le double du seuil de la maison, et le
fichier porte tout : minuteries d'action, délai de reconnexion, quotas par
origine, robots, cycle de vie des tables, sérialisation, arbitrage. Il est bien
écrit et bien commenté, mais c'est le fichier le plus dense du dépôt et celui
où une régression coûterait le plus cher. Les minuteries (≈ 200 lignes cohérentes
entre elles) se détacheraient sans rien casser.

**Le proxy de développement code le port du serveur en dur.**
`packages/client/vite.config.ts` vise `http://localhost:3003`, alors que le
serveur lit `process.env.PORT`. Changer `PORT` casse silencieusement le
développement : le client se charge, la page s'affiche, et rien ne se connecte.
Constaté en montant le serveur sur un autre port pendant cet audit.

**Poids.** 432 Ko de JS (137 Ko gzip) pour un Mastermind, c'est gras — `motion`
et `socket.io-client` dominent. Le `dist/` embarque en outre 80 Ko de
sous-ensembles grec, cyrillique et vietnamien, et dix fichiers `.woff` de repli
doublant les `.woff2`. À l'honnêteté : grâce à `unicode-range`, **rien de tout
cela n'est réellement téléchargé** par un joueur francophone (~75 Ko de polices
au chargement). C'est du poids de dépôt et de déploiement, pas du poids de page.

**Accessibilité : bonne, avec une réserve.** `:focus-visible` global avec
contour néon de 2 px, `role="img"` + `aria-label` phrasé sur chaque marquage
(« deux bien placés, un mal placé » — l'information est donc disponible au
lecteur d'écran même si les pastilles sont minuscules), `role="timer"`,
`role="radiogroup"`, `sr-only` sur les libellés abrégés,
`prefers-reduced-motion` respecté jusqu'à supprimer entièrement la célébration.
La réserve : le panneau de fin de manche est `role="dialog"` avec
`aria-modal="false"` et **sans gestion du focus** — il apparaît par-dessus tout,
mais le focus reste derrière lui, sur une grille devenue inopérante.

**Performances.** Les deux composeurs réabonnent leur écouteur `keydown` à
chaque rendu, volontairement et avec une justification écrite (lire le dernier
brouillon). C'est correct mais c'est un `addEventListener`/`removeEventListener`
par frappe. Le reste est sobre : `useSyncExternalStore` pour la route avec
mémoïsation de la référence (le piège de la boucle est explicitement évité),
sélecteurs zustand fins, file d'affichage unique créée une fois pour la vie de
l'application. Aucune fuite ni boucle de rendu observée sur un match complet.

---

## B. Exécution (gameplay)

### Ce qu'on comprend en moins de 30 secondes

Beaucoup, et c'est délibéré. L'accueil ne se contente pas d'annoncer le jeu : il
**montre la règle qui compte**. Un code de quatre pions, un verdict « ●● 2 · ○ 1 »
et une phrase — « le verdict dit **combien**, jamais **où** : c'est à vous de
déduire ». C'est la meilleure vignette pédagogique de la collection, et elle
règle en une image le malentendu qui gâche le Mastermind pour un débutant.

Le salon explique chacun des six réglages par sa conséquence et non par son nom
(« Il faut 2 manches pour emporter le match », « La réserve dans laquelle chaque
pion est pioché »), et affiche le nombre de codes possibles — la seule mesure
honnête de la difficulté choisie.

En partie, la bande de consigne (`TaskStrip`) dit toujours, au même endroit, ce
qu'on attend de vous. Elle distingue même les trois façons de n'avoir rien à
jouer (« Vous avez cassé le code. Bob joue encore », « Bob cherche votre code.
Vous chercherez le sien au temps 2 »), ce qui évite de croire à un blocage. Le
compteur d'essais restants et la grille pré-dessinée à la bonne hauteur disent
d'un coup d'œil la distance au bord.

### Ce qu'on ne comprend pas

**Le verdict — c'est-à-dire tout le jeu — est illisible.** Les pastilles de
marquage font **9 px** pour un indice et **5 px** pour un logement muet
(mesuré au `getBoundingClientRect`). Il faut compter des points de neuf pixels,
répartis sur deux rangées, pour obtenir les deux nombres dont dépend toute la
déduction. C'est le seul endroit de l'écran où l'information critique est plus
petite que la décoration : les pions de la réserve font 44 px, le compteur
d'essais est en corps 20, et le résultat du coup qu'on vient de jouer fait neuf
pixels.

Le défaut est aggravé par une **incohérence avec sa propre pédagogie** :
l'accueil enseigne la notation « ●● **2** · ○ **1** », avec des **chiffres**. Le
jeu, lui, n'affiche aucun chiffre — seulement des points à compter. On apprend
une notation et on en joue une autre. (Constaté : capture 01 contre capture 15,
et zoom ×4,6 dans `shots/zoom-marques.png` — au zoom la distinction
plein/anneau/point est excellente, à taille réelle elle ne l'est pas.)

**Le chronomètre n'est expliqué nulle part.** Deux compteurs « 0:59 » démarrent
dès l'entrée en partie, un par piste, sans qu'aucun écran n'ait annoncé qu'il y
avait un temps limite ni ce qui se passe à zéro. Or ce qui se passe est brutal :
le serveur joue **une proposition au hasard à votre place et consomme un essai**
(`rooms.ts:1128`). Soixante secondes pour un code de six colonnes en huit
couleurs, c'est court pour un jeu dont `DECISIONS.md` dit lui-même que « la
réflexion, c'est le jeu ». Voir le défaut P0 ci-dessous.

**Le bouton qui lance le match est hors écran.** À 1280×800 — un portable
courant —, l'hôte arrive au salon et ne voit pas « Lancer le match » : il est à
`top: 973` pour une fenêtre de 800, soit 173 px sous le pli, derrière trois
sections de réglages. Rien n'indique qu'il faut défiler. C'est l'action
principale de l'écran, et c'est la seule qu'on ne voit pas.

### Rythme et fin de partie

Le mode simultané tient sa promesse : personne n'attend jamais, et voir la piste
adverse se remplir pendant qu'on réfléchit est réellement tendu. La célébration
d'un code cassé (trois anneaux qui s'ouvrent + « CODE CASSÉ » en grand) est le
temps fort du jeu et il est bien placé.

La fin de match est **excellente** et mérite d'être citée comme référence : le
verdict est écrit en toutes lettres, les deux codes sont révélés côte à côte avec
un retournement de carte par pion, et chacun porte sa phrase de bilan — « Bob ne
l'a pas trouvé », « Alice l'a trouvé en 2 essais ». On comprend en une seconde ce
qui vient de se passer et pourquoi. La revanche ramène au salon (donc on peut
changer les réglages), ce qui est le bon choix.

**La raison de revenir est faible, en revanche.** Le match fini, il ne reste
rien : pas de série, pas de trace, pas de « en combien d'essais votre meilleur
code a-t-il tenu ». `H5` exclut le classement persistant, et c'est un choix
défendable — mais entre « Elo » et « rien », il y a la place pour un chiffre de
fin de match qui donne envie d'en refaire un (le nombre d'essais moyen, le
meilleur code de la soirée). C'est la leçon Tartopom : « pas complet » veut dire
« aucun motif de rejouer ».

---

## C. Stabilité

J'ai essayé de le casser. Il ne casse pas. C'est l'axe le plus solide du jeu.

| Épreuve | Résultat |
|---|---|
| Match complet, 2 contextes, 2 manches | **0 erreur, 0 avertissement** console |
| F5 en pleine manche | **Reprise parfaite** — siège, score, phase, 20 lignes de grille restaurées, code scellé conservé |
| Fermeture d'un onglet adverse | Avis « Bob s'est déconnecté, la partie est en pause », table gelée, minuteries arrêtées |
| Retour du joueur | « Alice est de retour, la partie reprend » |
| Martèlement du bouton « Proposer » (7 clics) | **Un seul essai consommé** (10 → 9 → 8 sur deux propositions) |
| Redimensionnement à 320 px **en partie** | 0 débordement, 0 cible sous 44 px |
| 390 / 360 / 820 px (outil maison) | Les 5 points exécutables passent |
| Production `mastommind.tombp.fr` | 200, à jour, **0 erreur console** |

Le non-doublon de proposition mérite une mention : il est obtenu proprement, par
neutralisation de la ligne pendant l'animation du `sync`, avec en plus une
**mémorisation de l'intention** (`armed`) qui renvoie la proposition dès que la
file rend la main. Une frappe tombée dans la fenêtre d'animation n'est ni perdue
ni dupliquée — c'est le comportement correct, et il est rarement implémenté.

Le gel de la table à la déconnexion va jusqu'au bout de la logique : les
minuteries d'action sont éteintes **en mémorisant le temps restant**
(`clearTimers`), donc revenir ne coûte pas les secondes passées hors-ligne.

**Réserve sur l'outil maison.** `scripts/audit-mobile.mjs` passe au vert sur les
trois formats — mais il annonce lui-même « **5 cibles** », c'est-à-dire qu'il n'a
mesuré que l'accueil (le champ pseudo, deux onglets, le bouton, le retour au
hub). C'est exactement le piège consigné après Tartopom : *semer un état avant de
mesurer*. Sans `--clic`, ce vert ne dit rien du jeu. Les mesures qui comptent
dans ce rapport sont les miennes, prises sur l'écran de duel avec deux sièges
occupés — et elles passent aussi, ce qui est la vraie bonne nouvelle.

**Non testé par moi :** le mode alterné en conditions réelles d'interface (il est
couvert côté moteur par 57 tests et par le fuzz sur les deux modes), la reprise
après redémarrage du serveur (une sonde dédiée existe, `smoke:persistence`), et
l'endurance au-delà de cinq minutes (`smoke:endurance`).

---

## D. UI/UX et identité

### Identité actuelle

**Une console de décryptage la nuit : verre translucide sur grille sombre,
filets de néon cyan et magenta, chiffres monospacés — un tableau de bord
d'analyste, pas un plateau de jeu de société.**

Elle existe vraiment, elle est écrite (le commentaire de tête de `styles.css`
la formule et la défend), et elle est tenue d'un bout à l'autre : accueil,
salon, table et fin de match partagent la même matière. Deux règles la
gouvernent, et elles sont respectées : *le fond ne contient aucune couleur
saturée, les seules taches vives sont les pions* ; *une couleur n'est jamais
seule à porter une information*. Cette seconde règle est appliquée sans
exception — chaque pion porte **une forme** (cercle, losange, triangle, carré,
étoile, hexagone), **un nom** écrit dessous (Cyan, Magenta, Ambre, Menthe,
Violet, Corail) et **son chiffre de clavier**. Un daltonien joue à ce jeu. C'est
la meilleure décision de design du projet.

Le choix de trancher par la matière avec les voisines (« ici rien n'est en bois,
tout est en verre, en nuit et en lumière ») est juste : dans le rack du hub, la
cartouche TBP-004 ne ressemble à aucune autre.

**Palette** : `--ink #04060e` (fond nuit), `--neon` cyan (siège 1),
`--signal` magenta (siège 2), `--good` vert, `--warn` ambre, `--danger` rouge.
**Typographie** : JetBrains Mono pour tout ce qui est chiffre, état et titre ;
Outfit Variable pour la prose. Le couple fonctionne — le monospace donne
l'autorité de la console, le variable garde la lisibilité des explications.

**Motion existant** : panneaux qui montent en ressort, pion qui tombe avec un
curseur clignotant, pastille de marquage qui s'allume une à une (55 ms d'écart —
on les compte, ce qui est exactement le geste juste), pion révélé par
retournement en `rotateY`, célébration à trois anneaux, `layoutId` sur les
sélecteurs de réglage, jeton de score animé par ressort. C'est déjà riche, et
tout est coupé proprement sous `prefers-reduced-motion`.

**Motion manquant** : rien ne se passe **au moment où l'on pose une
proposition** — elle est déjà là, en place, elle change juste de statut. Le
geste le plus répété du jeu (dix fois par manche, vingt fois par match) est le
seul qui n'a pas de réponse. Et **il n'y a aucun son**, nulle part : zéro
`Audio`, zéro `AudioContext` dans tout le client (vérifié par grep). Pour un jeu
dont le cœur est un verdict qui tombe, c'est un sens entier laissé vide.

### Défauts d'UI constatés

1. **Les bandeaux recouvrent le tableau des scores.** Mesuré : l'annonce occupe
   `top 16 → 57`, le tableau des scores `top 20 → 89` ; recouvrement **252 × 37
   px, 9 203 px²**. Le commentaire de `App.tsx` assume le choix (« En haut, ils
   ne masquent qu'un score déjà lu ») — mais l'annonce la plus fréquente est
   « Manche N commence », et c'est précisément l'instant où le score **n'a pas**
   encore été lu. Sur les captures 15, 21 et 44, le nom des joueurs, les scores
   et la phrase « 2 manches pour emporter le match » sont coupés. Au téléphone
   c'est pire : deux avis empilés effacent toute la barre (capture 29).
2. **Hiérarchie inversée sur le verdict** (9 px), voir axe B.
3. **Densité du salon** : trois sections empilées poussent l'action principale
   sous le pli.
4. **Sous-titres tronqués** : « Vous voyez tout : c'est votre cod… » sur la
   piste adverse, à toutes les largeurs sous 1400 px.
5. **Paysage téléphone (844×390)** : l'en-tête, la consigne et la barre de
   saisie mangent l'écran ; il reste ~100 px de haut pour une grille de dix
   rangs. On ne voit plus son propre historique — c'est-à-dire la seule chose
   sur laquelle on déduit (capture 32).
6. **Portrait téléphone** : la piste adverse est entièrement sous le pli. La
   tension du duel simultané — voir l'autre avancer — est perdue au téléphone,
   qui est pourtant le support où l'on joue à deux.

### Mobile, selon les trois lois

- **Loi 1 (ce qui sert à décider reste lisible)** : *respectée sur la saisie*,
  **violée sur le verdict**. Les pions de saisie font 44 px et ne bougent pas ;
  les pastilles d'indice font 9 px. La loi dit « on ne réduit pas tout jusqu'à
  ce que ça rentre » — ici on n'a pas réduit, on a simplement laissé
  l'information la plus dense à la plus petite taille.
- **Loi 2 (44 px)** : **respectée sans réserve**. 0 cible sous 44 px sur
  l'accueil, le salon et l'écran de duel, à 390 px comme à 320 px, mesuré au
  rectangle. Y compris les commandes « mineures » — retour au hub, retrait de
  robot, boutons de réglage.
- **Loi 3 (ce qu'on consulte se replie)** : **respectée et bien pensée**. La
  ligne de saisie descend dans une barre basse sous 1024 px, et le choix est
  fait en JavaScript avec une justification écrite (`viewport.ts`) : dessiner
  les deux et en cacher une dupliquerait le brouillon. Le rappel clavier
  disparaît au doigt. Les noms se tronquent avec `truncate`, pas avec
  `overflow: hidden` sur la barre.

Les cinq pièges sont tous évités : `touch-action: manipulation` sur la racine,
`env(safe-area-inset-*)` sur les quatre côtés, `100dvh`, **tous** les `:hover`
enfermés dans `@media (hover: hover) and (pointer: fine)`, **aucun**
`onMouseEnter`, aucun défilement horizontal du corps. C'est une copie propre.

### Notes

**Caractère : 7/10.** L'identité existe, elle est nommée, défendue et tenue sur
les quatre écrans — ce qui la met déjà au-dessus de la moyenne. Ce qui manque
pour aller plus haut : elle est *sage*. Un tableau de bord de décryptage devrait
avoir du grain, du bruit, des balayages, quelque chose de vivant en fond ; ici
le fond est une grille immobile et sombre, et l'écran ne respire jamais entre
deux coups. Et l'absence totale de son coûte deux points à elle seule : un jeu de
verdict sans le moindre bruit de verdict.

**Clarté : 6/10.** La note serait de 9 sans deux fautes, mais ces deux fautes
portent sur l'essentiel : le résultat de chaque coup est en 9 px, et le bouton
qui démarre la partie est hors écran. Tout le reste est exemplaire — la vignette
pédagogique de l'accueil, la consigne permanente, les réglages expliqués par
leur conséquence, le bilan de fin de match.

---

### Direction proposée — « la salle d'écoute, 1974 »

**Le concept en une phrase.** On quitte le tableau de bord abstrait pour un
lieu : **une salle d'écoute de contre-espionnage, la nuit, en 1974** — acier
brossé, bakélite, boutons chromés, un oscilloscope à phosphore vert qui bat
doucement, des voyants de verre teinté qui chauffent quand ils s'allument. Deux
opérateurs, dos à dos, chacun encode et chacun casse. C'est le même
« décryptage », mais il a désormais **une matière, une époque et une
température** — et il justifie ce que le jeu fait déjà : des chiffres
monospacés, des voyants, un verdict qui tombe.

Pourquoi celui-là : le Mastermind *est* un jeu de machine à déduire, la
métaphore ne trahit rien de la règle, elle donne un vocabulaire visuel entier
(cadrans, rubans perforés, interrupteurs, papier thermique) et surtout elle
donne un **son** évident — relais qui claquent, aiguilles, ronflement de
transformateur — là où le néon abstrait n'en suggérait aucun.

**Palette.**

| Rôle | Hex | Emploi |
|---|---|---|
| Acier de nuit | `#12151a` | fond, châssis |
| Bakélite chaude | `#2a2119` | panneaux, plinthes, ce qui commande |
| Phosphore | `#7dff9c` | l'oscilloscope, les « bien placés », ce qui est vivant |
| Ambre de voyant | `#ffb545` | les « mal placés », les alertes douces |
| Chrome | `#cfd6dd` | filets, vis, texte de haute lisibilité |
| Rouge de relais | `#e5484d` | l'urgence, l'abandon, le temps qui manque |

La loi de Tartopom s'applique et doit être testée : **l'ambre sur l'acier passe,
l'ambre sur la bakélite ne passe pas.** Chaque accent aura sa version claire et
sa version sombre, et un test l'exigera.

**Typographie (Google Fonts).** `Space Mono` pour les chiffres, les états et les
titres — c'est un monospace de machine, plus daté et plus caractériel que
JetBrains ; `Inter Tight` pour la prose et les explications de réglage. Un
troisième registre, très ponctuel, pour les libellés sérigraphiés sur le
châssis : `Oswald` en petites capitales espacées, comme gravé sur une plaque.

**Huit signatures de motion.**

1. **Le pion se pose comme un jeton dans une glissière** : il tombe de deux
   centimètres, rebondit une fois, et le châssis tremble de 1 px. Aujourd'hui il
   apparaît.
2. **Le verdict arrive par un relais** : après la proposition, un demi-temps de
   silence, puis les voyants s'allument **un par un** avec un `clac` — le
   « bien placé » d'abord, en phosphore, avec un halo qui chauffe puis se
   stabilise. C'est déjà l'idée (55 ms d'écart) ; il faut lui donner le poids et
   le bruit.
3. **Les voyants deviennent lisibles** : ils passent de 9 px à ≥ 20 px, portent
   **le chiffre** à côté (la notation de l'accueil, enfin tenue), et le bloc
   entier est encadré d'une plaque gravée « BIEN PLACÉ / MAL PLACÉ ».
4. **L'oscilloscope de fond** : une ligne de phosphore qui balaie lentement en
   bas d'écran, au repos ; elle s'affole une seconde quand l'adversaire pose une
   proposition. C'est ainsi qu'on rend visible, au téléphone, l'adversaire qu'on
   ne voit plus.
5. **Le scellage du code** : le panneau se referme, deux loquets pivotent, un
   cache de bakélite descend sur les pions. « Un code scellé ne se modifie
   plus » devient un geste, pas une phrase.
6. **La révélation de fin de manche** : le cache remonte, les pions se
   retournent l'un après l'autre — la mécanique existe déjà (`rotateY` + délai),
   il lui manque le bruit de volet et une seconde de suspense avant le premier.
7. **Le code cassé** : l'écran vire au phosphore pendant 200 ms, le châssis
   sursaute, un ruban de papier thermique se déroule avec le mot « CASSÉ » et le
   nombre d'essais. Remplace les trois anneaux, qui sont jolis mais génériques.
8. **Le compte à rebours devient une aiguille**, pas un chiffre : un cadran à
   secteur qui se vide, qui vibre sous les six dernières secondes et qui fait
   entendre un tic. Et — voir P0 — il faut d'abord **décider** si ce compte à
   rebours existe.

**Le son, à créer entièrement** (il n'y a rien aujourd'hui) : relais pour le
verdict, jeton pour la pose, volet pour le scellage, ronflement continu très bas
pour la présence, et une seule note de synthèse pour la victoire. Tout
synthétisable au `AudioContext`, comme Tartopom l'a fait — rien à charger, rien
à licencier.

**Ce qu'il faut changer de la structure des écrans.**

- **Le salon devient une seule colonne courte** : les six réglages se replient
  derrière « Réglages » (dépliés par défaut pour l'hôte seul), et **« Lancer le
  match » est ancré en bas d'écran**, toujours visible. C'est l'action de
  l'écran, elle ne doit jamais être sous le pli.
- **Les annonces sortent du haut.** Elles se posent dans une **bande dédiée
  entre le tableau de bord et la consigne**, qui pousse le contenu au lieu de le
  recouvrir. Zéro pixel de recouvrement, mesuré par un test.
- **La table se réorganise autour du verdict.** La colonne des voyants passe à
  gauche du numéro de ligne, agrandie, avec ses chiffres ; c'est elle qu'on lit,
  elle doit être là où l'œil revient.
- **Au téléphone, les deux pistes deviennent deux onglets** (« Vous / Lui »)
  avec un point qui clignote sur l'onglet inactif quand l'adversaire joue —
  plutôt qu'une piste adverse qu'on ne voit jamais parce qu'elle est sous le
  pli. En paysage, la barre de saisie se réduit à une rangée et rend sa hauteur
  à la grille.
- **La fin de match gagne une ligne de bilan** : « votre meilleur code a tenu 7
  essais », « vous avez cassé en 4 en moyenne ». Pas de classement persistant
  (H5 tient), mais un chiffre qui donne envie d'en refaire un.

---

## Liste des défauts, triés par gravité

| # | Gravité | Axe | Description | Où | Comment constaté |
|---|---|---|---|---|---|
| 1 | **P0** | A/B | **Un chronomètre de 60 s par action existe et joue un coup au hasard à votre place, alors que `DECISIONS.md` H6 l'exclut du périmètre et que `RULES.md` — normatif — ne le mentionne nulle part.** À l'expiration d'une proposition, le serveur joue un essai aléatoire et **le consomme**. 147 règles ne décrivent pas ce que le jeu fait vraiment. | `packages/server/src/rooms.ts:59-68` (constantes), `:1094-1140` (`onActionTimeout`), `docs/DECISIONS.md` H6 | Grep : `deadline` absent de tout `docs/` ; H6 dit « Aucune limite de temps sur un coup… un compte à rebours punirait la réflexion, qui est le jeu ». Compteurs « 0:59 » observés en jeu sur les deux pistes (captures 06, 15, 29) |
| 2 | **P1** | A | `npm run test` ne lance pas les 52 tests du client — ceux qui protègent la traduction état → affichage | `package.json` racine, script `test` | `npm run test` → 199 tests ; `npx vitest run` dans `packages/client` → 52 de plus |
| 3 | **P1** | D | Les bandeaux d'annonce et d'avis recouvrent le tableau des scores : **9 203 px²** (252 × 37) | `App.tsx`, bloc `fixed inset-x-0 top-4 z-110` | Mesuré au `getBoundingClientRect` en jeu ; visible captures 15, 21, 41, 44 ; empilement de deux avis capture 44 |
| 4 | **P1** | B/D | Le verdict — l'information centrale du jeu — fait **9 px** (indice) et **5 px** (muet), sans chiffre, alors que l'accueil enseigne la notation chiffrée « ●● 2 · ○ 1 » | `components/Marks.tsx`, `PEG_PX` | Mesuré au `getBoundingClientRect` ; captures 01 vs 15 ; zoom `shots/zoom-marques.png` |
| 5 | **P1** | B | « Lancer le match » est **hors écran** à 1280×800 : `top 973` pour une fenêtre de 800 | `screens/Lobby.tsx`, bouton final | Mesuré en jeu ; capture 04 (le bouton n'y est pas) |
| 6 | **P1** | D | Paysage téléphone (844×390) : il reste ~100 px de haut pour la grille ; on ne voit plus son historique de propositions | `screens/Duel.tsx`, barre `mm-barre` + en-tête | Capture 32 |
| 7 | **P2** | A | Aucun test de composant React (pas de `@testing-library`) : rien ne garantit dans le DOM que R33 (indices non alignés sur les colonnes) est tenu | `packages/client` | `ls *.test.tsx` → aucun ; absent de `package.json` |
| 8 | **P2** | D | Portrait téléphone : la piste adverse est entièrement sous le pli — la tension du duel simultané disparaît sur le support où l'on joue à deux | `screens/Duel.tsx`, `md:grid-cols-2` | Captures 28, 29, 30 |
| 9 | **P2** | A | `rooms.ts` fait 1 358 lignes (seuil maison 600) et porte minuteries, quotas, robots, cycle de vie et sérialisation | `packages/server/src/rooms.ts` | `wc -l` |
| 10 | **P2** | A | Le proxy de développement code `localhost:3003` en dur alors que le serveur lit `PORT` : changer le port casse le dev en silence | `packages/client/vite.config.ts:24` | Constaté en montant le serveur sur un autre port pendant l'audit |
| 11 | **P2** | — | **Aucun `README.md`** dans le dépôt, alors que la collection en fait un usage central | racine `MastomMind/` | `git ls-files \| grep -i readme` → 0 |
| 12 | **P2** | D | Aucun son, nulle part, dans un jeu dont le cœur est un verdict qui tombe | `packages/client/src` | Grep `Audio\|AudioContext\|\.mp3\|\.wav` → 0 résultat |
| 13 | **P3** | A | `dist/` embarque 80 Ko de sous-ensembles grec/cyrillique/vietnamien et 10 `.woff` de repli jamais téléchargés (poids de dépôt, pas de page) | `styles.css:3-5` | `du` sur `dist/assets` |
| 14 | **P3** | A | Le panneau de fin de manche est `role="dialog"` `aria-modal="false"` sans gestion du focus : le focus reste derrière, sur une grille inopérante | `components/RoundOver.tsx` | Lecture ; confirmé au clavier |
| 15 | **P3** | D | Sous-titre tronqué sur la piste adverse (« …c'est votre cod… ») sous 1400 px | `screens/Duel.tsx`, `truncate` | Captures 15, 32 |
| 16 | **P3** | B | Rien ne reste après le match : aucun chiffre de bilan, donc peu de motif de rejouer | `components/RoundOver.tsx` | Capture 21 |

**Aucun défaut P0 de stabilité n'a été trouvé** : le jeu se lance, se joue, se
recharge, se déconnecte et se reconnecte sans une erreur. Le P0 ci-dessus est un
défaut de **contrat** — dans un projet dont toute la méthode repose sur un
document normatif cité par les tests, un écart de cette taille entre la règle
écrite et le code exécuté est la faute la plus grave possible.

---

## Ce qu'il ne faut PAS casser

1. **La forme + le nom + le chiffre sur chaque pion.** Six couleurs, six formes,
   six noms écrits, six touches. C'est ce qui rend le jeu jouable pour un
   daltonien et rapide pour tout le monde. Aucune refonte esthétique ne doit
   revenir à « la couleur suffit, c'est plus joli ».
2. **`viewFor` comme unique sortie de l'état, et `leak.test.ts` qui la garde.**
   C'est la sécurité du jeu. Toute nouvelle charge utile doit passer par là.
3. **La séparation `game` (vérité serveur) / `shown` (file d'affichage).** C'est
   elle qui empêche un verdict d'apparaître avant sa proposition. Elle est
   subtile, bien documentée, et une refonte pressée la supprimerait en croyant
   simplifier.
4. **`lib/duel.ts` : la traduction état → affichage extraite et testée en citant
   les règles.** C'est la meilleure idée du projet. À étendre, jamais à
   réabsorber dans les composants.
5. **La vignette pédagogique de l'accueil** (un code, un verdict, « combien,
   jamais où »). Elle règle en une image le malentendu fondamental du
   Mastermind. À conserver — et à rendre enfin cohérente avec la notation du
   jeu.
6. **Le bilan de fin de match** : deux codes révélés côte à côte, chacun avec sa
   phrase (« Bob ne l'a pas trouvé », « Alice l'a trouvé en 2 essais »). C'est
   la meilleure fin de partie de la collection.
7. **La conformité mobile intégrale** : `touch-action` sur la racine, les quatre
   `env(safe-area-inset-*)`, `100dvh`, tous les `:hover` gardés, aucun
   `onMouseEnter`, 0 cible sous 44 px. C'est payé, c'est propre, ça ne se
   redécoupe pas par accident.
8. **`prefers-reduced-motion` traité jusqu'au bout** — jusqu'à supprimer
   entièrement la célébration sans rien perdre de l'information.
9. **Les commentaires qui consignent une erreur déjà payée** (le
   `overflow-hidden` du `Burst`, la référence synchrone du brouillon, le chemin
   de canal écrasé par une variable d'environnement). Ils ont une valeur que le
   code n'a pas.
10. **La non-duplication de proposition sous martèlement**, avec mémorisation de
    l'intention pendant l'animation. Sept clics, un essai.

---

## Captures

Toutes dans `shots/`, à côté de ce rapport.

| Fichier | Ce qu'elle montre |
|---|---|
| `01-accueil-bureau.png` | Accueil 1280×800 — la vignette pédagogique « combien, jamais où » |
| `02-salon-hote.png` | Salon de l'hôte, code de table `YYQD` |
| `03-accueil-invitation.png` | Arrivée par lien `#/t/YYQD` — onglet « Rejoindre » présélectionné, code prérempli |
| `04-salon-deux-joueurs.png` | Salon complet — **le bouton « Lancer le match » n'y est pas : il est 173 px sous le pli** |
| `05-salon-invite.png` | Le même salon vu de l'invité (réglages en lecture seule) |
| `06-composition-alice.png` | Phase de composition — **les deux compteurs « 0:59 » non expliqués** |
| `07-composition-bob.png` | Composition côté siège 2 |
| `08-composition-remplie.png` | Code de quatre pions posé, bouton « Sceller ce code » actif |
| `09-code-scelle-attente.png` | Code scellé, attente de l'adversaire |
| `10-duel-debut.png` · `11-duel-debut-bob.png` | Entrée en phase de recherche, deux pistes côte à côte |
| `12-duel-un-essai.png` | Première proposition marquée |
| `13-duel-deux-essais.png` · `14-…-bob.png` | Deux essais de chaque côté |
| `15-duel-trois-essais.png` | **Capture de référence : annonce sur le tableau des scores, et pastilles de 9 px** |
| `16-celebration-code-casse.png` | Les trois anneaux de « CODE CASSÉ » |
| `17-fin-manche-alice.png` · `18-…-bob.png` | Fin de manche, codes révélés |
| `19-manche-2-composition.png` · `20-manche-2-en-cours.png` | Deuxième manche |
| `21-fin-de-match-alice.png` | **Fin de match — le meilleur écran du jeu**, et deux annonces empilées sur le score |
| `22-fin-de-match-bob.png` | La même vue côté perdant |
| `23-apres-rechargement-bob.png` | F5 après le match : reprise correcte |
| `24-mobile-accueil.png` → `27-mobile-composition-remplie.png` | 390×844 tactile : accueil, salon, composition |
| `28-mobile-duel.png` | Duel au téléphone — **la piste adverse est sous le pli** |
| `29-mobile-barre-saisie.png` | La barre de saisie basse (bien pensée) — et **l'annonce qui écrase la barre de score** |
| `30-mobile-un-essai.png` | Un essai posé au téléphone |
| `31-mobile-320px.png` | 320 px : aucun débordement, aucune cible sous 44 px |
| `32-mobile-paysage.png` | **Paysage 844×390 : ~100 px de haut pour une grille de dix rangs** |
| `41-mesure-annonce-sur-score.png` | La mesure du recouvrement (9 203 px²) |
| `42-mesure-martelement.png` | Après 7 clics sur « Proposer » : un seul essai consommé |
| `43-mesure-apres-F5-en-manche.png` | F5 en pleine manche : siège, score et grille restaurés |
| `44-mesure-adversaire-absent.png` | Déconnexion de l'adversaire : « la partie est en pause » |
| `45-mesure-320-en-partie.png` | 320 px **en cours de partie** : propre |
| `50-production-accueil.png` | `mastommind.tombp.fr` — en ligne, à jour, 0 erreur console |
| `zoom-marques.png` | Zoom ×4,6 sur les pastilles : la distinction est excellente… à condition de zoomer |

**Scripts d'audit** (dans le dossier de sortie, rien n'a été écrit dans le
dépôt) : `jouer.mjs` (partie complète, 2 contextes, bureau + mobile),
`mesurer.mjs` (mesures fines et tests de casse), `prod.mjs` (vérification de la
production).

**Aucun fichier du dépôt MastomMind n'a été modifié. Les serveurs de
développement lancés pour cet audit (serveur 3003, Vite 4401) ont été arrêtés.**
