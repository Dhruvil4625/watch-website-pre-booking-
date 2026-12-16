"use client";

import { Check, Copy, FileDown, RotateCcw } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { GTC_CONFIG } from "@/config/gtc";
import { GTC_EASE } from "@/lib/motion";
import { formatInrFromPaise } from "@/lib/validation";
import type { ReservationFormState } from "@/types/reservation";

interface SubmissionSuccessProps {
  reservation: ReservationFormState;
  reducedMotion: boolean;
  onReset: () => void;
}

export function SubmissionSuccess({
  reservation,
  reducedMotion,
  onReset,
}: SubmissionSuccessProps) {
  const [copied, setCopied] = useState(false);

  const isTestMode = reservation.paymentMode === "test";
  const isRefunded = reservation.bookingStatus === "REFUNDED";
  const displayAmount =
    reservation.amountPaidPaise !== null
      ? formatInrFromPaise(reservation.amountPaidPaise)
      : reservation.amountDuePaise !== null
        ? formatInrFromPaise(reservation.amountDuePaise)
        : "—";

  const documentDownloadHref =
    reservation.bookingId && reservation.bookingToken
      ? `/api/bookings/${encodeURIComponent(reservation.bookingId)}/document?token=${encodeURIComponent(reservation.bookingToken)}`
      : null;

  const handleCopy = async () => {
    if (!reservation.bookingReference || typeof navigator === "undefined") return;
    try {
      await navigator.clipboard.writeText(reservation.bookingReference);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked in restricted contexts.
    }
  };

  return (
    <motion.div
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reducedMotion ? 0.16 : 0.45, ease: GTC_EASE }}
      className="space-y-6"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-mono text-xs text-[#c7a67b]">
            {isRefunded ? "Payment refunded" : "Payment verified · Confirmed"}
          </p>
          {isTestMode ? (
            <span className="rounded border border-[rgba(199,166,123,0.45)] bg-[rgba(199,166,123,0.14)] px-2 py-0.5 font-mono text-[11px] text-[#e8cfab]">
              TEST MODE
            </span>
          ) : null}
        </div>
        <h1 className="font-display text-3xl font-medium leading-[1.12] tracking-tight text-[#f4f1ea] sm:text-4xl lg:text-5xl">
          {isRefunded
            ? `Your GTC booking (${reservation.firstName}) has been refunded.`
            : `Thank you, ${reservation.firstName}. Your GTC pre-booking is confirmed.`}
        </h1>
        <p className="max-w-lg text-sm leading-relaxed text-[#c2beb6] sm:text-base">
          The complete watch design remains unrevealed. Keep your verified reference and receipt below.
        </p>
      </div>

      <div className="rounded-xl border border-[rgba(199,166,123,0.42)] bg-[rgba(17,21,35,0.82)] p-5 backdrop-blur-md sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Link
              href="/"
              aria-label="GTC official logo link"
              className="hidden shrink-0 rounded-lg border border-[rgba(199,166,123,0.32)] bg-[rgba(11,14,24,0.65)] p-1.5 transition-opacity hover:opacity-90 sm:inline-flex"
            >
              <Image
                src={GTC_CONFIG.brand.logoUrl}
                alt="GTC crest"
                width={512}
                height={391}
                unoptimized
                className="h-8 w-auto object-contain"
              />
            </Link>
            <div>
              <p className="text-xs text-[#8b8d9c]">Booking reference</p>
              <p
                data-testid="booking-reference"
                className="mt-1 font-mono text-2xl font-medium tracking-wide tabular-nums text-[#f4f1ea] sm:text-3xl"
              >
                {reservation.bookingReference}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[rgba(244,241,234,0.14)] bg-[#171c2e] px-3.5 py-2 text-xs font-medium text-[#f4f1ea] transition-colors hover:border-[rgba(199,166,123,0.5)]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-[#c7a67b]" strokeWidth={1.5} aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-[#c2beb6]" strokeWidth={1.5} aria-hidden="true" />
                <span>Copy Reference</span>
              </>
            )}
          </button>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-[rgba(244,241,234,0.08)] pt-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-[#8b8d9c]">Amount paid</dt>
            <dd data-testid="paid-amount" className="mt-0.5 font-medium text-[#f4f1ea]">
              {displayAmount}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#8b8d9c]">Receipt number</dt>
            <dd data-testid="document-number" className="mt-0.5 font-mono text-xs text-[#e2ded6]">
              {reservation.documentNumber || "Generating"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#8b8d9c]">Gateway payment ID</dt>
            <dd className="mt-0.5 truncate font-mono text-xs text-[#e2ded6]">
              {reservation.razorpayPaymentId || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#8b8d9c]">City</dt>
            <dd className="mt-0.5 text-[#f4f1ea]">{reservation.city}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#8b8d9c]">Email</dt>
            <dd className="mt-0.5 truncate text-[#f4f1ea]">{reservation.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#8b8d9c]">Email confirmation</dt>
            <dd className="mt-0.5 text-xs text-[#c2beb6]">
              {reservation.notificationStatus === "SENT"
                ? "Confirmation & shipment transcript emailed"
                : "Download PDF below (email dispatch pending setup)"}
            </dd>
          </div>
        </dl>

        {documentDownloadHref ? (
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[rgba(244,241,234,0.08)] pt-4">
            <a
              href={documentDownloadHref}
              download={`${reservation.documentNumber || reservation.bookingReference}.pdf`}
              data-testid="download-receipt-link"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#f4f1ea] px-4 py-2.5 text-xs font-medium text-[#0b0e18] transition-colors hover:bg-[#e6e1d7]"
            >
              <FileDown className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>
                {isTestMode ? "Download Test Receipt (PDF)" : "Download Receipt (PDF)"}
              </span>
            </a>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <p className="text-xs text-[#c2beb6]">
          Recorded for {reservation.firstName} · {reservation.phone}
        </p>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[rgba(244,241,234,0.14)] px-3.5 py-2 text-xs text-[#c2beb6] transition-colors hover:border-[rgba(244,241,234,0.28)] hover:text-[#f4f1ea]"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          <span>Start a new pre-booking</span>
        </button>
      </div>
    </motion.div>
  );
}
