import { timingSafeEqual } from "node:crypto";
import { runMaintenance } from "@/server/jobs";
import { digest } from "@/server/store";

export async function POST(request: Request) {
  const token = process.env.GTC_MAINTENANCE_TOKEN;
  if (!token || token.length < 32 || !timingSafeEqual(
    Buffer.from(digest(request.headers.get("authorization") || "")),
    Buffer.from(digest("Bearer " + token)),
  )) return new Response(null, { status: 403 });
  return Response.json(await runMaintenance(), { headers: { "Cache-Control": "no-store" } });
}
