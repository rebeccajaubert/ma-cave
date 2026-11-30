# Éditeur de cave : dimensions et casiers libres (conception)

Date : 2026-11-30. Chantier `chantier/editeur` (à partir de `main`, après « Changer la disposition en direct » #7).
Une seule branche, une seule demande de fusion, pour une future version. Rien n'est publié sans l'accord de
l'utilisatrice.

## Intention
Faire de Ma Cave un vrai éditeur de cave, pour **de nouveaux utilisateurs dont on ne connaît pas la cave** (réponse de
l'utilisatrice : « to enable new users with caves I don't know the exact form »). Aujourd'hui l'app ne sait dessiner
qu'une cave : celle de Verdelot, 5,2 m de large, quatre casiers fixes (deux murs, deux côtés d'îlot). Une personne peu
à l'aise avec le numérique doit pouvoir, seule, rendre la maquette semblable à sa propre cave, sans jamais perdre une
bouteille.

- **Étape 2, dimensions** : choisir la largeur, la longueur et la hauteur sous le haut de la voûte.
- **Étape 3, casiers libres** : ajouter ou retirer des casiers de tout type, les placer et les tourner.

Le père de l'utilisatrice (version 1.0.0 aujourd'hui) garde exactement sa cave : mêmes casiers, mêmes fiches, mêmes
noms.

## Objectifs
- **Dimensions** : *Changer la disposition* → **Les dimensions** : largeur, longueur, hauteur, réglées sur la maquette
  (− / + par 10 cm, valeur aussi saisissable au clavier), chaque appui visible tout de suite. Par défaut : les
  dimensions d'aujourd'hui (voir « Réglage par défaut »).
- **La voûte suit** : elle reste une voûte (cave enterrée), plus plate quand la hauteur est faible devant la largeur ;
  le sol, la voûte et les limites de déplacement suivent les dimensions.
- **Casiers libres** : jusqu'à 12 casiers, chacun d'un des quatre types (cases maçonnées, casiers métalliques,
  alvéoles, caisses), avec son nom, ses colonnes et ses rangées. **Quatre orientations** (approche B choisie par
  l'utilisatrice) : le long de la cave (face à gauche ou à droite) ou en travers (face à l'entrée ou au fond), contre un
  mur ou debout au milieu.
