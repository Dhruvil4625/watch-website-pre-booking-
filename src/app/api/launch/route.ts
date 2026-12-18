import { z } from "zod";
import { emailSchema } from "@/lib/validation";
import { getServerOfferSnapshot } from "@/server/pricingService";
import { getDb } from "@/server/db";

const signup = z.strictObject({
  email: emailSchema, adult: z.literal(true), consent: z.literal(true),
});

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ ok: false }, { status: 415 });
  }
  const parsed = signup.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false }, { status: 400 });
  try {
    getDb().prepare(`INSERT INTO launch_notifications (email, privacy_version, requested_at)
      VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING`)
      .run(parsed.data.email, getServerOfferSnapshot().privacyNoticeVersion, new Date().toISOString());
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
