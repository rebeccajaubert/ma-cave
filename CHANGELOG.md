# Journal des modifications

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), versionnement [sémantique](https://semver.org/lang/fr/) :
`MAJEUR.MINEUR.CORRECTIF`. Le numéro de version est défini dans `version.js` (voir README, « Publier une version »).

## [Non publié]

## [1.4.0] - 2026-12-11

### Modifié
- **Import Excel recentré sur l'inventaire** : l'app ne lit plus que la liste actuelle de vos vins. Les feuilles d'achats, de sorties, de factures, de comparaison, et un ancien stock déjà contenu dans une autre feuille sont laissés de côté. Sur un fichier de suivi comme celui d'exemple : 99 vins et 1 564 bouteilles au lieu de 138 vins et 1 420 bouteilles.
- **Seulement ce qui décrit le vin** : domaine, couleur, région, appellation, classement, parcellaire, millésime, format… et le nombre de bouteilles. Les colonnes de comptabilité (stocks passés, achats, factures, casse, écarts, fournisseur, notes de facture) ne sont plus importées, et la section « Autres informations de votre fichier » disparaît.
- **Écran « Voici ce que j'ai compris » plus simple** : une phrase (« J'ai trouvé 99 vins · 1 564 bouteilles dans la feuille « Inventaire 2026 ». »), trois exemples, ce qui est gardé et les feuilles laissées de côté. Le détail des feuilles et des colonnes est derrière « Corriger ce que j'ai compris ».
- **Ré-importer un fichier à jour** : « Remplacer mon inventaire par ce fichier » (après confirmation, avec « Annuler ») ou « Ajouter seulement les nouveaux vins ». La confirmation prévient si le fichier n'indique aucun nombre de bouteilles, ou s'il dépasse les 5000 vins que peut garder l'inventaire.
- **Mon inventaire** : vins groupés par domaine avec leur nombre de bouteilles, pastille de couleur, vins épuisés repliés sous « Plus en stock » ; le retour depuis un vin revient au même endroit de la liste.
- Une colonne « Quantité », « Nb bouteilles » ou « Stock » donne maintenant le nombre de bouteilles.

### Corrigé
- **Deux formats du même vin** (75 cl et magnum) ne sont plus fusionnés : le Sancerre Charlouise 2023 retrouve ses 144 bouteilles en 75 cl à côté de ses 3 magnums.
- Deux lignes du même vin dans une même feuille additionnent leurs bouteilles au lieu de n'en garder qu'une.

## [1.3.0] - 2026-12-07

### Ajouté
- **Mon inventaire** (menu → *Mes données* → *Mon inventaire*, ou le bouton après un import) : la liste de tous vos vins importés d'Excel, avec leur **nombre de bouteilles**, une **recherche** (nom, appellation, région, année…) et, en touchant un vin, sa **fiche en lecture** avec toutes les informations de votre fichier. Le nombre de bouteilles se corrige avec **−** et **+**. L'inventaire est séparé de la cave : les bouteilles n'y sont pas rangées.
- **Import Excel** : le **nombre de bouteilles** est repris du fichier (colonne « Stock physique » quand elle est remplie, sinon « Stock théorique »), et **toutes les autres colonnes** (stock initial, achats, sorties, factures, prix…) sont gardées dans la fiche de lecture. Les feuilles d'historique (achats, sorties) ne s'additionnent jamais au nombre de bouteilles. « Changer » permet de choisir la colonne du nombre de bouteilles.
- **Fichier déjà importé** : ré-importer votre fichier met à jour les vins déjà dans le catalogue avec leur nombre de bouteilles et leurs informations, sans toucher à un nombre que vous avez déjà corrigé ; « Annuler » remet les vins comme avant.

