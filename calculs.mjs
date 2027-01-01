// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026-2027 NELVIS ASSURANCES ET CRÉDIT
// Calculs du métier de transitaire. Aucune base, aucun réseau : mêmes données, même résultat.
const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
const r3 = x => Math.round((x + Number.EPSILON) * 1000) / 1000;
export const MODES = ['aerien', 'express', 'maritime_lcl', 'maritime_fcl', 'routier'];
const DIVISEUR = { aerien: 6000, express: 5000 };   // cm³ par kg : usage IATA, usage courant des intégrateurs
const dims = l => l.longueur_cm && l.largeur_cm && l.hauteur_cm;

export function poidsTaxable(mode, lignes, { diviseur, kgParM3Routier = 333 } = {}) {
  let nb = 0, poids = 0, cm3 = 0;
  for (const l of lignes) {
    const n = l.nb_colis ?? 1;
    nb += n;
    poids += l.poids_kg_par_colis != null ? n * l.poids_kg_par_colis : l.poids_total_kg ?? 0;
    cm3 += dims(l) ? n * l.longueur_cm * l.largeur_cm * l.hauteur_cm : (l.volume_total_m3 ?? 0) * 1e6;
  }
  const m3 = cm3 / 1e6, manquants = [], sansPoids = lignes.filter(l => l.poids_kg_par_colis == null && l.poids_total_kg == null).length;
  const sansVolume = lignes.filter(l => !dims(l) && l.volume_total_m3 == null).length;
  if (sansPoids) manquants.push(`poids absent sur ${sansPoids} ligne(s)`);
  if (sansVolume && mode !== 'maritime_fcl') manquants.push(`dimensions ou volume absents sur ${sansVolume} ligne(s)`);
  const densite = m3 > 0 && poids > 0 ? Math.round(poids / m3) : null;
  const alerte = densite == null ? null : densite > 1000 ? `Densité ${densite} kg/m³ : très élevée, vérifier la saisie` : densite < 30 ? `Densité ${densite} kg/m³ : très faible, vérifier la saisie` : null;
  let volumetrique = null, taxable = null, unite, regle;
  if (DIVISEUR[mode]) {
    const d = diviseur ?? DIVISEUR[mode];
    volumetrique = cm3 / d;
    taxable = Math.ceil(Math.round(Math.max(poids, volumetrique) * 2e6) / 1e6) / 2;   // 0,5 kg supérieur, sans le faux dépassement des nombres à virgule
    unite = 'kg'; regle = `L×l×H (cm) / ${d}. Le plus élevé du poids brut et du poids volumétrique, arrondi au 0,5 kg supérieur.`;
  } else if (mode === 'maritime_lcl') {
    volumetrique = m3 * 1000; taxable = Math.max(m3, poids / 1000);
    unite = 'UP (m³ ou tonne)'; regle = '1 tonne = 1 m³, le plus élevé des deux. Beaucoup de transitaires facturent 1 UP minimum.';
  } else if (mode === 'routier') {
    volumetrique = m3 * kgParM3Routier; taxable = Math.max(poids, volumetrique);
    unite = 'kg'; regle = `${kgParM3Routier} kg par m³, à adapter au barème du transporteur.`;
  } else { unite = 'conteneur'; regle = 'Conteneur complet : facturé au conteneur. Vérifier la charge utile maximale.'; }
  return { mode, nb_colis: nb, poids_brut_kg: r2(poids), volume_m3: r3(m3), poids_volumetrique_kg: volumetrique == null ? null : r2(volumetrique), taxable: taxable == null ? null : r3(taxable), unite_taxable: unite,
    facture_sur: volumetrique == null ? null : volumetrique > poids ? 'volume' : 'poids', densite_kg_m3: densite, alerte_densite: alerte, regle, donnees_manquantes: manquants };
}

export function codeSH(code) {
  const c = String(code ?? '').replace(/[\s.]/g, '');
  if (!/^\d{6,10}$/.test(c)) return { valide: false, message: 'Un code SH a 6 chiffres (international) à 10 chiffres (tarif national).' };
  const ch = +c.slice(0, 2);
  if (ch < 1 || ch > 97 || ch === 77) return { valide: false, message: `Chapitre ${c.slice(0, 2)} inexistant dans le Système harmonisé.` };
  return { valide: true, chapitre: c.slice(0, 2), position: c.slice(0, 4), sous_position: c.slice(0, 6), message: 'Format correct. Le classement se confirme dans le tarif douanier du pays d’arrivée.' };
}

