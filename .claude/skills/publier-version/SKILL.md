---
name: publier-version
description: Procédure pour publier une version de Ma Cave (Release GitHub qui met le site en ligne) ou revenir à une version précédente. À suivre seulement quand l'utilisateur demande de publier ou de revenir en arrière.
---

# Publier une version de Ma Cave

Rappel : ne jamais publier sans la demande explicite de l'utilisateur. Fusionner dans `main` ne met rien en ligne ; c'est la Release qui publie.

**Publier = créer une Release GitHub**, seulement quand l'utilisateur le demande (il peut regrouper plusieurs chantiers) : une petite branche `chantier/version-X.Y.Z` change le numéro (`version.js`, `package.json`, `?v=` et table d'import de `index.html`) et renomme `## [Non publié]` en `## [X.Y.Z] - date`, puis PR et fusion ; ensuite tag annoté sur ce commit de `main` (`git tag -a vX.Y.Z -m "Ma Cave X.Y.Z"`, `git push origin vX.Y.Z`) et `gh release create vX.Y.Z --title "Ma Cave X.Y.Z" --notes-file …` (notes de la version dans `CHANGELOG.md`). La Release déclenche `.github/workflows/deploy.yml`, qui relance les tests et met en ligne exactement ce tag. Vérifier ensuite le site en ligne. Ne jamais déplacer ni supprimer un tag déjà publié.

## Revenir à une version précédente

**Revenir à une version précédente** : GitHub, onglet Actions, « Mise en ligne », « Run workflow » avec le tag voulu (ou `gh workflow run deploy.yml -f tag=vX.Y.Z`).