### Modifié
- **Import Excel** : l'écran « Voici ce que j'ai compris » explique maintenant les lignes qui ne deviennent pas un vin : les lignes **regroupées** (le même vin figure plusieurs fois, par exemple dans l'inventaire et dans les achats) et les lignes **ignorées** car sans nom de vin (lignes vides, titres, frais de port, totaux).

## [1.2.0] - 2026-12-06

### Ajouté
- **Ma fiche** (menu → *Réglages* → *Ma fiche*) : chacun choisit sa fiche. On peut **cacher** ou **afficher** un champ, le **renommer**, changer l'**ordre** (▲ ▼), **ajouter ses propres champs** (par exemple « Cuvée », 12 au plus), choisir les champs qui **s'ajoutent au nom affiché** (« Pommard – Les Charmots ») et **revenir à la fiche d'origine** (les champs ajoutés sont alors cachés, pas effacés : on peut les réafficher). Deux champs ne peuvent pas porter le même nom. Nom et Couleur restent toujours là.
- Un champ caché ou retiré **garde ses valeurs** : elles restent dans les fiches et dans les sauvegardes, et un champ caché les montre de nouveau dès qu'il est réaffiché.
- La **photo** et la **voix** suivent la fiche : elles ne remplissent que les champs affichés et lisent les champs ajoutés par leur nom.
- Les **sauvegardes** contiennent aussi la disposition de la fiche ; une ancienne sauvegarde se restaure toujours, sans toucher à la disposition de l'appareil.
- **Importer mon Excel** : la liste de vos vins, déjà notée dans un tableau Excel (`.xlsx`) ou CSV, devient votre **catalogue**. L'app comprend seule la disposition du fichier (lignes de titre, plusieurs feuilles, factures laissées de côté), avec l'aide de l'IA si la lecture automatique est activée, ou sans elle (« Sans l'IA »). Avant de rien écrire, l'écran « Voici ce que j'ai compris » montre le nombre de vins, des exemples, les feuilles et les colonnes utilisées, et les champs qui seront ajoutés à la fiche (« Classement », « Parcellaire »…) ; on peut tout corriger. Après « Importer », **Annuler** retire exactement ces vins et remet la fiche comme avant. Aucune bouteille n'est ajoutée à la cave, et les quantités du fichier ne sont pas reprises. Un ancien Excel (`.xls`), un fichier Numbers ou illisible, ou trop gros (plus de 15 Mo) donne un message clair.
- **Mon catalogue** (menu → *Réglages* → *Mon catalogue*) : le nombre de vins du catalogue, « Importer un autre fichier » et **Vider le catalogue** (après confirmation, avec « Annuler » juste après). 5 000 vins au plus.
- **Suggestions dans la fiche** : en tapant le nom d'un vin, une liste propose, juste sous le champ Nom, les vins déjà dans la cave et ceux du catalogue. En toucher un remplit les champs encore vides (couleur, millésime, appellation, région, champs ajoutés…), jamais ceux que vous avez déjà saisis ; le prix et « À boire » ne sont repris que pour le même millésime. Pas de liste quand on modifie une bouteille existante.
- **Une annonce, une seule fois**, à l'ouverture de l'app pour ceux qui l'utilisent déjà : « Importer mon Excel » ouvre *Mon catalogue*, avec un grand bouton pour choisir le fichier, ou « Plus tard » (jamais en même temps que le rappel de sauvegarde).
- Au premier lancement, la **bienvenue** propose aussi « Importer mon Excel ».
- Dans le menu, **« Importer mon Excel »** en tête de *Mes données*, avec une pastille « Nouveau » jusqu'au premier fichier choisi.
- Les **sauvegardes** contiennent aussi le catalogue ; à la restauration, le message dit si le catalogue sera remplacé, et une copie de sécurité est gardée même quand le téléphone n'a qu'un catalogue (sans bouteille).

### Modifié
- Dans la fiche d'une bouteille, la ligne **« À boire »** vient maintenant juste après **« Millésime »**.
- La **recherche** trouve aussi l'année « À boire », le prix, la note et les champs ajoutés.
- Le formulaire de la fiche présente maintenant **un champ par ligne** : il est plus long à faire défiler sur un téléphone.
- Sous le champ **Nom**, la liste de propositions du clavier est remplacée par la nouvelle liste de suggestions : elle cherche le **début des mots** (« chat marg » trouve « Château Margaux »), à partir de 2 lettres, et montre 6 vins au plus. Un morceau pris au milieu d'un mot (« arg ») ne trouve plus Margaux.
- Vos sauvegardes contiennent maintenant aussi votre catalogue de vins. Les anciennes sauvegardes se restaurent toujours.

## [1.1.3] - 2026-12-03

### Modifié
- **Dictée sans information utile** : quand l'IA ne trouve rien à mettre dans la fiche, l'écran dit « Je n'ai pas trouvé d'information à ajouter dans la fiche. », puis « Voici ce que j'ai compris : » avec le texte entendu, puis propose de réessayer avec « Reparler » ou de remplir la fiche à la main. Le bouton « Remplir la fiche » n'est plus affiché dans ce cas (il reste caché dans la page). Il reste visible quand on écrit soi-même le texte (micro absent ou refusé).