- **Placer** : *Changer la disposition* → **Les casiers** : toucher un casier (ou le choisir dans une liste), puis
  ▲ ▼ ◀ ▶ par 10 cm (dits pour qui entre, comme aujourd'hui) et **Tourner** (quart de tour). Deux casiers dos à dos
  (comme l'îlot) : bouton **« Avec celui de derrière »** pour les déplacer ensemble (remplace « Tout l'îlot »).
- **Ajouter** : *Rangement de la cave* → **+ Ajouter un casier** (nom, type, colonnes, rangées) → la maquette s'ouvre
  avec le nouveau casier posé à la première place libre, déjà choisi ; *Enregistrer* le garde, *Annuler* l'abandonne.
  Pas de place libre : « Agrandissez la cave ou déplacez un casier ».
- **Retirer** : bouton **Retirer ce casier** dans le bloc du casier (*Rangement de la cave*). **Refusé tant que le
  casier contient une bouteille** (option 1 choisie par l'utilisatrice), avec « Voir ces bouteilles », « Vider le
  casier » et « Retour ». Casier vide : confirmation, puis « Annuler » pendant 10 secondes.
- **Barre du bas** : jusqu'à 4 casiers, comme aujourd'hui (Vue d'ensemble + un bouton par casier, de gauche à droite
  pour qui entre). À partir de 5 : **Vue d'ensemble** et **Casiers ▴**, qui ouvre une grande liste des noms. Toucher un
  casier sur la maquette l'ouvre toujours.
- **Noms** : un nouveau casier porte le nom tapé (« Sous l'escalier »). Les quatre casiers d'origine n'ont pas de nom
  enregistré : ils gardent leurs noms automatiques, qui s'échangent quand l'entrée est au fond ; dès qu'on leur donne
  un nom, c'est ce nom qui reste.

## Non-objectifs
- Angles quelconques (approche C, écartée : peu maniable au doigt, passage de 60 cm difficile à garantir).
- Cave non rectangulaire (en L, piliers, escalier dessiné) ; plusieurs pièces.
- Glisser un casier au doigt (conflit avec la rotation de la maquette, comme en #7).
- Bouteilles « sans place » (option 2 de suppression, écartée).
- Une cave vierge pour un nouvel utilisateur : la cave par défaut reste celle de Verdelot (demande explicite) ; il la
  modifie.

## Anti-objectifs
- **Une fiche réécrite, perdue ou cachée** par la mise à jour : aucune fiche n'est transformée (approche A).
- Une bouteille sans casier : retirer un casier qui contient une bouteille est impossible, y compris une bouteille
  hors des dimensions actuelles (colonne ou rangée au-delà) ou une ancienne fiche « à ranger ».
- Un réglage enregistré à moitié : comme en #7, rien n'est écrit pendant le réglage ; *Enregistrer* écrit tout d'un coup.
- Une disposition impossible acceptée en silence : un pas qui ferait sortir un casier, le ferait chevaucher un autre,
  boucherait un passage ou le ferait toucher la voûte est refusé avec un message qui dit pourquoi et quel casier gêne.

## Contraintes
- Règles du projet (`CLAUDE.md`) : logique pure dans `js/lib.js` avec tests ; `scene.js` n'importe que `data.js` et
  `util.js` ; `esc()` sur tout texte (les noms de casiers sont tapés par l'utilisateur) ; données sacrées ;
  `CHANGELOG.md` sous `[Non publié]` sans changer le numéro ; relecture `code-reviewer`.
- iPhone, Safari iOS 15+ (pas de `structuredClone`, `at()`, `findLast`…) ; gros boutons (≥ 44 px) ; textes en
  français ; ▲ ▼ ◀ ▶ sans zoom au double appui (`touch-action`).
- **Retour à une version précédente** (`deploy.yml`) toujours possible sans perte : voir « Réglage enregistré ».

## Approches envisagées (choix de l'utilisatrice : A)
- **A. Un seul genre de casier** — *choisie*. Chaque casier est décrit de la même façon (nom, type, colonnes, rangées,
  position, orientation). Les quatre casiers d'origine gardent leurs clés `G`, `IG`, `ID`, `D` ; un nouveau casier
  reçoit une nouvelle clé (`C5`, `C6`…) jamais réutilisée. **Aucune fiche réécrite**, les anciennes sauvegardes et
  copies se relisent telles quelles. Une seule vérification des limites, générale. Plus gros remaniement au départ.
- B. Quatre casiers fixes plus des casiers « en plus » — écartée : chaque fonction en deux versions pour toujours.
- C. Nouvel identifiant pour chaque bouteille (casier tiré au hasard, toutes les fiches réécrites) — écartée : réécrit
  toutes les fiches du père sans gain visible, contraire à « les données sont sacrées ».

## Lien entre une bouteille et son casier
- L'identifiant ne change pas de forme : `K:c:r` (emplacement) ou `K:c:r:u` (bouteille de case maçonnée). `K` est la
  **clé du casier** : `G`, `IG`, `ID`, `D` pour les casiers d'origine, `C` suivi d'un numéro pour les nouveaux.
- `isValidId` accepte toute clé de la forme `[A-Z][A-Z0-9]{0,5}` (les anciennes clés en font partie).
- **Clé jamais réutilisée** : le réglage garde `prochain` (numéro du prochain casier) ; la nouvelle clé est aussi
  choisie au-delà de toute clé `Cn` présente dans les fiches (une fiche orpheline venue d'une restauration ne peut pas
  se retrouver dans un nouveau casier).
- Une fiche dont la clé n'est pas dans le réglage (restauration d'une sauvegarde incohérente) est gardée et signalée
  « hors du rangement actuel » dans les listes, comme aujourd'hui pour une colonne disparue.
- Colonnes (décision de l'utilisatrice : **les bouteilles tournent avec le casier**). Chaque casier garde de quel bout
  part sa colonne d'index 0 (`flip`, comme aujourd'hui dans la scène : `false` = à gauche de qui regarde la face,
  `true` = à droite ; `G` et `ID` à `false`, `D` et `IG` à `true`, nouveaux casiers à `false`). Tourner un casier ne
  change ni `flip` ni aucune fiche : la colonne 0 reste au même bout du meuble. Le **numéro affiché** se calcule d'après
  la place réelle du casier : en long, 1 = la colonne la plus proche de l'entrée (règle d'aujourd'hui) ; en travers,
  1 = la plus à gauche pour qui regarde le casier. Les écrans qui demandent un numéro (« Vider une colonne »,
  séparations) passent par la même fonction, dans les deux sens.

## Réglage enregistré
- Nouvelle clé `cave-config-v5`, révision `rev: 4`. L'ancienne clé `cave-config-v4` n'est **ni modifiée ni effacée** :
  une version précédente remise en ligne y retrouve son réglage (les bouteilles des nouveaux casiers y seraient
  simplement invisibles, pas supprimées). Lecture : v5, sinon v4, v3, v2, converties par `normalizeConfig`.
- Forme :
  ```
  { nom, rev: 4, entree: 'avant'|'fond', prochain: 5,
    cave: { largeur, longueur, hauteur },              // mètres, au centimètre
    racks: { G: { style, cols, rows, colW?, rowH?, px, pz, dir, flip, nom? }, IG: …, ID: …, D: …, C5: … } }
  ```
  `px`, `pz` : centre de la **face** du casier (m ; x = de côté, positif vers la droite vue de devant ; z = le long de
  la cave, positif vers le devant). `dir` : vers où regarde la face (`'+x'`, `'-x'`, `'+z'`, `'-z'`). Le meuble
  (40 cm de profondeur) est derrière la face. L'ordre des clés de `racks` est l'ordre d'ajout.
- **Conversion d'un ancien réglage** (rev < 4) : les décalages `x` / `z` d'aujourd'hui deviennent des positions
  absolues à partir des places d'origine (murs à 2,20 m du centre, faces de l'îlot à 0,50 m) : `G` face à droite
  (`+x`) en `px = −2,20 + x`, `D` (`-x`) en `2,20 + x`, `IG` (`-x`) en `−0,50 + x`, `ID` (`+x`) en `0,50 + x`,
  `pz = z`, et `flip` comme aujourd'hui. Un casier d'origine absent d'un ancien réglage reprend sa place par défaut (comme aujourd'hui). Un réglage
  rev ≥ 4 est pris tel quel : un casier retiré n'est pas recréé.
- `normalizeConfig` ne supprime jamais un casier (même au-delà de 12, même mal placé) : il borne les valeurs
  (dimensions, positions dans la cave, colonnes et rangées) sans jeter de données.
- Les sauvegardes en fichier et les copies de sécurité contiennent ce réglage ; une ancienne sauvegarde se restaure et
  se convertit. **Risque accepté** : restaurer une sauvegarde de cette version dans une version *antérieure* ferait
  perdre les fiches des nouveaux casiers (l'ancienne `isValidId` les refuse). À signaler dans le README.

## Réglage par défaut et dimensions d'aujourd'hui
- `DEFAULT_CONFIG` : les quatre casiers de Verdelot à leurs places, `largeur` 5,20 m, `longueur` 6,60 m, `hauteur`
  3,34 m (voûte de rayon 2,60 m sur un petit mur droit de 0,74 m, calculé aujourd'hui par `straightWallHeight`).
- Un ancien réglage sans `cave` reçoit les dimensions **qu'il a aujourd'hui** : largeur 5,20 m, longueur
  `caveLength` de ses casiers (déplacés ou non), hauteur 2,60 m + `straightWallHeight` de ses casiers, arrondie au
  centimètre supérieur. La maquette du père est donc identique après la mise à jour.

## La voûte
- La cave a un petit mur droit de hauteur `s`, puis une voûte en demi-ellipse de demi-largeur `a = largeur / 2` et de
  flèche `hauteur − s` (demi-cercle quand la flèche vaut `a`, comme aujourd'hui).
- `s` est calculé : la plus petite valeur, d'au moins `max(0,30 m, hauteur − a)`, qui laisse 10 cm au-dessus de chaque
  casier. Plafond à l'abscisse `x` : `s + (hauteur − s) · √(1 − (x / a)²)`. Points vérifiés pour un casier : les coins
  du dessus de son meuble, sauf ceux contre un mur latéral (comme aujourd'hui pour les casiers muraux, dont seule la
  face compte).
- Si `s` devrait dépasser `hauteur − 0,30 m` (voûte presque plate et encore trop basse), le casier **touche la voûte** :
  limite atteinte.
- Avec les dimensions par défaut et les casiers de Verdelot, `s` = 0,74 m et la voûte est le demi-cercle d'aujourd'hui.

## Changer les dimensions : les casiers contre un mur le suivent
Décision de l'utilisatrice. Un casier **touche un mur** quand son emprise est à moins d'un centimètre de ce mur.
- **Largeur** : les deux murs latéraux s'écartent (ou se rapprochent) chacun de la moitié du pas ; un casier qui touche
  un mur latéral suit ce mur ; les autres ne bougent pas.
- **Longueur** : seul le **mur du fond** (opposé à l'entrée) bouge ; l'entrée et tout ce qui n'est pas contre le mur du
  fond restent à la même distance de l'entrée ; un casier qui touche le mur du fond le suit. (Les positions étant
  comptées depuis le centre de la cave, cela revient à décaler les autres casiers d'un demi-pas vers l'entrée ; calcul
  dans `lib.js`, testé.)
- **Hauteur** : aucun casier ne bouge ; seule la voûte change.
- Un pas qui ferait quand même apparaître un problème (un casier contre le mur gauche qui rattraperait l'îlot, par
  exemple) est refusé avec son message, selon la règle « réparer, jamais empirer ».

## Limites (une seule vérification, dans `lib.js`)
Pour chaque casier : son emprise au sol (longueur × 40 cm derrière la face) et sa **zone de passage** (60 cm devant la
face, sur toute sa longueur). Une disposition a un problème quand :
- **dehors** : une emprise sort de la cave (largeur, longueur) ;
- **chevauchement** : deux emprises se recouvrent (se toucher est permis : deux casiers dos à dos) ;
- **passage** : une zone de passage sort de la cave ou recouvre l'emprise d'un autre casier. **Exception des coins**
  (décision de l'utilisatrice) : la zone de passage peut buter contre un casier **perpendiculaire** sur au plus 40 cm (une
  profondeur de casier) à **l'un de ses bouts** ; ainsi des casiers en L ou en U se rejoignent dans les coins ;
- **porte** : une emprise recouvre l'espace gardé libre devant l'entrée (1 m de large au milieu du mur d'entrée, 60 cm
  de profondeur ; le texte « ENTRÉE » au sol y reste visible) ;
- **voûte** : un casier touche la voûte (ci-dessus).

Chaque problème a une mesure (de combien on dépasse). Un pas (déplacer, tourner, changer une dimension) est refusé s'il
crée un problème ou en aggrave un : un réglage ancien ou restauré qui dépasse déjà peut être réparé, jamais empiré
(même principe que `stepProblem` aujourd'hui). Le message nomme le casier : « Le casier « Mur droit » sortirait de la
cave », « Il faut garder 60 cm de passage devant « Fond » », « « Fond » toucherait la voûte ».

Les anciennes limites propres aux quatre casiers (`layoutMargins`, mur qui ne recule pas dans la voûte, côtés de l'îlot
qui ne se chevauchent pas) deviennent des cas de cette règle générale. Les bornes de taille d'un casier ne dépendent
plus de « mur » ou « îlot » : 8 m de long, 2,40 m de haut au plus pour tous (la voûte décide du reste).

Le formulaire *Rangement de la cave* (types, colonnes, rangées) passe par la même vérification : un casier agrandi qui
ne tient plus est refusé avec le nom du casier et « agrandissez la cave ou déplacez le casier ». La cave ne s'allonge
plus d'elle-même : c'est l'utilisateur qui en choisit la taille.

## Écrans (mêmes gros boutons et couleurs que #7)
- *Rangement de la cave* : bloc « Disposition » inchangé (texte au sol, **Changer la disposition**) ; un bloc par
  casier, dans l'ordre de gauche à droite pour qui entre, avec en plus un champ **Nom** (vide = nom automatique pour un
  casier d'origine) et **Retirer ce casier** ; en bas **+ Ajouter un casier**.
- *Changer la disposition* : **L'entrée** (inchangé), **Les dimensions**, **Les casiers**.
- **Les dimensions** : trois lignes « Largeur / Longueur / Hauteur  [−] 5,20 m [+] » dans le bandeau ; toucher la valeur
  permet de la taper. *Annuler* / *Enregistrer* en bas.
- **Les casiers** : « Touchez un casier » ; le casier choisi s'allume en or et son nom s'affiche ; ▲ ▼ ◀ ▶,
  **Tourner**, et **Avec celui de derrière** quand un casier est dos à dos avec lui. Liste des casiers accessible par un
  bouton (au-delà de quelques casiers, les toucher sur la maquette reste le plus simple).
- **Ajouter un casier** : fiche courte (nom proposé « Casier 5 », type, colonnes, rangées, taille en mètres affichée),
  bouton **Placer sur la maquette**.
- **Retirer un casier qui contient des bouteilles** : « « Fond » contient encore 23 bouteilles. Déplacez-les ou videz
  le casier avant de le retirer. » [Voir ces bouteilles] [Vider le casier] [Retour]. « Voir ces bouteilles » ouvre la
  liste de ses bouteilles (comme *Mes bouteilles*), d'où chaque bouteille s'ouvre avec « Déplacer ».
- On garde au moins un casier (le dernier ne peut pas être retiré).

## Tests (logique pure, `tests/`)
Conversion v4 → v5 (réglage par défaut, casiers déplacés, entrée au fond, ancien `ilotX`, réglages v1/v3) avec des
dimensions identiques à aujourd'hui ; `isValidId` avec nouvelles clés ; nouvelle clé jamais réutilisée ; emprise et
zone de passage pour les quatre orientations ; chaque problème (dehors, chevauchement, passage, porte, voûte), les
coins en L et en U, et la règle « réparer, jamais empirer » ; casiers qui suivent un mur quand la largeur ou la
longueur change ; numéro de colonne après un ou deux quarts de tour ; hauteur du mur droit (`s`) et forme de la voûte ; première place libre ; numéro de
colonne d'un casier en travers ; ordre de gauche à droite pour qui entre ; casier retirable seulement s'il est vide
(fiches hors dimensions et « à ranger » comprises).

## Vérification et relecture
Tests (`npm test`), essai dans le navigateur en format iPhone (`?debug`) et dans le simulateur iOS par Safari sur
`http://localhost:<port>` : ancienne cave relue sans changement, dimensions, ajout / déplacement / rotation / retrait de
casier, refus d'un casier plein, barre du bas à 4 et à 5 casiers, recherche, fiches, déplacer une bouteille vers un
nouveau casier. Relecture par l'agent `code-reviewer`, dont la consigne reçoit les cinq principes demandés par
l'utilisatrice (amélioration globale oui / non ; vrais problèmes séparés des remarques de style ; conception avant
détails ; tests manquants = bloquant ; « mieux » suffit, pas « parfait »).

## Laissé au constructeur (choix de l'auteur, à vérifier)
- Bornes : largeur 1,50–10 m, longueur 1,50–30 m, hauteur 1,60–6 m ; 12 casiers au plus à l'ajout.
- Première place libre : essayer d'abord contre le mur gauche, puis le mur droit, puis le mur du fond, puis le reste,
  par pas de 10 cm.
- Tourner : quart de tour dans le sens des aiguilles d'une montre autour du centre de l'emprise ; avec « Avec celui de
  derrière », les deux casiers tournent autour de leur centre commun.
- « Annuler » après le retrait d'un casier vide : l'ancien réglage gardé le temps de la séance (`sessionStorage`) et
  proposé après le rechargement.
- Mise en forme exacte des bandeaux et de la liste « Casiers ▴ ».
