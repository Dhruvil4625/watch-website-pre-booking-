import { NextResponse } from "next/server";
import {
  authorizeBookingAccess,
  extractTokenFromRequest,
  getBookingDetailedStatus,
} from "@/server/bookingService";
import {
  fetchGatewayOrder,
  getRazorpayCredentials,
} from "@/server/razorpayService";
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

  // Opportunistic server reconciliation if callback was lost & gateway shows paid
  if (
    (booking.booking_status === "PAYMENT_PENDING" ||
      booking.booking_status === "CAPTURE_PENDING") &&
    booking.razorpay_order_id &&
    getRazorpayCredentials().isConfigured
  ) {
    try {
      const order = await fetchGatewayOrder(booking.razorpay_order_id);
      if (order.status === "paid" && order.amount_paid >= booking.amount_due_paise) {
        const detailedBefore = getBookingDetailedStatus(booking);
        if (detailedBefore.latestPayment?.razorpay_payment_id) {
          const reconciled = await reconcilePaymentCaptured({
            bookingId: booking.id,
            razorpayOrderId: booking.razorpay_order_id,
            razorpayPaymentId: detailedBefore.latestPayment.razorpay_payment_id,
            amountPaise: booking.amount_due_paise,
            currency: "INR",
            verifiedVia: "reconcile",
          });
          booking = reconciled.booking;
        }
      }
    } catch {
      // Keep current persisted state cleanly if gateway is unreachable.
    }
  }

  const detailed = getBookingDetailedStatus(booking);

  return NextResponse.json(
    {
      ok: true,
      bookingId: booking.id,
      bookingReference: booking.booking_reference,
      bookingStatus: booking.booking_status,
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
