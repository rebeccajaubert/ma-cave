# Correction des noms compris par Gemini — conception

Date : 2026-11-30 · Branche : `chantier/correction-noms`

## Intention

L'utilisateur (60 ans, peu à l'aise avec le numérique) remplit ses fiches à la voix ou par photo. Gemini écrit souvent
mal les noms (« Château Talbo », « Tal Beau »). Il corrige à la main, enregistre, et la fois suivante la même faute
revient. L'app doit **se souvenir** : rapprocher ce que Gemini a compris des noms déjà connus (sa cave, ses
corrections passées, un dictionnaire de départ) et corriger l'orthographe **avant** qu'il relise la fiche.

On ne peut pas contrôler ce que Gemini écrit : tout se fait en post-traitement, dans l'app, entre la réponse de
Gemini et l'affichage de la fiche.

## Objectifs

- Corriger seul l'orthographe du **nom**, de l'**appellation**, de la **région** et du **cépage** quand le
  rapprochement est sûr.
- Quand ce n'est pas sûr, proposer les noms proches en gros boutons, sans rien changer.
- Rendre toute correction visible et réversible en un appui.
- Retenir les corrections faites à la main (« Talbo » → « Talbot ») pour qu'elles s'appliquent même si toutes les
  bouteilles de ce vin ont été bues.
- Aider aussi un nouvel utilisateur, à la cave vide, grâce à un dictionnaire de départ.
- Même traitement pour la **voix** et pour la **photo** de l'étiquette.

## Non-objectifs

- Pas de proposition pendant la frappe au clavier (les listes de suggestions `datalist` existent déjà).
- Le dictionnaire ne sert qu'à l'orthographe : il ne remplit pas d'autres champs (pas de « Talbot → Saint-Julien,
  rouge » venant du dictionnaire ; la reprise d'un vin **de la cave** reste celle de `prefillFromKnown`).
- On ne donne **pas** la liste des noms connus à Gemini dans sa consigne : il pourrait choisir un nom voisin sans que
  rien ne le signale. Toute correction se fait dans l'app, où elle se voit.
- Pas de correction des champs millésime, prix, note, commentaire, garde.

## Anti-objectifs (échec même si « ça marche »)

- **Remplacer un vin par un autre** aux noms voisins (deux châteaux proches) sans que l'utilisateur le voie.
- Toucher un champ que l'utilisateur a tapé à la main.
- Une correction qu'on ne sait pas annuler, ou un écran plus chargé pour la saisie manuelle ordinaire.
- Une mémoire qui « apprend » une fausse équivalence (Gemini a compris un tout autre vin, l'utilisateur a retapé le
  bon : il ne faut pas retenir « Margaux → Talbot »).
- Un mot mal orthographié dans le dictionnaire : il serait imposé automatiquement. Mieux vaut un dictionnaire plus
  court et juste.

## Contraintes (projet)

- Logique pure dans `js/lib.js` avec tests dans `tests/` ; dictionnaire dans un nouveau fichier `js/vocab.js`
  (données seulement), ajouté à `APP_FILES` (`version.js`) et à la table d'import de `index.html`.
- `esc()` sur tout texte affiché (valeur comprise, propositions, mémoire).
- Données sacrées : la mémoire est incluse dans les sauvegardes ; une restauration ne la fait pas disparaître ;
  l'effacement d'une correction retenue est confirmé.
- Un module ne réassigne pas une variable d'un autre ; ne pas toucher à la scène 3D ni au rangement.
- Interface et commentaires en français ; gros boutons.

## Approches considérées

1. **Lettres et sons du français** — *retenue.* Comparaison sur une forme normalisée (accents, casse, ponctuation)
   et sur une « clé de son » française simplifiée, plus une règle d'ambiguïté. Rattrape les erreurs typiques de la
   voix (« Tal Beau » → « Talbot »), tout est testable, aucune dépendance.
2. **Bibliothèque de recherche approchée (Fuse.js)** — écartée : score opaque, difficile à régler pour ne jamais
   prendre le château voisin, aucune notion de son.
3. **Lettres seulement (distance d'édition)** — écartée : rate les erreurs de la voix (« Tal Beau » est à 3 lettres
   de « Talbot »).

## Ce qui a été décidé avec l'utilisateur

