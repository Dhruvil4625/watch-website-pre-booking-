"use client";

import { Check, Copy, FileDown } from "lucide-react";
import { useState } from "react";
import { AnimatedHeadline } from "./AnimatedHeadline";
import { approved, Support } from "./BookingOffer";
import { formatInrFromPaise } from "@/lib/validation";
import type { OfferSnapshot, ReservationFormState } from "@/types/reservation";

interface Props {
  reservation: ReservationFormState;
  offer?: OfferSnapshot;
  reducedMotion: boolean;
  onReset: () => void;
}

export function SubmissionSuccess({ reservation: booking, offer, reducedMotion, onReset }: Props) {
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [delivery, setDelivery] = useState(booking.notificationStatus);
  const refunded = booking.bookingStatus === "REFUNDED";

  async function copy() {
    try {
      await navigator.clipboard.writeText(booking.bookingReference);
      setCopied(true);
      setNotice("");
    } catch { setNotice("Select the booking reference above to copy it."); }
  }

  async function retryEmail() {
    setSending(true);
    setNotice("");
    try {
      const response = await fetch(`/api/bookings/${encodeURIComponent(booking.bookingId)}/document`, {
        method: "POST", headers: { "x-booking-token": booking.bookingToken }, cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || !result.notificationStatus) throw new Error();
      setDelivery(result.notificationStatus);
      if (result.notificationStatus === "PENDING") setNotice("Your email is being prepared. Check again shortly.");
    } catch {
      setNotice("We couldn’t send the email. Download your receipt below or try again later.");
    } finally { setSending(false); }
  }

  async function download() {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(`/api/bookings/${encodeURIComponent(booking.bookingId)}/document`, {
        headers: { "x-booking-token": booking.bookingToken }, cache: "no-store",
      });
      if (!response.ok || !response.headers.get("content-type")?.includes("application/pdf")) throw new Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = `${booking.documentNumber || booking.bookingReference}.pdf`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch { setNotice("Your receipt isn’t available yet. Try again shortly or contact GTC with your reference."); }
    finally { setBusy(false); }
  }

  return <>
    <AnimatedHeadline id="scene-success-title" eyebrow={booking.paymentMode === "test" ? "Test mode · No live payment" : "Gujarat Time Watch Company"}
      headline={refunded ? "Payment refunded." : booking.paymentMode === "test" ? "Test booking confirmed." : `It’s yours, ${booking.firstName}.`}
      subheadline={refunded ? "Your original payment receipt is available below." : "Your pre-booking is confirmed. Keep this reference for any questions."}
      reducedMotion={reducedMotion} />
    <div className="space-y-4 rounded-xl border border-[#c7a67b55] bg-[#090e1ddd] p-5 text-sm leading-relaxed">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-lg text-[#f3d5aa]" data-testid="booking-reference">{booking.bookingReference}</span>
        <button className="journey-link flex items-center gap-2" onClick={copy}>{copied ? <Check size={16}/> : <Copy size={16}/>}{copied ? "Copied" : "Copy reference"}</button>
      </div>
      <p data-testid="paid-amount">{refunded ? "Refunded" : "Paid"} · {formatInrFromPaise(booking.amountPaidPaise ?? 0)}</p>
      {!refunded && <>
        {offer?.bookingType === "advance_deposit" && <p>Balance · {approved(offer.remainingBalanceTerms)}</p>}
        <p>Estimated delivery · {approved(offer?.deliveryEstimate)}</p>
        {delivery === "SENT" ? <p>PDF receipt sent to {booking.email}.</p> : <>
          <p>{delivery === "PENDING" ? "Your receipt email is being prepared." : "Your receipt email hasn’t been sent."} Your payment is confirmed. You can download the PDF below.</p>
          <button type="button" className="journey-link" disabled={sending} onClick={retryEmail}>
            {sending ? "Checking…" : delivery === "PENDING" ? "Check receipt email" : `Retry email to ${booking.email}`}
          </button>
        </>}
      </>}
      <button className="journey-link flex items-center gap-2" onClick={download} disabled={busy} data-testid="download-receipt-link">
        <FileDown size={16} />{busy ? "Preparing…" : "Download receipt"} {booking.documentNumber}
      </button>
      {notice && <p role="status">{notice}</p>}
      {offer?.supportEmail.includes("@") && <p>Questions or missing email? <Support offer={offer}/></p>}
    </div>
    <button className="journey-link" onClick={onReset}>Return to GTC</button>
  </>;
}
