"use client";

import { DEPOSIT_PAISE } from "@/config/gtc";
import { formatInrFromPaise as money } from "@/lib/validation";
import type { OfferSnapshot } from "@/types/reservation";

export function PrivacyNotice() {
  return <a className="text-[#f3d5aa] underline underline-offset-4" href="/privacy" target="_blank" rel="noopener">privacy notice</a>;
}

export function approved(value?: string) {
  return value && !/PENDING_FOUNDER_APPROVAL|pending approval/i.test(value) ? value : "To be announced";
}

export function Support({ offer }: { offer?: OfferSnapshot }) {
  const email = offer?.supportEmail;
  return email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? <a className="text-[#f3d5aa] underline underline-offset-4" href={`mailto:${email}`}>{email}</a>
    : null;
}

export function BookingOffer({ offer }: { offer?: OfferSnapshot }) {
  const full = offer?.fullPricePaise;
  const priceKnown = !!full && full > DEPOSIT_PAISE;
  const details = [
    ["Balance due", offer?.remainingBalanceTerms],
    ["Delivery", offer?.deliveryEstimate],
    ["Cancellation and refunds", offer?.refundCancellationPolicy],
    ["Tax", offer?.taxConfiguration],
    ["Shipping", offer?.shippingConfiguration],
  ].filter(([, value]) => approved(value) !== "To be announced");
  return (
    <section aria-label="Pre-booking offer" className="space-y-4 rounded-xl border border-[#c7a67b55] bg-[#090e1dcc] p-4 text-sm leading-relaxed text-[#e2ded6] backdrop-blur-md sm:p-5">
      {offer?.checkoutEnabled && offer.paymentMode === "test" && (
        <p className="font-medium text-[#f3d5aa]">Test checkout · No real charge or reservation</p>
      )}
      <p className="text-base">{approved(offer?.productDescription) === "To be announced" ? "GTC Launch Edition" : offer?.productDescription}</p>
      <dl className={`grid gap-2 border-y border-[#c7a67b44] py-3 ${priceKnown ? "grid-cols-3" : "grid-cols-1"}`}>
        {[
          ["Deposit", money(DEPOSIT_PAISE)],
          ...(priceKnown ? [["Watch price", money(full)], ["Balance", money(full - DEPOSIT_PAISE)]] : []),
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-[#d4c7b6]">{label}</dt>
            <dd className="mt-1 text-base font-medium text-[#f8daae] sm:text-xl">{value}</dd>
          </div>
        ))}
      </dl>
      <p>Your deposit counts towards the price of one watch. {offer?.paymentMode === "test" && offer.checkoutEnabled
        ? "Test checkout creates a downloadable receipt. Email delivery requires a configured provider."
        : "Once payment is confirmed, we’ll email you a PDF receipt."}</p>
      {!priceKnown && <p>Full price and remaining balance to be announced.</p>}
      {details.length > 0 && <div className="space-y-2">
        {details.map(([label, value]) => <p key={label}><strong>{label}</strong> · {value}</p>)}
      </div>}
      {offer?.supportEmail?.includes("@") && <p><strong>Support</strong> · <Support offer={offer} /></p>}
      {approved(offer?.legalMerchantName) !== "To be announced" &&
        <p className="text-xs text-[#d4c7b6]">{offer?.legalMerchantName} · {approved(offer?.merchantAddress)}</p>}
    </section>
  );
}
