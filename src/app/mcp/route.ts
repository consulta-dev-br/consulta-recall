/**
 * MCP público do recall (Streamable HTTP, stateless, sem chave).
 * Endpoint: https://recall.consulta.dev.br/mcp
 * Tools: check_recall, recall_stats, list_brands, list_campaigns.
 * O check usa a mesma base e o mesmo match conservador da API REST — sem
 * resultado nunca vira "sem recall": a resposta traz status/confiança e a
 * cobertura (fonte, versão da base) em todos os casos.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import {
  checkRecall,
  checkRecallRateLimit,
  normalizeModelText,
  normalizeVin,
  recallStats,
} from "@/lib/recall";
import { groupCampaignsByBrand } from "@/lib/recall-seo";
import { recallDataset as dataset } from "@/lib/recall";

export const dynamic = "force-dynamic";

function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

function textResult(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] };
}

function createServer(request: Request): McpServer {
  const server = new McpServer({ name: "consulta-recall", version: "1.0.0" });

  server.registerTool(
    "check_recall",
    {
      title: "Consultar recall de veículo",
      description:
        "Consulta campanhas de recall (base pública do Procon-SP) por chassi/VIN, marca, modelo e ano. Retorna status (confirmed/possible/no_match_in_base/insufficient_input), nível e confiança por campanha, fonte e versão da base. Ausência de casamento NÃO significa ausência de recall.",
      inputSchema: {
        vin: z.string().optional().describe("Chassi/VIN com 17 caracteres"),
        brand: z.string().optional().describe("Marca do veículo (ex.: Volkswagen)"),
        model: z.string().optional().describe("Modelo do veículo (ex.: Gol, Hilux)"),
        modelYear: z.number().int().min(1950).max(2100).optional().describe("Ano de fabricação"),
      },
    },
    async ({ vin, brand, model, modelYear }) => {
      const gate = checkRecallRateLimit(`mcp-check:${clientIp(request)}`, 60);
      if (!gate.allowed) {
        return textResult({ error: "Limite de consultas por minuto atingido para este IP.", retryAfterSeconds: Math.ceil((gate.resetAt - Date.now()) / 1000) });
      }
      const result = checkRecall({ vin: normalizeVin(vin) || undefined, brand, model, modelYear });
      return textResult(result);
    },
  );

  server.registerTool(
    "recall_stats",
    {
      title: "Estatísticas da base de recall",
      description: "Totais da base importada do Procon-SP (campanhas, campanhas de veículos, por marca), fonte e versão da base.",
      inputSchema: {},
    },
    async () => textResult(recallStats()),
  );

  server.registerTool(
    "list_brands",
    {
      title: "Listar marcas com recall",
      description: "Marcas presentes na base de recall com quantidade de campanhas e de modelos. Útil para descobrir o que consultar.",
      inputSchema: {
        limit: z.number().int().min(1).max(200).optional().describe("Máximo de marcas (padrão: todas)"),
      },
    },
    async ({ limit }) => {
      const brands = groupCampaignsByBrand().map((brand) => ({
        slug: brand.slug,
        name: brand.name,
        campaigns: brand.campaigns.length,
        models: brand.models,
        url: `https://recall.consulta.dev.br/marcas/${brand.slug}`,
      }));
      return textResult({ total: brands.length, brands: limit ? brands.slice(0, limit) : brands });
    },
  );

  server.registerTool(
    "list_campaigns",
    {
      title: "Listar campanhas de recall",
      description: "Lista campanhas da base (Procon-SP) filtrando por marca e/ou modelo, paginada. Cada item traz id, marca, modelo, anos, afetados e data do AP quando disponíveis.",
      inputSchema: {
        brand: z.string().optional().describe("Filtrar por marca (ex.: Volkswagen)"),
        model: z.string().optional().describe("Filtrar por modelo (ex.: Gol)"),
        limit: z.number().int().min(1).max(100).optional().describe("Itens por página (padrão 20)"),
        offset: z.number().int().min(0).optional().describe("Deslocamento para paginação (padrão 0)"),
      },
    },
    async ({ brand, model, limit = 20, offset = 0 }) => {
      const needleBrand = brand ? normalizeModelText(brand) : "";
      const needleModel = model ? normalizeModelText(model) : "";
      const filtered = dataset.campaigns.filter((campaign) => {
        if (needleBrand && !normalizeModelText(campaign.brand).includes(needleBrand)) return false;
        if (needleModel && !normalizeModelText(campaign.model).includes(needleModel)) return false;
        return true;
      });
      const page = filtered.slice(offset, offset + limit).map((campaign) => ({
        id: campaign.id,
        brand: campaign.brand,
        model: campaign.model,
        yearsText: campaign.yearsText,
        affectedVehicles: campaign.affectedVehiclesText,
        announcementDate: campaign.announcementDate,
        sourceUrl: campaign.sourceUrl,
      }));
      return textResult({ total: filtered.length, limit, offset, campaigns: page, coverage: dataset.meta });
    },
  );

  return server;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id",
};

function withCors(response: Response): Response {
  for (const [name, value] of Object.entries(CORS_HEADERS)) response.headers.set(name, value);
  return response;
}

async function handle(request: Request): Promise<Response> {
  const server = createServer(request);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return withCors(await transport.handleRequest(request));
  } finally {
    await transport.close().catch(() => undefined);
    await server.close().catch(() => undefined);
  }
}

export async function POST(request: Request) {
  return handle(request);
}

export async function GET(request: Request) {
  return handle(request);
}

export async function DELETE(request: Request) {
  return handle(request);
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
