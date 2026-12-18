import Image from "next/image";
import Link from "next/link";
import { GTC_CONFIG } from "@/config/gtc";

export const metadata = {
  title: "Privacy Notice — GTC (Gujarat Time Watch Company)",
  description:
    "How Gujarat Time Watch Company collects, uses, and protects your pre-booking details.",
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#0b0e18] px-6 py-12 text-[#f4f1ea] sm:px-8 sm:py-16">
      <div aria-hidden="true" className="notice-landscape" style={{ backgroundImage: `url(${GTC_CONFIG.panorama.url})` }} />
      <div className="relative mx-auto max-w-2xl">
        <div className="mb-10 flex items-center justify-between border-b border-[rgba(244,241,234,0.1)] pb-6">
          <Link
            href="/"
            className="flex items-center gap-3 rounded-lg transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c7a67b]"
          >
            <Image
              src={GTC_CONFIG.brand.logoUrl}
              alt="GTC official crest"
              width={512}
              height={391}
              unoptimized
              className="h-9 w-auto object-contain"
            />
            <div>
              <p className="font-mono text-xs text-[#c7a67b]">GTC</p>
              <p className="text-sm text-[#c2beb6]">{GTC_CONFIG.brand.fullName}</p>
            </div>
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-lg border border-[rgba(244,241,234,0.14)] px-4 text-sm text-[#f4f1ea] transition-colors hover:border-[rgba(199,166,123,0.5)] hover:bg-[#111523]"
          >
            Return to pre-booking
          </Link>
        </div>

        <h1 className="font-display text-4xl font-medium tracking-tight text-[#f4f1ea] sm:text-5xl">
          Privacy Notice
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#c2beb6]">
          {GTC_CONFIG.brand.fullName} ({GTC_CONFIG.brand.shortName}) uses your details to manage your pre-booking or send the launch email you requested.
        </p>

        <section className="mt-10 space-y-8 border-t border-[rgba(244,241,234,0.1)] pt-8">
          <div>
            <h2 className="text-lg font-medium text-[#f4f1ea]">1. Information we collect</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#c2beb6]">
              For a pre-booking, we collect your first name, confirmation that you are 18 or older, city, email address, phone
              number, and billing/delivery address (street, state, PIN code). GTC never collects
              or stores card numbers, UPI PINs, OTPs, or banking passwords — checkout authentication
              runs directly within Razorpay Standard Checkout.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[#c2beb6]">
              For the reveal list we store your email, the date you asked to join and the privacy
              notice version. This lets us send one launch email. It does not reserve a watch.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-medium text-[#f4f1ea]">2. Purpose of processing</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#c2beb6]">
              Your details are used to record your pre-booking, reconcile payment status, generate
              your receipt and arrange delivery. Your contact details are shared with Razorpay at
              checkout. We may use email, database and reporting providers to process your booking.
              To recover an interrupted payment, this tab stores a booking ID and a private access
              token for the session. Optional marketing messages remain
              unchecked by default and are not required to pre-book.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-medium text-[#f4f1ea]">3. Eligibility &amp; minors</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#c2beb6]">
              Pre-bookings and launch email requests are available to adults aged 18 or older.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-medium text-[#f4f1ea]">
              4. Access, correction, and withdrawal of consent
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#c2beb6]">
              You may request access, correction, or deletion of your booking record, or withdraw
              marketing consent, by contacting{" "}
              <a
                href={`mailto:${GTC_CONFIG.brand.privacyEmail}`}
                className="text-[#c7a67b] underline underline-offset-4 hover:text-[#f4f1ea]"
              >
                {GTC_CONFIG.brand.privacyEmail}
              </a>{" "}
              with your booking reference.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
