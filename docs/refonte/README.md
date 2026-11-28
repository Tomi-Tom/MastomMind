# La refonte — MastomMind

Ce dossier est la copie, dans ce dépôt, de ce que la refonte de la collection
a produit pour ce jeu. L'original et les onze autres vivent dans le dépôt
[`Tomi-Tom/mini-games-docs`](https://github.com/Tomi-Tom/mini-games-docs),
sous `docs/refonte/`.

| Document | Ce qu'il contient |
|---|---|
| [`audit.md`](audit.md) | L'audit du 8 septembre 2026 : chiffres, défauts par gravité, ce qu'il ne faut pas casser, direction d'identité |
| [`plan.md`](plan.md) | Le plan d'implémentation, tâche par tâche, avec ses tests, ses commandes et ses commits |
| [`synthese-collection.md`](synthese-collection.md) | Ce que les douze audits disent ensemble, le système commun `@tombp/arcade`, l'ordre des paliers |
| [`decisions.md`](decisions.md) | Les questions posées à Tom et sa réponse du 8 septembre : **les défauts des plans, partout** |




## Corrections moteur du 13 novembre 2026

Branche `consistance-moteur`, d'après l'audit du 13 novembre
(`_suivi/rapports/mastommind-audit.md`) :

- **Robot humain, trois niveaux** (P1-2) : 8 à 40 s par essai selon ce qui
  reste à trouver, `debutant` / `joueur` (défaut) / `redoutable`, rendez-vous
  par siège. En 4 × 6, « joueur » casse en 5,8 essais et 102 s de médiane,
  contre 4,6 essais et 3,4 s avant (R152 à R155, D23).
- **Réclamer la manche** (P2-5) : R73 bis, R81 bis. **Battement de cœur** :
  R135 bis, D24. **Code tiré annoncé** : R54 bis.
- **Tempo partagé** : `packages/engine/src/pacing.ts` (R149, R150), à consommer
  par le client à la place de `HOLD` et `PEG_MS`.
- **Tests du moteur verts sur une machine chargée** (P2-8).
- **Chronomètre de production** (P1-1) : `main` n'arme aucune échéance sur une
  proposition, et le Worker monte le même `wireGame`. Un test le vérifie sur la
  pile du Worker (`table-figee.test.ts`). **Il reste à redéployer le Worker**
  (`npm run deploy -w @mastommind/worker`, identifiants Cloudflare de Tom),
  puis à refaire `sonde-duo.mjs` : en recherche, `deadlineDurationMs` doit
  valoir `null`.

## Où en est-on

**Vague 1 terminée le 13 septembre 2026**, puis **vague 2 entamée le 13 et
poursuivie le 14**. Le compte, tâche par tâche, est dans `plan.md` ; en
résumé :

| Partie du plan | Tâches | État |
|---|---|---|
| 1 — les corrections qui rendent le jeu vrai | 1 à 6 | terminée (vague 1) |
| 2 — le socle de test de rendu | 7, 8 | terminée (vague 1) |
| 4 — le rythme | 14 | terminée (vague 1) |
| 3 — le système commun `@tombp/arcade` | 9 à 13 | terminée |
| 5 A — fondations d'identité | 15 à 20 | terminée |
| 5 B — le moteur sonore | 21, 22 | terminée |
| 5 C — les huit gestes signature | 23 à 31 | **pas commencée** |
| 6 — la vérification finale | 32 faite ; 33 à 36 | **pas commencée** |

Le paquet commun n'attend plus sa publication : il est consommé depuis
`vendor/tombp-arcade-0.1.1.tgz`, déclaré en `file:` dans
`packages/client/package.json`. C'est ce qui a débloqué la partie 3.

**Passé à 0.1.1 le 14 septembre au soir** : le bus de son suit désormais le
bouton (abonnement hors React), le réglage traverse les sous-domaines par
cookie `.tombp.fr`, et le contournement Vitest sur les extensions `dist/` a
été retiré, devenu inutile.

**Commits de la vague 1**, dans l'ordre :

- `74abc33` Retire le chronomètre de proposition, contraire à DECISIONS.md H6 — tâche 1, **branche 1A** retenue
- `27b263d` Fait tourner les tests client dans npm test racine (52 tests oubliés) — tâche 2
- `44ee1ec` Dépose les documents de la refonte, et l'état de la vague 1 à la pause — hors plan
- `9948be6` Décale le bandeau d'annonce sous le tableau des scores (9203 px² de recouvrement) — tâche 3, crée `scripts/mesurer.mjs`
- `e6143e5` Agrandit le verdict (9px→18px) et y ajoute le chiffre enseigné à l'accueil — tâche 4
- `9f6d29f` Ancre 'Lancer le match' en bas d'écran, il était 173 px sous le pli — tâche 5
- `7b136b9` Resserre la chrome en paysage téléphone pour préserver l'historique visible — tâche 6
- `a137d58` Installe jsdom et @testing-library/react dans le client — tâche 7
- `c855ffb` Premier test de rendu : l'indice n'est jamais posé sur une colonne (R33) — tâche 8
- `319f752` Mesure la durée d'un match par simulation, fixe la cible à 3-5 min — tâche 14
- `b2b5fc1` Donne au fuzz des vainqueurs le même délai que ses lots, il expirait à 5 s — hors plan
- `ce26e34` Clôt la vague 1 dans ce fichier et coche ses tâches dans le plan

Sa mesure à conserver (tâche 14) : **durée d'un match par défaut, 4,5 min en
moyenne**, médiane 4,7, p10–p90 3,4 – 5,5 — dans la cible de 3 à 5 min, les
réglages par défaut ne changent pas. Rien depuis n'a touché aux règles.

**Commits de la vague 2**, dans l'ordre (chacun est une tâche du plan,
testée ; les cases correspondantes sont cochées dans `plan.md`) :

