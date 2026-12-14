import Link from "next/link";

export const metadata = { title: "Preview privacy notice — Gujarat Time Watch Company" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-6 py-16 leading-7">
      <Link className="text-[#edd1a1]" href="/">GTC · Return to preview</Link>
      <h1 className="font-display text-5xl">Preview privacy notice</h1>
      <p>Use fictional details only. The preview uses your sample name for a greeting, city for the booking summary, and email and phone for checkout. Entered answers stay in page memory until you start a test booking.</p>
      <p>When test payments are enabled, the server records the sample details, consent, offer and test payment references. Razorpay handles payment authentication. Use its test payment methods only. Test receipts are stored privately and any enabled email delivery goes to a sandbox inbox.</p>
      <p>A private cookie connects this browser to its test booking for up to 24 hours. Your motion preference is saved on this device. Optional marketing consent is separate from booking consent. The preview sends no marketing messages.</p>
      <p>Production data collection, age handling and retention terms are pending approval.</p>
    </main>
  );
}
