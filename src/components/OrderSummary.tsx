import { money, type Offer } from "@/lib/checkout";

export function OrderSummary({ offer }: { offer: Offer }) {
  return (
    <section className="offer">
      <p className="eyebrow">Razorpay test mode</p>
      <h2>{offer.type === "advance_deposit" ? "Advance deposit" : "Full pre-order"}</h2>
      <p>{offer.description} · Qty {offer.quantity}</p>
      <dl>
        <div><dt>Subtotal</dt><dd>{money(offer.subtotal)}</dd></div>
        <div><dt>Tax</dt><dd>{money(offer.tax)}</dd></div>
        <div><dt>Shipping</dt><dd>{money(offer.shipping)}</dd></div>
        <div><dt>Total</dt><dd>{money(offer.total)}</dd></div>
        <div><dt>Due now</dt><dd>{money(offer.due)}</dd></div>
        <div><dt>Balance later</dt><dd>{money(offer.total - offer.due)}</dd></div>
      </dl>
      <p>{offer.taxDetails} {offer.balanceTerms}</p>
      <p><strong>Delivery</strong> · {offer.delivery}</p>
      <p><strong>Cancellation and refunds</strong> · {offer.cancellation}</p>
      <p><strong>Terms {offer.termsVersion}</strong> · {offer.terms}</p>
      <p>{offer.merchant} · {offer.address} · <a href={"mailto:" + offer.support}>{offer.support}</a></p>
    </section>
  );
}
