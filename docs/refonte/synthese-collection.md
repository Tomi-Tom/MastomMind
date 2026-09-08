# La refonte — synthèse de l'audit du 8 septembre 2026

Onze jeux et le hub ont été audités le même jour, chacun par un agent qui a lu
le code, lancé les tests, joué une vraie partie au navigateur (plusieurs
contextes pour les multijoueurs) et mesuré ce qu'il avançait. Les douze
rapports complets sont dans [`audits/`](audits/), avec leurs chiffres et leurs
captures ; la référence Purble Place qui sert de base à Tartopom v2 est dans
[`audits/reference-purble-place.md`](audits/reference-purble-place.md).

Ce document dit ce qui en ressort, ce qu'on décide, et dans quel ordre.

## Le tableau

| Jeu | Note | Priorité | Le défaut qui commande la refonte |
|---|---|---|---|
| **Tartopom** | 5/10 | **refonte totale de la boucle et de l'écran** | La règle centrale est inerte six services durant (`simultanes: 1`), le premier geste n'est ni expliqué ni possible, la commande à comparer bouge avec l'objet comparé |
| **Wolfenstom 3D** | 5,5 | refonte UI/UX | 69,5 % des pixels quasi noirs, arme tenue invisible (97,9 % de noir), courbe de difficulté inversée (×20 au niveau 30), tout en anglais |
| **Puzzlotom** | 5,5 | corrections P0 puis refonte UI/UX | Le multijoueur ne fonctionne pas (fantôme de glissement jamais effacé, `clearGhost` sans appelant) ; « pièces tournées » rend le puzzle infinissable |
| **Lutom** | 6 | corrections de rythme puis refonte UI/UX | 497 jets et ~50 min par défaut, voile du dé qui masque la table 65 % du temps ; pas un cheval dans « les petits chevaux » |
| **Rafalotom** | 6 | réglage + refonte UI/UX | Saut tapoté de 18,55 px sous des blocs de 32 px, verrou n°1 infranchissable (45/45 robots), aucun test ne traverse un niveau |
| **Belotom** | 6,5 | refonte UI/UX | Les cartes ne portent pas leur rang (A, 10, 7 : trois images identiques), le pli recouvre le joueur d'en face |
| **Motustom** | 6,5 | refonte UI/UX | Le client jette `payload.events` : riposte muette, compteur qui ment, aucun son |
| **Hub** | 6,5 | refonte de la mise en page rack + fiche | Le pitch est masqué sous 1080 px, la fiche recouvre le rack à 7 tailles sur 12, reflet sous le texte à 1,57:1 |
| **Rythmotom** | 7 | corrections + refonte de l'écran de jeu | Calibration impossible au clavier ; 8,5 s de vide avant la première note ; `_local/` versionné contre ce que disent les docs |
| **MastomMind** | 7,5 | corrections ciblées + passe UI/UX | Un chronomètre de 60 s existe dans le serveur contre `DECISIONS.md` ; verdict de 9 px et 5 px sans chiffre |
| **Bataillotom** | 7,5 | refonte UI/UX + corrections | « ATTENDEZ » affiché pendant la fenêtre de tap ; pseudo de l'hôte jamais envoyé ; aucune mise en page de bureau |
| **Yamstom** | 7,5 | refonte UI/UX | Rien ne se passe : pas un son, fin de partie dans une carte de 240 px, thème sombre qui annule l'identité |

## Ce que les douze rapports disent ensemble

**Les moteurs sont bons, les écrans ne le sont pas.** Douze fois sur douze, le
rapport dit « le moteur est pur, testé, juste » puis « la traduction état →
affichage n'est testée par rien ». Belotom, Bataillotom, Motustom, Puzzlotom,
Yamstom, Lutom : plusieurs milliers de lignes de `.tsx` sans un test de rendu.
Les P0 de Motustom, Puzzlotom, Bataillotom et Tartopom vivent tous là, et tous
étaient invisibles depuis des suites de 200 à 680 tests verts. C'est la leçon
de `signature-de-rerendu` étendue à la collection : **chaque refonte inclut des
tests de rendu** (jsdom + testing-library), ciblés sur ce qui décide si un
bouton est vivant, ce qu'un bandeau affirme, et ce que le joueur voit de
l'adversaire.

