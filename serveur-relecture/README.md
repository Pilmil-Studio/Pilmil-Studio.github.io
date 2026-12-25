# Service d'avis de la page « Relire le tahitien »

Petit Cloudflare Worker avec une base D1, sans dépendance. Il reçoit les avis des pages `/relecture/` et `/relecture/lecon/` (`POST /avis`) et les efface à la demande (`DELETE /avis`). Il n'a aucune route de lecture : les résultats se lisent avec `wrangler`.

Les phrases connues viennent de `../relecture/ty.json` et les passages de leçon de `../relecture/lecon/ty-a1-u01.json`, importés par `worker.js`. L'identifiant d'un passage s'enregistre dans la colonne `phrase`.

## Essai en local

Node 22 ou plus (`node:sqlite`), rien à installer.

```
node serveur-relecture/local.mjs
```

Puis ouvrir <http://127.0.0.1:8787/relecture/>. Le serveur sert le site (hors `serveur-relecture/` et `.git`) et passe `/avis` au worker. Variables : `HOTE`, `PORT`, `BASE_FICHIER` (fichier SQLite ; sinon base en mémoire, perdue à l'arrêt). Sur `localhost` et `127.0.0.1`, la page parle au serveur local au lieu de `avis.pilmil.org`.

## Tests

```
node --test serveur-relecture/test.mjs
```

## Déploiement

Depuis `serveur-relecture/`, avec un compte Cloudflare et Wrangler 4.36 ou plus (limitation de débit) :

1. Créer la base dans l'Union européenne : `npx wrangler d1 create relecture-avis --jurisdiction eu`. Noter le `database_id` affiché.
2. Créer les tables : `npx wrangler d1 execute relecture-avis --remote --file schema.sql`.
3. Remplacer `A_REMPLIR` par l'identifiant dans `wrangler.toml`.
4. Déployer : `npx wrangler deploy`. Le domaine `avis.pilmil.org` est créé par la route `custom_domain` (la zone `pilmil.org` doit être gérée par ce compte Cloudflare).
5. Vérifier : la page `https://pilmil.org/relecture/` envoie bien ses réponses, et `ORIGINES` ne contient que `https://pilmil.org`.

`wrangler.toml` règle aussi la limitation (120 requêtes par minute et par adresse IP, par site Cloudflare), le plafond global (3000 lignes créées en 24 h, dans `worker.js`) et la purge quotidienne : le nom et la région sont effacés au bout de 365 jours.

## Mettre en ligne une leçon

Déployer le worker (`npx wrangler deploy`) **avant** de publier la page : sinon il ne connaît pas les passages et refuse les envois (400). Aucune migration de la base n'est nécessaire.

## Lire les résultats

Commande directe (lit `CLOUDFLARE_API_TOKEN`, sinon `~/.config/cloudflare/pilmil.token`) :

```
node serveur-relecture/recuperer.mjs
```

Écrit trois fichiers dans `serveur-relecture/exports/` (ignoré par git pour éviter de committer des noms ou îles) :
- `bilan-relecture.md` : synthèse lisible par décision (`a_revoir`, `accord`, `en_attente`), propositions/remarques et passages de leçon ;
- `bilan-relecture.json` : export JSON structuré et enrichi avec `ty.json` et `lecon/ty-a1-u01.json` ;
- `partage-institutions.json` : lignes anonymisées (`partage = 1`, sans code, nom, île ni date). Relire les textes libres avant tout envoi.

Essai sur une base locale : `node serveur-relecture/recuperer.mjs --base chemin/vers/base.sqlite`.

Requêtes SQL brutes :

```
npx wrangler d1 execute relecture-avis --remote --command="$(cat resume.sql)"
npx wrangler d1 execute relecture-avis --remote --command="$(cat propositions.sql)"
npx wrangler d1 execute relecture-avis --remote --command="$(cat lecon.sql)"
```

Avec `--file`, Wrangler exécute le fichier sur la base distante sans afficher les lignes : garder `--command=`.

- `resume.sql` : une ligne par phrase ayant au moins une réponse. La colonne `decision` ne compte que les locuteurs `quotidien` et `parfois` : `accord` (au moins 2 avis hors « passe » et « oui » majoritaire), `a_revoir` (au moins 2 avis et « autrement » + « non » majoritaires), sinon `en_attente`.
- `lecon.sql` : les passages de leçon seulement (identifiants contenant `-l1-`, `-l2-`…) : nombre d'avis par valeur, puis les remarques. `resume.sql` et `propositions.sql` les excluent ; `partage.sql` les garde.
- `partage.sql` : ce qui peut être transmis à une institution (accord donné, sans nom, ni code, ni île). Relire les textes libres avant d'envoyer.
- `propositions.sql` : propositions et remarques, avec la phrase, l'avis, le niveau du locuteur, la région et le nom éventuel.

## Règle sur les phrases

Si le texte d'une phrase change dans `ty.json`, lui donner un nouvel `id` : les avis déjà reçus portent sur l'ancien texte et ne doivent pas s'appliquer au nouveau.

La même règle vaut pour les passages de leçon.
