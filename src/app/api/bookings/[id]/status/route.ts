import { NextResponse } from "next/server";
import {
  authorizeBookingAccess,
  extractTokenFromRequest,
  getBookingDetailedStatus,
} from "@/server/bookingService";
import { inspectOrder } from "@/server/razorpayService";
import { reconcilePaymentCaptured } from "@/server/reconciliationService";
import type { BookingStatusResponse } from "@/types/reservation";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse<BookingStatusResponse>> {
  const { id } = await context.params;
  const token = extractTokenFromRequest(request);
  let booking = authorizeBookingAccess(id, token);

  if (!booking) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized or invalid booking reference." },
      { status: 401 }
    );
  }

  let canRetry = !booking.razorpay_order_id;
  if (booking.razorpay_order_id && !["CONFIRMED", "REFUNDED"].includes(booking.booking_status)) {
    try {
      const result = await inspectOrder(booking);
      canRetry = result.canRetry && booking.booking_status !== "CAPTURE_PENDING";
      if (result.paid) {
        const reconciled = await reconcilePaymentCaptured({
          bookingId: booking.id, razorpayOrderId: booking.razorpay_order_id,
          razorpayPaymentId: result.paid.id, amountPaise: result.paid.amount,
          currency: "INR", verifiedVia: "reconcile",
        });
        booking = reconciled.booking;
      }
    } catch {
      // Unknown payment outcomes must not re-enable checkout.
      canRetry = false;
    }
  }

  const detailed = getBookingDetailedStatus(booking);

  return NextResponse.json(
    {
      ok: true,
      bookingId: booking.id,
      bookingReference: booking.booking_reference,
      bookingStatus: booking.booking_status,
      revision: booking.updated_at,
      canRetry,
      hasOrder: Boolean(booking.razorpay_order_id),
      details: {
        firstName: booking.first_name, ageBracket: "18+", city: booking.city,
        email: booking.email, phone: booking.phone, addressLine1: booking.address_line1,
        state: booking.address_state, postalCode: booking.postal_code,
        marketingConsent: booking.marketing_consent === 1,
      },
      firstName: booking.first_name,
      city: booking.city,
      email: booking.email,
      phone: booking.phone,
      paymentMode: booking.payment_mode,
      amountDuePaise: booking.amount_due_paise,
      amountPaidPaise: booking.amount_paid_paise,
      razorpayPaymentId: detailed.latestPayment?.razorpay_payment_id ?? undefined,
      offerSnapshot: detailed.offerSnapshot,
      documentNumber: detailed.document?.document_number ?? null,
      documentType: detailed.document?.document_type ?? null,
      documentReady: Boolean(detailed.document),
      notificationStatus: detailed.notificationStatus,
      confirmedAt: booking.confirmed_at,
      createdAt: booking.created_at,
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
