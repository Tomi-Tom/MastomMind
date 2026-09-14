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
`vendor/tombp-arcade-0.1.0.tgz`, déclaré en `file:` dans
`packages/client/package.json`. C'est ce qui a débloqué la partie 3.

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


## Reprendre

1. La suite est la **partie 5 C du plan, tâche 23** : les huit gestes
   signature, un par tâche, chacun avec son bruitage.
2. **Un trou dans le plan, à combler avant la tâche 23** : celle-ci écrit
   dans `packages/client/src/audio/bruitages.ts` et appelle un `jouerNotes`
   privé, mais aucune tâche ne crée ce fichier ni cette fonction. Le modèle
   est `Tartotom/packages/client/src/audio/bruitages.ts` (le plan le désigne
   déjà comme source, section « Ce qui a été lu ») : `jouerNotes` et
   `jouerSouffle` s'y recopient tels quels — ils n'utilisent du moteur que
   `reveiller()`, `bus()` et `bruitBlanc()`, tous trois déjà en place.
3. Chaque geste demande aussi une vérification visuelle par capture
   Playwright, via une sonde à écrire dans `scripts/mesurer.mjs`. Ce n'est
   pas mécanique : cela suppose d'amener le jeu à l'état voulu (une table à
   deux joueurs) avant la capture.
4. Continuer tâche par tâche, avec `superpowers:executing-plans` : le test
   d'abord, un commit par tâche, `npm run check` toutes les cinq tâches,
   push à la fin.
5. Rien n'est en attente sur le disque : l'arbre de travail est propre.
