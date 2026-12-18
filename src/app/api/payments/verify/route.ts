import { NextResponse } from "next/server";
import {
  authorizeBookingAccess,
  extractTokenFromRequest,
} from "@/server/bookingService";
import {
  fetchGatewayOrder,
  fetchGatewayPayment,
  verifyCheckoutSignature,
} from "@/server/razorpayService";
import {
  reconcilePaymentAuthorized,
  reconcilePaymentCaptured,
  reconcilePaymentFailed,
} from "@/server/reconciliationService";
import { syncBookingPaymentStateToSupabase } from "@/server/supabaseService";
import { submitToGoogleSheets } from "@/lib/google-sheets";
import type { VerifyPaymentResponse } from "@/types/reservation";

export async function POST(
  request: Request
): Promise<NextResponse<VerifyPaymentResponse>> {
  let body: {
    bookingId?: string;
    bookingToken?: string;
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    razorpaySignature?: string;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid verification payload." },
      { status: 400 }
    );
  }

  if (!body || Object.values(body).some(value => typeof value !== "string")) {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }
  const token = extractTokenFromRequest(request, body.bookingToken);
  const booking = authorizeBookingAccess(body.bookingId?.trim() || "", token);
  if (!booking) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized or missing booking session." },
      { status: 401 }
    );
  }

  const serverOrderId = booking.razorpay_order_id;
  if (!serverOrderId) {
    return NextResponse.json(
      { ok: false, error: "No payment order is linked to this booking." },
      { status: 400 }
    );
  }

  const razorpayPaymentId = body.razorpayPaymentId?.trim() || "";
  const razorpayOrderId = body.razorpayOrderId?.trim() || "";
  const razorpaySignature = body.razorpaySignature?.trim() || "";

  if (!razorpayPaymentId || !razorpayOrderId || !razorpaySignature) {
    return NextResponse.json(
      { ok: false, error: "Incomplete payment verification parameters." },
      { status: 400 }
    );
  }

  if (razorpayOrderId !== serverOrderId) {
    return NextResponse.json(
      { ok: false, error: "Payment order mismatch detected." },
      { status: 400 }
    );
  }

  // 1. Verify HMAC-SHA256 signature strictly against the SERVER-STORED order ID.
  const sigValid = verifyCheckoutSignature({
    serverOrderId,
    razorpayPaymentId,
    razorpaySignature,
  });

  if (!sigValid) {
    return NextResponse.json(
      { ok: false, error: "Payment signature verification failed." },
      { status: 400 }
    );
  }

  // 2. Fetch authoritative payment & order status from Razorpay API.
  try {
    const [payment, order] = await Promise.all([
      fetchGatewayPayment(razorpayPaymentId),
      fetchGatewayOrder(serverOrderId),
    ]);

    if (
      payment.id !== razorpayPaymentId || order.id !== serverOrderId ||
      order.amount !== booking.amount_due_paise || order.currency !== "INR" ||
      payment.order_id !== serverOrderId ||
      payment.currency !== "INR" ||
      payment.amount !== booking.amount_due_paise
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: "Gateway payment amount, currency, or order reference mismatch.",
        },
        { status: 400 }
      );
    }

    const isCaptured =
      payment.status === "captured" &&
      order.status === "paid" &&
      order.amount_paid === booking.amount_due_paise;

    if (isCaptured) {
      const reconciled = await reconcilePaymentCaptured({
        bookingId: booking.id,
        razorpayOrderId: serverOrderId,
        razorpayPaymentId,
        amountPaise: payment.amount,
        currency: payment.currency,
        verifiedVia: "checkout_callback",
      });

      // Non-authoritative restricted Sheets sync (never affects confirmation)
      if (process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim()) {
        submitToGoogleSheets({
          firstName: reconciled.booking.first_name,
          isAdult: true,
          email: reconciled.booking.email,
          phone: reconciled.booking.phone,
          city: reconciled.booking.city,
          privacyConsent: true,
          marketingConsent: reconciled.booking.marketing_consent === 1,
          reservationId: reconciled.booking.booking_reference,
          createdAt: reconciled.booking.created_at,
        }).catch((err) =>
          console.warn("[GTC] Non-blocking Sheets export failed:", err)
        );
      }

      return NextResponse.json(
        {
          ok: true,
          status: reconciled.booking.booking_status,
          bookingId: reconciled.booking.id,
          bookingReference: reconciled.booking.booking_reference,
          amountPaidPaise: reconciled.booking.amount_paid_paise,
          razorpayPaymentId,
          paymentMode: reconciled.booking.payment_mode,
          documentNumber: reconciled.document.document_number,
          documentReady: true,
          notificationStatus: reconciled.notification.status,
          confirmedAt: reconciled.booking.confirmed_at ?? undefined,
        },
        {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    if (payment.status !== "failed") {
      const pending = reconcilePaymentAuthorized({
        bookingId: booking.id,
        razorpayOrderId: serverOrderId,
        razorpayPaymentId,
        amountPaise: payment.amount,
        verifiedVia: "checkout_callback",
      });
      await syncBookingPaymentStateToSupabase({ booking: pending, razorpayPaymentId });
      return NextResponse.json(
        {
          ok: true,
          status: pending.booking_status,
          bookingId: pending.id,
          bookingReference: pending.booking_reference,
          message:
            "Payment authorization received; capture confirmation is still pending. Please wait before attempting another payment.",
        },
        {
          status: 202,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    const failed = reconcilePaymentFailed({
      bookingId: booking.id,
      razorpayOrderId: serverOrderId,
      razorpayPaymentId,
      amountPaise: payment.amount,
      failureCode: payment.error_code,
      failureDescription: payment.error_description,
      verifiedVia: "checkout_callback",
    });

    if (failed?.booking_status === "PAYMENT_FAILED") {
      await syncBookingPaymentStateToSupabase({ booking: failed, razorpayPaymentId });
    }
    return NextResponse.json(
      {
        ok: false,
        status: "PAYMENT_FAILED",
        error:
          payment.error_description ||
          "Payment was not captured. You can safely retry from your saved review.",
      },
      { status: 402 }
    );
  } catch (err) {
    console.error("[GTC] Payment verification gateway check failed:", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          "Unable to confirm gateway capture status right now. Your booking is saved — check status before retrying.",
      },
      { status: 502 }
    );
  }
}
