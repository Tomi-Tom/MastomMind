# Ce qui reste à trancher avant d'exécuter

Les douze plans de [`plans/`](plans/) totalisent 437 tâches. Chacun se termine
par ses propres « questions pour Tom » ; ce document ne garde que celles qui
**changent ce qu'on construit**, et celles qui traversent plusieurs plans. Le
reste se lit dans chaque plan au moment de l'exécuter.

## Les décisions transversales

**1. Le paquet `@tombp/arcade` fait autorité par le plan du hub.** Les onze
autres plans ont supposé son API d'après la synthèse ; le plan du hub l'a
fixée. Les écarts à aligner à l'exécution, sans rien redécider :
`<DosDeBoite id>` est le nom de l'écran d'accueil (Lutom disait
`EcranAccueil`), `<Rideau sens>` est la transition (Bataillotom supposait
`useTransitionArcade()`), et **`<EcranFin>` doit accepter un contenu libre**
sous ses trois lignes : Yamstom (classement à six), Bataillotom (six lignes),
Lutom (podium), Puzzlotom (deux boutons de rejeu), Rythmotom (frise des ratés)
en ont tous besoin. C'est une ligne à ajouter au plan du hub, tâche B, avant
d'exécuter quoi que ce soit d'autre.

**2. Distribution du paquet.** Le plan du hub recommande **npm public sous le
scope `@tombp`** (libre, vérifié), parce que `file:` ne survit pas à douze
dépôts séparés et qu'un dépôt git privé n'est pas lisible par le build Vercel.
Le repli est un dépôt public miroir `Tomi-Tom/arcade`. À confirmer.

**3. `_local/` hors de l'historique de Rythmotom.** C'est une action
destructive (sauvegarde, `git filter-repo`, `push --force-with-lease`) que le
plan décrit pas à pas et que tu lances toi-même. Bonne nouvelle : un seul
commit l'a introduit (`236d319`), à trois commits de la tête, la réécriture est
courte. Le `.gitignore:17-30` porte une justification écrite qu'on renverse :
la relire avant.

**4. Une seule clé de volume, `tombp.volume`.** Le hub réglait musique et
bruitages séparément ; le paquet commun n'a qu'un curseur. Couper coupera tout.

## Tartopom v2 (six questions, plan de 53 tâches)

1. **Tapis automatique** (retenu) avec tapis à la main dans la répétition
   seulement. Faut-il l'offrir aussi aux services 1 à 3 ?
2. **La carte qui se retournait au service 10** disparaît (une commande fixe
   ne peut pas se retourner sans démentir la loi 1). Le service 10 perd sa
   seule difficulté non-motrice ; le plan propose trois remplacements.
3. **Trois bougies** gardées ; la patience du client est affichée mais **ne
   coûte rien**. Décorative ou sanctionnante ?
4. **Le catalogue tombe à 4 formes et 4 parfums** : trèfle, fleur, citron,
   myrtille, abricot, framboise, caramel disparaissent, trois recettes changent
   de nom. C'est un choix d'écriture.
5. **Le service 6 monte deux leviers à la fois** dans la table de la
   conception (glaçages 2→3 et moules 2→3). Décaler le glaçage au 7 ?
6. **Le moule suit la molette puis se verrouille** avec un clac visible, plutôt
   qu'un emporte-pièce sur moule neutre. À confirmer.

## Les décisions par jeu qui changent une règle

| Jeu | Décision | Ce que le plan fait par défaut |
|---|---|---|
| MastomMind | Le chronomètre de 60 s contredit `DECISIONS.md` H6 : le retirer ou le documenter | Les deux branches sont écrites ; retrait recommandé |
| Puzzlotom | « Pièces tournées » : retirer l'option ou l'implémenter côté client | Retrait exécuté, implémentation esquissée |
| Lutom | `victoireUnCheval: true` par défaut change la règle (on ne rentre plus tous ses chevaux), pas seulement la durée | Appliqué, avec trois formules au salon qui annoncent leur durée |
| Belotom | Défaut 1 000 → 501 points ; le thème quatre couleurs devient-il le défaut ? | 501 appliqué, quatre couleurs reste une option |
| Wolfenstom | Cumul des améliorations plafonné (retenu) ou sac vidé ; « ELIMINATE ALL HOSTILES » supprimé (retenu) ou rendu vrai | Plafond, suppression |
| Rafalotom | Saut minimal relevé à 36 px (retenu) ou blocs abaissés ; musique CC0 gardée et créditée, ou synthèse | Saut relevé, musique gardée avec `CREDITS.md` |
| Yamstom | Thème sombre : redessiné en « carnet de nuit » (retenu) ou retiré | Redessiné |
| Rythmotom | Calibration obligatoire avant la première partie, ou optionnelle plus visible | Optionnelle, plus visible |
| Motustom | Source des définitions pour le mot manqué en fin de partie (rien dans le dépôt) | Repli sans définition |

## Ce que les plans ont laissé dehors, à dessein

Une progression solo contre robots (Bataillotom), un mode contre-la-montre
(Rafalotom), le poids de déploiement de Rythmotom (93 Mo), le second transport
dormant de Motustom (900 lignes), le tiroir d'inventaire de Wolfenstom, et
`docs/verdict.md` de Rafalotom, qui est un jugement à écrire, pas du code.
Chacun est nommé en fin de plan avec sa raison.
