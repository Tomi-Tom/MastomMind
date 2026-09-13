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




## Où en est-on

**Vague 1 terminée le 13 septembre 2026** (lancée le 8, mise en pause le
même jour, reprise le 13). Le périmètre de cette vague pour ce dépôt : les
parties 1, 2 et 4 du plan (corrections qui rendent le jeu vrai, socle de test
de rendu, rythme), soit les tâches 1 à 8 et 14. Les parties 3, 5 et 6 (paquet
commun, identité et motion, vérification finale) forment la **vague 2, qui
attend la publication de `@tombp/arcade`** — aucune de ses tâches n'a été
commencée.

**Commits de la vague 1**, dans l'ordre (chacun est une tâche du plan,
testée ; les cases correspondantes sont cochées dans `plan.md`) :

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
- `b2b5fc1` Donne au fuzz des vainqueurs le même délai que ses lots, il expirait à 5 s — hors plan, pour que `npm test` racine soit vert

**État à la fin de la vague :** `npm run typecheck` et `npm test` verts à la
racine (146 tests moteur, 53 serveur, 57 client), plus 4 tests de scripts
(`node --test scripts/mesurer.test.mjs scripts/simuler-duree.test.mjs`).
Durée d'un match par défaut, mesurée par simulation (tâche 14) : **4,5 min en
moyenne**, médiane 4,7, p10–p90 3,4 – 5,5 — dans la cible, les réglages par
défaut ne changent pas.

**Écarts entre le plan et le code, consignés ici plutôt que corrigés en
silence :**

- Tâche 8 : le plan interrogeait `getByRole('img')` comme s'il n'y en avait
  qu'un par ligne ; les pions de `ColourChip` portent le même rôle. Le test
  cible le seul `img` qui ne nomme pas de colonne. Et `globals: false` prive
  Testing Library de son démontage automatique : `setupTests.ts` pose
  `afterEach(cleanup)`.
- Les comptes de tests du plan (« 52 existants », « 55 passed ») étaient
  décalés de deux : le client en avait 54 avant la tâche 8, 57 après.
- Tâche 30 (vague 2) : sans objet, la branche 1A a été retenue à la tâche 1.


## Reprendre

1. La vague 2 commence à la tâche 9 (`plan.md`, partie 3) dès que
   `@tombp/arcade` est publié (voir `synthese-collection.md` et
   `decisions.md`) ; les parties 5 et 6 suivent dans l'ordre du plan.
2. Continuer tâche par tâche, avec `superpowers:executing-plans` : le test
   d'abord, un commit par tâche, `npm run check` toutes les cinq tâches
   (il n'existe pas encore : c'est la tâche 32), push à la fin.
3. Rien n'est en attente sur le disque : l'arbre de travail est propre à la
   fin de la vague 1.
