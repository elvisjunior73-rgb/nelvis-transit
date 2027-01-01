// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import * as C from '../calculs.mjs';
let ok = 0, ko = 0;
const v = (nom, test, plus) => { test ? ok++ : (ko++, console.log('ECHEC', nom, JSON.stringify(plus))); };
const T = (mode, l, o) => C.poidsTaxable(mode, [l].flat(), o);

// Poids taxable
v('volume l’emporte', T('aerien', { nb_colis: 2, longueur_cm: 60, largeur_cm: 50, hauteur_cm: 40, poids_kg_par_colis: 12 }).taxable === 40);
v('poids l’emporte', T('aerien', { longueur_cm: 30, largeur_cm: 30, hauteur_cm: 30, poids_kg_par_colis: 25.1 }).taxable === 25.5);
v('express 5000', T('express', { longueur_cm: 50, largeur_cm: 40, hauteur_cm: 30, poids_kg_par_colis: 1 }).taxable === 12);
v('diviseur au choix', T('aerien', { longueur_cm: 50, largeur_cm: 40, hauteur_cm: 30, poids_kg_par_colis: 1 }, { diviseur: 5000 }).taxable === 12);
let faux = 0;
for (const d of [6000, 5000]) for (let L = 5; L <= 120; L += 5) for (let l = 5; l <= L; l += 5) for (let h = 5; h <= l; h += 5) for (const n of [1, 2, 3, 7])
  if (T('aerien', { nb_colis: n, longueur_cm: L, largeur_cm: l, hauteur_cm: h, poids_kg_par_colis: 0 }, { diviseur: d }).taxable !== Math.ceil(n * L * l * h * 2 / d) / 2) faux++;
v('aucun demi-kilo de trop (20 800 cas)', faux === 0, faux);
v('groupage maritime', T('maritime_lcl', { poids_total_kg: 1500, volume_total_m3: 1.2 }).taxable === 1.5 && T('maritime_lcl', { poids_total_kg: 300, volume_total_m3: 1.2 }).taxable === 1.2);
v('routier', T('routier', { poids_total_kg: 100, volume_total_m3: 1 }).taxable === 333);
v('conteneur', T('maritime_fcl', { poids_total_kg: 9000 }).taxable === null);
const m = T('aerien', [{ poids_kg_par_colis: 5, longueur_cm: 10, largeur_cm: 10, hauteur_cm: 10 }, { poids_kg_par_colis: 5 }, {}]);
v('ce qui manque est dit', m.donnees_manquantes.join().includes('poids absent sur 1') && m.donnees_manquantes.join().includes('absents sur 2'), m);
v('densité suspecte', T('aerien', { poids_total_kg: 5000, volume_total_m3: 1 }).alerte_densite !== null);
// Codes SH
v('SH', C.codeSH('8471.30').valide && C.codeSH('8471300000').valide && ![' ', '8471', '770000', '990000', '00123456', 'ABCDEF', '12345678901'].some(c => C.codeSH(c).valide));
// Cotation
const bon = C.controlerCotation([{ libelle: 'Fret', quantite: 120, prix_unitaire: 3.45, montant_affiche: 414 }, { libelle: 'Dossier', montant_affiche: 50 }], { total_affiche: 464 });
v('cotation juste', bon.verdict.startsWith('Cohérent') && bon.total_recalcule === 464, bon);
const mauvais = C.controlerCotation([{ libelle: 'Fret', quantite: 120, prix_unitaire: 3.45, montant_affiche: 441 }, { libelle: 'Frais', unite: 'BL', quantite: 3, prix_unitaire: 40 }, { libelle: 'Manutention' }], { total_affiche: 561 });
v('cotation fausse', mauvais.alertes.length === 4 && mauvais.total_recalcule === 534, mauvais);
v('« tablettes » n’est pas un BL', C.controlerCotation([{ libelle: 'Tablettes', quantite: 3, prix_unitaire: 1 }]).alertes.length === 0);
// Groupage
const g = C.pointerGroupage([{ repere: 'A1', expediteur: 'X', poids_kg: 10.1, designation: 'Vêtements neufs' }, { repere: 'A1', expediteur: 'X', poids_kg: 20.2, designation: 'divers' }, { poids_kg: 0, designation: 'Livres' }], 31);
v('groupage', g.ecart_kg === -0.7 && g.par_expediteur.X.poids_kg === 30.3 && g.alertes.length === 5, g);
v('groupage conforme', C.pointerGroupage([{ repere: 'A', poids_kg: 5, designation: 'Livres' }], 5).verdict === 'Pointage conforme');
// Prix
const b = JSON.parse(fs.readFileSync(new URL('../bareme.exemple.json', import.meta.url))), P = o => C.devis(b, { mode: 'aerien', destination: 'ville a', ...o });
v('tranche', P({ poids_kg: 4 }).prix === 60); v('au kilo', P({ poids_kg: 20 }).prix === 200); v('palier', P({ poids_kg: 200 }).prix === 1800); v('limite', P({ poids_kg: 5 }).prix === 60 && P({ poids_kg: 100 }).prix === 1000);
v('minimum', P({ mode: 'maritime_lcl', volume_m3: 0.4 }).prix === 200); v('conteneur', P({ mode: 'maritime_fcl', conteneur: '20' }).prix === 3000);
v('refus clairs', P({ destination: 'Lune', poids_kg: 1 }).erreur && P({}).erreur && P({ mode: 'maritime_fcl' }).erreur);
// Serveur MCP
const ouvrir = async env => { const c = new Client({ name: 'essai', version: '1' }); await c.connect(new StdioClientTransport({ command: 'node', args: [new URL('../server.mjs', import.meta.url).pathname], env: { PATH: process.env.PATH, ...env } })); return c; };
const c = await ouvrir({}), outils = (await c.listTools()).tools;
v('5 outils sans barème', outils.length === 5 && outils.every(o => o.annotations.readOnlyHint), outils.map(o => o.name));
const appel = async (c, name, a) => { const r = await c.callTool({ name, arguments: a }); return { erreur: r.isError, texte: r.content[0].text }; };
v('calcul par MCP', JSON.parse((await appel(c, 'calculer_poids_taxable', { mode: 'aerien', lignes: [{ nb_colis: 2, longueur_cm: 60, largeur_cm: 50, hauteur_cm: 40, poids_kg_par_colis: 12 }] })).texte).taxable === 40);
const pl = (await appel(c, 'generer_liste_colisage', { mode: 'aerien', expediteur: { nom: 'Société | A' }, origine: 'Paris', destination: 'Ville A', lignes: [{ description: 'Pièces\nauto', code_sh: '12', nb_colis: 2, poids_kg_par_colis: 10, longueur_cm: 50, largeur_cm: 40, hauteur_cm: 30 }] })).texte;
v('liste de colisage', pl.includes('| 1 | Pièces auto | 12 | 2 | — | 10 | 20 | 50×40×30 | 0.12 |') && pl.includes('taxable 20 kg') && pl.includes('À compléter') && pl.includes('Société A'), pl);
v('donnée impossible refusée', (await appel(c, 'calculer_poids_taxable', { mode: 'fusee', lignes: [{}] })).erreur === true);
await c.close();
const d = await ouvrir({ BAREME: new URL('../bareme.exemple.json', import.meta.url).pathname });
v('prix avec barème', JSON.parse((await appel(d, 'calculer_prix', { mode: 'aerien', destination: 'Ville A', poids_kg: 20 })).texte).prix === 200);
await d.close();
console.log(`OK ${ok} ECHECS ${ko}`); process.exit(ko ? 1 : 0);