- Approche 1.
- Champs : nom, appellation, région, cépage. Voix **et** photo.
- **Toutes les sources corrigent seules quand c'est sûr**, dictionnaire compris (Gemini se trompe très souvent).
- Après une correction, **changer d'avis est facile** : les autres propositions et « Remettre ce que j'avais compris »
  apparaissent juste sous le champ.
- Quand ce n'est pas sûr : plusieurs propositions en boutons, faciles à choisir, et rien n'est changé.
- **Mémoire des corrections** : oui.

## Conception

### 1. Sources de noms, par priorité

Pour chaque champ (nom, appellation, région, cépage) :

1. **Mémoire des corrections** : correspondance exacte (après normalisation) de la valeur comprise → correction sûre.
   Elle l'emporte sur une valeur de la cave (c'est une correction explicite, plus récente : une vieille fiche
   « Château Talbo » enregistrée avant ce chantier ne doit pas bloquer « Talbo → Talbot »), mais pas sur une
   valeur exacte du dictionnaire.
2. **Valeurs de la cave** : les valeurs de ce champ dans les fiches enregistrées (hors bouteilles d'exemple `demo`).
3. **Dictionnaire de départ** (`js/vocab.js`).

En dehors de la mémoire, une valeur comprise qui correspond **exactement** (après normalisation) à une valeur connue
n'est jamais corrigée : on reprend seulement l'orthographe de la cave (accents, majuscules) si elle existe ; sinon on
garde ce qu'a écrit Gemini.
C'est ce qui protège deux vins voisins : « Château Lagrange » existant n'est jamais transformé en « Château La Grange ».

**Fautes déjà enregistrées** (décision du réalisateur, à vérifier par l'utilisateur) : une fiche mal orthographiée
d'avant ce chantier reste telle quelle ; dès que l'utilisateur corrige une fois cette faute à la main sur une nouvelle
fiche, la mémoire prend le relais. Un outil « vérifier l'orthographe de ma cave » (corriger les anciennes fiches, avec
confirmation) est un chantier séparé, hors de celui-ci.

À rapprochement égal, la cave passe avant le dictionnaire.

### 2. Rapprochement (`js/lib.js`, fonctions pures)

- **Normalisation** : `norm()` existant, ponctuation, tirets et apostrophes en espaces, espaces regroupés,
  « st »/« ste » → « saint »/« sainte ».
- **Clé de son française** : forme simplifiée de la prononciation (au/eau/o, ph/f, qu/k, c dur, lettres doublées,
  y/i, h muet, consonnes finales muettes t/s/x/d/p, é/è/ê/er/ez…), espaces retirés (« tal beau » et « talbot »
  donnent la même clé).
- **Distance** : distance d'édition (avec transposition) entre formes normalisées.
- **Sûr** si un seul candidat est très proche — même clé de son, ou distance faible au regard de la longueur — **et**
  le candidat suivant est nettement plus loin. **Douteux** si quelques candidats sont proches sans qu'un seul se
  détache, ou si le meilleur est un peu plus loin. **Rien** sinon. Les seuils exacts sont laissés au réalisateur, mais
  doivent être fixés par des tests qui incluent des paires de vrais vins voisins (cas « ne jamais corriger ») et des
  fautes réelles de la voix (cas « corriger »).
- **Mots génériques de tête** (« Château », « Domaine », « Clos »…) : ils ne doivent ni empêcher ni provoquer une
  correction à eux seuls (« Talbot » compris, « Château Talbot » connu → sûr ; « Domaine X » ne devient pas
  « Château X » sans être au moins proposé plutôt qu'imposé). Le détail est laissé au réalisateur.
- **Cépage à plusieurs valeurs** (« Merlot, Cabernet Sovignon ») : chaque partie séparée par une virgule (ou « et »)
  est rapprochée séparément.
- Résultat par champ : `{ entendu, valeur, sur: bool, propositions: string[] }` (3 propositions au plus,
  les plus proches d'abord, sans doublon après normalisation).

### 3. Où cela s'applique

- **Voix** (`runVoice`, `js/autofill.js`) : après `readVoice`, avant `mergeVoice`, sur les champs que la voix va
  remplir (jamais un champ tapé à la main).
- **Photo** (`runScan`) : après `scanLabel`, avant `applyScan`, sur les champs qui vont être remplis.
- Ensuite, `prefillFromKnown` tourne comme aujourd'hui : avec le nom corrigé, il retrouve le vin connu et reprend
  appellation, région, cépage, couleur.

### 4. Ce que voit l'utilisateur

Sous un champ corrigé :

```
Nom : [ Château Talbot             ]   ← s'allume un instant (classe `filled` existante)
  Corrigé (j'avais compris « Château Talbo »)
  [ Château Talboux ]  [ Remettre « Château Talbo » ]
```

Sous un champ douteux (valeur de Gemini gardée) :

```
Nom : [ Château Lagrang            ]
  Vouliez-vous dire ?
  [ Château Lagrange ]  [ Château La Grange ]
  [ Non, garder « Château Lagrang » ]
```

- Un appui sur une proposition remplit le champ ; la zone se replie en une ligne « Corrigé ».
- « Remettre » / « Non, garder » remet la valeur comprise et ferme la zone.
- Taper dans le champ ferme la zone (le champ devient « tapé à la main », comme aujourd'hui).
- Gros boutons, comme le reste de la fiche ; tout texte passe par `esc()`.
- La zone survit au redessin du formulaire (photo prise ou retirée), comme le texte compris de la voix.
- Le message d'état dit « Fiche remplie : vérifiez les champs » comme aujourd'hui ; s'il y a des corrections, il le
  précise (« … des noms ont été corrigés d'après votre cave »).

### 5. Mémoire des corrections

- **Quand retenir** (au moment d'« Enregistrer », une fois la fiche écrite) : pour chaque champ rempli par Gemini,
  si la valeur enregistrée diffère de ce que Gemini avait compris **et** que les deux se ressemblent (même clé de son
  ou distance raisonnable au regard de la longueur), ou que l'utilisateur a choisi une proposition, on retient
  `compris → enregistré`. Si les deux n'ont rien à voir (Gemini a compris un autre vin), on ne retient rien.
- **On ne retient jamais** une valeur comprise qui est elle-même dans le dictionnaire. Une valeur seulement présente
  dans la cave peut être retenue : l'utilisateur vient de la corriger à la main, c'est donc une ancienne faute.
- Enregistrer une fiche dont un champ vaut exactement X (après normalisation) **efface** toute entrée de mémoire
  « X → … » de ce champ : l'utilisateur dit que X est juste. C'est aussi le cas avec « Remettre ce que j'avais
  compris ». Ainsi la mémoire et les fiches ne se contredisent jamais.
- Toutes les façons d'enregistrer retiennent les corrections : fiche simple, case maçonnée, « Enregistrer, puis
  ranger la même ailleurs ».
- Les champs remplis par la photo sont suivis comme ceux de la voix (ce que Gemini avait compris est gardé avec le
  formulaire jusqu'à l'enregistrement).
- **Stockage** : `localStorage`, clé à part (comme le réglage de la cave), objet versionné, champ par champ, taille
  bornée (les plus anciennes tombent au-delà de quelques centaines). Lecture tolérante : une mémoire illisible est
  ignorée, jamais bloquante.
- **Sauvegardes** : ajoutée au fichier de sauvegarde (`corrections`) ; un ancien fichier sans ce champ reste valide.
  À la restauration, la mémoire du fichier est **fusionnée** avec celle de l'appareil (le fichier l'emporte en cas de
  conflit), pour ne rien perdre.
- **Effacer** : dans Réglages, écran « Lecture automatique », une ligne « Corrections retenues (N) » ouvre la liste
  (« Talbo → Talbot ») avec un bouton « Oublier » par ligne, confirmé.

### 6. Dictionnaire de départ (`js/vocab.js`)

Il n'existe pas de liste ouverte et exhaustive des domaines (vérifié le 2026-11-30). **Décision de l'utilisateur** :
partir des listes qui s'en rapprochent le plus, les fusionner une fois pour toutes en **une seule liste propre**,
versionnée dans le dépôt ; les corrections de l'utilisateur (mémoire) et sa cave passent avant elle en cas de conflit.

Contenu :

- **Appellations** : AOC/AOP de vins (INAO / data.gouv.fr), plus les grandes appellations étrangères courantes.
- **Cépages** : liste officielle française des variétés + grands cépages étrangers.
- **Régions** : régions viticoles françaises et grandes régions étrangères.
- **Noms de domaines**, fusion de :
  - classements officiels (Médoc et Sauternes-Barsac 1855, Graves, Saint-Émilion) : orthographe de référence ;
  - **Wikidata** (domaines viticoles, ~2 000 dans le monde, licence CC0) ;
  - **Répertoire SIRENE de l'INSEE** (entreprises de culture de la vigne et de vinification, licence Ouverte Etalab :
    citer la source), **personnes morales seulement** — jamais d'entrepreneur individuel (ce sont des noms de
    particuliers), ni d'unité dont la diffusion est restreinte ; forme juridique retirée (« SCEA », « EARL »,
    « GAEC »…) ; on ne garde que les noms qui ressemblent à un nom de vin (Château, Domaine, Clos, Mas, Maison,
    Champagne, Vignobles, Cave…, ou une enseigne), pas un simple nom de famille.

**Nettoyage** (fait une fois, par un script gardé dans le dépôt pour pouvoir refaire la liste) : doublons fusionnés
après normalisation, en gardant la meilleure graphie (classements, puis Wikidata, puis SIRENE). Les majuscules ne
sont jamais bloquantes : **toute comparaison se fait en minuscules sans accents** ; à l'affichage, une valeur venue
du dictionnaire prend une majuscule à chaque mot, sauf les petits mots (de, du, des, la, le, les, l', d', et, en,
sur, sous) qui restent en minuscules hors début. SIRENE n'a pas d'accents : une entrée qui n'existe que là est gardée
sans accents (une faute d'accent n'est pas bloquante) ; si Gemini a écrit le même nom avec des accents, on garde ceux
de Gemini (correspondance exacte → aucune correction).

**Dans l'app** : fichier de données `js/vocab.js` (ou fichier JSON chargé à la demande), chargé seulement au moment
d'une lecture par Gemini, pour ne pas ralentir l'ouverture de l'app ; ajouté à `APP_FILES` pour marcher hors ligne.
Le rapprochement doit rester rapide sur iPhone avec plusieurs dizaines de milliers de noms (préfiltrage par longueur
ou par clé de son). Source et date de chaque liste notées en tête du fichier et dans le README.

Vérification : un échantillon de chaque source est relu ; un test vérifie l'absence de doublons après normalisation et l'absence de
paires « trop proches » qui rendraient une correction ambiguë sans qu'on l'ait voulu (elles doivent alors aboutir à
des propositions, jamais à une correction seule).

## Laissé au réalisateur

- Seuils exacts de ressemblance, à condition qu'ils soient fixés par des tests (vrais vins voisins jamais corrigés,
  fautes typiques corrigées).
- Règles précises de la clé de son et des mots génériques de tête.
- Noms des fonctions, format exact de la mémoire, taille maximale.
- Mise en page fine de la zone sous le champ, dans le style existant (`css/`).
- Si les copies de sécurité automatiques (`takeCopy`) emportent aussi la mémoire.

## Fin du chantier

`npm test` vert (dont `undeclared`), vérification en local au format iPhone (voix en mode texte, photo, mémoire,
Réglages), relecture `code-reviewer`, `CHANGELOG.md` sous `## [Non publié]`, `README.md` à jour. Ni envoi sur GitHub
ni PR sans l'accord de l'utilisateur.

## Ajustements décidés pendant la réalisation

Les revues ont fait préciser quatre règles ; elles font foi sur le texte ci-dessus quand il diffère.

- **Dictionnaire : correction seule à 1 lettre près seulement** (ou même son avec au moins 5 lettres). À 2 ou 3 lettres, il ne fait que proposer. Mesuré sur le vrai dictionnaire : environ 0,9 % de corrections à tort quand un vin manque au dictionnaire (2,4 % avant ce réglage).
- **La cave passe d'abord** : un nom de la cave, seul à portée parmi les noms de la cave, est corrigé seul même si le dictionnaire a un voisin ; mais un nom plus long qui commence par les mêmes mots (« Lafite » / « Lafite Rothschild ») empêche toute correction seule.
- **Moins de bruit** : quand le doute ne vient que du dictionnaire, seuls les voisins très proches et de même mot de tête (Château, Domaine…) sont proposés.
- **La mémoire n'apprend que de l'utilisateur** : un choix dans les propositions, ou une valeur retapée différente de celle proposée. Une correction sûre laissée telle quelle n'apprend rien. Enregistrer une valeur telle quelle oublie les corrections qui la visent. Cépages : appris et oubliés cépage par cépage.
- **Dictionnaire sans grands noms écrits de mémoire** : seules des listes consultées y entrent ; quelques noms justes (Pétrus, Gloria, Grillet…) manquent et ne déclenchent simplement aucune proposition.
