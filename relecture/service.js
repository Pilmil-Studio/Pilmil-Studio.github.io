// Ce que partagent /relecture/ et /relecture/lecon/ : réponses gardées dans le navigateur (localStorage,
// ou en mémoire s'il est indisponible), envoi au service, profil, signature et effacement.

export const CLE = 'pilmil-relecture';
const principal = document.getElementById('haut');
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const API = local ? location.origin : principal.dataset.api;
export const $ = (id) => document.getElementById(id);

export let etat = charger();
export let stockageOk = true;
export let effacementEnCours = false;
export const enCours = new Set();
let auChangement = () => {};

// Appelée après chaque tentative d'envoi.
export function suivreEnvois(fonction) {
  auChangement = fonction;
}

/* Stockage */

function neuf() {
  return { relecteur: null, profil: null, reponses: {} };
}

function charger() {
  try {
    const e = JSON.parse(localStorage.getItem(CLE));
    if (e && typeof e === 'object' && e.reponses && typeof e.reponses === 'object') return { ...neuf(), ...e };
  } catch { /* stockage absent ou illisible : on repart de zéro, en mémoire */ }
  return neuf();
}

export function recharger() {
  if (stockageOk) etat = charger();
}

export function sauver() {
  try {
    localStorage.setItem(CLE, JSON.stringify(etat));
    stockageOk = true;
  } catch {
    stockageOk = false;
  }
}

function effacerLocal() {
  try { localStorage.removeItem(CLE); } catch { /* rien à effacer */ }
  etat = neuf();
}

