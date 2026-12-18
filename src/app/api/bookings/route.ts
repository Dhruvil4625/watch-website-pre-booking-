import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizeBookingAccess, checkReviewedOffer, createBookingRecord, extractTokenFromRequest, parseOfferSnapshot, type StoredBookingRow } from "@/server/bookingService";
import { withWriteTransaction } from "@/server/db";
import { syncBookingCreatedToSupabase } from "@/server/supabaseService";
import { bookingCreateSchema } from "@/lib/validation";
import { checkExistingOrder } from "@/server/razorpayService";
import type { BookingCreateResponse } from "@/types/reservation";

const updateSchema = bookingCreateSchema.extend({ bookingId: z.uuid(), revision: z.string().min(1) });

function failure(code: string, error: string, status = 409) {
  return NextResponse.json({ ok: false, code, error }, { status });
}

async function save(request: Request, update: boolean): Promise<NextResponse<BookingCreateResponse>> {
  const body = await request.json().catch(() => null);
  const parsed = (update ? updateSchema : bookingCreateSchema).safeParse(body);
  if (!parsed.success) {
    const fieldErrors = Object.fromEntries(parsed.error.issues.map(i => [String(i.path[0]), i.message]));
    return NextResponse.json({ ok: false, error: "Check your details and review the offer again.", fieldErrors }, { status: 400 });
  }

  try {
    const input = parsed.data;
    const offerSnapshot = checkReviewedOffer(input);
    let booking: StoredBookingRow;
    let bookingToken: string;
    if (update) {
      const { bookingId, revision } = updateSchema.parse(input);
      const token = extractTokenFromRequest(request);
      const prior = authorizeBookingAccess(bookingId, token);
      if (!prior || !token) return failure("UNAUTHORIZED", "Please restart your booking.", 401);
      if (prior.updated_at !== revision) throw new Error("STATUS_CHANGED");
      if (prior.razorpay_order_id) {
        // Never attach new pricing to a Razorpay order created under older terms.
        if (parseOfferSnapshot(prior).version !== offerSnapshot.version) throw new Error("ORDER_CHANGED");
        await checkExistingOrder(prior);
      }
      bookingToken = token;
      booking = withWriteTransaction(db => {
        const row = db.prepare(`UPDATE bookings SET first_name=?,age_bracket=?,city=?,email=?,phone=?,
          address_line1=?,address_state=?,postal_code=?,marketing_consent=?,privacy_notice_version=?,
          terms_version=?,offer_snapshot_json=?,amount_due_paise=?,payment_mode=?,updated_at=?
          WHERE id=? AND updated_at=? AND amount_paid_paise=0
          AND booking_status IN ('DRAFT_SAVED','PAYMENT_FAILED','PAYMENT_PENDING') RETURNING *`)
          .get(input.firstName, input.ageBracket, input.city, input.email, input.phone,
            input.addressLine1, input.state, input.postalCode, Number(input.marketingConsent),
            offerSnapshot.privacyNoticeVersion, offerSnapshot.termsVersion, JSON.stringify(offerSnapshot),
            offerSnapshot.amountDueNowPaise, offerSnapshot.paymentMode, new Date().toISOString(), bookingId, revision);
        if (!row) throw new Error("STATUS_CHANGED");
        return row as unknown as StoredBookingRow;
      });
    } else {
      ({ booking, bookingToken } = createBookingRecord(input));
    }
    await syncBookingCreatedToSupabase(booking, offerSnapshot, update);
    return NextResponse.json({
      ok: true, bookingId: booking.id, bookingReference: booking.booking_reference, bookingToken,
      bookingStatus: booking.booking_status, offerSnapshot, createdAt: booking.created_at, revision: booking.updated_at,
    }, { status: update ? 200 : 201, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "OFFER_CHANGED") return failure(code, "The offer changed. Review the new terms before continuing.");
    if (code === "CHECKOUT_UNAVAILABLE") return failure(code, "Pre-booking is currently unavailable.", 503);
    if (code === "ORDER_CHANGED") return failure(code, "This order belongs to an earlier offer. Check its status before starting over.");
    if (code === "STATUS_CHANGED") return failure(code, "Check your payment status before editing this booking.");
    return failure("SAVE_FAILED", "We couldn't save your details. Try again shortly.", 503);
  }
}

export function POST(request: Request) { return save(request, false); }
export function PATCH(request: Request) { return save(request, true); }