## [1.1.2] - 2026-12-02

### Modifié
- **Ajout à la voix plus direct** : après « J'ai fini », la fiche se remplit toute seule et l'écran intermédiaire « J'ai compris » (texte + bouton « Remplir la fiche ») n'est plus affiché. Il réapparaît seulement quand il faut écrire à la main (micro refusé ou absent, erreur de lecture).

## [1.1.1] - 2026-12-02

### Modifié
- Nettoyage interne : tous les commentaires du code sont retirés (il se suffit à lui-même). Aucun changement visible dans l'application.
- Les petits fichiers relais laissés à la racine pour la version 1.0.0 sont supprimés (`app.js`, `lib.js`, `db.js`, `scan.js`, `style.css`) : un téléphone encore en 1.0.0 doit d'abord passer par la page `maj.html`. Les fiches et les réglages ne sont pas touchés.
- Exports inutiles retirés dans `js/`. Aucun changement de comportement.

## [1.1.0] - 2026-12-02

### Ajouté
- **Changer la disposition, en direct sur la maquette** (menu → *Rangement de la cave* → **Changer la disposition**) : un petit menu propose **L'entrée**, **Les dimensions** ou **Les casiers** ; la maquette s'affiche alors avec seulement les boutons utiles. Chaque appui se voit tout de suite ; **Enregistrer** garde tout d'un coup, **Annuler** remet tout comme avant. Le **texte écrit au sol** (« La Cave de Verdelot » par défaut) se change dans l'écran *Rangement de la cave*.
  - **L'entrée** : devant ou au fond ; on voit le texte au sol et « Entrée » passer à l'autre bout, et les noms gauche / droite s'échanger.
  - **La cave sur mesure** (*Les dimensions*) : largeur, longueur et hauteur sous le haut de la voûte, avec − / + par 10 cm ou en tapant la valeur (« 5,3 »). Les casiers contre un mur le suivent ; quand la longueur change, seul le mur du fond bouge. La voûte reste une voûte : en demi-cercle quand la hauteur le permet, plus plate pour une cave basse. Par défaut, les dimensions d'aujourd'hui (5,20 × 6,60 m, 3,34 m sous la voûte) : la maquette ne change pas après la mise à jour.
  - **Les casiers** : toucher un casier (ou le choisir dans une liste), le déplacer ▲ ▼ ◀ ▶ par 10 cm et le **tourner** d'un quart de tour, le long de la cave ou en travers (contre le mur du fond, par exemple). Deux casiers dos à dos (l'îlot) se déplacent ensemble avec « Avec celui de derrière ».
  - **Limites claires** : un casier reste dans la cave, ne chevauche pas un autre, garde 60 cm de passage devant lui (deux casiers peuvent se rejoindre dans un coin), ne bouche pas l'entrée et ne touche pas la voûte. Le message nomme le casier (« Le casier « Mur droit » sortirait de la cave »). C'est vrai aussi pour un casier agrandi dans *Rangement de la cave*.
