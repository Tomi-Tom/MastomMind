# MastomMind — Décisions et périmètre

Journal des arbitrages. Une ou deux phrases par point : ce qu'on a décidé, et
pourquoi. Les règles opposables sont dans `RULES.md` ; ici on explique.

---

## 1. Arbitrages de conception

**D1 — Deux joueurs, exactement.** Tout le jeu est bâti sur la symétrie de deux
sièges (`0` et `1`) : le score, les vues, l'arbitrage. Aucune abstraction « n
joueurs » n'est introduite « au cas où », elle coûterait partout sans servir
nulle part.

**D2 — Le mode simultané est le défaut.** Le Mastermind en ligne classique
condamne un joueur à regarder l'autre réfléchir ; en duel, personne n'attend
jamais. Le mode alterné reste disponible pour qui veut la version historique.

**D3 — Les couleurs sont des index, pas des teintes.** Le moteur ne manipule que
`0..couleurs-1` ; nommage, palette, motifs d'accessibilité et ordre d'affichage
appartiennent au client (R4, R5). Cela rend le moteur testable sans UI et permet
de changer de thème sans toucher aux règles.

**D4 — `mark` est publique.** C'est la fonction que tout le monde voudra tester,
rejouer et réutiliser ; on l'expose comme API de premier rang plutôt que comme
détail interne du moteur (R25).

**D5 — Les doublons sont autorisés par défaut.** C'est ce qui rend le marquage
intéressant et piégeux ; l'option `doublons: false` existe pour les parties
courtes et pédagogiques.

**D6 — `sanitizeOptions` corrige le nombre de couleurs, pas la longueur du
code.** Quand `doublons` est faux et que `couleurs < colonnes`, on relève les
couleurs (R19) : l'hôte a choisi une longueur de code volontairement, la
contrainte doit céder sur le paramètre le moins visible.

**D7 — Le code composé est figé.** Un codeur ne peut jamais modifier son code
après soumission (R114) : sans cela, un serveur ou un client malveillant
pourrait jouer un « Mastermind adaptatif » et rendre le code introuvable.

**D8 — Le serveur arbitre le temps, avec un compteur monotone.** L'égalité
parfaite au même numéro de proposition est tranchée par l'ordre d'arrivée côté
serveur (R75, R76) ; les horloges clientes ne sont jamais consultées, et un
compteur strictement croissant supprime le cas « exactement simultané ».

**D9 — Une manche nulle se rejoue et ne consomme rien.** Un « meilleur des 3 »
doit désigner un vainqueur ; laisser un nul consommer une manche permettrait un
match sans gagnant (R94).

**D10 — Le forfait ne fabrique pas de manches gagnées.** Un abandon termine le
match en faveur du présent, mais laisse le score tel quel (R138) : le tableau
final ne doit pas mentir sur ce qui a été joué.

**D11 — Arrêt anticipé du temps 2 en mode alterné.** Le second décodeur s'arrête
dès qu'il ne peut plus ni battre ni égaler le score du premier (R84) : jouer des
essais sans enjeu ne sert qu'à faire attendre.

**D12 — Le premier codeur du mode alterné est tiré au sort puis alterne.**
Chercher en second donne une information sur l'objectif à battre ; on partage
cet avantage manche après manche (R79).

**D13 — Le code du temps 1 est révélé dès la fin du temps 1.** Il ne renseigne
en rien sur le code du temps 2, et le décodeur mérite de voir tout de suite ce
qu'il cherchait (R82).

**D14 — Chacun voit toutes les propositions faites sur son propre code.** Il en
connaît déjà la solution, la fuite est nulle, et c'est ce qui rend le duel
lisible et tendu (R105).

**D15 — `viewFor` est le seul chemin de sortie de l'état.** Le serveur n'envoie
jamais l'état brut (R100) : une seule fonction à auditer, une seule à tester
pour garantir que le code cherché ne fuit pas.

**D16 — Le `ready` des deux joueurs déclenche la manche suivante.** On préfère
un enchaînement explicite à un compte à rebours automatique : le code révélé
doit pouvoir être lu et discuté (R97).

**D17 — 60 secondes de reconnexion, état gelé.** Une coupure réseau ne doit pas
coûter une partie ; passé le délai, le match est perdu par forfait pour éviter
qu'une table reste bloquée indéfiniment (R135, R138).

