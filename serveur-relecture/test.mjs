import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { adaptateurD1, ouvrirBase } from './local.mjs';
import worker from './worker.js';
import { genererRapports, lireDonneesSqlite } from './recuperer.mjs';
import ty from '../relecture/ty.json' with { type: 'json' };
import lecon from '../relecture/lecon/ty-a1-u01.json' with { type: 'json' };

const ORIGINE = 'https://pilmil.org';
const [P1, P2, P3, P4] = ty.series.flatMap((s) => s.phrases.map((p) => p.id));
const [L1, L2] = lecon.parties.flatMap((s) => s.passages.map((p) => p.id));
const lire = (nom) => readFileSync(new URL(nom, import.meta.url), 'utf8');
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function monde(extra = {}) {
  const db = ouvrirBase();
  const env = { BASE: adaptateurD1(db), ORIGINES: `${ORIGINE},http://localhost:8787`, ...extra };
  const appeler = (methode, corps, { origine = ORIGINE, type = 'application/json', entetes = {}, brut = false } = {}) => {
    const h = { ...entetes };
    if (origine) h.Origin = origine;
    if (type) h['Content-Type'] = type;
    const init = { method: methode, headers: h };
    if (corps !== undefined) init.body = brut ? corps : JSON.stringify(corps);
    return worker.fetch(new Request('https://avis.pilmil.org/avis', init), env);
  };
  return { db, env, appeler };
}

const avis = (n = 1, extra = {}) => ({
  relecteur: uuid(n), phrase: P1, avis: 'oui', proposition: '', remarque: '',
  parle: 'quotidien', region: 'Tahiti', nom: 'Test', accord: true, partage: false, ...extra,
});
const lignes = (db, sql = 'SELECT * FROM avis ORDER BY relecteur, phrase') => db.prepare(sql).all().map((l) => ({ ...l }));

test('envoi valide : 204, ligne enregistrée, textes vides en NULL', async () => {
  const { db, appeler } = monde();
  const r = await appeler('POST', avis(1, { proposition: '  Autre tournure  ' }));
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGINE);
  assert.match(r.headers.get('Vary'), /Origin/);
  const [l] = lignes(db);
  assert.equal(l.proposition, 'Autre tournure');
  assert.equal(l.remarque, null);
  assert.equal(l.region, 'Tahiti');
  assert.equal(l.cree_le, l.modifie_le);
});

test('upsert : pas de doublon, cree_le inchangé, contenu mis à jour', async () => {
  const { db, appeler } = monde();
  await appeler('POST', avis(1));
  const avant = lignes(db)[0];
  await new Promise((r) => setTimeout(r, 5));
  assert.equal((await appeler('POST', avis(1, { avis: 'non', proposition: 'Autrement' }))).status, 204);
  const apres = lignes(db);
  assert.equal(apres.length, 1);
  assert.equal(apres[0].avis, 'non');
  assert.equal(apres[0].proposition, 'Autrement');
  assert.equal(apres[0].cree_le, avant.cree_le);
  assert.notEqual(apres[0].modifie_le, avant.modifie_le);
});

test('refus de validation', async () => {
  const { db, appeler } = monde();
  const cas = {
    'clé inconnue': avis(1, { ip: '1.2.3.4' }),
    'relecteur non UUID': avis(1, { relecteur: 'abc' }),
    'relecteur UUID v1': avis(1, { relecteur: '00000000-0000-1000-8000-000000000001' }),
    'phrase inconnue': avis(1, { phrase: 'ty-inconnue' }),
    'avis hors liste': avis(1, { avis: 'peut-etre' }),
    'parle hors liste': avis(1, { parle: 'jamais' }),
    'accord absent': (() => { const a = avis(1); delete a.accord; return a; })(),
    'partage absent': (() => { const a = avis(1); delete a.partage; return a; })(),
    'partage texte': avis(1, { partage: 'oui' }),
    'accord faux': avis(1, { accord: false }),
    'accord texte': avis(1, { accord: 'true' }),
    'proposition trop longue': avis(1, { proposition: 'a'.repeat(301) }),
    'remarque trop longue': avis(1, { remarque: 'a'.repeat(501) }),
    'région trop longue': avis(1, { region: 'a'.repeat(61) }),
    'nom trop long': avis(1, { nom: 'a'.repeat(61) }),
    'nom non texte': avis(1, { nom: 12 }),
    'tableau': [avis(1)],
    'null': null,
  };
  for (const [nom, corps] of Object.entries(cas)) {
    const r = await appeler('POST', corps);
    assert.equal(r.status, 400, nom);
    assert.ok((await r.json()).erreur, nom);
  }
  assert.equal((await appeler('POST', '{pas du json', { brut: true })).status, 400);
  assert.equal((await appeler('POST', avis(1), { type: 'text/plain' })).status, 415);
  assert.equal((await appeler('POST', JSON.stringify(avis(1)), { type: null, brut: true })).status, 415);
  assert.equal(lignes(db).length, 0);
});

