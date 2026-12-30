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

## Structure actuelle de l’accueil

L’accueil FR et EN utilise le conteneur `.wrap` et la feuille `css/home.css`, partagée avec les pages presse, les mentions légales et les pages Etyma. Après la présentation, les raccourcis par besoin mènent aux applications mises en avant (`.bento`), aux autres outils (`.tools`) ou au projet Etyma (`.soon`). Les sources, les guides et les questions suivent le catalogue.

Le bandeau supérieur reprend la palette Pilmil Studio. Les icônes identifient les applications, et les aperçus du catalogue utilisent la couleur de leur application. Les liens soulignés distinguent la consultation d’une fiche, Google Play et le téléchargement Android. L’icône, le nom et les liens gardent la même hiérarchie dans les fiches du dossier de presse.

## Ajouter une appli

1. Copier son icône dans `img/apps/<appli>.png` (512 px).
2. Dans « Les autres outils » de `index.html` et `en/index.html`, copier un bloc `<li class="tool tinted">` entier, puis changer l'`id`, les couleurs, l'icône, le nom, la description, les liens et les attributs de filtre (`data-app-card`, `data-need` et `data-platforms`, séparés par des espaces). La grille s'étend seule ; aucun CSS à écrire.
3. Pour la mettre en avant, utiliser plutôt un bloc `<li class="feature tinted">` dans `.bento` (la classe `big` l'élargit). La disposition est réglée pour cinq cartes, deux grandes puis trois ; avec un autre nombre, vérifier la dernière rangée. Captures dans `img/screens/` (WebP, 520 px de large au plus, version `-dark` si elle existe), avec un `alt` descriptif. Une fiche sans capture peut rejoindre les autres outils.
4. Compléter : liens « Sources et limites » et « Confidentialité », guides s'il y en a, JSON-LD, `sitemap.xml`, `robots.txt`, pages presse (carte, icône, nombre d'applis).
5. N'écrire que ce que fait le code publié, avec les mentions de prudence pour la santé et les secours.

Ajouter un raccourci par besoin dans `ul.pebbles` pour retrouver la fiche depuis le haut des deux accueils.

Appli non publiée : la présenter dans « En préparation » (`.feature.soon`), sous le titre « En préparation ». Elle rejoint « Les autres outils » ou `.bento` à sa publication ; le JSON-LD, les liens de téléchargement et les pages presse attendent ce moment.
