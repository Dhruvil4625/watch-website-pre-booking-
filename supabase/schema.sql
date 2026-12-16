-- ============================================================================
-- GTC (Gujarat Time Watch Company) — Supabase PostgreSQL Schema
-- Paste and run this entire script inside:
-- Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1. Primary Pre-Bookings Table (stores every detail the customer fills)
CREATE TABLE IF NOT EXISTS public.gtc_bookings (
  id uuid PRIMARY KEY,
  booking_reference text NOT NULL UNIQUE,
  first_name text NOT NULL,
  age_bracket text NOT NULL,
  city text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  address_line1 text NOT NULL,
  address_state text NOT NULL,
  postal_code text NOT NULL,
  privacy_consent boolean NOT NULL DEFAULT false,
  privacy_notice_version text NOT NULL DEFAULT 'v1.0-pending',
  marketing_consent boolean NOT NULL DEFAULT false,
  terms_accepted boolean NOT NULL DEFAULT false,
  terms_version text NOT NULL DEFAULT 'v1.0-pending',
  payment_mode text NOT NULL CHECK (payment_mode IN ('test', 'live')),
  booking_status text NOT NULL DEFAULT 'DRAFT_SAVED' CHECK (
    booking_status IN (
      'DRAFT_SAVED',
      'PAYMENT_PENDING',
      'CAPTURE_PENDING',
      'CONFIRMED',
      'PAYMENT_FAILED',
      'REFUNDED'
    )
  ),
  amount_due_paise bigint NOT NULL,
  amount_paid_paise bigint NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'INR',
  razorpay_order_id text UNIQUE,
  razorpay_payment_id text,
  document_number text,
  notification_status text,
  offer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_gtc_bookings_reference
  ON public.gtc_bookings (booking_reference);
CREATE INDEX IF NOT EXISTS idx_gtc_bookings_email
  ON public.gtc_bookings (email);
CREATE INDEX IF NOT EXISTS idx_gtc_bookings_status
  ON public.gtc_bookings (booking_status);
CREATE INDEX IF NOT EXISTS idx_gtc_bookings_created_at
  ON public.gtc_bookings (created_at DESC);

-- 2. Payment Attempts Table (tracks orders, authorizations, captures, refunds)
CREATE TABLE IF NOT EXISTS public.gtc_payment_attempts (
  id uuid PRIMARY KEY,
  booking_id uuid NOT NULL REFERENCES public.gtc_bookings(id) ON DELETE CASCADE,
  razorpay_order_id text NOT NULL,
  razorpay_payment_id text UNIQUE,
  amount_paise bigint NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL CHECK (
    status IN ('ORDER_CREATED', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUNDED')
  ),
  failure_code text,
  failure_description text,
  verified_via text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  captured_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_gtc_payment_attempts_booking
  ON public.gtc_payment_attempts (booking_id);

-- 3. Automatic updated_at Trigger
CREATE OR REPLACE FUNCTION public.gtc_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_gtc_bookings_updated_at ON public.gtc_bookings;
CREATE TRIGGER trg_gtc_bookings_updated_at
  BEFORE UPDATE ON public.gtc_bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.gtc_touch_updated_at();

DROP TRIGGER IF EXISTS trg_gtc_payment_attempts_updated_at ON public.gtc_payment_attempts;
CREATE TRIGGER trg_gtc_payment_attempts_updated_at
  BEFORE UPDATE ON public.gtc_payment_attempts
  FOR EACH ROW
  EXECUTE FUNCTION public.gtc_touch_updated_at();

-- 4. Row Level Security (RLS)
-- Protects all customer PII: public clients can NEVER read, update, or delete rows.
ALTER TABLE public.gtc_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gtc_payment_attempts ENABLE ROW LEVEL SECURITY;

-- Allow initial pre-booking detail insertion only (forced DRAFT_SAVED, 0 paid)
-- when calling from Next.js server without SUPABASE_SERVICE_ROLE_KEY yet.
-- Once SUPABASE_SERVICE_ROLE_KEY is configured in .env.local, the server
-- bypasses RLS securely for both initial inserts and post-payment confirmations.
DROP POLICY IF EXISTS gtc_allow_initial_booking_insert ON public.gtc_bookings;
CREATE POLICY gtc_allow_initial_booking_insert
  ON public.gtc_bookings
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    booking_status = 'DRAFT_SAVED'
    AND amount_paid_paise = 0
    AND privacy_consent = true
    AND terms_accepted = true
  );