test('longueurs maximales acceptées, comptées après trim', async () => {
  const { db, appeler } = monde();
  const r = await appeler('POST', avis(1, {
    proposition: ` ${'a'.repeat(300)} `, remarque: 'b'.repeat(500), region: 'c'.repeat(60), nom: ` ${'d'.repeat(60)} `,
  }));
  assert.equal(r.status, 204);
  assert.equal(lignes(db)[0].proposition.length, 300);
});

test('corps trop gros : annoncé ou réellement lu', async () => {
  const { db, appeler } = monde();
  const gros = JSON.stringify(avis(1, { remarque: ' '.repeat(5000) }));
  assert.equal((await appeler('POST', gros, { brut: true })).status, 413);
  // Content-Length mensonger : la taille lue fait foi.
  const r = await appeler('POST', gros, { brut: true, entetes: { 'Content-Length': '100' } });
  assert.equal(r.status, 413);
  const annonce = await appeler('POST', '{}', { brut: true, entetes: { 'Content-Length': '99999' } });
  assert.equal(annonce.status, 413);
  assert.equal(lignes(db).length, 0);
});

test('origine absente ou non autorisée : 403, sans en-tête CORS', async () => {
  const { db, appeler } = monde();
  for (const origine of [null, 'https://autre.example', 'http://pilmil.org']) {
    const r = await appeler('POST', avis(1), { origine });
    assert.equal(r.status, 403);
    assert.equal(r.headers.get('Access-Control-Allow-Origin'), null);
    assert.match(r.headers.get('Vary'), /Origin/);
  }
  assert.equal((await appeler('OPTIONS', undefined, { origine: 'https://autre.example' })).status, 403);
  assert.equal((await appeler('DELETE', { relecteur: uuid(1) }, { origine: null })).status, 403);
  assert.equal(lignes(db).length, 0);
});

test('préconfirmation CORS, routes et méthodes', async () => {
  const { env, appeler } = monde();
  const r = await appeler('OPTIONS', undefined, { type: null });
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGINE);
  assert.match(r.headers.get('Access-Control-Allow-Methods'), /POST/);
  assert.match(r.headers.get('Access-Control-Allow-Headers'), /Content-Type/);
  const get = await appeler('GET', undefined, { type: null });
  assert.equal(get.status, 405);
  const autre = await worker.fetch(new Request('https://avis.pilmil.org/resultats', { headers: { Origin: ORIGINE } }), env);
  assert.equal(autre.status, 404);
});

test('suppression : seulement les lignes du relecteur', async () => {
  const { db, appeler } = monde();
  await appeler('POST', avis(1));
  await appeler('POST', avis(1, { phrase: P2 }));
  await appeler('POST', avis(2));
  assert.equal((await appeler('DELETE', { relecteur: uuid(1) })).status, 204);
  assert.deepEqual(lignes(db).map((l) => l.relecteur), [uuid(2)]);
  assert.equal((await appeler('DELETE', { relecteur: uuid(1) })).status, 204);
  assert.equal((await appeler('DELETE', { relecteur: 'x' })).status, 400);
  assert.equal((await appeler('DELETE', { relecteur: uuid(2), phrase: P1 })).status, 400);
  assert.equal(lignes(db).length, 1);
});

test('limitation : 429 avec l\'IP comme clé, rien d\'écrit', async () => {
  const clés = [];
  const LIMITE = { limit: async ({ key }) => { clés.push(key); return { success: false }; } };
  const { db, appeler } = monde({ LIMITE });
  const r = await appeler('POST', avis(1), { entetes: { 'CF-Connecting-IP': '203.0.113.9' } });
  assert.equal(r.status, 429);
  assert.deepEqual(clés, ['203.0.113.9']);
  assert.equal((await appeler('DELETE', { relecteur: uuid(1) })).status, 429);
  assert.equal(lignes(db).length, 0);
  const ok = monde({ LIMITE: { limit: async () => ({ success: true }) } });
  assert.equal((await ok.appeler('POST', avis(1))).status, 204);
  assert.ok(!JSON.stringify(lignes(ok.db)).includes('203.0.113'));
});

