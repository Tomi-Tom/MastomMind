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

**Vague 1, lancée le 8 septembre 2026 et mise en pause le même jour.** Le
périmètre de cette vague pour ce dépôt : les parties 1, 2 et 4 du plan (corrections qui rendent le jeu vrai, socle de test de rendu, rythme). Les parties 3, 5 et 6 (paquet commun, identité et motion, vérification finale) forment la vague 2, qui attend la publication de `@tombp/arcade`.

**Commits terminés dans cette vague** (chacun est une tâche du plan, testée) :

- `27b263d` Fait tourner les tests client dans npm test racine (52 tests oubliés)
- `74abc33` Retire le chronomètre de proposition, contraire à DECISIONS.md H6

**Travail en cours au moment de la pause**, non commité, laissé tel quel sur le
disque de Tom (`git status` au moment de la pause) :

```
     M package-lock.json
     M package.json
     M packages/client/src/App.tsx
     M packages/client/src/screens/Duel.tsx
    ?? scripts/
```


## Reprendre

1. Lire `plan.md`, repérer la première tâche dont le commit n'est pas dans la
   liste ci-dessus (les messages de commit nomment ce qu'ils font).
2. Regarder le travail en cours : s'il correspond à cette tâche, le terminer
   (test, typecheck, commit) ; sinon le mettre de côté.
3. Continuer tâche par tâche, avec `superpowers:executing-plans` : le test
   d'abord, un commit par tâche, `npm run check` toutes les cinq tâches, push
   à la fin.
4. Les parties qui adoptent `@tombp/arcade` attendent que le paquet soit
   publié (voir `synthese-collection.md` et `decisions.md`).