const DOCUMENT = /(?<![\p{L}\p{N}])(bl|b\/l|connaissement|lta|awb|dossier)(?![\p{L}\p{N}])/iu;
export function controlerCotation(lignes, { total_affiche, devise = 'EUR', tolerance = 0.01 } = {}) {
  let total = 0;
  const alertes = [], signe = x => (x > 0 ? '+' : '') + x;
  const resultat = lignes.map(l => {
    const calcule = l.quantite != null && l.prix_unitaire != null ? r2(l.quantite * l.prix_unitaire) : null;
    const ecart = calcule != null && l.montant_affiche != null ? r2(l.montant_affiche - calcule) : null;
    total += calcule ?? l.montant_affiche ?? 0;
    if (ecart != null && Math.abs(ecart) > tolerance) alertes.push(`${l.libelle} : affiché ${l.montant_affiche} ${devise}, calcul ${l.quantite} × ${l.prix_unitaire} = ${calcule} ${devise} (écart ${signe(ecart)}).`);
    if (calcule == null && l.montant_affiche == null) alertes.push(`${l.libelle} : ligne non chiffrée, le total est incomplet.`);
    if (DOCUMENT.test(`${l.libelle} ${l.unite ?? ''}`) && (l.quantite ?? 1) > 1) alertes.push(`${l.libelle} : quantité ${l.quantite}. Un frais par BL, LTA ou dossier se compte une fois par document : vérifier le nombre de documents.`);
    return { ...l, montant_calcule: calcule, ecart };
  });
  total = r2(total);
  const ecartTotal = total_affiche != null ? r2(total_affiche - total) : null;
  if (ecartTotal != null && Math.abs(ecartTotal) > tolerance) alertes.push(`Total : affiché ${total_affiche} ${devise}, recalculé ${total} ${devise} (écart ${signe(ecartTotal)}).`);
  return { verdict: alertes.length ? 'ÉCARTS À EXPLIQUER' : 'Cohérent ligne par ligne', alertes, total_recalcule: total, total_affiche: total_affiche ?? null, ecart_total: ecartTotal, devise, lignes: resultat };
}

export function pointerGroupage(colis, poids_declare_kg) {
  const alertes = [], par = {}, total = r2(colis.reduce((s, c) => s + c.poids_kg, 0));
  colis.forEach((c, i) => {
    const nom = c.repere ?? `n° ${i + 1}`, e = par[c.expediteur ?? '(expéditeur non indiqué)'] ??= { colis: 0, poids_kg: 0 };
    e.colis++; e.poids_kg = r2(e.poids_kg + c.poids_kg);
    if (!c.repere) alertes.push(`Colis n° ${i + 1} sans repère : en donner un avant le chargement.`);
    if (!c.designation || /^\s*(divers|div\.?|marchandises?|effets?( personnels)?)\s*$/i.test(c.designation)) alertes.push(`Colis ${nom} : désignation absente ou vague. Demander une désignation précise, l’origine et la valeur.`);
    if (!c.poids_kg) alertes.push(`Colis ${nom} : poids à 0, à peser.`);
  });
  const reperes = colis.map(c => c.repere).filter(Boolean), doubles = [...new Set(reperes.filter((r, i) => reperes.indexOf(r) !== i))];
  if (doubles.length) alertes.push(`Repère utilisé plusieurs fois : ${doubles.join(', ')}.`);
  const ecart = poids_declare_kg != null ? r2(total - poids_declare_kg) : null;
  if (ecart) alertes.unshift(`Écart de ${ecart > 0 ? '+' : ''}${ecart} kg entre les fiches (${total} kg) et le récapitulatif (${poids_declare_kg} kg) : pointer colis par colis et repeser avant de figer le récapitulatif.`);
  return { verdict: alertes.length ? 'À CORRIGER AVANT DÉPART' : 'Pointage conforme', alertes, nb_colis: colis.length, poids_total_fiches_kg: total, poids_declare_kg: poids_declare_kg ?? null, ecart_kg: ecart, par_expediteur: par };
}