- **Ajouter ou retirer des casiers**, de tout type (cases maçonnées, casiers métalliques, alvéoles, caisses), 12 au plus : **+ Ajouter un casier** le pose à la première place libre, puis la maquette s'ouvre pour le placer. **Retirer ce casier** est refusé tant qu'il contient une bouteille (« Voir ces bouteilles », « Vider le casier ») ; un casier vide se retire avec « Annuler » juste après.
- **Chaque casier a un nom** (« Sous l'escalier »), visible sur la maquette, dans la barre du bas, les fiches et les listes. Les quatre casiers d'origine gardent leurs noms tant qu'on ne les change pas ; un casier ajouté dont on efface le nom s'appelle « Casier 5 », « Casier 6 »…
- Barre du bas : jusqu'à 4 casiers, un bouton chacun ; au-delà, **« Casiers ▴ »** ouvre la liste des casiers.
- Les bouteilles suivent toujours leur casier, qu'on le déplace ou qu'on le tourne. La colonne 1 est la plus proche de l'entrée (casier en long) ou la plus à gauche pour qui regarde le casier (en travers) : si l'entrée change de bout, les **numéros** de colonne s'inversent partout (fiche, liste, « Vider une colonne », séparations), les bouteilles ne bougent pas. De même, « gauche » et « droite » se disent toujours pour qui entre : avec l'entrée au fond, les noms des casiers d'origine et l'ordre de la barre du bas s'échangent.
- **Les noms mal compris par la photo ou la voix sont corrigés avant que vous vérifiiez la fiche** : nom, appellation, région et cépage. L'app se fie d'abord aux corrections que vous avez déjà faites à la main, puis aux bouteilles déjà dans votre cave, puis à un dictionnaire de départ (appellations, cépages, régions, domaines), utile même dans une cave encore vide.
  - Quand l'app est sûre, elle corrige toute seule et le champ clignote ; une ligne dessous dit « Corrigé (j'avais compris « … ») », propose d'autres écritures et un bouton **Remettre** (un seul toucher).
  - Quand elle hésite, elle garde ce qui a été compris et propose « Vouliez-vous dire ? » avec des boutons, ou **Non, garder**. Un nom juste absent du dictionnaire (« Château Gloria », « Pétrus ») ne déclenche pas de question pour un voisin lointain. Choisir une proposition, ou **Remettre** / **Non, garder**, compte comme une saisie à la main : « Reparler » ne revient plus dessus.
  - Le message sous les boutons dit « des noms ont été corrigés » seulement quand l'app a corrigé ; s'il n'y a que des hésitations, il dit « certains noms sont à vérifier ».
  - Ce que vous avez tapé vous-même n'est jamais touché. Un nom connu n'est jamais remplacé par un voisin (deux châteaux aux noms proches sont seulement proposés) ; le dictionnaire de départ ne corrige seul qu'une faute d'une lettre ou de prononciation.
  - Quand vous corrigez un nom à la main et enregistrez (« Talbo » devient « Talbot »), ou choisissez une proposition, l'app s'en souvient (500 corrections au plus, par cépage pour les cépages). Une correction faite par l'app et enregistrée sans y toucher n'est pas retenue (elle a pu passer inaperçue) ; enregistrer une valeur telle quelle fait oublier la correction qui la concernait. La liste se voit dans Réglages → *Lecture automatique* → **Corrections retenues**, avec **Oublier** (après confirmation) sur chaque ligne.
  - Ces corrections font partie de la sauvegarde (les anciennes sauvegardes restent valables) et sont **ajoutées**, jamais à la place, de celles du téléphone à la restauration. Si elles ne peuvent pas être enregistrées, un message le dit et attend « OK » avant de recharger l'app (les bouteilles, elles, sont restaurées). Revenir à une copie de sécurité les y ajoute aussi : cela peut ramener une correction oubliée depuis.
