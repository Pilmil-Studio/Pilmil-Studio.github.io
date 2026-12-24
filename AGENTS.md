# AGENTS.md — site Pilmil Studio

Site vitrine de l'association, HTML et CSS statiques publiés par GitHub Pages. Pas de build, pas de CI.

## Structure

```
index.html, presse.html        accueil et kit presse (FR)
en/                            versions anglaises (index.html, press.html)
css/, fonts/, img/             styles, polices locales, images
documentation/design-site.md   règles graphiques
sitemap.xml, robots.txt
```

## Règles du dépôt

- Toute modification d'une page FR se reporte dans sa version EN (et inversement) ; mettre à jour `sitemap.xml` si une page apparaît ou disparaît.
- Les sites de chaque appli vivent dans le `docs/` de son propre dépôt, pas ici.
- Dans `etyma/index.html` et `en/etyma/index.html`, le texte entre `<!-- auto:… -->` et `<!-- /auto:… -->` est écrit par le dépôt `etyma` (`tools/page-etyma/`) à chaque changement de contenu : ne pas le modifier ici, ne pas retirer les repères.
- Aucun script tiers, aucune police ni ressource chargée depuis un autre domaine, aucun traceur.
- Ton sobre, aucun chiffre sans source.
- Vérification : ouvrir les pages modifiées localement et contrôler les liens.
- Ce dépôt est développé avec l'aide d'agents, et c'est assumé ; l'auteur des commits reste le mainteneur : pas de ligne `Co-Authored-By` ni de signature d'outil dans les commits, le code ou les PR.
- Commits en français : `Site : ce qui change`.

## Travail à plusieurs agents

- Une tâche = une branche = un worktree frère (`git worktree add ../<dépôt>-<tâche> -b <type>/<tâche>`). Jamais deux agents dans le même dossier ; personne n'écrit directement sur `main`.
- Si `../.orchestration/<dépôt>/TODO.md` existe (fichier hors git, partagé entre worktrees ; `<dépôt>` = nom du checkout principal), le lire avant de commencer, y réserver sa tâche et son périmètre de fichiers, et ne toucher qu'à ce périmètre.
- Une tâche se termine par la commande de vérification (résultat noté dans `TODO.md`) et un commit sur sa branche ; la fusion dans `main` se fait après relecture.
