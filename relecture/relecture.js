// Relecture du tahitien : une phrase à la fois, chaque réponse part aussitôt au service.
// Les réponses sont d'abord gardées dans le navigateur (localStorage, ou en mémoire s'il est indisponible).

const CLE = 'pilmil-relecture';
const principal = document.getElementById('haut');
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const API = local ? location.origin : principal.dataset.api;
const $ = (id) => document.getElementById(id);

const ecrans = { accueil: $('ecran-accueil'), phrase: $('ecran-phrase'), fin: $('ecran-fin') };
let etat = charger();
let stockageOk = true;
let catalogue = null;
let serie = null;
let ordre = [];
let position = 0;
const enCours = new Set();
let effacementEnCours = false;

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

function sauver() {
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
function typo(t) {
  return t.replace(/\s+([?!:;»])/g, '\u00A0$1').replace(/(«)\s+/g, '$1\u00A0');
}

function pluriel(n, un, plusieurs) {
  return `${n} ${n > 1 ? plusieurs : un}`;
}

function montrer(nom) {
  for (const [cle, ecran] of Object.entries(ecrans)) ecran.hidden = cle !== nom;
  window.scrollTo({ top: 0, behavior: 'instant' });
  ecrans[nom].querySelector('h1').focus({ preventScroll: true });
}

/* Ordre : mélangé une fois par relecteur et par série, stable ensuite */

function graine(texte) {
  let h = 1779033703 ^ texte.length;
  for (let i = 0; i < texte.length; i++) {
    h = Math.imul(h ^ texte.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

function melanger(liste, cle) {
  let a = graine(cle);
  const hasard = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const copie = [...liste];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

/* Envoi au service */

// AbortSignal.timeout manque aux navigateurs plus anciens.
function delai(ms) {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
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
  afficherStatut();
}

async function envoyerEnAttente(manuel) {
  const ids = Object.keys(etat.reponses).filter((id) => {
    const r = etat.reponses[id];
    return !r.envoyee && (manuel || !r.refus);
  });
  if (manuel) for (const id of ids) etat.reponses[id].refus = 0;
  await Promise.all(ids.map(envoyer));
}

function bilan() {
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

function messageAttente(b) {
  const parties = [];
  const simples = b.attente - b.refusees.length;
  if (b.refusees.length) {
    parties.push(`Le service a refusé ${pluriel(b.refusees.length, 'réponse', 'réponses')} (erreur ${b.refusees[0].refus}). Elles restent dans ce navigateur mais ne sont pas envoyées. Vous pouvez nous écrire à pilmil.studio@proton.me.`);
  }
  if (simples === 1) parties.push('Réponse gardée dans ce navigateur, pas encore envoyée.');
  else if (simples > 1) parties.push(`${simples} réponses gardées dans ce navigateur, pas encore envoyées.`);
  if (!stockageOk) parties.push('Le stockage du navigateur est indisponible : vos réponses seront perdues si vous fermez cette page.');
  return parties.join(' ');
}

function afficherStatut() {
  const b = bilan();
  $('statut-texte').textContent = messageAttente(b);
  $('reessayer-phrase').hidden = b.attente === 0;
  if (!ecrans.fin.hidden) {
    afficherFin();
    afficherSignature();
  }
}

/* Accueil */

function profilDepuisFormulaire() {
  return {
    parle: document.querySelector('input[name="parle"]:checked')?.value || '',
    partage: $('partage').checked,
    region: etat.profil?.region || '',
    nom: etat.profil?.nom || '',
  };
}

function remplirAccueil() {
  const p = etat.profil;
  for (const radio of document.querySelectorAll('input[name="parle"]')) radio.checked = !!p && radio.value === p.parle;
  $('accord').checked = !!p;
  $('partage').checked = !!p?.partage;
  dessinerSeries();
}

function relues(s) {
  return s.phrases.filter((p) => etat.reponses[p.id]).length;
}

function dessinerSeries() {
  const liste = $('liste-series');
  liste.replaceChildren();
  if (!catalogue) return;
  for (const s of catalogue.series) {
    const n = relues(s);
    const li = document.createElement('li');
    const bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.className = 'serie';
    const titre = document.createElement('span');
    titre.className = 'serie-titre';
    titre.textContent = typo(s.titre);
    const info = document.createElement('span');
    info.className = 'serie-info';
    let texte = pluriel(s.phrases.length, 'phrase', 'phrases');
    if (n) texte += `, ${n} ${n > 1 ? 'déjà relues' : 'déjà relue'}`;
    info.textContent = texte;
    bouton.append(titre, info);
    bouton.addEventListener('click', () => valider(() => demarrer(s.id)));
    li.append(bouton);
    liste.append(li);
  }
}

function erreurChamp(id, message) {
  const e = $(id);
  e.textContent = message;
  e.hidden = !message;
}

function valider(suite) {
  const p = profilDepuisFormulaire();
  const accord = $('accord').checked;
  erreurChamp('erreur-parle', p.parle ? '' : 'Indiquez comment vous parlez tahitien.');
  erreurChamp('erreur-accord', accord ? '' : 'Cochez cette case pour continuer.');
  if (!p.parle) return document.querySelector('input[name="parle"]').focus();
  if (!accord) return $('accord').focus();
  $('message-accueil').hidden = true;
  etat.relecteur ||= nouveauCode();
  // Un accord retiré ou ajouté vaut aussi pour les réponses déjà données.
  if (etat.profil && etat.profil.partage !== p.partage) renvoyerAvec({ partage: p.partage });
  etat.profil = p;
  sauver();
  envoyerEnAttente(false);
  suite();
}

/* Relecture */

function nonRelues() {
  const toutes = catalogue ? catalogue.series.flatMap((s) => s.phrases) : [];
  return melanger(toutes, `${etat.relecteur}:toutes`).filter((p) => !etat.reponses[p.id]);
}

function demarrerCourte() {
  if (!catalogue) return;
  ordre = nonRelues().slice(0, 3);
  if (!ordre.length) return finir();
  serie = { titre: 'Relire le tahitien' };
  position = 0;
  afficherPhrase();
}

function demarrer(idSerie) {
  serie = catalogue.series.find((s) => s.id === idSerie);
  ordre = melanger(serie.phrases, `${etat.relecteur}:${serie.id}`);
  position = ordre.findIndex((p) => !etat.reponses[p.id]);
  if (position < 0) position = 0;
  afficherPhrase();
}

function afficherPhrase() {
  const p = ordre[position];
  const r = etat.reponses[p.id]?.donnees;
  $('serie-titre').textContent = typo(serie.titre);
  $('titre-phrase').textContent = `Phrase ${position + 1} sur ${ordre.length}`;
  const barre = $('progression');
  barre.max = ordre.length;
  barre.value = position;
  $('situation').textContent = typo(p.situation);
  $('phrase-ty').textContent = typo(p.ty);
  $('sens').textContent = typo(p.fr);
  $('question').textContent = typo(p.doute);
  for (const radio of document.querySelectorAll('input[name="avis"]')) radio.checked = r?.avis === radio.value;
  $('proposition').value = r?.proposition || '';
  $('remarque').value = r?.remarque || '';
  erreurChamp('erreur-avis', '');
  majProposition();
  $('precedente').hidden = position === 0;
  afficherStatut();
  montrer('phrase');
}

function majProposition() {
  const avis = document.querySelector('input[name="avis"]:checked')?.value;
  $('zone-proposition').hidden = avis !== 'autrement' && avis !== 'non';
}

function enregistrer(phrase, avis) {
  const reserve = avis === 'autrement' || avis === 'non';
  const donnees = {
    relecteur: etat.relecteur,
    phrase,
    avis,
    proposition: reserve ? $('proposition').value.trim() : '',
    remarque: $('remarque').value.trim(),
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

// En quittant une phrase, un avis déjà coché est enregistré avec ce qui est écrit.
function garderSaisie() {
  const avis = document.querySelector('input[name="avis"]:checked')?.value;
  if (avis) enregistrer(ordre[position].id, avis);
}

/* Fin */

function afficherFin() {
  const b = bilan();
  $('code-relecteur').textContent = etat.relecteur || '';
  $('bilan-envoyees').textContent = b.envoyees
    ? `${pluriel(b.envoyees, 'réponse envoyée', 'réponses envoyées')}. Merci de votre aide.`
    : 'Aucune réponse n’est encore envoyée.';
  if (b.enRoute) $('bilan-envoyees').textContent += ' Envoi en cours…';
  $('bilan-attente').textContent = b.attente
    ? `${pluriel(b.attente, 'réponse en attente', 'réponses en attente')} d’envoi, gardées dans ce navigateur.` + (b.refusees.length ? ` ${messageAttente({ ...b, attente: b.refusees.length })}` : '')
    : '';
  if (b.attente && !stockageOk) $('bilan-attente').textContent = `${pluriel(b.attente, 'réponse', 'réponses')} en attente d’envoi. Ne fermez pas cette page avant l’envoi : rien n’est gardé dans ce navigateur.`;
  $('reessayer-fin').hidden = b.attente === 0;
  const reste = nonRelues().length;
  $('encore').hidden = reste === 0;
  $('encore').textContent = reste === 1 ? 'Relire la dernière phrase' : `Encore ${reste === 2 ? 'deux' : 'trois'} phrases`;
  $('formulaire-signature').hidden = !Object.keys(etat.reponses).length;
}

function finir() {
  $('region').value = etat.profil.region;
  $('nom').value = etat.profil.nom;
  signatureDemandee = false;
  $('signature-statut').textContent = '';
  $('partage-statut').textContent = '';
  afficherFin();
  montrer('fin');
}

// Ces champs accompagnent chaque réponse : les changer après coup renvoie celles déjà données.
function renvoyerAvec(champs) {
  for (const r of Object.values(etat.reponses)) {
    Object.assign(r.donnees, champs);
    Object.assign(r, { envoyee: false, refus: 0, rev: r.rev + 1 });
  }
}

let signatureDemandee = false;

async function signer() {
  const region = $('region').value.trim();
  const nom = $('nom').value.trim();
  if (region !== etat.profil.region || nom !== etat.profil.nom) {
    Object.assign(etat.profil, { region, nom });
    renvoyerAvec({ region, nom });
    sauver();
    await envoyerEnAttente(false);
  }
  signatureDemandee = true;
  afficherSignature();
}

function afficherSignature() {
  if (!signatureDemandee) return;
  const b = bilan();
  $('signature-statut').textContent = b.enRoute ? 'Envoi en cours…' : b.attente ? 'Pas encore envoyé.' : 'Enregistré.';
}

async function partager() {
  const url = document.querySelector('link[rel="canonical"]').href;
  try {
    if (navigator.share) {
      await navigator.share({ title: document.title, text: 'Vous parlez tahitien ? Dites si ces phrases sonnent juste.', url });
      return;
    }
    await navigator.clipboard.writeText(url);
    $('partage-statut').textContent = 'Lien copié.';
  } catch (e) {
    if (e.name !== 'AbortError') $('partage-statut').textContent = `Lien à copier : ${url}`;
  }
}

/* Effacement */

const dialogue = $('dialogue-effacer');

async function confirmerEffacement() {
  if (effacementEnCours) return;
  effacementEnCours = true;
  $('annuler-effacement').disabled = true;
  erreurChamp('dialogue-erreur', '');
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
    erreurChamp('dialogue-erreur', 'L’effacement n’a pas pu être confirmé. Votre code est conservé dans ce navigateur. Réessayez plus tard, ou écrivez à pilmil.studio@proton.me.');
    effacementEnCours = false;
    $('annuler-effacement').disabled = false;
    envoyerEnAttente(false);
    return;
  }
  effacementEnCours = false;
  $('annuler-effacement').disabled = false;
  effacerLocal();
  dialogue.close();
  remplirAccueil();
  const message = $('message-accueil');
  message.textContent = 'Vos réponses ont été effacées du service et de ce navigateur.';
  message.hidden = false;
  montrer('accueil');
}

/* Branchements */

$('formulaire-profil').addEventListener('submit', (e) => {
  e.preventDefault();
  valider(demarrerCourte);
});
$('encore').addEventListener('click', demarrerCourte);
$('partager').addEventListener('click', partager);
$('formulaire-signature').addEventListener('submit', (e) => {
  e.preventDefault();
  signer();
});

$('formulaire-avis').addEventListener('submit', (e) => {
  e.preventDefault();
  const avis = document.querySelector('input[name="avis"]:checked')?.value;
  if (!avis) {
    erreurChamp('erreur-avis', 'Choisissez une réponse, ou « Je ne sais pas ».');
    document.querySelector('input[name="avis"]').focus();
    return;
  }
  enregistrer(ordre[position].id, avis);
  if (position + 1 < ordre.length) {
    position += 1;
    afficherPhrase();
  } else {
    finir();
  }
});

for (const radio of document.querySelectorAll('input[name="avis"]')) {
  radio.addEventListener('change', () => {
    erreurChamp('erreur-avis', '');
    majProposition();
  });
}

$('precedente').addEventListener('click', () => {
  if (position === 0) return;
  garderSaisie();
  position -= 1;
  afficherPhrase();
});
$('arreter').addEventListener('click', () => {
  garderSaisie();
  finir();
});
$('reessayer-phrase').addEventListener('click', () => envoyerEnAttente(true));
$('reessayer-fin').addEventListener('click', () => envoyerEnAttente(true));
$('retour-accueil').addEventListener('click', () => {
  remplirAccueil();
  montrer('accueil');
});
$('effacer').addEventListener('click', () => {
  erreurChamp('dialogue-erreur', '');
  dialogue.showModal();
});
dialogue.addEventListener('cancel', (e) => { if (effacementEnCours) e.preventDefault(); });
$('annuler-effacement').addEventListener('click', () => dialogue.close());
$('confirmer-effacement').addEventListener('click', confirmerEffacement);
// Un autre onglet a écrit ou effacé : reprendre son état plutôt que l'écraser.
window.addEventListener('storage', (e) => {
  if (e.key !== CLE && e.key !== null) return;
  etat = charger();
  if (!etat.relecteur) {
    remplirAccueil();
    montrer('accueil');
  } else if (!ecrans.accueil.hidden) {
    remplirAccueil();
  }
});
window.addEventListener('online', () => envoyerEnAttente(false));

async function demarrerPage() {
  remplirAccueil();
  try {
    const rep = await fetch('ty.json');
    if (!rep.ok) throw new Error();
    catalogue = await rep.json();
  } catch {
    erreurChamp('erreur-chargement', 'Les phrases n’ont pas pu être chargées. Rechargez la page.');
  }
  dessinerSeries();
  envoyerEnAttente(false);
}

demarrerPage();
