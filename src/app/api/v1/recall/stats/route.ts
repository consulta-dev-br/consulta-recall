import { NextResponse } from "next/server";
import { recallStats } from "@/lib/recall";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    { success: true, data: recallStats() },
    { headers: { "Cache-Control": "public, max-age=3600, s-maxage=3600", "Access-Control-Allow-Origin": "*" } },
  );
}