test('plafond global : 503 au-delà de 3000 lignes en 24 h', async () => {
  const { db, appeler } = monde();
  const ins = db.prepare("INSERT INTO avis VALUES (?, ?, 'oui', NULL, NULL, 'quotidien', 0, NULL, NULL, ?, ?)");
  const maintenant = new Date().toISOString();
  db.exec('BEGIN');
  for (let i = 0; i < 2999; i++) ins.run(uuid(1000 + i), P1, maintenant, maintenant);
  db.exec('COMMIT');
  assert.equal((await appeler('POST', avis(1))).status, 204);
  const r = await appeler('POST', avis(2));
  assert.equal(r.status, 503);
  assert.deepEqual(await r.json(), { erreur: 'Service saturé, réessayez plus tard.' });
  // Une réponse existante reste modifiable au plafond : l'accord peut être retiré.
  assert.equal((await appeler('POST', avis(1, { partage: true }))).status, 204);
  assert.equal((await appeler('POST', avis(1, { partage: false }))).status, 204);
  // Les lignes de plus de 24 h ne comptent pas.
  db.exec("UPDATE avis SET cree_le = '2020-01-01T00:00:00.000Z' WHERE relecteur < '00000000-0000-4000-8000-000000002000'");
  assert.equal((await appeler('POST', avis(3))).status, 204);
});

test('purge à douze mois : nom et région effacés, avis conservés', async () => {
  const { db, env, appeler } = monde();
  await appeler('POST', avis(1, { proposition: 'garde' }));
  await appeler('POST', avis(2));
  const vieux = new Date(Date.now() - 366 * 86400000).toISOString();
  const recent = new Date(Date.now() - 364 * 86400000).toISOString();
  db.prepare('UPDATE avis SET cree_le = ? WHERE relecteur = ?').run(vieux, uuid(1));
  db.prepare('UPDATE avis SET cree_le = ? WHERE relecteur = ?').run(recent, uuid(2));
  await worker.scheduled({}, env);
  const [a, b] = lignes(db);
  assert.equal(a.nom, null);
  assert.equal(a.region, null);
  assert.equal(a.proposition, 'garde');
  assert.equal(a.avis, 'oui');
  assert.equal(b.nom, 'Test');
  assert.equal(b.region, 'Tahiti');
});

test('aucune injection SQL par les textes', async () => {
  const { db, appeler } = monde();
  const piege = "x'); DROP TABLE avis; --";
  const r = await appeler('POST', avis(1, { proposition: piege, remarque: "' OR '1'='1", nom: '"; DELETE FROM avis; --', region: piege }));
  assert.equal(r.status, 204);
  assert.equal((await appeler('POST', avis(2, { phrase: P2 }))).status, 204);
  const l = lignes(db);
  assert.equal(l.length, 2);
  assert.equal(l[0].proposition, piege);
  assert.equal(l[0].nom, '"; DELETE FROM avis; --');
  assert.equal((await appeler('POST', avis(1, { phrase: `${P1}' OR '1'='1` }))).status, 400);
});

test('les contraintes de la base refusent aussi les valeurs hors liste', () => {
  const { db } = monde();
  assert.throws(() => db.exec("INSERT INTO avis VALUES ('00000000-0000-4000-8000-000000000001', 'p', 'bof', NULL, NULL, 'quotidien', 0, NULL, NULL, 'a', 'a')"));
});

test('partage SQL : seulement avec accord, sans nom, île, code ni date ; accord retiré pris en compte', async () => {
  const { db, appeler } = monde();
  await appeler('POST', avis(1, { partage: true, proposition: 'Oui partagé' }));
  await appeler('POST', avis(2, { partage: false, proposition: 'Non partagé' }));
  let l = lignes(db, lire('partage.sql'));
  assert.deepEqual(l, [{ phrase: P1, avis: 'oui', parle: 'quotidien', proposition: 'Oui partagé', remarque: null }]);
  await appeler('POST', avis(1, { partage: false }));
  l = lignes(db, lire('partage.sql'));
  assert.equal(l.length, 0);
});

