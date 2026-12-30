# Ma Cave

Une application iPhone pour retrouver chaque bouteille d'une cave à vin : une **maquette 3D** de la cave (deux couloirs en U autour d'un îlot central, sous une voûte), où l'on touche un emplacement pour voir la bouteille, sa fiche et son étiquette.

Application web installable (PWA) : pas d'App Store, pas de compte, gratuite. Les données restent **sur l'appareil**.

**Version actuelle : voir [CHANGELOG.md](CHANGELOG.md)** · **En ligne : <https://rebeccajaubert.github.io/ma-cave/>**

| La cave en 3D | Rechercher un vin | Ouvrir une case | La fiche d'une bouteille |
| :---: | :---: | :---: | :---: |
| <img src="docs/captures/vue-ensemble.png" width="200" alt="Vue 3D de la cave avec ses quatre casiers"> | <img src="docs/captures/recherche.png" width="200" alt="Recherche « yquem » : trois résultats avec leur emplacement"> | <img src="docs/captures/case.png" width="200" alt="Une case ouverte avec les bouteilles empilées et leur liste"> | <img src="docs/captures/fiche.png" width="200" alt="Fiche d'une bouteille : millésime, région, prix, note et commentaire"> |

*Captures faites avec des bouteilles d'exemple.*

## Fonctionnalités