- **Déplacer toute une case** : dans la fiche d'une case maçonnée, « Déplacer cette case », puis toucher la case d'arrivée. Toutes les bouteilles y vont, dans le même ordre. Si la case d'arrivée contient déjà des bouteilles, l'app demande : « Empiler » (par-dessus, seulement s'il y a assez de place), « Échanger les deux cases » ou « Annuler ». Tout est enregistré d'un coup (jamais à moitié), et « Annuler » remet les deux cases comme avant, tant qu'aucune n'a changé.

### Corrigé
- Toucher deux fois de suite un bouton (▲ ▼ ◀ ▶ du rangement, − / + du nombre de bouteilles) ne fait plus zoomer la page dans Safari.

### Technique
- **Éditeur de cave** : réglage enregistré sous une nouvelle clé (`cave-config-v5`, révision 4 : dimensions de la cave, et pour chaque casier la position de sa face, son orientation, le bout de sa colonne 1, son nom). L'ancienne clé `cave-config-v4` est relue et convertie, jamais réécrite : une version précédente remise en ligne retrouve son réglage. **Aucune fiche n'est réécrite** : les quatre casiers d'origine gardent leurs clés (`G`, `IG`, `ID`, `D`), un nouveau casier reçoit `C5`, `C6`… (jamais réutilisée).
- Géométrie et limites (emprises, voûte, passages, coins, entrée, place libre, déplacer / tourner, dimensions) dans `js/lib.js`, testées ; l'éditeur sur la maquette dans un nouveau module, `js/layout.js`.
- Règles testées en logique pure : un casier ne se retire que s'il est vide (`removeRackPlan`, fiches hors dimensions et « à ranger » comprises) ; sens et numéro des colonnes d'un casier tourné (`rackYaw`, `colCenterX`, `columnAt`), partagés par la scène, le toucher et les écrans au lieu d'être recopiés.
- **Tests de bout en bout** (`npm run test:e2e`, dossier `tests/e2e/`) : 14 scénarios dans un vrai Chrome sans écran, au format iPhone, sans dépendance (démarrage d'un téléphone en v4, casiers tournés, éditeur de disposition, ajout et retrait de casier, séparations, sauvegarde et restauration). Lancés aussi sur GitHub dans un job à part (`e2e`), que la protection de `main` n'exige pas (pour l'instant).
- Relecture : l'agent `code-reviewer` applique cinq principes (santé globale du code d'abord, vrais problèmes séparés du style, conception avant détails, test manquant = bloquant, « mieux » plutôt que « parfait »).
- **Code réorganisé**, sans changement visible : le code est rangé dans `js/` (l'ancien `app.js` de 2 100 lignes est découpé en modules : scène 3D, gestes, fiche, photo et voix, recherche, menu, sauvegardes…) et la feuille de style dans `css/`. Carte des modules en tête de `js/util.js`.
- De petits fichiers relais restent aux anciennes adresses pour qu'un téléphone encore en 1.0.0 puisse se mettre à jour (y compris avec « Mettre à jour l'application »).
- Le test des identifiants non déclarés vérifie aussi qu'aucun module ne réassigne une variable d'un autre.
- **Correction des noms** : nouveau module `js/corrections.js` (affichage sous les champs, mémoire dans le `localStorage`, clé `cave-corrections`) ; logique pure dans `js/lib.js` (normalisation, son proche, distance entre mots, index, choix de la correction, mémoire) ; dictionnaire de départ `js/vocab.js` (d'environ 280 Ko), **généré** par `node scripts/build-vocab.mjs` à partir de sources ouvertes (INAO sur data.gouv.fr, Wikidata CC0, INSEE SIRENE sous Licence Ouverte Etalab 2.0, classements) et chargé seulement au moment d'une lecture par Gemini ; les noms de cépages qu'on dit seuls (« Cabernet », « Muscat », « Mondeuse »…) sont déduits des mêmes sources. Tests : `tests/correction.test.js`, `tests/vocab.test.js`.

## [1.0.0] - 2026-11-23

### Ajouté
- **Nouveau menu « Cave sombre »**, plus simple : bleu nuit (assorti à la cave), crème et or, en deux sections. « Ma cave » : Mes bouteilles, À boire bientôt, Rangement de la cave. « Mes données » : Sauvegarder (avec la date de la dernière sauvegarde), Réglages, Mode d'emploi. En tête, le nom de la cave et « 142 bouteilles · 18 places libres » ; la version en bas.
- **Écran « Réglages »** pour ce qui sert rarement : lecture automatique (photo et voix), restaurer une sauvegarde, revenir en arrière, installer sur l'iPhone, mettre à jour l'application, état du stockage protégé. « Retour » ramène des écrans ouverts depuis Réglages à Réglages.
- « Annuler » après « Les ranger dans cette case » (fiches « à ranger ») : les bouteilles rangées repartent et l'ancienne fiche revient. Refusé, sans rien toucher, si une de ces bouteilles a été modifiée, bue ou déplacée entre-temps.

### Modifié
- Boutons ☰ (menu) et ✕ (fermer) redessinés et bien centrés ; le ✕ est un peu plus grand (44 px) et le titre des fiches s'aligne sur lui.
- « Mettre à jour » n'est plus en haut du menu : il est dans Réglages (« Mettre à jour l'application », avec la version installée). Le bandeau vert annonce toujours une nouvelle version au lancement.

### Corrigé
- Les listes signalent une fiche dont l'emplacement n'existe plus avec les dimensions actuelles (« hors du rangement actuel »).
- Saisie à la voix : les horodatages « (00:04) » sont aussi retirés du texte compris.

### Technique
- Tests ajoutés (phrase de résumé du menu, choix de la case touchée, annulation du rangement, stockage de la clé Gemini, `rackSizes`).

## [0.5.0] - 2026-11-22

### Ajouté
- **Remplir une fiche en parlant.** En haut de la fiche, deux gros boutons : « 📷 Photo de l'étiquette » et « 🎤 Parler ». On touche « Parler », on décrit la bouteille naturellement (« Château Talbot 2016, Saint-Julien, j'en ai six, offert par Paul, à boire avant 2030 »), puis « J'ai fini » : l'IA (Gemini) range chaque information dans la bonne case — nom, couleur, millésime, « à boire jusqu'en », appellation, région, cépage, nombre de bouteilles, prix par bouteille, note, commentaires. On vérifie, puis on enregistre.
- « J'ai compris : … » affiche le texte compris, modifiable ; « Remplir la fiche » le renvoie. « Reparler » complète ou corrige (« non, c'est 2015 »). Sans micro (refusé ou indisponible), on peut dicter avec le micro du clavier ou écrire.
- Ce que la voix remplit remplace la valeur du champ, sauf ce qui a été tapé à la main dans la fiche. Rien n'est enregistré sans « Enregistrer ».
- Prix et note compris à la voix sont écrits à la française (« 20,5 »). Pendant l'écoute, les boutons de photo sont désactivés (une photo aurait fait perdre l'enregistrement).

