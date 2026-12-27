# MastomMind

**TBP-004** · Le Mastermind en duel, à deux. Chacun compose un code de couleurs et tente de casser
celui de l'autre, en une ou plusieurs manches.

- En ligne : https://mastommind.tombp.fr
- Statut : jouable, affiché dans l'arcade (https://arcade.tombp.fr)
- Dépôt : https://github.com/Tomi-Tom/MastomMind

## Reprendre en 2 minutes

Prendre **Node 24**. `package.json` annonce « 20 ou plus », mais Vitest, jsdom et Wrangler, dans les
versions verrouillées, demandent au moins 22.22.

```bash
npm install
npm run dev          # salon local sur le port 3003 + page sur http://localhost:5175
```

`npm run dev` compile le moteur, puis lance les deux ensemble. Séparément : `npm run dev:server`
et `npm run dev:client`. Pour jouer seul, l'hôte ajoute un robot au salon.

Avant de livrer :

```bash
npm run check              # types, tests, construction
npm run smoke:ws           # une partie complète de bout en bout
```

`npm run smoke:endurance` garde une connexion ouverte six minutes. `npm run smoke:persistence`
vérifie qu'une table survit à un redémarrage : elle se lance en deux temps, `-- pose` puis, le worker
relancé, `-- reprends` (voir l'en-tête de `packages/server/src/smoke-persistence.ts`). Pour mesurer la mise en page
au navigateur (Playwright, avec `npm run dev` lancé) :
`node scripts/mesurer.mjs http://localhost:5175 --sonde bandeau-score` (autres sondes :
`bouton-lancer`, `paysage-grille`). `node scripts/simuler-duree.mjs` estime la durée des parties.

## Où est quoi

```
packages/
  engine/   les règles et le marquage, en TypeScript pur : hasard et heure sont fournis de l'extérieur
  server/   le salon : manches, délais, arbitrage, robot. Partagé avec le worker
  worker/   le salon en production (Cloudflare Worker + Durable Object)
  client/   la page (React, Vite, Tailwind)
scripts/    mesures
docs/       règles numérotées et décisions
vendor/     copie figée du paquet commun @tombp/arcade
```

À ouvrir en premier :

- **Règles** : `packages/engine/src/game.ts` (déroulé), `mark.ts` (pions bien et mal placés), `rules.ts` (options)
- **Ce que chacun a le droit de voir** : `packages/engine/src/views.ts`
- **Réseau** : `packages/engine/src/protocol.ts` (messages et délais), `channel.ts` (connexion)
- **Serveur** : `packages/server/src/rooms.ts` (tables), `wire.ts` (branchement des messages)
- **Production** : `packages/worker/src/index.ts`, `store.ts` (sauvegarde), `porte.ts` (sites admis, débit)
- **Page** : `packages/client/src/main.tsx`, `App.tsx`, puis `screens/Home.tsx`, `Lobby.tsx`, `Duel.tsx`
- **État côté page** : `packages/client/src/lib/store.ts` et `queue.ts`
- **Décor et styles** : `packages/client/src/train/`, `packages/client/src/styles.css`

## Comment ça marche

1. Le joueur valide un essai : la page envoie `game:guess` par WebSocket (une connexion qui reste
   ouverte) sur `/ws`. Le code secret est parti plus tôt avec `game:submit-code`.
2. **Le serveur marque l'essai**, départage les joueurs et fait avancer la manche.
3. Chacun reçoit sa vue, fabriquée par `viewFor` : c'est le seul chemin de sortie de l'état, et le code
   adverse n'y figure pas tant que la manche court.

**Options.** Mode simultané (par défaut : les deux cherchent en même temps) ou alterné ; 1, 3, 5 ou 7
manches ; 3 à 6 colonnes ; 4 à 8 couleurs ; 8 à 15 essais ; couleurs répétables ou non. Le serveur
corrige les combinaisons impossibles.

**Délais.** 60 s pour composer son code (tiré au hasard sinon). Aucun chronomètre sur un essai, mais on
peut réclamer la manche si l'adversaire ne joue plus depuis 2 min.

**État.** Les tables sont dans un seul Durable Object (un petit serveur à exemplaire unique chez
Cloudflare), qui les écrit dans son stockage : elles **survivent à un redéploiement**.

**Coupure.** La partie se fige 60 s ; le joueur qui revient reprend sa place grâce au jeton gardé dans
son navigateur (`mastommind.tokens`). Au-delà, il perd par forfait.

**Robot.** Trois niveaux, choisis par l'hôte. Il ne voit que ce que verrait un joueur, et prend
volontairement son temps pour répondre.

## L'univers et le téléphone

**Le téléphone a ses propres écrans**, dans `packages/client/src/poche/` (et `../lib/telephone.ts` pour savoir si l'on est sur un téléphone).
L'ordinateur et la tablette gardent les leurs.

**Un seul téléphone** : `packages/client/src/lib/local.ts` fait jouer à deux dans la page, sans serveur ni réseau, et
reprend la partie après un rechargement. Adresse directe : `#/local`.

« Le Train de nuit » : le hall d'une gare, puis un wagon-restaurant au couchant ; les résultats
s'affichent sur un tableau des arrivées. Polices Antonio, Encode Sans Semi Condensed et Courier Prime.

Sur grand écran, la scène est dessinée en 1920 × 1080 puis mise à l'échelle
(`packages/client/src/train/geometrie.ts`). Le téléphone, la tablette debout et les petites fenêtres ont
leurs propres écrans, dans `packages/client/src/poche/` : `packages/client/src/lib/telephone.ts` choisit.

## Vérifications

Chaque envoi sur `mobile` lance `.github/workflows/verifier.yml` : règles, types, construction, puis une
machine par ligne de `verifs/plan.txt`, qui joue au jeu dans un navigateur muet et garde ses captures.

## Mise en ligne

- **La page part toute seule** : chaque push sur `main` est reconstruit par Vercel (`vercel.json`).
- **Le serveur se déploie à la main**, après `npx wrangler login` une fois :

```bash
npm run build -w @mastommind/engine && npm run deploy -w @mastommind/worker
```

Santé du serveur : https://mastommind-salon.yamstom-worker.workers.dev/health

Variables (noms seulement) : `VITE_CHANNEL_URL` (adresse du serveur, posée dans `vercel.json`),
`ORIGINES` (sites admis, dans `packages/worker/wrangler.jsonc`), `PORT` (salon local) ; pour les
essais, `MASTOMMIND_BOT_DELAY_MS`, `MASTOMMIND_HOLD_MS`, `MASTOMMIND_CHANNEL_URL`.

## Pièges connus

- **Le port 5175 est aussi celui de Bataillotom** : ne pas lancer les deux jeux en même temps.
- Ne jamais envoyer l'état brut à un joueur, toujours passer par `viewFor` (décision D15), sinon le
  code secret fuit.
- Si le protocole change, page et worker doivent partir ensemble : Vercel ne déploie pas le worker.
- `packages/worker/src/porte.test.ts` n'est lancé par aucune commande : le worker n'a pas de script `test`.
- Changer une fiche au hub ne change rien ici tant que l'archive de `vendor/` n'est pas remplacée.

## Documentation

- [docs/RULES.md](docs/RULES.md) : les règles numérotées (R1 à R156, propriétés P1 à P8), écrites avant
  le code et citées par les tests
- [docs/DECISIONS.md](docs/DECISIONS.md) : les choix, et ce qui est volontairement laissé de côté

Les sons sont fabriqués par le code (`packages/client/src/audio/moteur.ts`) : aucun fichier audio.
