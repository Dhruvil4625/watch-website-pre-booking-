import { connection, NextResponse } from "next/server";
import { getServerOfferSnapshot } from "@/server/pricingService";

export async function GET() {
  await connection();
  const offer = getServerOfferSnapshot();
  return NextResponse.json(
    { ok: true, offer },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
