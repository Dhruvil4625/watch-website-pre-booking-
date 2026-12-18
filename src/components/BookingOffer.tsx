"use client";

import { useState } from "react";
import { CinematicInput } from "./CinematicInput";
import { ContinueButton } from "./ContinueButton";
import { emailSchema, formatInrFromPaise as money } from "@/lib/validation";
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

export function BookingOffer({ offer, preview = false }: { offer: OfferSnapshot; preview?: boolean }) {
  const due = offer.amountDueNowPaise;
  const full = offer.fullPricePaise;
  if ((!offer.checkoutEnabled && !preview) || !due) return null;
  const deposit = offer.bookingType === "advance_deposit";
  const testMode = offer.paymentMode === "test";
  return (
    <section aria-label="Pre-booking offer" className="space-y-4 rounded-xl border border-[#c7a67b55] bg-[#090e1dcc] p-4 text-sm leading-relaxed text-[#e2ded6] backdrop-blur-md sm:p-5">
      {testMode && <p className="font-medium text-[#f3d5aa]">
        {preview ? "Local preview · Sample prices and terms · No payment or reservation" : "Test checkout · No real charge or reservation"}
      </p>}
      <p className="text-base">{approved(offer.productDescription) === "To be announced" ? "GTC Launch Edition" : offer.productDescription}</p>
      <p>{testMode ? "Sample booking for one watch." : deposit ? "Your deposit reserves one watch." : "Your payment covers one watch in full."} The full design will be revealed at launch.</p>
      <dl className="grid grid-cols-3 gap-2 border-y border-[#c7a67b44] py-3">
        {[
          ["Today", money(due)], ["Total", full ? money(full) : "TBC"],
          ["Balance", full ? money(full - due) : "TBC"],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-[#d4c7b6]">{label}</dt>
            <dd className="mt-1 text-base font-medium text-[#f8daae] sm:text-xl">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-2">
        {deposit && <p><strong>Balance due</strong> · {approved(offer.remainingBalanceTerms)}</p>}
        <p><strong>Delivery</strong> · {approved(offer.deliveryEstimate)}</p>
        <p><strong>Cancellation and refunds</strong> · {approved(offer.refundCancellationPolicy)}</p>
        <p><strong>Tax</strong> · {approved(offer.taxConfiguration)}</p>
        <p><strong>Shipping</strong> · {approved(offer.shippingConfiguration)}</p>
        <p><strong>Support</strong> · <Support offer={offer} />{!offer.supportEmail.includes("@") && "Test checkout"}</p>
      </div>
      <p className="text-xs text-[#d4c7b6]">{approved(offer.legalMerchantName)} · {approved(offer.merchantAddress)}</p>
    </section>
  );
}

export function LaunchSignup({ reduced }: { reduced: boolean }) {
  const [email, setEmail] = useState("");
  const [adult, setAdult] = useState(false);
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [error, setError] = useState("");

  if (state === "saved") return (
    <p role="status" className="text-lg text-[#f3d5aa]">You’re on the reveal list. We’ll email you at launch. No payment or reservation has been made.</p>
  );
  return (
    <form noValidate className="space-y-4 text-sm leading-relaxed" onSubmit={async event => {
      event.preventDefault();
      const parsed = emailSchema.safeParse(email);
      if (!parsed.success) {
        setError(parsed.error.issues[0].message);
        event.currentTarget.querySelector("input")?.focus();
        return;
      }
      if (state === "saving" || !adult || !consent) return;
      setState("saving");
      try {
        const response = await fetch("/api/launch", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: parsed.data, adult, consent }),
        });
        if (!response.ok) throw new Error();
        setState("saved");
      } catch { setState("failed"); }
    }}>
      <p>Pre-booking hasn’t opened yet. Join the reveal list for one email at launch. No deposit required.</p>
      <CinematicInput name="email" label="Email address" type="email" autoComplete="email" value={email}
        onChange={value => { setEmail(value); setError(""); }} maxLength={120} error={error} required />
      <label className="check-line"><input type="checkbox" checked={adult} onChange={e => setAdult(e.target.checked)} />I’m 18 or older.</label>
      <label className="check-line"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
        <span>Email me at launch. I’ve read the <PrivacyNotice />.</span>
      </label>
      {state === "failed" && <p role="alert">We couldn’t save your email. Please try again.</p>}
      <ContinueButton type="submit" label="Notify me at launch" disabled={!adult || !consent} loading={state === "saving"} reducedMotion={reduced} />
    </form>
  );
}
