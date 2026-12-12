/**
 * Importa as campanhas de veículos do Sistema de Acompanhamento de Recall da
 * Fundação Procon-SP (dados desde 2002) para src/lib/recall-campaigns.json,
 * transformando os relatórios públicos do site numa base consultável por API.
 *
 * Uso: npm run recall:import:procon
 * Fonte: https://sistemas.procon.sp.gov.br/recall/menu2/menu.php?relatorios
 * (relatoriosPHP/pesquisarecall.inc.php — campanhas com e sem divulgação na mídia)
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { isVehicleSegment, parseProconReportHtml, proconCampaignsToRecall } from "../src/lib/recall-procon";
import { PROCON_RECALL_BASE_URL } from "../src/lib/recall-procon-live";

const OUTPUT = resolve(process.cwd(), "src/lib/recall-campaigns.json");
const SOURCE_URL = `${PROCON_RECALL_BASE_URL}/menu2/menu.php?relatorios`;

function formatDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

async function fetchReport(mediaCampaign: boolean): Promise<string> {
  const url = new URL(`${PROCON_RECALL_BASE_URL}/relatoriosPHP/pesquisarecall.inc.php`);
  url.searchParams.set("txdtinicial", "01/01/2002");
  url.searchParams.set("txdtfinal", formatDate(new Date()));
  url.searchParams.set("txdtrsn", mediaCampaign ? "1" : "2");
  url.searchParams.set("txbusca", "1"); // todo o período
  url.searchParams.set("txdtrsn1", "2"); // detalhado
  const res = await fetch(url, {
    headers: { Referer: SOURCE_URL, "User-Agent": "consulta.dev.br/recall-importer" },
    signal: AbortSignal.timeout(240_000),
  });
  if (!res.ok) throw new Error(`Relatório Procon-SP falhou: HTTP ${res.status} (mídia=${mediaCampaign})`);
  return new TextDecoder("iso-8859-1").decode(await res.arrayBuffer());
}

async function main() {
  console.log("Baixando relatórios do Procon-SP (com e sem divulgação na mídia)…");
  const withMedia = await fetchReport(true);
  console.log("Relatório com mídia recebido; baixando o sem mídia…");
  const withoutMedia = await fetchReport(false);
  const campaigns = [
    ...parseProconReportHtml(withMedia, true),
    ...parseProconReportHtml(withoutMedia, false),
  ];
  const vehicleCampaigns = campaigns.filter(
    (c) => c.models.some((m) => isVehicleSegment(m.segment)) || /VE[IÍ]CULOS|AUTOM[OÓ]VEIS|MOTOS/i.test(c.division || ""),
  );
  const recallCampaigns = proconCampaignsToRecall(vehicleCampaigns, SOURCE_URL);
  if (!recallCampaigns.length) throw new Error("Nenhuma campanha de veículo reconhecida nos relatórios do Procon-SP.");
  const out = {
    source:
      "Fundação Procon-SP — Sistema de Acompanhamento de Recall (sistemas.procon.sp.gov.br/recall), dados desde 2002, transformado em API nacional de recall de veículos",
    sourceUrl: SOURCE_URL,
    baseVersion: new Date().toISOString().slice(0, 10),
    importedAt: new Date().toISOString(),
    totalCampaignsInSource: campaigns.length,
    vehicleCampaigns: vehicleCampaigns.length,
    campaigns: recallCampaigns,
  };
  writeFileSync(OUTPUT, `${JSON.stringify(out, null, 2)}\n`);
  console.log(
    `Procon-SP importado: ${campaigns.length} campanhas no total, ${vehicleCampaigns.length} de veículos (${recallCampaigns.length} entradas por modelo) -> ${OUTPUT}`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