### Modifié
- Le réglage s'appelle « Lecture automatique (photo et voix) » ; il prévient que la photo ou ce qui est dit est envoyé à Google.

### Corrigé
- La lecture d'étiquette envoyait d'abord une demande refusée par Google (couleur vide dans le schéma) avant de réessayer : elle aboutit maintenant du premier coup.

## [0.4.3] - 2026-11-22

### Ajouté
- **Copie de sécurité avant chaque nouvelle version** : au premier lancement d'une nouvelle version, l'application copie les bouteilles et le rangement sur le téléphone avant toute transformation des fiches. Si la copie échoue, rien n'est transformé. Les 4 copies les plus récentes sont gardées (si le téléphone manque de place, les plus anciennes sont supprimées pour faire la nouvelle). Si elle échoue quand même, l'application le dit et propose une sauvegarde en fichier.
- **Revenir en arrière** (menu, s'il existe une copie) : revenir à l'état d'avant une mise à jour ou d'avant une restauration. Restaurer une sauvegarde ou une copie garde d'abord une copie de l'état actuel.
- **Rappel de sauvegarde** : si les bouteilles n'ont jamais été sauvegardées, ou pas depuis un mois, l'application le propose au lancement (au plus une fois par semaine).
- Le menu indique la date de la dernière sauvegarde et si l'iPhone protège le stockage de l'application (il ne le videra pas pour faire de la place).

### Modifié
- **Plus de bouteilles d'exemple sur le téléphone** : elles ne sont plus ajoutées à la première ouverture, et celles qui restent sont retirées automatiquement (les vraies bouteilles ne sont pas touchées ; une bouteille d'exemple modifiée par l'utilisateur compte comme une vraie). Elles restent disponibles pour les tests, sur le serveur local ou avec `?debug`.

## [0.4.2] - 2026-11-21

### Corrigé
- Recherche : en touchant un résultat, seules les bouteilles de ce vin restent entourées en orange (une recherche large comme « Chat » laissait entourés tous les « Château… »), y compris après avoir modifié, déplacé ou retiré la bouteille choisie. Les anneaux s'éteignent en fermant la fiche quand la recherche est vide.

## [0.4.1] - 2026-11-21

### Corrigé
- Fiches « à ranger » (anciennes bouteilles qui n'avaient pas trouvé de place dans leur case) : la fiche de la case propose de **les ranger** (s'il y a de la place) ou de **les retirer** ; « Vider cette case » les retire aussi. Elles ne reviennent plus toutes seules après un vidage.
- Une case qui a plus de bouteilles que de places (après un « Annuler ») le signale, et la bouteille en trop reste accessible (« Voir la bouteille en trop ») pour la déplacer ou la retirer.
- Une bouteille de case dans un casier passé à un autre type de rangement s'ouvre depuis la liste ou la recherche, et peut être déplacée ou retirée.
- Une ancienne fiche hors des dimensions actuelles n'est plus marquée « à ranger » ni réécrite à chaque lancement.
- Restauration d'une sauvegarde : le rang dans la pile est toujours lu comme un nombre.
- Compatibilité avec les iPhone en iOS 15.0 à 15.3 (fonctions récentes remplacées).

## [0.4.0] - 2026-11-21

### Ajouté
- **Cases maçonnées en pile, une fiche par bouteille.** Toucher une case la montre en grand, avec son contenu groupé par vin et le nombre de places libres. Chaque bouteille a sa place : la pile part du coin en bas à droite ; une bouteille ajoutée va en haut ; une bouteille retirée (bue, déplacée) fait descendre celles du dessus. Toucher une bouteille ouvre sa fiche, qui dit où elle est dans la pile.
- **Ajouter des bouteilles** dans une case : nombre de bouteilles à ajouter ; refus clair s'il ne reste pas assez de places.
- Après la modification d'une bouteille, l'app propose d'appliquer les mêmes changements aux bouteilles identiques (même vin, même millésime) de la case.
- **Ajuster les séparations** (menu → Rangement de la cave) : on touche une séparation, verticale ou étagère, elle s'allume et on la fait glisser. Les étagères traversent tout le casier. Une séparation s'arrête d'elle-même avant qu'une case n'ait plus assez de places pour ses bouteilles. Le nombre de places de chaque case suit sa taille (bouteilles de 8 cm de diamètre).
- La recherche entoure chaque bouteille trouvée ; la liste regroupe les bouteilles identiques d'une même case (« × 6 »).

### Modifié
- Une case zoomée garde des bouteilles d'au moins 44 px à l'écran ; une très grande case est cadrée sur son coin en bas à droite.
- Les bouteilles d'exemple sont régénérées au nouveau format. Les anciennes fiches de cases maçonnées sont converties automatiquement (une fiche par bouteille) ; ce qui ne tient pas dans la case reste dans la liste, marqué « à ranger ».

### Retiré
- Le bouton « Gérer ce casier » de la vue d'un casier : vider une case se fait depuis sa fiche ; vider une colonne, une rangée ou tout un casier se fait depuis *Rangement de la cave* → *Gérer*.

### Technique
- Le retrait d'une bouteille et la descente de celles du dessus sont enregistrés en une seule transaction (jamais à moitié).

## [0.3.4] - 2026-11-21

### Modifié
- Casiers métalliques : **15 rangées** par défaut (la vraie hauteur à Verdelot). Un appareil resté sur l'ancien réglage d'origine (36 × 12) passe à 15 rangées ; les rangées se comptent depuis le bas, donc aucune fiche ne bouge. Un 36 × 12 choisi volontairement avant cette version est aussi converti : il suffit de le remettre dans « Rangement de la cave », il sera alors gardé.
- Confirmations plus claires avant les actions risquées :
  - ajouter des bouteilles d'exemple alors que de vraies fiches existent demande confirmation (les exemples ne vont que dans les places vides et ne touchent jamais une vraie fiche) ;
  - retirer les exemples indique le nombre de bouteilles, rappelle que les vraies fiches sont gardées, et peut être annulé pendant 10 secondes ;
  - restaurer une sauvegarde indique combien de fiches actuelles seront effacées définitivement et conseille de sauvegarder d'abord.

## [0.3.3] - 2026-11-21

### Corrigé
- Vue d'un casier : la phrase d'aide et le bouton « Gérer ce casier » ne recouvrent plus les bouteilles du bas ; la maquette est recentrée dans la partie libre de l'écran.

### Modifié
- Les bouteilles d'exemple sont toujours au format de la cave de Verdelot (cases maçonnées à gauche, casiers métalliques à droite). Un appareil de test resté sur l'ancien rangement en alvéoles avec seulement des exemples est remis au format Verdelot automatiquement, avec des exemples régénérés. Dès qu'une vraie fiche existe, rien n'est modifié.

## [0.3.2] - 2026-11-21

### Ajouté
- **Vérification des mises à jour à chaque retour dans l'app** (iOS reprend souvent l'app sans la recharger).
- **Mise à jour automatique** : dès qu'une nouvelle version est arrivée, les pages ouvertes passent toutes seules à cette version (même depuis les toutes premières versions). Si une fiche est en cours de saisie, un bandeau propose de le faire au bon moment.
- Les fichiers sont chargés avec le numéro de version dans leur adresse : après une mise à jour, Safari ne peut plus mélanger d'anciens et de nouveaux fichiers.
- **Page de dépannage `maj.html`** : débloque un appareil resté sur une très ancienne version (y compris dans Safari) en retéléchargeant l'application et en retirant l'ancienne copie hors-ligne, sans toucher aux bouteilles, aux réglages ni à la clé. Les anciennes versions ne l'ont jamais gardée en copie : elle est toujours lue sur le site.

