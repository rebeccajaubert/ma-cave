# Disposition de la cave en direct (conception)

Date : 2026-11-24. Chantier `chantier/disposition` (à partir de `main`, après « Rangement de la cave » #5).

## Intention
Régler la disposition de la cave (entrée, position des casiers et de l'îlot) **en voyant le résultat tout de suite sur la
maquette 3D**, au lieu de régler des valeurs dans un formulaire puis de recharger. Demande de l'utilisatrice : « on va
dans le menu pour cliquer sur changer la disposition de l'entrée, puis ça nous ramène sur le rendu 3D » avec les
boutons par-dessus.

## Objectifs
- Menu → *Rangement de la cave* → bouton **« Changer la disposition »** : la fiche se ferme, la maquette passe en vue
  d'ensemble, un bandeau de commandes apparaît par-dessus (comme « Ajuster les séparations »).
- **Toucher un casier** sur la maquette le choisit (il s'allume en or, son nom s'affiche dans le bandeau) ;
  **▲ Devant / ▼ Fond** le décalent de 10 cm le long de la cave (décision de l'utilisatrice : approche A).
- **Îlot ◀ ▶** : décale l'îlot (ses deux faces) vers le mur gauche ou droit, vus depuis l'entrée.
- **Entrée : Devant / Au fond** : l'entrée, le texte au sol et la vue d'ensemble changent de côté tout de suite.
- Chaque appui se voit immédiatement ; la cave s'allonge ou se raccourcit d'elle-même.
- **Enregistrer** écrit tout le réglage d'un coup ; **Annuler** remet tout comme avant. Jamais d'enregistrement à moitié.
- Faire tourner la maquette avec le doigt et zoomer restent possibles pendant le réglage.

## Non-objectifs
- Glisser un casier avec le doigt (approche B, écartée : conflit avec le geste qui fait tourner la maquette).
- Le texte au sol se règle toujours dans l'écran *Rangement de la cave* (un clavier sur la maquette cacherait la moitié
  de l'écran) ; il est rappelé dans le bandeau d'aide.
- Pas de nouveau type de casier ni d'ajout / suppression de casier.

## Anti-objectifs
- Bouteilles déplacées ou perdues : elles restent attachées à leur casier et le suivent à l'écran ; aucune fiche n'est
  écrite par ce mode.
- Réglage enregistré à moitié, ou perdu si l'on quitte : quitter le mode (bouton de la barre du bas, menu) revient à
  « Annuler » ; seul « Enregistrer » écrit.

## Contraintes
- Même règles de réglage que #5 (`normalizeConfig` : `entree`, `ilotX` ±1,10 m, `z` ±4 m, pas de 10 cm).
- `scene.js` n'importe que `data.js` et `util.js` (règle des modules). La scène, construite une seule fois au démarrage
  aujourd'hui, devient **redessinable** pour la cave elle-même (sol, voûte, texte de l'entrée) ; les casiers sont déplacés
  en changeant la position de leur groupe 3D.
- Les numéros de colonne et les noms gauche/droite (qui suivent l'entrée, #5) sont recalculés à l'enregistrement ;
  pendant le réglage, l'aperçu montre déjà les bons noms sur la maquette et dans la barre du bas.
- Gros boutons, textes en français ; les boutons ▲ ▼ ◀ ▶ ne zooment pas au double appui (règle `touch-action`).

## Approches envisagées
- **A. Toucher le casier puis ▲ ▼** — choisie par l'utilisatrice.
- B. Glisser le casier au doigt — écartée (geste en conflit avec la rotation de la maquette).

## Ce qui reste à l'écran de réglage
L'écran *Rangement de la cave* garde le texte au sol, les types de rangement et les dimensions ; ses boutons de position
(#5) sont remplacés par le bouton « Changer la disposition », pour n'avoir qu'une façon de faire.

## Laissé au constructeur
Mise en forme exacte du bandeau ; façon de reconstruire la cave (un `group` reconstruit) ; recalcul du cadrage de la vue
d'ensemble quand la cave change de longueur.

---

## Étape 1 (itération 2, après essai de l'utilisatrice)

Retours de l'utilisatrice : quand l'entrée change de côté, on ne voit pas l'écriture changer ; on doit pouvoir déplacer
tout l'îlot ou un seul de ses côtés, avec des options claires ; les murs latéraux aussi ; un sous-menu plutôt que tout
dans un même bandeau. Décisions (validées : « oui les deux, sur les côtés et en longueur ») :

- **Sous-menu** : *Rangement de la cave* → **Changer la disposition** ouvre une fiche à trois choix : **L'entrée**,
  **Les murs**, **L'îlot**. Chacun ouvre la maquette avec seulement ses commandes, et Annuler / Enregistrer en bas.
- **L'entrée** : Devant / Au fond. **La vue ne tourne plus pendant le réglage** : on voit le texte au sol et
  « ▼ ENTRÉE ▼ » passer à l'autre bout de la cave. La vue d'ensemble se replace du côté de l'entrée après Enregistrer.
- **Les murs** : choisir « Mur gauche » ou « Mur droit » (gros boutons, ou en touchant le mur), puis ▲ ▼ le long de la
  cave et ◀ ▶ de côté (vers le centre ou vers la voûte).
- **L'îlot** : choisir « Tout l'îlot », « Côté gauche » ou « Côté droit » (toucher une face la choisit), puis ▲ ▼ et ◀ ▶.
- **Limites** (choix de l'auteur) : un mur ne recule pas dans la voûte ; au moins 60 cm de passage entre un mur et
  l'îlot ; les deux côtés de l'îlot ne se chevauchent pas (ils peuvent s'écarter). Pas de 10 cm, message « C'est la
  limite de ce côté » ou « Il faut garder au moins 60 cm de passage ».
- **Réglage** : chaque casier a `x` (décalage de côté, m) en plus de `z` ; `ilotX` (version non publiée) est converti en
  `x` des deux côtés de l'îlot et n'est plus écrit.
- Gauche / droite et ◀ ▶ se disent toujours pour qui entre (comme avant).
