# NELVIS TRANSIT

Les calculs du transitaire, pour Claude et tout assistant compatible MCP. Un assistant lit bien une cotation mais multiplie mal : ce serveur fait l'arithmétique, toujours de la même façon.

[English version](README.md)

| Outil | Ce qu'il fait |
| --- | --- |
| `calculer_poids_taxable` | Poids taxable en aérien, express, groupage maritime et routier, avec ce qui manque et les densités suspectes |
| `controler_cotation` | Refait chaque ligne et le total d'une cotation ou d'une facture, et signale les frais par document comptés plusieurs fois |
| `pointer_groupage` | Fiches colis contre manifeste : écarts, repères manquants ou en double, désignations vagues, colis non pesés |
| `verifier_code_sh` | Format d'un code SH (pas son classement) |
| `generer_liste_colisage` | Liste de colisage avec totaux, et ce qui reste à compléter |
| `calculer_prix` | Ton prix de vente, seulement si tu donnes ton propre fichier de tarifs |

Les règles viennent de vingt ans de transit entre la France et l'Afrique centrale.

L'installation (Node.js 20 ou plus) est décrite dans la [version anglaise](README.md). Le fichier de tarifs reste sur ton ordinateur ; les prix de l'exemple sont inventés.

Un calcul ne remplace ni la cotation du transporteur, ni le classement par la douane.

Licence [AGPL-3.0](LICENSE). Les dossiers clients, les cas réels, l'aide à la négociation et la version hébergée sont un service à part : contact@nelvis-france.com.
