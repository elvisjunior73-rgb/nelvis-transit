#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026-2027 NELVIS ASSURANCES ET CRÉDIT
import fs from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import * as C from './calculs.mjs';

const pos = z.number().nonnegative();
const mode = z.enum(C.MODES).describe('aerien, express, maritime_lcl (groupage), maritime_fcl (conteneur complet), routier');
const ligne = z.object({
  description: z.string().optional(), code_sh: z.string().optional(), emballage: z.string().optional().describe('carton, palette, sac, fût…'),
  nb_colis: z.number().int().positive().default(1), poids_kg_par_colis: pos.optional().describe('poids brut d’UN colis'), poids_total_kg: pos.optional().describe('poids brut de toute la ligne, si le poids par colis est inconnu'),
  longueur_cm: pos.optional(), largeur_cm: pos.optional(), hauteur_cm: pos.optional(), volume_total_m3: pos.optional().describe('volume de toute la ligne, si les dimensions sont inconnues'),
});
const partie = z.object({ nom: z.string(), adresse: z.string().optional(), telephone: z.string().optional(), email: z.string().optional() });
const server = new McpServer({ name: 'nelvis-transit', version: '1.0.0' }, {
  instructions: 'Calculs de transitaire. Ne jamais inventer un poids, une dimension ou un tarif : demander la donnée qui manque. Un calcul ne remplace ni la cotation du transporteur ni le classement par la douane.',
});
const outil = (nom, title, description, inputSchema, fn) => server.registerTool(nom, { title, description, inputSchema, annotations: { readOnlyHint: true, openWorldHint: false } }, async a => {
  const r = fn(a);
  return { content: [{ type: 'text', text: typeof r === 'string' ? r : JSON.stringify(r, null, 2) }], isError: !!r.erreur };
});

outil('calculer_poids_taxable', 'Calculer le poids taxable', 'Poids brut, volume, poids volumétrique et poids taxable d’un envoi, selon le mode de transport.',
  { mode, lignes: z.array(ligne).min(1), diviseur: z.number().positive().optional().describe('cm³ par kg, si le transporteur n’utilise pas 6000 (aérien) ou 5000 (express)'), kg_par_m3_routier: z.number().positive().optional() },
  a => C.poidsTaxable(a.mode, a.lignes, { diviseur: a.diviseur, kgParM3Routier: a.kg_par_m3_routier }));
outil('controler_cotation', 'Contrôler une cotation ou une facture', 'Refait chaque multiplication et le total d’une cotation ou d’une facture de transport, et signale les écarts et les frais par document comptés plusieurs fois.',
  { lignes: z.array(z.object({ libelle: z.string(), quantite: pos.optional(), prix_unitaire: pos.optional(), montant_affiche: z.number().optional(), unite: z.string().optional() })).min(1), total_affiche: z.number().optional(), devise: z.string().optional(), tolerance: pos.optional() },
  a => C.controlerCotation(a.lignes, a));
outil('pointer_groupage', 'Pointer un groupage', 'Compare les fiches colis au poids du récapitulatif ou du manifeste, par expéditeur, et signale repères manquants ou en double, désignations vagues et colis non pesés.',
  { colis: z.array(z.object({ repere: z.string().optional(), expediteur: z.string().optional(), poids_kg: pos, designation: z.string().optional() })).min(1), poids_declare_kg: pos.optional() },
  a => C.pointerGroupage(a.colis, a.poids_declare_kg));
outil('verifier_code_sh', 'Vérifier le format d’un code SH', 'Contrôle le format d’un code SH : longueur et chapitre. Ne dit pas si le classement est le bon.', { code: z.string() }, a => C.codeSH(a.code));
outil('generer_liste_colisage', 'Générer la liste de colisage', 'Produit une liste de colisage (packing list) en Markdown, avec les totaux et ce qui reste à compléter.',
  { mode, reference: z.string().optional(), expediteur: partie.optional(), destinataire: partie.optional(), origine: z.string().optional(), destination: z.string().optional(), incoterm: z.string().optional(), facture: z.string().optional(), lta_bl: z.string().optional(), valeur: pos.optional(), devise: z.string().optional(), lignes: z.array(ligne).min(1) },
  C.packingList);

if (process.env.BAREME) {   // ton propre fichier de tarifs : il reste sur ta machine
  const bareme = JSON.parse(fs.readFileSync(process.env.BAREME, 'utf8'));
  outil('calculer_prix', 'Calculer le prix client', 'Prix à facturer selon le barème de l’agence, à partir du mode, de la destination, du poids et du volume.',
    { mode, destination: z.string(), poids_kg: pos.optional(), volume_m3: pos.optional(), conteneur: z.string().optional().describe('20 ou 40, pour un conteneur complet') }, a => C.devis(bareme, a));
}
await server.connect(new StdioServerTransport());