- `ded739f` Adopte `<LienArcade>` du paquet commun, retire BackToHub — tâche 9
- `93f5a54` Adopte le bouton de son partagé (`localStorage:tombp.volume`) — tâche 10
- `68d581c` Adopte le dos de boîte de l'arcade, conserve la vignette pédagogique intacte — tâche 11
- `096a828` Adopte l'écran de fin type sur le match, garde le bilan des codes intact — tâche 12
- `ccb6e73` Ouvre le jeu sous la transition en deux moitiés du paquet commun — tâche 13
- `3fb7ac3` Palette « salle d'écoute 1974 » : acier, bakélite, phosphore — tâche 15
- `ec46085` Typographie « salle d'écoute » : Space Mono, Inter Tight, Oswald — tâche 16
- `64f8644` Replie les réglages du salon derrière un pli pour l'invité — tâche 17
- `3dba0ff` La bande d'annonce pousse le contenu au lieu de le recouvrir — tâche 18
- `8937d7c` Le verdict passe avant la proposition : c'est lui qu'on relit — tâche 19
- `e6a4de2` Deux onglets Vous/Lui au téléphone : on voit enfin son propre historique — tâche 20
- `81a2efb` Moteur audio AudioContext, copié du modèle de Tartotom, branché sur `useVolume()` — tâche 21
- `f756254` Branche le moteur audio sur le premier geste et le volume partagé — tâche 22
- `39241cf` Ajoute `npm run check` (typecheck + test + build) à la racine — tâche 32

**État vérifié le 14 septembre 2026**, `npm run check` (le script de la tâche
32 : `typecheck`, puis `test`, puis `build`) :

- `typecheck` : 0 avertissement sur les quatre paquets ;
- `test` : **295 tests passés** — 146 moteur, 53 serveur, 96 client ;
- `build` : `dist/assets/index-*.js` 451 kB (144 kB gzip), CSS 34 kB ;
- hors `check`, les 4 tests de scripts :
  `node --test scripts/mesurer.test.mjs scripts/simuler-duree.test.mjs`.

**Une fragilité de l'outil, pas du code, à connaître avant de s'alarmer :**
la suite d'invariants du moteur (2 000 matchs complets, 60 à 90 s) fait
expirer le canal entre le worker Vitest et son processus principal quand la
machine est chargée — `Timeout calling "onTaskUpdate"`, et `npm test` sort
en 1 *alors que les 146 tests sont passés*. Observé trois fois sur quatre le
14 septembre avec une charge de 16 sur 12 cœurs (d'autres dépôts de la
collection compilaient en parallèle), jamais machine libre. Rien n'a été
touché : allonger un délai pour faire taire le symptôme aurait masqué les
vrais dépassements. Si `npm run check` sort en 1, lire le compte de tests
avant de conclure.