**Trois jeux jettent ce que le serveur leur envoie.** Motustom (`events`),
Puzzlotom (`events`), Bataillotom (`standIn`), Yamstom (l'ordre de diffusion).
Le serveur calcule, filtre, transmet ; le client ne lit pas. C'est pour cela que
ces jeux sont muets : il n'y a aucun point d'accroche pour un son ou une
annonce. Rebrancher l'écran sur le flux existant est le premier chantier de
chacune de ces refontes, avant tout dessin.

**Aucun jeu n'a de son, sauf Tartopom et Rythmotom.** Un jeu de dés, un jeu de
cartes qui claquent, une bataille où l'on tape : silence. Le hub non plus. Le
son entre dans le système commun (bouton, volume partagé) et chaque refonte
livre ses bruitages, synthétisés au `AudioContext` comme Tartopom l'a montré,
sans un octet d'asset.

**Les identités sont nommées et pas dessinées.** « Table du soir », « carnet
de famille », « cartouches PS1 » : les concepts existent dans un README ou dans
`games.ts`, et l'écran montre un dégradé et du verre flou. Trois cartouches du
hub mentent même sur la palette du jeu. Chaque rapport propose une direction
complète (concept, palette, typographie, huit gestes de motion) ; elles sont
reprises ci-dessous et deviennent le cahier des charges des refontes.

**Le rythme n'a jamais été mesuré.** Lutom livre son réglage le plus long des
huit possibles ; Belotom coûte 92 s de temps machine par donne ; Tartopom fait
26 s par gâteau pendant six services. Chaque plan de refonte fixe une durée
cible de partie et la mesure par simulation avant de toucher à l'écran.

**Deux alertes hors refonte, à traiter tout de suite :**

- **Rythmotom versionne `_local/`** : 429 fichiers, 15 Mo, dont un index qui
  nomme des bandes-son commerciales, alors que README, `GAMES.md` et
  `locales.ts` affirment le contraire. Le build ne les livre pas, mais le dépôt
  les contient. À sortir de l'historique avant toute autre chose.
- **`GAMES.md` est faux sur Rafalotom** : le jeu est en ligne, le dépôt existe,
  le hub y renvoie. À corriger.

## Le système commun : `@tombp/arcade`

Les onze jeux ramènent au hub, par neuf implémentations différentes. Le hub a
proposé un contrat, il est retenu tel quel : **le cadre est commun, l'intérieur
est libre.**

1. **L'identifiant `TBP-0xx` est le fil** : sur la cartouche, l'accueil du jeu,
   l'écran de fin, le titre d'onglet.
2. **Un écran d'accueil type, « le dos de la boîte »** : même gabarit que la
   fiche du hub, rempli par la palette du jeu, avec le pitch de `games.ts`
   comme source unique.
3. **Un lien retour unique** : losange + ARCADE, 44 px, en haut à gauche, sur
   l'accueil, la pause et la fin, pointant sur `arcade.tombp.fr/#TBP-0xx` pour
   rouvrir sur la bonne cartouche sans attract ni boot.
4. **Un bouton de son identique**, qui partage `localStorage:tombp.volume`
   entre le hub et les jeux.
5. **Une transition en deux moitiés** : le hub écrase le tube en un point,
   chaque jeu le rouvre à l'inverse en 320 ms.
6. **Un écran de fin type** : le verdict en un mot, le chiffre, trois lignes,
   puis toujours `REJOUER · L'ARCADE · PARTAGER`, et la même signature.

Le paquet vit dans `hub/packages/arcade` et se publie comme dépendance
`file:` ou git de chaque jeu ; il porte aussi le socle de test de rendu et le
synthétiseur de bruitages de base, pour que personne ne les réécrive.

## Les identités retenues

Chaque rapport a proposé une direction. Elles sont cohérentes entre elles (une
matière, un lieu, une heure) et distinctes les unes des autres. On les retient
comme cahier des charges ; le détail est dans chaque rapport, section D.

| Jeu | Concept | Palette (dominante · accent) | Typographie |
|---|---|---|---|
| Tartopom | **Le service du dimanche matin** — la boutique à sept heures, vitrine vide, four chaud, file sur le trottoir | noyer `#241C18` · crème `#F7EEDC` · faïence `#3C6E8F` · laiton | Bree Serif · Fraunces · DM Mono |
| Belotom | **La dernière table, après la fermeture** — le café fermé, une table sous la suspension, l'ardoise en feuille de score | salle `#151A18` · feutre `#28483C` · laiton `#C98F3C` · craie · cerise | Bricolage Grotesque · Instrument Serif · DM Mono |
| Wolfenstom | **La chaufferie, à la lampe** — la lampe est sur l'arme, la lumière glisse du laiton au givre étage après étage | fonte `#12100E` · laiton `#D9903C` · veilleuse `#5FA8C7` · rouille | Jost · Space Mono |
| Lutom | **L'hippodrome de poche, dimanche quinze heures** — un jouet de tôle lithographiée, casaques, cloche, ardoise de cotes | turf `#0E3B2E` · tôle crème · ardoise · laiton · vermillon | Archivo Black · Archivo |
| MastomMind | **La salle d'écoute, 1974** — acier brossé, bakélite, oscilloscope, voyants qui chauffent | acier `#12151a` · bakélite · phosphore `#7dff9c` · ambre | Space Mono · Inter Tight · Oswald |
| Bataillotom | **Le bar de Corte, une heure du matin** — le zinc rayé, le néon qui grésille, Cyrnos et Bastia | zinc `#1A1614` · comptoir · néon `#E8613C` · vert-de-gris | Bebas Neue · Inter Tight · Space Mono |
| Yamstom | **Le tapis et le carnet, sous la suspension** — feutre usé, gobelet de cuir, carnet quadrillé, stylo en travers | `#0F1A15` · feutre `#1F4636` · papier `#F2E7CF` · rouge · ambre | Fraunces · Outfit · JetBrains Mono |
| Motustom | **Le plateau, à 20 h 05** — un mur de volets mécaniques, chaque bonne lettre allume une ampoule | studio `#0A1230` · antenne `#132A6B` · enseigne `#E0332B` · ampoule `#F5C518` | Oswald · Archivo Black |
| Puzzlotom | **La boîte ouverte, un dimanche de novembre** — feutre sur noyer, la boîte en carton à côté, pièces épaisses | nuit `#14100C` · feutre `#2E4A3A` · noyer · carton `#E8DCC8` · laiton | Fraunces · Instrument Sans · IBM Plex Mono |
| Rafalotom | **La coulée de nuit** — une fonderie traversée pendant la coulée, décor en découpe noire, le héros jade seul objet froid | `#0b0a10` · scorie · coulée `#ff8a1e` · étincelle · braise ; jade au héros | Chakra Petch · IBM Plex Mono |
| Rythmotom | **La borne d'écoute de minuit** — le meuble d'arcade gardé, un oscilloscope à phosphore à la place du vide | encre `#04060F` · phosphore `#7CF9D0` · néon · alerte · brûlure | Zen Dots · Chakra Petch · Bungee |
| Hub | **Cartouches PS1 × frutiger aero**, gardé — la fiche cesse d'être une vitre posée sur le rack | inchangée | inchangée |

## L'ordre

Le budget est celui d'une personne. On ne mène pas douze refontes de front.

**Palier 0 — les alertes et le socle** (petit, débloque tout) :
`_local/` hors de l'historique de Rythmotom ; `GAMES.md` corrigé ; le paquet
`@tombp/arcade` écrit et posé dans le hub ; la mise en page du hub réparée.

**Palier 1 — Tartopom v2.** Le seul chantier « à zéro ». Conception dans
[`01-tartopom-v2-conception.md`](01-tartopom-v2-conception.md).

**Palier 2 — les P0 qui rendent des jeux faux, en corrections courtes** avant
leur refonte : Puzzlotom (fantôme, rotation), Lutom (réglage par défaut, voile
du dé), Rafalotom (saut, verrou 1), Bataillotom (« ATTENDEZ », pseudo de
l'hôte), Motustom (riposte, compteur), MastomMind (chronomètre contre
`DECISIONS.md`), Rythmotom (calibration clavier). Chacun tient en une session
et remet le jeu d'accord avec ce qu'il promet.

**Palier 3 — les refontes UI/UX, une par une**, dans l'ordre du rapport
gain/effort : Yamstom (identité déjà écrite, moteur sain), Motustom (rebrancher
le flux, puis les volets), Belotom (les cartes d'abord), Bataillotom, Lutom,
MastomMind, Puzzlotom, Wolfenstom, Rythmotom, Rafalotom.

Chaque palier a son plan dans [`plans/`](plans/), écrit pour être exécuté tâche
par tâche, tests de rendu compris, et poussé quand il est vert.
