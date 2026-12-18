# Gujarat Time Watch Company

The Modhera opening leads to the crown, bracelet and engraved rotor. The complete watch stays private. Visitors can watch the story or take the direct route. Sound starts off. Skip or Escape skips later titles, including when correcting an answer.

## Run locally

Use Node.js 24. Run `npm ci`, then `npm run dev`. Keep credentials in an ignored `.env.local`. Use sample customer details during development.

When checkout is unavailable, select **Preview all 5 steps** on the opening or watch details screen in development. The preview takes you through the offer, name, contact, delivery and review screens with sample prices. It cannot create a booking, submit a signup or charge a payment. **Exit preview** discards the sample form. This control is absent from production builds. Choose **Motion: Full** to see the Modhera, crown, bracelet and rotor loops on a regular connection.

With no gateway credentials, visitors can explore the watch details and request a single launch email. The site stores a unique email, timestamp and privacy version in `launch_notifications` in the private SQLite database. It neither reserves a watch nor sends an immediate email. Use the list for the requested announcement only, honour withdrawals and remove the entries after the announcement. There is no automated campaign sender.

## Customer checkout

The customer form uses `/api/offer`, `/api/bookings`, `/api/payments/create-order` and `/api/payments/verify`. For a test run, set `PAYMENT_MODE=test`, supply a matching `RAZORPAY_KEY_ID` starting with `rzp_test_`, its `RAZORPAY_KEY_SECRET` and a distinct `RAZORPAY_WEBHOOK_SECRET`. Keep `LIVE_PAYMENTS_ENABLED=false`. `GTC_TEST_DEPOSIT_PAISE` defaults to 100000 in test mode only. Test screens and receipts are labelled. The integration tests below need no merchant credentials.

Before accepting a real booking, verify the following with the business.

- Complete the merchant identity, address, support email and product description in `.env.example` using approved values in the private environment. Set the booking type, total and amount payable now in integer paise. Use an all-inclusive total and explain tax and shipping.
- An `advance_deposit` must be smaller than the total. Specify how the deposit applies, when and how to pay the balance, and what happens if the buyer cancels. A `full_preorder` must equal the total.
- Specify delivery, refunds and cancellation. Supply approved terms and privacy versions. Confirm the privacy contact and configure transactional delivery with Gmail or `EMAIL_WEBHOOK_URL`. Review the receipt and any tax obligations with the business.
- Configure automatic capture and the signed webhook at `/api/webhooks/razorpay`. Exercise authorization, capture, failure, lost callbacks and refunds with test credentials. Live mode requires explicit live flags, matching keys and approved offer values. The repository defaults keep it off.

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