- **Vue d'ensemble** de la cave façon plan d'architecte, puis **casiers de face** (boutons en bas, un par casier ; à partir de 5 casiers, « Casiers ▴ » ouvre leur liste).
- **Cave sur mesure** : largeur, longueur et hauteur sous la voûte ; casiers ajoutés, retirés, nommés, déplacés et tournés sur la maquette (voir « Rangement »).
- **Fiche de bouteille** : nom, couleur, millésime, « à boire jusqu'en », appellation, région, cépage, prix, note, commentaire, photo de l'étiquette.
- **Ma fiche** (menu → *Réglages* → *Ma fiche*) : chacun choisit sa fiche : cacher, renommer (deux champs ne peuvent pas avoir le même nom), changer l'ordre des champs, ajouter ses propres champs (« Cuvée »…), choisir ceux qui s'ajoutent au nom affiché (« Pommard – Les Charmots »), revenir à la fiche d'origine. Rien de ce qui est écrit dans les fiches n'est effacé (voir « Ma fiche »).
- **Importer mon Excel** : la liste de ses vins, déjà notée dans un tableau Excel (`.xlsx`) ou CSV, devient un **catalogue** sur le téléphone. L'app lit seulement la liste actuelle des vins (pas les achats, sorties, factures ni comparaisons), garde ce qui décrit le vin et son nombre de bouteilles, montre en une phrase ce qu'elle a compris avant de rien écrire, et « Annuler » retire l'import. Ré-importer un fichier à jour **remplace** l'inventaire. Aucune bouteille n'est ajoutée à la cave : le catalogue sert à remplir les fiches plus vite et alimente **Mon inventaire** (vins groupés par domaine avec leur nombre de bouteilles, voir « Importer mon Excel et catalogue »).
- **Quatre types de rangement**, réglables casier par casier : cases maçonnées, casiers métalliques, alvéoles, caisses (voir « Rangement »).
- **Cases maçonnées en pile** : toucher une case la montre en grand avec son contenu (« 6 × Château Margaux 2015 »). Chaque bouteille a sa fiche et sa place : la pile part du coin en bas à droite, une bouteille ajoutée va en haut, une bouteille retirée fait descendre celles du dessus. **« Déplacer cette case »** emmène tout son contenu, dans le même ordre, vers une autre case : directement si elle est vide, sinon au choix « Empiler » (par-dessus, s'il y a la place) ou « Échanger les deux cases » ; « Annuler » remet tout comme avant.
- **Séparations réglables** : menu → *Rangement de la cave* → *Ajuster les séparations* ; on touche une séparation (verticale ou étagère) et on la fait glisser. Une séparation s'arrête d'elle-même avant qu'une case n'ait plus assez de places pour ses bouteilles.
- **Plusieurs bouteilles par emplacement** (− / +) dans les autres rangements, et **même vin à plusieurs endroits** (« J'ai la même ailleurs »).
- **Vider** une case (depuis sa fiche), une colonne, une rangée ou tout un casier (menu → *Rangement de la cave* → *Gérer*), avec **Annuler** pendant 10 secondes.
- **À boire bientôt**, **filtre par couleur**, **mode d'emploi** au premier lancement.
- **Menu** (☰) simple, bleu nuit et or : *Ma cave* (Mes bouteilles, À boire bientôt, Rangement de la cave), *Mes données* (Importer mon Excel, Sauvegarder, Réglages, Mode d'emploi). Ce qui sert rarement est dans **Réglages** : Ma fiche, Mon catalogue, lecture automatique, restaurer une sauvegarde, revenir en arrière, installer sur l'iPhone, mettre à jour.
- **Recherche** par nom, année, « à boire jusqu'en », appellation, région, prix, note, champs ajoutés… (les champs affichés de la fiche) ; les résultats s'entourent d'un anneau orange dans la cave ; en touchant un résultat, seules les bouteilles de ce vin restent entourées.
- **Suggestions dans la fiche** : en tapant le nom d'un vin (2 lettres au moins, début des mots : « chat marg »), une liste propose sous le champ les vins déjà dans la cave puis ceux du catalogue (6 au plus) ; en toucher un remplit les champs encore vides (couleur, millésime, appellation, région, champs ajoutés…), jamais ceux déjà saisis. Pas de liste quand on modifie une bouteille existante.
- **Lecture automatique** (optionnelle, voir ci-dessous) : par **photo** de l'étiquette, ou **à la voix** (« 🎤 Parler » : on décrit la bouteille naturellement, l'IA range chaque information dans la bonne case ; texte compris modifiable, dictée du clavier en secours). On vérifie toujours avant d'enregistrer.
- **Correction des noms** : après la lecture par Gemini (photo ou voix), nom, appellation, région et cépage sont corrigés dans la fiche avant la vérification, d'après les corrections déjà faites à la main, les bouteilles de la cave, puis un dictionnaire de départ. Correction sûre : appliquée, le champ clignote, une ligne « Corrigé (j'avais compris « … ») » propose d'autres écritures et « Remettre ». Doute : ce qui a été compris reste, avec « Vouliez-vous dire ? » et « Non, garder ». Un champ tapé à la main n'est jamais touché. Voir « Correction des noms ».
- **Sauvegarde et restauration** en fichier, **dimensions réglables**, **mode hors-ligne**.
- **Protection des données** : copie de sécurité sur le téléphone avant chaque nouvelle version et avant chaque restauration (menu → *Réglages* → *Revenir en arrière*), rappel de sauvegarde après un mois, stockage protégé demandé à l'iPhone.

Un emplacement est soit *enregistré* (une fiche existe : la bouteille apparaît dans le casier), soit *non enregistré* (rien n'apparaît ; au toucher, la bouteille sort sans étiquette et propose de créer sa fiche).

## Installer sur l'iPhone

1. Ouvrir <https://rebeccajaubert.github.io/ma-cave/> dans **Safari** (pas Chrome).
2. Toucher **Partager** → **Sur l'écran d'accueil** → **Ajouter**.
3. Lancer **Ma Cave** depuis l'icône (toujours depuis l'icône, pas depuis Safari : ce sont deux espaces de stockage distincts).

### Mettre à jour

La version installée est affichée **en bas du menu** (bouton ☰ en haut à droite). Pour mettre à jour : menu → *Réglages* → **« Mettre à jour l'application »**. Au lancement, un bandeau vert annonce aussi toute nouvelle version publiée. La mise à jour retélécharge l'application depuis le site ; les bouteilles, les réglages et la clé de lecture sont conservés.

Les toutes premières versions (avant 0.3.1) n'ont pas ce bouton et peuvent rester bloquées, dans l'app comme dans Safari. **Dépannage** : ouvrir <https://rebeccajaubert.github.io/ma-cave/maj.html> dans Safari. Cette page retélécharge l'application et retire l'ancienne copie hors-ligne, sans toucher aux bouteilles, aux réglages ni à la clé. Pour une icône d'écran d'accueil restée bloquée, la solution reste de la supprimer puis de réinstaller depuis Safari (cela efface les fiches de cette icône).

## Rangement

Chaque casier a un **nom**, un **type de rangement**, un nombre de **colonnes** et de **rangées** (depuis le bas) : menu → *Rangement de la cave*. Chaque casier a donc sa propre taille (affichée en mètres pendant le réglage). Par défaut, la cave de Verdelot : mur gauche, îlot (deux casiers dos à dos), mur droit. **+ Ajouter un casier** (12 au plus) le pose à la première place libre puis ouvre la maquette pour le placer ; **Retirer ce casier** est refusé tant qu'il contient une bouteille (« Voir ces bouteilles », « Vider le casier »), et « Annuler » est proposé après le retrait d'un casier vide. Un nom vide garde, pour les quatre casiers d'origine, leur nom automatique.

**Disposition** (même écran, en haut) : texte écrit au sol devant l'entrée (c'est aussi le nom de la cave, « La Cave de Verdelot » par défaut), et bouton **Changer la disposition** : un petit menu *L'entrée* / *Les dimensions* / *Les casiers* ouvre la maquette avec seulement les boutons utiles. Chaque appui se voit tout de suite ; *Enregistrer* écrit tout le réglage d'un coup puis recharge, *Annuler* remet tout comme avant (rien n'est écrit pendant le réglage).
- **L'entrée** : devant ou au fond.
- **Les dimensions** : largeur, longueur, hauteur sous le haut de la voûte (− / + par 10 cm, ou valeur tapée). Un casier qui touche un mur le suit ; quand la longueur change, seul le mur du fond bouge. La voûte (petit mur droit puis demi-ellipse) reste un demi-cercle quand la hauteur le permet, et s'aplatit pour une cave basse.
- **Les casiers** : toucher un casier (ou « Choisir dans la liste »), puis ▲ ▼ ◀ ▶ (10 cm, dits pour qui entre) et **↻ Tourner** (quart de tour : le long de la cave ou en travers ; un casier tourné qui dépasse revient entre les murs). Deux casiers dos à dos (l'îlot) : « Avec celui de derrière » les déplace ensemble.
- **Limites** (`layoutProblems`, `js/lib.js`) : un casier reste dans la cave, ne chevauche pas un autre, garde 60 cm de passage devant lui (deux casiers peuvent se rejoindre en coin, sur 40 cm), ne bouche pas l'entrée (1 m × 60 cm) et ne touche pas la voûte. Un pas qui créerait ou aggraverait un problème est refusé avec un message qui nomme le casier ; un réglage ancien qui dépasse déjà peut être réparé.

Les fiches restent attachées à leur casier, à leur colonne et à leur rangée : déplacer ou tourner un casier le déplace avec ses bouteilles. La colonne 1 est la plus proche de l'entrée (casier en long) ou la plus à gauche pour qui regarde le casier (en travers) ; seul le numéro affiché change. Gauche et droite se disent pour qui entre : entrée au fond, les noms automatiques des casiers d'origine s'échangent, mais chaque fiche garde la clé de son casier. Réglage : `cave-config-v5` (`cave` : dimensions ; pour chaque casier `px`, `pz` : centre de sa face, `dir` : où regarde la face, `flip` : bout de la colonne 1, `nom` ; `prochain` : numéro du prochain casier). Les anciens réglages (`cave-config-v4`…) sont relus et convertis par `normalizeConfig`, jamais réécrits : une version précédente remise en ligne retrouve le sien.

| Type | Un emplacement = | Disposition | Quantité par défaut |
|---|---|---|---|
| Cases maçonnées | une case (≈ 60 × 38 cm, réglable) | une pile en quinconce, une fiche par bouteille (33 places pour 60 × 38 cm) | — |
| Casier métallique | une place | une bouteille | 1 |
| Alvéoles | un trou | jusqu'à 3 visibles | 1 |
| Caisses | une caisse | 2 rangs de 3 | 6 |

Par choix esthétique, toutes les bouteilles sont montrées **culot vers l'allée** (bouchon caché), même là où elles sont en réalité goulot vers l'allée.

Réglage par défaut (cave de Verdelot) : couloir de gauche en cases maçonnées (6 colonnes × 5 rangées), couloir de droite en casiers métalliques (36 colonnes × 15 rangées). Une fiche reste attachée à son numéro de colonne et de rangée : changer le type de rangement d'un casier qui contient des fiches peut les mélanger, l'app le signale avant d'appliquer.

## Ma fiche

Menu → *Réglages* → **Ma fiche**. La disposition est gardée dans le `localStorage` de l'appareil (clé `cave-fiche`) ; la logique pure est dans `js/lib.js` (section « fiche » : `normalizeFiche`, `addCustomField`, `displayName`, `ficheRows`, `searchText`…), la disposition en cours dans `js/fiche.js` et l'écran dans `js/ficheditor.js`.

- **Nom** et **Couleur** sont toujours là et affichés (on peut renommer « Nom / Domaine / Château »). Les autres champs peuvent être cachés, renommés et déplacés (▲ ▼).
- **Champs ajoutés** : du texte, 12 au plus, nom de 40 caractères au plus. Leur valeur est rangée dans la fiche sous `champs` (`{ "x1": "Les Charmots" }`) ; la clé d'un champ retiré n'est jamais réutilisée.
- **Dans le nom** : les champs cochés s'ajoutent au nom affiché (liste, recherche, case), séparés par « – ». Un vin déjà connu ne recopie pas ces champs-là dans une nouvelle fiche. Deux bouteilles d'une même case qui ne diffèrent que par ces champs restent sur deux lignes.
- **Rien n'est effacé** : un champ caché ou retiré garde ses valeurs dans les fiches et dans les sauvegardes ; enregistrer une fiche ne les touche pas. « Revenir à la fiche d'origine » remet les champs de départ avec leur nom, leur ordre et affichés, vide le choix « Dans le nom », et cache les champs ajoutés sans les effacer (ils gardent leur nom et leurs valeurs, et peuvent être réaffichés).
- **À boire bientôt** n'est proposé que si « À boire jusqu'en » est affiché. La photo et la voix ne remplissent que les champs affichés, et lisent les champs ajoutés par leur nom.
- Une disposition illisible (`cave-fiche` abîmé) redonne la fiche d'origine.

## Importer mon Excel et catalogue

**Mon inventaire** (`js/inventaire.js`, menu → Mes données) est l'écran de lecture du catalogue. En tête : « 80 vins · 1 564 bouteilles · 19 vins plus en stock ». Les vins sont **groupés par nom** (le domaine, sans tenir compte des majuscules), avec pour chaque groupe le nombre de vins et de bouteilles ; chaque ligne a la pastille de couleur, le titre (champs ajoutés au nom affiché, sinon l'appellation, puis le millésime), dessous l'appellation et les champs ajoutés (une bouteille standard de 75 cl n'est pas répétée), et le nombre de bouteilles. Les vins à 0 bouteille sont repliés sous « Plus en stock (N) » ; la recherche montre tous les vins trouvés. 40 vins à la fois (« Voir la suite »), aussi dans « Plus en stock ». Toucher un vin ouvre sa fiche en lecture, avec le nombre de bouteilles modifiable par − / + ; « Retour à l'inventaire » revient au même endroit de la liste. Chaque vin du catalogue porte `quantite` (texte de chiffres, vide = inconnu). À l'import, la quantité vient de « Stock physique » (rôle `comptage`) si la case est remplie, sinon de la colonne du nombre de bouteilles (rôle `quantite` : « Stock théorique », « Quantité », « Nb bouteilles », « Stock »… mais pas un titre daté comme « Stock 31/12/2025 ») ; un nombre négatif vaut 0. Deux lignes du même vin dans une même feuille additionnent leurs bouteilles. Les anciens imports (1.3.0) gardaient aussi toutes les autres colonnes dans `extras` : ces informations restent lisibles dans les sauvegardes mais ne sont plus affichées ni créées. Logique pure : `stockCount`, `nextCount`, `stockSummary`, `stockSplit`, `stockGroups`, `stockLine`, `stockRow`, `stockDetail` dans `js/lib.js`.

