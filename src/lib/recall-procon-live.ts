/**
 * Acesso ao vivo ao resumo de uma campanha no sistema público do Procon-SP
 * (menu2/popup_resumo_recall.php). É o que transforma o site em API: a base
 * importada dá o match por modelo/ano; o resumo enriquece com os padrões de
 * chassi e o período de fabricação declarados pela montadora.
 * Cache em memória por campanha; falhas retornam null (a API degrada para o
 * resultado da base importada, nunca inventa confirmação).
 */
import { parseProconResumoHtml, parseUltimasDezHtml, type ProconLatestCampaign, type ProconResumo } from "./recall-procon";

export const PROCON_RECALL_BASE_URL = "https://sistemas.procon.sp.gov.br/recall";
export const PROCON_RECALL_SOURCE_URL = `${PROCON_RECALL_BASE_URL}/menu2/menu.php?busca`;

const cache = new Map<number, ProconResumo>();

export async function fetchProconResumo(proconId: number): Promise<ProconResumo | null> {
  const cached = cache.get(proconId);
  if (cached) return cached;
  try {
    const res = await fetch(`${PROCON_RECALL_BASE_URL}/menu2/popup_resumo_recall.php`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Referer: PROCON_RECALL_SOURCE_URL,
        "User-Agent": "consulta.dev.br/recall-api",
      },
      body: new URLSearchParams({ resumo: String(proconId) }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const html = new TextDecoder("iso-8859-1").decode(await res.arrayBuffer());
    const resumo = parseProconResumoHtml(html, proconId);
    if (resumo.blocks.length) cache.set(proconId, resumo);
    return resumo;
  } catch {
    return null;
  }
}

let latestCache: { at: number; items: ProconLatestCampaign[] } | null = null;
const LATEST_TTL_MS = 60 * 60 * 1_000;

/** Últimas dez campanhas publicadas pelo Procon-SP (popup_recall_ultimas_dez.php), cache de 1h. */
export async function fetchLatestProconCampaigns(): Promise<ProconLatestCampaign[]> {
  if (latestCache && Date.now() - latestCache.at < LATEST_TTL_MS) return latestCache.items;
  try {
    const res = await fetch(`${PROCON_RECALL_BASE_URL}/menu2/popup_recall_ultimas_dez.php`, {
      headers: { Referer: PROCON_RECALL_SOURCE_URL, "User-Agent": "consulta.dev.br/recall-api" },
      signal: AbortSignal.timeout(8_000),
      next: { revalidate: 3600 },
    });
    if (!res.ok) return latestCache?.items || [];
    const html = new TextDecoder("iso-8859-1").decode(await res.arrayBuffer());
    const items = parseUltimasDezHtml(html);
    if (items.length) latestCache = { at: Date.now(), items };
    return items;
  } catch {
    return latestCache?.items || [];
  }
}
