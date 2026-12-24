// Relecture du tahitien : une phrase à la fois, chaque réponse part aussitôt au service.

import {
  $, CLE, etat, recharger, stockageOk, effacementEnCours, suivreEnvois, noter, envoyerEnAttente, bilan, messageAttente,
  typo, pluriel, erreurChamp, remplirProfil, validerProfil, signerAvec, statutSignature, partager, effacerReponses,
} from './service.js';

const ecrans = { accueil: $('ecran-accueil'), phrase: $('ecran-phrase'), fin: $('ecran-fin') };
let catalogue = null;
let serie = null;
let ordre = [];
let position = 0;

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

function remplirAccueil() {
  remplirProfil();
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

function valider(suite) {
  if (!validerProfil()) return;
  $('message-accueil').hidden = true;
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
  noter(phrase, {
    avis,
    proposition: reserve ? $('proposition').value.trim() : '',
    remarque: $('remarque').value.trim(),
  });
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

let signatureDemandee = false;

async function signer() {
  await signerAvec($('region').value.trim(), $('nom').value.trim());
  signatureDemandee = true;
  afficherSignature();
}

function afficherSignature() {
  if (signatureDemandee) $('signature-statut').textContent = statutSignature();
}

/* Effacement */

const dialogue = $('dialogue-effacer');

async function confirmerEffacement() {
  if (effacementEnCours) return;
  $('annuler-effacement').disabled = true;
  erreurChamp('dialogue-erreur', '');
  const efface = await effacerReponses();
  $('annuler-effacement').disabled = false;
  if (!efface) {
    erreurChamp('dialogue-erreur', 'L’effacement n’a pas pu être confirmé. Votre code est conservé dans ce navigateur. Réessayez plus tard, ou écrivez à contact@pilmil.org.');
    return;
  }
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
$('partager').addEventListener('click', () => partager($('partage-statut'), 'Vous parlez tahitien ? Dites si ces phrases sonnent juste.'));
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
function reprendre() {
  recharger();
  if (!etat.relecteur) {
    remplirAccueil();
    montrer('accueil');
  } else if (!ecrans.accueil.hidden) {
    remplirAccueil();
  }
}
window.addEventListener('storage', (e) => {
  if (e.key === CLE || e.key === null) reprendre();
});
// Retour par l'historique : la page restaurée n'a pas vu les changements faits entre-temps.
window.addEventListener('pageshow', (e) => {
  if (e.persisted) reprendre();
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
  if (location.hash === '#mes-reponses' && etat.relecteur && etat.profil) finir();
  envoyerEnAttente(false);
}

suivreEnvois(afficherStatut);
demarrerPage();
