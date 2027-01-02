# Plan de communication Pilmil Studio — 2027 (6 semaines)

Plan opérationnel prêt à dérouler pour faire adopter les applications libres de Pilmil Studio sans budget publicitaire, sans traceur et sans promesse non vérifiée.

## 1. Ligne éditoriale et charte réseaux sociaux

1. **Entrer par le besoin concret, jamais par la technique.** Dans la première seconde, la personne doit reconnaître sa situation (« je rouvre les Reels sans réfléchir », « je n’arrive pas à résumer 3 mois de douleurs », « je dessine au doigt dans le train »).
2. **La confiance vient en preuve, pas en slogan.** « Gratuit, hors ligne, sans compte, sans pub, code ouvert » se montre à l’écran (mode avion activé pour l’usage hors ligne, manifeste de l’APK pour prouver l’absence de `android.permission.INTERNET`, lien GitHub).
3. **Montrer ce qu’on a refusé de mettre.** Pas d’abonnement, pas de série à maintenir, pas de notifications culpabilisantes, pas de gamification.
4. **Honnêteté stricte sur les limites.** Toujours rappeler les limites là où elles comptent :
   - **Sommelle** : *pas un dispositif médical*.
   - **Lunaison** : *ni dispositif médical ni contraception ; pensée pour les 13 ans et plus*.
   - **Sauve** : *ne remplace pas une formation ; consignes non encore validées par un formateur*.
   - **Sillon** : *la sauvegarde dans le compte Google n’a aucun effet dans les versions publiées*.
   - **Etyma** : *en cours de construction (version d’essai) ; contenu rédigé avec aide IA à faire relire par des locuteurs*.
5. **Style Pilmil.** Ton sobre et direct, zéro emoji dans les titres/boutons/messages d’état, zéro superlatif marketing, zéro chiffre sans source.

## 2. Standards vidéo 2027 — TikTok, Instagram Reels, YouTube Shorts

| Paramètre | Réglage cible |
| --- | --- |
| Format | Vertical `1080 × 1920` (9:16), `30 i/s`, H.264 `yuv420p`, `+faststart` |
| Durée | `15–24 s` pour la découverte (hook + 1 geste + résultat) ; `20–25 s` pour une preuve tournée à la main |
| Ouverture (`0–1,5 s`) | Geste ou écran réel immédiatement visible + phrase problème ; pas de carton logo lent |
| Zone sûre | Garder libres les **22 % du bas** (`y > 1497 px`) et les **14 % de droite** (`x > 928 px`) de tout texte ou repère clé |
| Sous-titres | Intégrés à l’image, courts, fort contraste ; compréhensible 100 % sans le son |
| Audio | Version avec bruitages discrets calés aux gestes (ou voix parlée naturelle au tournage) + version sans musique de fond |
| Accessibilité | Texte alternatif / description factuelle sur chaque publication ; données fictives uniquement à l’écran |
| Conversion | 1 lien direct en bio (`pilmil.org` ou page de l’appli) + 1er commentaire épinglé répondant à l’objection principale |

## 3. Calendrier éditorial sur 6 semaines

Objectif : pousser une appli par semaine (avec un fil rouge studio) pour répondre aux commentaires dans la journée et observer ce qui résonne dans Play Console, sans noyer le public.

### Semaine 1 — Esquisse (moteur de démonstration + authenticité)
- **Vidéos prêtes** : `esquisse/docs/marketing/videos/Olivier.mp4`, `Relief.mp4`, `Atelier.mp4` ; boucle site `esquisse/docs/video/esquisse-presentation.mp4`.
- **Scripts à tourner** : `esquisse/docs/marketing/scripts-videos-social.md` (dessin au doigt dans le train, mode avion + export `.ora`, refus de la pub et de l’IA générative).
- **Communautés (espacer d’au moins 48 h)** : Mastodon (exercice de l’île), LinuxFr (journal tablette 2 Go), `r/androidapps`, `r/fossdroid`, AlternativeTo (comparables : Sketchbook, Infinite Painter).
- **Distributeurs** : soumettre IzzyOnDroid (`v1.4.1`) et vérifier la recette F-Droid avant dépôt.

