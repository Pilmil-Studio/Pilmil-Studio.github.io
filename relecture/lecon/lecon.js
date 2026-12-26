// Relecture d'une leçon entière : un avis par passage, envoyé aussitôt ; l'identifiant du passage sert de « phrase ».

import {
  $, CLE, etat, recharger, stockageOk, enCours, suivreEnvois, noter, envoyerEnAttente, bilan, messageAttente,
  typo, pluriel, remplirProfil, validerProfil, signerAvec, statutSignature, partager,
} from '../service.js';

const AVIS = [['oui', 'Ça me va'], ['autrement', 'À améliorer'], ['non', 'Ça ne va pas'], ['passe', 'Je ne sais pas']];
const passages = new Map();
const minuteries = new Map();
let signatureDemandee = false;

/* Rendu */

function creer(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = typo(texte);
  return e;
}

// Seul balisage des paragraphes : **…** autour du tahitien.
function paragraphe(texte) {
  const p = creer('p');
  typo(texte).split('**').forEach((morceau, i) => {
    if (i % 2 === 0) return p.append(morceau);
    const b = creer('b', '', morceau);
    b.lang = 'ty';
    p.append(b);
  });
  return p;
}

function dialogue(lignes) {
  const liste = creer('ul', 'dialogue');
  for (const l of lignes) {
    const li = creer('li');
    const ty = creer('p', 'ligne-ty', l.ty);
    ty.lang = 'ty';
    li.append(creer('p', 'ligne-qui', l.qui), ty, creer('p', 'ligne-fr', l.fr));
    liste.append(li);
  }
  return liste;
}

function avisCoche(el) {
  return el.radios.find((r) => r.checked)?.value;
}

function champUtile(el) {
  const avis = avisCoche(el);
  return !!avis && (el.forme === 'ensemble' || avis === 'autrement' || avis === 'non');
}

function creerPassage(p) {
  const article = creer('article', 'passage');
  const titre = creer('h3', '', p.titre);
  titre.id = p.id;
  titre.tabIndex = -1;
  article.setAttribute('aria-labelledby', p.id);
  article.append(titre);
  if (p.intro) article.append(creer('p', 'intro-passage', p.intro));
  if (p.lignes) article.append(dialogue(p.lignes));
  for (const texte of p.paragraphes || []) article.append(paragraphe(texte));

  const groupe = creer('fieldset');
  const cartes = creer('div', 'cartes');
  const radios = AVIS.map(([valeur, libelle]) => {
    const carte = creer('label', 'carte');
    const radio = creer('input');
    radio.type = 'radio';
    radio.name = `avis-${p.id}`;
    radio.value = valeur;
    const repere = creer('span', 'repere');
    repere.setAttribute('aria-hidden', 'true');
    carte.append(radio, repere, creer('span', 'carte-texte', libelle));
    cartes.append(carte);
    return radio;
  });
  groupe.append(creer('legend', '', p.question), cartes);

  const zone = creer('div', 'champ');
  const etiquette = creer('label', '', 'Que changeriez-vous ? ');
  etiquette.htmlFor = `remarque-${p.id}`;
  etiquette.append(creer('span', 'facultatif', '(facultatif)'));
  const remarque = creer('textarea');
  remarque.id = `remarque-${p.id}`;
  remarque.rows = 2;
  remarque.maxLength = 500;
  remarque.autocomplete = 'off';
  zone.append(etiquette, remarque);
  zone.hidden = true;

  const statut = creer('p', 'statut-passage');
  statut.setAttribute('role', 'status');
  article.append(groupe, zone, statut);

  const el = { forme: p.forme, article, titre, radios, zone, remarque, statut };
  passages.set(p.id, el);

  for (const radio of radios) {
    radio.addEventListener('change', () => {
      zone.hidden = !champUtile(el);
      statut.textContent = '';
      enregistrer(p.id);
    });
  }
  remarque.addEventListener('input', () => {
    statut.textContent = '';
    clearTimeout(minuteries.get(p.id));
    minuteries.set(p.id, setTimeout(() => enregistrer(p.id), 900));
  });
  remarque.addEventListener('blur', () => {
    if (minuteries.has(p.id)) enregistrer(p.id);
  });
  return article;
}

function dessiner(lecon) {
  $('titre-lecon').textContent = typo(lecon.titre);
  for (const partie of lecon.parties) {
    const section = creer('section', 'partie');
    section.append(creer('h2', '', partie.titre), ...partie.passages.map(creerPassage));
    $('parties').append(section);
  }
  $('nombre').textContent = ` Elle compte ${pluriel(passages.size, 'passage', 'passages')}.`;
}

/* Réponses */

function oublierMinuterie(id) {
  clearTimeout(minuteries.get(id));
  minuteries.delete(id);
}

function enregistrer(id) {
  oublierMinuterie(id);
  const el = passages.get(id);
  const avis = avisCoche(el);
  if (!etat.profil || !avis) return;
  noter(id, { avis, proposition: '', remarque: champUtile(el) ? el.remarque.value.trim() : '' });
  // Profite de l'occasion pour renvoyer ce qui n'était pas parti.
  envoyerEnAttente(false);
  afficherStatuts();
}

function toutEnregistrer() {
  for (const id of [...minuteries.keys()]) enregistrer(id);
}

