/**
 * Parser dos relatórios públicos de campanhas do Sistema de Acompanhamento
 * de Recall da Fundação Procon-SP (sistemas.procon.sp.gov.br/recall).
 *
 * O relatório detalhado (pesquisarecall.inc.php?txdtrsn1=2) lista, por campanha:
 * ID Recall, número/data da AP, razão social, divisão e as linhas
 * "segmento / marca / modelo" com a quantidade de afetados. O HTML é legado
 * (latin1, <tr> malformados), então o parser trabalha sobre o fluxo de <td>.
 */
import { normalizeModelText, normalizeVin, type ChassiPattern, type RecallCampaign } from "./recall";

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", atilde: "ã", otilde: "õ", ccedil: "ç",
  Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Atilde: "Ã", Otilde: "Õ", Ccedil: "Ç",
  agrave: "à", Agrave: "À", acirc: "â", Acirc: "Â", ecirc: "ê", Ecirc: "Ê", ocirc: "ô", Ocirc: "Ô",
};

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&([a-zA-Z]+);/g, (match, name: string) => NAMED_ENTITIES[name] ?? match);
}

function cellText(innerHtml: string): string {
  return decodeHtmlEntities(innerHtml.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

interface Cell { attrs: string; text: string }

function tokenizeCells(html: string): Cell[] {
  const cells: Cell[] = [];
  for (const match of Array.from(html.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi))) {
    cells.push({ attrs: match[1], text: cellText(match[2]) });
  }
  return cells;
}

export interface ProconModelLine {
  segment: string;
  brand: string;
  model: string;
  affected?: string;
}

export interface ProconCampaign {
  proconId: number;
  apNumber?: string;
  apDate?: string;
  legalName: string;
  division?: string;
  considerAllModels: boolean;
  affectedTotal?: string;
  mediaCampaign: boolean;
  models: ProconModelLine[];
}

export function parseProconReportHtml(html: string, mediaCampaign: boolean): ProconCampaign[] {
  const cells = tokenizeCells(html);
  const campaigns: ProconCampaign[] = [];
  let current: ProconCampaign | null = null;

  const finish = () => { if (current) campaigns.push(current); current = null; };

  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i];
    // Linha de capa do relatório e cabeçalho da tabela.
    if (cell.attrs.includes("colspan='7'") || cell.attrs.includes('colspan="7"')) continue;
    if (cell.text.includes("ID Recall")) continue;

    // Início de campanha: célula de ID (width='50', número).
    if (/width='50'/.test(cell.attrs) && /^\d+$/.test(cell.text)) {
      finish();
      const ap = cells[i + 1]?.text || "";
      const [apNumber, apDate] = ap.split(/\s+-\s+/).map((s) => s.trim());
      current = {
        proconId: Number(cell.text),
        apNumber: apNumber || undefined,
        apDate: apDate || undefined,
        legalName: cells[i + 2]?.text || "",
        division: cells[i + 3]?.text || undefined,
        considerAllModels: false,
        mediaCampaign,
        models: [],
      };
      i += 3;
      continue;
    }
    if (!current) continue;

    if (/^Considerar todos os modelos:/i.test(cell.text)) {
      current.considerAllModels = /sim/i.test(cell.text.replace(/^Considerar todos os modelos:\s*/i, ""));
      const subtotal = (cells[i + 1]?.text || "").replace(/^Subtotal:\s*/i, "").trim();
      current.affectedTotal = subtotal || undefined;
      i += 1;
      finish();
      continue;
    }
    // Célula espaçadora antes da linha do modelo.
    if (/colspan\s*=\s*['"]2['"]/.test(cell.attrs) && cell.text === "") continue;

    // Linha de modelo: "segmento / marca / modelo" + célula de afetados.
    if (cell.text.includes(" / ")) {
      const parts = cell.text.split(" / ").map((s) => s.trim());
      if (parts.length >= 3) {
        const affected = cells[i + 1]?.text || "";
        current.models.push({
          segment: parts[0],
          brand: parts[1],
          model: parts.slice(2).join(" / "),
          affected: affected || undefined,
        });
        i += 1;
      }
    }
  }
  finish();
  return campaigns;
}

const VEHICLE_SEGMENT = /(ve[ií]culos|motos|motocicletas|autom[oó]veis|utilit[aá]rios)/i;

export function isVehicleSegment(segment: string): boolean {
  const normalized = normalizeModelText(segment);
  // Cadeirinhas/carrinhos de bebê citam "veículos" no segmento, mas não são veículos.
  if (/CADEIRA|CARRINHO|BERCO|TRANSPORTE DE CRIANCAS/.test(normalized)) return false;
  return VEHICLE_SEGMENT.test(segment);
}

/**
 * Expande cada campanha em uma entrada por modelo (o match opera por modelo).
 * Campanhas sem linha de modelo detalhada viram uma entrada com a razão social.
 */
export function proconCampaignsToRecall(campaigns: ProconCampaign[], sourceUrl: string): RecallCampaign[] {
  const out: RecallCampaign[] = [];
  for (const campaign of campaigns) {
    const base = {
      brand: undefined as string | undefined,
      defect: undefined as string | undefined,
      announcementDate: campaign.apDate,
      manufacturerNotice: campaign.apNumber ? `AP ${campaign.apNumber}` : undefined,
      sourceUrl,
    };
    if (!campaign.models.length) {
      out.push({
        ...base,
        id: `procon-${campaign.proconId}`,
        brand: campaign.division,
        model: campaign.legalName,
        affectedVehiclesText: campaign.affectedTotal,
      });
      continue;
    }
    campaign.models.forEach((line, index) => {
      out.push({
        ...base,
        id: `procon-${campaign.proconId}-${index + 1}`,
        brand: line.brand || campaign.division,
        model: line.model,
        yearsText: line.segment,
        affectedVehiclesText: line.affected && line.affected !== "NI" ? line.affected : campaign.affectedTotal,
      });
    });
  }
  // Ids estáveis: mesma campanha/modelo reimportada gera a mesma entrada.
  const seen = new Set<string>();
  return out.filter((c) => {
    const key = `${c.id}|${normalizeModelText(c.model)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/* ---------------- Resumo completo da campanha (popup_resumo_recall.php) ---------------- */

export interface ProconModelDetail {
  model: string;
  fabricationFrom?: string;
  fabricationTo?: string;
  patterns: ChassiPattern[];
}

export interface ProconResumo {
  proconId: number;
  legalName?: string;
  division?: string;
  fullText: string;
  blocks: ProconModelDetail[];
}

export interface ProconLatestCampaign {
  proconId: number;
  /** Data de início da campanha (dd/mm/yyyy), como publicada pelo Procon-SP. */
  date: string;
  legalName: string;
}

/**
 * Parser de menu2/popup_recall_ultimas_dez.php: as dez campanhas mais recentes
 * (data, razão social e ID no onclick de "mostradetalhe('0','<id>')").
 */
export function parseUltimasDezHtml(html: string): ProconLatestCampaign[] {
  const out: ProconLatestCampaign[] = [];
  for (const match of Array.from(html.matchAll(/mostradetalhe\('\d+','(\d+)'\)([\s\S]*?)(?=mostradetalhe\(|<\/table>|$)/gi))) {
    const proconId = Number(match[1]);
    const chunk = match[2];
    const date = /<b>\s*(\d{2}\/\d{2}\/\d{4})\s*<\/b>/i.exec(chunk)?.[1] || "";
    const legalName = cellText(/<td align ='left' width='450'>([\s\S]*?)<\/td>/i.exec(chunk)?.[1] || "");
    if (proconId && date && legalName) out.push({ proconId, date, legalName });
  }
  return out;
}

export function proconIdFromCampaignId(id: string): number | null {
  const match = /^procon-(\d+)(?:-|$)/.exec(id);
  return match ? Number(match[1]) : null;
}

function parseModelBlocks(fullText: string): ProconModelDetail[] {
  const segments = fullText.split(/-\s*Modelo:\s*/i).slice(1);
  const blocks: ProconModelDetail[] = [];
  for (const segment of segments) {
    const model = segment.split(/\s+-\s+/)[0]?.trim() || "";
    if (!model) continue;
    const fabrication = /Data de fabrica[cç][aã]o:\s*(\d{2}\/\d{2}\/\d{4})\s*a\s*(\d{2}\/\d{2}\/\d{4})/i.exec(segment);
    const patterns: ChassiPattern[] = [];
    const prefixRe = /C[oó]digo alfanum[eé]rico:\s*([A-Z0-9]{4,})\*/gi;
    const rangeRe = /[ÚU]ltimos 8 d[ií]gitos do chassi:\s*([A-Z0-9]{8})\s*a\s*([A-Z0-9]{8})/gi;
    const prefixes = Array.from(segment.matchAll(prefixRe)).map((m) => normalizeVin(m[1]));
    const ranges = Array.from(segment.matchAll(rangeRe)).map((m) => ({ from: normalizeVin(m[1]), to: normalizeVin(m[2]) }));
    ranges.forEach((range, i) => {
      const prefix = prefixes[i];
      if (prefix) patterns.push({ prefix, fromLast8: range.from, toLast8: range.to });
    });
    blocks.push({
      model,
      fabricationFrom: fabrication?.[1],
      fabricationTo: fabrication?.[2],
      patterns,
    });
  }
  return blocks;
}

export function parseProconResumoHtml(html: string, proconId: number): ProconResumo {
  const fullText = decodeHtmlEntities(html.replace(/<[^>]+>/g, " ").replace(/[ \t]+/g, " "))
    .replace(/\s+/g, " ")
    .trim();
  const legalName = /FORNECEDOR RAZÃO SOCIAL:\s*(.+?)\s+DIVISÃO:/i.exec(fullText)?.[1]?.trim();
  const division = /DIVISÃO:\s*(.+?)\s+CNPJ:/i.exec(fullText)?.[1]?.trim();
  // after CNPJ block; capture texto completo between markers when present
  const textMatch = /TEXTO COMPLETO DO RECALL:\s*([\s\S]*?)(?:\s{2,}|$)/i.exec(fullText);
  const campaignText = textMatch?.[1]?.trim() || fullText;
  return { proconId, legalName, division, fullText: campaignText, blocks: parseModelBlocks(campaignText) };
}

/** Busca blocos do resumo cujo modelo casa com o modelo da campanha. */
export function resumoBlocksForModel(resumo: ProconResumo, model: string): ProconModelDetail[] {
  const wanted = normalizeModelText(model);
  if (!wanted) return [];
  return resumo.blocks.filter((block) => {
    const candidate = normalizeModelText(block.model);
    return candidate === wanted || candidate.includes(wanted) || wanted.includes(candidate);
  });
}
