import { NextResponse } from "next/server";
import {
  authorizeBookingAccess,
  extractTokenFromRequest,
  parseOfferSnapshot,
} from "@/server/bookingService";
import { syncBookingPaymentStateToSupabase } from "@/server/supabaseService";
import { withWriteTransaction } from "@/server/db";
import { getServerOfferSnapshot } from "@/server/pricingService";
import {
  checkExistingOrder,
  createGatewayOrder,
  getRazorpayCredentials,
  validateModeMatchesKey,
} from "@/server/razorpayService";
import type { CreateOrderResponse } from "@/types/reservation";

const ordering = new Set<string>();

export async function POST(
  request: Request
): Promise<NextResponse<CreateOrderResponse>> {
  const body = await request.json().catch(() => null);
  if (typeof body?.bookingId !== "string" || (body.bookingToken && typeof body.bookingToken !== "string")) {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }
  const bookingId = body.bookingId.trim();
  const token = extractTokenFromRequest(request, body.bookingToken);
  const booking = authorizeBookingAccess(bookingId, token);
  if (!booking) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized or missing booking session." },
      { status: 401 }
    );
  }

  const changed = () => NextResponse.json({
    ok: false, code: "STATUS_CHANGED", error: "Please check your booking status before trying again.",
  }, { status: 409 });
  if (booking.updated_at !== body.revision || ordering.has(booking.id) || booking.amount_paid_paise ||
      !["DRAFT_SAVED", "PAYMENT_PENDING", "PAYMENT_FAILED"].includes(booking.booking_status)) {
    return changed();
  }

  const currentOffer = getServerOfferSnapshot();
  const bookingOffer = parseOfferSnapshot(booking);
  if (
    !currentOffer.checkoutEnabled ||
    currentOffer.version !== bookingOffer.version ||
    currentOffer.version !== body.offerVersion ||
    currentOffer.paymentMode !== booking.payment_mode ||
    currentOffer.amountDueNowPaise !== booking.amount_due_paise ||
    currentOffer.termsVersion !== bookingOffer.termsVersion
  ) {
    return NextResponse.json(
      {
        ok: false,
        code: "OFFER_CHANGED",
        error:
          "Offer amount or terms changed before checkout. Please review the latest summary and re-confirm.",
      },
      { status: 409 }
    );
  }

  const creds = getRazorpayCredentials();
  if (!creds.isConfigured || !validateModeMatchesKey(booking.payment_mode, creds.keyId).ok) {
    return NextResponse.json({ ok: false, error: "Payment is temporarily unavailable." }, { status: 503 });
  }

  ordering.add(booking.id);
  try {
    let orderId = booking.razorpay_order_id;
    if (orderId) {
      await checkExistingOrder(booking);
      if (authorizeBookingAccess(bookingId, token)?.updated_at !== body.revision) return changed();
    }

    if (!orderId) {
      const gatewayOrder = await createGatewayOrder({
        amountPaise: booking.amount_due_paise,
        currency: "INR",
        receipt: booking.booking_reference,
        notes: {
          booking_id: booking.id,
          booking_reference: booking.booking_reference,
          payment_mode: booking.payment_mode,
        },
      });
      if (!gatewayOrder.id || gatewayOrder.currency !== "INR" || gatewayOrder.amount !== booking.amount_due_paise) {
        throw new Error("ORDER_MISMATCH");
      }
      orderId = gatewayOrder.id;
      const saved = withWriteTransaction(db => db.prepare(
        `UPDATE bookings SET razorpay_order_id=?, booking_status='PAYMENT_PENDING', updated_at=?
         WHERE id=? AND updated_at=? AND razorpay_order_id IS NULL AND amount_paid_paise=0`
      ).run(gatewayOrder.id, new Date().toISOString(), booking.id, body.revision));
      if (!saved.changes) return changed();
      const pending = authorizeBookingAccess(bookingId, token);
      if (!pending || pending.booking_status !== "PAYMENT_PENDING") return changed();
      await syncBookingPaymentStateToSupabase({ booking: pending });
    }

    return NextResponse.json(
      {
        ok: true,
        keyId: creds.keyId,
        orderId,
        amountPaise: booking.amount_due_paise,
        currency: "INR",
        bookingId: booking.id,
        bookingReference: booking.booking_reference,
        paymentMode: booking.payment_mode,
        isTestSampleAmount: bookingOffer.isTestSampleAmount,
        prefill: {
          name: booking.first_name,
          email: booking.email,
          contact: booking.phone,
        },
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "STATUS_CHANGED") return changed();
    return NextResponse.json(
      {
        ok: false,
        error: "Could not initialize payment order. Please try again shortly.",
      },
      { status: 502 }
    );
  } finally {
    ordering.delete(booking.id);
  }
}
