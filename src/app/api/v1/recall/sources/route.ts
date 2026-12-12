import { NextResponse } from "next/server";
import { RECALL_SOURCES } from "@/lib/recall-sources";
import { recallStats } from "@/lib/recall";

export const dynamic = "force-dynamic";

/** Pacotão geral: todas as fontes (base nacional + montadoras) com atribuição. */
export async function GET() {
  const stats = recallStats();
  return NextResponse.json(
    {
      success: true,
      data: {
        coverage: {
          source: stats.source,
          sourceUrl: stats.sourceUrl,
          baseVersion: stats.baseVersion,
          importedAt: stats.importedAt,
          vehicleCampaigns: stats.vehicleCampaigns,
          totalCampaignsInSource: stats.totalCampaigns,
          disclaimer: stats.disclaimer,
        },
        sources: RECALL_SOURCES,
        connectionTester: "npm run recall:test-connections (scripts/test-recall-connections.ts)",
      },
    },
    { headers: { "Cache-Control": "public, max-age=3600, s-maxage=3600", "Access-Control-Allow-Origin": "*" } },
  );
}
