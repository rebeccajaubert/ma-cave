# Ma Cave

Une application iPhone pour retrouver chaque bouteille d'une cave à vin : une **maquette 3D** de la cave (deux couloirs en U autour d'un îlot central, sous une voûte), où l'on touche un emplacement pour voir la bouteille, sa fiche et son étiquette.

Application web installable (PWA) : pas d'App Store, pas de compte, gratuite. Les données restent **sur l'appareil**.

**Version actuelle : voir [CHANGELOG.md](CHANGELOG.md)** · **En ligne : <https://rebeccajaubert.github.io/ma-cave/>**

## Fonctionnalités

- **Vue d'ensemble** de la cave façon plan d'architecte, puis **casiers de face** (boutons en bas : murs gauche/droit, îlot gauche/droit).
- **Fiche de bouteille** : nom, couleur, millésime, appellation, région, cépage, prix, note, « à boire jusqu'en », commentaire, photo de l'étiquette.
- **Quatre types de rangement**, réglables casier par casier : cases maçonnées, casiers métalliques, alvéoles, caisses (voir « Rangement »).
- **Cases maçonnées en pile** : toucher une case la montre en grand avec son contenu (« 6 × Château Margaux 2015 »). Chaque bouteille a sa fiche et sa place : la pile part du coin en bas à droite, une bouteille ajoutée va en haut, une bouteille retirée fait descendre celles du dessus. **« Déplacer cette case »** emmène tout son contenu, dans le même ordre, vers une autre case : directement si elle est vide, sinon au choix « Empiler » (par-dessus, s'il y a la place) ou « Échanger les deux cases » ; « Annuler » remet tout comme avant.
- **Séparations réglables** : menu → *Rangement de la cave* → *Ajuster les séparations* ; on touche une séparation (verticale ou étagère) et on la fait glisser. Une séparation s'arrête d'elle-même avant qu'une case n'ait plus assez de places pour ses bouteilles.
- **Plusieurs bouteilles par emplacement** (− / +) dans les autres rangements, et **même vin à plusieurs endroits** (« J'ai la même ailleurs »).
- **Vider** une case (depuis sa fiche), une colonne, une rangée ou tout un casier (menu → *Rangement de la cave* → *Gérer*), avec **Annuler** pendant 10 secondes.
- **À boire bientôt**, **filtre par couleur**, **mode d'emploi** au premier lancement.
- **Menu** (☰) simple, bleu nuit et or : *Ma cave* (Mes bouteilles, À boire bientôt, Rangement de la cave), *Mes données* (Sauvegarder, Réglages, Mode d'emploi). Ce qui sert rarement est dans **Réglages** : lecture automatique, restaurer une sauvegarde, revenir en arrière, installer sur l'iPhone, mettre à jour.
- **Recherche** par nom, année, appellation, région… ; les résultats s'entourent d'un anneau orange dans la cave ; en touchant un résultat, seules les bouteilles de ce vin restent entourées.
- **Suggestions de saisie** à partir des fiches existantes.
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

Chaque casier (mur gauche, îlot gauche, îlot droit, mur droit) a un **type de rangement**, un nombre de **colonnes** (depuis l'entrée) et de **rangées** (depuis le bas) : menu → *Rangement de la cave*. Chaque casier a donc sa propre taille (affichée en mètres pendant le réglage) : l'îlot peut être plus court ou plus long que les murs, et les murs différents entre eux. L'îlot est fait de deux casiers dos à dos, chacun avec sa propre taille.

**Disposition** (même écran, en haut) : texte écrit au sol devant l'entrée (c'est aussi le nom de la cave, « La Cave de Verdelot » par défaut), et bouton **Changer la disposition** : un petit menu *L'entrée* / *Les murs* / *L'îlot* ouvre la maquette avec seulement les boutons utiles. Entrée devant ou au fond ; mur gauche ou droit, tout l'îlot ou un seul de ses côtés, déplacés ▲ ▼ le long de la cave (par 10 cm, jusqu'à 4 m de chaque côté) et ◀ ▶ de côté (un mur ne recule pas dans la voûte, 60 cm de passage gardés, les côtés de l'îlot ne se chevauchent pas). Chaque appui se voit tout de suite ; *Enregistrer* écrit tout le réglage d'un coup puis recharge, *Annuler* remet tout comme avant (rien n'est écrit pendant le réglage). La cave s'allonge pour contenir les casiers. Les fiches restent attachées à leur casier, à leur colonne et à leur rangée : déplacer un casier le déplace avec ses bouteilles. La colonne 1 est toujours la plus proche de l'entrée ; seul le numéro affiché change quand l'entrée change de bout. De même, gauche et droite se disent pour qui entre : entrée au fond, les noms des casiers (maquette, barre du bas, fiches, réglage) s'échangent, mais chaque fiche garde la clé de son casier (`G`, `IG`, `ID`, `D`). Réglage : `entree`, et `x` / `z` de chaque casier dans `cave-config-v4` (`normalizeConfig`, `js/lib.js`).

| Type | Un emplacement = | Disposition | Quantité par défaut |
|---|---|---|---|
| Cases maçonnées | une case (≈ 60 × 38 cm, réglable) | une pile en quinconce, une fiche par bouteille (33 places pour 60 × 38 cm) | — |
| Casier métallique | une place | une bouteille | 1 |
| Alvéoles | un trou | jusqu'à 3 visibles | 1 |
| Caisses | une caisse | 2 rangs de 3 | 6 |

Par choix esthétique, toutes les bouteilles sont montrées **culot vers l'allée** (bouchon caché), même là où elles sont en réalité goulot vers l'allée.

Réglage par défaut (cave de Verdelot) : couloir de gauche en cases maçonnées (6 colonnes × 5 rangées), couloir de droite en casiers métalliques (36 colonnes × 15 rangées). Une fiche reste attachée à son numéro de colonne et de rangée : changer le type de rangement d'un casier qui contient des fiches peut les mélanger, l'app le signale avant d'appliquer.

## Lecture automatique : photo et voix (optionnelle)

La photo de l'étiquette, ou l'enregistrement de ce qui est dit (« 🎤 Parler »), est envoyé à l'API **Gemini** de Google pour remplir la fiche. Il faut une clé gratuite :

1. Aller sur <https://aistudio.google.com/apikey>, se connecter, « Create API key » (gratuit, sans carte bancaire).
2. Dans l'app : menu → *Réglages* → **Lecture automatique (photo et voix)** → coller la clé → **Enregistrer la clé** (elle est testée). À faire une fois sur chaque appareil.

Il n'y a volontairement **pas de fichier `.env`** : l'app n'a pas de serveur, et une clé placée dans le code serait publique sur GitHub.

À savoir :
- La clé est stockée **uniquement sur l'appareil** (jamais dans le code, GitHub ou les sauvegardes).
- Avec l'offre gratuite, Google peut réutiliser le contenu envoyé pour améliorer ses produits : ne photographier que des étiquettes, ne dire que ce qui concerne la bouteille.
- À la voix : l'iPhone demande l'accès au micro (souvent à chaque ouverture de l'app installée). Enregistrement d'une minute au plus. Ce que la voix remplit remplace la valeur d'un champ, sauf ce qui a été tapé à la main dans la fiche ; le prix est compris par bouteille. Le micro n'est permis que sur une page sûre (HTTPS, ou `localhost`) : pour l'essayer avant publication, utiliser le simulateur iOS sur `http://localhost:8765`.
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
- Une mise à jour ne touche pas aux fiches. Au premier lancement d'une nouvelle version, l'app copie d'abord fiches et rangement dans une base à part (`cave-a-vin-copies`, les 4 plus récentes) ; si la copie échoue, elle ne transforme pas les fiches. Restaurer (fichier ou copie) copie aussi l'état actuel avant de le remplacer.
- Au démarrage, l'app demande à l'iPhone de ne pas vider son stockage pour faire de la place (`navigator.storage.persist()`) ; la réponse est affichée dans *Réglages* (et dans le menu si elle est « non »).
- Chaque ajout, modification ou suppression est écrit immédiatement sur l'appareil.
- Rien n'est envoyé en ligne, sauf la photo d'étiquette ou l'enregistrement de la voix, quand on utilise la lecture automatique.

## Développement

Pas de build : des fichiers statiques et des modules ES natifs.

```bash
npm test          # tests automatiques (Node ≥ 20, sans dépendance)
npm run serve     # serveur local sur http://localhost:8765  (ou : python3 -m http.server 8765)
```

Pour essayer sur un iPhone du même Wi-Fi : `http://<adresse-IP-du-Mac>:8765/?debug` (sans `?debug`, une adresse IP se comporte comme le site publié : pas de bouteilles d'exemple ; le service worker, donc le mode hors-ligne, ne s'active qu'en HTTPS).
Ajouter `?debug` à l'adresse expose `window.__cave` pour les tests dans le navigateur.

**Bouteilles d'exemple : en développement seulement.** Sur le serveur local (`localhost`) ou avec `?debug` dans l'adresse, une cave vide se remplit de bouteilles d'exemple au premier lancement, et *Réglages* propose « Test : ajouter / retirer des bouteilles d'exemple ». Sur le site publié, aucun exemple n'est ajouté, et ceux laissés par une ancienne version sont retirés au lancement (après la copie de sécurité), sans toucher aux vraies fiches. Ouvrir le site publié avec `?debug` ajoute donc des exemples à une cave vide, retirés au lancement suivant sans `?debug`.

### Structure

| Fichier | Rôle |
|---|---|
| `index.html`, `css/style.css` | Page, interface (conçue pour un public peu à l'aise avec le numérique : gros boutons, textes clairs) |
| `js/` | Le code de l'application, en modules (carte complète en tête de `js/util.js`) : `app.js` (démarrage), `util.js` (outils, dialogues), `data.js` (réglage, fiches), `scene.js` (scène 3D), `touch.js` (gestes), `cases.js` (piles des cases), `sheet.js` (fiche du bas, formulaire), `autofill.js` (photo et voix), `corrections.js` (correction des noms), `search.js` (recherche), `menu.js` (menu, réglages, aides), `undo.js` (« Annuler »), `updates.js` (mises à jour), `backup.js` (sauvegardes), `demo.js` (exemples) |
| `js/lib.js` | Fonctions pures (échappement HTML, identifiants, dimensions, quantités, suggestions ; pile des cases maçonnées, places en quinconce, séparations ; copies de sécurité et rappel de sauvegarde) |
| `js/db.js` | Stockage local IndexedDB (fiches, et copies de sécurité dans une base à part) |
| `js/corrections.js` | Correction des noms : lignes sous les champs de la fiche, mémoire des corrections (`localStorage`) |
| `js/vocab.js` | Dictionnaire de départ (généré par `scripts/build-vocab.mjs`, voir « Dictionnaire de départ ») |
| `scripts/build-vocab.mjs` | Fabrique `js/vocab.js` à partir des sources publiques (lancé à la main) |
| `js/scan.js` | Lecture automatique via Gemini : étiquette (photo) et description à la voix ou écrite (clé, requêtes, validation des réponses) |
| `version.js` | Numéro de version, source unique |
| `sw.js`, `manifest.webmanifest`, `icons/` | Mode hors-ligne et installation iPhone |
| `vendor/` | Three.js (copie locale, licence MIT) |
| `tests/` | Tests `node --test` (dont `correction.test.js` et `vocab.test.js` pour la correction des noms) |
| `app.js`, `lib.js`, `db.js`, `scan.js`, `style.css` (racine) | Relais provisoires vers `js/` et `css/` : un téléphone encore en 1.0.0 en a besoin pour se mettre à jour. À supprimer dans une version suivante |
| `.github/workflows/tests.yml` | Tests automatiques sur GitHub (`npm test` à chaque envoi et demande de fusion) |
| `.github/workflows/deploy.yml` | Mise en ligne d'une version à la création de sa Release (ou d'une version précédente, à la main) |
| `.claude/` | Agent de relecture de code et automatisations (voir plus bas) |

Un emplacement s'identifie par `casier:colonne:rangée` (ex. `G:12:4`), colonnes comptées depuis l'entrée, rangées depuis le bas. Casiers : `G` mur gauche, `IG`/`ID` îlot gauche/droit, `D` mur droit. Dans une case maçonnée, chaque bouteille a son identifiant stable `casier:colonne:rangée:suffixe` et un champ `pile` (son rang dans la pile, 0 = coin en bas à droite) ; les tailles réglées des colonnes et rangées sont dans le réglage (`colW`, `rowH`, en mètres).

## Déploiement

Le site est servi par **GitHub Pages** depuis la branche `main` (racine du dépôt) : **pousser sur `main` publie le site** en une à deux minutes. Il n'y a ni serveur ni étape de construction ; les fichiers du dépôt sont les fichiers servis.

### Travailler sur une branche

`main` est ce qui est en ligne : on n'y travaille jamais directement. Chaque chantier a sa branche, de préférence dans son propre dossier (plusieurs chantiers peuvent avancer en même temps sans se gêner) :

```bash
git worktree add ../app_cave-menu -b chantier/menu main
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