### Semaine 2 — Lunaison (confiance intime + bilan de consultation)
- **Vidéos prêtes** : `lunaison/docs/video/lunaison-presentation.mp4` et `pilmil-studio-video/out/shotcraft-v3/lunaison-motion-v3.mp4` (vérifier les zones sûres avant envoi).
- **Scripts à tourner** : `lunaison/docs/marketing/scripts-videos-social.md` (mode avion, bilan 90 jours en 1 page, 5 choses refusées).
- **Communautés & relais** : Mastodon, `r/privacy`, `r/degoogle`, Show HN (angle : « aucune permission Internet »), message individuel à quelques sages-femmes / associations (voir `lunaison/documentation/kit-diffusion.md` et `campagne-lunaison.md`).
- **Distributeurs** : AlternativeTo, vérification F-Droid / IzzyOnDroid.

### Semaine 3 — Respire (fort potentiel organique TikTok / Reels / Shorts)
- **Vidéos prêtes** : rendu `respire-social.mp4` (`pilmil-studio-video/out/social-2027-01/`) ; vidéo site `respire-presentation.mp4` préparée dans la PR `respire#46` (`docs/video/`).
- **Scripts à tourner** : `respire/docs/marketing/scripts-videos-social.md` (réflexe 23 h 30, masquer Reels/Shorts en gardant ses messages, sortie immédiate sans culpabilité).
- **Angle fort** : « Couper les Reels et les Shorts sans supprimer Instagram ni YouTube » — problème universel et démonstration immédiate.
- **Communautés** : `r/nosurf`, `r/androidapps`, `r/fossdroid`, Mastodon (page utile même sans installer : `respire.pilmil.org/fr/sans-appli.html`).

### Semaine 4 — Sommelle (retrouver un rythme sans culpabilité)
- **Vidéos prêtes** : rendu `sommelle-social.mp4` (`pilmil-studio-video/out/social-2027-01/`) ; vidéo site `sommelle-presentation.mp4` préparée dans la PR `sommelle#69` (`docs/video/`).
- **Scripts à tourner** : `sommelle/docs/marketing/scripts-videos-social.md` (saisie du matin sans clavier, nuit sans horloge, pas de score ni de badge).
- **Communautés & relais** : Mastodon (avec l’agenda du sommeil à imprimer `sommelle.pilmil.org/agenda-du-sommeil.html`), fiche prescripteurs (`sommelle/documentation/fiche-prescripteurs/`), `r/insomnia` (en restant strictement informatif : pas un dispositif médical).

### Semaine 5 — Sillon & Fredonne (saisonnalité jardin + musiciens)
- **Sillon (mardi–jeudi)** : vidéo `sillon-social.mp4`, scripts terrain (semis selon la gelée locale, carrés en perspective, photo de feuille analysée hors ligne sans promesse de sauvegarde Google). Communautés : forums potager, Mastodon jardin, pages départements (`sillon.pilmil.org/quand-semer.html`).
- **Fredonne (vendredi–dimanche)** : vidéo `fredonne-social.mp4`, scripts musiciens (noter un air dans le bus, transposer Si♭/Mi♭/Fa en un appui, boucle lente de travail). Communautés : fanfares, harmonies, écoles de musique, `r/musicproduction` / `r/clarinet`, Mastodon musique.

