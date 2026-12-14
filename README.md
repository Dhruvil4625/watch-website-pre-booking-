# GTC pre-booking preview

Use Node.js 24 with the built-in SQLite module. From the repository root run `npm ci` and `npm run dev`. Use sample details only. The default journey ends at review. The watch image slots in `src/config/glimpses.ts` show neutral placeholders until you add the founder-approved partial images and rebuild.

## Interactive landscapes

Each booking step has its own AI-generated Gujarat landscape in `public/landscapes/`. Edit the scene mapping, portrait focal points and waterlines in `src/config/scenes.ts`. The original panorama backs the privacy notice and serves as the fallback if a landscape fails to load.

Move the pointer or drag horizontally to shift the view and follow the light. The canvas adds reflections and drifting particles. Focusing a field pauses the effects. Reduced motion keeps the individual scenes and disables the animation. The page uses local WebP files and needs no WebGL or external media service.

## Verify locally

Run `npm run lint`, `npm run build`, then `node --test tests/checkout.test.mjs`. The integration test starts an isolated Next.js server with temporary SQLite storage and simulated payment and email providers. The test fixture’s amounts are synthetic.

## Razorpay test checkout

Use an ignored `.env.local` or server secret manager. See `.env.example` for the names. Set `APP_BASE_URL` to the exact HTTPS origin of the app, or the loopback origin for local tests. Set `PAYMENT_MODE=test` and provide a Razorpay Test key pair and a separate test webhook secret. The server accepts only `rzp_test_` key IDs.

Set `GTC_TEST_OFFER` to one JSON object matching `testOfferSchema` in `src/server/offer.ts`. All amounts are integer paise. Subtotal covers the stated quantity before taxes and shipping. Total includes both. The balance equals total minus due. For `advance_deposit`, specify refundability, how the deposit applies and when and how the balance is payable. Use test terms and fictional data. The server hashes the entire offer for review and stores its snapshot.

Configure automatic capture in the test account. Send signed events to `/api/webhooks/razorpay` for payment.authorized, payment.captured, payment.failed, order.paid and refund.processed. Schedule a private POST to `/api/maintenance` every minute with a bearer token matching `GTC_MAINTENANCE_TOKEN` (at least 32 random characters). This retries reconciliation, receipts and delivery, and reports flagged references. Investigate unresolved provider responses against the stored receipt reference before considering a replacement order.

Run one app instance with a persistent private volume. The default database is `.data/checkout-test/test.sqlite`, including private PDF bytes. Use `GTC_TEST_DATA_DIR` outside public files to relocate it. The HttpOnly booking session expires after 24 hours. Use a new browser context for a separate test booking. Configure `RESEND_TEST_API_KEY` only for sandbox delivery. Undelivered jobs older than the provider deduplication window require review.

Historical free reservations stay in their existing storage. The old submission endpoint returns HTTP 410. Production deployment, retention and backup policy, accounting documents, real email routing and live payment activation require separate approval and implementation.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
