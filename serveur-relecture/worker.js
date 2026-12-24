// Service d'avis des pages /relecture/ et /relecture/lecon/ : Cloudflare Worker + D1, sans dépendance.
// Pas de route de lecture : les résultats se lisent avec wrangler (voir README.md).
import phrases from '../relecture/ty.json' with { type: 'json' };
import lecon from '../relecture/lecon/ty-a1-u01.json' with { type: 'json' };

// Un passage de leçon s'enregistre comme une phrase.
const PHRASES = new Set([
  ...phrases.series.flatMap((s) => s.phrases.map((p) => p.id)),
  ...lecon.parties.flatMap((s) => s.passages.map((p) => p.id)),
]);
const AVIS = new Set(['oui', 'autrement', 'non', 'passe']);
const PARLE = new Set(['quotidien', 'parfois', 'comprends', 'apprends']);
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TEXTES = { proposition: 300, remarque: 500, region: 60, nom: 60 };
const CLES = new Set(['relecteur', 'phrase', 'avis', 'parle', 'accord', 'partage', ...Object.keys(TEXTES)]);
const TAILLE_MAX = 4096;
const PLAFOND_24H = 3000;
const UN_JOUR = 24 * 3600 * 1000;
const DOUZE_MOIS = 365 * UN_JOUR;

class Refus extends Error {
  constructor(statut, message, entetes = {}) {
    super(message);
    this.statut = statut;
    this.entetes = entetes;
  }
}

export default {
  async fetch(request, env) {
    try {
      return await traiter(request, env);
    } catch (e) {
      if (e instanceof Refus) return reponse(request, env, e.statut, { erreur: e.message }, e.entetes);
      return reponse(request, env, 500, { erreur: 'Erreur du service.' });
    }
  },

  // Déclenché chaque jour : le nom et la région ne sont gardés que douze mois.
  async scheduled(_controle, env) {
    const limite = new Date(Date.now() - DOUZE_MOIS).toISOString();
    await env.BASE.prepare('UPDATE avis SET nom = NULL, region = NULL WHERE cree_le < ? AND (nom IS NOT NULL OR region IS NOT NULL)')
      .bind(limite)
      .run();
  },
};

function origineAutorisee(request, env) {
  const origine = request.headers.get('Origin');
  if (!origine) return null;
  const liste = String(env.ORIGINES || '').split(',').map((s) => s.trim()).filter(Boolean);
  return liste.includes(origine) ? origine : null;
}

function reponse(request, env, statut, corps, extra = {}) {
  const entetes = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin', ...extra });
  const origine = origineAutorisee(request, env);
  if (origine) entetes.set('Access-Control-Allow-Origin', origine);
  if (corps !== undefined) entetes.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(corps === undefined ? null : JSON.stringify(corps), { status: statut, headers: entetes });
}

async function traiter(request, env) {
  if (new URL(request.url).pathname !== '/avis') throw new Refus(404, 'Introuvable.');
  const methode = request.method;
  if (methode !== 'POST' && methode !== 'DELETE' && methode !== 'OPTIONS') {
    throw new Refus(405, 'Méthode non permise.', { Allow: 'POST, DELETE, OPTIONS' });
  }
  if (!origineAutorisee(request, env)) throw new Refus(403, 'Origine non autorisée.');
  if (methode === 'OPTIONS') {
    return reponse(request, env, 204, undefined, {
      'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    });
  }

  // L'adresse IP ne sert qu'à la limitation : jamais écrite en base ni journalisée.
  if (env.LIMITE) {
    const ip = request.headers.get('CF-Connecting-IP') || 'inconnue';
    const { success } = await env.LIMITE.limit({ key: ip });
    if (!success) throw new Refus(429, 'Trop de requêtes, réessayez dans une minute.', { 'Retry-After': '60' });
  }

  if (!/^application\/json\s*(;|$)/i.test(request.headers.get('Content-Type') || '')) {
    throw new Refus(415, 'Content-Type application/json requis.');
  }
  const donnees = await lireJson(request);
  if (methode === 'POST') return enregistrer(request, env, donnees);
  return effacer(request, env, donnees);
}

async function lireJson(request) {
  if (Number(request.headers.get('Content-Length')) > TAILLE_MAX) throw new Refus(413, 'Corps trop gros.');
  const morceaux = [];
  let total = 0;
  const lecteur = request.body?.getReader();
  while (lecteur) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.byteLength;
    if (total > TAILLE_MAX) {
      await lecteur.cancel();
      throw new Refus(413, 'Corps trop gros.');
    }
    morceaux.push(value);
  }
  const octets = new Uint8Array(total);
  let position = 0;
  for (const m of morceaux) {
    octets.set(m, position);
    position += m.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(octets));
  } catch {
    throw new Refus(400, 'JSON invalide.');
  }
}

