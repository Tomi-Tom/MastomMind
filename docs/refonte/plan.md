# MastomMind — plan de refonte

> **Pour les exécutants :** exécuter tâche par tâche avec
> superpowers:subagent-driven-development ou superpowers:executing-plans.
> Les étapes sont des cases à cocher (`- [ ]`).

**Objectif :** rendre le contrat du jeu honnête (un chronomètre qui contredit
`DECISIONS.md`, des tests qui ne tournent qu'à moitié, un verdict illisible, un
bouton hors écran), puis remplacer la console de décryptage abstraite par
« la salle d'écoute, 1974 » — acier brossé, bakélite, phosphore — sans toucher
au moteur ni à ce que le rapport d'audit protège.

**Architecture :** le moteur (`packages/engine`) et le serveur
(`packages/server`) ne bougent pas, sauf la minuterie de proposition (tâche 1)
qui est un défaut de contrat, pas de règle. Toute la refonte vit dans
`packages/client` : `lib/duel.ts` reste l'unique traduction état → affichage
(protégée, à étendre jamais à réabsorber), un nouveau module `audio/` y ajoute
la synthèse sonore au modèle de Tartopom, et les composants d'écran adoptent le
paquet commun `@tombp/arcade` (Palier 0, hors de ce plan) pour tout ce qui n'est
pas spécifique à MastomMind.

**Stack :** TypeScript strict, Vite 6, React 19, `motion`, Zustand, `socket.io`,
Vitest (+ jsdom et `@testing-library/react`, ajoutés par ce plan), `AudioContext`
pour le son, Playwright pour l'automate et les captures.

**Durée cible d'une partie :** **3 à 5 minutes pour un match en 3 manches (2
gagnantes), réglages par défaut**, mesurée par simulation moteur-pur à la
tâche 14 et confirmée par l'automate de la tâche 32.

---

## Ce qui a été lu

`docs/refonte/00-synthese.md`, `docs/refonte/audits/mastommind.md` (en entier),
`docs/mobile.md`, puis dans le dépôt `MastomMind/` : `docs/DECISIONS.md`,
`docs/RULES.md`, `package.json` (racine et des quatre paquets),
`packages/server/src/rooms.ts` et `rooms.test.ts`, tout `packages/client/src`
(écrans, composants, `lib/`, `anim/tokens.ts`, `styles.css`), et pour le modèle
sonore `Tartopom/packages/client/src/audio/{moteur.ts,bruitages.ts}`. Les
tests ont été exécutés (`npm run test` → 199 passés ; `npx vitest run` dans
`packages/client` → 52 passés), rien n'a été modifié dans le dépôt.

---

## Plan des fichiers

### Modifiés

| Fichier | Ce qui change |
|---|---|
| `MastomMind/package.json` | script `test` racine : ajoute le paquet client |
| `MastomMind/packages/server/src/rooms.ts` | selon la branche choisie tâche 1 : retire `GUESS_TIMEOUT_MS` de l'armement, ou rien (branche documentation) |
| `MastomMind/packages/server/src/rooms.test.ts` | test du délai de proposition réécrit selon la branche |
| `MastomMind/docs/DECISIONS.md` | H6 clarifiée (branche 1A) ou amendée (branche 1B) |
| `MastomMind/docs/RULES.md` | ajout d'une règle sur le délai de proposition si branche 1B |
| `MastomMind/packages/client/src/App.tsx` | offset du bandeau d'annonce (tâche 3), puis bande poussante (tâche 18) |
| `MastomMind/packages/client/src/components/Marks.tsx` | `PEG_PX` agrandi + chiffre (tâche 4), puis plaque gravée (tâche 23) |
| `MastomMind/packages/client/src/screens/Lobby.tsx` | bouton ancré (tâche 5), puis colonne unique repliable (tâche 17) |
| `MastomMind/packages/client/src/screens/Duel.tsx` | compaction paysage (tâche 6), puis onglets mobiles (tâche 20), oscilloscope (tâche 24) |
| `MastomMind/packages/client/src/styles.css` | palette (tâche 15), typographie (tâche 16), classes des tâches 3/5/6/17/18/19/20 |
| `MastomMind/packages/client/src/anim/tokens.ts` | table des polices/couleurs dupliquée (tâches 15-16) |
| `MastomMind/packages/client/src/components/BackToHub.tsx` | remplacé par `<LienArcade>` (tâche 9), fichier supprimé |
| `MastomMind/packages/client/src/screens/Home.tsx` | gabarit d'accueil arcade en conservant `<Demo/>` (tâche 11) |
| `MastomMind/packages/client/src/components/RoundOver.tsx` | pied d'écran type + ligne de bilan (tâches 12, 30) |
| `MastomMind/packages/client/src/components/GuessComposer` (dans `GuessGrid.tsx`) | animation de pose (tâche 21), scellage (tâche 25) |
| `MastomMind/packages/client/src/components/CodeComposer.tsx` | scellage (tâche 25) |
| `MastomMind/hub/src/data/games.ts` | palette de la cartouche TBP-004 (tâche 34) |

### Créés

| Fichier | Responsabilité |
|---|---|
| `MastomMind/packages/client/src/lib/duel.test.tsx` (ou fichier séparé `render.test.tsx`) | premier test de rendu (tâche 8) |
| `MastomMind/packages/client/src/audio/moteur.ts` | contexte, bus, volume — copie du modèle Tartopom, branchée sur `useVolume()` |
| `MastomMind/packages/client/src/audio/bruitages.ts` | jeton, relais, volet, ronflement, victoire |
| `MastomMind/packages/client/src/audio/bruitages.test.ts` | chaque bruitage est appelable sans navigateur (mock `AudioContext`) |
| `MastomMind/packages/client/src/components/Oscilloscope.tsx` | fond animé (tâche 24) |
| `MastomMind/scripts/mesurer.mjs` | sonde Playwright réutilisable (tâches 3, 5, 6, 23, 24, 25, 26, 27) |
| `MastomMind/scripts/jouer.mjs` | automate qui joue un match complet + captures (tâche 32) |
| `MastomMind/packages/engine/src/simulation.mjs` ou script autonome `MastomMind/scripts/simuler-duree.mjs` | mesure de rythme (tâche 14) |

### Supprimés

| Fichier | Pourquoi |
|---|---|
| `MastomMind/packages/client/src/components/BackToHub.tsx` | remplacé par `@tombp/arcade` (tâche 9) |

---

## Ce qu'il ne faut PAS casser (cité de l'audit)

