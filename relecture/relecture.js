// Relecture rapide du tahitien et de l'Atlas du Pacifique : un clic = un avis envoyé aussitôt.

import {
  $, CLE, etat, recharger, stockageOk, effacementEnCours, suivreEnvois, noter, envoyerEnAttente, bilan, messageAttente,
  typo, pluriel, erreurChamp, remplirProfil, validerProfil, signerAvec, statutSignature, partager, effacerReponses,
} from './service.js';

const LABELS_FILTRES = {
  tout: 'Tout',
  'table-marche': 'À table',
  'deplacer-parler': 'Se déplacer',
  a1: 'A1',
  a2: 'A2',
  b1: 'B1',
  b2: 'B2',
  pacifique: 'Pacifique',
};
const PALIERS = [3, 10, 25, 50, 100];

const ecrans = { accueil: $('ecran-accueil'), phrase: $('ecran-phrase'), fin: $('ecran-fin') };
let catalogue = null;
let filtreActif = 'tout';
let ordre = [];
let position = 0;
let avisEnEdition = null;
let sessionAvis = new Set();

function montrer(nom) {
  for (const [cle, ecran] of Object.entries(ecrans)) ecran.hidden = cle !== nom;
  window.scrollTo({ top: 0, behavior: 'instant' });
  ecrans[nom].querySelector('h1').focus({ preventScroll: true });
}

/* Ordre stable par relecteur et par filtre */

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

function enrichirSeries() {
  if (!catalogue) return [];
  return catalogue.series.flatMap((s) => s.phrases.map((p) => ({ ...p, serieId: s.id, serieTitre: s.titre })));
}

function elementsPourFiltre(idFiltre) {
  const tous = enrichirSeries();
  if (idFiltre === 'tout') return tous;
  return tous.filter((p) => p.serieId === idFiltre);
}

function nonRelus(idFiltre = 'tout') {
  return elementsPourFiltre(idFiltre).filter((p) => !etat.reponses[p.id]);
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
  $('reprise-rapide').hidden = !(catalogue && etat.relecteur && etat.profil);
  majAvancementGlobal();
  dessinerSeries();
}

function majAvancementGlobal() {
  const box = $('avancement-global');
  if (!catalogue) {
    box.hidden = true;
    return;
  }
  const tous = enrichirSeries();
  const fait = tous.filter((p) => etat.reponses[p.id]).length;
  $('avancement-texte').textContent = `${fait} sur ${tous.length} cartes relues`;
  const barre = $('avancement-barre');
  barre.max = Math.max(tous.length, 1);
  barre.value = fait;
  box.hidden = fait === 0;
}

function dessinerSeries() {
  const liste = $('liste-series');
  liste.replaceChildren();
  $('choix-series').hidden = !catalogue?.series.length;
  if (!catalogue) return;
  for (const s of catalogue.series) {
    const n = s.phrases.filter((p) => etat.reponses[p.id]).length;
    const li = document.createElement('li');
    const bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.className = 'serie';
    const titre = document.createElement('span');
    titre.className = 'serie-titre';
    titre.textContent = typo(s.titre);
    const info = document.createElement('span');
    info.className = 'serie-info';
    const texte = n ? `${n} sur ${s.phrases.length} cartes relues` : pluriel(s.phrases.length, 'carte', 'cartes');
    info.textContent = texte;
    bouton.append(titre, info);
    bouton.addEventListener('click', () => valider(() => demarrer(s.id)));
    li.append(bouton);
    liste.append(li);
  }
}

function dessinerFiltres() {
  const conteneur = $('filtres-rapides');
  conteneur.replaceChildren();
  if (!catalogue) return;
  const ids = ['tout', ...catalogue.series.map((s) => s.id)];
  for (const id of ids) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'filtre-chip';
    btn.dataset.filtre = id;
    btn.setAttribute('aria-pressed', String(id === filtreActif));
    btn.textContent = LABELS_FILTRES[id] || id;
    btn.addEventListener('click', () => {
      if (id === filtreActif) return;
      demarrer(id);
    });
    conteneur.append(btn);
  }
}

function valider(suite) {
  if (!validerProfil()) return;
  $('message-accueil').hidden = true;
  suite();
}

/* Relecture rapide */

function demarrer(idFiltre = 'tout') {
  if (!catalogue) return;
  filtreActif = idFiltre;
  const liste = elementsPourFiltre(idFiltre);
  const melange = melanger(liste, `${etat.relecteur}:${idFiltre}`);
  const restants = melange.filter((p) => !etat.reponses[p.id]);
  const deja = melange.filter((p) => etat.reponses[p.id]);
  // Les non relus passent toujours en premier, mais on peut revoir une série déjà terminée.
  ordre = restants.length ? [...restants, ...deja] : melange;
  if (!ordre.length) return finir();
  position = 0;
  dessinerFiltres();
  afficherPhrase();
}

function majBoutonsAvis(selection) {
  for (const btn of document.querySelectorAll('.btn-avis')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.avis === selection));
  }
}

function fermerTiroir() {
  avisEnEdition = null;
  $('tiroir-detail').hidden = true;
  const courant = ordre[position];
  majBoutonsAvis(courant ? etat.reponses[courant.id]?.donnees?.avis || '' : '');
}

