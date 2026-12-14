import { NextResponse } from "next/server";
import {
  authorizeBookingAccess,
  extractTokenFromRequest,
  parseOfferSnapshot,
} from "@/server/bookingService";
import { withWriteTransaction } from "@/server/db";
import { getServerOfferSnapshot } from "@/server/pricingService";
import {
  createGatewayOrder,
  getRazorpayCredentials,
  validateModeMatchesKey,
} from "@/server/razorpayService";
import type { CreateOrderResponse } from "@/types/reservation";

export async function POST(
  request: Request
): Promise<NextResponse<CreateOrderResponse>> {
  let body: { bookingId?: string; bookingToken?: string };
  try {
    body = (await request.json()) as {
      bookingId?: string;
      bookingToken?: string;
    };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const bookingId = body.bookingId?.trim() || "";
  const token = extractTokenFromRequest(request, body.bookingToken);
  const booking = authorizeBookingAccess(bookingId, token);
  if (!booking) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized or missing booking session." },
      { status: 401 }
    );
  }

  if (booking.booking_status === "CONFIRMED") {
    return NextResponse.json(
      {
        ok: false,
        code: "ALREADY_CONFIRMED",
        error: "This booking has already been paid and confirmed.",
      },
      { status: 409 }
    );
  }
  if (booking.booking_status === "REFUNDED") {
    return NextResponse.json(
      {
        ok: false,
        code: "BOOKING_REFUNDED",
        error: "This booking has been refunded and cannot accept another payment.",
      },
      { status: 409 }
    );
  }

  const currentOffer = getServerOfferSnapshot();
  const bookingOffer = parseOfferSnapshot(booking);
  if (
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
  if (!creds.isConfigured) {
    return NextResponse.json(
      {
        ok: false,
        code: "RAZORPAY_TEST_KEYS_MISSING",
        error:
          "Booking details are safely saved, but Razorpay Test API credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server yet.",
      },
      { status: 503 }
    );
  }

  const modeCheck = validateModeMatchesKey(booking.payment_mode, creds.keyId);
  if (!modeCheck.ok) {
    return NextResponse.json(
      {
        ok: false,
        code: "RAZORPAY_MODE_MISMATCH",
        error: modeCheck.error,
      },
      { status: 503 }
    );
  }

  try {
    let orderId = booking.razorpay_order_id;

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
      orderId = gatewayOrder.id;

      withWriteTransaction((db) => {
        const latest = db
          .prepare("SELECT razorpay_order_id, booking_status FROM bookings WHERE id = ?")
          .get(booking.id) as
          | { razorpay_order_id: string | null; booking_status: string }
          | undefined;

        if (!latest) throw new Error("BOOKING_NOT_FOUND");
        if (latest.razorpay_order_id) {
          orderId = latest.razorpay_order_id;
          return;
        }
        db.prepare(
          `UPDATE bookings
           SET razorpay_order_id = ?,
               booking_status = CASE
                 WHEN booking_status IN ('DRAFT_SAVED', 'PAYMENT_FAILED') THEN 'PAYMENT_PENDING'
                 ELSE booking_status
               END,
               updated_at = ?
           WHERE id = ?`
        ).run(orderId, new Date().toISOString(), booking.id);
      });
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
    console.error("[GTC] Failed to create Razorpay order:", err);
    return NextResponse.json(
      {
        ok: false,
        error: "Could not initialize payment order. Please try again cleanly.",
      },
      { status: 502 }
    );
  }
}