### Semaine 6 — Sauve, version d’essai Etyma & fil rouge Pilmil Studio
- **Sauve (lundi–mercredi)** : vidéo `sauve-social.mp4`, scripts (urgence sans réseau, métronome 110 bpm par vibrations, rappel explicite que ça ne remplace pas une formation). Appel ouvert aux formateurs secourisme pour relire les consignes (`sauve.pilmil.org/sources.html`).
- **Etyma (jeudi–vendredi)** : vidéo `etyma-social.mp4` (`pilmil-studio-video/out/social-2027-01/`, affichant explicitement « Etyma · Démo de développement » et « Démo dév. · Russe A1 » à l’ouverture, puis « Essai public : tahitien · Brouillons IA à relire par des locuteurs »), appel honnête à relecture pour le tahitien (`pilmil.org/relecture/`, seule langue incluse dans l’APK d’essai public).
- **Fil rouge Studio (dimanche)** : carrousel ou vidéo courte récapitulative « 7 applis Android libres, 0 compte, 0 pub, 0 accès Internet » renvoyant vers `pilmil.org`.

## 4. Rythme hebdomadaire type (réutilisation légère)

| Jour | Action | Canal |
| --- | --- | --- |
| Lundi | Poster la vidéo Shotcraft 9:16 de l’appli de la semaine | TikTok, Reels, Shorts |
| Mardi | Poster le message communautaire / guide pratique utile sans installer | Mastodon + Reddit / LinuxFr |
| Mercredi | Tourner et poster le Script 1 (situation réelle en main) | TikTok, Reels, Shorts |
| Jeudi | Répondre aux commentaires + noter les frictions récurrentes dans GitHub | Tous canaux |
| Vendredi | Poster le Script 2 (preuve mode avion / manifeste APK) | TikTok, Reels, Shorts |
| Dimanche | Soumettre l’appli à un annuaire ou contacter 2–3 relais ciblés | AlternativeTo / IzzyOnDroid / mail |

## 5. Mesure sans traceur

Aucun SDK de mesure dans les applis. Relevé mensuel manuel dans un simple tableau daté :
- Visites de fiche et installations par pays (**Play Console**, **App Store Connect** le moment venu).
- Téléchargements d’APK et étoiles/forks (**GitHub Releases**).
- Vues, taux de complétion à 3 s et enregistrements (**statistiques natives TikTok / Instagram / YouTube**, en notant que ces chiffres restent agrégés).
- Nombre de tickets ouverts par des personnes externes.

Ne pas attribuer mécaniquement une hausse d’installations à une publication isolée : noter les autres changements de la même semaine.

## 6. Actions réservées à Quentin (checklist en une page)

| Priorité | Action humaine requise | Support / lien |
| --- | --- | --- |
| 1 | Relire et fusionner les PR ouvertes (roleplay UI, vidéos site, kits marketing, audio/revue Etyma) | GitHub `Pilmil-Studio/*` |
| 2 | Créer ou confirmer les comptes officiels TikTok, Instagram et YouTube Shorts Pilmil | Profil + lien bio `pilmil.org` |
| 3 | Publier les vidéos 9:16 déjà rendues (notamment `etyma-social.mp4` mis à jour pour distinguer démo russe de développement et essai tahitien) et tourner les scripts sélectionnés au téléphone/tablette | `pilmil-studio-video/out/social-2027-01/` et `scripts-videos-social.md` de chaque dépôt |
| 4 | Soumettre les demandes F-Droid et IzzyOnDroid | `esquisse/docs/marketing/fdroid/` ; `documentation/distribution-ethique-et-fdroid.md` dans Respire, Lunaison et Sommelle ; releases signées |
| 5 | Publier sur Google Play les versions issues des PR validées + mettre à jour les fiches `fastlane/metadata` | Play Console / workflows release |
| 6 | Envoyer manuellement les messages aux communautés, annuaires et relais (soignants, formateurs, jardins, fanfares) | `diffusion.md` / `kit-diffusion.md` de chaque dépôt |
| 7 | Vérifier et faire relire par des locuteurs/formateurs : tahitien (Etyma), russe A1 (audio ElevenLabs), consignes (Sauve) | `pilmil.org/relecture/`, `sauve.pilmil.org/sources.html` |
