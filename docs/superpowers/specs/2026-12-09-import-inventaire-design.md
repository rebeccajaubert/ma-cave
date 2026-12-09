# Import Excel recentré sur l'inventaire (conception)

Statut : approuvée par l'utilisatrice le 2026-12-09 (« Oui, vas-y »).

## Intention

L'import 1.3.0 mélange toutes les feuilles d'un fichier de suivi comptable. Sur le fichier d'exemple (`suivi_inventaire_vins_2026.xlsx` : Inventaire 2026, Sorties 2026, Achats 2024/2025/2026, Stock 31-12-2025, Écart stock Cave), il trouve 138 vins au lieu de 99, compte 1 420 bouteilles au lieu de 1 564, et affiche jusqu'à 39 lignes comptables par vin (« Autres informations de votre fichier »). Des notes de facture deviennent le commentaire, « Fournisseur » devient un champ de la fiche, et le Sancerre Charlouise 2023 en 75 cl (144 bouteilles) est fusionné avec le magnum (3 bouteilles).

Dans l'app, l'import ne sert qu'à deux choses :
1. savoir quels vins on a et combien de bouteilles (**Mon inventaire**) ;
2. remplir une fiche en deux lettres quand on range une bouteille (**suggestions**).

La comptabilité (achats, sorties, factures, stock à une date passée, écarts entre fichiers) reste dans Excel.

## Objectifs
- Lire seulement la liste actuelle des vins ; laisser de côté l'historique, avec ou sans IA.
- Garder ce qui décrit le vin et son nombre de bouteilles, rien d'autre.
- Ne jamais fusionner deux formats du même vin ; ne jamais perdre de bouteilles en regroupant des lignes.
- Un écran de confirmation lisible par un public peu à l'aise avec le numérique, le détail technique replié.
- Un inventaire lisible : par domaine, pastille de couleur, vins épuisés repliés.
- Ré-importer un fichier à jour remplace proprement l'inventaire (avec « Annuler »).

## Non-objectifs
- Reprendre le prix d'achat des feuilles d'achats (hors taxes, comptable).
- Effacer les informations déjà importées en 1.3.0 : elles ne sont plus affichées, « Remplacer » les nettoie.
- Placer les bouteilles dans la cave.

## Anti-objectifs
- Perdre des bouteilles (fusion de deux formats, de deux lignes d'une même feuille).
- Garder une feuille d'achats parce qu'elle a une colonne « Domaine ».
- Toucher aux bouteilles rangées dans la cave ou à leurs fiches.

## Approches envisagées
1. **Règles seules** (nom de feuille, colonnes de transaction, feuille déjà contenue dans une autre) : hors-ligne, prévisible ; choisie, et appliquée aussi après l'IA.
2. IA seule (consigne revue) : comprend des fichiers inhabituels mais peut se tromper sans filet. Gardée en complément : sa consigne est revue, et les règles corrigent sa réponse.
3. Demander à l'utilisatrice quelle feuille est son inventaire : fiable mais une question de plus pour tous ; on la garde seulement dans « Corriger ce que j'ai compris ».

## Décisions

**Feuilles.** Une feuille n'est pas utilisée quand :
- son nom parle d'historique : achat, sortie, facture, vente, mouvement, entrée, écart, comparaison, comparatif, historique, archive, bus, bues, consommé, dégusté ;
- ses colonnes sont celles d'un journal : une colonne « Facture… » et une colonne « Date… », ou une colonne de sortie (« Date de sortie », « Quantité sortie », « Type de sortie ») ;
- au moins 90 % de ses vins sont déjà dans une autre feuille utilisée plus grande (un stock à une date passée) ; à égalité, la première est gardée.
Si ces règles ne laissent aucune feuille, les feuilles d'avant sont gardées. Plusieurs feuilles qui se complètent (une par couleur) restent toutes utilisées. La consigne de l'IA dit la même chose, et les règles sont appliquées à sa réponse.

**Colonnes.** Importées : nom (Domaine…), couleur, millésime, à boire jusqu'en, appellation, région, cépage, prix, note, commentaire, et les champs ajoutés Classement, Cuvée, Parcellaire, Climat, Lieu-dit, Format ; le nombre de bouteilles (« Stock physique » s'il est rempli, sinon « Stock théorique » ; négatif = 0). Tout le reste n'est pas importé : le rôle « information à garder » disparaît du choix des rôles. « Fournisseur » n'est plus importé par défaut (« Changer » permet de le reprendre).

**Identité d'un vin.** Nom, millésime, appellation, couleur et tous les champs ajoutés (dont le format). Deux lignes identiques d'une même feuille sont un seul vin dont les bouteilles s'additionnent ; entre deux feuilles, la première valeur est gardée.

**Écran « Voici ce que j'ai compris ».** Une phrase : « J'ai trouvé 99 vins · 1 564 bouteilles dans la feuille « Inventaire 2026 ». » ; trois exemples avec pastille et nombre (des vins en stock de préférence) ; « Pour chaque vin, je garde : … et le nombre de bouteilles. » ; « Je laisse de côté : « Achats 2026 », … (achats, sorties, comparaisons). » ; les boutons ; puis « Corriger ce que j'ai compris » qui ouvre le détail actuel (feuilles à cocher, colonnes, « Changer », lignes regroupées et ignorées) avec « Retour ».

**Ré-import.** Catalogue vide : « Importer ». Sinon : « Remplacer mon inventaire par ce fichier » (les vins et les nombres de bouteilles deviennent ceux du fichier, « Annuler » pendant 10 secondes remet l'inventaire d'avant) et « Ajouter seulement les nouveaux vins » (comportement actuel).

**Mon inventaire.** Résumé : « 80 vins · 1 564 bouteilles · 19 vins plus en stock ». Liste groupée par nom (insensible aux majuscules), en-tête « Denis Carre · 11 vins · 352 bouteilles » ; chaque ligne : pastille de couleur, « Les Charmots 2015 » (champs du nom affiché, sinon appellation, puis millésime), dessous « Pommard · 1er Cru » (appellation et champs ajoutés ; un format standard de 75 cl n'est pas répété), à droite ×10. Les vins à 0 bouteille sont dans « Plus en stock (19) », replié en bas. En recherche, tous les vins trouvés sont montrés ensemble. La fiche d'un vin n'a plus la section « Autres informations de votre fichier ».

## Mes choix (à vérifier)
- Prix d'achat non repris ; Fournisseur non importé par défaut.
- Les vins à 0 bouteille restent dans le catalogue (suggestions) et dans « Plus en stock ».
- Le format n'est affiché que s'il n'est pas une bouteille de 75 cl.
- Les `extras` déjà enregistrés restent lisibles dans les sauvegardes mais ne sont plus affichés ni créés.

## Laissé au constructeur
Libellés exacts, mise en page, seuil de 90 %, découpage en fonctions de `js/lib.js` avec tests.