**D18 — Le moteur est pur, immuable et rejouable à graine.** `applyAction` ne
lit ni horloge ni entropie ambiante (R143) ; toute partie est reproductible à
partir de sa graine et de sa suite d'actions, ce qui rend les bugs
reproductibles.

**D19 — L'état est du JSON simple.** Aucune classe, aucune fonction, aucun
cycle (R147) : persistance, transport et instantané de test deviennent triviaux.

**D20 — Les erreurs de protocole ne coûtent rien.** Une action illégale lève
sans consommer d'essai ni de manche (R121) : c'est un défaut de client, pas un
coup joué.

**D21 — Les options sont figées pour tout le match.** Changer la longueur du
code entre deux manches rendrait le score incomparable ; une nouvelle
configuration impose une nouvelle partie (R14).

**D22 — Les indices sont affichés triés.** Bien placés d'abord, mal placés
ensuite, jamais alignés sur les colonnes (R32, R33) : l'ordre ne doit jamais
pouvoir être lu comme une information positionnelle.

**D23 — Le robot réfléchit comme un humain et a trois niveaux.** Il jouait
toutes les 0,7 s un coup quasi optimal et gagnait un duel simultané en 4 s :
imbattable, et la course n'avait plus de sens. Il prend désormais 8 à 40 s par
essai selon ce qui reste à trouver, et ses niveaux se distinguent par le
raisonnement (oublis, erreurs plausibles), jamais par la vitesse, pour qu'on le
batte en jouant mieux et non en cliquant plus vite (R152 à R155). Le défaut est
`joueur`, au niveau d'un humain qui raisonne à la main.

**D24 — Un battement de cœur qui ne casse rien.** La surveillance d'une
connexion ne s'arme qu'au premier `ping` qu'elle envoie, et un `ping` refusé
compte comme une réponse : le nouveau client parle à l'ancien Worker, et
l'ancien client au nouveau, sans qu'aucun ne soit coupé à tort (R135 bis).

---

## 2. Hors périmètre

**H1 — Plus de deux joueurs.** Le jeu est un duel ; ni table à trois, ni mode
équipe, ni spectateur jouant. Les tournois multi-joueurs, s'ils arrivent un
jour, seront un enchaînement de duels, pas un changement du moteur.

**H2 — Codes à cases vides.** Toutes les positions d'un code sont remplies (R8).
Autoriser un « trou » doublerait la combinatoire du marquage pour un gain de jeu
nul.

**H3 — Indices positionnels.** Le moteur ne dira jamais *où* se trouve un bien
placé : il ne rend que deux nombres (R30). C'est la règle du Mastermind, et
c'est tout l'intérêt de la déduction.

**H4 — Solveur automatique.** Pas d'assistant, pas de suggestion de coup, pas de
filtrage des candidats restants côté client. Un solveur transformerait le duel
en course de clics.

**H5 — Classement persistant.** Ni Elo, ni ligue, ni historique de saison. Le
score existe le temps d'un match ; aucune donnée de joueur n'est conservée
au-delà de la partie.

**H6 — Chronomètre par proposition.** Aucune limite de temps sur un coup. En
mode simultané, la pression du temps existe déjà — l'autre cherche pendant que
vous réfléchissez — et un compte à rebours punirait la réflexion, qui est le
jeu.

(Vérifié : `TIMEOUT_OF` dans `packages/server/src/rooms.ts` n'arme aucune
minuterie pour `'guess'`. Seules `compose` et `ready` — composer un code,
enchaîner une manche — restent bornées à 60 s, pour qu'une table ne reste pas
figée si un joueur s'absente.)

Réclamer la manche (R73 bis, R81 bis, 13 novembre 2026) ne contredit pas H6 :
aucune horloge ne court sur un coup tant que l'adversaire, qui n'a plus rien à
jouer, ne la réclame pas, et seulement après deux minutes sans proposition.
C'est le garde-fou qui manquait : sans lui, un joueur connecté qui ne jouait
plus figeait la table pour toujours.

Vérifié de nouveau le 13 novembre sur `main` : aucune échéance sur `'guess'`,
et le Worker (`packages/worker/src/index.ts`) appelle `wireGame` de
`@mastommind/server`, donc le même `RoomManager`. Le chronomètre de 60 s vu en
production vient d'un Worker déployé avant le 8 septembre : il disparaît au
prochain `npm run deploy -w @mastommind/worker`.