**Écarts entre le plan et le code, consignés ici plutôt que corrigés en
silence** (les quatre premiers datent de la vague 1) :

- Tâche 8 : le plan interrogeait `getByRole('img')` comme s'il n'y en avait
  qu'un par ligne ; les pions de `ColourChip` portent le même rôle. Le test
  cible le seul `img` qui ne nomme pas de colonne. Et `globals: false` prive
  Testing Library de son démontage automatique : `setupTests.ts` pose
  `afterEach(cleanup)`.
- Les comptes de tests du plan (« 52 existants », « 55 passed ») étaient
  décalés de deux : le client en avait 54 avant la tâche 8, 57 après.
- Tâche 30 (vague 2) : sans objet, la branche 1A a été retenue à la tâche 1.
- Tâche 21 : le plan décrivait un `AudioContext` appartenant au jeu. Le
  module ouvre ses sons sur **celui de `@tombp/arcade`**, sous un sous-bus à
  lui. Un onglet n'a droit qu'à une poignée de contextes, et en ouvrir un par
  jeu rendrait la collection muette à partir du sixième. Conséquence : le
  sous-bus ne porte qu'un niveau propre au jeu (`NIVEAU_JEU`), pas une copie
  du volume — le paquet applique déjà `plafond × volume` sur le bus commun,
  et refaire le calcul ici le mettrait au carré.
- Tâche 22 : le plan écrivait `const { volume, muet } = useVolume()` ; le
  paquet publie `coupe`, pas `muet`. On suit le paquet. Le test passe par
  `vi.mock` avec `importOriginal` plutôt que par `vi.spyOn` : l'espion
  remplace l'export tout en gardant le vrai comportement derrière lui.
- Tâche 32 : prise hors de son rang (elle est en partie 6) parce qu'elle ne
  dépend d'aucune autre et que ce fichier la réclamait déjà en note. Le plan
  proposait `typecheck && test` ; `build` a été ajouté, parce qu'un
  `vite build` cassé passe sous le nez de `tsc --noEmit` et que c'est cette
  commande qui décide de la mise en ligne.


## Vérifié en ligne le 14 septembre 2026 au soir

Passe de vérification : plus sur papier, au navigateur. Un match complet joué
à **deux contextes Playwright** (deux vrais joueurs, pas un robot), en local
puis en production, aux formats 390×844, 820×1180, 1280×800, plus 320 px et le
paysage 844×390. Les propositions sont conduites par un solveur, sinon un
tirage au hasard ne casse jamais un code en dix essais et la manche ne finit
pas.

### Ce qui marche, et la preuve

