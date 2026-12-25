#!/usr/bin/env node
// Récupère les avis de la base D1 (ou d'un fichier SQLite local) et produit trois fichiers dans exports/.
// Node 22+, zéro dépendance. Aucune donnée personnelle n'est affichée sur la sortie standard.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = resolve(ICI, '..');
const NOM_BASE = 'relecture-avis';
const JETON_FICHIER = join(homedir(), '.config', 'cloudflare', 'pilmil.token');

function lireSql(nom) {
  return readFileSync(join(ICI, nom), 'utf8')
    .split(/\r?\n/)
    .filter((ligne) => !ligne.trim().startsWith('--'))
    .join('\n')
    .trim();
}

function decouperSql(texte) {
  return texte
    .split(/;\s*$/m)
    .map((q) => q.trim())
    .filter(Boolean);
}

function requetes() {
  const [leconComptes, leconRemarques] = decouperSql(lireSql('lecon.sql'));
  return {
    resume: lireSql('resume.sql'),
    propositions: lireSql('propositions.sql'),
    leconComptes,
    leconRemarques,
    partage: lireSql('partage.sql'),
  };
}

export function lireDonneesSqlite(db) {
  const sql = requetes();
  const lire = (q) => db.prepare(q).all().map((ligne) => ({ ...ligne }));
  return {
    resume: lire(sql.resume),
    propositions: lire(sql.propositions),
    leconComptes: lire(sql.leconComptes),
    leconRemarques: lire(sql.leconRemarques),
    partage: lire(sql.partage),
  };
}

function lireToken() {
  const envToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  if (envToken) return envToken;
  if (existsSync(JETON_FICHIER)) {
    return readFileSync(JETON_FICHIER, 'utf8').trim();
  }
  return '';
}

function executerD1(sql, env) {
  const sortie = execFileSync(
    'npx',
    ['--yes', 'wrangler', 'd1', 'execute', NOM_BASE, '--remote', '--json', '--command', sql],
    { cwd: ICI, env, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const json = JSON.parse(sortie);
  const bloc = Array.isArray(json) ? json[0] : json;
  if (!bloc || !Array.isArray(bloc.results)) {
    throw new Error('Réponse Wrangler D1 inattendue.');
  }
  return bloc.results;
}

function lireDonneesD1() {
  const token = lireToken();
  const env = {
    ...process.env,
    WRANGLER_HIDE_BANNER: 'true',
    ...(token ? { CLOUDFLARE_API_TOKEN: token } : {}),
  };
  const sql = requetes();
  return {
    resume: executerD1(sql.resume, env),
    propositions: executerD1(sql.propositions, env),
    leconComptes: executerD1(sql.leconComptes, env),
    leconRemarques: executerD1(sql.leconRemarques, env),
    partage: executerD1(sql.partage, env),
  };
}

function indexCatalogue(ty, lecon) {
  const phrases = new Map();
  for (const s of ty.series || []) {
    for (const p of s.phrases || []) {
      phrases.set(p.id, { serieId: s.id, serie: s.titre, ty: p.ty, fr: p.fr, situation: p.situation });
    }
  }
  const passages = new Map();
  for (const part of lecon.parties || []) {
    for (const p of part.passages || []) {
      passages.set(p.id, { partie: part.titre, titre: p.titre, question: p.question });
    }
  }
  return { phrases, passages };
}

function echapperMd(texte) {
  return String(texte ?? '').replace(/\r?\n/g, ' / ').trim();
}

function blocPhrase(item, props) {
  const lignes = [
    `### \`${item.phrase}\` — ${item.serie || 'Hors catalogue'}`,
  ];
  if (item.ty) lignes.push(`- **Texte** : ${echapperMd(item.ty)}`);
  if (item.fr) lignes.push(`- **Sens** : ${echapperMd(item.fr)}`);
  lignes.push(
    `- **Votes** : oui ${item.oui}, autrement ${item.autrement}, non ${item.non}, passe ${item.passe} (référence quotidien/parfois : ${item.avis_reference}, total hors passe : ${item.total})`,
  );
  for (const pr of props) {
    const details = [];
    if (pr.proposition) details.push(`proposition : « ${echapperMd(pr.proposition)} »`);
    if (pr.remarque) details.push(`remarque : « ${echapperMd(pr.remarque)} »`);
    const meta = [pr.avis, pr.parle, pr.region, pr.nom].filter(Boolean).join(', ');
    lignes.push(`  - [${meta}] ${details.join(' — ')}`);
  }
  return lignes.join('\n');
}

export function genererRapports({
  resume,
  propositions,
  leconComptes,
  leconRemarques,
  partage,
  ty,
  lecon,
  date = new Date().toISOString(),
}) {
  const { phrases, passages } = indexCatalogue(ty, lecon);

  const propsParPhrase = new Map();
  for (const pr of propositions) {
    const liste = propsParPhrase.get(pr.phrase) || [];
    liste.push(pr);
    propsParPhrase.set(pr.phrase, liste);
  }

  const phrasesEnrichies = resume.map((row) => {
    const meta = phrases.get(row.phrase) || {};
    return {
      ...row,
      ...meta,
      propositions: propsParPhrase.get(row.phrase) || [],
    };
  });

  const aRevoir = phrasesEnrichies.filter((p) => p.decision === 'a_revoir');
  const accord = phrasesEnrichies.filter((p) => p.decision === 'accord');
  const enAttente = phrasesEnrichies.filter((p) => p.decision === 'en_attente');

  const leconEnrichie = leconComptes.map((row) => ({
    ...row,
    ...(passages.get(row.phrase) || {}),
    remarques: leconRemarques.filter((r) => r.phrase === row.phrase),
  }));

  const partagePropre = partage.map((row) => ({
    phrase: row.phrase,
    avis: row.avis,
    parle: row.parle,
    proposition: row.proposition,
    remarque: row.remarque,
  }));

  const md = [
    '# Bilan des relectures — Etyma (tahitien & Pacifique)',
    '',
    `Généré le ${date}.`,
    '',
    '## Résumé',
    `- Phrases avec au moins un avis : **${phrasesEnrichies.length}**`,
    `- À revoir (\`a_revoir\`) : **${aRevoir.length}**`,
    `- Validées (\`accord\`) : **${accord.length}**`,
    `- En attente (\`en_attente\`) : **${enAttente.length}**`,
    `- Propositions ou remarques (phrases) : **${propositions.length}**`,
    `- Passages de leçon avec avis : **${leconEnrichie.length}** (remarques : **${leconRemarques.length}**)`,
    `- Lignes partageables (accord donné, anonymisées) : **${partagePropre.length}**`,
    '',
    '## À revoir (`a_revoir`)',
    '',
    aRevoir.length ? aRevoir.map((p) => blocPhrase(p, p.propositions)).join('\n\n') : '_Aucune phrase à revoir pour l’instant._',
    '',
    '## Validées (`accord`)',
    '',
    accord.length ? accord.map((p) => blocPhrase(p, p.propositions)).join('\n\n') : '_Aucune phrase validée pour l’instant._',
    '',
    '## En attente (`en_attente`)',
    '',
    enAttente.length ? enAttente.map((p) => blocPhrase(p, p.propositions)).join('\n\n') : '_Aucune phrase en attente._',
    '',
    '## Passages de leçon',
    '',
    leconEnrichie.length
      ? leconEnrichie.map((row) => {
          const lignes = [
            `### \`${row.phrase}\`${row.titre ? ` — ${row.titre}` : ''}`,
            `- **Votes** : oui ${row.oui}, autrement ${row.autrement}, non ${row.non}, passe ${row.passe}`,
          ];
          for (const rem of row.remarques) {
            const meta = [rem.avis, rem.parle, rem.region, rem.nom].filter(Boolean).join(', ');
            lignes.push(`  - [${meta}] « ${echapperMd(rem.remarque)} »`);
          }
          return lignes.join('\n');
        }).join('\n\n')
      : '_Aucun avis sur les passages de leçon pour l’instant._',
    '',
  ].join('\n');

  const bilanJson = {
    genere_le: date,
    totaux: {
      phrases: phrasesEnrichies.length,
      a_revoir: aRevoir.length,
      accord: accord.length,
      en_attente: enAttente.length,
      propositions: propositions.length,
      passages_lecon: leconEnrichie.length,
      remarques_lecon: leconRemarques.length,
      partage: partagePropre.length,
    },
    phrases: phrasesEnrichies,
    lecon: leconEnrichie,
  };

  const partageJson = {
    genere_le: date,
    avertissement: 'Relire les textes libres avant tout envoi : une personne peut s’y être nommée.',
    lignes: partagePropre,
  };

  return {
    markdown: md,
    bilanJson,
    partageJson,
  };
}

function analyserArgs(argv) {
  const opts = { base: null, sortie: join(ICI, 'exports') };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--base' && argv[i + 1]) {
      opts.base = resolve(argv[++i]);
    } else if (argv[i] === '--sortie' && argv[i + 1]) {
      opts.sortie = resolve(argv[++i]);
    } else if (argv[i] === '--help' || argv[i] === '-h') {
      console.log('Usage : node serveur-relecture/recuperer.mjs [--base fichier.sqlite] [--sortie dossier]');
      process.exit(0);
    } else {
      throw new Error(`Option inconnue : ${argv[i]}`);
    }
  }
  return opts;
}