## [0.3.1] - 2026-11-21

### Ajouté
- **Version installée affichée en haut du menu**, avec un bouton **« Mettre à jour »** qui vérifie le site et, si une nouvelle version existe, la télécharge vraiment (sans toucher aux bouteilles ni aux réglages).
- **Bandeau « Nouvelle version disponible »** au lancement quand une mise à jour est publiée.

### Corrigé
- Mise à jour hors-ligne : la mise en cache des fichiers ne dépend plus d'un appel refusé par Safari.

## [0.3.0] - 2026-11-17

### Ajouté
- Toutes les bouteilles sont montrées culot vers l'allée (bouchon caché), par choix esthétique.
- **Types de rangement par casier**, modélisés d'après la cave de Verdelot : cases maçonnées (bouteilles empilées, culot vers l'allée), casiers métalliques (une bouteille par place), alvéoles et caisses. Chaque casier a son type, ses colonnes et ses rangées (menu « Rangement de la cave »).
- **Avertissement clair** avant de changer le rangement d'un casier qui contient des fiches (risque de mélange) ou de réduire ses dimensions.
- **Îlot en deux casiers dos à dos**, chacun avec son propre meuble (plus de grand bloc commun).
- Clé de lecture d'étiquette : tous les formats de clé Google sont acceptés (espaces et retours à la ligne retirés), la validité est vérifiée directement auprès de Google.
- **Taille de chaque casier** affichée en mètres dans le réglage, mise à jour pendant la saisie : l'îlot peut être plus court ou plus long que les murs, et les murs différents entre eux.
- **« Gérer ce casier »** : vider une colonne, une rangée ou tout le casier ; « Vider cette case / caisse » depuis une fiche.
- **Annuler** pendant 10 secondes après toute suppression (bouteille bue, case ou colonne vidée…).
- **Mode d'emploi** au premier lancement (et dans le menu), liste **« À boire bientôt »**, filtre par couleur dans la liste des bouteilles.