function invalide(champ) {
  throw new Refus(400, `Champ invalide : ${champ}.`);
}

function verifierObjet(d, autorisees) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Refus(400, 'Corps invalide.');
  for (const cle of Object.keys(d)) if (!autorisees.has(cle)) throw new Refus(400, 'Champ inconnu.');
}

function valider(d) {
  verifierObjet(d, CLES);
  if (typeof d.relecteur !== 'string' || !UUID_V4.test(d.relecteur)) invalide('relecteur');
  if (typeof d.phrase !== 'string' || !PHRASES.has(d.phrase)) invalide('phrase');
  if (typeof d.avis !== 'string' || !AVIS.has(d.avis)) invalide('avis');
  if (typeof d.parle !== 'string' || !PARLE.has(d.parle)) invalide('parle');
  if (d.accord !== true) throw new Refus(400, 'Accord requis.');
  if (typeof d.partage !== 'boolean') invalide('partage');
  const sortie = { relecteur: d.relecteur, phrase: d.phrase, avis: d.avis, parle: d.parle, partage: d.partage ? 1 : 0 };
  for (const [cle, max] of Object.entries(TEXTES)) {
    const valeur = d[cle] === undefined ? '' : d[cle];
    if (typeof valeur !== 'string') invalide(cle);
    const texte = valeur.trim();
    if (texte.length > max) invalide(cle);
    sortie[cle] = texte || null;
  }
  return sortie;
}

async function enregistrer(request, env, donnees) {
  const a = valider(donnees);
  const maintenant = Date.now();
  const depuis = new Date(maintenant - UN_JOUR).toISOString();
  const { n } = await env.BASE.prepare('SELECT COUNT(*) AS n FROM avis WHERE cree_le > ?').bind(depuis).first();
  const connue = n >= PLAFOND_24H
    && await env.BASE.prepare('SELECT 1 AS oui FROM avis WHERE relecteur = ? AND phrase = ?').bind(a.relecteur, a.phrase).first();
  // Au plafond, modifier une réponse ou retirer un accord reste possible.
  if (n >= PLAFOND_24H && !connue) throw new Refus(503, 'Service saturé, réessayez plus tard.', { 'Retry-After': '3600' });

  const instant = new Date(maintenant).toISOString();
  await env.BASE.prepare(
    `INSERT INTO avis (relecteur, phrase, avis, proposition, remarque, parle, partage, region, nom, cree_le, modifie_le)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (relecteur, phrase) DO UPDATE SET
       avis = excluded.avis, proposition = excluded.proposition, remarque = excluded.remarque,
       parle = excluded.parle, partage = excluded.partage, region = excluded.region, nom = excluded.nom, modifie_le = excluded.modifie_le`,
  )
    .bind(a.relecteur, a.phrase, a.avis, a.proposition, a.remarque, a.parle, a.partage, a.region, a.nom, instant, instant)
    .run();
  return reponse(request, env, 204);
}

async function effacer(request, env, donnees) {
  verifierObjet(donnees, new Set(['relecteur']));
  if (typeof donnees.relecteur !== 'string' || !UUID_V4.test(donnees.relecteur)) invalide('relecteur');
  await env.BASE.prepare('DELETE FROM avis WHERE relecteur = ?').bind(donnees.relecteur).run();
  return reponse(request, env, 204);
}
