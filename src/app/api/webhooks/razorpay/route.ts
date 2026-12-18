import { createHash } from "node:crypto";
import { after, NextResponse } from "next/server";
import { getDb, withWriteTransaction } from "@/server/db";
import type { StoredBookingRow } from "@/server/bookingService";
import { syncBookingPaymentStateToSupabase } from "@/server/supabaseService";
import { verifyWebhookSignature } from "@/server/razorpayService";
import { testKeys } from "@/server/offer";
import { orderId as checkoutOrderId, paymentId as checkoutPaymentId, validSignature } from "@/server/razorpay";
import { db as checkoutDb } from "@/server/store";
import { processEvent } from "@/server/jobs";
import {
  reconcilePaymentAuthorized,
  reconcilePaymentCaptured,
  reconcilePaymentFailed,
  reconcilePaymentRefunded,
} from "@/server/reconciliationService";

interface WebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id: string;
        order_id: string;
        amount: number;
        currency: string;
        status: string;
        error_code?: string | null;
        error_description?: string | null;
      };
    };
    order?: {
      entity?: {
        id: string;
        amount: number;
        amount_paid: number;
        currency: string;
        status: string;
      };
    };
    refund?: {
      entity?: {
        id: string;
        payment_id: string;
      };
    };
  };
}