### Modifié
- Configuration par défaut (nouvelle installation) : couloir de gauche en cases maçonnées (6 × 5), couloir de droite en casiers métalliques (36 × 12). Un appareil qui a déjà des fiches garde son rangement précédent (alvéoles), pour que rien ne bouge ; on le change ensuite dans « Rangement de la cave ».
- Casiers métalliques : ouverture et zoom adaptés pour que chaque place reste assez grande pour le doigt.
- Annuler : plusieurs suppressions rapprochées peuvent être annulées ensemble.

### Technique
- Mode hors-ligne en « réseau d'abord » (4 s maximum, puis cache) : la page et le code restent de la même version après une mise à jour. Si une ancienne page est tout de même servie avec le nouveau code, l'app se recharge une fois au lieu d'afficher un écran vide.
- Nouveau test qui détecte toute variable utilisée sans être déclarée dans le code de l'app (une telle erreur avait cassé la recherche pendant le développement).

## [0.2.0] - 2026-11-16

### Ajouté
- **Plusieurs bouteilles au même emplacement** : champ « Nombre de bouteilles à cet emplacement » (− / +), affiché dans la fiche, la liste, les totaux et en 3D (jusqu'à 3 bouteilles empilées visibles). « J'ai bu une bouteille » en retire une seule.
- **Ranger le même vin à plusieurs endroits** : bouton « Enregistrer, puis ranger la même ailleurs » et mode « J'ai la même ailleurs » avec compteur d'emplacements ajoutés et réglage du nombre de bouteilles par emplacement.
- **Suggestions de saisie** pour le nom, l'appellation, la région et le cépage, à partir des fiches existantes ; la saisie d'un vin déjà connu pré-remplit le reste de la fiche.
- **Lecture automatique de l'étiquette par photo** (Gemini, offre gratuite de Google) : remplit nom, millésime, appellation, région, cépage et couleur. Activation par une clé personnelle dans le menu « Lecture des étiquettes ».
- Numéro de version affiché dans le menu ; tests automatiques (`npm test`).

### Modifié
- Enregistrement sécurisé : la fiche est écrite sur l'appareil avant que « Fiche enregistrée » ne s'affiche ; un échec est signalé au lieu d'être ignoré. Un déplacement enregistre la nouvelle place avant de libérer l'ancienne.
- Code réorganisé en modules (`lib.js`, `db.js`, `scan.js`) et commenté ; le cache hors-ligne suit désormais le numéro de version.
- Le pré-remplissage d'un vin connu ne reprend le prix et la date limite de garde que pour le même millésime.
- Lecture d'étiquette : délais maximum, message dédié si le service Google a changé (« mettez l'application à jour »), pas de double lecture.
- Mise à jour hors-ligne plus fiable (`cache: 'reload'`, `updateViaCache: 'none'`) ; plus de double rangement en cas de double toucher en mode copie/déplacement.

## [0.1.0] - 2026-11-13

Première version (v0) : maquette 3D de la cave (vue d'ensemble puis casiers de face), fiches de bouteilles, étiquette en photo, recherche, sauvegarde et restauration, installation sur l'écran d'accueil de l'iPhone, fonctionnement hors-ligne.
