// Essai en local, sans dépendance : sert le site et passe /avis au worker, sur SQLite.
//   node serveur-relecture/local.mjs        puis http://127.0.0.1:8787/relecture/
// HOTE, PORT et BASE_FICHIER (défaut : :memory:) se règlent par variables d'environnement.
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import worker from './worker.js';

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = resolve(ICI, '..');
const CORPS_MAX = 64 * 1024;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.ico': 'image/x-icon',
};

// Imite l'API de D1 (prepare, bind, run, first, all) au-dessus de node:sqlite.
export function adaptateurD1(db) {
  const instruction = (sql, params = []) => ({
    bind: (...valeurs) => instruction(sql, valeurs),
    async run() {
      const r = db.prepare(sql).run(...params);
      return { success: true, meta: { changes: Number(r.changes) } };
    },
    async first(colonne) {
      const ligne = db.prepare(sql).get(...params);
      if (!ligne) return null;
      return colonne ? ligne[colonne] : { ...ligne };
    },
    async all() {
      return { success: true, results: db.prepare(sql).all(...params).map((l) => ({ ...l })) };
    },
  });
  return { prepare: (sql) => instruction(sql), exec: async (sql) => db.exec(sql) };
}

export function ouvrirBase(fichier = ':memory:') {
  const db = new DatabaseSync(fichier);
  db.exec('PRAGMA busy_timeout = 5000');
  if (fichier !== ':memory:') db.exec('PRAGMA journal_mode = WAL');
  db.exec(readFileSync(resolve(ICI, 'schema.sql'), 'utf8'));
  return db;
}

async function lireCorps(req) {
  const morceaux = [];
  let total = 0;
  for await (const m of req) {
    total += m.length;
    if (total > CORPS_MAX) return null;
    morceaux.push(m);
  }
  return Buffer.concat(morceaux);
}

async function versWorker(req, res, env) {
  const corps = await lireCorps(req);
  if (!corps) {
    res.writeHead(413).end();
    return;
  }
  const avecCorps = req.method !== 'GET' && req.method !== 'HEAD';
  const requete = new Request(new URL(req.url, `http://${req.headers.host}`), {
    method: req.method,
    headers: req.headers,
    body: avecCorps ? corps : undefined,
  });
  const rep = await worker.fetch(requete, env);
  res.writeHead(rep.status, Object.fromEntries(rep.headers));
  res.end(Buffer.from(await rep.arrayBuffer()));
}

async function servirFichier(req, res) {
  let chemin;
  try {
    chemin = decodeURIComponent(new URL(req.url, 'http://local').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  const segments = chemin.split('/').filter(Boolean);
  const interdit = chemin.includes('\0') || segments.some((s) => s.startsWith('.') || s.includes('\\'))
    || segments[0]?.toLowerCase() === 'serveur-relecture';
  let cible = resolve(RACINE, '.' + chemin);
  if (interdit || (cible !== RACINE && !cible.startsWith(RACINE + sep))) {
    res.writeHead(403).end('Refusé');
    return;
  }
  try {
    if ((await stat(cible)).isDirectory()) {
      if (!chemin.endsWith('/')) {
        res.writeHead(301, { Location: chemin + '/' }).end();
        return;
      }
      cible = resolve(cible, 'index.html');
    }
    const contenu = await readFile(cible);
    res.writeHead(200, {
      'Content-Type': TYPES[extname(cible)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    });
    res.end(req.method === 'HEAD' ? undefined : contenu);
  } catch {
    res.writeHead(404).end('Introuvable');
  }
}

export function creerServeur({ base, hote = '127.0.0.1', port = 8787 }) {
  const env = {
    BASE: adaptateurD1(base),
    ORIGINES: [`http://${hote}:${port}`, `http://localhost:${port}`, `http://127.0.0.1:${port}`].join(','),
  };
  return createServer((req, res) => {
    res.setHeader('Connection', 'close'); // évite les connexions inactives coupées au moment où le navigateur les réutilise
    const route = new URL(req.url, 'http://local').pathname === '/avis' ? versWorker(req, res, env) : servirFichier(req, res);
    route.catch((e) => {
      console.error(e);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const hote = process.env.HOTE || '127.0.0.1';
  const port = Number(process.env.PORT || 8787);
  const base = ouvrirBase(process.env.BASE_FICHIER || ':memory:');
  creerServeur({ base, hote, port }).listen(port, hote, () => {
    console.log(`Essai local : http://${hote}:${port}/relecture/`);
  });
}
