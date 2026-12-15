# MastomMind

Le Mastermind en duel, à deux. Chacun compose un code secret, chacun tente de
casser celui de l'autre ; le match se joue en plusieurs manches.

**En ligne :** sur l'arcade [arcade.tombp.fr](https://arcade.tombp.fr).

## Ce qui distingue cette version

- **Deux modes** : *simultané*, où les deux joueurs cherchent en même temps et
  le plus rapide l'emporte, et *alterné*, chacun son tour.
- **Une table réglable** : match en 1, 3, 5 ou 7 manches, code de 3 à 6
  colonnes, 4 à 8 couleurs, 8 à 15 essais, couleurs répétables ou non. Les
  options sont assainies par le serveur : une partie ne démarre jamais sur une
  combinaison impossible.
- **Le secret reste secret.** Le serveur arbitre le marquage et ne transmet à
  chaque joueur que ce qu'il a le droit de voir.

## Commandes

```bash
npm install
npm run dev        # salon local + client sur http://localhost:5175
npm run build      # moteur puis client
npm test           # moteur, serveur, client
npm run check      # typecheck + tests + build
npm run smoke:ws   # partie complète de bout en bout sur WebSocket
```

## Structure

```
packages/engine/   Les règles et le marquage. TypeScript pur, aléa injecté.
packages/server/   L'autorité : salons, manches, minuteries, arbitrage.
packages/client/   L'affichage.
packages/worker/   Le salon en production : Worker Cloudflare + Durable Object.
docs/RULES.md      Les règles numérotées (R1…R156, propriétés P1…P8).
docs/DECISIONS.md  Les arbitrages, et ce qui est volontairement hors périmètre.
```

## Comment c'est tenu

`docs/RULES.md` précède le code : chaque règle est atomique et vérifiable, et
les tests la citent par son numéro. Le moteur ne connaît ni `Math.random` ni
l'horloge : l'aléa et le temps lui sont injectés, ce qui rend chaque partie
rejouable à l'identique dans les tests.
