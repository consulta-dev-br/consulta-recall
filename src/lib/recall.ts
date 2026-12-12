/**
 * Recall gratuito (produto-vitrine): match conservador contra a base pública
 * do Procon-SP importada por scripts/import-recall-procon.ts (sistema
 * transformado em API), enriquecida ao vivo pelo resumo de cada campanha.
 *
 * Regra de ouro (item de segurança): a resposta NUNCA afirma "sem recall".
 * Sem match, dizemos apenas que nenhuma campanha da base importada casou —
 * sempre com fonte, versão/data da base e nível de confiança.
 */
import dataset from "./recall-campaigns.json";

export interface ChassiRange { from: string; to: string }

/** Padrão declarado por montadoras: prefixo do VIN + faixa dos últimos 8 dígitos. */
export interface ChassiPattern { prefix: string; fromLast8: string; toLast8: string }

export function vinMatchesPattern(vin: string, pattern: ChassiPattern): boolean {
  const prefix = normalizeVin(pattern.prefix);
  const from = normalizeVin(pattern.fromLast8);
  const to = normalizeVin(pattern.toLast8);
  if (vin.length !== 17 || !prefix || from.length !== 8 || to.length !== 8) return false;
  if (!vin.startsWith(prefix)) return false;
  const last8 = vin.slice(-8);
  return last8 >= from && last8 <= to;
}

export interface RecallCampaign {
  id: string;
  brand?: string;
  model: string;
  modelYearFrom?: number;
  modelYearTo?: number;
  yearsText?: string;
  chassiRanges?: ChassiRange[];
  chassiPatterns?: ChassiPattern[];
  defect?: string;
  risk?: string;
  remedy?: string;
  announcementDate?: string;
  manufacturerNotice?: string;
  affectedVehiclesText?: string;
  sourceUrl?: string;
}

export interface RecallDatasetMeta {
  source: string;
  sourceUrl?: string;
  baseVersion: string;
  importedAt: string | null;
  totalCampaignsInSource: number;
  vehicleCampaigns: number;
}

export const recallDataset: { meta: RecallDatasetMeta; campaigns: RecallCampaign[] } = {
  meta: {
    source: dataset.source,
    sourceUrl: dataset.sourceUrl,
    baseVersion: dataset.baseVersion,
    importedAt: dataset.importedAt,
    totalCampaignsInSource: dataset.totalCampaignsInSource,
    vehicleCampaigns: dataset.vehicleCampaigns,
  },
  campaigns: dataset.campaigns as RecallCampaign[],
};

export const RECALL_DISCLAIMER =
  "Consulta indicativa sobre a base pública do Sistema de Acompanhamento de Recall do Procon-SP (sistemas.procon.sp.gov.br/recall), transformada em API. Ausência de casamento nesta base não significa ausência de recall: confirme sempre o chassi junto à montadora e nos canais oficiais antes de qualquer decisão de segurança.";

