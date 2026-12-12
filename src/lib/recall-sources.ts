/**
 * Registro de fontes do pacote geral de recall e sondas de conexão.
 * Usado pelo testador diário (scripts/test-recall-connections.ts) e exposto
 * em GET /api/v1/recall/sources.
 *
 * Decisão de produto: a API NÃO consulta diretamente os sistemas das
 * montadoras. A base consultável é a nacional do Procon-SP (importada +
 * resumo ao vivo do próprio Procon-SP); para as montadoras, apenas links
 * oficiais verificados (página pública), sem importar nem consultar dado.
 */
import { fetchLatestProconCampaigns, fetchProconResumo, PROCON_RECALL_BASE_URL, PROCON_RECALL_SOURCE_URL } from "./recall-procon-live";

export interface OfficialBrandRecallLink {
  brand: string;
  url: string;
}

/** Links oficiais verificados (HTTP 200) de consulta de recall por montadora. */
export const OFFICIAL_BRAND_RECALL_LINKS: OfficialBrandRecallLink[] = [
  { brand: "Fiat", url: "https://servicos.fiat.com.br/recall.html" },
  { brand: "Chevrolet", url: "https://www.chevrolet.com.br/servicos/recalls" },
  { brand: "Volkswagen", url: "https://vwapps.volkswagen.com.br/Recall" },
];

export type RecallSourceKind = "national-base" | "live-detail" | "latest-list" | "manufacturer-page";

export interface RecallSource {
  id: string;
  label: string;
  brands: string[];
  kind: RecallSourceKind;
  url: string;
  attribution: string;
}

export const RECALL_SOURCES: RecallSource[] = [
  {
    id: "procon-sp-base",
    label: "Fundação Procon-SP — Sistema de Acompanhamento de Recall (base nacional importada)",
    brands: ["todas"],
    kind: "national-base",
    url: `${PROCON_RECALL_BASE_URL}/menu2/menu.php?relatorios`,
    attribution: "Fundação Procon-SP (dados públicos desde 2002).",
  },
  {
    id: "procon-sp-resumo",
    label: "Procon-SP — texto completo da campanha (padrões de chassi ao vivo)",
    brands: ["todas"],
    kind: "live-detail",
    url: `${PROCON_RECALL_BASE_URL}/menu2/popup_resumo_recall.php`,
    attribution: "Fundação Procon-SP (texto divulgado pela montadora no sistema público).",
  },
  {
    id: "procon-sp-ultimas-dez",
    label: "Procon-SP — últimas dez campanhas",
    brands: ["todas"],
    kind: "latest-list",
    url: `${PROCON_RECALL_BASE_URL}/menu2/popup_recall_ultimas_dez.php`,
    attribution: "Fundação Procon-SP.",
  },
  ...OFFICIAL_BRAND_RECALL_LINKS.map((link) => ({
    id: `official-${link.brand.toLowerCase()}`,
    label: `${link.brand} — página oficial de recall`,
    brands: [link.brand],
    kind: "manufacturer-page" as const,
    url: link.url,
    attribution: `Página oficial da ${link.brand} (apenas link; nenhum dado importado ou consultado).`,
  })),
];

export interface SourceProbeResult {
  sourceId: string;
  label: string;
  url: string;
  ok: boolean;
  status?: number;
  durationMs: number;
  detail: string;
}

async function timed(id: string, label: string, url: string, fn: () => Promise<{ ok: boolean; status?: number; detail: string }>): Promise<SourceProbeResult> {
  const start = Date.now();
  try {
    const result = await fn();
    return { sourceId: id, label, url, ok: result.ok, status: result.status, durationMs: Date.now() - start, detail: result.detail };
  } catch (err) {
    return { sourceId: id, label, url, ok: false, durationMs: Date.now() - start, detail: err instanceof Error ? err.message : "erro desconhecido" };
  }
}

async function probeHttp(url: string): Promise<{ ok: boolean; status?: number; detail: string }> {
  const res = await fetch(url, { headers: { "User-Agent": "consulta.dev.br/recall-connection-tester", Accept: "text/html" }, signal: AbortSignal.timeout(15_000), redirect: "follow" });
  return { ok: res.ok, status: res.status, detail: `HTTP ${res.status}` };
}

/** Sonda todas as fontes do pacote. Segura para rodar diariamente. */
export async function probeAllRecallSources(): Promise<SourceProbeResult[]> {
  const probes: Array<Promise<SourceProbeResult>> = RECALL_SOURCES.map((source) => {
    if (source.id === "procon-sp-resumo") {
      return timed(source.id, source.label, source.url, async () => {
        const resumo = await fetchProconResumo(1543);
        return { ok: Boolean(resumo && resumo.blocks.length), detail: resumo ? `resumo da campanha 1543: ${resumo.blocks.length} blocos de modelo` : "resumo vazio/indisponível" };
      });
    }
    if (source.id === "procon-sp-ultimas-dez") {
      return timed(source.id, source.label, source.url, async () => {
        const items = await fetchLatestProconCampaigns();
        return { ok: items.length > 0, detail: `${items.length} campanhas recentes lidas` };
      });
    }
    return timed(source.id, source.label, source.url, () => probeHttp(source.url));
  });
  return Promise.all(probes);
}

export { PROCON_RECALL_SOURCE_URL };
