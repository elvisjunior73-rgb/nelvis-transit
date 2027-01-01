# NELVIS TRANSIT

Freight forwarder calculations for Claude and any assistant that speaks MCP. Language models are good at reading a quotation and bad at multiplying it: this server does the arithmetic, the same way every time.

[Version française](README.fr.md)

| Tool | What it does |
| --- | --- |
| `calculer_poids_taxable` | Chargeable weight by air, express, sea groupage and road, with what is missing and suspicious densities |
| `controler_cotation` | Redoes every line and the total of a quotation or invoice, and flags per-document fees counted several times |
| `pointer_groupage` | Parcel sheets against the manifest: gaps, missing or duplicate marks, vague descriptions, unweighed parcels |
| `verifier_code_sh` | Format of an HS code (not its classification) |
| `generer_liste_colisage` | Packing list with totals, and what remains to fill in |
| `calculer_prix` | Your selling price, only if you give your own tariff file |

The rules come from twenty years of freight forwarding between France and Central Africa.

## Install

You need Node.js 20 or later. In the configuration of Claude Desktop:

```json
{
  "mcpServers": {
    "nelvis-transit": {
      "command": "npx",
      "args": ["-y", "github:elvisjunior73-rgb/nelvis-transit"],
      "env": { "BAREME": "/path/to/your/bareme.json" }
    }
  }
}
```

`BAREME` is optional: see [bareme.exemple.json](bareme.exemple.json), whose prices are invented. Your tariff stays on your computer.

Then ask, for example: "Check this quotation line by line" or "What is the chargeable weight of 7 cartons of 90 × 60 × 55 cm, 30 kg each, by air?"

## Good to know

- No network, no database, no price included. It never guesses: what is missing is listed.
- Air uses 6,000 cm³ per kg and express 5,000, rounded up to the next half kilogram. Give another divisor if your carrier uses one.
- The tool names and answers are in French. Assistants translate them without trouble.
- A calculation does not replace the carrier's quotation or the classification by customs.

Licence: [AGPL-3.0](LICENSE). Free and paid: everything here is free. Client files, real cases, negotiation advice and a hosted version are a separate service: contact@nelvis-france.com. Contributions are accepted under both AGPL-3.0 and a commercial licence held by NELVIS ASSURANCES ET CRÉDIT.
