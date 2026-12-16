import { NextResponse } from "next/server";
import { createBookingRecord } from "@/server/bookingService";
import { syncBookingCreatedToSupabase } from "@/server/supabaseService";
import { bookingCreateSchema } from "@/lib/validation";
import type { BookingCreateResponse, ReservationFormState } from "@/types/reservation";

export async function POST(
  request: Request
): Promise<NextResponse<BookingCreateResponse>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const parsed = bookingCreateSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<keyof ReservationFormState, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof ReservationFormState;
      if (key && !fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return NextResponse.json(
      {
        ok: false,
        error:
          parsed.error.issues[0]?.message ?? "Please review your booking details.",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const { booking, bookingToken, offerSnapshot } = createBookingRecord(
      parsed.data
    );
    await syncBookingCreatedToSupabase(booking, offerSnapshot);
    return NextResponse.json(
      {
        ok: true,
        bookingId: booking.id,
        bookingReference: booking.booking_reference,
        bookingToken,
        bookingStatus: booking.booking_status,
        offerSnapshot,
        createdAt: booking.created_at,
      },
      {
        status: 201,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "TERMS_VERSION_MISMATCH") {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Offer terms have changed. Please review the updated commercial terms and confirm again.",
        },
        { status: 409 }
      );
    }
    console.error("[GTC] Failed to create booking:", err);
    return NextResponse.json(
      { ok: false, error: "Unable to create booking record right now." },
      { status: 500 }
    );
  }
}