const cle = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
/** bareme : [{ mode, destination, type: 'tranche'|'par_kg'|'par_m3'|'conteneur', prix, devise, min, max, minimum, conteneur, note }] */
export function devis(bareme, { mode, destination, poids_kg, volume_m3, conteneur }) {
  const t = bareme.filter(r => r.mode === mode && cle(r.destination) === cle(destination));
  if (!t.length) return { erreur: `Aucun tarif pour ${mode} vers ${destination}.`, destinations_connues: [...new Set(bareme.filter(r => r.mode === mode).map(r => r.destination))] };
  if (mode === 'maritime_fcl') {
    const r = t.find(r => String(r.conteneur) === String(conteneur));
    return r ? { prix: r.prix, devise: r.devise, detail: `Conteneur ${r.conteneur} pieds` } : { erreur: 'Préciser le conteneur.', conteneurs_connus: t.map(r => r.conteneur) };
  }
  if (!poids_kg && !volume_m3) return { erreur: 'Donner le poids, le volume, ou les deux.' };
  const c = poidsTaxable(mode, [{ poids_total_kg: poids_kg, volume_total_m3: volume_m3 }]), x = c.taxable, base = `taxable ${x} ${c.unite_taxable}`;
  const tranche = t.find(r => r.type === 'tranche' && x > (r.min ?? 0) && x <= r.max);
  if (tranche) return { prix: tranche.prix, devise: tranche.devise, detail: `tranche ${tranche.min ?? 0} à ${tranche.max} kg`, base, donnees_manquantes: c.donnees_manquantes };
  const unitaire = t.filter(r => (r.type === 'par_kg' || r.type === 'par_m3') && x > (r.min ?? 0)).sort((a, b) => (b.min ?? 0) - (a.min ?? 0))[0];
  if (!unitaire) return { erreur: `Pas de tarif applicable (${base}).` };
  const q = Math.max(x, unitaire.minimum ?? 0);
  return { prix: r2(q * unitaire.prix), devise: unitaire.devise, detail: `${q} × ${unitaire.prix} ${unitaire.devise}`, base, donnees_manquantes: c.donnees_manquantes };
}

const cellule = v => v == null || v === '' ? '—' : String(v).replace(/[|\s]+/g, ' ');
export function packingList(d) {
  const c = poidsTaxable(d.mode, d.lignes), partie = p => [p?.nom, p?.adresse, p?.telephone, p?.email].filter(Boolean).map(cellule).join(', ') || '—';
  const info = [['Référence', d.reference], ['Expéditeur', partie(d.expediteur)], ['Destinataire', partie(d.destinataire)], ['Trajet', `${cellule(d.origine)} → ${cellule(d.destination)} (${d.mode})`], ['Incoterm', d.incoterm], ['Facture', d.facture], ['LTA ou BL', d.lta_bl], ['Valeur', d.valeur && `${d.valeur} ${d.devise ?? 'EUR'}`]];
  const corps = d.lignes.map((l, i) => {
    const n = l.nb_colis ?? 1, kg = l.poids_kg_par_colis, total = kg != null ? r2(n * kg) : l.poids_total_kg;
    return [i + 1, l.description, l.code_sh, n, l.emballage, kg, total, dims(l) ? `${l.longueur_cm}×${l.largeur_cm}×${l.hauteur_cm}` : null, dims(l) ? r3(n * l.longueur_cm * l.largeur_cm * l.hauteur_cm / 1e6) : l.volume_total_m3];
  });
  const ligne = a => `| ${a.map(cellule).join(' | ')} |`;
  const manque = [...c.donnees_manquantes, ...d.lignes.flatMap((l, i) => l.code_sh && !codeSH(l.code_sh).valide ? [`code SH de la ligne ${i + 1} : ${codeSH(l.code_sh).message}`] : [])];
  return ['# LISTE DE COLISAGE', '', ...info.filter(([, v]) => v).map(([k, v]) => `**${k} :** ${cellule(v)}  `), '', ligne(['N°', 'Désignation', 'Code SH', 'Colis', 'Emballage', 'kg/colis', 'kg total', 'Dimensions (cm)', 'm³']), '|' + '---|'.repeat(9), ...corps.map(ligne), '',
    `**Totaux :** ${c.nb_colis} colis, ${c.poids_brut_kg} kg bruts, ${c.volume_m3} m³${c.taxable == null ? '' : `, taxable ${c.taxable} ${c.unite_taxable}`}`, ...(manque.length ? ['', `**À compléter :** ${manque.join(' ; ')}`] : [])].join('\n');
}
