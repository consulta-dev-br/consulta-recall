import { NextResponse } from "next/server";
import { checkRecall, checkRecallRateLimit, normalizeVin, recallRateLimitForRequest, vinMatchesPattern, type RecallInput, type RecallMatch } from "@/lib/recall";
import { fetchProconResumo } from "@/lib/recall-procon-live";
import { proconIdFromCampaignId, resumoBlocksForModel } from "@/lib/recall-procon";

export const dynamic = "force-dynamic";

function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

function rateLimited(req: Request) {
  const { limit } = recallRateLimitForRequest(req);
  const gate = checkRecallRateLimit(`recall-check:${clientIp(req)}:${limit}`, limit);
  if (gate.allowed) return null;
  return NextResponse.json(
    { success: false, error: "Limite de consultas por minuto atingido. Aguarde e tente novamente.", retryAfterSeconds: Math.ceil((gate.resetAt - Date.now()) / 1000) },
    { status: 429, headers: { "Retry-After": String(Math.ceil((gate.resetAt - Date.now()) / 1000)) } },
  );
}

function parseYear(value: unknown): number | undefined {
  const year = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  return Number.isInteger(year) && year >= 1950 && year <= 2100 ? year : undefined;
}

/**
 * Enriquecimento ao vivo a partir do sistema do Procon-SP: para campanhas da
 * base importada, busca o texto completo e anexa padrões de chassi/período de
 * fabricação declarados. Match de padrão sobe a campanha para o nível 1.
 * Limitado às primeiras 5 correspondências; falha do upstream é ignorada.
 */
async function enrichWithProconDetail(matches: RecallMatch[], input: RecallInput): Promise<RecallMatch[]> {
  const vin = normalizeVin(input.vin);
  const enriched: RecallMatch[] = [];
  for (const [index, match] of Array.from(matches.entries())) {
    if (index >= 5) { enriched.push(match); continue; }
    const proconId = proconIdFromCampaignId(match.campaign.id);
    if (proconId === null) { enriched.push(match); continue; }
    const resumo = await fetchProconResumo(proconId);
    const blocks = resumo ? resumoBlocksForModel(resumo, match.campaign.model) : [];
    if (!blocks.length) { enriched.push(match); continue; }
    const patterns = blocks.flatMap((b) => b.patterns);
    const fabrication = blocks
      .filter((b) => b.fabricationFrom && b.fabricationTo)
      .map((b) => `${b.fabricationFrom} a ${b.fabricationTo}`)
      .join("; ");
    const campaign = {
      ...match.campaign,
      chassiPatterns: patterns.length ? patterns : match.campaign.chassiPatterns,
      yearsText: fabrication || match.campaign.yearsText,
    };
    if (vin && patterns.some((pattern) => vinMatchesPattern(vin, pattern))) {
      enriched.push({ level: 1, confidence: "high", reason: `Chassi ${vin} dentro do padrão declarado no texto completo da campanha (Procon-SP): prefixo ${patterns[0]?.prefix} e faixa de últimos 8 dígitos.`, campaign });
    } else {
      enriched.push({ ...match, campaign });
    }
  }
  return enriched.sort((a, b) => a.level - b.level);
}

async function run(input: RecallInput) {
  if (!input.vin && !input.model) {
    return NextResponse.json(
      { success: false, error: "Informe ao menos o chassi (vin) ou marca/modelo.", code: "INSUFFICIENT_INPUT" },
      { status: 400 },
    );
  }
  const checked = checkRecall(input);
  let matches = checked.matches.length ? await enrichWithProconDetail(checked.matches, input) : checked.matches;

  matches = matches.sort((a, b) => a.level - b.level);
  const top = matches[0];
  const result = {
    ...checked,
    matches,
    status: top ? (top.level === 3 ? "possible" as const : "confirmed" as const) : checked.status,
    confidence: top ? top.confidence : checked.confidence,
  };
  return NextResponse.json(
    { success: true, data: result },
    { headers: { "Cache-Control": "public, max-age=300, s-maxage=300", "Access-Control-Allow-Origin": "*" } },
  );
}

export async function GET(req: Request) {
  const limited = rateLimited(req);
  if (limited) return limited;
  const url = new URL(req.url);
  return run({
    vin: url.searchParams.get("vin") || undefined,
    brand: url.searchParams.get("brand") || undefined,
    model: url.searchParams.get("model") || undefined,
    modelYear: parseYear(url.searchParams.get("year") ?? undefined),
  });
}

export async function POST(req: Request) {
  const limited = rateLimited(req);
  if (limited) return limited;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, error: "JSON inválido.", code: "INVALID_JSON" }, { status: 400 });
  }
  return run({
    vin: typeof body.vin === "string" ? body.vin : typeof body.chassi === "string" ? body.chassi : undefined,
    brand: typeof body.brand === "string" ? body.brand : typeof body.marca === "string" ? body.marca : undefined,
    model: typeof body.model === "string" ? body.model : typeof body.modelo === "string" ? body.modelo : undefined,
    modelYear: parseYear(body.modelYear ?? body.year ?? body.ano),
  });
}