Le **catalogue** est la liste des vins que l'on connaît (ceux de son tableau Excel). Il ne place aucune bouteille dans la cave : il sert seulement aux suggestions de la fiche. Code : lecture des fichiers dans `js/xlsx.js` (pur, sans bibliothèque), logique de l'import dans `js/lib.js` (`guessPlan`, `applyPlan`, `dedupeWines`, `layoutForPlan`, `importPreview`…), écran dans `js/import.js`, catalogue en mémoire et en base dans `js/catalogue.js`.

- **Trois entrées** : le bloc « Vous avez déjà une liste de vos vins dans Excel ? » de la **bienvenue** (premier lancement) ; une **annonce unique** à l'ouverture pour les utilisateurs déjà installés (« Importer mon Excel » ouvre *Mon catalogue*, dont le grand bouton « Importer mon fichier Excel » ouvre le choix du fichier, ou « Plus tard » ; jamais à la même ouverture que le rappel de sauvegarde, qui attend l'ouverture suivante ; pas d'annonce si le catalogue est déjà rempli) ; la ligne **« Importer mon Excel »** en tête de *Mes données* dans le menu, avec la pastille « Nouveau » tant qu'aucun fichier n'a été choisi. *Réglages* → **Mon catalogue** donne le nombre de vins, « Importer un autre fichier » et « Vider le catalogue » (après confirmation, avec « Annuler » juste après).
- **But** : savoir quels vins on a et combien de bouteilles, et remplir une fiche en deux lettres. La comptabilité (achats, sorties, factures, stock à une date passée, écarts avec un autre fichier) reste dans Excel.
- **Quelles feuilles** (`guessPlan`, `withoutRepeats`, `withGuessedSheets`) : une feuille n'est pas lue si son nom parle d'historique (achat, sortie, facture, vente, mouvement, entrée, écart, comparaison, historique, archive, bus, consommé, dégusté), si ses colonnes sont celles d'un journal (« Facture » et « Date », ou « Date de sortie », « Quantité sortie », « Type de sortie »), ou si au moins 90 % de ses vins sont déjà dans une autre feuille lue plus grande (un stock à une date passée). Ces règles ne laissent jamais zéro feuille. Plusieurs feuilles qui se complètent (une par couleur) sont toutes lues. Elles s'appliquent aussi après la réponse de l'IA.
- **Comprendre le fichier** : l'app cherche dans chaque feuille la ligne des titres (même après des lignes de titre), reconnaît les colonnes usuelles (Domaine / Château / Nom, Millésime, Appellation, Région, Couleur, Prix, À boire jusqu'en…) et le nombre de bouteilles, ignore les lignes de total. Les autres colonnes ne sont pas importées (fournisseur, factures, dates, montants, stocks passés, écarts…). Les colonnes qui décrivent le vin (Classement, Parcellaire, Cuvée, Format…) deviennent des **champs ajoutés** de la fiche ; Cuvée, Parcellaire, Climat ou Lieu-dit s'ajoutent au nom affiché. Si la colonne du nom s'appelle « Domaine » et que le champ Nom porte encore son libellé d'origine, il est renommé ainsi (jamais un nom déjà choisi par l'utilisateur, jamais en doublon d'un autre champ). Une année peut être écrite « 2015 », « 2015-2030 » ou être une date Excel (on garde l'année) ; une note n'est reprise que sur 20 (« 17/20 », « 15,5 » ; une note sur 100 est laissée de côté). Avec une clé de lecture automatique, l'IA aide à comprendre la disposition (voir plus bas).
- **Écran « Voici ce que j'ai compris »** : une phrase (« J'ai trouvé 99 vins · 1 564 bouteilles dans la feuille « Inventaire 2026 ». »), trois exemples avec pastille et nombre de bouteilles (des vins en stock d'abord), ce qui est gardé pour chaque vin, les feuilles laissées de côté, puis les boutons. **« Corriger ce que j'ai compris »** ouvre le détail : feuilles à cocher, colonnes importées ou non (« Changer » pour corriger le rôle d'une colonne), champs ajoutés à la fiche, lignes regroupées et ignorées ; « Retour au résumé » revient. Rien n'est écrit avant d'avoir choisi. Un vin présent plusieurs fois n'est gardé qu'une fois ; deux formats (75 cl, magnum) restent deux vins.
- **Ré-importer** : catalogue vide, un seul bouton « Importer ». Sinon, **« Remplacer mon inventaire par ce fichier »** (après confirmation : les vins et les nombres de bouteilles deviennent ceux du fichier ; « Annuler » pendant 10 secondes remet l'inventaire et la fiche d'avant ; la question prévient si le fichier n'a aucun nombre de bouteilles, ou s'il dépasse 5000 vins, la limite de l'inventaire) ou « Ajouter seulement les nouveaux vins » (les vins déjà connus sans nombre de bouteilles le reçoivent, sans écraser un nombre existant).
- **Après l'import** : un message dit combien de vins ont été ajoutés, et « Annuler » (10 secondes) retire exactement ces vins et remet la fiche comme avant (sauf si elle a été changée entre-temps dans « Ma fiche »). Un fichier déjà importé répond « Ces vins sont déjà dans votre catalogue. »
- **Limites** : fichier de 15 Mo au plus, 20 000 lignes par feuille, **5 000 vins** dans le catalogue (au-delà, le message dit combien n'ont pas pu être ajoutés). Un ancien Excel (`.xls`), un fichier Numbers ou un fichier illisible donne un message en français qui dit quoi faire.
- **Compatibilité** : lire un `.xlsx` demande iOS 16.4 ou plus récent (`DecompressionStream`). Sur un iPhone plus ancien, l'app demande d'enregistrer le tableau en CSV depuis Excel ; le CSV (séparé par `;` ou `,`, en UTF-8 ou windows-1252) se lit partout.

## Lecture automatique : photo et voix (optionnelle)

La photo de l'étiquette, ou l'enregistrement de ce qui est dit (« 🎤 Parler »), est envoyé à l'API **Gemini** de Google pour remplir la fiche. Il faut une clé gratuite :

1. Aller sur <https://aistudio.google.com/apikey>, se connecter, « Create API key » (gratuit, sans carte bancaire).
2. Dans l'app : menu → *Réglages* → **Lecture automatique (photo et voix)** → coller la clé → **Enregistrer la clé** (elle est testée). À faire une fois sur chaque appareil.

Il n'y a volontairement **pas de fichier `.env`** : l'app n'a pas de serveur, et une clé placée dans le code serait publique sur GitHub.

À savoir :
- La clé est stockée **uniquement sur l'appareil** (jamais dans le code, GitHub ou les sauvegardes).
- Avec l'offre gratuite, Google peut réutiliser le contenu envoyé pour améliorer ses produits : ne photographier que des étiquettes, ne dire que ce qui concerne la bouteille.
- À la voix : l'iPhone demande l'accès au micro (souvent à chaque ouverture de l'app installée). Enregistrement d'une minute au plus. Ce que la voix remplit remplace la valeur d'un champ, sauf ce qui a été tapé à la main dans la fiche ; le prix est compris par bouteille. Le micro n'est permis que sur une page sûre (HTTPS, ou `localhost`) : pour l'essayer avant publication, utiliser le simulateur iOS sur `http://localhost:8765`.
- **Import Excel** : avec une clé, l'app envoie à Google seulement le **nom des feuilles et les 12 premières lignes** de chacune (12 feuilles au plus, 30 colonnes au plus, chaque case et chaque nom coupés à 40 caractères), jamais le fichier entier ; pour un CSV, la feuille s'appelle « Feuille 1 » (le nom du fichier n'est pas envoyé), pour savoir quelles feuilles et quelles colonnes utiliser. Une ligne le dit pendant l'analyse, avec le bouton « Sans l'IA ». L'IA ne fabrique aucun vin : les vins viennent toujours des lignes du fichier, lues sur le téléphone. Si sa réponse est inutilisable, l'app le dit en une ligne et utilise ses propres règles.
- Sans clé ou sans réseau, la saisie manuelle reste disponible. Le modèle utilisé est défini dans `js/scan.js` (`MODELS`) ; les modèles Gemini changent, voir la documentation Google si la lecture cesse de fonctionner.

## Correction des noms

La logique pure est dans `js/lib.js` (section « Correction des noms » : `normKey`, `soundKey`, `editDistance`, `buildIndex`, `matchValue`, `correctField`, fonctions de la mémoire) et l'affichage dans `js/corrections.js`. Pour chaque champ lu (nom, appellation, région, cépage), les sources passent dans cet ordre : la **mémoire des corrections** de l'utilisateur, les **bouteilles de la cave**, puis le **dictionnaire de départ** (voir plus bas). Une correction sûre est appliquée seule ; sinon l'app propose sans rien changer. Un nom connu n'est jamais remplacé par un voisin : deux noms proches (deux châteaux) sont seulement proposés, et le dictionnaire de départ ne corrige seul qu'une faute d'une lettre ou de même prononciation. Un nom de la cave l'emporte sur les voisins du dictionnaire, sauf devant un nom plus long qui commence pareil (« Lafite » / « Lafite Rothschild »). Quand le doute ne vient que du dictionnaire, seuls les voisins proches au même mot de tête (« Château », « Domaine »…) sont proposés : un nom juste qui n'y figure pas (« Château Gloria ») ne déclenche pas de question.

**Mémoire** : quand une fiche est enregistrée avec un nom corrigé à la main (« Talbo » devient « Talbot ») ou une proposition choisie, l'app le retient (par cépage pour les cépages) ; une correction de l'app enregistrée sans y toucher n'apprend rien (elle a pu passer inaperçue) ; enregistrer une valeur telle quelle fait oublier la correction qui la concernait. 500 corrections au plus, dans le `localStorage` de l'appareil (clé `cave-corrections`). Elle est incluse dans le fichier de sauvegarde (champ `corrections`, absent des anciennes sauvegardes, qui restent valables), **réunie** (jamais remplacée) à celle de l'appareil à la restauration, et ajoutée de même quand on revient à une copie de sécurité (qui peut donc ramener une correction oubliée depuis). Elle se consulte dans *Réglages* → *Lecture automatique* → **Corrections retenues (N)**, avec « Oublier » par ligne (après confirmation).

## Dictionnaire de départ

`js/vocab.js` contient une liste de noms de vins, d'appellations, de régions et de cépages bien écrits. Il sert à corriger l'orthographe de ce que Gemini a lu (photo ou voix), même dans une cave encore vide. Il est **généré** : ne pas le modifier à la main.

- **Appellations** : INAO, « Aires géographiques des AOC/AOP » recoupées avec le « Référentiel des produits SIQO » pour ne garder que les vins (data.gouv.fr, Licence Ouverte Etalab 2.0), plus une courte liste de grandes appellations étrangères relevée sur Wikipédia.
- **Cépages** : variétés plantées en France (OpenWines, d'après FranceAgriMer, PDDL) et grands cépages étrangers de Wikidata (CC0), plus les noms qu'on dit seuls, déduits de ces deux sources (« Cabernet » : premier mot de plusieurs cépages plantés ; « Mondeuse » : « Mondeuse noire » sans la couleur).
- **Régions** : courte liste écrite dans le script, relevée sur Wikipédia.
- **Noms de domaines** : classements officiels (1855, Graves, Saint-Émilion ; orthographe de référence), Wikidata (CC0), et répertoire **SIRENE** de l'INSEE (Licence Ouverte Etalab 2.0) via `recherche-entreprises.api.gouv.fr` : sociétés de culture de la vigne et de vinification seulement, jamais d'entrepreneur individuel, forme juridique retirée, et seulement les noms qui commencent par Château, Domaine, Clos, Mas, Maison, Champagne, Vignobles, Cave, Cellier ou Cru.
- Doublons fusionnés après normalisation (accents, majuscules, ponctuation) : la graphie des classements l'emporte, puis Wikidata, puis SIRENE. Dans l'app, les corrections de l'utilisateur et sa cave passent avant ce dictionnaire.

Dernière génération : 2026-12-01 (la date est aussi en tête de `js/vocab.js`). Pour le refaire :

```bash
node scripts/build-vocab.mjs   # quelques minutes ; téléchargements gardés dans scripts/.cache/ (non versionné)
```

Le script affiche ce que chaque source apporte. Relire un échantillon des listes `scripts/.cache/relecture-*.json` avant de commiter le nouveau `js/vocab.js` : une entrée mal écrite serait imposée automatiquement. Supprimer `scripts/.cache/` pour tout retélécharger.

## Données et confidentialité

- Les fiches sont dans **IndexedDB** (navigateur de l'appareil). Supprimer l'icône ou effacer les données du site les efface : faire une **sauvegarde** (menu → *Sauvegarder mes données*) de temps en temps ; l'app le rappelle si la dernière date de plus d'un mois (au plus une fois par semaine).
- Le **catalogue** (vins importés d'Excel) est dans une base IndexedDB à part, `cave-catalogue` : les fiches ne sont jamais mêlées aux vins du catalogue. Si cette base ne s'ouvre pas, l'app démarre quand même, sans catalogue (l'import explique qu'il est impossible).
- Le fichier de sauvegarde (JSON) contient le rangement (`config`), les fiches (`bouteilles`, avec leurs `champs` ajoutés), la mémoire des corrections (`corrections`), la disposition de la fiche (`fiche`) et le catalogue (`catalogue`). Une ancienne sauvegarde sans `fiche` se restaure en laissant la disposition de l'appareil telle quelle ; une `fiche` illisible est ignorée. De même, une sauvegarde sans `catalogue` (ou avec un `catalogue` illisible) laisse le catalogue de l'appareil, dont les champs ajoutés sont rattachés, par leur nom, à ceux de la fiche restaurée (une valeur dont le champ n'existe plus dans cette fiche est retirée du catalogue) ; une clé de champ déjà donnée n'est jamais réutilisée ; sinon il est remplacé, et le message de confirmation le dit. Si l'appareil a un catalogue, une copie de sécurité est faite avant la restauration, même sans bouteille.
- Petits réglages gardés dans le `localStorage` : `cave-fiche` (disposition de la fiche), `cave-excel-annonce` (annonce de l'import déjà vue), `cave-excel-essai` (un import a été commencé : la pastille « Nouveau » disparaît), `cave-bienvenue` (bienvenue vue).
- Une mise à jour ne touche pas aux fiches. **À savoir** : une sauvegarde faite avec des casiers ajoutés (`C5`…) et restaurée dans une version d'avant l'éditeur de cave perdrait les bouteilles de ces casiers (l'ancienne version ne connaît que `G`, `IG`, `ID`, `D`).
- Au premier lancement d'une nouvelle version, l'app copie d'abord fiches et rangement dans une base à part (`cave-a-vin-copies`, les 4 plus récentes) ; si la copie échoue, elle ne transforme pas les fiches. Restaurer (fichier ou copie) copie aussi l'état actuel avant de le remplacer.
- Au démarrage, l'app demande à l'iPhone de ne pas vider son stockage pour faire de la place (`navigator.storage.persist()`) ; la réponse est affichée dans *Réglages* (et dans le menu si elle est « non »).
- Chaque ajout, modification ou suppression est écrit immédiatement sur l'appareil.
- Rien n'est envoyé en ligne, sauf la photo d'étiquette, l'enregistrement de la voix, ou le début des feuilles d'un fichier Excel importé (voir « Lecture automatique »), quand on utilise la lecture automatique. Le fichier Excel lui-même est lu sur le téléphone.

## Développement

Pas de build : des fichiers statiques et des modules ES natifs.

```bash
npm test          # tests automatiques de la logique (Node ≥ 20, sans dépendance)
npm run test:e2e  # tests de bout en bout dans un vrai Chrome sans écran, au format iPhone (Node ≥ 22 ; Chrome ou Chromium, sinon variable CHROME_BIN)
                  # variables : E2E_REQUIRED=1 (pas de Chrome = échec, au lieu de tests sautés), E2E_WATCHDOG_MS (arrêt global, 8 min par défaut), E2E_CPU=4 (processeur 4 fois plus lent)
npm run serve     # serveur local sur http://localhost:8765  (ou : python3 -m http.server 8765)
```

Pour essayer sur un iPhone du même Wi-Fi : `http://<adresse-IP-du-Mac>:8765/?debug` (sans `?debug`, une adresse IP se comporte comme le site publié : pas de bouteilles d'exemple ; le service worker, donc le mode hors-ligne, ne s'active qu'en HTTPS).
Ajouter `?debug` à l'adresse expose `window.__cave` pour les tests dans le navigateur.

**Bouteilles d'exemple : en développement seulement.** Sur le serveur local (`localhost`) ou avec `?debug` dans l'adresse, une cave vide se remplit de bouteilles d'exemple au premier lancement, et *Réglages* propose « Test : ajouter / retirer des bouteilles d'exemple ». Sur le site publié, aucun exemple n'est ajouté, et ceux laissés par une ancienne version sont retirés au lancement (après la copie de sécurité), sans toucher aux vraies fiches. Ouvrir le site publié avec `?debug` ajoute donc des exemples à une cave vide, retirés au lancement suivant sans `?debug`.

### Structure

| Fichier | Rôle |
|---|---|
| `index.html`, `css/style.css` | Page, interface (conçue pour un public peu à l'aise avec le numérique : gros boutons, textes clairs) |
| `js/` | Le code de l'application, en modules : `app.js` (démarrage), `util.js` (outils, dialogues), `data.js` (réglage, fiches), `scene.js` (scène 3D), `touch.js` (gestes), `cases.js` (piles des cases), `sheet.js` (fiche du bas, formulaire), `fiche.js` (disposition de la fiche en cours, nom affiché), `ficheditor.js` (écran « Ma fiche »), `autofill.js` (photo et voix), `corrections.js` (correction des noms), `search.js` (recherche), `menu.js` (menu, réglages, aides), `layout.js` (« Changer la disposition » : entrée, dimensions, casiers), `undo.js` (« Annuler »), `updates.js` (mises à jour), `backup.js` (sauvegardes), `demo.js` (exemples), `import.js` (écrans « Importer mon fichier » et « Mon catalogue »), `inventaire.js` (écran « Mon inventaire »), `catalogue.js` (catalogue en mémoire et dans sa base) |
| `js/lib.js` | Fonctions pures (échappement HTML, identifiants, réglage et sa conversion, géométrie de la cave et limites, déplacer / tourner / place libre, quantités, suggestions ; disposition de la fiche (champs, nom affiché, recherche) ; pile des cases maçonnées, places en quinconce, séparations ; copies de sécurité et rappel de sauvegarde ; import Excel : colonnes reconnues, plan d'import, doublons, champs à ajouter, aperçu, messages ; catalogue : identifiant, fusion et limite de 5 000, recherche, suggestions et remplissage de la fiche ; annonce de l'import) |
| `js/xlsx.js` | Lecture des fichiers Excel (`.xlsx` : zip et XML, sans bibliothèque) et CSV (séparateur, encodage), avec les limites de taille ; fonctions pures, testées par `node --test` |
| `js/db.js` | Stockage local IndexedDB (fiches ; copies de sécurité et catalogue dans deux bases à part) |
| `js/corrections.js` | Correction des noms : lignes sous les champs de la fiche, mémoire des corrections (`localStorage`) |
| `js/vocab.js` | Dictionnaire de départ (généré par `scripts/build-vocab.mjs`, voir « Dictionnaire de départ ») |
| `scripts/build-vocab.mjs` | Fabrique `js/vocab.js` à partir des sources publiques (lancé à la main) |
| `js/scan.js` | Lecture automatique via Gemini : étiquette (photo), description à la voix ou écrite, et structure d'un fichier Excel (échantillon envoyé, validation du plan reçu) ; clé, requêtes, validation des réponses |
| `version.js` | Numéro de version, source unique |
| `sw.js`, `manifest.webmanifest`, `icons/` | Mode hors-ligne et installation iPhone |
| `docs/captures/` | Captures d'écran affichées en haut de ce README |
| `vendor/` | Three.js (copie locale, licence MIT) |
| `tests/` | Tests `node --test` : la logique pure (`tests/*.test.js`, `npm test`, dont `correction.test.js` et `vocab.test.js` pour la correction des noms) et, dans `tests/e2e/`, des scénarios dans Chrome sans écran (`npm run test:e2e`) : démarrage depuis un réglage v4, casiers tournés, éditeur de disposition, ajout / retrait de casier, sauvegarde et restauration, fiche modulable (`fiche.e2e.js` : champs ajoutés, champs cachés, écran « Ma fiche », sauvegardes), import Excel et catalogue (`import.e2e.js` : fichier à plusieurs feuilles, confirmation, annulation, suggestions, IA simulée, fichiers illisibles, sauvegardes, annonce et menu, catalogue plein, rapidité avec 5 000 vins). Les fichiers Excel des tests sont fabriqués par `tests/helpers/makeXlsx.js`. Ils pilotent Chrome par le protocole DevTools, sans dépendance. |
| `.github/workflows/tests.yml` | Tests automatiques sur GitHub (`npm test` et `npm run test:e2e` à chaque envoi et demande de fusion) |
| `.github/workflows/deploy.yml` | Mise en ligne d'une version à la création de sa Release (ou d'une version précédente, à la main) |
| `.claude/` | Agent de relecture de code et automatisations (voir plus bas) |

Un emplacement s'identifie par `casier:colonne:rangée` (ex. `G:12:4`), colonnes comptées depuis l'entrée, rangées depuis le bas. Casiers : `G` mur gauche, `IG`/`ID` îlot gauche/droit, `D` mur droit (casiers d'origine), puis `C5`, `C6`… pour les casiers ajoutés (une clé n'est jamais réutilisée). Dans une case maçonnée, chaque bouteille a son identifiant stable `casier:colonne:rangée:suffixe` et un champ `pile` (son rang dans la pile, 0 = coin en bas à droite) ; les tailles réglées des colonnes et rangées sont dans le réglage (`colW`, `rowH`, en mètres).

## Déploiement

Le site est servi par **GitHub Pages** depuis la branche `main` (racine du dépôt) : **pousser sur `main` publie le site** en une à deux minutes. Il n'y a ni serveur ni étape de construction ; les fichiers du dépôt sont les fichiers servis.

### Travailler sur une branche

`main` est ce qui est en ligne : on n'y travaille jamais directement. Chaque chantier a sa branche, dans le seul dossier `app_cave` (pas de copie du dossier ni de worktree) :

```bash
git switch -c chantier/menu main
```

Les **tests automatiques** (GitHub Actions, `.github/workflows/tests.yml`) lancent `npm test` à chaque envoi d'une branche et sur chaque demande de fusion.

### Fusionner un chantier (sans mettre en ligne)

1. Sur la branche : décrire les changements visibles dans `CHANGELOG.md`, sous `## [Non publié]` en tête (sans changer le numéro de version).
2. `npm test`, vérification en local (format iPhone).
3. `git push -u origin chantier/<nom>` puis `gh pr create` ; quand les tests GitHub sont verts : `gh pr merge`. `main` est protégée (pas d'envoi direct, tests obligatoires, branche à jour avec `main`).

**Fusionner dans `main` ne met rien en ligne** : `main` rassemble ce qui partira dans la prochaine version. On peut donc fusionner plusieurs chantiers, puis les publier ensemble.

### Publier une version

Publier = créer une **Release** GitHub. Le workflow `.github/workflows/deploy.yml` relance alors les tests et met en ligne exactement le code de cette version.

1. Branche `chantier/version-X.Y.Z` : numéro dans `version.js` et `package.json`, `?v=` et table d'import de `index.html`, et `## [Non publié]` devient `## [X.Y.Z] - date` dans `CHANGELOG.md` (un test vérifie qu'ils concordent). Numérotation `MAJEUR.MINEUR.CORRECTIF` : que des corrections → CORRECTIF, au moins une nouvelle fonction → MINEUR, changement qui casse l'existant → MAJEUR.
2. Demande de fusion et fusion, comme un chantier.
3. Tag et Release :
   ```bash
   git switch main && git pull
   git tag -a vX.Y.Z -m "Ma Cave X.Y.Z" && git push origin vX.Y.Z
   gh release create vX.Y.Z --title "Ma Cave X.Y.Z" --notes-file notes.md
   ```
   (`notes.md` : l'entrée de la version dans `CHANGELOG.md`.) Quelques minutes plus tard, le site est en ligne : le vérifier.

Chaque version publiée a son tag (`v0.1.0`, `v0.3.0` … `v1.0.0`) : `git checkout vX.Y.Z` retrouve exactement son code. **Revenir à une version précédente** : `gh workflow run deploy.yml -f tag=vX.Y.Z` (ou GitHub, onglet Actions, « Mise en ligne », « Run workflow »).

## Relecture de code automatisée

Le dossier `.claude/` contient, pour Claude Code :
- l'agent **`code-reviewer`** (`.claude/agents/code-reviewer.md`) : relecture en lecture seule selon les bonnes pratiques du projet (sécurité, données, PWA, ergonomie, 3D, documentation) ;
- des **hooks** (`.claude/settings.json`) : après chaque modification de code, la syntaxe est vérifiée et un marqueur « relecture en attente » est posé ; Claude ne peut pas conclure sans avoir lancé l'agent ;
- `CLAUDE.md` : les règles du projet.

Le plugin *superpowers* (méthodes de travail : tests d'abord, débogage méthodique, vérification avant de conclure) est installé au niveau de l'utilisateur (tous les projets). Il est complémentaire de `code-reviewer` : superpowers apporte une méthode générique, `code-reviewer` une liste de contrôle propre à Ma Cave, rendue obligatoire par les hooks.

## Limites connues / idées

- Les données ne sont pas partagées entre appareils (pas de compte en ligne).
- Affichage prévu en portrait ; le mode paysage n'est pas finalisé.
- Idées : filtres par région ou millésime, export de l'inventaire en tableau, partage entre deux téléphones.
