"use client";

import { Check, Copy, RotateCcw } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { GTC_EASE } from "@/lib/motion";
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

  const handleCopy = async () => {
    if (!reservation.reservationId || typeof navigator === "undefined") return;
    try {
      await navigator.clipboard.writeText(reservation.reservationId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be restricted in some contexts; keep UI resilient.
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
        <p className="font-mono text-xs text-[#c7a67b]">Pre-booking confirmed</p>
        <h1 className="font-display text-3xl font-medium leading-[1.12] tracking-tight text-[#f4f1ea] sm:text-4xl lg:text-5xl">
          Your place in GTC time is reserved.
        </h1>
        <p className="max-w-lg text-sm leading-relaxed text-[#c2beb6] sm:text-base">
          Keep this ID. We’ll contact you with the next pre-order update.
        </p>
      </div>

      <div className="rounded-xl border border-[rgba(199,166,123,0.42)] bg-[rgba(17,21,35,0.78)] p-5 backdrop-blur-md sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#8b8d9c]">Reservation reference</p>
            <p
              data-testid="reservation-id"
              className="mt-1 font-mono text-2xl font-medium tracking-wide tabular-nums text-[#f4f1ea] sm:text-3xl"
            >
              {reservation.reservationId}
            </p>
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
                <span>Copy ID</span>
              </>
            )}
          </button>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-[rgba(244,241,234,0.08)] pt-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-[#8b8d9c]">Name</dt>
            <dd className="mt-0.5 font-medium text-[#f4f1ea]">{reservation.firstName}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#8b8d9c]">City</dt>
            <dd className="mt-0.5 font-medium text-[#f4f1ea]">{reservation.city}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#8b8d9c]">Email</dt>
            <dd className="mt-0.5 truncate font-medium text-[#f4f1ea]">{reservation.email}</dd>
          </div>
        </dl>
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