function reprendreSaisie() {
  for (const [id, el] of passages) {
    const r = etat.reponses[id]?.donnees;
    for (const radio of el.radios) radio.checked = r?.avis === radio.value;
    // Ne pas écraser ce qui est en train d'être écrit.
    if (!minuteries.has(id) && (!r || document.activeElement !== el.remarque)) el.remarque.value = r?.remarque || '';
    el.zone.hidden = !champUtile(el);
    if (!r) el.statut.textContent = '';
  }
}

function statutPassage(id) {
  const r = etat.reponses[id];
  if (!r || minuteries.has(id)) return '';
  if (r.envoyee) return 'Envoyé';
  // En route : ni envoyé ni en échec, le texte affiché ne change pas.
  if (enCours.has(id)) return null;
  if (r.refus) return `Refusé par le service (erreur ${r.refus}). Gardé dans ce navigateur.`;
  return stockageOk ? 'Gardé dans ce navigateur, pas encore envoyé' : 'Pas encore envoyé. Ne fermez pas cette page.';
}

function afficherStatuts() {
  for (const [id, el] of passages) {
    const texte = statutPassage(id);
    // N'écrire que les changements : la zone est annoncée à chaque écriture.
    if (texte !== null && el.statut.textContent !== texte) el.statut.textContent = texte;
  }
  const relus = [...passages.keys()].filter((id) => etat.reponses[id]).length;
  $('avancement-texte').textContent = `${pluriel(relus, 'passage relu', 'passages relus')} sur ${passages.size}`;
  $('suivant').hidden = relus === passages.size;

  const b = bilan();
  const attente = messageAttente(b);
  if ($('bilan-attente').textContent !== attente) $('bilan-attente').textContent = attente;
  $('reessayer').hidden = b.attente === 0;
  $('formulaire-signature').hidden = !Object.keys(etat.reponses).length;
  if (signatureDemandee) $('signature-statut').textContent = statutSignature();
}

// Le premier passage sans réponse sous celui qu'on lit, sinon le premier de la leçon.
function passageSuivant() {
  const liste = [...passages];
  const seuil = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) + 8;
  const ici = liste.findLastIndex(([, el]) => el.article.getBoundingClientRect().top <= seuil);
  const [, el] = [...liste.slice(ici + 1), ...liste.slice(0, ici + 1)].find(([id]) => !etat.reponses[id]) || [];
  if (!el) return;
  el.titre.focus({ preventScroll: true });
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.article.scrollIntoView({ behavior: calme ? 'instant' : 'smooth', block: 'start' });
}

/* Page */

function afficher() {
  const pret = !!etat.profil && passages.size > 0;
  $('ecran-profil').hidden = !!etat.profil || !passages.size;
  $('ecran-lecon').hidden = !pret;
  if (!etat.profil) {
    for (const id of [...minuteries.keys()]) oublierMinuterie(id);
    signatureDemandee = false;
    $('signature-statut').textContent = '';
    remplirProfil();
  } else {
    const parle = document.querySelector(`input[name="parle"][value="${CSS.escape(etat.profil.parle)}"]`);
    $('profil-parle').textContent = parle?.nextElementSibling.textContent || '';
    for (const champ of ['region', 'nom']) {
      if (document.activeElement !== $(champ)) $(champ).value = etat.profil[champ];
    }
  }
  reprendreSaisie();
  afficherStatuts();
}

$('formulaire-profil').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validerProfil()) return;
  afficher();
  window.scrollTo({ top: 0, behavior: 'instant' });
  $('titre-lecon').focus({ preventScroll: true });
});
$('suivant').addEventListener('click', passageSuivant);
$('reessayer').addEventListener('click', () => envoyerEnAttente(true));
$('partager').addEventListener('click', () => partager($('partage-statut'), 'Vous parlez tahitien ? Relisez une leçon à votre rythme.'));
$('formulaire-signature').addEventListener('submit', async (e) => {
  e.preventDefault();
  await signerAvec($('region').value.trim(), $('nom').value.trim());
  signatureDemandee = true;
  afficherStatuts();
});

// Un autre onglet a écrit ou effacé : reprendre son état plutôt que l'écraser.
function reprendre() {
  recharger();
  afficher();
}
window.addEventListener('storage', (e) => {
  if (e.key === CLE || e.key === null) reprendre();
});
// Retour par l'historique : la page restaurée n'a pas vu les changements faits entre-temps.
window.addEventListener('pageshow', (e) => {
  if (e.persisted) reprendre();
});
window.addEventListener('online', () => envoyerEnAttente(false));
window.addEventListener('pagehide', toutEnregistrer);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') toutEnregistrer();
});

async function demarrerPage() {
  $('chargement').hidden = false;
  try {
    const rep = await fetch('ty-a1-u01.json');
    if (!rep.ok) throw new Error();
    dessiner(await rep.json());
  } catch {
    $('erreur-chargement').textContent = 'La leçon n’a pas pu être chargée. Rechargez la page.';
    $('erreur-chargement').hidden = false;
    return;
  } finally {
    $('chargement').hidden = true;
  }
  afficher();
  envoyerEnAttente(false);
}

suivreEnvois(afficherStatuts);
demarrerPage();