| Ce qui est vérifié | Local | Prod | Preuve |
|---|---|---|---|
| Accueil : dos de boîte `TBP-004`, titre, pitch, signature | oui | oui | `texteTBP` vrai aux 4 largeurs |
| Vignette pédagogique « combien, jamais où », cohérente avec la notation | oui | oui | capture `01-accueil-bureau` : `VERDICT ●● 2 ○ 1` |
| Ouvrir une table, code à 4 lettres, salon | oui | oui | tables `EPMD`, `AFNK` |
| Arrivée par `#/t/CODE` : onglet « Rejoindre », code prérempli | oui | oui | `codePrerempli` = le code de la table |
| Rejoindre à deux, les deux joueurs se voient | oui | oui | `salonDeux` vrai |
| « Lancer le match » visible sans défiler à 1280×800 (tâches 5, 17) | oui | oui | `top 732`, `bottom 788`, fenêtre 800 |
| Réglages repliés derrière un pli pour l'invité (tâche 17) | oui | — | `<details>` fermé, « Réglages du match — réglés par l'hôte » |
| Composition, scellage, duel, verdicts | oui | oui | match en 3 manches joué de bout en bout |
| Fin de match : deux codes révélés, chacun sa phrase | oui | — | « CODE DE ALICE · Bob l'a trouvé en 4 essais » / « CODE DE BOB · Alice ne l'a pas trouvé » |
| Écran de fin type de l'arcade (tâche 12) | oui | — | `REJOUER` · `ARCADE` · `PARTAGER` · `QUITTER LA TABLE` |
| `<LienArcade>` avec le numéro du jeu (tâche 9) | oui | oui | `https://arcade.tombp.fr/#TBP-004` |
| Bouton de son, volume partagé `tombp.volume` (tâche 10) | oui | oui | passe à `0.000`, survit au rechargement |
| Bande d'annonce qui pousse, zéro recouvrement (tâches 3, 18) | oui | — | `scripts/mesurer.mjs --sonde bandeau-score` → **aire 0** |
| Verdict avant la proposition, 40 px de haut, chiffré (tâches 4, 19) | oui | oui | « 1 bien placé, 1 mal placé — sans savoir où », à gauche des colonnes |
| Deux onglets « Vous / Lui » au téléphone (tâche 20) | oui | — | `role=tablist` « Les deux pistes », onglets `Vous` / le nom de l'adversaire |
| Forme + nom + couleur sur chaque pion (audit n° 1) | oui | oui | « Colonne 1, Corail, hexagone » |
| L'indice ne nomme jamais de colonne (R33, audit n° 1) | oui | oui | « 1 mal placé — sans savoir où » |
| Aucun code adverse sur le fil (`viewFor`, audit n° 2) | oui | oui | 0 fuite sur ~130 trames `sync` par joueur ; `codes: [[…], null]` |
| Martèlement : 7 clics sur « Proposer » = 1 essai (audit n° 10) | oui | — | 10 → 9 essais restants |
| `prefers-reduced-motion` : célébration supprimée, rien perdu | oui | — | 0 anneau, texte entier, 0 débordement |
| Paysage 844×390 : la grille garde sa place (tâche 6) | oui | — | `--sonde paysage-grille` → **284 px** (l'audit en mesurait ~100) |
| 0 débordement horizontal à 320 / 390 / 820 / 1280 px | oui | oui | `scrollWidth === innerWidth` partout, salon et duel compris |
| 0 cible tactile sous 44 px (hors paquet commun, voir plus bas) | oui | oui | seule exception : la signature `Tomi-Tom` de `@tombp/arcade` |
| Clavier seul : tabulation complète, tout nommé, contour visible | oui | — | 6 éléments focusables, aucun sans nom accessible |
| `lang="fr"`, un seul `h1`, titre `MASTOMMIND · TBP-004` | oui | oui | — |
| 0 erreur console, 0 `pageerror`, 0 requête ≥ 400 sur un match entier | oui | oui | journal des deux contextes, vide |
| **Polices réellement servies** (l'alerte de Bataillotom) | oui | **oui** | 4 `.woff2` en 200, `document.fonts.size` = 5, largeur Inter Tight 1046 px contre 1076,5 px pour son repli |

Sur les polices : MastomMind n'est **pas** exposé au défaut de Bataillotom. Il
ne charge pas Google Fonts par `@import url(…)` mais `@fontsource`, servi
depuis `/assets/`, et les six `@import` de `styles.css` se suivent en tête de
fichier — rien n'est supprimé au build. Aucun avertissement PostCSS.

### Ce qui est cassé

**1. La production ne fait pas tourner le code de la refonte côté serveur.**
C'est le défaut majeur de ce passage, et il ne se voit pas à l'œil.

Le client en ligne est bien à jour — palette, typographie, dos de boîte, écran
de fin, tout y est. Mais il ne parle pas à `api/socket` : la variable
`VITE_CHANNEL_URL` du projet Vercel est renseignée, et le bundle de production
vise en dur
`wss://mastommind-salon.yamstom-worker.workers.dev/ws` — le Durable Object de
`packages/worker`, sur Cloudflare. Or ce worker se déploie à la main
(`npm run deploy -w @mastommind/worker`, wrangler), **en dehors du déploiement
git de Vercel** : pousser sur `main` republie le client et jamais le salon.

Conséquence mesurée en production, phase `guessing` :

```
deadlines: [1789421859994, null]   deadlineDurationMs: 60000
```

C'est le **chronomètre de 60 s par proposition**, retiré le 8 septembre par la
tâche 1 parce que `DECISIONS.md` H6 l'exclut, et que l'audit en faisait « le
pire défaut » du jeu. En ligne il est toujours là, il s'affiche (`0:29`), et il
**joue un essai au hasard à votre place** : sonde laissée 70 s sans toucher au
clavier, essais restants passés de 10 à 6 tout seuls. En local, sur le même
parcours : `deadlines: [null, null]`, `deadlineDurationMs: null`, aucun essai
consommé.

Tout le travail serveur de la vague 1 est donc invisible en ligne, et le
correctif du jour ci-dessous aussi. Ce n'est pas réparable depuis ce dépôt :
il faut redéployer le worker. À noter que
`https://mastommind.tombp.fr/api/socket/socket.io/` répond **404** : il n'y a
pas de repli — si le worker tombe, le jeu ne se joue plus.

**2. Réparé : un rechargement après le match effaçait le bilan.**
Commit `8b0baf1`. Au coup de sifflet final, `afterGameChange` passe la table en
`finished` ; `disconnect()` ne connaissait que `playing` (délai de grâce) et
« tout le reste » (on libère la place). Une table finie tombait dans le second
cas : le joueur qui rechargeait perdait son siège, son jeton ne retrouvait plus
personne, et `joinRoom` le renvoyait à l'accueil avec « La partie a déjà
commencé ». Il y perdait le bilan — deux codes révélés, la phrase qui dit
comment chacun est tombé, ce que l'audit appelle la meilleure fin de partie de
la collection — et le bouton « Rejouer », qui prouvait que la table était
encore là. Le défaut datait du premier commit du serveur, pas de la refonte.
Test d'abord (`rooms.test.ts`, « garde la place de qui recharge après le
match »), puis la correction : la place ne se libère plus qu'au salon.
Revérifié au navigateur, le bilan revient entier.

### Un défaut du paquet commun, à traiter dans le hub

`@tombp/arcade` pose la signature de fin de page ainsi, dans `DosDeBoite` et
dans `EcranFin` (`dist/EcranFin.js`, `arcade-fin-pied`) :

```html
<span>fait par <a href="https://www.tombp.fr">Tomi-Tom</a></span>
```

C'est un vrai lien, sans remplissage, mesuré à **57 × 14 px** — la seule cible
sous 44 px de tout MastomMind, à toutes les largeurs, et elle est sur l'accueil
et sur l'écran de fin des onze jeux. Correctif proposé côté paquet : donner à
`.arcade-fin-pied a` (et à son équivalent du dos de boîte) un
`display:inline-block` avec `min-height:44px` et un `padding-block` qui
l'atteint, ou une zone étendue par un pseudo-élément. Rien n'a été contourné
ici.

### Ce qui n'a pas pu être vérifié, et pourquoi

- **Le bilan de fin de match en production** : le worker en ligne joue un essai
  tout seul toutes les 60 s, ce qui rend le déroulement d'un match non
  reproductible depuis une sonde. Vérifié en local, où le code est celui de
  `main`.
- **Le son au-delà de l'ouverture du contexte** : il n'y a rien à entendre
  aujourd'hui, et c'est conforme. Mesuré : 0 `AudioContext` avant le premier
  geste, 1 après (`state: running`), et **0 oscillateur créé** — le moteur des
  tâches 21-22 est branché, les bruitages sont la partie 5 C, pas commencée.
  Aucun avertissement console.

### Le compte des contrôles

`npm run check`, le 14 septembre au soir, machine à **20,4 de charge** (onze
autres dépôts de la collection travaillaient en parallèle) :

- `typecheck` : 0 avertissement sur les quatre paquets ;
- `test` : **296 tests passés** — 146 moteur, **54 serveur** (53 plus celui du
  correctif ci-dessus), 96 client ;
- `build` : `dist/assets/index-DIekDTV5.js` 451,45 kB (144,16 kB gzip), CSS
  34,42 kB (8,21 kB gzip), polices en `.woff2` de 12 à 23 kB.

La fragilité connue s'est manifestée, exactement comme décrite plus haut : la
suite d'invariants a rendu ses **146 tests passés en 107 s**, puis le canal
entre le worker Vitest et son processus principal a expiré
(`Timeout calling "onTaskUpdate"`) et `npm run check` est sorti en 1. Rien n'a
été touché, et la commande n'a pas été relancée ; les trois autres parties ont
été passées séparément pour compléter le compte.

Une preuve de plus au passage sur le déploiement : le CSS construit ici porte
le hash `index-Bir7d7wd.css`, **le même qu'en production**. Le client en ligne
est donc bien celui de `main` ; seul le bundle JS diffère
(`index-DYC6rpyX.js` en ligne), puisque Vite y scelle `VITE_CHANNEL_URL`. Le
client est à jour, le salon ne l'est pas.

---

## Reprendre

1. **Avant tout le reste : redéployer le salon.** Rien de ce qui a été fait
   côté serveur depuis le 8 septembre n'est en ligne. `npm run deploy -w
   @mastommind/worker` (wrangler, identifiants Cloudflare de Tom). Puis
   reprendre la mesure ci-dessus : en phase `guessing`, `deadlineDurationMs`
   doit valoir `null`. Fait depuis ; et le 28 novembre, `api/socket` et
   Socket.IO ont été retirés : le seul chemin réseau est le canal natif — le
   Worker en production (`VITE_CHANNEL_URL` posée dans `vercel.json`), le
   serveur Node local sur `ws` en développement (`npm run dev`, Vite relaie
   `/ws` jusqu'au port 3003).
2. La suite du plan est la **partie 5 C, tâche 23** : les huit gestes
   signature, un par tâche, chacun avec son bruitage.
3. **Le trou du plan, à combler avant la tâche 23** — la tâche 23 écrit dans
   `packages/client/src/audio/bruitages.ts` et appelle un `jouerNotes` privé,
   mais aucune tâche ne crée ce fichier ni cette fonction. Ce qu'il faut
   ajouter au plan, en toutes lettres, est une **tâche 22 bis** :

   > **Tâche 22 bis : le carnet de bruitages (`bruitages.ts`)**
   > Fichier à créer : `packages/client/src/audio/bruitages.ts`, plus son test
   > `bruitages.test.ts`. Modèle :
   > `Tartotom/packages/client/src/audio/bruitages.ts`, déjà désigné comme
   > source par la section « Ce qui a été lu » du plan.
   > - Recopier tels quels l'interface `Note` (`hz`, `quand`, `duree`,
   >   `volume`, `forme?`) et la fonction privée `jouerNotes(notes)`, puis
   >   l'interface `Souffle` (`quand`, `duree`, `volume`, `de`, `vers`, `q?`)
   >   et `jouerSouffle(s)`. Les deux n'utilisent du moteur que `reveiller()`,
   >   `bus()` et `bruitBlanc(ctx)` — les trois sont déjà en place dans
   >   `audio/moteur.ts`, avec exactement ces signatures.
   > - Une seule adaptation : les imports de ce dépôt portent l'extension
   >   (`from './moteur.js'`), ceux de Tartotom non.
   > - Test : reprendre la maquette d'`AudioContext` de
   >   `Tartotom/…/bruitages.test.ts` (jsdom n'a pas de Web Audio) et vérifier
   >   deux règles, qui sont celles qui ont coûté cher ailleurs — aucun
   >   oscillateur créé tant qu'aucun geste n'a ouvert le contexte, et chaque
   >   bruitage branché sur `bus()` et non sur la destination du contexte.
   > - Aucun bruitage nommé n'est exporté ici : chacun arrive avec le geste qui
   >   l'emploie, dans sa propre tâche 23 à 31.

   Sans cette tâche, les tâches 23 à 31 ne sont pas exécutables telles
   qu'écrites.
4. Chaque geste demande aussi une vérification visuelle par capture Playwright,
   via une sonde à écrire dans `scripts/mesurer.mjs`. Ce n'est pas mécanique :
   cela suppose d'amener le jeu à l'état voulu (une table à deux joueurs) avant
   la capture. **La matière existe désormais** : l'automate de cette passe joue
   un match entier à deux contextes, solveur compris, et sert de base à la
   tâche 33 (`scripts/jouer.mjs`), qui reste à écrire — rien n'a été commité
   dans `scripts/` ce soir, et les cases 33 à 36 restent décochées.
5. Continuer tâche par tâche, avec `superpowers:executing-plans` : le test
   d'abord, un commit par tâche, `npm run check` toutes les cinq tâches, push à
   la fin.
6. L'arbre de travail est propre ; un seul commit local en avance sur
   `origin/main` (`8b0baf1`).