export function normalizeVin(raw: unknown): string {
  return String(raw ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** VIN/chassi brasileiro: 17 caracteres alfanuméricos, sem I, O ou Q. */
export function isValidVin(vin: string): boolean {
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
}

export function normalizeModelText(raw: unknown): string {
  return String(raw ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function modelMatches(input: string, campaignModel: string): boolean {
  const a = normalizeModelText(input);
  const b = normalizeModelText(campaignModel);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

function vinInRange(vin: string, range: ChassiRange): boolean {
  const from = normalizeVin(range.from);
  const to = normalizeVin(range.to);
  return vin.length === 17 && from.length === 17 && to.length === 17 && vin >= from && vin <= to;
}

function yearInCampaign(year: number, campaign: RecallCampaign): boolean | null {
  if (typeof campaign.modelYearFrom === "number" || typeof campaign.modelYearTo === "number") {
    const from = campaign.modelYearFrom ?? Number.MIN_SAFE_INTEGER;
    const to = campaign.modelYearTo ?? Number.MAX_SAFE_INTEGER;
    return year >= from && year <= to;
  }
  if (campaign.yearsText) {
    const years = campaign.yearsText.match(/\b(19|20)\d{2}\b/g)?.map(Number) ?? [];
    if (years.length >= 2) return year >= Math.min(...years) && year <= Math.max(...years);
    if (years.length === 1) return year === years[0];
  }
  return null;
}

export type RecallMatchLevel = 1 | 2 | 3;
export type RecallStatus = "confirmed" | "possible" | "no_match_in_base" | "insufficient_input";

export interface RecallMatch {
  level: RecallMatchLevel;
  confidence: "high" | "medium" | "low";
  reason: string;
  campaign: RecallCampaign;
}

export interface RecallInput {
  vin?: string;
  brand?: string;
  model?: string;
  modelYear?: number;
}

export interface RecallCheckResult {
  status: RecallStatus;
  confidence: "high" | "medium" | "low" | "none";
  matches: RecallMatch[];
  coverage: RecallDatasetMeta & { scopeNote: string };
  disclaimer: string;
}

export function checkRecall(
  input: RecallInput,
  campaigns: RecallCampaign[] = recallDataset.campaigns,
  meta: RecallDatasetMeta = recallDataset.meta,
): RecallCheckResult {
  const vin = normalizeVin(input.vin);
  const hasVin = isValidVin(vin);
  const matches: RecallMatch[] = [];

  for (const campaign of campaigns) {
    // Nível 1 — chassi exato dentro da faixa/padrão declarado da campanha.
    if (hasVin && (campaign.chassiRanges?.some((range) => vinInRange(vin, range)) || campaign.chassiPatterns?.some((pattern) => vinMatchesPattern(vin, pattern)))) {
      matches.push({ level: 1, confidence: "high", reason: "Chassi dentro da faixa afetada declarada na campanha.", campaign });
      continue;
    }
    if (!input.model || !modelMatches(input.model, campaign.model)) continue;
    if (input.brand && campaign.brand && normalizeModelText(input.brand) !== normalizeModelText(campaign.brand)) {
      // Marca informada e divergente: não casa por este nível.
      if (!normalizeModelText(campaign.brand).includes(normalizeModelText(input.brand)) && !normalizeModelText(input.brand).includes(normalizeModelText(campaign.brand))) {
        continue;
      }
    }
    // Nível 2 — modelo + ano dentro da campanha.
    if (typeof input.modelYear === "number") {
      const inYear = yearInCampaign(input.modelYear, campaign);
      if (inYear === true) {
        matches.push({ level: 2, confidence: "medium", reason: "Modelo e ano de fabricação compatíveis com a campanha; confirme o chassi na montadora.", campaign });
        continue;
      }
      if (inYear === false) continue;
    }
    // Nível 3 — só modelo ("confirme na montadora").
    matches.push({ level: 3, confidence: "low", reason: "Apenas o modelo coincide com uma campanha; ano/chassi não confirmados — confirme na montadora.", campaign });
  }

  matches.sort((a, b) => a.level - b.level);
  const top = matches[0];
  const status: RecallStatus = top
    ? top.level === 3 ? "possible" : "confirmed"
    : hasVin || input.model ? "no_match_in_base" : "insufficient_input";

  return {
    status,
    confidence: top ? top.confidence : "none",
    matches,
    coverage: {
      ...meta,
      scopeNote: meta.importedAt
        ? `Base importada em ${meta.importedAt} com ${meta.vehicleCampaigns} campanhas de veículos (de ${meta.totalCampaignsInSource} no total na fonte).`
        : "Base ainda não importada neste ambiente: nenhum casamento pode ser afirmado.",
    },
    disclaimer: RECALL_DISCLAIMER,
  };
}

/* ---------------- Rate limit por IP (grátis; Pro = limite maior) ---------------- */

const buckets = new Map<string, { count: number; resetAt: number }>();

export function recallRateLimitForRequest(req: Request): { limit: number } {
  const proKeys = (process.env.RECALL_PRO_API_KEYS || "").split(",").map((k) => k.trim()).filter(Boolean);
  const presented = req.headers.get("x-api-key") || req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  return { limit: presented && proKeys.includes(presented) ? 600 : 60 };
}

export function checkRecallRateLimit(id: string, limit: number, now = Date.now()): { allowed: boolean; remaining: number; resetAt: number } {
  const record = buckets.get(id);
  if (!record || now >= record.resetAt) {
    buckets.set(id, { count: 1, resetAt: now + 60_000 });
    return { allowed: true, remaining: limit - 1, resetAt: now + 60_000 };
  }
  if (record.count >= limit) return { allowed: false, remaining: 0, resetAt: record.resetAt };
  record.count += 1;
  return { allowed: true, remaining: limit - record.count, resetAt: record.resetAt };
}

export function recallStats() {
  const { meta, campaigns } = recallDataset;
  const byBrand = new Map<string, number>();
  for (const c of campaigns) {
    const key = c.brand || "Não informada";
    byBrand.set(key, (byBrand.get(key) || 0) + 1);
  }
  return {
    source: meta.source,
    sourceUrl: meta.sourceUrl,
    baseVersion: meta.baseVersion,
    importedAt: meta.importedAt,
    totalCampaigns: meta.totalCampaignsInSource,
    vehicleCampaigns: meta.importedAt ? meta.vehicleCampaigns : campaigns.length,
    modelEntries: campaigns.length,
    campaignsByBrand: Object.fromEntries(Array.from(byBrand.entries()).sort((a, b) => b[1] - a[1])),
    disclaimer: RECALL_DISCLAIMER,
  };
}
