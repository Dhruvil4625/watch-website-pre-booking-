import { after } from "next/server";
import { testKeys } from "@/server/offer";
import { orderId, paymentId, validSignature } from "@/server/razorpay";
import { db } from "@/server/store";
import { processEvent } from "@/server/jobs";

export async function POST(request: Request) {
  const keys = testKeys();
  if (!keys) return new Response(null, { status: 503 });
  const raw = new Uint8Array(await request.arrayBuffer());
  if (!validSignature(raw, request.headers.get("x-razorpay-signature"), keys.webhook)) {
    return new Response(null, { status: 401 });
  }
  const id = request.headers.get("x-razorpay-event-id");
  if (!id || id.length > 200) return new Response(null, { status: 400 });
  let event;
  try {
    event = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return new Response(null, { status: 400 });
  }
  const kind = event?.event;
  if (!["payment.authorized", "payment.captured", "payment.failed", "order.paid", "refund.processed"].includes(kind)) {
    return new Response(null, { status: 204 });
  }
  const payload = event.payload;
  const order = orderId.safeParse(payload?.payment?.entity?.order_id ?? payload?.order?.entity?.id);
  const payment = paymentId.safeParse(payload?.payment?.entity?.id ?? payload?.refund?.entity?.payment_id);
  if (!order.success && !payment.success) return new Response(null, { status: 400 });

  // Persist minimal identifiers before acknowledging. Never store raw gateway payloads.
  const saved = db().prepare(`INSERT INTO events(id,kind,order_id,payment_id,received)
    VALUES (?,?,?,?,?) ON CONFLICT(id) DO NOTHING`)
    .run(id, kind, order.data ?? null, payment.data ?? null, Date.now());
  if (saved.changes) after(() => processEvent(id).catch(() => console.warn("[GTC] Webhook queued for retry.")));
  return new Response(null, { status: 202 });
}
