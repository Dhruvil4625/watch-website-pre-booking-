import Link from "next/link";
import { GTC_CONFIG } from "@/config/gtc";

export const metadata = {
  title: "Privacy Notice — GTC (Gujarat Time Watch Company)",
  description:
    "How Gujarat Time Watch Company collects, uses, and protects your pre-order reservation details.",
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#0b0e18] px-6 py-12 text-[#f4f1ea] sm:px-8 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <div className="mb-10 flex items-center justify-between border-b border-[rgba(244,241,234,0.1)] pb-6">
          <div>
            <p className="font-mono text-xs text-[#c7a67b]">GTC</p>
            <p className="text-sm text-[#c2beb6]">{GTC_CONFIG.brand.fullName}</p>
          </div>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-lg border border-[rgba(244,241,234,0.14)] px-4 text-sm text-[#f4f1ea] transition-colors hover:border-[rgba(199,166,123,0.5)] hover:bg-[#111523]"
          >
            Return to reservation
          </Link>
        </div>

        <h1 className="font-display text-4xl font-medium tracking-tight text-[#f4f1ea] sm:text-5xl">
          Privacy Notice
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#c2beb6]">
          {GTC_CONFIG.brand.fullName} ({GTC_CONFIG.brand.shortName}) collects only the information
          required to record your pre-booking eligibility and contact you with future GTC release
          updates.
        </p>

        <section className="mt-10 space-y-8 border-t border-[rgba(244,241,234,0.1)] pt-8">
          <div>
            <h2 className="text-lg font-medium text-[#f4f1ea]">1. Information we collect</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#c2beb6]">
              When you complete a pre-booking, we collect your first name, confirmation that you
              are 18 years or older, email address, phone number, and city. We do not ask for your
              exact date of birth or payment card details during this stage.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-medium text-[#f4f1ea]">2. Purpose of processing</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#c2beb6]">
              Your details are used strictly to issue your reference ID and contact you with GTC
              pre-order updates. If you separately opt in to release notes, we will only send
              relevant GTC updates. You may submit a pre-booking without opting in to marketing
              messages.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-medium text-[#f4f1ea]">3. Eligibility (18+)</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#c2beb6]">
              This pre-order flow is intended exclusively for individuals aged 18 years or older.
              If you indicate that you are under 18, no contact information is requested or stored.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-medium text-[#f4f1ea]">
              4. Access, correction, and withdrawal of consent
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#c2beb6]">
              You may request access to, correction of, or deletion of your reservation record, or
              withdraw consent at any time by writing to{" "}
              <a
                href={`mailto:${GTC_CONFIG.brand.privacyEmail}`}
                className="text-[#c7a67b] underline underline-offset-4 hover:text-[#f4f1ea]"
              >
                {GTC_CONFIG.brand.privacyEmail}
              </a>{" "}
              with your reservation ID.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
