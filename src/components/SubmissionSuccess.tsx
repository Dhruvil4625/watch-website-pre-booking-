import { Download } from "lucide-react";
import { money, type BookingStatus } from "@/lib/checkout";

export function SubmissionSuccess({ booking, refresh }: { booking: BookingStatus; refresh: () => void }) {
  const { offer, refunded } = booking;
  return (
    <>
      <p className="eyebrow">Test mode</p>
      <h1 id="question-title">{refunded === offer.due ? "Payment refunded." : "Test pre-booking confirmed."}</h1>
      <p>Reference <strong className="break-all">{booking.reference}</strong></p>
      <p>{offer.type === "advance_deposit" ? "Deposit paid" : "Paid"} · {money(offer.due)}</p>
      {refunded > 0 ? <p>Refunded · {money(refunded)}</p> :
        <p>Balance · {money(offer.total - offer.due)}. {offer.balanceTerms}</p>}
      {booking.reviewRequired && <p>Additional payment under review. Contact support with your reference.</p>}
      {booking.documentReady ? (
        <a className="continue" href="/api/checkout/document" download>
          <Download size={18} /> Download test receipt
        </a>
      ) : (
        <p role="status">Your receipt is being prepared. <button onClick={refresh}>Check again</button></p>
      )}
      <p>Support · <a href={"mailto:" + offer.support}>{offer.support}</a></p>
    </>
  );
}
