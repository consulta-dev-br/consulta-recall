/**
 * Importador idempotente da base oficial SENACON/MJSP de recall.
 *
 * Uso:
 *   RECALL_SENACON_URL=https://…/planilha.xlsx npm run recall:import
 *   npx tsx scripts/import-recall-senacon.ts ./planilha.csv
 *   npx tsx scripts/import-recall-senacon.ts ./planilha.xlsx
 *
 * Reexecutar com a mesma planilha produz o mesmo JSON (ids determinísticos).
 * Saída: src/lib/recall-campaigns.json (versionada; o deploy lê daí).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseCsvText, parseXlsxBuffer, rowsToCampaigns } from "../src/lib/recall-import";

const OUTPUT = resolve(process.cwd(), "src/lib/recall-campaigns.json");
const SOURCE_URL = process.env.RECALL_SENACON_SOURCE_URL || "https://www.gov.br/mj/pt-br/assuntos/seus-direitos/apoio-ao-consumidor/recall-de-produtos-e-servicos";

async function loadRows(): Promise<string[][]> {
  const arg = process.argv[2];
  if (arg && !/^https?:\/\//i.test(arg)) {
    const buf = readFileSync(arg);
    return arg.toLowerCase().endsWith(".xlsx") || arg.toLowerCase().endsWith(".xlsm")
      ? parseXlsxBuffer(buf)
      : parseCsvText(buf.toString("latin1"));
  }
  const url = arg || process.env.RECALL_SENACON_URL;
  if (!url) {
    console.error("Informe um arquivo local ou RECALL_SENACON_URL apontando para a planilha SENACON (.xlsx/.csv).");
    process.exit(2);
  }
  const res = await fetch(url, { headers: { "User-Agent": "consulta.dev.br/recall-importer" } });
  if (!res.ok) throw new Error(`Download da planilha falhou: HTTP ${res.status} em ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const isXlsx = buf.subarray(0, 2).toString() === "PK" || /\.xlsx?/i.test(url);
  return isXlsx ? parseXlsxBuffer(buf) : parseCsvText(buf.toString("latin1"));
}

async function main() {
  const rows = await loadRows();
  const { campaigns, vehicleCampaigns } = rowsToCampaigns(rows);
  if (!campaigns.length) throw new Error("Nenhuma campanha reconhecida na planilha. Confira o mapeamento de colunas em src/lib/recall-import.ts.");
  const out = {
    source: "SENACON/MJSP (gov.br) — planilha oficial de campanhas de recall",
    sourceUrl: SOURCE_URL,
    baseVersion: new Date().toISOString().slice(0, 10),
    importedAt: new Date().toISOString(),
    totalCampaignsInSource: campaigns.length,
    vehicleCampaigns,
    campaigns,
  };
  writeFileSync(OUTPUT, `${JSON.stringify(out, null, 2)}\n`);
  console.log(`Recall importado: ${campaigns.length} campanhas (${vehicleCampaigns} de veículos) -> ${OUTPUT}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
