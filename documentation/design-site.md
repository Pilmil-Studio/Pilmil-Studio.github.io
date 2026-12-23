# Diagnostic design du site (novembre 2026)

1. Hiérarchie : la page presse reprend les composants de l'accueil (liste de principes, texte brut) sans les adapter. Elle fait une dizaine de sections sans sommaire ni séparation visible.
2. Densité : les fiches d'applis sont des listes à puces de quatre paragraphes collés, avec des liens séparés par des points médians. Les blocs « Visuels » et « Questions fréquentes » sont des murs de texte.
3. Texte à citer : même style que le reste, impossible à repérer ou à copier d'un geste.
4. Cohérence : styles en ligne répétés (logo d'en-tête, note de l'accueil, couleurs des pastilles), aucune échelle d'espacement ni de typographie, rayons et espacements en valeurs libres.
5. Accueil : les cartes ont un fond teinté fort, et le texte coloré des étiquettes passe sous 4,5:1 en thème clair (Fredonne 2,4:1, Respire 3,1:1). Les liens Site / Code / APK sont répartis sur deux niveaux de style différents.
6. Mobile : zones tactiles sous 44 px (pastilles, liens du pied de page, bouton de langue). Le dégradé de fond réduit le contraste du texte secondaire.
7. Images : les icônes sont déclarées en 44x44 alors que les fichiers font 512x512. Pas de déformation (carrées), mais les attributs ne reflètent pas le fichier et rien n'est chargé en différé.
8. Presse : le tableau de chiffres est une liste de principes, les chemins d'images ne sont que du texte, aucune icône n'est montrée.
9. Pied de page : séparateurs typographiques, liens trop serrés, avertissement peu distinct.
10. Accessibilité : `aria-labelledby` pointant vers un identifiant décalé sur la page presse, pas de lien d'évitement, pas de règle d'impression.

## Structure de l'accueil (refonte de décembre 2026)

`index.html` et `en/index.html` ont les mêmes blocs : présentation et bandeau d'engagements (écrits une seule fois dans la page), cinq applis mises en avant (`.bento`), autres outils (`.tools`), appli en préparation (`.soon`), « Comment nous travaillons » avec les dépliants, guides, questions, pied de page. Tout le style est dans `css/home.css`, partagé avec les pages presse.

La couleur d'une appli se donne dans le HTML, sur un élément de classe `tinted` : `style="--accent:#3D4C97; --accent-dark:#8E9DEC"` (`--accent-dark` est facultatif). La feuille ne contient aucune règle propre à une appli. La couleur sert d'accent (bordure, fond léger) ; pour du texte ou un bouton, elle est mélangée à `--fg` afin de garder un contraste d'au moins 4,5:1.

## Ajouter une appli

1. Copier son icône dans `img/apps/<appli>.png` (512 px).
2. Dans « Les autres outils » de `index.html` et `en/index.html`, copier un bloc `<li class="tool tinted">` entier, puis changer l'`id`, les couleurs, l'icône, le domaine, le nom, la ligne, le statut et le lien. La grille s'étend seule ; aucun CSS à écrire. Au-delà d'une dizaine de cartes, envisager un filtre.
3. Pour la mettre en avant, utiliser plutôt un bloc `<li class="feature tinted">` dans `.bento` (la classe `big` l'élargit). La disposition est réglée pour cinq cartes, deux grandes puis trois ; avec un autre nombre, vérifier la dernière rangée. Captures dans `img/screens/` (WebP, 520 px de large au plus, version `-dark` si elle existe), avec un `alt` descriptif. Sans capture, dessiner une illustration et dire où en est l'appli.
4. Compléter : liens « Sources et limites » et « Confidentialité », guides s'il y en a, JSON-LD, `sitemap.xml`, `robots.txt`, pages presse (carte, icône, nombre d'applis).
5. N'écrire que ce que fait le code publié, avec les mentions de prudence pour la santé et les secours.

Couleurs : l'arc-en-ciel (bandeau haut, mot du titre, halos) vient de la palette de marque `--c1` à `--c7` dans `css/home.css` et ne change pas quand une appli arrive. Pour une nouvelle appli, ajouter aussi sa pastille (`ul.pebbles`) dans les deux accueils, avec ses couleurs en `style`.

Appli non publiée : la présenter dans « En préparation » (`.feature.soon`), avec une pastille qui le dit. Elle rejoint « Les autres outils » ou `.bento` à sa publication ; le JSON-LD, les liens de téléchargement et les pages presse attendent ce moment.