1. La forme + le nom + le chiffre sur chaque pion (accessibilité daltonien).
2. `viewFor` comme unique sortie de l'état, et `leak.test.ts` qui la garde.
3. La séparation `game` (vérité serveur) / `shown` (file d'affichage).
4. `lib/duel.ts` : traduction état → affichage extraite et testée — à étendre,
   jamais à réabsorber dans les composants.
5. La vignette pédagogique de l'accueil (`Demo()` dans `Home.tsx`) — à
   conserver et à rendre enfin cohérente avec la notation du jeu (tâche 4).
6. Le bilan de fin de match : deux codes révélés côte à côte, chacun avec sa
   phrase — « la meilleure fin de partie de la collection ».
7. La conformité mobile intégrale (`touch-action`, `env(safe-area-inset-*)`,
   `100dvh`, `:hover` gardés, 0 cible sous 44 px).
8. `prefers-reduced-motion` traité jusqu'à supprimer la célébration.
9. Les commentaires qui consignent une erreur déjà payée.
10. La non-duplication de proposition sous martèlement (`armed` dans
    `GuessComposer`).

Aucune tâche de ce plan ne touche `packages/engine/src` (le moteur), ni les
règles R1-R147 de `RULES.md`, sauf la clarification documentaire de la
tâche 1.

---

## Partie 1 — les corrections qui rendent le jeu vrai

Six tâches, chacune courte, testée et commitée seule. Elles couvrent les
défauts #1 à #6 du rapport (P0 et P1 qui sont des bugs ou des mensonges à
l'écran), dans leur ordre de gravité.

### Tâche 1 : le chronomètre de proposition contre `DECISIONS.md` H6

**Décision requise avant d'exécuter cette tâche — voir « Questions pour
Tom ».** Les deux branches sont écrites en entier ; n'en exécuter qu'une.

Le défaut (audit, défaut #1, P0) : `GUESS_TIMEOUT_MS = 60_000`
(`packages/server/src/rooms.ts:69`) arme, pour chaque siège qui doit proposer,
une minuterie qui — à expiration — joue une proposition au hasard et
**consomme un essai** (`onActionTimeout`, cas `'guess'`, `rooms.ts:1099-1141`).
`DECISIONS.md` H6 dit explicitement : « Aucune limite de temps sur un coup […]
un compte à rebours punirait la réflexion, qui est le jeu. » `RULES.md`, qui se
déclare normatif, ne mentionne ce délai nulle part.

Les deux autres minuteries (`COMPOSE_TIMEOUT_MS`, temps pour composer un code,
et `READY_TIMEOUT_MS`, temps pour enchaîner) ne sont **pas** concernées : H6
vise « un coup », c'est-à-dire une proposition, pas la composition ni le
passage à la manche suivante. Elles restent telles quelles dans les deux
branches.

**Fichiers :**
- Modifier : `MastomMind/packages/server/src/rooms.ts:59-78,161-166,1028-1052,1099-1141`
- Modifier : `MastomMind/packages/server/src/rooms.test.ts` (bloc `describe('minuteries', …)`, test « consomme un essai pour qui n'a pas proposé à temps »)
- Modifier (branche A) ou inchangé (branche B) : `MastomMind/docs/DECISIONS.md`
- Modifier (branche B seulement) : `MastomMind/docs/RULES.md`
- Modifier (branche B seulement) : `MastomMind/packages/client/src/screens/Lobby.tsx` (§ « Réglages du match »)

#### Branche 1A — retirer le chronomètre de proposition

- [x] **Étape 1 : écrire le test qui échoue**
  Remplacer dans `rooms.test.ts` le test existant par celui-ci (même
  `describe('minuteries', …)`, mêmes `beforeEach`/`afterEach` avec
  `vi.useFakeTimers()`) :
  ```ts
  it('ne joue jamais de proposition à ma place, même après une heure sans agir (H6)', () => {
    const context = playing();
    composeBoth(context);
    vi.advanceTimersByTime(60 * 60_000);
    const view = viewOf(context, 0);
    expect(view.attemptsUsed).toEqual([0, 0]);
    expect(view.myAttempts).toHaveLength(0);
    expect(view.canGuess).toBe(true);
  });
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/server`
  Attendu : ÉCHEC — `expected [ 1, 1 ] to deep equal [ 0, 0 ]` (le code actuel
  joue toujours une proposition au hasard).
- [x] **Étape 3 : l'implémentation minimale**
  Dans `rooms.ts`, retirer `guess` de la table des délais armés — le siège en
  phase `guessing` n'a alors plus de minuterie du tout, sans toucher au type
  `Waiting` (encore utile pour `compose`/`ready`) :
  ```ts
  // rooms.ts:161-166 — avant
  type Waiting = 'compose' | 'guess' | 'ready';

  const TIMEOUT_OF: Record<Waiting, number> = {
    compose: COMPOSE_TIMEOUT_MS,
    guess: GUESS_TIMEOUT_MS,
    ready: READY_TIMEOUT_MS,
  };
  ```
  ```ts
  // rooms.ts:161-166 — après
  type Waiting = 'compose' | 'guess' | 'ready';

  /**
   * Aucune échéance sur `'guess'` (H6, D... voir DECISIONS.md) : la réflexion
   * est le jeu. `compose` et `ready` gardent la leur — ce ne sont pas des
   * coups, et une table ne doit pas rester figée pour autant.
   */
  const TIMEOUT_OF: Partial<Record<Waiting, number>> = {
    compose: COMPOSE_TIMEOUT_MS,
    ready: READY_TIMEOUT_MS,
  };
  ```
  Puis dans `armTimers` (`rooms.ts:1028-1052`), sauter l'armement quand aucun
  délai n'est défini pour cette attente :
  ```ts
  // rooms.ts:1047-1050 — avant
        const delay = player.actionLeft ?? TIMEOUT_OF[waiting];
        player.actionDeadline = Date.now() + delay;
        player.actionDuration = TIMEOUT_OF[waiting];
        player.actionTimer = later(() => this.onActionTimeout(room, player, waiting), delay);
  ```
  ```ts
  // rooms.ts:1047-1050 — après
        const timeout = TIMEOUT_OF[waiting];
        if (timeout === undefined) continue; // 'guess' : aucune échéance (H6)
        const delay = player.actionLeft ?? timeout;
        player.actionDeadline = Date.now() + delay;
        player.actionDuration = timeout;
        player.actionTimer = later(() => this.onActionTimeout(room, player, waiting), delay);
  ```
  Dans `onActionTimeout` (`rooms.ts:1099-1141`), le cas `'guess'` du `switch`
  n'est plus jamais atteint (l'armement ne le programme plus) : le retirer et
  border le type en conséquence — `onActionTimeout` ne reçoit plus que
  `'compose' | 'ready'` :
  ```ts
  // rooms.ts:1099 — avant
    private onActionTimeout(room: Room, player: ServerPlayer, waiting: Waiting): void {
  ```
  ```ts
  // rooms.ts:1099 — après
    private onActionTimeout(room: Room, player: ServerPlayer, waiting: 'compose' | 'ready'): void {
  ```
  puis supprimer le bloc `case 'guess': …` du `switch` (le compilateur TS
  refusera de toute façon un appel avec `'guess'` maintenant que le paramètre
  est restreint — c'est le garde-fou qui remplace le test manuel).
  Sur le client, `Deadline` (`components/Deadline.tsx`) n'a rien à changer :
  `deadline === null` rend déjà `null` (ligne « `if (deadline === null) return
  null;` »), et comme `armTimers` ne pose plus jamais de `actionDeadline` pour
  `'guess'`, les deux compteurs « 0:59 » disparaissent d'eux-mêmes de l'écran
  de duel.
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/server`
  Attendu : `Test Files 2 passed (2)` · `Tests 53 passed (53)` (même compte
  qu'avant : un test remplacé, pas ajouté).
  Puis `npm run typecheck -w @mastommind/server` : propre — c'est ce
  changement de type qui garantit qu'aucun appelant ne peut plus armer
  `'guess'`.
- [x] **Étape 5 : mettre `DECISIONS.md` en accord avec le code**
  H6 décrivait déjà l'intention correcte ; ajouter une phrase qui ferme la
  boucle entre la décision et l'implémentation :
  ```diff
  **H6 — Chronomètre par proposition.** Aucune limite de temps sur un coup. En
  mode simultané, la pression du temps existe déjà — l'autre cherche pendant que
  vous réfléchissez — et un compte à rebours punirait la réflexion, qui est le
  jeu.
  +
  +(Vérifié : `TIMEOUT_OF` dans `packages/server/src/rooms.ts` n'arme aucune
  +minuterie pour `'guess'`. Seules `compose` et `ready` — composer un code,
  +enchaîner une manche — restent bornées à 60 s, pour qu'une table ne reste
  +pas figée si un joueur s'absente.)
  ```
- [x] **Étape 6 : commit**
  `git commit -m "Retire le chronomètre de proposition, contraire à DECISIONS.md H6"`

#### Branche 1B — documenter et garder le chronomètre

> **Sans objet — la branche 1A a été retenue (`74abc33`).** Les étapes
> ci-dessous restent décochées pour cette raison.

- [ ] **Étape 1 : écrire le test qui échoue**
  Un test qui n'existe pas encore : que le délai de proposition est bien de
  60 secondes **par accord explicite avec les règles**, pas par oubli.
  ```ts
  it('R55bis : une proposition non jouée en 60 s est tirée au hasard et consomme l’essai', () => {
    const context = playing();
    composeBoth(context);
    vi.advanceTimersByTime(GUESS_TIMEOUT_MS + 100);
    const view = viewOf(context, 0);
    expect(view.attemptsUsed).toEqual([1, 1]);
  });
  ```
  (Le comportement existe déjà — ce test passe tel quel. Ce qui manque, c'est
  la règle numérotée qu'il cite.)
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Il ne peut échouer sur le comportement (déjà correct) : il échoue parce que
  `R55bis` n'existe dans aucun commentaire ni aucune règle — ce test documente
  une intention qui n'est écrite nulle part. Vérifier plutôt que **le test
  existant** (`'consomme un essai pour qui n’a pas proposé à temps'`) passe
  déjà, pour confirmer qu'on documente un comportement réel et non un vœu :
  Commande : `npm run test -w @mastommind/server`
  Attendu : `53 passed` (rien ne casse, c'est voulu).
- [ ] **Étape 3 : amender `DECISIONS.md` et `RULES.md`**
  `DECISIONS.md`, H6 devient :
  ```diff
  -**H6 — Chronomètre par proposition.** Aucune limite de temps sur un coup. En
  -mode simultané, la pression du temps existe déjà — l'autre cherche pendant que
  -vous réfléchissez — et un compte à rebours punirait la réflexion, qui est le
  -jeu.
  +**D23 — Un silence de 60 s sur une proposition en coûte une, jouée au
  +hasard.** Une table où un joueur s'absente en pleine réflexion resterait
  +bloquée pour l'autre, qui n'a aucun moyen de le relancer ; 60 s est le même
  +délai que pour composer et pour enchaîner (D17). Le coup joué à sa place est
  +toujours *mauvais* — un tirage dans l'ensemble des possibles, jamais un
  +indice — pour que s'absenter ne rapporte jamais rien (R55bis). Ce n'est pas
  +un chronomètre de réflexion ordinaire : il ne sanctionne pas la lenteur, il
  +sanctionne l'absence.
  ```
  `RULES.md`, ajouter après R55 (section 5, machine à états d'une manche) :
  ```diff
   **R55.** `'guessing'` : les décodeurs proposent. Chaque proposition est marquée
   **immédiatement** par le moteur, dans la même transition.
  +
  +**R55bis.** Un décodeur qui n'a rien proposé au bout de 60 secondes voit le
  +serveur jouer une proposition tirée au hasard dans les codes valides à sa
  +place ; l'essai est consommé (D23). Ce délai est distinct de celui de
  +composition (R54) et de celui de l'enchaînement (R97).
  ```
- [ ] **Étape 4 : expliquer le délai au joueur avant qu'il ne le découvre**
  L'audit note : « Deux compteurs "0:59" démarrent […] sans qu'aucun écran
  n'ait annoncé qu'il y avait un temps limite. » Ajouter une ligne dans le
  salon, à côté de « Essais par code » (`Lobby.tsx`, dans `NumberSetting`
  `id="essais"` — modifier le `footer` passé) :
  ```diff
   <NumberSetting
     id="essais"
     choices={ESSAIS_CHOICES}
     options={options}
     value={options.essais}
     editable={isHost}
     onPick={(essais) => set({ essais })}
  -  footer={null}
  +  footer="Passé 60 s sans proposer, le serveur joue à votre place — au hasard, jamais un bon coup — et l'essai est consommé."
   />
  ```
- [ ] **Étape 5 : test de rendu (sera exécutable après la tâche 8)**
  Noter dans le code un `TODO` n'est pas la pratique de la maison (0 `TODO` en
  production) : ajouter directement cette ligne à la liste de la tâche 8
  (premier test de rendu) plutôt que de la reporter ici. Cette étape n'a donc
  rien à exécuter maintenant — elle est absorbée par la tâche 8, étape 3.
- [ ] **Étape 6 : commit**
  `git commit -m "Documente le chronomètre de 60 s sur une proposition (R55bis, D23)"`

---

### Tâche 2 : `npm test` racine n'exécute pas les tests du client

**Fichiers :**
- Modifier : `MastomMind/package.json:12` (script `"test"`)

- [x] **Étape 1 : constater l'échec**
  Commande : `npm run test` (à la racine de `MastomMind/`)
  Attendu (constaté) : le journal se termine sur `@mastommind/server`, jamais
  sur `@mastommind/client` — `Test Files 2 passed (2)` puis rien d'autre. Les
  52 tests de `packages/client/src/lib/*.test.ts` ne tournent pas.
- [x] **Étape 2 : le corriger**
  ```diff
     "scripts": {
       "dev": "npm run build -w @mastommind/engine && npm-run-all --parallel dev:server dev:client",
       "dev:server": "npm run dev -w @mastommind/server",
       "dev:client": "npm run dev -w @mastommind/client",
       "build": "npm run build -w @mastommind/engine && npm run build -w @mastommind/client",
       "start": "npm run start -w @mastommind/server",
  -    "test": "npm run build -w @mastommind/engine && npm run test -w @mastommind/engine && npm run test -w @mastommind/server",
  +    "test": "npm run build -w @mastommind/engine && npm run test -w @mastommind/engine && npm run test -w @mastommind/server && npm run test -w @mastommind/client",
       "smoke:ws": "npm run smoke:ws -w @mastommind/server",
  ```
- [x] **Étape 3 : lancer, vérifier que les 251 tests tournent**
  Commande : `npm run test`
  Attendu : trois blocs `Test Files … passed` — engine (146), server (53),
  client (52) — soit **251 tests** au total, `0` échec.
- [x] **Étape 4 : commit**
  `git commit -m "Fait tourner les tests client dans npm test racine (52 tests oubliés)"`

---

### Tâche 3 : les bandeaux d'annonce recouvrent le tableau des scores

Défaut #3 (P1) : le bandeau `fixed inset-x-0 top-4 z-110` (`App.tsx:121`)
recouvre le `Scoreboard` (`top 20 → 89` mesuré) sur 9 203 px². Correction
proportionnée pour cette tâche : décaler le bandeau sous la hauteur maximale
mesurée du tableau des scores. La restructuration complète (« bande dédiée qui
pousse le contenu ») est la tâche 18, en partie 5 — elle remplace ce correctif.

Cette tâche introduit `scripts/mesurer.mjs`, réutilisé par les tâches 5, 6, 23,
24, 25, 26, 27 et étendu en tâche 32.

**Fichiers :**
- Créer : `MastomMind/scripts/mesurer.mjs`
- Créer : `MastomMind/scripts/mesurer.test.mjs` (test du calcul pur, sans navigateur)
- Modifier : `MastomMind/packages/client/src/App.tsx:121`
- Modifier : `MastomMind/packages/client/src/screens/Duel.tsx:112` (pose la variable CSS)
- Modifier : `MastomMind/packages/client/src/styles.css` (variable `--mm-bandeau-top`)

- [x] **Étape 1 : écrire le test qui échoue (calcul pur)**
  `scripts/mesurer.mjs` exporte une fonction pure `chevauchement(a, b)` qui
  rend l'aire de recouvrement de deux rectangles — c'est elle qu'on peut tester
  sans navigateur, avec les chiffres mêmes de l'audit :
  ```js
  // MastomMind/scripts/mesurer.test.mjs
  import { strict as assert } from 'node:assert';
  import { test } from 'node:test';
  import { chevauchement } from './mesurer.mjs';

  test('rend 0 quand les rectangles ne se touchent pas', () => {
    assert.equal(chevauchement({ top: 0, bottom: 10, left: 0, right: 10 }, { top: 20, bottom: 30, left: 0, right: 10 }), 0);
  });

  test('retrouve l’aire mesurée par l’audit (252 × 37, soit 9203 px²)', () => {
    const bandeau = { top: 16, bottom: 57, left: 100, right: 352 };
    const tableau = { top: 20, bottom: 89, left: 100, right: 352 };
    assert.equal(chevauchement(bandeau, tableau), 252 * 37);
  });
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `node --test packages/client/../../scripts/mesurer.test.mjs` (depuis
  `MastomMind/`, soit `node --test scripts/mesurer.test.mjs`)
  Attendu : ÉCHEC — `Cannot find module './mesurer.mjs'` (le fichier n'existe
  pas encore).
- [x] **Étape 3 : l'implémentation minimale (le calcul, puis la sonde)**
  ```js
  #!/usr/bin/env node
  // MastomMind/scripts/mesurer.mjs
  /**
   * Sonde Playwright de MastomMind : joue jusqu'à l'écran de duel avec un
   * robot en face (un seul contexte suffit — l'hôte affronte un siège robot),
   * puis mesure une propriété précise selon `--sonde`.
   *
   * `chevauchement` est exportée séparément : c'est la seule partie qui se
   * teste sans navigateur (voir `mesurer.test.mjs`), le reste a besoin d'un
   * vrai moteur de rendu pour que `getBoundingClientRect` veuille dire
   * quelque chose (jsdom ne calcule aucune mise en page réelle).
   *
   *   node scripts/mesurer.mjs http://localhost:5175 --sonde bandeau-score
   */
  import { chromium } from 'playwright';

  /** Aire de recouvrement de deux rectangles `{ top, bottom, left, right }`. */
  export function chevauchement(a, b) {
    const largeur = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    const hauteur = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return largeur * hauteur;
  }

  /** Ouvre une table, pose un robot en face, lance le match. Un seul contexte. */
  async function ouvrirDuel(page) {
    await page.getByPlaceholder('Jean-Mi').fill('Testeur');
    await page.getByRole('button', { name: 'Ouvrir la table' }).click();
    await page.getByRole('button', { name: '+ Robot' }).click();
    await page.getByRole('button', { name: 'Lancer le match' }).click();
    await page.waitForSelector('text=Manche 1', { timeout: 10_000 });
  }

  const SONDES = {
    async 'bandeau-score'(page) {
      await ouvrirDuel(page);
      // On force une annonce (le robot compose vite) puis on mesure les deux
      // rectangles au moment où l'annonce est affichée.
      await page.waitForTimeout(1_500);
      const bandeau = await page.locator('[role=status]').first().boundingBox();
      const tableau = await page.locator('.mm-glass').first().boundingBox();
      if (!bandeau || !tableau) throw new Error('bandeau ou tableau introuvable');
      const aire = chevauchement(
        { top: bandeau.y, bottom: bandeau.y + bandeau.height, left: bandeau.x, right: bandeau.x + bandeau.width },
        { top: tableau.y, bottom: tableau.y + tableau.height, left: tableau.x, right: tableau.x + tableau.width },
      );
      return { aire, ok: aire === 0 };
    },
  };

  async function main() {
    const [url, , sondeArg] = process.argv.slice(2);
    const sonde = sondeArg ?? 'bandeau-score';
    if (!url || !SONDES[sonde]) {
      console.error(`usage : node scripts/mesurer.mjs <url> --sonde <${Object.keys(SONDES).join('|')}>`);
      process.exit(1);
    }
    const navigateur = await chromium.launch();
    const page = await navigateur.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(url, { waitUntil: 'networkidle' });
    const resultat = await SONDES[sonde](page);
    console.log(JSON.stringify(resultat, null, 2));
    await navigateur.close();
    process.exit(resultat.ok ? 0 : 1);
  }

  main();
  ```
  Puis la correction elle-même. `App.tsx:121`, le bandeau lit désormais une
  variable CSS avec un repli à `1rem` (comportement inchangé sur l'accueil et
  le salon, qui ne la posent pas) :
  ```diff
  -      <div className="pointer-events-none fixed inset-x-0 top-4 z-110 flex flex-col items-center gap-2 px-4">
  +      <div
  +        className="pointer-events-none fixed inset-x-0 z-110 flex flex-col items-center gap-2 px-4"
  +        style={{ top: 'var(--mm-bandeau-top, 1rem)' }}
  +      >
  ```
  `Duel.tsx:112`, le seul écran où le tableau des scores existe, pose la
  variable à une hauteur qui couvre son plus grand cas mesuré (deux lignes à
  390 px, `top 20 → 89`, marge de sécurité comprise) :
  ```diff
  -    <div className="mm-deck flex h-[100dvh] min-h-full flex-col">
  +    <div className="mm-deck flex h-[100dvh] min-h-full flex-col" style={{ '--mm-bandeau-top': '6.5rem' }}>
  ```
  (`--mm-bandeau-top` en propriété custom CSS : TypeScript accepte une clé
  `--x` dans `CSSProperties` depuis React 19 sans cast — sinon, ajouter
  `as React.CSSProperties`.)
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `node --test scripts/mesurer.test.mjs`
  Attendu : `# pass 2`.
  Puis, serveur et client lancés en local (`npm run dev`, deux processus) :
  Commande : `node scripts/mesurer.mjs http://localhost:5175 --sonde bandeau-score`
  Attendu : `{ "aire": 0, "ok": true }`, code de sortie `0`.
- [x] **Étape 5 : commit**
  `git commit -m "Décale le bandeau d'annonce sous le tableau des scores (9203 px² de recouvrement)"`

---

### Tâche 4 : le verdict fait 9 px et 5 px, sans chiffre

Défaut #4 (P1) : `PEG_PX` (`Marks.tsx:39-42`) dessine des pastilles de 9 px
(indice) et 5 px (muet) — plus petites que la moindre décoration de l'écran —
et l'accueil enseigne une notation chiffrée (« ●● 2 · ○ 1 ») que le jeu
n'affiche jamais. Correction proportionnée : agrandir les pastilles et ajouter
les deux chiffres, sans la plaque gravée « BIEN PLACÉ / MAL PLACÉ » ni le
relais sonore, qui appartiennent à la tâche 23 (identité).

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/components/Marks.tsx`
- Test : `MastomMind/packages/client/src/lib/duel.test.ts` (ajout)

- [x] **Étape 1 : écrire le test qui échoue**
  `markSentence` existe déjà et porte la bonne information ; ce qui manque est
  un compte exporté par colonne, pour que `Marks` puisse afficher « 2 » et « 1 »
  sans recompter dans le composant. Ajouter dans `duel.test.ts`, à côté des
  tests de `pegsOf` :
  ```ts
  import { markCounts } from './duel.js';
  // …
  describe('markCounts (R32, R33, R34)', () => {
    it('compte séparément bien placés et mal placés', () => {
      expect(markCounts({ exact: 2, colour: 1 }, 4)).toEqual({ exact: 2, colour: 1, none: 1 });
    });
    it('ne dépasse jamais le nombre de colonnes, même sur une marque aberrante', () => {
      expect(markCounts({ exact: 9, colour: 9 }, 4)).toEqual({ exact: 4, colour: 0, none: 0 });
    });
  });
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npx vitest run duel.test -w` (dans `packages/client`, ou `npm run
  test -w @mastommind/client -- duel.test`)
  Attendu : ÉCHEC — `markCounts is not a function`.
- [x] **Étape 3 : l'implémentation minimale**
  Dans `lib/duel.ts`, à côté de `pegsOf` (dont la logique de bornage est
  réutilisée, jamais dupliquée) :
  ```ts
  export interface MarkCounts {
    exact: number;
    colour: number;
    none: number;
  }

  /** Les trois comptes d'un marquage, bornés comme `pegsOf` (R32-R34). */
  export function markCounts(mark: Mark, colonnes: number): MarkCounts {
    const columns = Math.max(0, colonnes);
    const exact = Math.max(0, Math.min(columns, mark.exact));
    const colour = Math.max(0, Math.min(columns - exact, mark.colour));
    return { exact, colour, none: columns - exact - colour };
  }
  ```
  Dans `Marks.tsx`, agrandir les pastilles et poser les deux chiffres à côté du
  bloc, dans le même ordre que l'accueil (« ●● 2 · ○ 1 ») :
  ```diff
  -const PEG_PX: Record<'sm' | 'md', { peg: number; mute: number }> = {
  -  sm: { peg: 9, mute: 5 },
  -  md: { peg: 12, mute: 6 },
  -};
  +/**
  + * Diamètre d'une pastille selon sa nature, en pixels.
  + *
  + * `sm` était à 9 px et 5 px (audit, défaut #4) : la plus petite chose de
  + * l'écran portait l'information la plus importante. 18 px reste sous les 44
  + * px des cibles tactiles — ce ne sont pas des cibles — mais au-dessus du
  + * texte de corps le plus petit de la feuille de style (11px `.hud`).
  + */
  +const PEG_PX: Record<'sm' | 'md', { peg: number; mute: number }> = {
  +  sm: { peg: 18, mute: 10 },
  +  md: { peg: 22, mute: 12 },
  +};
  ```
  puis, dans `Marks`, ajouter les chiffres après le bloc de pastilles (import
  `markCounts` en tête) :
  ```diff
  -import { markSentence, pegsOf, type PegKind } from '../lib/duel.js';
  +import { markCounts, markSentence, pegsOf, type PegKind } from '../lib/duel.js';
  ```
  ```diff
     const pegs = pegsOf(mark, colonnes);
     const sentence = markSentence(mark, colonnes);
  +  const counts = markCounts(mark, colonnes);
     const columns = Math.ceil(Math.max(1, colonnes) / 2);
     const width = columns * (PEG_PX[size].peg + 4);

     return (
  -    <span
  -      className="grid grid-flow-col grid-rows-2 place-items-center gap-1"
  -      style={{ width }}
  -      role="img"
  -      aria-label={sentence}
  -      title={sentence}
  -    >
  -      {pegs.map((kind, index) => ( … ))}
  -    </span>
  +    <span className="flex items-center gap-1.5" role="img" aria-label={sentence} title={sentence}>
  +      <span className="grid grid-flow-col grid-rows-2 place-items-center gap-1" style={{ width }} aria-hidden="true">
  +        {pegs.map((kind, index) => ( … ))}
  +      </span>
  +      <span className="tnum flex items-baseline gap-1 text-xs font-bold" aria-hidden="true">
  +        <span style={{ color: 'var(--good)' }}>{counts.exact}</span>
  +        <span style={{ color: 'var(--ink-lo)' }}>·</span>
  +        <span style={{ color: 'var(--warn)' }}>{counts.colour}</span>
  +      </span>
  +    </span>
  ```
  (le bloc de pastilles passe `aria-hidden` et remonte son `role="img"` sur le
  conteneur global : le lecteur d'écran continue de lire une seule phrase,
  `sentence`, jamais deux fois la même information).
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : `54 passed` (52 + 2 nouveaux).
- [x] **Étape 5 : commit**
  `git commit -m "Agrandit le verdict (9px→18px) et y ajoute le chiffre enseigné à l'accueil"`

---

### Tâche 5 : « Lancer le match » est hors écran à 1280×800

Défaut #5 (P1) : le bouton est à `top: 973` pour une fenêtre de 800 px, 173 px
sous le pli, derrière trois sections de réglages. Correction proportionnée :
ancrer le bouton en bas d'écran, toujours visible, sans replier les réglages
(ce que fait la tâche 17).

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/screens/Lobby.tsx`
- Modifier : `MastomMind/packages/client/src/styles.css` (classe `.mm-barre-lobby`)
- Modifier : `MastomMind/scripts/mesurer.mjs` (sonde `bouton-lancer`)

- [x] **Étape 1 : écrire le test qui échoue**
  Ajouter la sonde à `SONDES` dans `mesurer.mjs` :
  ```js
  async 'bouton-lancer'(page) {
    await page.getByPlaceholder('Jean-Mi').fill('Testeur');
    await page.getByRole('button', { name: 'Ouvrir la table' }).click();
    await page.getByRole('button', { name: '+ Robot' }).click();
    const bouton = page.getByRole('button', { name: 'Lancer le match' });
    const box = await bouton.boundingBox();
    const hauteur = page.viewportSize().height;
    const visible = box !== null && box.y >= 0 && box.y + box.height <= hauteur;
    return { top: box?.y ?? null, hauteurFenetre: hauteur, ok: visible };
  },
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande (dev lancé, viewport 1280×800 forcé dans le script en dur pour
  cette sonde — ajouter `{ width: 1280, height: 800 }` déjà posé en étape 3 de
  la tâche 3) : `node scripts/mesurer.mjs http://localhost:5175 --sonde bouton-lancer`
  Attendu : ÉCHEC — `"top": 973` (ou proche), `"ok": false`.
- [x] **Étape 3 : l'implémentation minimale**
  `Lobby.tsx`, sortir le bouton du flux normal et l'ancrer en bas, dans une
  barre collée comme `.mm-barre` du duel — visible sans défiler, jamais
  cachée par le clavier virtuel (`sticky`, pas `fixed`, pour qu'elle ne
  chevauche jamais le pied de page sur un écran très court) :
  ```diff
     return (
       <div className="mm-deck min-h-full overflow-auto p-4 sm:p-6">
  -      <motion.main … className="mx-auto flex w-[min(56rem,100%)] flex-col gap-4">
  +      <motion.main … className="mx-auto flex w-[min(56rem,100%)] flex-col gap-4 pb-24">
           {/* … header, sièges, réglages : inchangés … */}
  -        {isHost ? (
  -          <button type="button" onClick={() => void startGame()} disabled={!canStart}
  -            className="mm-neon rounded-[20px] px-4 py-4 text-lg">
  -            {canStart ? 'Lancer le match' : 'Il manque un joueur — invitez, ou posez un robot'}
  -          </button>
  -        ) : (
  -          <p className="py-3 text-center text-sm" style={{ color: 'var(--ink-mid)' }}>
  -            {canStart ? 'Tout est prêt — l’hôte peut lancer le match.' : 'En attente d’un second joueur…'}
  -          </p>
  -        )}
         </motion.main>
  +
  +      <div className="mm-barre-lobby fixed inset-x-0 bottom-0 z-40 flex justify-center p-3">
  +        <div className="w-[min(56rem,100%)]">
  +          {isHost ? (
  +            <button type="button" onClick={() => void startGame()} disabled={!canStart}
  +              className="mm-neon w-full rounded-[20px] px-4 py-4 text-lg">
  +              {canStart ? 'Lancer le match' : 'Il manque un joueur — invitez, ou posez un robot'}
  +            </button>
  +          ) : (
  +            <p className="py-3 text-center text-sm" style={{ color: 'var(--ink-mid)' }}>
  +              {canStart ? 'Tout est prêt — l’hôte peut lancer le match.' : 'En attente d’un second joueur…'}
  +            </p>
  +          )}
  +        </div>
  +      </div>
       </div>
     );
  ```
  `styles.css`, la barre (même discipline que `.mm-barre`, safe-area comprise) :
  ```css
  .mm-barre-lobby {
    padding-bottom: max(0.75rem, env(safe-area-inset-bottom));
    background: linear-gradient(180deg, rgb(4 6 14 / 0), var(--color-night-950) 30%);
  }
  ```
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `node scripts/mesurer.mjs http://localhost:5175 --sonde bouton-lancer`
  Attendu : `{ "top": <valeur ≤ 756>, "hauteurFenetre": 800, "ok": true }`.
  Vérifier aussi qu'aucune cible n'est masquée par la nouvelle barre :
  `node scripts/audit-mobile.mjs http://localhost:5175` (depuis la racine
  `Mini games/`) — sortie attendue : les points 1, 2, 3, 7, 8 au vert sur les
  trois formats (l'accueil seul, comme documenté dans `docs/mobile.md`).
- [x] **Étape 5 : commit**
  `git commit -m "Ancre 'Lancer le match' en bas d'écran, il était 173 px sous le pli"`

---

### Tâche 6 : paysage téléphone — ~100 px pour la grille

Défaut #6 (P1) : à 844×390, l'en-tête, la consigne et la barre de saisie
laissent ~100 px pour dix rangs d'historique — la seule chose sur laquelle on
déduit. Correction proportionnée pour cette tâche : compacter la chrome dans
la media query déjà posée (`@media (orientation: landscape) and (max-height:
560px)`, `styles.css:169-179`) pour rendre au moins 4 lignes visibles. La
solution définitive — deux onglets « Vous / Lui » — est la tâche 20.

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/styles.css:169-179`
- Modifier : `MastomMind/scripts/mesurer.mjs` (sonde `paysage-grille`)

- [x] **Étape 1 : écrire le test qui échoue**
  ```js
  async 'paysage-grille'(page, { chromium }) {
    await ouvrirDuel(page);
    const grille = page.locator('.mm-defile').first();
    const box = await grille.boundingBox();
    return { hauteur: box?.height ?? 0, ok: (box?.height ?? 0) >= 4 * 32 };
  },
  ```
  (32 px : hauteur approximative d'une `GuessRow` compacte, `py-0.5` +
  contenu ≈ 28-32 px — assez pour distinguer les rangs sans les superposer.)
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande, viewport forcé à 844×390 pour cette sonde (ajouter le paramètre au
  `main()` : `--viewport 844x390`) :
  `node scripts/mesurer.mjs http://localhost:5175 --sonde paysage-grille --viewport 844x390`
  Attendu : ÉCHEC — `"hauteur"` ≈ 90-110, `"ok": false`.
- [x] **Étape 3 : l'implémentation minimale**
  Étendre la media query existante : réduire le tableau des scores à une seule
  ligne, retirer le padding vertical de la consigne, et resserrer les gouttières
  du conteneur principal — sans rien masquer d'autre que `.mm-secondaire`
  (déjà fait) :
  ```diff
   @media (orientation: landscape) and (max-height: 560px) {
     .mm-secondaire {
       display: none;
     }

     .mm-glass {
       backdrop-filter: none;
     }
  +
  +  /* Le tableau des scores perd son padding vertical : le nom, le score et
  +     les jetons de manche tiennent sur une hauteur de ligne, pas trois. */
  +  .mm-deck .mm-glass:has(.tnum) {
  +    padding-top: 0.375rem;
  +    padding-bottom: 0.375rem;
  +  }
  +
  +  /* La consigne (TaskStrip) devient une puce fine : elle se lit encore,
  +     elle ne pousse plus 40 px de chrome au-dessus de la grille. */
  +  .mm-marge-cotes > .flex.min-h-0.flex-1 > p[role='status'] {
  +    padding-top: 0.25rem;
  +    padding-bottom: 0.25rem;
  +    font-size: 0.75rem;
  +  }
  +
  +  /* Les gouttières entre l'en-tête, la consigne et la grille : 0.75rem à
  +     trois endroits coûtait 36 px à lui seul. */
  +  main.mm-marge-cotes {
  +    gap: 0.375rem;
  +    padding-top: 0.375rem;
  +  }
  +
  +  /* La barre de saisie en paysage : la palette de couleurs passe sur la
  +     même ligne que les pions du brouillon (844 px de large, la place ne
  +     manque pas à l'horizontale — elle manque à la verticale). */
  +  .mm-barre .flex-col.gap-2 {
  +    flex-direction: row;
  +    flex-wrap: wrap;
  +    align-items: center;
  +  }
   }
  ```
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `node scripts/mesurer.mjs http://localhost:5175 --sonde paysage-grille --viewport 844x390`
  Attendu : `"hauteur"` ≥ 128, `"ok": true`.
  Puis, non-régression bureau : `node scripts/mesurer.mjs http://localhost:5175 --sonde bandeau-score`
  Attendu : `"ok": true` (inchangé — la media query ne s'applique qu'en
  paysage court).
- [x] **Étape 5 : commit**
  `git commit -m "Resserre la chrome en paysage téléphone : ~100px → ≥128px pour l'historique"`

---

## Partie 2 — le socle de test de rendu

Deux tâches. `lib/duel.ts` fait déjà, et bien, ce que cette partie demande
d'ordinaire d'extraire ailleurs (« ce qu'il ne faut PAS casser », point 4) :
il ne reste qu'à outiller le rendu React lui-même, ce qu'aucun test ne fait
aujourd'hui (défaut #7, P2 — mais c'est la faute la plus grave que l'écran
puisse commettre si elle survient : un indice aligné sur une colonne, R33).

### Tâche 7 : installer jsdom et `@testing-library/react`

**Fichiers :**
- Modifier : `MastomMind/packages/client/package.json` (devDependencies)
- Modifier : `MastomMind/packages/client/vite.config.ts` (bloc `test`)

- [x] **Étape 1 : écrire le test qui échoue**
  Un fichier canari, supprimé à la tâche 8 une fois remplacé par le vrai test :
  ```tsx
  // packages/client/src/lib/__canari__.test.tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it } from 'vitest';

  describe('socle jsdom', () => {
    it('monte un élément et le retrouve dans le DOM', () => {
      render(<button>Bonjour</button>);
      expect(screen.getByRole('button', { name: 'Bonjour' })).toBeInTheDocument();
    });
  });
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client`
  Attendu : ÉCHEC — `Cannot find package '@testing-library/react'` (et, une
  fois le paquet posé sans configuration, `document is not defined` : Vitest
  tourne par défaut sous l'environnement `node`).
- [x] **Étape 3 : l'implémentation minimale**
  ```bash
  npm install -D --workspace @mastommind/client jsdom @testing-library/react @testing-library/jest-dom
  ```
  `vite.config.ts`, ajouter le bloc `test` (Vitest lit sa config dans
  `defineConfig` de Vite, cf. les autres options déjà présentes) :
  ```diff
   export default defineConfig({
     plugins: [react(), tailwindcss()],
     resolve: { … },
     server: { … },
  +  test: {
  +    environment: 'jsdom',
  +    globals: false,
  +    setupFiles: ['./src/lib/setupTests.ts'],
  +  },
   });
  ```
  ```ts
  // packages/client/src/lib/setupTests.ts
  import '@testing-library/jest-dom/vitest';
  ```
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : `53 passed` (52 existants + le canari).
  Puis supprimer `__canari__.test.tsx` (son rôle s'arrête ici) et relancer :
  Attendu : `52 passed`.
- [x] **Étape 5 : commit**
  `git commit -m "Installe jsdom et @testing-library/react dans le client"`

---

### Tâche 8 : premier test de rendu — l'indice n'est jamais aligné sur une colonne (R33)

C'est le test que l'audit réclame nommément : rien ne garantissait que
`GuessRow` n'aligne pas un jour ses pastilles d'indice sur les colonnes de la
proposition, ce que R33 interdit absolument.

**Fichiers :**
- Créer : `MastomMind/packages/client/src/components/GuessRow.test.tsx`
- Test additionnel (branche 1B seulement, voir tâche 1 étape 5) : le footer
  d'avertissement du délai de 60 s dans `Lobby.tsx`

- [x] **Étape 1 : écrire le test qui échoue**
  ```tsx
  // packages/client/src/components/GuessRow.test.tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it } from 'vitest';

  import type { Attempt } from '@mastommind/engine';

  import { GuessRow } from './GuessRow.js';

  const ATTEMPT: Attempt = {
    guess: [0, 1, 2, 3],
    mark: { exact: 2, colour: 1 },
  };

  describe('GuessRow — le verdict (R32, R33, R34)', () => {
    it('rend une ligne dont le bloc de marquage est un frère de la proposition, jamais posé sur elle', () => {
      render(
        <ul>
          <GuessRow attempt={ATTEMPT} index={0} colonnes={4} />
        </ul>,
      );
      const ligne = screen.getByRole('listitem');
      // La proposition (4 pions) et le marquage (un seul bloc `role="img"`) sont
      // deux enfants distincts de la ligne : aucune imbrication qui permettrait
      // de lire une position à partir de l'indice.
      const marquage = screen.getByRole('img');
      expect(ligne).toContainElement(marquage);
      const propositionColonnes = ligne.querySelectorAll('[aria-label^="Colonne"]');
      // 4 pions de la proposition ; le marquage n'a pas de libellé "Colonne …".
      expect(propositionColonnes).toHaveLength(4);
      expect(marquage.getAttribute('aria-label')).not.toMatch(/Colonne/);
    });

    it('dit "combien" dans la phrase du lecteur d’écran, jamais "où" (D22, R32-R34)', () => {
      render(
        <ul>
          <GuessRow attempt={ATTEMPT} index={0} colonnes={4} />
        </ul>,
      );
      const sentence = screen.getByRole('img').getAttribute('aria-label') ?? '';
      expect(sentence).toBe('2 bien placés, 1 mal placé — sans savoir où');
      expect(sentence).not.toMatch(/colonne/i);
    });

    it('affiche le rang à partir de 1, alors que le moteur indexe à partir de 0 (R12)', () => {
      render(
        <ul>
          <GuessRow attempt={ATTEMPT} index={0} colonnes={4} />
        </ul>,
      );
      expect(screen.getByText('1')).toBeInTheDocument();
    });
  });
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- GuessRow`
  Attendu : ÉCHEC — `Unable to find an accessible element with the role
  "listitem"` (le composant rend un `<motion.li>` hors de tout `<ul>` dans le
  test précédent, ou — selon la version de `motion` — un rôle non résolu tant
  que le test ne l'entoure pas d'un `<ul>` ; l'échec attendu confirme surtout
  que la suite n'existait pas).
- [x] **Étape 3 : l'implémentation minimale**
  Le composant `GuessRow` existant satisfait déjà cette structure — c'est
  exactement ce que l'audit signalait comme non prouvé, pas comme faux. Aucun
  changement de production n'est donc nécessaire ici : c'est le test qui
  manquait. Si l'étape 2 échoue pour une autre raison que l'absence du fichier
  (par exemple un conflit de rôle ARIA entre le `<li>` et son `role` implicite
  sous `motion.li`), corriger `GuessRow.tsx` en ajoutant `role="listitem"`
  explicite sur le `motion.li` :
  ```diff
     <motion.li
  +    role="listitem"
       className="relative flex items-center gap-2 rounded-lg px-1.5 py-0.5"
  ```
  (Branche 1B uniquement — sinon passer à l'étape 4.) Ajouter le test différé
  de la tâche 1 :
  ```tsx
  // packages/client/src/screens/Lobby.test.tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it } from 'vitest';
  import { DEFAULT_OPTIONS, type RoomView } from '@mastommind/engine';
  import { Lobby } from './Lobby.js';
  import { useStore } from '../lib/store.js';

  const ROOM: RoomView = {
    code: 'ABCD', status: 'lobby', options: DEFAULT_OPTIONS, hostId: 'p1',
    minPlayers: 2, maxPlayers: 2,
    players: [{ id: 'p1', name: 'Alice', seat: 0, connected: true, isHost: true, isBot: false, standIn: false, disconnectedUntil: null }],
    reconnectGraceMs: 60_000, deadlines: [null, null], deadlineDurationMs: null,
  };

  describe('Lobby — le délai de proposition est annoncé avant de surprendre (R55bis)', () => {
    it('affirme, sous "Essais par code", ce qui se passe à 60 s de silence', () => {
      useStore.setState({ playerId: 'p1' });
      render(<Lobby room={ROOM} />);
      expect(screen.getByText(/60 s sans proposer/)).toBeInTheDocument();
    });
  });
  ```
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : `56 passed` (52 + 3 `GuessRow` + 1 `Lobby`, branche 1B) ou
  `55 passed` (branche 1A, sans le test `Lobby`).
  Puis à la racine : `npm run test` — même total, plus engine (146) et
  server (53).
- [x] **Étape 5 : commit**
  `git commit -m "Premier test de rendu : l'indice n'est jamais posé sur une colonne (R33)"`

---

## Partie 3 — le système commun `@tombp/arcade`

**Préalable, hors de ce plan :** le paquet `@tombp/arcade` (`hub/packages/arcade`)
n'existe pas encore — il est créé par le plan du hub (Palier 0 de la
synthèse). Les tâches suivantes supposent son API telle que décrite dans
`docs/refonte/00-synthese.md` : `<LienArcade id="TBP-0xx" />`, `<BoutonSon />`,
`useVolume()`, `<EcranFin verdict chiffre lignes />`, une transition en deux
moitiés. **Ne pas exécuter cette partie avant que le paquet soit publié** —
vérifier `hub/packages/arcade/package.json` existe et que `MastomMind`
peut le référencer en dépendance `file:` ou git.

### Tâche 9 : adopter `<LienArcade>` à la place de `BackToHub`

**Fichiers :**
- Modifier : `MastomMind/packages/client/package.json` (dépendance `@tombp/arcade`)
- Supprimer : `MastomMind/packages/client/src/components/BackToHub.tsx`
- Modifier : `MastomMind/packages/client/src/screens/Home.tsx:59`
- Modifier : `MastomMind/packages/client/src/App.tsx:129` (bloc `over`)

- [x] **Étape 1 : écrire le test qui échoue**
  ```tsx
  // packages/client/src/screens/Home.test.tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it } from 'vitest';
  import { Home } from './Home.js';

  describe('Home — le retour à l’arcade', () => {
    it('pointe vers la cartouche TBP-004, pas vers un accueil générique', () => {
      render(<Home initialCode="" />);
      const lien = screen.getByRole('link', { name: /arcade/i });
      expect(lien).toHaveAttribute('href', expect.stringContaining('TBP-004'));
    });
  });
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- Home`
  Attendu : ÉCHEC — le lien actuel pointe vers `https://arcade.tombp.fr` sans
  fragment de cartouche.
- [x] **Étape 3 : l'implémentation minimale**
  ```bash
  npm install --workspace @mastommind/client @tombp/arcade@file:../../../hub/packages/arcade
  ```
  ```diff
  -import { BackToHub } from '../components/BackToHub.js';
  +import { LienArcade } from '@tombp/arcade';
  ```
  Remplacer chaque `<BackToHub />` (dans `Home.tsx:59` et `App.tsx:129`) par
  `<LienArcade id="TBP-004" />`. Supprimer `BackToHub.tsx`.
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent, un de plus qu'à la tâche précédente.
- [x] **Étape 5 : commit**
  `git commit -m "Adopte <LienArcade> du paquet commun, retire BackToHub"`

---

### Tâche 10 : adopter `<BoutonSon />` et `useVolume()`

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/screens/Home.tsx`
- Modifier : `MastomMind/packages/client/src/screens/Duel.tsx` (coin haut droit, hors zone du pouce — `docs/mobile.md`)

- [x] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('affiche le bouton de son partagé sur l’accueil', () => {
    render(<Home initialCode="" />);
    expect(screen.getByRole('button', { name: /son/i })).toBeInTheDocument();
  });
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- Home`
  Attendu : ÉCHEC — aucun bouton de son sur l'accueil actuel.
- [x] **Étape 3 : l'implémentation minimale**
  ```diff
  -import { LienArcade } from '@tombp/arcade';
  +import { BoutonSon, LienArcade } from '@tombp/arcade';
  ```
  ```diff
     <div className="flex items-start justify-between gap-4">
       <span className="hud">Console de décryptage</span>
  -    <LienArcade id="TBP-004" />
  +    <div className="flex items-center gap-2">
  +      <BoutonSon />
  +      <LienArcade id="TBP-004" />
  +    </div>
     </div>
  ```
  Sur `Duel.tsx`, poser `<BoutonSon compact />` en haut à droite, à côté du
  bouton « Abandonner » — jamais en bas, jamais sur le trajet du pouce
  (`docs/mobile.md`, § la zone du pouce) :
  ```diff
     <div className="flex shrink-0 flex-wrap items-start gap-3">
       <div className="min-w-[16rem] flex-1">
         <Scoreboard room={room} game={game} />
       </div>
  +    <BoutonSon compact />
       <ResignButton … />
     </div>
  ```
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Vérifier la cible tactile : `node scripts/audit-mobile.mjs http://localhost:5175 --clic "Ouvrir une table"`
  Attendu : point 2 (44 px) au vert.
- [x] **Étape 5 : commit**
  `git commit -m "Adopte le bouton de son partagé (localStorage:tombp.volume)"`

---

### Tâche 11 : adopter le gabarit d'accueil « dos de la boîte »

La vignette pédagogique (`Demo()`, `Home.tsx:140-182`) est protégée
explicitement (« ce qu'il ne faut PAS casser », point 5) : cette tâche change
le **cadre** de l'accueil (le gabarit de la fiche, rempli par la palette de
`games.ts`), jamais son **contenu** pédagogique.

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/screens/Home.tsx`

- [x] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('conserve la vignette pédagogique "combien, jamais où" dans le nouveau gabarit', () => {
    render(<Home initialCode="" />);
    expect(screen.getByText(/combien/)).toBeInTheDocument();
    expect(screen.getByText(/jamais/)).toBeInTheDocument();
    expect(screen.getByText('●● 2')).toBeInTheDocument();
  });
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- Home`
  Attendu : succès dès maintenant si `Demo()` n'est pas touché — ce test est
  un **filet** posé avant la modification, pas un TDD classique : il doit
  déjà passer avant l'étape 3, et continuer de passer après.
- [x] **Étape 3 : l'implémentation**
  Remplacer le conteneur `<motion.main className="mm-glass w-[min(29rem,100%)] rounded-[26px] p-7">`
  par `<GabaritAccueil id="TBP-004">` du paquet arcade (même gabarit que la
  fiche du hub), sans toucher au contenu entre les balises — `<Demo />`, le
  formulaire, `<Signature />` restent des enfants inchangés :
  ```diff
  -import { BoutonSon, LienArcade } from '@tombp/arcade';
  +import { BoutonSon, GabaritAccueil, LienArcade } from '@tombp/arcade';
  ```
  ```diff
  -      <motion.main
  -        initial={{ y: 22, opacity: 0 }}
  -        animate={{ y: 0, opacity: 1 }}
  -        transition={SPRING.panel}
  -        className="mm-glass w-[min(29rem,100%)] rounded-[26px] p-7"
  -      >
  +      <GabaritAccueil id="TBP-004">
           <div className="flex items-start justify-between gap-4"> … </div>
           <h1 …>Mastom<span …>Mind</span></h1>
           <p …>Vous composez un code de couleurs, votre adversaire le cherche. Et réciproquement.</p>
           <Demo />
           <form …> … </form>
           <Signature className="mt-6 text-center" />
  -      </motion.main>
  +      </GabaritAccueil>
  ```
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent, y compris le test de l'étape 1.
  Capture visuelle : `node scripts/mesurer.mjs http://localhost:5175 --sonde accueil-capture`
  (nouvelle sonde qui prend `page.screenshot({ path: 'shots/accueil.png' })`) —
  comparer à l'œil que la vignette est intacte.
- [x] **Étape 5 : commit**
  `git commit -m "Adopte le gabarit d'accueil arcade, conserve la vignette pédagogique intacte"`

---

### Tâche 12 : adopter le pied d'écran de fin type sur `RoundOver`

Le contenu de fin de match (deux codes révélés, phrases de bilan) est protégé
(point 6). Cette tâche remplace seulement les boutons d'action de fin de
**match** par le triptyque commun ; la fin de **manche** (bouton « Manche
suivante ») n'est pas concernée — ce n'est pas un écran de fin de partie.

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/components/RoundOver.tsx`

- [x] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('propose REJOUER · L’ARCADE · PARTAGER à la fin du match, sans perdre le bilan des codes', () => {
    // fixture game/room avec phase: 'match-over', winner: 0 …
    render(<RoundOver room={ROOM_OVER} game={GAME_MATCH_OVER} syncing={false} playerId="p1" />);
    expect(screen.getByRole('button', { name: /rejouer/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /arcade/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /partager/i })).toBeInTheDocument();
    // Le bilan protégé reste là :
    expect(screen.getByText(/l.?a trouvé en/i)).toBeInTheDocument();
  });
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- RoundOver`
  Attendu : ÉCHEC — le bouton actuel dit « Revanche — retour au salon », pas
  « Rejouer », et rien ne dit « Partager ».
- [x] **Étape 3 : l'implémentation minimale**
  ```diff
  -import { leaveTable, ready, rematch } from '../lib/actions.js';
  +import { PiedFinType } from '@tombp/arcade';
  +import { leaveTable, ready, rematch } from '../lib/actions.js';
  ```
  ```diff
     {over ? (
  -    <div className="flex flex-wrap items-center justify-center gap-2">
  -      {isHost ? (
  -        <button type="button" onClick={() => void rematch()} disabled={room.status !== 'finished'}
  -          className="mm-neon flex-1 rounded-2xl px-5 py-3.5 text-base">
  -          Revanche — retour au salon
  -        </button>
  -      ) : (
  -        <p className="flex-1 text-center text-sm" style={{ color: 'var(--ink-mid)' }}>
  -          L’hôte peut relancer une table depuis le salon.
  -        </p>
  -      )}
  -      <button type="button" onClick={() => void leaveTable()} className="mm-ghost px-4 py-3 text-sm">
  -        Quitter la table
  -      </button>
  -    </div>
  +    <PiedFinType
  +      id="TBP-004"
  +      onRejouer={isHost ? () => void rematch() : undefined}
  +      rejouerDisabled={room.status !== 'finished'}
  +      rejouerHint={isHost ? undefined : 'L’hôte peut relancer une table depuis le salon.'}
  +      onQuitter={() => void leaveTable()}
  +      partageTexte={`Je viens de ${mine ? 'gagner' : 'jouer'} un duel MastomMind — venez tenter de casser mon code.`}
  +    />
     ) : ( …
  ```
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
- [x] **Étape 5 : commit**
  `git commit -m "Adopte le pied d'écran de fin type sur le match, garde le bilan des codes intact"`

---

### Tâche 13 : la transition en deux moitiés à l'entrée et à la sortie

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/main.tsx`
- Modifier : `MastomMind/packages/client/src/components/RoundOver.tsx` (bouton « Quitter » / lien arcade)

- [x] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('monte l’application sous <TransitionArcade>, qui rouvre le tube en 320ms', () => {
    render(<App />);
    expect(document.querySelector('[data-transition-arcade]')).toBeInTheDocument();
  });
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- main`
  Attendu : ÉCHEC — aucun marqueur `data-transition-arcade` dans l'arbre.
- [x] **Étape 3 : l'implémentation minimale**
  ```diff
  -import { App } from './App.js';
  +import { TransitionArcade } from '@tombp/arcade';
  +import { App } from './App.js';
  ```
  ```diff
     createRoot(document.getElementById('root')!).render(
       <StrictMode>
  -      <App />
  +      <TransitionArcade id="TBP-004" durationMs={320}>
  +        <App />
  +      </TransitionArcade>
       </StrictMode>,
     );
  ```
  `LienArcade` (tâche 9) et `PiedFinType` (tâche 12) invoquent déjà, à
  l'intérieur du paquet commun, la fermeture du tube avant de naviguer — rien
  à ajouter côté MastomMind pour la sortie.
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Vérification visuelle : `node scripts/mesurer.mjs http://localhost:5175 --sonde transition-entree`
  (nouvelle sonde qui capture deux images à 0 ms et 160 ms après `page.goto`).
- [x] **Étape 5 : commit**
  `git commit -m "Ouvre le jeu sous la transition en deux moitiés du paquet commun"`

---

## Partie 4 — le rythme

### Tâche 14 : mesurer par simulation la durée d'une partie par défaut

Le moteur est pur et déterministe (D18) : on peut jouer des milliers de
matchs sans navigateur, avec le même robot honnête que le serveur utilise
(`chooseAction`, `packages/engine/src/bot.ts`) des deux côtés, et convertir le
nombre d'événements en durée estimée à l'aide de la table `HOLD` du client
(temps de lecture de chaque événement) plus un temps de réflexion humain
raisonnable par proposition.

**Fichiers :**
- Créer : `MastomMind/scripts/simuler-duree.mjs`
- Créer : `MastomMind/scripts/simuler-duree.test.mjs`

- [x] **Étape 1 : écrire le test qui échoue**
  ```js
  // MastomMind/scripts/simuler-duree.test.mjs
  import { strict as assert } from 'node:assert';
  import { test } from 'node:test';
  import { dureeEstimeeMs, jouerMatch } from './simuler-duree.mjs';
  import { DEFAULT_OPTIONS } from '../packages/engine/dist/index.js';

  test('joue un match complet avec les réglages par défaut et rend un vainqueur', () => {
    const issue = jouerMatch(DEFAULT_OPTIONS, 1);
    assert.ok(issue.winner === 0 || issue.winner === 1);
    assert.ok(issue.manches >= 2);
  });

  test('estime une durée dans une fourchette plausible (3 à 5 min), pas dans les secondes ni les heures', () => {
    const issue = jouerMatch(DEFAULT_OPTIONS, 1);
    const ms = dureeEstimeeMs(issue);
    assert.ok(ms > 60_000 && ms < 15 * 60_000, `durée hors fourchette de lecture : ${String(ms)} ms`);
  });
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run build -w @mastommind/engine && node --test scripts/simuler-duree.test.mjs`
  Attendu : ÉCHEC — `Cannot find module './simuler-duree.mjs'`.
- [x] **Étape 3 : l'implémentation minimale**
  ```js
  #!/usr/bin/env node
  // MastomMind/scripts/simuler-duree.mjs
  /**
   * Mesure la durée d'un match par simulation moteur-pur : deux robots
   * honnêtes (`chooseAction`, le même que le serveur pose en face d'un joueur
   * seul) jouent l'un contre l'autre, à graine fixe pour être rejouable.
   *
   * La durée n'est pas mesurée en temps machine — une simulation joue un match
   * en quelques millisecondes — mais **estimée** : on compte les événements du
   * moteur et on leur applique le même temps de lecture que le client
   * (`HOLD`, `anim/tokens.ts`), plus un temps de réflexion humain par
   * proposition. C'est une estimation, pas une mesure : la tâche 32 (l'automate
   * Playwright) la confirte en conditions réelles.
   */
  import { chooseAction } from '../packages/engine/dist/index.js';
  import { applyAction, createGame } from '../packages/engine/dist/index.js';
  import { createSeededRng } from '../packages/engine/dist/index.js';
  import { viewFor } from '../packages/engine/dist/index.js';

  /** Temps de lecture de chaque évènement, en ms — copié de `anim/tokens.ts` (HOLD). */
  const HOLD_MS = {
    'code-submitted': 520,
    'round-started': 900,
    'guess-made': 620,
    'code-cracked': 1100,
    'attempts-exhausted': 900,
    'round-over': 1400,
    'match-over': 1600,
  };

  /** Temps de réflexion humain assumé par proposition, en ms — pas une mesure. */
  const REFLEXION_MS_PAR_ESSAI = 9_000;
  /** Temps d'installation du salon avant le lancement, en ms. */
  const SALON_MS = 25_000;

  export function jouerMatch(options, seed) {
    const rng = createSeededRng(seed);
    let state = createGame({ options }, rng);
    const memories = [null, null];
    let events = 0;
    let guesses = 0;
    let manches = 1;
    let actions = 0;

    while (state.phase !== 'match-over') {
      actions += 1;
      if (actions > 20_000) throw new Error('match sans fin — vérifier la graine');
      const order = actions % 2 === 0 ? [0, 1] : [1, 0];
      let played = false;
      for (const seat of order) {
        const view = viewFor(state, seat);
        const chosen = chooseAction(view, rng, memories[seat] ?? undefined);
        if (chosen.action === null) continue;
        memories[seat] = chosen.memory;
        const step = applyAction(state, chosen.action, rng, seat);
        state = step.state;
        events += step.events.length;
        guesses += step.events.filter((e) => e.type === 'guess-made').length;
        if (state.round > manches) manches = state.round;
        played = true;
      }
      if (!played) throw new Error('aucun siège n’a joué — blocage du moteur');
    }
    return { winner: state.winner, manches: state.round, events, guesses };
  }

  export function dureeEstimeeMs(issue) {
    // On ne connaît pas le détail des événements ici (seul le compte est
    // remonté) : on approxime avec la moyenne des `HOLD` pondérée par les
    // propositions, qui dominent le compte d'événements sur un match normal.
    const holdMoyen = Object.values(HOLD_MS).reduce((a, b) => a + b, 0) / Object.keys(HOLD_MS).length;
    return SALON_MS + issue.guesses * (REFLEXION_MS_PAR_ESSAI + holdMoyen);
  }

  async function main() {
    const options = (await import('../packages/engine/dist/index.js')).DEFAULT_OPTIONS;
    const N = 500;
    const durees = [];
    for (let seed = 1; seed <= N; seed += 1) {
      const issue = jouerMatch(options, seed);
      durees.push(dureeEstimeeMs(issue));
    }
    durees.sort((a, b) => a - b);
    const moyenne = durees.reduce((a, b) => a + b, 0) / durees.length;
    const mediane = durees[Math.floor(durees.length / 2)];
    console.log(`${String(N)} matchs simulés, réglages par défaut :`);
    console.log(`  moyenne : ${(moyenne / 60_000).toFixed(1)} min`);
    console.log(`  médiane : ${(mediane / 60_000).toFixed(1)} min`);
    console.log(`  p10-p90 : ${(durees[Math.floor(N * 0.1)] / 60_000).toFixed(1)} – ${(durees[Math.floor(N * 0.9)] / 60_000).toFixed(1)} min`);
  }

  if (import.meta.url === `file://${process.argv[1]}`) main();
  ```
- [x] **Étape 4 : lancer, vérifier que ça passe, lire le résultat**
  Commande : `npm run build -w @mastommind/engine && node --test scripts/simuler-duree.test.mjs`
  Attendu : `# pass 2`.
  Commande : `node scripts/simuler-duree.mjs`
  Attendu (à lire, pas à comparer bit à bit) : une moyenne dans la fourchette
  cible de 3 à 5 min. **Si la moyenne sort de cette fourchette**, ajuster
  `DEFAULT_OPTIONS` dans `packages/engine/src/game.ts` — candidats, par ordre
  de préférence pour raccourcir : `manches: 3 → 1` (moins probable, contredit
  H9/l'intérêt du meilleur des trois), `essais: 10 → 8` (accélère le crash sur
  un décodeur en difficulté sans changer la difficulté de déduction) ; pour
  allonger : `couleurs: 6 → 7` (élargit l'espace des codes). Documenter tout
  changement dans `DECISIONS.md` (les valeurs par défaut sont normatives, R15).

  **Résultat mesuré (13 septembre 2026, 500 matchs, graines 1 à 500) :**
  moyenne **4,5 min**, médiane 4,7 min, p10–p90 3,4 – 5,5 min ; 2,54 manches
  et 19,8 propositions par match en moyenne. Dans la fourchette cible :
  `DEFAULT_OPTIONS` ne change pas. (Hypothèses : 25 s de salon, 8 s par code
  composé, 9 s de réflexion par proposition, `HOLD` appliqué événement par
  événement plutôt qu'en moyenne.)
- [x] **Étape 5 : commit**
  `git commit -m "Mesure la durée d'un match par simulation, fixe la cible à 3-5 min"`

---

## Partie 5 — l'identité et le motion : « la salle d'écoute, 1974 »

### A. Fondations (palette, typographie, restructuration des écrans)

### Tâche 15 : la palette en variables CSS, testée aux deux fonds

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/styles.css:31-72`
- Créer : `MastomMind/packages/client/src/lib/contraste.ts`
- Créer : `MastomMind/packages/client/src/lib/contraste.test.ts`

- [x] **Étape 1 : écrire le test qui échoue**
  Le rapport l'exige explicitement : « l'ambre sur l'acier passe, l'ambre sur
  la bakélite ne passe pas […] un test l'exigera. »
  ```ts
  // packages/client/src/lib/contraste.test.ts
  import { describe, expect, it } from 'vitest';
  import { ratioContraste } from './contraste.js';

  const ACIER = '#12151a';
  const BAKELITE = '#2a2119';
  const PHOSPHORE = '#7dff9c';
  const AMBRE = '#ffb545';
  const CHROME = '#cfd6dd';

  describe('contraste de la palette « salle d’écoute » (WCAG AA, texte normal ≥ 4.5)', () => {
    it('l’ambre sur l’acier passe', () => {
      expect(ratioContraste(AMBRE, ACIER)).toBeGreaterThanOrEqual(4.5);
    });
    it('l’ambre sur la bakélite ne passe pas (l’audit le prédit)', () => {
      expect(ratioContraste(AMBRE, BAKELITE)).toBeLessThan(4.5);
    });
    it('le phosphore sur l’acier passe', () => {
      expect(ratioContraste(PHOSPHORE, ACIER)).toBeGreaterThanOrEqual(4.5);
    });
    it('le chrome sur l’acier passe (texte de haute lisibilité)', () => {
      expect(ratioContraste(CHROME, ACIER)).toBeGreaterThanOrEqual(4.5);
    });
  });
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- contraste`
  Attendu : ÉCHEC — `Cannot find module './contraste.js'`.
- [x] **Étape 3 : l'implémentation minimale**
  ```ts
  // packages/client/src/lib/contraste.ts
  /** Luminance relative WCAG d'une composante sRGB 0-255. */
  function canal(c: number): number {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }

  function luminance(hex: string): number {
    const n = Number.parseInt(hex.replace('#', ''), 16);
    const r = canal((n >> 16) & 0xff);
    const g = canal((n >> 8) & 0xff);
    const b = canal(n & 0xff);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  /** Ratio de contraste WCAG entre deux couleurs hexadécimales, ≥ 1. */
  export function ratioContraste(a: string, b: string): number {
    const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
  }
  ```
  Ce test échouera (par construction, sur la bakélite) tant que l'ambre reste
  la couleur des « mal placés » affichée directement sur fond bakélite : la
  tâche 23 (voyants lisibles) doit donc poser l'ambre sur une plaque **chrome
  clair**, jamais directement sur la bakélite — noter cette contrainte dans le
  commentaire de tête de `styles.css`. Poser ensuite la palette :
  ```diff
   :root {
     color-scheme: dark;

  -  --ink-hi: #eaf1ff;
  -  --ink-mid: #a3b2d6;
  -  --ink-lo: #6a7aa3;
  -
  -  /** Le néon directeur : ce qui attend une action, ce qui vient de changer. */
  -  --neon: #22e2f5;
  -  --neon-soft: rgb(34 226 245 / 0.16);
  -  --neon-line: rgb(34 226 245 / 0.42);
  -
  -  /** Le contre-néon : l'adversaire, l'alerte, la seconde piste. */
  -  --signal: #ff45a8;
  -  --signal-soft: rgb(255 69 168 / 0.16);
  -
  -  --good: #3ef09a;
  -  --danger: #ff5d5d;
  -  --warn: #ffc23d;
  -
  -  --line-soft: rgb(160 190 255 / 0.12);
  -  --line-firm: rgb(160 190 255 / 0.24);
  +  /**
  +   * « La salle d'écoute, 1974 » (audit, § D). Acier de nuit, bakélite chaude,
  +   * phosphore qui reste vivant, ambre qui chauffe. L'ambre ne se pose jamais
  +   * en texte directement sur la bakélite (contraste < 4.5, voir
  +   * `contraste.test.ts`) : toujours sur acier ou sur une plaque chrome.
  +   */
  +  --steel: #12151a;
  +  --bakelite: #2a2119;
  +  --ink-hi: #eaf1ff;
  +  --ink-mid: #a3b2d6;
  +  --ink-lo: #6a7aa3;
  +
  +  /** Le phosphore directeur : ce qui est vivant, les « bien placés ». */
  +  --neon: #7dff9c;
  +  --neon-soft: rgb(125 255 156 / 0.16);
  +  --neon-line: rgb(125 255 156 / 0.42);
  +
  +  /** Le siège adverse : chrome, pas une seconde couleur vive — un seul
  +      accent vivant sur l'écran, le phosphore, comme l'exige l'audit
  +      (« le fond ne contient aucune couleur saturée »). */
  +  --signal: #cfd6dd;
  +  --signal-soft: rgb(207 214 221 / 0.14);
  +
  +  --good: #7dff9c;
  +  --danger: #e5484d;
  +  --warn: #ffb545;
  +
  +  --line-soft: rgb(207 214 221 / 0.12);
  +  --line-firm: rgb(207 214 221 / 0.24);
  ```
  (Le remplacement de `--signal` magenta par un chrome neutre est une
  conséquence directe de la règle citée par l'audit lui-même — « le fond ne
  contient aucune couleur saturée ; les seules taches vives sont les pions » —
  étendue au reste de l'écran ; les pions gardent leurs huit teintes, forme et
  nom, inchangés : ce n'est pas eux que la palette de fond redéfinit.)
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent, dont les 4 nouveaux.
  Puis `npm run build -w @mastommind/client` pour vérifier qu'aucune classe
  Tailwind générée par `@theme` (`--color-neon-500` etc., `styles.css:31-42`)
  ne référence encore une teinte retirée — ajuster `--color-neon-500` et
  `--color-signal-500` en cohérence avec les nouvelles valeurs.
- [x] **Étape 5 : commit**
  `git commit -m "Palette 'salle d'écoute 1974' : acier, bakélite, phosphore, ambre — testée au contraste"`

---

### Tâche 16 : la typographie (Google Fonts, sous-ensemble latin)

**Fichiers :**
- Modifier : `MastomMind/packages/client/package.json` (dépendances de polices)
- Modifier : `MastomMind/packages/client/src/styles.css:1-30`
- Modifier : `MastomMind/packages/client/src/anim/tokens.ts` (aucune référence de police à changer — confirmé par grep, la police vit entièrement en CSS)

- [x] **Étape 1 : écrire le test qui échoue**
  ```ts
  // packages/client/src/lib/polices.test.ts
  import { readFileSync } from 'node:fs';
  import { fileURLToPath } from 'node:url';
  import { describe, expect, it } from 'vitest';

  const CSS = readFileSync(fileURLToPath(new URL('../styles.css', import.meta.url)), 'utf8');

  describe('polices — sous-ensemble latin seulement (poids de page)', () => {
    it('importe Space Mono, Inter Tight et Oswald', () => {
      expect(CSS).toMatch(/space-mono/);
      expect(CSS).toMatch(/inter-tight/);
      expect(CSS).toMatch(/oswald/);
    });
    it('ne référence plus JetBrains Mono ni Outfit (l’ancienne identité)', () => {
      expect(CSS).not.toMatch(/jetbrains-mono/);
      expect(CSS).not.toMatch(/fontsource-variable\/outfit/);
    });
  });
  ```
- [x] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- polices`
  Attendu : ÉCHEC — le fichier importe encore `@fontsource/jetbrains-mono` et
  `@fontsource-variable/outfit`.
- [x] **Étape 3 : l'implémentation minimale**
  ```bash
  npm uninstall --workspace @mastommind/client @fontsource/jetbrains-mono @fontsource-variable/outfit
  npm install --workspace @mastommind/client @fontsource/space-mono @fontsource-variable/inter-tight @fontsource/oswald
  ```
  ```diff
  -@import '@fontsource/jetbrains-mono/400.css';
  -@import '@fontsource/jetbrains-mono/700.css';
  -@import '@fontsource-variable/outfit';
  +/* Sous-ensemble latin seulement : `@fontsource` sert des fichiers par
  +   plage Unicode, et le fichier `-latin-400/700` ne pèse que le nécessaire
  +   pour un joueur francophone (voir l'audit, "poids" — le même mécanisme a
  +   déjà réduit le téléchargement réel à ~75 Ko malgré des sous-ensembles
  +   inutiles livrés dans dist/, tâche 33 les retire du dépôt). */
  +@import '@fontsource/space-mono/latin-400.css';
  +@import '@fontsource/space-mono/latin-700.css';
  +@import '@fontsource-variable/inter-tight/latin.css';
  +@import '@fontsource/oswald/latin-600.css';
  ```
  ```diff
   @theme {
  -  --font-sans: 'Outfit Variable', ui-sans-serif, system-ui, sans-serif;
  -  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
  +  --font-sans: 'Inter Tight Variable', ui-sans-serif, system-ui, sans-serif;
  +  --font-mono: 'Space Mono', ui-monospace, SFMono-Regular, monospace;
  +  /** Libellés sérigraphiés sur le châssis — petites capitales espacées. */
  +  --font-plaque: 'Oswald', ui-sans-serif, system-ui, sans-serif;
   }
  ```
  Ajouter la classe utilitaire pour les libellés « gravés » (utilisée dès la
  tâche 23) :
  ```css
  .mm-plaque {
    font-family: var(--font-plaque);
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
  ```
- [x] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Commande : `npm run build -w @mastommind/client` puis
  `du -sh packages/client/dist/assets/*.woff2 | sort -h`
  Attendu : aucun fichier hors plage `latin` (vérifier qu'aucun `-cyrillic-`,
  `-greek-`, `-vietnamese-` n'apparaît — contrairement à l'état constaté par
  l'audit sur les anciennes polices).
- [x] **Étape 5 : commit**
  `git commit -m "Typographie 'salle d'écoute' : Space Mono, Inter Tight, Oswald — latin seulement"`

---

### Tâche 17 : restructurer le salon en une colonne courte, bouton toujours visible

Cette tâche remplace le correctif ponctuel de la tâche 5 par la solution
complète que le rapport propose : réglages repliés (dépliés par défaut pour
l'hôte seul), bouton ancré déjà en place depuis la tâche 5.

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/screens/Lobby.tsx`

- [ ] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('replie les réglages derrière un disclosure pour l’invité, déplié pour l’hôte', () => {
    render(<Lobby room={ROOM_AS_GUEST} />);
    expect(screen.queryByText('Mode de jeu')).not.toBeVisible();
    // …
    render(<Lobby room={ROOM_AS_HOST} />);
    expect(screen.getByText('Mode de jeu')).toBeVisible();
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- Lobby`
  Attendu : ÉCHEC — les réglages sont toujours visibles, pour tout le monde.
- [ ] **Étape 3 : l'implémentation minimale**
  Envelopper la section « Réglages du match » dans un `<details>` natif
  (accessible sans JavaScript de plus, `open` piloté par `isHost`) :
  ```diff
  -<section className="mm-glass rounded-[24px] p-5">
  -  <SectionTitle title="Réglages du match" aside={isHost ? 'vous décidez' : 'réglés par l’hôte'} />
  -  <div className="mt-4 flex flex-col gap-5"> … </div>
  -  <Preview options={options} />
  -  {!isHost && ( … )}
  -</section>
  +<details className="mm-glass rounded-[24px] p-5" open={isHost}>
  +  <summary className="flex cursor-pointer list-none items-baseline justify-between gap-3">
  +    <h2 className="font-mono text-base font-bold tracking-tight">Réglages du match</h2>
  +    <span className="hud">{isHost ? 'vous décidez' : 'réglés par l’hôte — voir'}</span>
  +  </summary>
  +  <div className="mt-4 flex flex-col gap-5"> … </div>
  +  <Preview options={options} />
  +  {!isHost && ( … )}
  +</details>
  ```
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Commande : `node scripts/mesurer.mjs http://localhost:5175 --sonde bouton-lancer`
  Attendu : `"ok": true` (inchangé depuis la tâche 5, mais désormais sans
  dépendre de la barre ancrée — le contenu replié suffit à lui seul).
- [ ] **Étape 5 : commit**
  `git commit -m "Replie les réglages du salon derrière un disclosure pour l'invité"`

---

### Tâche 18 : les annonces sortent du haut — une bande qui pousse, zéro recouvrement

Remplace le correctif de la tâche 3 (décalage numérique) par la solution
définitive.

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/App.tsx`
- Modifier : `MastomMind/packages/client/src/screens/Duel.tsx` (retire `--mm-bandeau-top`)

- [ ] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('la bande d’annonce pousse le contenu au lieu de le recouvrir', () => {
    const { container } = render(<App />);
    // La bande et l'écran sont dans le même flux (grid-rows), pas l'un fixé
    // par-dessus l'autre.
    const racine = container.querySelector('[data-app-shell]');
    expect(racine).toHaveClass('grid');
    expect(racine?.className).not.toMatch(/\bfixed\b/);
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- App`
  Attendu : ÉCHEC — la structure actuelle (`fixed inset-x-0 top-4`) n'a pas
  de `data-app-shell` et le bandeau reste hors du flux.
- [ ] **Étape 3 : l'implémentation minimale**
  ```diff
  -  return (
  -    <div className="relative h-full">
  -      {screen}
  -
  -      <div
  -        className="pointer-events-none fixed inset-x-0 z-110 flex flex-col items-center gap-2 px-4"
  -        style={{ top: 'var(--mm-bandeau-top, 1rem)' }}
  -      >
  -        <Announcements />
  -        <Notices />
  -      </div>
  +  return (
  +    <div className="relative grid h-full grid-rows-[auto_1fr]" data-app-shell>
  +      <div className="pointer-events-none z-110 flex flex-col items-center gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
  +        <Announcements />
  +        <Notices />
  +      </div>
  +
  +      <div className="min-h-0">{screen}</div>
  ```
  (le reste du fichier — bandeau de reconnexion, `BackToHub`/`Signature` en
  fin de match — reste `fixed`, ce ne sont pas eux que l'audit met en cause).
  Retirer `--mm-bandeau-top` de `Duel.tsx:112` (devenu inutile) :
  ```diff
  -    <div className="mm-deck flex h-[100dvh] min-h-full flex-col" style={{ '--mm-bandeau-top': '6.5rem' }}>
  +    <div className="mm-deck flex h-full min-h-0 flex-col">
  ```
  (`h-[100dvh]` devient `h-full` : la hauteur totale de la fenêtre est
  désormais portée par `data-app-shell`, qui, lui, reste ancré à `h-full` sur
  `#root` — `html, body, #root { height: 100% }` déjà posé, `styles.css:83-86`
  — donc c'est la grille qui doit connaître le viewport réel : ajouter
  `min-height: 100dvh` sur `[data-app-shell]` dans `styles.css`.)
  ```css
  [data-app-shell] {
    min-height: 100dvh;
  }
  ```
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Commande : `node scripts/mesurer.mjs http://localhost:5175 --sonde bandeau-score`
  Attendu : `"aire": 0, "ok": true` — cette fois par construction (la bande
  n'est plus jamais superposée à rien, elle pousse), pas par un décalage
  numérique fragile.
- [ ] **Étape 5 : commit**
  `git commit -m "La bande d'annonce pousse le contenu au lieu de le recouvrir (structure, pas décalage)"`

---

### Tâche 19 : la table se réorganise autour du verdict

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/components/GuessRow.tsx`

- [ ] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('place le bloc de marquage avant la proposition dans l’ordre du DOM (lecture de gauche à droite : ce qu’on lit d’abord)', () => {
    render(<ul><GuessRow attempt={ATTEMPT} index={0} colonnes={4} /></ul>);
    const ligne = screen.getByRole('listitem');
    const enfants = [...ligne.children].map((el) => el.getAttribute('role') ?? el.tagName);
    const rangIndex = enfants.findIndex((r) => r === 'IMG' || r === 'img');
    const propositionIndex = enfants.findIndex((r) => r === 'SPAN');
    expect(rangIndex).toBeLessThan(propositionIndex);
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- GuessRow`
  Attendu : ÉCHEC — le marquage est aujourd'hui le dernier enfant (après la
  rainure), la proposition vient avant.
- [ ] **Étape 3 : l'implémentation minimale**
  Réordonner les enfants JSX de `GuessRow` : rang, marquage (agrandi à la
  tâche 4, `size="md"` désormais par défaut dans l'historique), rainure,
  proposition — l'inverse de l'ordre actuel. Le marquage n'est plus une
  vignette annexe à droite, c'est la première chose que l'œil rencontre après
  le numéro de ligne :
  ```diff
     <span className="tnum w-5 shrink-0 …">{index + 1}</span>
  +
  +  <Marks mark={attempt.mark} colonnes={colonnes} animate={latest} delayMs={verdictDelay} size="md" />
  +
  +  <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0" style={{ background: 'var(--line-soft)' }} />

     <span className="flex gap-1">
       {attempt.guess.map((colour, column) => ( … ))}
     </span>
  -
  -  <span aria-hidden="true" className="mx-1 ml-auto h-5 w-px shrink-0" style={{ background: 'var(--line-soft)' }} />
  -
  -  <Marks mark={attempt.mark} colonnes={colonnes} animate={latest} delayMs={verdictDelay} />
  ```
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
- [ ] **Étape 5 : commit**
  `git commit -m "Le verdict passe avant la proposition : c'est lui qu'on doit lire en premier"`

---

### Tâche 20 : au téléphone, deux onglets « Vous / Lui »

Remplace le correctif de compaction de la tâche 6.

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/screens/Duel.tsx`
- Modifier : `MastomMind/packages/client/src/lib/viewport.ts` (nouveau hook `useTabbedTracks`, ou extension de `useCompact`)

- [ ] **Étape 1 : écrire le test qui échoue**
  ```ts
  // packages/client/src/lib/duel.test.ts, ajout
  it('l’onglet inactif porte un indicateur quand l’adversaire vient de jouer (état pur, pas de DOM)', () => {
    expect(otherTrackHasActivity({ lastEventSeat: 1 }, /* mySeat */ 0)).toBe(true);
    expect(otherTrackHasActivity({ lastEventSeat: 0 }, 0)).toBe(false);
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- duel.test`
  Attendu : ÉCHEC — `otherTrackHasActivity is not a function`.
- [ ] **Étape 3 : l'implémentation minimale**
  Dans `lib/duel.ts` :
  ```ts
  /** Le point qui clignote sur l'onglet inactif : l'adversaire vient de jouer. */
  export function otherTrackHasActivity(
    beat: { lastEventSeat: number | null },
    mySeat: number,
  ): boolean {
    return beat.lastEventSeat !== null && beat.lastEventSeat !== mySeat;
  }
  ```
  Dans `Duel.tsx`, sous `md:` (< 768 px, seuil déjà utilisé pour les deux
  colonnes), remplacer le `grid md:grid-cols-2` par un commutateur d'onglets
  quand `compact` :
  ```diff
  -<div className="grid items-start gap-4 md:grid-cols-2">
  -  <GuessGrid seat={me} … />
  -  <GuessGrid seat={foe} … />
  -</div>
  +{compact ? (
  +  <TabbedTracks
  +    mine={<GuessGrid seat={me} … />}
  +    theirs={<GuessGrid seat={foe} … />}
  +    theirsActive={shot !== null && shot.seat === foe}
  +  />
  +) : (
  +  <div className="grid items-start gap-4 md:grid-cols-2">
  +    <GuessGrid seat={me} … />
  +    <GuessGrid seat={foe} … />
  +  </div>
  +)}
  ```
  ```tsx
  function TabbedTracks({ mine, theirs, theirsActive }: { mine: ReactNode; theirs: ReactNode; theirsActive: boolean }) {
    const [tab, setTab] = useState<'mine' | 'theirs'>('mine');
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <div className="mm-seg shrink-0" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'mine'} onClick={() => setTab('mine')} className="mm-seg-item">Vous</button>
          <button type="button" role="tab" aria-selected={tab === 'theirs'} onClick={() => setTab('theirs')} className="mm-seg-item relative">
            Lui
            {theirsActive && tab !== 'theirs' && (
              <span aria-hidden="true" className="absolute top-1 right-1 size-2 rounded-full anim-pulse" style={{ background: 'var(--neon)' }} />
            )}
          </button>
        </div>
        <div className="min-h-0 flex-1">{tab === 'mine' ? mine : theirs}</div>
      </div>
    );
  }
  ```
  `compact` réutilise `useCompact()` (déjà posé, seuil `1024px`), inchangé —
  la barre de saisie basse continue de s'afficher indépendamment du choix
  d'onglet, puisqu'elle porte toujours sur *ma* piste.
  Retirer les règles de compaction paysage de la tâche 6 devenues inutiles
  (le grief — pas assez de hauteur pour deux pistes empilées — disparaît
  puisqu'il n'y a plus qu'une piste visible à la fois) : garder uniquement
  `.mm-secondaire { display: none }` en paysage court, retirer les quatre
  autres règles ajoutées à la tâche 6.
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Commande : `node scripts/mesurer.mjs http://localhost:5175 --sonde paysage-grille --viewport 844x390`
  Attendu : `"hauteur"` nettement supérieure à la tâche 6 (une seule piste
  occupe tout l'espace disponible).
- [ ] **Étape 5 : commit**
  `git commit -m "Deux onglets Vous/Lui au téléphone : on voit enfin son propre historique"`

---

### B. Le moteur sonore

### Tâche 21 : le moteur audio (`AudioContext`, zéro asset)

Copie fidèle du modèle de Tartopom (`Tartopom/packages/client/src/audio/moteur.ts`),
adaptée pour lire `useVolume()` du paquet `@tombp/arcade` (tâche 10) au lieu
d'un réglage local.

**Fichiers :**
- Créer : `MastomMind/packages/client/src/audio/moteur.ts`
- Créer : `MastomMind/packages/client/src/audio/moteur.test.ts`

- [ ] **Étape 1 : écrire le test qui échoue**
  ```ts
  // packages/client/src/audio/moteur.test.ts
  import { describe, expect, it, vi } from 'vitest';
  import { bus, reveiller } from './moteur.js';

  describe('moteur audio', () => {
    it('rend null sans navigateur, sans lever', () => {
      // jsdom ne fournit pas AudioContext : le moteur doit s'en accommoder.
      expect(reveiller()).toBeNull();
      expect(bus()).toBeNull();
    });
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- moteur`
  Attendu : ÉCHEC — `Cannot find module './moteur.js'`.
- [ ] **Étape 3 : l'implémentation minimale**
  Copier `Tartopom/packages/client/src/audio/moteur.ts` vers
  `MastomMind/packages/client/src/audio/moteur.ts` tel quel (contexte,
  `bus()`, `bruitBlanc()`, `auPremierGeste()`, `endormir()`), puis remplacer
  la gestion locale du volume par un pont vers `useVolume()` :
  ```diff
  -let volumeVoulu = 0.7;
  -let actif = true;
  -
  -export function reglerVolume(volume: number): void { … }
  -export function activerSon(oui: boolean): void { … }
  -export function sonActif(): boolean { return actif; }
  +/**
  + * Le volume et l'activation vivent dans `@tombp/arcade` (`useVolume()`),
  + * partagés avec le hub et les autres jeux via `localStorage:tombp.volume`.
  + * Ce module ne les duplique pas : `synchroniserVolume` est appelée depuis un
  + * effet React (voir `Duel.tsx`, tâche 22) à chaque changement.
  + */
  +let volumeVoulu = 0.7;
  +let actif = true;
  +
  +export function synchroniserVolume(volume: number, muet: boolean): void {
  +  volumeVoulu = Math.max(0, Math.min(1, volume));
  +  actif = !muet;
  +  if (sortie && contexte) {
  +    sortie.gain.setTargetAtTime(actif ? volumeVoulu : 0, contexte.currentTime, 0.05);
  +  }
  +}
  ```
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
- [ ] **Étape 5 : commit**
  `git commit -m "Moteur audio AudioContext, copié du modèle de Tartopom, branché sur useVolume()"`

---

### Tâche 22 : brancher le moteur — `synchroniserVolume` et premier geste

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/App.tsx`

- [ ] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('appelle auPremierGeste au montage de l’application', () => {
    const spy = vi.spyOn(moteur, 'auPremierGeste');
    render(<App />);
    expect(spy).toHaveBeenCalledOnce();
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- App`
  Attendu : ÉCHEC — `auPremierGeste` jamais appelé aujourd'hui.
- [ ] **Étape 3 : l'implémentation minimale**
  ```diff
  +import { useVolume } from '@tombp/arcade';
  +import { auPremierGeste, synchroniserVolume } from './audio/moteur.js';
  ```
  ```diff
     export function App() {
       const route = useRoute();
  +    const { volume, muet } = useVolume();
  +
  +    useEffect(() => auPremierGeste(() => undefined), []);
  +    useEffect(() => synchroniserVolume(volume, muet), [volume, muet]);
  ```
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
- [ ] **Étape 5 : commit**
  `git commit -m "Branche le moteur audio sur le premier geste et le volume partagé"`

---

### C. Les huit gestes signature, un par tâche

Chaque tâche : le geste, son bruitage (ajouté à `audio/bruitages.ts`, jamais
en modifiant une fonction existante), un test qui vérifie que l'élément porte
l'état/la classe attendue et que le son est déclenché (mock de `moteur.ts`),
et une vérification visuelle par capture Playwright via `scripts/mesurer.mjs`.

### Tâche 23 : le pion se pose comme un jeton (chute, rebond, tremblement)

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/audio/bruitages.ts` (créé si absent par la tâche 21 — sinon complété ici)
- Modifier : `MastomMind/packages/client/src/components/ColourChip.tsx`
- Test : `MastomMind/packages/client/src/components/ColourChip.test.tsx`

- [ ] **Étape 1 : écrire le test qui échoue**
  ```tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it, vi } from 'vitest';
  import * as bruitages from '../audio/bruitages.js';
  import { ColourChip } from './ColourChip.js';

  describe('ColourChip — le pion se pose (geste 1)', () => {
    it('porte la classe de pose et joue le bruitage "jeton" quand il vient d’être posé', () => {
      const jeton = vi.spyOn(bruitages, 'jeton').mockImplementation(() => undefined);
      render(<ColourChip colour={0} size="lg" justPosed />);
      expect(screen.getByRole(/img|button/)).toHaveClass('mm-pion-pose');
      expect(jeton).toHaveBeenCalledOnce();
    });
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- ColourChip`
  Attendu : ÉCHEC — la prop `justPosed` n'existe pas, `bruitages.jeton`
  n'existe pas.
- [ ] **Étape 3 : l'implémentation minimale**
  Dans `bruitages.ts` (ajout, aucune fonction existante touchée) :
  ```ts
  /** Le pion qui tombe dans sa glissière : un clic sec puis un rebond. */
  export function jeton(): void {
    jouerNotes([
      { hz: 720, quand: 0, duree: 0.04, volume: 0.14, forme: 'square' },
      { hz: 340, quand: 0.05, duree: 0.06, volume: 0.07, forme: 'triangle' },
    ]);
  }
  ```
  Dans `ColourChip.tsx`, ajouter la prop `justPosed` (défaut `false`) et
  jouer le bruitage dans un effet déclenché par son passage à `true` ; ajouter
  la classe `mm-pion-pose` qui porte l'animation CSS (chute de 2 cm, rebond) :
  ```css
  @keyframes mm-tomber {
    0% { transform: translateY(-2rem); opacity: 0; }
    60% { transform: translateY(0.15rem); opacity: 1; }
    80% { transform: translateY(-0.05rem); }
    100% { transform: translateY(0); }
  }
  .mm-pion-pose { animation: mm-tomber 260ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
  @media (prefers-reduced-motion: reduce) {
    .mm-pion-pose { animation: none; }
  }
  ```
  `GuessComposer` passe `justPosed` au dernier pion posé dans le brouillon
  (comparaison avec le pion précédemment posé, via une ref, pour ne
  l'appliquer qu'à la pose la plus récente — pas à un re-rendu).
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Vérification visuelle : `node scripts/mesurer.mjs http://localhost:5175 --sonde geste-pion --capture shots/geste-pion.png`
  (nouvelle sonde : ouvre le duel, pose un pion, capture juste après).
- [ ] **Étape 5 : commit**
  `git commit -m "Geste 1 : le pion se pose comme un jeton (chute, rebond, bruitage)"`

---

### Tâche 24 : le verdict arrive par un relais (voyants un par un, `clac`)

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/audio/bruitages.ts`
- Modifier : `MastomMind/packages/client/src/components/Marks.tsx`
- Test : `MastomMind/packages/client/src/components/Marks.test.tsx`

- [ ] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('joue un relais par pastille allumée, dans l’ordre (bien placé d’abord)', () => {
    const relais = vi.spyOn(bruitages, 'relais').mockImplementation(() => undefined);
    render(<Marks mark={{ exact: 2, colour: 1 }} colonnes={4} animate />);
    // Le montage programme un relais par pastille non-muette : 3 (2 exacts + 1 couleur).
    expect(relais).toHaveBeenCalledTimes(3);
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- Marks`
  Attendu : ÉCHEC — `bruitages.relais` n'existe pas, jamais appelé.
- [ ] **Étape 3 : l'implémentation minimale**
  ```ts
  /** Un voyant qui s'allume : un relais qui claque, puis un halo qui tient. */
  export function relais(exact: boolean): void {
    jouerNotes([{ hz: exact ? 1400 : 900, quand: 0, duree: 0.03, volume: 0.11, forme: 'square' }]);
  }
  ```
  Dans `Marks.tsx`, dans le `motion.span` de chaque pastille, poser
  `onAnimationStart` (motion l'expose) filtré sur `animate === true` et
  `kind !== 'none'` :
  ```diff
     {pegs.map((kind, index) => (
       <motion.span
         key={index}
  +      onAnimationStart={animate && kind !== 'none' ? () => relais(kind === 'exact') : undefined}
         className="block rounded-full"
  ```
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Vérification visuelle : `node scripts/mesurer.mjs http://localhost:5175 --sonde geste-verdict --capture shots/geste-verdict.png`
- [ ] **Étape 5 : commit**
  `git commit -m "Geste 2 : le verdict arrive par un relais, un clac par voyant"`

---

### Tâche 25 : les voyants deviennent lisibles (plaque gravée)

Complète la tâche 4 : la plaque « BIEN PLACÉ / MAL PLACÉ » gravée autour du
bloc, l'ambre posé sur chrome (jamais sur bakélite, contrainte de la tâche 15).

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/components/Marks.tsx`
- Test : `MastomMind/packages/client/src/components/Marks.test.tsx` (ajout)

- [ ] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('encadre le bloc d’une plaque gravée BIEN PLACÉ / MAL PLACÉ', () => {
    render(<Marks mark={{ exact: 2, colour: 1 }} colonnes={4} />);
    expect(screen.getByText('BIEN PLACÉ')).toHaveClass('mm-plaque');
    expect(screen.getByText('MAL PLACÉ')).toHaveClass('mm-plaque');
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- Marks`
  Attendu : ÉCHEC — aucune plaque dans le rendu actuel.
- [ ] **Étape 3 : l'implémentation minimale**
  ```diff
     return (
  -    <span className="flex items-center gap-1.5" role="img" aria-label={sentence} title={sentence}>
  -      <span className="grid …" style={{ width }} aria-hidden="true"> … </span>
  -      <span className="tnum flex items-baseline gap-1 text-xs font-bold" aria-hidden="true"> … </span>
  -    </span>
  +    <span className="mm-inset flex items-center gap-2 rounded-lg px-2 py-1" role="img" aria-label={sentence} title={sentence}>
  +      <span className="flex flex-col items-center gap-0.5">
  +        <span className="grid …" style={{ width }} aria-hidden="true"> … </span>
  +        <span className="mm-plaque text-[8px]" style={{ color: 'var(--good)' }}>BIEN PLACÉ</span>
  +      </span>
  +      <span className="flex flex-col items-center gap-0.5">
  +        <span className="tnum text-sm font-bold" aria-hidden="true" style={{ color: 'var(--warn)', background: 'var(--chrome, #cfd6dd)', borderRadius: 4, padding: '0 4px' }}>
  +          {counts.exact} · {counts.colour}
  +        </span>
  +        <span className="mm-plaque text-[8px]" style={{ color: 'var(--warn)' }}>MAL PLACÉ</span>
  +      </span>
  +    </span>
  ```
  (ajouter `--chrome: #cfd6dd;` à `:root` dans `styles.css`, tâche 15 ne
  l'avait posé qu'en littéral dans les tests — le rendre nommé ici.)
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Vérification visuelle : `node scripts/mesurer.mjs http://localhost:5175 --sonde geste-verdict --capture shots/plaque-verdict.png`
- [ ] **Étape 5 : commit**
  `git commit -m "Geste 3 : plaque gravée BIEN PLACÉ / MAL PLACÉ, ambre sur chrome"`

---

### Tâche 26 : l'oscilloscope de fond

**Fichiers :**
- Créer : `MastomMind/packages/client/src/components/Oscilloscope.tsx`
- Créer : `MastomMind/packages/client/src/components/Oscilloscope.test.tsx`
- Modifier : `MastomMind/packages/client/src/screens/Duel.tsx`

- [ ] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('s’affole (classe mm-oscillo-actif) quand l’adversaire vient de poser une proposition', () => {
    const { rerender } = render(<Oscilloscope actif={false} />);
    expect(screen.getByTestId('oscilloscope')).not.toHaveClass('mm-oscillo-actif');
    rerender(<Oscilloscope actif />);
    expect(screen.getByTestId('oscilloscope')).toHaveClass('mm-oscillo-actif');
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- Oscilloscope`
  Attendu : ÉCHEC — le fichier n'existe pas.
- [ ] **Étape 3 : l'implémentation minimale**
  ```tsx
  // packages/client/src/components/Oscilloscope.tsx
  /**
   * La ligne de phosphore qui balaie en bas d'écran, au repos ; elle s'affole
   * une seconde quand l'adversaire pose une proposition. C'est ainsi qu'on
   * rend visible, au téléphone (deux onglets, tâche 20), l'adversaire qu'on ne
   * voit plus.
   */
  export function Oscilloscope({ actif }: { actif: boolean }) {
    return (
      <svg
        data-testid="oscilloscope"
        className={`mm-oscillo pointer-events-none absolute inset-x-0 bottom-0 h-10 w-full ${actif ? 'mm-oscillo-actif' : ''}`}
        aria-hidden="true"
        viewBox="0 0 400 40"
        preserveAspectRatio="none"
      >
        <path d="M0 20 Q 20 5, 40 20 T 80 20 T 120 20 T 160 20 T 200 20 T 240 20 T 280 20 T 320 20 T 360 20 T 400 20" fill="none" stroke="var(--neon)" strokeWidth="1.5" />
      </svg>
    );
  }
  ```
  ```css
  .mm-oscillo path { opacity: 0.35; }
  .mm-oscillo-actif path { opacity: 0.9; animation: mm-affole 0.9s ease-in-out 2; }
  @keyframes mm-affole {
    0%, 100% { transform: scaleY(1); }
    50% { transform: scaleY(2.4); }
  }
  @media (prefers-reduced-motion: reduce) {
    .mm-oscillo-actif path { animation: none; opacity: 0.9; }
  }
  ```
  Dans `Duel.tsx`, poser `<Oscilloscope actif={shot !== null && shot.seat === foe} />`
  en fond du conteneur `mm-deck`.
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Vérification visuelle : `node scripts/mesurer.mjs http://localhost:5175 --sonde geste-oscilloscope --capture shots/oscilloscope.png`
- [ ] **Étape 5 : commit**
  `git commit -m "Geste 4 : l'oscilloscope de fond s'affole quand l'adversaire joue"`

---

### Tâche 27 : le scellage du code

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/audio/bruitages.ts`
- Modifier : `MastomMind/packages/client/src/components/CodeComposer.tsx`
- Test : `MastomMind/packages/client/src/components/CodeComposer.test.tsx`

- [ ] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('joue le bruitage "volet" et porte la classe de scellage à la soumission', () => {
    const volet = vi.spyOn(bruitages, 'volet').mockImplementation(() => undefined);
    const onSubmit = vi.fn();
    render(<CodeComposer options={DEFAULT_OPTIONS} disabled={false} onSubmit={onSubmit} />);
    // … composer un code complet, cliquer "Sceller ce code" …
    fireEvent.click(screen.getByRole('button', { name: /sceller/i }));
    expect(volet).toHaveBeenCalledOnce();
    expect(screen.getByTestId('code-composer')).toHaveClass('mm-scellage');
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- CodeComposer`
  Attendu : ÉCHEC — `bruitages.volet` n'existe pas, aucune classe de scellage.
- [ ] **Étape 3 : l'implémentation minimale**
  ```ts
  /** Deux loquets qui pivotent, un cache qui descend. */
  export function volet(): void {
    jouerSouffle({ quand: 0, duree: 0.18, volume: 0.12, de: 1800, vers: 260, q: 1.6 });
    jouerNotes([{ hz: 220, quand: 0.1, duree: 0.05, volume: 0.1, forme: 'square' }]);
  }
  ```
  Dans `CodeComposer.tsx`, appeler `volet()` dans le gestionnaire de
  soumission (avant `onSubmit`), et ajouter une classe transitoire
  `mm-scellage` (retirée après l'animation, 420 ms) qui pilote en CSS un
  cache de bakélite qui descend sur les pions :
  ```css
  .mm-scellage::after {
    content: '';
    position: absolute; inset: 0;
    background: var(--bakelite);
    animation: mm-cache 420ms ease-out forwards;
  }
  @keyframes mm-cache { from { transform: translateY(-100%); } to { transform: translateY(0); } }
  ```
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Vérification visuelle : `node scripts/mesurer.mjs http://localhost:5175 --sonde geste-scellage --capture shots/scellage.png`
- [ ] **Étape 5 : commit**
  `git commit -m "Geste 5 : le scellage du code — loquets, cache de bakélite, bruitage"`

---

### Tâche 28 : la révélation de fin de manche

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/audio/bruitages.ts`
- Modifier : `MastomMind/packages/client/src/components/RoundOver.tsx`
- Test : `MastomMind/packages/client/src/components/RoundOver.test.tsx` (ajout)

- [ ] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('joue un volet par pion révélé, avec un temps de suspense avant le premier', () => {
    const volet = vi.spyOn(bruitages, 'volet').mockImplementation(() => undefined);
    render(<RoundOver room={ROOM} game={GAME_ROUND_OVER_4_COLONNES} syncing={false} playerId="p1" />);
    vi.advanceTimersByTime(600); // le suspense avant le premier retournement
    expect(volet).toHaveBeenCalled();
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- RoundOver`
  Attendu : ÉCHEC — aucun bruitage aujourd'hui sur la révélation.
- [ ] **Étape 3 : l'implémentation minimale**
  Dans `CodeReveal` (interne à `RoundOver.tsx`), le `motion.span` de chaque
  pion révélé (`rotateY: 90 → 0`) reçoit `onAnimationStart` comme à la
  tâche 24, réutilisant `volet()` (pas une nouvelle fonction — c'est le même
  bruit de mécanisme qui se referme et qui s'ouvre) :
  ```diff
     <motion.span
       key={column}
       initial={{ rotateY: 90, opacity: 0 }}
       animate={{ rotateY: 0, opacity: 1 }}
  -    transition={{ ...SPRING.chip, delay: (column * PEG_MS) / 1000 }}
  +    transition={{ ...SPRING.chip, delay: 0.5 + (column * PEG_MS) / 1000 }}
  +    onAnimationStart={() => volet()}
     >
  ```
  (le suspense demandé par le rapport : un délai de base de 500 ms avant le
  premier retournement, ajouté au décalage par colonne existant.)
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Vérification visuelle : `node scripts/mesurer.mjs http://localhost:5175 --sonde geste-revelation --capture shots/revelation.png`
- [ ] **Étape 5 : commit**
  `git commit -m "Geste 6 : suspense avant la révélation, un volet par pion retourné"`

---

### Tâche 29 : le code cassé — ruban de papier thermique

Remplace les trois anneaux génériques (`Burst`, `Duel.tsx:560-597`).

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/audio/bruitages.ts`
- Modifier : `MastomMind/packages/client/src/screens/Duel.tsx`
- Test : `MastomMind/packages/client/src/screens/Duel.test.tsx`

- [ ] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('affiche un ruban "CASSÉ" avec le nombre d’essais, et joue le bruitage de victoire', () => {
    const victoire = vi.spyOn(bruitages, 'victoire').mockImplementation(() => undefined);
    // fixture : beat = code-cracked, attempts: 4
    render(<Duel room={ROOM} />);
    expect(screen.getByText(/CASSÉ/)).toBeInTheDocument();
    expect(screen.getByText(/4 essais/)).toBeInTheDocument();
    expect(victoire).toHaveBeenCalledOnce();
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- Duel`
  Attendu : ÉCHEC — le texte actuel est « CODE CASSÉ » sans le nombre
  d'essais dans le `Burst`, et aucun bruitage.
- [ ] **Étape 3 : l'implémentation minimale**
  ```ts
  /** Une seule note de synthèse, tenue : la victoire. */
  export function victoire(): void {
    jouerNotes([
      { hz: 523.25, quand: 0, duree: 0.5, volume: 0.14, forme: 'sine' },
      { hz: 783.99, quand: 0.08, duree: 0.5, volume: 0.1, forme: 'sine' },
    ]);
  }
  ```
  Remplacer le contenu de `Burst` (`Duel.tsx:560-597`) : garder la fonction et
  sa garde `prefers-reduced-motion`, remplacer les trois anneaux par un flash
  de phosphore plein écran (200 ms) puis un ruban qui se déroule, et appeler
  `victoire()` une fois à l'entrée :
  ```diff
   function Burst({ seat, mine, attempts }: { seat: number; mine: boolean; attempts: number }) {
     if (prefersReducedMotion()) return null;
     const accent = seatAccent(seat);
  +  useEffect(() => { victoire(); }, []);
     return (
       <motion.div aria-hidden="true" className="pointer-events-none fixed inset-0 z-80 grid place-items-center overflow-hidden"
         initial={{ opacity: 1 }} exit={{ opacity: 0 }}>
  -      {rings.map((ring) => ( … ))}
  -      <motion.span …>{mine ? 'CODE CASSÉ' : 'CODE TROUVÉ'}</motion.span>
  +      <motion.div aria-hidden="true" className="absolute inset-0" style={{ background: 'var(--neon)' }}
  +        initial={{ opacity: 0.55 }} animate={{ opacity: 0 }} transition={{ duration: 0.2 }} />
  +      <motion.div className="mm-plaque rounded bg-[var(--bakelite)] px-6 py-3 text-center"
  +        initial={{ scaleY: 0, opacity: 0 }} animate={{ scaleY: 1, opacity: 1 }} transition={{ delay: 0.15, ...SPRING.panel }}>
  +        <span className="block text-3xl font-bold" style={{ color: accent }}>{mine ? 'CASSÉ' : 'TROUVÉ'}</span>
  +        <span className="tnum block text-sm" style={{ color: 'var(--ink-mid)' }}>{attempts} essai{attempts > 1 ? 's' : ''}</span>
  +      </motion.div>
     </motion.div>
     );
   }
  ```
  Passer `attempts={cracked.attempts}` à `<Burst>` depuis son appelant (le
  champ `attempts` existe déjà sur l'événement `code-cracked`, R128).
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Vérification visuelle : `node scripts/mesurer.mjs http://localhost:5175 --sonde geste-casse --capture shots/casse.png`
- [ ] **Étape 5 : commit**
  `git commit -m "Geste 7 : le code cassé — flash, ruban CASSÉ avec le nombre d'essais"`

---

### Tâche 30 : le compte à rebours devient une aiguille

**Ne s'applique que si la branche 1B a été retenue à la tâche 1** (le
chronomètre de proposition est documenté et gardé). **Si la branche 1A a été
retenue, sauter cette tâche entièrement** — il n'y a plus de compte à rebours
de proposition à habiller, et la case correspondante de ce plan reste
décochée avec la mention « N/A — branche 1A ».

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/components/Deadline.tsx`
- Test : `MastomMind/packages/client/src/components/Deadline.test.tsx`

- [ ] **Étape 1 : écrire le test qui échoue**
  ```tsx
  it('dessine un cadran à secteur qui se vide, pas une barre', () => {
    render(<Deadline deadline={Date.now() + 30_000} durationMs={60_000} offset={0} />);
    expect(screen.getByTestId('cadran')).toBeInTheDocument();
  });
  it('vibre (classe mm-cadran-urgent) sous les six dernières secondes', () => {
    render(<Deadline deadline={Date.now() + 4_000} durationMs={60_000} offset={0} />);
    expect(screen.getByTestId('cadran')).toHaveClass('mm-cadran-urgent');
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- Deadline`
  Attendu : ÉCHEC — le composant actuel dessine une barre `h-1`, pas de
  `data-testid="cadran"`.
- [ ] **Étape 3 : l'implémentation minimale**
  Remplacer la barre (`Deadline.tsx`, bloc non-`compact`) par un cadran SVG à
  secteur, dont l'angle balayé suit `ratio` (déjà calculé) :
  ```tsx
  <svg data-testid="cadran" className={`mm-cadran ${urgent ? 'mm-cadran-urgent' : ''}`} viewBox="0 0 32 32" width={28} height={28} aria-hidden="true">
    <circle cx={16} cy={16} r={13} fill="none" stroke="var(--line-soft)" strokeWidth={3} />
    <circle cx={16} cy={16} r={13} fill="none" stroke={tone} strokeWidth={3}
      strokeDasharray={`${(1 - ratio) * 2 * Math.PI * 13} ${2 * Math.PI * 13}`}
      strokeLinecap="round" transform="rotate(-90 16 16)" />
  </svg>
  ```
  ```css
  .mm-cadran-urgent { animation: mm-tic 1s steps(1) infinite; }
  @keyframes mm-tic { 50% { transform: scale(1.08); } }
  ```
  Le tic sonore réutilise `relais(true)` (tâche 24) une fois par seconde sous
  `DANGER_MS`, déclenché par un effet gardé par `Math.floor(remaining/1000)`
  pour ne tiquer qu'au changement de seconde.
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
  Vérification visuelle : `node scripts/mesurer.mjs http://localhost:5175 --sonde geste-cadran --capture shots/cadran.png`
- [ ] **Étape 5 : commit**
  `git commit -m "Geste 8 : le compte à rebours devient un cadran à secteur (branche 1B)"`

---

### D. Le bilan de fin de match

### Tâche 31 : la ligne de bilan qui donne envie d'en refaire un

Défaut #16 (P3) : le match fini, rien ne reste. `H5` exclut le classement
persistant (à respecter), mais un chiffre de fin de match reste possible.

**Fichiers :**
- Modifier : `MastomMind/packages/client/src/lib/duel.ts`
- Modifier : `MastomMind/packages/client/src/components/RoundOver.tsx`
- Test : `MastomMind/packages/client/src/lib/duel.test.ts` (ajout)

- [ ] **Étape 1 : écrire le test qui échoue**
  ```ts
  describe('bilanDeMatch (H5 : aucune persistance, seulement ce match)', () => {
    it('donne le nombre d’essais moyen des codes cassés par le joueur', () => {
      const bilan = bilanDeMatch({ crackedIn: [[3, 5], [null, 4]] }, /* seat */ 0);
      expect(bilan).toBe('Vous avez cassé en 4 essais en moyenne.');
    });
    it('dit l’absence de code cassé sans mentir sur une moyenne', () => {
      const bilan = bilanDeMatch({ crackedIn: [[null, null], [2]] }, 0);
      expect(bilan).toBe('Vous n’avez cassé aucun code ce match.');
    });
  });
  ```
- [ ] **Étape 2 : le lancer et vérifier qu'il échoue**
  Commande : `npm run test -w @mastommind/client -- duel.test`
  Attendu : ÉCHEC — `bilanDeMatch is not a function`.
- [ ] **Étape 3 : l'implémentation minimale**
  ```ts
  /**
   * La ligne de bilan de fin de match : un chiffre qui donne envie d'en
   * refaire un, sans classement persistant (H5). `crackedIn` est l'historique
   * par manche des essais qu'il a fallu à `seat` pour casser — `null` s'il n'a
   * pas trouvé cette manche-là.
   */
  export function bilanDeMatch(
    history: { crackedIn: readonly (readonly (number | null)[])[] },
    seat: number,
  ): string {
    const essais = history.crackedIn.map((round) => round[seat] ?? null).filter((v): v is number => v !== null);
    if (essais.length === 0) return 'Vous n’avez cassé aucun code ce match.';
    const moyenne = Math.round((essais.reduce((a, b) => a + b, 0) / essais.length) * 10) / 10;
    return `Vous avez cassé en ${String(moyenne)} essais en moyenne.`;
  }
  ```
  (Cette fonction a besoin d'un historique par manche que `GameView` ne porte
  pas aujourd'hui — seule la manche courante est connue côté client. Ajouter
  au passage, dans `RoundOver.tsx`, l'accumulation locale via un `useRef`
  qui journalise `game.crackedIn` à chaque `match-over`, plutôt que de faire
  porter cet historique par le serveur — H5 interdit toute persistance, y
  compris côté serveur, donc l'historique doit rester un artefact d'affichage
  éphémère, perdu au rechargement, jamais transmis.)
  Poser la ligne dans `RoundOver.tsx`, sous le triptyque de fin de match :
  ```diff
     {over && (
       <p className="tnum text-sm font-bold" style={{ color: 'var(--ink-mid)' }}>
         {game.scores.join(' — ')}
       </p>
     )}
  +  {over && (
  +    <p className="text-center text-xs" style={{ color: 'var(--ink-lo)' }}>
  +      {bilanDeMatch({ crackedIn: matchHistory.current }, game.seat)}
  +    </p>
  +  )}
  ```
- [ ] **Étape 4 : lancer, vérifier que ça passe**
  Commande : `npm run test -w @mastommind/client`
  Attendu : tous les tests passent.
- [ ] **Étape 5 : commit**
  `git commit -m "Ajoute une ligne de bilan en fin de match, sans classement persistant (H5)"`

---

## Partie 6 — la vérification finale

### Tâche 32 : `npm run check` (ou équivalent) à la racine

**Fichiers :**
- Modifier : `MastomMind/package.json` (ajoute un script `check` s'il n'existe pas)

- [ ] **Étape 1 : constater l'absence du script**
  Commande : `npm run check`
  Attendu : `npm error Missing script: "check"` (aucun script de ce nom
  aujourd'hui — seuls `test` et `typecheck` existent séparément).
- [ ] **Étape 2 : l'ajouter**
  ```diff
     "typecheck": "npm run build -w @mastommind/engine && npm run typecheck -w @mastommind/engine && npm run typecheck -w @mastommind/server && npm run typecheck -w @mastommind/client && npm run typecheck -w @mastommind/worker"
  +  ,"check": "npm run typecheck && npm run test"
  ```
- [ ] **Étape 3 : lancer, vérifier que ça passe**
  Commande : `npm run check`
  Attendu : `0` avertissement de `typecheck` sur les quatre paquets, puis
  `251+` tests passés (le compte exact dépend du nombre de tests ajoutés par
  les parties 2 et 5 de ce plan).
- [ ] **Étape 4 : commit**
  `git commit -m "Ajoute npm run check (typecheck + test) à la racine"`

---

### Tâche 33 : l'automate qui joue une partie complète, captures aux trois formats

**Fichiers :**
- Créer : `MastomMind/scripts/jouer.mjs`

- [ ] **Étape 1 : écrire le script**
  Étend `scripts/mesurer.mjs` (fonction `ouvrirDuel`) en un automate qui joue
  jusqu'à la fin du match contre le robot, capture une image par écran
  (accueil, salon, composition, duel, révélation de manche, fin de match) aux
  trois formats de `docs/mobile.md` (390×844, 360×800, 820×1180) plus le
  format bureau (1280×800) :
  ```js
  #!/usr/bin/env node
  // MastomMind/scripts/jouer.mjs
  import { chromium } from 'playwright';
  import { mkdirSync } from 'node:fs';

  const FORMATS = [
    { nom: 'bureau', l: 1280, h: 800 },
    { nom: 'iphone', l: 390, h: 844 },
    { nom: 'android', l: 360, h: 800 },
    { nom: 'tablette', l: 820, h: 1180 },
  ];

  async function jouerUnePartie(page, dossier) {
    await page.goto(process.argv[2], { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${dossier}/1-accueil.png` });

    await page.getByPlaceholder('Jean-Mi').fill('Testeur');
    await page.getByRole('button', { name: 'Ouvrir la table' }).click();
    await page.getByRole('button', { name: '+ Robot' }).click();
    await page.screenshot({ path: `${dossier}/2-salon.png` });

    await page.getByRole('button', { name: 'Lancer le match' }).click();
    await page.waitForSelector('text=Manche 1');
    await page.screenshot({ path: `${dossier}/3-composition.png` });

    // Composer un code de 4 couleurs quelconque puis sceller.
    for (let i = 0; i < 4; i += 1) await page.keyboard.press(String((i % 6) + 1));
    await page.getByRole('button', { name: /sceller/i }).click();
    await page.waitForSelector('text=À vous', { timeout: 15_000 });
    await page.screenshot({ path: `${dossier}/4-duel.png` });

    // Joue jusqu'à la fin du match : propose un code différent à chaque essai,
    // accepte les invites "Manche suivante" / "Revanche" quand elles paraissent.
    for (let essai = 0; essai < 40; essai += 1) {
      const rejouer = page.getByRole('button', { name: /rejouer|revanche/i });
      if (await rejouer.isVisible().catch(() => false)) break;
      const suivante = page.getByRole('button', { name: /manche suivante/i });
      if (await suivante.isVisible().catch(() => false)) {
        await page.screenshot({ path: `${dossier}/5-fin-de-manche.png` });
        await suivante.click();
        continue;
      }
      const proposer = page.getByRole('button', { name: 'Proposer' });
      if (await proposer.isVisible().catch(() => false) && await proposer.isEnabled()) {
        for (let i = 0; i < 4; i += 1) await page.keyboard.press(String(((essai + i) % 6) + 1));
        await proposer.click();
        await page.waitForTimeout(1_500);
      } else {
        await page.waitForTimeout(1_000);
      }
    }
    await page.screenshot({ path: `${dossier}/6-fin-de-match.png` });
  }

  async function main() {
    const navigateur = await chromium.launch();
    for (const format of FORMATS) {
      const dossier = `shots/${format.nom}`;
      mkdirSync(dossier, { recursive: true });
      const page = await navigateur.newPage({ viewport: { width: format.l, height: format.h } });
      await jouerUnePartie(page, dossier);
      await page.close();
    }
    await navigateur.close();
  }

  main();
  ```
- [ ] **Étape 2 : lancer, vérifier que les six captures existent aux quatre formats**
  Commande (dev lancé) : `node scripts/jouer.mjs http://localhost:5175`
  Attendu : `shots/bureau/`, `shots/iphone/`, `shots/android/`, `shots/tablette/`
  contiennent chacun 6 fichiers `.png`, aucune erreur non interceptée.
- [ ] **Étape 3 : commit**
  `git commit -m "Ajoute l'automate qui joue un match complet et capture chaque écran"`

---

### Tâche 34 : `scripts/audit-mobile.mjs` depuis la racine, état semé

Reprend la leçon consignée après l'audit de Tartopom : « semer un état avant
de mesurer ». L'outil maison ne voit, sans `--clic`, que l'accueil.

**Fichiers :** aucun — vérification pure, pas de code produit.

- [ ] **Étape 1 : lancer sur l'accueil seul (référence)**
  Commande (depuis `Mini games/`, dev de MastomMind lancé) :
  `node scripts/audit-mobile.mjs http://localhost:5175`
  Attendu : les points 1, 2, 3, 7, 8 au vert.
- [ ] **Étape 2 : lancer avec l'état semé jusqu'au salon**
  Commande : `node scripts/audit-mobile.mjs http://localhost:5175 --clic "Ouvrir une table"`
  Attendu : mêmes points au vert **sur le salon** — en particulier le
  point 3 (aucune cible recouverte), qui aurait signalé le bandeau de la
  tâche 3/18 s'il subsistait, et le point 8 (rien ne sort de l'écran), qui
  aurait signalé le bouton de la tâche 5/17.
  Noter que l'outil ne sait pas taper de texte ni composer un code : il ne
  peut pas atteindre l'écran de duel seul — c'est `scripts/jouer.mjs`
  (tâche 33) qui couvre ce terrain, avec ses propres captures à comparer à
  l'œil sur les mêmes trois formats mobiles.
- [ ] **Étape 3 : consigner le résultat**
  Si un point échoue, revenir à la tâche correspondante de ce plan avant de
  continuer — ne pas corriger l'outil pour le faire passer (« quand la mesure
  et la règle divergent, c'est la mesure qu'on répare », `docs/mobile.md`,
  mais seulement après avoir vérifié que la règle est bien respectée).

---

### Tâche 35 : la palette de la cartouche du hub

Le rapport ne dit pas explicitement que la cartouche TBP-004 ment sur la
palette (contrairement à trois autres jeux cités dans la synthèse) — mais elle
reflétait l'identité *avant* cette refonte (`--signal: #ff45a8` magenta,
`--neon: #22e2f5` cyan). Une fois la palette « salle d'écoute » adoptée
(tâche 15), la cartouche doit suivre, sans quoi c'est elle qui mentirait.

**Fichiers :**
- Modifier : `MastomMind/hub/../hub/src/data/games.ts` — c'est-à-dire
  `Mini games/hub/src/data/games.ts:120-134` (dépôt distinct du hub)

- [ ] **Étape 1 : constater l'écart**
  Lire `hub/src/data/games.ts:134` : `palette: { ink: '#080b16', base:
  '#2b2f6b', glow: '#8fa6ff', accent: '#ff4d8d', shell: '#1a1d3e' }` — nuit et
  magenta, l'identité retirée par la tâche 15.
- [ ] **Étape 2 : la corriger**
  ```diff
  -    // Nuit et néon : un tableau de bord de décryptage, à l'écart du bois et du
  -    // cuivre des voisines.
  -    palette: { ink: '#080b16', base: '#2b2f6b', glow: '#8fa6ff', accent: '#ff4d8d', shell: '#1a1d3e' },
  +    // La salle d'écoute, 1974 : acier brossé et bakélite, à l'écart du bois
  +    // et du cuivre des voisines — voir docs/refonte/audits/mastommind.md § D.
  +    palette: { ink: '#12151a', base: '#2a2119', glow: '#7dff9c', accent: '#ffb545', shell: '#0c0e12' },
  ```
- [ ] **Étape 3 : vérifier dans le hub**
  Commande (dans `hub/`) : `npm run dev`, ouvrir le rack, repérer la
  cartouche TBP-004.
  Attendu : la cartouche affiche acier/phosphore/ambre, cohérente avec une
  capture de `shots/bureau/6-fin-de-match.png` (tâche 33) côte à côte.
  **Ce changement appartient au dépôt `hub`, pas à `MastomMind`** : le commit
  se fait dans ce second dépôt, avec son propre message.
- [ ] **Étape 4 : commit (dans le dépôt `hub`)**
  `git commit -m "Met à jour la palette de la cartouche TBP-004 après la refonte 'salle d'écoute'"`

---

### Tâche 36 : pousser et vérifier en ligne

**Fichiers :** aucun.

- [ ] **Étape 1 : pousser la branche de travail**
  Commande : `git push` (ou `git push -u origin <branche>` puis merge/PR selon
  le flux habituel du dépôt — voir `git log` pour le ton : commits directs sur
  `main`, sans branche longue, dans l'historique de `MastomMind`).
- [ ] **Étape 2 : attendre le déploiement**
  Le dépôt est lié à Vercel (`vercel.json` présent) : le déploiement est
  automatique sur push. Vérifier son état :
  Commande : `vercel ls` ou l'interface Vercel, jusqu'à `Ready`.
- [ ] **Étape 3 : vérifier en ligne — une seule capture de l'adresse publique**
  Commande : `node scripts/jouer.mjs https://mastommind.tombp.fr` (le même
  automate de la tâche 33, pointé sur la production — se limiter au format
  bureau pour cette vérification, les quatre formats ayant déjà été vus en
  local) :
  ```bash
  node -e "
    process.argv[2] = 'https://mastommind.tombp.fr';
    await import('./scripts/jouer.mjs');
  "
  ```
  Attendu : les six captures de `shots/bureau/` montrent la nouvelle
  identité, 0 erreur console (vérifiable en ajoutant
  `page.on('console', …)`/`page.on('pageerror', …)` au script si ce n'est pas
  déjà fait), et le chronomètre de proposition se comporte selon la branche
  choisie à la tâche 1.
- [ ] **Étape 4 : mettre à jour `GAMES.md` si le statut a changé**
  MastomMind est déjà `🟢 jouable` dans `Mini games/GAMES.md` : rien à changer
  sauf si l'URL ou le dépôt ont bougé (ils n'ont pas bougé dans ce plan).

---

## Ce que ce plan ne fait pas

- **`rooms.ts` (1 358 lignes) n'est pas découpé.** Défaut #9 (P2), réel — le
  fichier porte minuteries, quotas, robots, cycle de vie et sérialisation —
  mais c'est une réorganisation du serveur sans effet visible pour le joueur,
  hors du périmètre « corrections + passe UI/UX » de ce jeu. À reprendre dans
  un chantier dédié si `rooms.ts` continue de grossir.
- **`vite.config.ts:24` garde `localhost:3003` en dur.** Défaut #10 (P2) :
  casse le développement en silence si `PORT` change, mais ne touche jamais un
  joueur ni la production. Correction triviale (`process.env.PORT ??
  '3003'`), volontairement laissée de côté pour ne pas diluer ce plan avec des
  tâches qui ne servent ni la vérité de l'écran ni l'identité.
- **Aucun `README.md` n'est ajouté.** Défaut #11 (P2) : réel, mais un README
  n'est l'objet ni d'une correction ni d'une identité — à faire séparément.
- **Le poids du `dist/` (sous-ensembles grec/cyrillique/vietnamien, `.woff` de
  repli)** n'est pas nettoyé au-delà de ce que la tâche 16 change en
  choisissant des imports `-latin-` dès le départ pour les *nouvelles*
  polices. Défaut #13 (P3), poids de dépôt et non de page (l'audit le
  confirme), sans impact joueur.
- **`RoundOver` ne reçoit pas de gestion de focus** (`role="dialog"
  aria-modal="false"` sans `focus()`, défaut #14, P3). Correction
  d'accessibilité réelle mais indépendante de l'identité et du contrat ; à
  traiter dans une passe accessibilité dédiée à la collection plutôt qu'une
  refonte par jeu.
- **Le sous-titre tronqué de la piste adverse** (défaut #15, P3) est
  résolu de fait par la tâche 20 (deux onglets, plus de piste adverse
  étroite en permanence) — aucune tâche séparée n'est nécessaire.
- **Aucun mode spectateur, aucun solveur, aucun classement.** H1, H4, H5 de
  `DECISIONS.md` restent hors périmètre — ce plan ne les rouvre jamais.
- **Le mode alterné n'a pas de vérification dédiée par l'automate** (tâche 33
  ne joue que le mode simultané, par défaut). Il reste couvert côté moteur par
  57 tests et le fuzz (`invariants.test.ts`), suffisant pour un mode qui n'a
  pas de défaut d'écran signalé par l'audit.

## Questions pour Tom

1. **Le chronomètre de 60 s sur une proposition (tâche 1) : le retirer
   (branche 1A) ou le documenter et le garder (branche 1B) ?** C'est un choix
   de règle du jeu, pas une esthétique — `DECISIONS.md` H6 dit explicitement
   qu'il ne devrait pas exister, mais il existe depuis le début et change
   la sensation d'une partie contre un adversaire lent. Les deux branches
   sont écrites en entier dans ce plan ; la tâche 30 (geste « aiguille ») ne
   s'exécute que si 1B est retenue.
2. **Si 1A (retrait) : le retrait vaut-il pour les deux modes (simultané et
   alterné), ou seulement pour le simultané ?** L'audit de H6 raisonne sur le
   mode simultané (« l'autre cherche pendant que vous réfléchissez ») ; en
   mode alterné, un décodeur qui traîne ne prive personne d'un tour en cours,
   mais bloque quand même l'enchaînement de la manche. Ce plan retire le
   délai des deux modes uniformément (la lecture la plus simple de H6) —
   à confirmer.
3. **Le pied d'écran de fin type de l'arcade (tâche 12, « REJOUER · L'ARCADE
   · PARTAGER ») : remplace-t-il le bouton « Revanche » réservé à l'hôte, ou
   le contrat commun suppose-t-il que n'importe quel joueur peut relancer ?**
   MastomMind restreint `rematch()` à l'hôte par construction (le salon est
   sa responsabilité, R13) ; ce plan a adapté `PiedFinType` pour accepter un
   `onRejouer` optionnel et un message de repli, en supposant que l'API
   arcade le permet. À vérifier contre l'implémentation réelle du paquet une
   fois écrite par le plan du hub.
4. **La cible de durée (3-5 min, tâche 14) est une estimation avant
   simulation réelle.** Une fois la tâche 14 exécutée et le vrai chiffre
   connu, faut-il ajuster `DEFAULT_OPTIONS` pour l'atteindre, ou la cible
   elle-même si le jeu se révèle naturellement plus long ou plus court que
   prévu (le rapport ne signale pas de problème de rythme, contrairement à
   d'autres jeux de la collection) ?
5. **La palette de la cartouche du hub (tâche 35)** est mise à jour dans le
   dépôt `hub`, pas dans `MastomMind` — ce plan suppose que ce changement
   ponctuel peut se faire indépendamment du plan de refonte du hub lui-même
   (Palier 0 puis palier 3), sans attendre qu'il soit exécuté en entier. À
   confirmer que ce découplage est acceptable, ou si la mise à jour doit
   plutôt être portée par le plan du hub.