function ouvrirTiroir(avis) {
  avisEnEdition = avis;
  const courant = ordre[position];
  const r = courant ? etat.reponses[courant.id]?.donnees : null;
  majBoutonsAvis(avis);
  $('tiroir-titre').textContent = avis === 'non' ? 'Précisez ce qui ne va pas (facultatif)' : 'Proposez une autre tournure (facultatif)';
  $('proposition').value = r?.proposition || '';
  $('remarque').value = r?.remarque || '';
  $('tiroir-detail').hidden = false;
  $('proposition').focus();
}

function majPalier() {
  const nb = sessionAvis.size;
  const palier = PALIERS.filter((x) => nb >= x).pop();
  const box = $('palier-merci');
  if (!palier) {
    box.hidden = true;
    return;
  }
  $('palier-texte').textContent = `${pluriel(nb, 'avis enregistré', 'avis enregistrés')} — merci ! Continuez librement, ou terminez pour signer.`;
  box.hidden = false;
}

function afficherPhrase() {
  const p = ordre[position];
  if (!p) return finir();
  const r = etat.reponses[p.id]?.donnees;
  const totalFiltre = elementsPourFiltre(filtreActif).length;
  const faitsFiltre = elementsPourFiltre(filtreActif).filter((x) => etat.reponses[x.id]).length;
  const restants = Math.max(totalFiltre - faitsFiltre, 0);

  $('serie-titre').textContent = typo(p.serieTitre || 'Relire le tahitien');
  $('titre-phrase').textContent = `${pluriel(sessionAvis.size, 'avis donné', 'avis donnés')} · ${restants} ${restants > 1 ? 'restants' : 'restant'}`;

  const barre = $('progression');
  barre.max = Math.max(totalFiltre, 1);
  barre.value = faitsFiltre;

  $('situation').textContent = typo(p.situation);
  const blocTy = $('phrase-ty');
  blocTy.lang = p.serieId === 'pacifique' ? 'fr' : 'ty';
  blocTy.textContent = typo(p.ty);
  $('sens').textContent = typo(p.fr);
  $('question').textContent = typo(p.doute);

  avisEnEdition = null;
  $('tiroir-detail').hidden = true;
  $('proposition').value = r?.proposition || '';
  $('remarque').value = r?.remarque || '';
  majBoutonsAvis(r?.avis || '');

  $('precedente').disabled = position === 0;
  majPalier();
  afficherStatut();
  montrer('phrase');
}

function enregistrerEtAvancer(avis, proposition = '', remarque = '') {
  const p = ordre[position];
  if (!p) return;
  noter(p.id, { avis, proposition, remarque });
  sessionAvis.add(p.id);
  const suivant = position + 1;
  if (suivant < ordre.length) {
    position = suivant;
    afficherPhrase();
  } else {
    finir();
  }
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
  const reste = nonRelus('tout').length;
  $('encore').hidden = reste === 0;
  $('encore').textContent = `Continuer (${pluriel(reste, 'carte restante', 'cartes restantes')})`;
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
  sessionAvis = new Set();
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
  if (catalogue) valider(() => demarrer('tout'));
});
$('btn-reprendre').addEventListener('click', () => demarrer('tout'));
$('encore').addEventListener('click', () => demarrer(filtreActif));
$('partager').addEventListener('click', () => partager($('partage-statut'), 'Vous parlez tahitien ou une langue polynésienne ? Relisez quelques cartes en un clic.'));
$('formulaire-signature').addEventListener('submit', (e) => {
  e.preventDefault();
  signer();
});

for (const btn of document.querySelectorAll('.btn-avis')) {
  btn.addEventListener('click', () => {
    const avis = btn.dataset.avis;
    if (avis === 'oui' || avis === 'passe') {
      enregistrerEtAvancer(avis);
    } else {
      ouvrirTiroir(avis);
    }
  });
}

$('tiroir-detail').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!avisEnEdition) return;
  enregistrerEtAvancer(avisEnEdition, $('proposition').value.trim(), $('remarque').value.trim());
});
$('annuler-detail').addEventListener('click', fermerTiroir);

for (const id of ['proposition', 'remarque']) {
  $(id).addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      $('tiroir-detail').requestSubmit();
    }
  });
}

window.addEventListener('keydown', (e) => {
  if (ecrans.phrase.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  const map = { '1': 'oui', '2': 'autrement', '3': 'non', '4': 'passe' };
  const avis = map[e.key];
  if (!avis) return;
  e.preventDefault();
  if (avis === 'oui' || avis === 'passe') enregistrerEtAvancer(avis);
  else ouvrirTiroir(avis);
});

$('precedente').addEventListener('click', () => {
  if (position === 0) return;
  position -= 1;
  afficherPhrase();
});
$('arreter').addEventListener('click', finir);
$('palier-terminer').addEventListener('click', finir);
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
window.addEventListener('pageshow', (e) => {
  if (e.persisted) reprendre();
});
window.addEventListener('online', () => envoyerEnAttente(false));

async function demarrerPage() {
  remplirAccueil();
  $('chargement').hidden = false;
  try {
    const rep = await fetch('ty.json');
    if (!rep.ok) throw new Error();
    catalogue = await rep.json();
  } catch {
    erreurChamp('erreur-chargement', 'Les cartes n’ont pas pu être chargées. Rechargez la page.');
  } finally {
    $('chargement').hidden = true;
  }
  $('commencer-rapide').disabled = !catalogue;
  remplirAccueil();
  if (location.hash === '#mes-reponses' && etat.relecteur && etat.profil) finir();
  envoyerEnAttente(false);
}

suivreEnvois(afficherStatut);
demarrerPage();