function main() {
  const opts = analyserArgs(process.argv.slice(2));
  const ty = JSON.parse(readFileSync(join(RACINE, 'relecture', 'ty.json'), 'utf8'));
  const lecon = JSON.parse(readFileSync(join(RACINE, 'relecture', 'lecon', 'ty-a1-u01.json'), 'utf8'));

  let donnees;
  if (opts.base) {
    const db = new DatabaseSync(opts.base, { readOnly: true });
    try {
      donnees = lireDonneesSqlite(db);
    } finally {
      db.close();
    }
  } else {
    donnees = lireDonneesD1();
  }

  const rapports = genererRapports({ ...donnees, ty, lecon });
  mkdirSync(opts.sortie, { recursive: true });
  const fichierMd = join(opts.sortie, 'bilan-relecture.md');
  const fichierJson = join(opts.sortie, 'bilan-relecture.json');
  const fichierPartage = join(opts.sortie, 'partage-institutions.json');
  writeFileSync(fichierMd, rapports.markdown, 'utf8');
  writeFileSync(fichierJson, JSON.stringify(rapports.bilanJson, null, 2) + '\n', 'utf8');
  writeFileSync(fichierPartage, JSON.stringify(rapports.partageJson, null, 2) + '\n', 'utf8');

  const t = rapports.bilanJson.totaux;
  console.log(
    `Avis récupérés : ${t.phrases} phrase(s) (${t.a_revoir} à revoir, ${t.accord} validée(s), ${t.en_attente} en attente), ` +
      `${t.propositions} proposition(s)/remarque(s), ${t.passages_lecon} passage(s) de leçon, ${t.partage} ligne(s) partageable(s).`,
  );
  console.log(`Fichiers écrits :`);
  console.log(`- ${fichierMd}`);
  console.log(`- ${fichierJson}`);
  console.log(`- ${fichierPartage}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