function nouveauCode() {
  const o = crypto.getRandomValues(new Uint8Array(16));
  o[6] = (o[6] & 15) | 64;
  o[8] = (o[8] & 63) | 128;
  const h = [...o].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/* Textes */

// Aucune ponctuation double ne passe seule à la ligne.
export function typo(t) {
  return t.replace(/\s+([?!:;»])/g, '\u00A0$1').replace(/(«)\s+/g, '$1\u00A0');
}

export function pluriel(n, un, plusieurs) {
  return `${n} ${n > 1 ? plusieurs : un}`;
}

/* Envoi au service */

// AbortSignal.timeout manque aux navigateurs plus anciens.
function delai(ms) {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

export function noter(phrase, { avis, proposition, remarque }) {
  const donnees = {
    relecteur: etat.relecteur,
    phrase,
    avis,
    proposition,
    remarque,
    parle: etat.profil.parle,
    region: etat.profil.region,
    nom: etat.profil.nom,
    accord: true,
    partage: etat.profil.partage === true,
  };
  const avant = etat.reponses[phrase];
  if (avant?.envoyee && JSON.stringify(avant.donnees) === JSON.stringify(donnees)) return;
  etat.reponses[phrase] = { donnees, envoyee: false, refus: 0, rev: (avant?.rev || 0) + 1 };
  sauver();
  envoyer(phrase);
}

async function envoyer(phrase) {
  const r = etat.reponses[phrase];
  if (!r || r.envoyee || enCours.has(phrase) || effacementEnCours) return;
  enCours.add(phrase);
  const rev = r.rev;
  let issue = 'plus-tard';
  try {
    const rep = await fetch(`${API}/avis`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(r.donnees),
      credentials: 'omit',
      signal: delai(10000),
    });
    if (rep.ok) issue = 'ok';
    else if (rep.status !== 429 && rep.status < 500) issue = rep.status;
  } catch { /* réseau coupé ou délai dépassé */ }
  enCours.delete(phrase);

  const courant = etat.reponses[phrase];
  if (courant && courant.rev === rev) {
    if (issue === 'ok') courant.envoyee = true;
    else if (typeof issue === 'number') courant.refus = issue;
    sauver();
  } else if (courant && !courant.envoyee) {
    envoyer(phrase);
  }
  auChangement();
}

export async function envoyerEnAttente(manuel) {
  const ids = Object.keys(etat.reponses).filter((id) => {
    const r = etat.reponses[id];
    return !r.envoyee && (manuel || !r.refus);
  });
  if (manuel) for (const id of ids) etat.reponses[id].refus = 0;
  await Promise.all(ids.map(envoyer));
}

export function bilan() {
  const rs = Object.entries(etat.reponses);
  // Un envoi en route n'est ni envoyé ni en attente : le message n'apparaît qu'en cas d'échec.
  const attente = rs.filter(([id, r]) => !r.envoyee && !enCours.has(id)).map(([, r]) => r);
  return {
    envoyees: rs.filter(([, r]) => r.envoyee).length,
    enRoute: rs.filter(([id, r]) => !r.envoyee && enCours.has(id)).length,
    attente: attente.length,
    refusees: attente.filter((r) => r.refus),
  };
}

export function messageAttente(b) {
  const parties = [];
  const simples = b.attente - b.refusees.length;
  if (b.refusees.length) {
    parties.push(`Le service a refusé ${pluriel(b.refusees.length, 'réponse', 'réponses')} (erreur ${b.refusees[0].refus}). Elles restent dans ce navigateur mais ne sont pas envoyées. Vous pouvez nous écrire à contact@pilmil.org.`);
  }
  if (simples === 1) parties.push('Réponse gardée dans ce navigateur, pas encore envoyée.');
  else if (simples > 1) parties.push(`${simples} réponses gardées dans ce navigateur, pas encore envoyées.`);
  if (!stockageOk) parties.push('Le stockage du navigateur est indisponible : vos réponses seront perdues si vous fermez cette page.');
  return parties.join(' ');
}

/* Profil */

export function erreurChamp(id, message) {
  const e = $(id);
  e.textContent = message;
  e.hidden = !message;
}

export function remplirProfil() {
  const p = etat.profil;
  for (const radio of document.querySelectorAll('input[name="parle"]')) radio.checked = !!p && radio.value === p.parle;
  $('accord').checked = !!p;
  $('partage').checked = !!p?.partage;
}

// Lit le formulaire de profil, l'enregistre s'il est complet et dit s'il l'est.
export function validerProfil() {
  const p = {
    parle: document.querySelector('input[name="parle"]:checked')?.value || '',
    partage: $('partage').checked,
    region: etat.profil?.region || '',
    nom: etat.profil?.nom || '',
  };
  const accord = $('accord').checked;
  erreurChamp('erreur-parle', p.parle ? '' : 'Indiquez comment vous parlez tahitien.');
  erreurChamp('erreur-accord', accord ? '' : 'Cochez cette case pour continuer.');
  if (!p.parle || !accord) {
    (p.parle ? $('accord') : document.querySelector('input[name="parle"]')).focus();
    return false;
  }
  etat.relecteur ||= nouveauCode();
  // Un accord retiré ou ajouté vaut aussi pour les réponses déjà données.
  if (etat.profil && etat.profil.partage !== p.partage) renvoyerAvec({ partage: p.partage });
  etat.profil = p;
  sauver();
  envoyerEnAttente(false);
  return true;
}

// Ces champs accompagnent chaque réponse : les changer après coup renvoie celles déjà données.
function renvoyerAvec(champs) {
  for (const r of Object.values(etat.reponses)) {
    Object.assign(r.donnees, champs);
    Object.assign(r, { envoyee: false, refus: 0, rev: r.rev + 1 });
  }
}

/* Signature et partage */

export async function signerAvec(region, nom) {
  if (region === etat.profil.region && nom === etat.profil.nom) return;
  Object.assign(etat.profil, { region, nom });
  renvoyerAvec({ region, nom });
  sauver();
  await envoyerEnAttente(false);
}

export function statutSignature() {
  const b = bilan();
  return b.enRoute ? 'Envoi en cours…' : b.attente ? 'Pas encore envoyé.' : 'Enregistré.';
}

export async function partager(statut, texte) {
  const url = document.querySelector('link[rel="canonical"]').href;
  try {
    if (navigator.share) {
      await navigator.share({ title: document.title, text: texte, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    statut.textContent = 'Lien copié.';
  } catch (e) {
    if (e.name !== 'AbortError') statut.textContent = `Lien à copier : ${url}`;
  }
}

/* Effacement */

// Vrai seulement si le service a confirmé : le navigateur est alors vidé aussi.
export async function effacerReponses() {
  effacementEnCours = true;
  // Un envoi encore en route arriverait après l'effacement.
  while (enCours.size) await new Promise((ok) => setTimeout(ok, 100));
  try {
    const rep = await fetch(`${API}/avis`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ relecteur: etat.relecteur }),
      credentials: 'omit',
      signal: delai(10000),
    });
    if (!rep.ok) throw new Error(String(rep.status));
  } catch {
    effacementEnCours = false;
    envoyerEnAttente(false);
    return false;
  }
  effacementEnCours = false;
  effacerLocal();
  return true;
}