test('résumé SQL : accord, a_revoir, égalité, apprends non comptés, passe hors total', async () => {
  const { db, appeler } = monde();
  const poster = (n, phrase, a, parle) => appeler('POST', avis(n, { phrase, avis: a, parle }));
  // P1 : deux « oui » de locuteurs réguliers.
  await poster(1, P1, 'oui', 'quotidien');
  await poster(2, P1, 'oui', 'parfois');
  // P2 : « autrement » + « non » contre un « oui ».
  await poster(1, P2, 'autrement', 'quotidien');
  await poster(2, P2, 'non', 'parfois');
  await poster(3, P2, 'oui', 'parfois');
  // P3 : égalité 1-1.
  await poster(1, P3, 'oui', 'quotidien');
  await poster(2, P3, 'non', 'parfois');
  // P4 : un seul avis de référence, trois « non » d'apprenants et un passe.
  await poster(1, P4, 'oui', 'quotidien');
  await poster(4, P4, 'non', 'apprends');
  await poster(5, P4, 'non', 'comprends');
  await poster(6, P4, 'non', 'apprends');
  await poster(7, P4, 'passe', 'quotidien');
  const res = Object.fromEntries(lignes(db, lire('resume.sql')).map((l) => [l.phrase, l]));
  assert.equal(res[P1].decision, 'accord');
  assert.equal(res[P1].total, 2);
  assert.equal(res[P1].dont_quotidien, 1);
  assert.equal(res[P2].decision, 'a_revoir');
  assert.deepEqual([res[P2].oui, res[P2].autrement, res[P2].non, res[P2].passe], [1, 1, 1, 0]);
  assert.equal(res[P3].decision, 'en_attente');
  assert.equal(res[P4].decision, 'en_attente');
  assert.deepEqual([res[P4].total, res[P4].oui, res[P4].non, res[P4].passe, res[P4].dont_quotidien], [4, 1, 3, 1, 1]);
  // Deux avis de référence en désaccord exact, puis un troisième qui tranche.
  await poster(3, P3, 'oui', 'parfois');
  assert.equal(lignes(db, lire('resume.sql')).find((l) => l.phrase === P3).decision, 'accord');
});

test('propositions.sql : propositions et remarques seulement', async () => {
  const { db, appeler } = monde();
  await appeler('POST', avis(1, { avis: 'autrement', proposition: 'Autre façon' }));
  await appeler('POST', avis(2, { remarque: 'Trop formel' }));
  await appeler('POST', avis(3));
  const l = lignes(db, lire('propositions.sql'));
  assert.equal(l.length, 2);
  assert.ok(l.every((x) => !('relecteur' in x)));
});

test('schema.sql peut être exécuté deux fois', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(lire('schema.sql'));
  db.exec(lire('schema.sql'));
});

test('leçon : un passage connu est accepté, un identifiant inconnu refusé', async () => {
  const { db, appeler } = monde();
  assert.equal((await appeler('POST', avis(1, { phrase: L1, remarque: 'Plutôt ainsi' }))).status, 204);
  assert.equal((await appeler('POST', avis(1, { phrase: 'ty-a1-u01-l1-inconnu' }))).status, 400);
  assert.deepEqual(lignes(db).map((l) => l.phrase), [L1]);
});

test('leçon : effacer supprime les phrases et les passages du relecteur', async () => {
  const { db, appeler } = monde();
  await appeler('POST', avis(1));
  await appeler('POST', avis(1, { phrase: L1 }));
  await appeler('POST', avis(2, { phrase: L1 }));
  assert.equal((await appeler('DELETE', { relecteur: uuid(1) })).status, 204);
  assert.deepEqual(lignes(db).map((l) => l.relecteur), [uuid(2)]);
});

test('identifiants uniques entre phrases et passages, 80 caractères au plus', () => {
  const ids = [
    ...ty.series.flatMap((s) => s.phrases.map((p) => p.id)),
    ...lecon.parties.flatMap((s) => s.passages.map((p) => p.id)),
  ];
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => id.length <= 80));
  // Les requêtes séparent les deux sortes sur ce motif.
  assert.ok(lecon.parties.every((s) => s.passages.every((p) => p.id.includes('-l1-'))));
  assert.ok(ty.series.every((s) => s.phrases.every((p) => !p.id.includes('-l1-'))));
});

