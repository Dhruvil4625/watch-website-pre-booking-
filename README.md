# Gujarat Time Watch Company

The Modhera opening leads to the crown, bracelet and engraved rotor. The complete watch stays private. Visitors can watch the story or take the direct route. Sound starts off. Skip or Escape skips later titles, including when correcting an answer.

## Run locally

Use Node.js 24. Run `npm ci`, then `npm run dev`. Keep credentials in an ignored `.env.local`. Use sample customer details during development.

Select **Begin pre-booking** to see the Modhera opening title, watch offer, name and eligibility, contact, delivery and review. **Skip intro** goes straight to the same five steps. Keep motion on to see the four background loops. All five steps work without credentials. Until checkout is available the form stays in browser memory and the final payment button is disabled. The separate launch-list API remains available for existing integrations.

## Connect Razorpay

The customer form uses `/api/offer`, `/api/bookings`, `/api/payments/create-order` and `/api/payments/verify`. The server sets the deposit to **₹1,000 (100000 paise)**. The watch price is separate. For this form, conflicting deposit settings and full-payment mode disable checkout.

1. Copy `.env.example` to a private `.env.local` if you do not already have one. Set `PAYMENT_MODE=test`, `LIVE_PAYMENTS_ENABLED=false` and the standard `RAZORPAY_KEY_ID` (starting with `rzp_test_`), `RAZORPAY_KEY_SECRET` and a distinct `RAZORPAY_WEBHOOK_SECRET`. Restart the local server after changing credentials. Use synthetic details and a controlled test mailbox.
2. Use [Standard Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) with automatic capture. For a reachable webhook endpoint configure `/api/webhooks/razorpay` for `payment.captured`, `order.paid`, `payment.authorized`, `payment.failed` and `refund.processed`. [Webhook verification](https://razorpay.com/docs/webhooks/validate-test/) uses the original request body. The browser callback and authenticated status check can also reconcile captured payments. An authorization alone cannot confirm a booking.
3. Before live payments, supply the merchant identity, address, support email, watch description, all-inclusive `GTC_FULL_PRICE_PAISE` greater than 100000, balance terms, delivery, shipping, tax, cancellation and refund policies, and approved terms and privacy versions. Configure receipt delivery below. Review the privacy contact. Use matching live keys, a separate webhook secret and both live flags only when ready to accept real deposits. The repository defaults keep them off.

## Receipt email

A verified capture generates a private PDF. Delivery uses the saved booking email. Choose one provider in the private server environment. A live offer requires a configured provider. Test checkout can still generate a downloadable PDF with no provider.

- For Gmail set `GMAIL_USER` and `GMAIL_APP_PASSWORD`. An optional `GMAIL_FROM` must be an authorized email address.
- For SMTP set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM`. Port 465 uses implicit TLS. Other ports require STARTTLS.
- Alternatively set `EMAIL_WEBHOOK_URL` to a trusted HTTPS mail handler and supply `EMAIL_WEBHOOK_SECRET`. The handler receives JSON with `to`, `from`, `subject`, `text`, `html`, `secret` and `attachments`. Each attachment includes `filename`, `contentType` and `contentBase64`. Decode the PDF and attach it to the message. Honor the `Idempotency-Key` header and return 2xx only after accepting the email and PDF.

A failed email leaves the booking confirmed. The success screen offers download and retry through authenticated GET and POST requests to `/api/bookings/[id]/document`. Retry uses the saved recipient and receipt, never takes another payment and skips mail already accepted. A provider accepting the message does not guarantee inbox delivery. Check your provider logs for bounces.

A change to the reviewed offer invalidates checkout. Unpaid corrections require the private token and the current revision. An old gateway order cannot be repriced. If a payment outcome is unknown, check the status before attempting another payment. Reloading the tab uses the session’s opaque booking ID and token. Customer fields are kept in memory during entry. Receipts and status require the token in the request header.

## Storage and operations

Run a single Node process with persistent private storage. Back up `DATABASE_PATH` and `INVOICE_STORAGE_DIR` together, outside `public`. Keep separate databases and directories for test and live environments. The defaults are `.data/gtc-bookings.sqlite` and `.data/invoices`. The documents use bundled Noto fonts for Latin, Gujarati and Devanagari. The PDF can be regenerated from the stored booking and document record.

SQLite is authoritative. Supabase mirroring is optional. Apply `supabase/schema.sql` and configure a private service role for edits and payment updates. A publishable key alone only permits initial inserts. Monitor failed syncs and reconcile them against SQLite. Optional Google Sheets reporting is secondary. The legacy `/api/checkout/*` sandbox uses separate `RAZORPAY_TEST_*` variables, `GTC_TEST_OFFER` and its own storage. Its maintenance endpoint only manages that sandbox.

## Verify changes

Run `npm run lint`, `npm run build` and `npm test` in that order. Tests use isolated temporary SQLite databases, mock gateway responses, synthetic addresses and a DOM simulation. If Poppler is installed the tests also verify the extracted Gujarati text and the end of a long policy. Test the real mobile keyboard, reduced motion, video transitions and payment modal on devices before launch.

The four desktop films remain in `public/videos`. Portrait encodes and matching stills live in `public/videos/mobile`. Reduced motion, data saver and slow connections use posters. Field focus pauses playback. The film and title mappings are in `src/config/scenes.ts`.

## Measuring the experience

The app emits local `gtc:journey` window events for views, titles, skips, exits, payment failures, refunds and confirmations. Details contain only action, step, mode and elapsed milliseconds. No analytics service is connected. With suitable consent, compare completion, time to review and exits for equivalent offers. Deduplicate verified bookings in server records. A visitor choosing a route is different from a randomized experiment.

For a usability check, ask five potential buyers on their own phones what they would pay now, what the deposit reserves and how cancellation works before entering details. Observe where they hesitate and whether they can correct a PIN or recover after closing checkout.