async function handleTestCheckoutWebhook(request: Request, rawBody: string) {
  const id = request.headers.get("x-razorpay-event-id");
  if (!id || id.length > 200) return new Response(null, { status: 400 });

  let event: {
    event?: string;
    payload?: {
      payment?: { entity?: { id?: string; order_id?: string } };
      order?: { entity?: { id?: string } };
      refund?: { entity?: { payment_id?: string } };
    };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response(null, { status: 400 });
  }

  const kind = event.event;
  if (!["payment.authorized", "payment.captured", "payment.failed", "order.paid", "refund.processed"].includes(kind ?? "")) {
    return new Response(null, { status: 204 });
  }
  const payload = event.payload;
  const order = checkoutOrderId.safeParse(payload?.payment?.entity?.order_id ?? payload?.order?.entity?.id);
  const payment = checkoutPaymentId.safeParse(payload?.payment?.entity?.id ?? payload?.refund?.entity?.payment_id);
  if (!order.success && !payment.success) return new Response(null, { status: 400 });

  const saved = checkoutDb().prepare(`INSERT INTO events(id,kind,order_id,payment_id,received)
    VALUES (?,?,?,?,?) ON CONFLICT(id) DO NOTHING`)
    .run(id, kind ?? "", order.data ?? null, payment.data ?? null, Date.now());
  if (saved.changes) {
    after(() => processEvent(id).catch(() => console.warn("[GTC] Webhook queued for retry.")));
  }
  return new Response(null, { status: 202 });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");

  if (!verifyWebhookSignature(rawBody, signature)) {
    const keys = testKeys();
    if (keys && validSignature(rawBody, signature, keys.webhook)) {
      return handleTestCheckoutWebhook(request, rawBody);
    }
    return NextResponse.json(
      { ok: false, error: "Invalid webhook signature." },
      { status: 401 }
    );
  }

  let eventId = request.headers.get("x-razorpay-event-id")?.trim() || "";
  if (!eventId) {
    eventId = `sha256:${createHash("sha256").update(rawBody, "utf8").digest("hex")}`;
  }

  let parsed: WebhookPayload;
  try {
    parsed = JSON.parse(rawBody) as WebhookPayload;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON webhook payload." },
      { status: 400 }
    );
  }

  const eventType = parsed.event ?? "unknown";
  const paymentEntity = parsed.payload?.payment?.entity;
  const orderEntity = parsed.payload?.order?.entity;
  const refundEntity = parsed.payload?.refund?.entity;

  const orderId = paymentEntity?.order_id || orderEntity?.id || null;
  const paymentId = paymentEntity?.id || refundEntity?.payment_id || null;
  const now = new Date().toISOString();

  // Deduplicate by gateway event identifier
  const alreadyProcessed = withWriteTransaction((db) => {
    const existing = db
      .prepare("SELECT processing_state FROM webhook_events WHERE id = ?")
      .get(eventId) as { processing_state: string } | undefined;

    if (
      existing &&
      (existing.processing_state === "PROCESSED" ||
        existing.processing_state === "IGNORED")
    ) {
      return true;
    }

    if (!existing) {
      db.prepare(
        `INSERT INTO webhook_events (
          id, event_type, razorpay_order_id, razorpay_payment_id,
          processing_state, received_at
        ) VALUES (?, ?, ?, ?, 'RECEIVED', ?)`
      ).run(eventId, eventType, orderId, paymentId, now);
    }
    return false;
  });

  if (alreadyProcessed) {
    return NextResponse.json({ ok: true, deduplicated: true }, { status: 200 });
  }

  try {
    const db = getDb();
    let booking: StoredBookingRow | undefined;

    if (orderId) {
      booking = db
        .prepare("SELECT * FROM bookings WHERE razorpay_order_id = ?")
        .get(orderId) as unknown as StoredBookingRow | undefined;
    }

    if (booking && paymentEntity && (paymentEntity.currency !== "INR" ||
        paymentEntity.amount !== booking.amount_due_paise || paymentEntity.order_id !== booking.razorpay_order_id)) {
      throw new Error("Payment does not match booking");
    }
    if (booking && orderEntity && (orderEntity.id !== booking.razorpay_order_id ||
        orderEntity.currency !== "INR" || orderEntity.amount !== booking.amount_due_paise)) {
      throw new Error("Order does not match booking");
    }
    if (eventType === "payment.captured" && paymentEntity && booking) {
      await reconcilePaymentCaptured({
        bookingId: booking.id,
        razorpayOrderId: paymentEntity.order_id,
        razorpayPaymentId: paymentEntity.id,
        amountPaise: paymentEntity.amount,
        currency: paymentEntity.currency,
        verifiedVia: "webhook",
      });
    } else if (
      eventType === "order.paid" &&
      orderEntity &&
      paymentEntity &&
      booking
    ) {
      await reconcilePaymentCaptured({
        bookingId: booking.id,
        razorpayOrderId: orderEntity.id,
        razorpayPaymentId: paymentEntity.id,
        amountPaise: paymentEntity.amount,
        currency: paymentEntity.currency,
        verifiedVia: "webhook",
      });
    } else if (eventType === "payment.authorized" && paymentEntity && booking) {
      const authorized = reconcilePaymentAuthorized({
        bookingId: booking.id,
        razorpayOrderId: paymentEntity.order_id,
        razorpayPaymentId: paymentEntity.id,
        amountPaise: paymentEntity.amount,
        verifiedVia: "webhook",
      });
      if (authorized.booking_status === "CAPTURE_PENDING") {
        await syncBookingPaymentStateToSupabase({ booking: authorized, razorpayPaymentId: paymentEntity.id });
      }
    } else if (eventType === "payment.failed" && orderId) {
      const failed = reconcilePaymentFailed({
        bookingId: booking?.id,
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentEntity?.id,
        amountPaise: paymentEntity?.amount,
        failureCode: paymentEntity?.error_code,
        failureDescription: paymentEntity?.error_description,
        verifiedVia: "webhook",
      });
      if (failed?.booking_status === "PAYMENT_FAILED") {
        await syncBookingPaymentStateToSupabase({ booking: failed, razorpayPaymentId: paymentEntity?.id });
      }
    } else if (
      (eventType === "refund.processed" || eventType === "payment.refunded") &&
      paymentId
    ) {
      reconcilePaymentRefunded({
        razorpayOrderId: orderId ?? undefined,
        razorpayPaymentId: paymentId,
      });
    }

    withWriteTransaction((d) => {
      d.prepare(
        `UPDATE webhook_events
         SET processing_state = ?, processed_at = ?
         WHERE id = ?`
      ).run(
        booking || paymentId ? "PROCESSED" : "IGNORED",
        new Date().toISOString(),
        eventId
      );
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Webhook processing error";
    withWriteTransaction((d) => {
      d.prepare(
        `UPDATE webhook_events
         SET processing_state = 'FAILED', error_message = ?, processed_at = ?
         WHERE id = ?`
      ).run(message, new Date().toISOString(), eventId);
    });
    console.error("[GTC] Webhook processing failed:", err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
