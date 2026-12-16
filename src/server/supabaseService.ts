import { createSupabaseBookingClient } from "@/lib/supabase/server";
import type { StoredBookingRow } from "@/server/bookingService";
import type { OfferSnapshot } from "@/types/reservation";

export interface SupabaseSyncResult {
  synced: boolean;
  reason?: string;
}

/**
 * Persists a newly submitted pre-booking into `public.gtc_bookings` in Supabase
 * immediately when the customer completes their details, without blocking or
 * replacing the authoritative local SQLite record if Supabase SQL setup is pending.
 */
export async function syncBookingCreatedToSupabase(
  booking: StoredBookingRow,
  offerSnapshot: OfferSnapshot
): Promise<SupabaseSyncResult> {
  const supa = createSupabaseBookingClient();
  if (!supa) {
    return { synced: false, reason: "Supabase environment variables not configured." };
  }

  try {
    const { error } = await supa.client.from("gtc_bookings").insert({
      id: booking.id,
      booking_reference: booking.booking_reference,
      first_name: booking.first_name,
      age_bracket: booking.age_bracket,
      city: booking.city,
      email: booking.email,
      phone: booking.phone,
      address_line1: booking.address_line1,
      address_state: booking.address_state,
      postal_code: booking.postal_code,
      privacy_consent: booking.privacy_consent === 1,
      privacy_notice_version: booking.privacy_notice_version,
      marketing_consent: booking.marketing_consent === 1,
      terms_accepted: booking.terms_accepted === 1,
      terms_version: booking.terms_version,
      payment_mode: booking.payment_mode,
      booking_status: booking.booking_status,
      amount_due_paise: booking.amount_due_paise,
      amount_paid_paise: booking.amount_paid_paise,
      currency: "INR",
      razorpay_order_id: booking.razorpay_order_id,
      offer_snapshot: offerSnapshot,
      created_at: booking.created_at,
      updated_at: booking.updated_at,
    });

    if (error) {
      console.warn("[GTC] Supabase initial booking sync skipped:", error.message);
      return { synced: false, reason: error.message };
    }

    return { synced: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Supabase insert failed";
    console.warn("[GTC] Supabase initial booking sync error:", msg);
    return { synced: false, reason: msg };
  }
}

/**
 * Updates booking payment state (`PAYMENT_PENDING`, `CAPTURE_PENDING`, `CONFIRMED`,
 * `PAYMENT_FAILED`, `REFUNDED`) in Supabase when `SUPABASE_SERVICE_ROLE_KEY` is configured.
 */
export async function syncBookingPaymentStateToSupabase(params: {
  booking: StoredBookingRow;
  razorpayPaymentId?: string | null;
  documentNumber?: string | null;
  notificationStatus?: string | null;
}): Promise<SupabaseSyncResult> {
  const supa = createSupabaseBookingClient();
  if (!supa) {
    return { synced: false, reason: "Supabase not configured." };
  }
  if (!supa.hasServiceRole) {
    console.info(
      "[GTC] Add SUPABASE_SERVICE_ROLE_KEY in .env.local to mirror post-payment status updates to Supabase."
    );
    return { synced: false, reason: "SUPABASE_SERVICE_ROLE_KEY not configured." };
  }

  try {
    const { error } = await supa.client
      .from("gtc_bookings")
      .update({
        booking_status: params.booking.booking_status,
        amount_paid_paise: params.booking.amount_paid_paise,
        razorpay_order_id: params.booking.razorpay_order_id,
        razorpay_payment_id: params.razorpayPaymentId ?? null,
        document_number: params.documentNumber ?? null,
        notification_status: params.notificationStatus ?? null,
        confirmed_at: params.booking.confirmed_at,
        updated_at: params.booking.updated_at,
      })
      .eq("id", params.booking.id);

    if (error) {
      console.warn("[GTC] Supabase status update failed:", error.message);
      return { synced: false, reason: error.message };
    }
    return { synced: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Supabase status update error";
    console.warn("[GTC] Supabase status update error:", msg);
    return { synced: false, reason: msg };
  }
}