test('requêtes SQL : leçon et phrases ne se mélangent pas, sauf pour le partage', async () => {
  const { db, appeler } = monde();
  await appeler('POST', avis(1, { partage: true, remarque: 'Sur la phrase' }));
  await appeler('POST', avis(1, { partage: true, phrase: L1, avis: 'non', remarque: 'Sur le passage' }));
  await appeler('POST', avis(2, { phrase: L1 }));
  await appeler('POST', avis(2, { phrase: L2, avis: 'passe' }));
  const [comptes, remarques] = lire('lecon.sql').split(/;\s*$/m).filter((q) => q.trim()).map((q) => lignes(db, q));
  assert.deepEqual(comptes, [
    { phrase: L1, oui: 1, autrement: 0, non: 1, passe: 0 },
    { phrase: L2, oui: 0, autrement: 0, non: 0, passe: 1 },
  ].sort((a, b) => a.phrase.localeCompare(b.phrase)));
  assert.deepEqual(remarques.map((l) => [l.phrase, l.remarque]), [[L1, 'Sur le passage']]);
  assert.ok(remarques.every((l) => !('relecteur' in l)));
  assert.deepEqual(lignes(db, lire('resume.sql')).map((l) => l.phrase), [P1]);
  assert.deepEqual(lignes(db, lire('propositions.sql')).map((l) => l.phrase), [P1]);
  assert.deepEqual(lignes(db, lire('partage.sql')).map((l) => l.phrase).sort(), [P1, L1].sort());
});

test('catalogue étendu : A1, B2 et Pacifique acceptés et comptés par resume.sql', async () => {
  const bySerie = Object.fromEntries(ty.series.map((s) => [s.id, s.phrases]));
  const a1 = bySerie.a1[0].id;
  const b2 = bySerie.b2[0].id;
  const pac = bySerie.pacifique[0].id;
  const { db, appeler } = monde();
  for (const id of [a1, b2, pac]) {
    assert.equal((await appeler('POST', avis(1, { phrase: id }))).status, 204);
  }
  assert.deepEqual(
    lignes(db, lire('resume.sql')).map((l) => l.phrase),
    [a1, b2, pac].sort(),
  );
  // Aucun identifiant de ty.json ne doit être filtré comme passage de leçon (-l[0-9]-).
  const allTyIds = ty.series.flatMap((s) => s.phrases.map((p) => p.id));
  assert.ok(allTyIds.every((id) => !/-l\d+-/.test(id)));
  assert.ok(allTyIds.length >= 500);
});

test('recuperer.mjs : classement, enrichissement et anonymisation du partage', async () => {
  const { db, appeler } = monde();
  await appeler('POST', avis(1, { phrase: P1, avis: 'oui', partage: true, nom: 'Alice', region: 'Tahiti' }));
  await appeler('POST', avis(2, { phrase: P1, avis: 'oui', partage: false }));
  await appeler('POST', avis(1, { phrase: P2, avis: 'non', proposition: 'Autre forme', remarque: 'Note', nom: 'Alice', region: 'Moorea' }));
  await appeler('POST', avis(2, { phrase: P2, avis: 'autrement', proposition: 'Variante 2' }));
  await appeler('POST', avis(1, { phrase: L1, avis: 'autrement', remarque: 'Passage à affiner' }));

  const donnees = lireDonneesSqlite(db);
  const r = genererRapports({ ...donnees, ty, lecon, date: '2026-12-25T00:00:00Z' });
  assert.equal(r.bilanJson.totaux.accord, 1);
  assert.equal(r.bilanJson.totaux.a_revoir, 1);
  assert.equal(r.bilanJson.totaux.passages_lecon, 1);
  assert.equal(r.bilanJson.totaux.partage, 1);
  assert.ok(r.markdown.includes('## À revoir (`a_revoir`)'));
  assert.ok(r.markdown.includes('Autre forme'));
  assert.ok(r.markdown.includes('Passage à affiner'));
  const lignePartage = r.partageJson.lignes[0];
  assert.equal(lignePartage.phrase, P1);
  assert.ok(!('relecteur' in lignePartage));
  assert.ok(!('nom' in lignePartage));
  assert.ok(!('region' in lignePartage));
  assert.ok(!('modifie_le' in lignePartage));
});
