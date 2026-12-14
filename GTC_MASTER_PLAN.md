GTC — Immersive Pre-Booking Experience
Project: Gujarat Time Watch Company (GTC)
Document: Founder vision, product requirements, experience design and implementation plan
Version: 1.0 | 14 December 2026
Audience: Founder, designers, developers and Google Antigravity coding agent
Status: Master specification; implementation and commercial approvals pending
Master instruction: This document supersedes earlier GTC prompts, including any instructions to generate a 3D watch, customize a watch from customer answers, add invented watch specifications, or finish the journey with a complete product reveal. Work in the existing project. Preserve only working features that remain consistent with this specification.

1. My ambition — the founder's vision
I want to launch GTC, Gujarat Time Watch Company, with a pre-booking experience that feels unlike an ordinary e-commerce website or a Google Form.

I want visitors to enter an original digital world inspired by Gujarat. As they move through the experience, they should discover carefully selected glimpses of my own watch, feel curious about the next chapter, and become interested in owning the product before its complete design is publicly revealed.

The experience should borrow the immersive interaction philosophy of Harry Potter-style interactive websites and the deliberate product storytelling of luxury watch brands, without copying their designs, imagery, logos, characters, or visual assets. GTC must have its own identity.

Rather than displaying a long form, I want the website to ask one question at a time. Animation, camera movement, visual effects, and personalized greetings should make the journey feel responsive to the customer. The product itself, however, is fixed. Customers do not design or configure a watch through their answers.

At the end, the visitor should understand exactly what they are pre-booking, review their details, and be able to select Pay Now through Razorpay. Once the payment is confirmed securely, the website should create a real booking record and issue the appropriate downloadable invoice or advance-payment receipt, with an email copy where configured.

The complete watch must remain a secret throughout the experience, including after payment.
2. Goal and expected final output
Deliver a responsive, production-oriented, Gujarat-themed pre-booking web application with a cinematic opening, interactive surroundings, fixed watch-image reveals, a progressive form, a transparent order review, secure payment processing, and post-payment documentation.

The customer should feel:
1. Curiosity: What is GTC preparing to launch?
2. Discovery: Every chapter reveals something new about the world or the approved product imagery.
3. Connection: The interface responds to their actions and uses their name naturally.
4. Confidence: The commercial offer, price, booking terms, and merchant identity are clear before payment.
5. Satisfaction: A verified paid booking results in an accurate confirmation and downloadable document.
2.1 Non-negotiable requirements
Requirement	Definition
Original Gujarat identity	Custom art direction, environment, effects and storytelling; no copied franchise assets.
My own watch	Only founder-approved PNG/JPG teaser images, already cropped to approved partial views.
Same product for everyone	Images follow a fixed sequence by journey stage; answer values never generate or change them.
No complete reveal	No full product asset in public files, network responses, thumbnails, metadata, checkout, invoice or email.
Interactive form	One primary question at a time; smooth forward/back navigation, validation and editable review.
Meaningful animation	Ambient motion, pointer/touch feedback, distinct compositions and coordinated image reveals; not merely decorative cards.
Accessible experience	Responsive, keyboard usable, reduced-motion support, and a working non-WebGL fallback.
Real checkout	Razorpay Standard Checkout with server-created orders and verified captured payments.
Real records	Durable booking/payment storage and one appropriate billing document per accounting event, never a fake success screen.
Practical cost	Avoid Spline and paid 3D editor/runtime dependencies. Hosting, gateway fees, image licensing and email delivery may still cost money.


2.2 Explicitly out of scope
- Generating a new watch using AI, procedural code, or customer answers.
- Classic/Sport/Minimal, strap, finish, material, wrist-size or engraving configurators.
- 3D meshes, simulated rotation, depth-map conversion, recolouring or invented views of the watch.
- Copying Harry Potter environments, assets, typography or characters; copying Rolex brand assets or design.
- Fake scarcity, invented countdowns, product claims, discounts, availability, prices or dispatch dates.
- Requiring customers to sit through every animation before they can proceed.
- Collecting card details, UPI PINs, OTPs or banking credentials directly in GTC's form.
- Launching live charges or sending real invoices without the founder's commercial and account approvals.
3. Creative direction — Gujarat, expressed through time
3.1 Proposed concept: “Time has a homeland”
This is a working creative concept, not approved final copy or a claim about manufacturing origin.

Imagine a cinematic architectural environment with a distant salt-white horizon, sandstone terraces inspired by Gujarati stepwells, subtle Patola-inspired original geometry and a deep indigo sky. As visitors progress, light moves across the environment and a predetermined product photograph appears in a carefully composed reveal.

The reference is the feeling of entering a world, not a visual imitation of a fantasy franchise. Build one cohesive environment rather than combining every Gujarati landmark into a collage.
Visual element	Proposed treatment
Rann-inspired landscape	Open horizon, atmospheric depth and a calm sense of scale.
Vav-inspired architecture	Repeated stepped planes, stone detailing and framed sightlines.
Textile-inspired pattern	Original geometric accents in transitions or progress; not an exact reproduction of a protected artwork.
Palette	Deep indigo, charcoal, sandstone, ivory and restrained champagne-gold accents.
Typography	Elegant editorial headline, readable modern body type, generous space. Use appropriately licensed fonts.
Sound (optional)	Subtle approved soundscape or a tick, off by default; opt-in and always muteable.
Product imagery	Founder-approved macro/partial views as the central reveal; no synthetic watch imagery.


3.2 Full-screen composition
- Build a full-viewport environmental layer, not a small preview card next to a form.
- Compose each question and image as part of the same scene. Use localized contrast behind text rather than a heavy overlay across the entire environment.
- Prefer a focused single question with a prominent input or compact answer controls. Avoid dashboard-like panels, repeated rectangular cards and oversized placeholder blocks.
- Keep the logo, progress, Back, motion controls and policy links discreet but discoverable.
- Use variation in scale, framing and image position across chapters; maintain a clear reading order.
- On small phones, prioritize the readable form, visible image and usable buttons over cinematic complexity. Never hide prices, terms or accessibility controls.
4. Approved image and panorama pipeline
4.1 Environment (separate from the product)
The founder may supply a Gujarat-themed panorama generated using Skybox AI or another 360-degree panorama generator. Obtain the actual exported image and verify commercial usage rights. A suggested starting asset is a seamless equirectangular 2:1 JPG/PNG, approximately 4096 x 2048; optimize further for the device and connection. The chosen generator is not required at runtime.

Keep the panorama free of watches, people, logos, text and interface elements. Select viewing directions by inspecting the actual panorama. Three.js or React Three Fiber can display it as a surrounding environment. A single panorama is a picture from one viewpoint, not a walkable 3D reconstruction. Keep the camera position fixed, change yaw/pitch and use optional small foreground effects for depth. Do not fake a walk through painted architecture. For distinct locations, an approved additional panorama can be crossfaded; do not invent assets.

Example project locations (replace with actual filenames):
public/
  panoramas/gtc-environment.jpg
  glimpses/glimpse-01.png
  glimpses/glimpse-02.jpg
  glimpses/glimpse-03.png
  brand/gtc-logo.svg
These are placeholders, not files supplied or created by this plan.
4.2 Fixed watch glimpses — strict asset contract
The founder supplies existing PNG/JPG images of their own watch. Only already-approved partial views are allowed. Never upload a complete product photo and try to conceal it using CSS, masks, camera angles, black backgrounds or client-side permissions. Public assets can be downloaded.

Create an explicit read-only manifest of approved image paths, alt text, presentation order and optional approved mobile framing. Optimized derivatives must retain the approved visible content, aspect ratio and colors; no AI reconstruction, synthetic details or product recolouring.
// Illustrative contract. Populate only from actual founder-approved files.
type Glimpse = {
  id: string;
  src: string;
  alt: string;
};

type Scene = {
  id: string;
  glimpseId?: string;
  yaw: number;
  pitch: number;
  transitionMs: number;
};
Keep formAnswers, sceneConfig, and glimpseManifest separate. glimpseId is defined by the stage, not by any answer, name, age, demographic or preference. A photo can appear with a simple mask, fade, or small translation/scale effect; do not make it appear to be a rotating 3D watch. Any animation must preserve the actual design.

If no approved image exists for a chapter, reuse an approved image or omit that reveal. If no approved files are available, use a neutral development placeholder without a watch and report missing files. Do not publish a production teaser with invented product assets.
5. The customer journey — a cinematic storyboard
The following is a proposed sequence and copy, adjustable after founder review. Final question count and commercial terms must come from approved requirements. Optional reveals are omitted if no corresponding image is approved.
Chapter	Customer experience	Interaction / reveal
0 — Arrival	GTC wordmark. “A new chapter in time.” Brief explanation of what pre-booking means, price/deposit if configured, and Begin.	Environment appears immediately; a subtle moving light draws attention to the CTA.
1 — Your name	“Every story begins with a name. What should we call you?”	After valid Continue, question exits; gentle scene turn; fixed glimpse 01; personalized greeting in interface text.
2 — About you	Founder-requested age question if there is an approved purpose and age-handling policy. Prefer a minimal age range when sufficient.	Scene changes; fixed glimpse 02 if approved. The age value never alters the watch.
3 — Where you are	City or other approved location details.	New framing and atmospheric accent; fixed glimpse 03 if approved.
4 — Stay connected	Email, then mobile number if needed, each presented clearly.	A quieter scene and steady input area; no compulsory reveal after every field.
5 — Delivery / billing	Only the address, state, PIN code or billing information genuinely needed for the agreed order model.	Straightforward, readable controls; do not ask for a delivery address merely to create another cinematic step.
6 — Review	Customer details, product description, payment amount, taxes/fees, balance if applicable, estimated delivery information and policies. Back/Edit available.	Environment settles. Approved partial image can accompany a clear order summary.
7 — Pay Now	Explicit amount on the button, e.g. “Pay ₹[approved amount]”.	Secure Razorpay Checkout opens; freeze decorative motion during payment.
8 — Verification	“We’re confirming your payment.”	Calm progress feedback; no paid-booking claim before backend verification.
9 — Confirmed	“Thank you, [name]. Your GTC pre-booking is confirmed.”	A final controlled glint or image fade; booking reference, paid amount, document download, support contact. Never reveal the full watch.


5.1 Example transition after name entry
1. Visitor enters their name and chooses Continue; validate the answer.
2. Exit the current question completely (approximately 150–200 ms).
3. Turn the panorama toward the next composition and introduce the predetermined image through a mask or dissolve (approximately 400–700 ms).
4. Bring in “Welcome, [name]. Your first glimpse awaits.” and the next question (approximately 200–300 ms).
5. Settle the scene. Keep the image visible while the customer reads or types.
Timings are starting values, not mandatory wait periods. Combine effects in a coordinated timeline to avoid overly long transitions. The next form action must remain available; offer a way to skip nonessential motion. Different names produce different text, never different watch images.
5.2 Input and motion behavior
- Idle: Gentle ambient movement, subtle light or environmental accents. Do not continuously spin the camera.
- Desktop hover: Controlled highlight, slight magnetic visual accent or bounded pointer parallax. Keep button hit areas fixed.
- Touch: Equivalent tap/press feedback and optional bounded drag-to-look on exposed scenery; never capture ordinary scrolling or form input gestures.
- Typing: Steady camera and stationary controls; pause incidental motion on input focus.
- Continue: Validate first, then execute one cancellable transition. Prevent duplicated events and overlapping text.
- Back/Edit: Restore entered answers, corresponding stage, image and viewing direction. Cancel or retarget outstanding animations.
- Invalid answer: Keep the same stage, show a specific accessible error, and focus the field.
- Reduced motion: Respect system preference and explicit user override. Use brief dissolves or immediate scene changes; do not reduce functionality or omit images. Verify the current application's “Motion: Reduced” control and its actual behavior.
- WebGL failure: Retain the same approved image sequence and form over a static approved background. No customer data loss.
6. Engineering architecture
6.1 Recommended approach
Inspect the existing repository and preserve its working framework, integrations, and components. Do not rewrite the entire application or add dependencies solely because they appear below. If a new stack is needed, use these as suggested defaults:
Layer	Recommended implementation
Frontend	React + TypeScript; retain Vite if already used, or Next.js if server routes are needed in one app.
Environment	Three.js / React Three Fiber for panorama mapping and camera transitions; CSS/image fallback.
UI animation	GSAP for coordinated timelines or Motion for React for UI transitions; assign a single owner to each animated property.
Form	Typed state machine or reducer, semantic HTML, server-validated schema.
Backend	Existing secure backend; otherwise a Node/Next.js service. A Django backend is also acceptable if already established.
Database	PostgreSQL or another durable transactional database with uniqueness constraints.
Payment	Razorpay Standard Checkout and server-side Orders API, signature verification and webhooks.
Billing	Server-side PDF generation using a suitable maintained library and approved merchant/tax configuration.
Email	Transactional email provider or configured SMTP; retryable delivery after payment verification.
Reporting	Optional restricted Google Sheets export or synchronization; never the authoritative payment database.
Hosting	HTTPS frontend + backend, durable database and secure file storage; confirm commercial plan terms and operational costs before launch.


No paid Spline dependency. Do not assume any AI tool or hosting plan is free indefinitely. Antigravity is the coding assistant, not a requirement for site visitors.
6.2 Logical architecture
```mermaid
flowchart TD
    A[Customer browser] --> B[GTC journey and fixed image manifest]
    B --> C[Accessible form and review]
    C --> D[GTC backend: validate and create booking]
    D --> E[(Database: bookings and payments)]
    D --> F[Razorpay Orders API]
    F --> G[Razorpay Standard Checkout]
    G --> H[Checkout result to backend]
    I[Razorpay signed webhooks] --> J[Verify and reconcile payment]
    H --> J
    J --> E
    E --> K[Idempotent billing document job]
    K --> L[Private PDF storage]
    K --> M[Confirmation email]
    E --> N[Verified status and authorized download]
    L --> N
    N --> A
```
Google Forms was the initial inspiration for the data collection workflow. Keep a custom UI; an embedded native Google Form is not the primary experience. If the founder wants spreadsheet reporting, synchronize approved fields from the server, with access restricted and failures retried. Never expose Google credentials in the browser or use Google Sheets alone to decide whether payment is captured.
6.3 Suggested component structure
src/
  experience/
    ExperienceShell
    PanoramaScene
    SceneConfig
    FixedGlimpseManifest
    GlimpseReveal
    TransitionController
    MotionPreferences
  form/
    JourneyState
    QuestionScene
    ValidationSchema
    ReviewScreen
  checkout/
    OrderSummary
    PayNowButton
    PaymentStatus
    BookingConfirmation
  server/                       # server-only modules or existing backend
    bookingService
    pricingService
    razorpayService
    webhookHandler
    invoiceService
    emailService
    reconciliationJob
Adapt filenames and routing to the existing stack. Before modifying code, inspect the current project and make a safe branch/checkpoint. Remove obsolete configuration fields from state, UI, validation and submission contracts, with a safe migration that preserves historical records. Never submit invented defaults to satisfy removed fields.
7. Form, booking and data requirements
7.1 Founder-approved form scope
Requested fields: name and age. Proposed supporting fields: email, phone, city, and billing/delivery address only where needed. Do not treat the existing AI-generated age gate, watch preference fields, or an arbitrary 11-step count as approved requirements.
- Collect only information needed for the reservation, communication, billing or delivery. Age is not required for animation; document why it is requested, minimize it, and implement the approved treatment of minors before collecting or processing their details or taking payment. Name can remain transient in the browser until eligibility and notice requirements are satisfied. Do not silently assume every visitor is an adult or invent an age restriction as a founder decision.
- Provide an accessible privacy notice and clear purposes before collecting data. Separate optional marketing consent from necessary order processing; no preselected marketing checkbox.
- Validate on both client and server. Trim input, support Unicode names, and avoid unnecessarily restrictive name regexes. Normalize email/phone where appropriate and validate required address fields against the approved order model.
- Keep in-progress answers in memory by default, with an approved short-lived recovery mechanism if needed; never store payment credentials or unrestricted personal records in browser storage.
- Persist the booking before creating payment; provide a safe recovery/retry path through a private booking session or authorized lookup.
7.2 Server-owned commercial configuration
The founder must supply an approved offer before real payment is enabled. Commercial facts cannot be derived from photos or form answers. The following are placeholders for configuration, not agreed values:
brand_display_name: GTC
legal_merchant_name: PENDING_FOUNDER_APPROVAL
merchant_address: PENDING_FOUNDER_APPROVAL
support_email: PENDING_FOUNDER_APPROVAL
product_description: PENDING_FOUNDER_APPROVAL
currency: INR
booking_type: PENDING          # full_preorder or advance_deposit
full_price_paise: null
amount_due_now_paise: null
quantity: 1                  # proposed MVP default, subject to approval
tax_configuration: PENDING
shipping_configuration: PENDING
remaining_balance_terms: PENDING
delivery_estimate: PENDING
refund_cancellation_policy: PENDING
terms_version: PENDING
privacy_notice_version: PENDING
live_payments_enabled: false
- Display the price or booking deposit early and repeat it at review. Clearly distinguish total price, due now, balance later (if any), applicable taxes and shipping. No surprise charges.
- If a deposit is taken, state whether it is refundable, how it applies to the total, when/how the remaining balance is paid, and the booking/cancellation conditions. Do not mark the total order fully paid just because the deposit is paid.
- Offer an accurate approved description of what the customer will receive, realistic delivery expectations, merchant contact and applicable policies even though the complete design remains unrevealed. Do not withhold material purchase terms for the sake of mystery.
- Disable live checkout when any required commercial or legal setting is missing. Test mode must be prominently labeled and isolated from production data. A development sample amount may be used only in explicit test mode and must never silently become the live price.
- Store a server-generated immutable price and terms snapshot per booking. Revalidate if the offer changes before checkout; obtain fresh customer confirmation rather than charging a different amount.
8. Razorpay checkout — secure payment flow
Implement against the official Razorpay documentation linked in section 15. No direct collection of financial authentication details by GTC.
8.1 Customer flow and server verification
1. Customer reviews the details and approves the stated terms; clicks Pay Now showing the exact amount due.
2. The backend validates the form and calculates the amount from its own offer configuration, in integer paise. Never trust client-supplied price, currency, paid status or tax totals.
3. Persist the booking, offer snapshot and a pending payment attempt; create or safely reuse the corresponding Razorpay order through the server-side Orders API. Store the returned order ID with the booking.
4. Return only safe checkout parameters: public key ID, Razorpay order ID, amount, currency and permitted prefill data. Open Standard Checkout with that order ID. Keep the API key secret and webhook secret exclusively on the server.
5. On checkout completion, send the returned payment ID, order ID and signature to the backend. Bind the result to the stored booking/order and authorized session. Verify the HMAC-SHA256 signature using the server-stored order ID and payment ID, with the Razorpay key secret and a timing-safe comparison.
6. Fetch trusted gateway state and check that the payment belongs to the expected order, amount and INR currency match, and the payment is captured and the Razorpay order paid for the required amount. A valid signature alone, an authorized payment, or a browser callback alone is not sufficient for a paid booking.
7. Reconcile through verified webhooks and server-side status checks even when the browser closes, the callback is lost or the customer refreshes. If capture is pending, display a pending state rather than success or a misleading failure. Configure capture explicitly in the merchant account.
8. Atomically finalize the booking as CONFIRMED and the payment as CAPTURED only once. Trigger billing document and email jobs after the database transaction commits.
8.2 Suggested endpoints
Endpoint (adapt to existing backend)	Responsibility
GET /api/offer	Public approved offer, price and policy versions; no secrets.
POST /api/bookings	Validate details, snapshot offer, persist booking; return authorized reference.
POST /api/payments/create-order	Create/reuse a server-priced Razorpay order for the booking.
POST /api/payments/verify	Authenticate checkout result, verify signature and reconcile provider status.
POST /api/webhooks/razorpay	Verify signed raw webhook body and durably accept events.
GET /api/bookings/:id/status	Authorized, minimal booking/payment/document status.
GET /api/bookings/:id/document	Authorized PDF retrieval, or short-lived signed download.


Use authenticated or securely scoped opaque booking access; a predictable booking number alone is not authorization. Apply server-side input validation, abuse protection/rate limits and appropriate CSRF protection for cookie-based sessions. Never expose secrets or full payment payloads to logs or the frontend.
8.3 Webhooks, reliability and idempotency
- Subscribe to applicable events such as payment.captured, payment.failed, order.paid and approved refund-related events. Verify X-Razorpay-Signature against the original request bytes with the separately configured webhook secret before processing. Do not verify reserialized JSON.
- Deduplicate using the gateway event identifier and database uniqueness. Handle events arriving in any order. Both checkout verification and webhook processing must use one shared reconciliation/finalization service. A failed event for an earlier payment attempt must not downgrade a later confirmed booking.
- Keep one authoritative booking record, associate multiple attempts when necessary, and protect order creation/finalization against retries and concurrent requests. Reconcile uncertain gateway responses before creating another charge opportunity; do not assume the gateway provides a universal create-order idempotency header.
- Acknowledge valid webhook events promptly after durable persistence; process document generation and email separately. Retry transient failures. Reconcile stuck or ambiguous payments against the provider through a background job or controlled admin workflow.
- A duplicate callback, repeated click, page refresh or repeated webhook must not issue duplicate bookings, documents, or emails. If a genuine duplicate charge occurs, flag it for reconciliation/refund under the approved policy.
- Use separate Test and Live keys, webhooks, records and configuration. No secret values in Git, client bundles or this plan. Use a local .env excluded from Git and deployment secret management.
Example environment variable names (not actual credentials):
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
DATABASE_URL=
APP_BASE_URL=
INVOICE_STORAGE_CONFIG=
EMAIL_PROVIDER_CONFIG=
PAYMENT_MODE=test
LIVE_PAYMENTS_ENABLED=false
8.4 Failure and recovery experience
Situation	Required customer-facing behavior
Checkout dismissed	Return to the saved review; preserve details and allow retry after checking status.
Payment declined / definitively failed	Clear message and safe retry without duplicating the booking.
Network lost / capture uncertain	“Payment confirmation pending.” Recover status; warn against paying again until resolved.
Verified capture	Confirm actual booking with the exact amount paid and reference.
Document/email delayed	Paid booking remains confirmed; document shows pending or can be retried. Do not ask the customer to pay again.
Refund processed	Show accurate refund status and update financial records/documentation as required.


9. Data model and document generation
9.1 Suggested persistent entities
Entity	Key information
Booking	Internal ID, public reference, customer details, approved offer snapshot, terms version, timestamps, booking status.
Payment attempt	Booking ID, Razorpay order/payment IDs, amount in paise, currency, status, verified timestamps, failure reason code.
Webhook event	Unique event ID, event type, received timestamp, processing state; retain only necessary secured payload data.
Billing document	Booking/payment link, unique document number, type, amount, issue date, immutable billing snapshot, private storage key, status.
Notification	Booking/document reference, destination, status, deduplication key and retry metadata.


Separate booking, payment, and billing-document states. For an advance deposit, booking confirmation does not mean the total sale is paid. Document records should have unique constraints to prevent duplicates for the same accounting event. Protect sensitive fields, restrict administrative access, back up data and define retention/deletion rules.
9.2 After-payment billing output
Generate a branded PDF on the server after verified capture, using the appropriate legally approved document type for the transaction. The word “invoice” in the product vision means the customer receives meaningful proof of the payment; it must not force a legally incorrect document type.
- For an advance/deposit, issue an appropriate booking payment receipt or receipt voucher when required, and generate the final tax invoice at the legally required time. A payment acknowledgment is not automatically a GST tax invoice.
- For a full pre-order payment, issue the applicable receipt/invoice according to the merchant's approved accounting and supply timing. Have the founder's accountant confirm the GST treatment, required particulars, numbering and any e-invoicing obligations. Do not assume GST registration, a GST rate, HSN, or tax amount.
- Prefer a GTC-generated accounting document tied to the already-captured Razorpay Standard Checkout payment. Do not create a second payable Razorpay Invoice after taking the same payment. If an alternative Razorpay Invoice-led flow is chosen, design and test it as a single payment flow, not an additional charge request.
Suggested document contents, subject to required legal fields:
- GTC brand and verified legal merchant identity, address and support contact.
- Document type, unique approved serial/numbering scheme, issue date and booking reference.
- Customer/billing details as required; avoid unnecessary age or other personal fields.
- Approved product description (no unreleased watch image or invented specifications), quantity, price breakdown, currency and applicable tax particulars.
- Amount actually paid, remaining balance if applicable, payment reference and transaction date.
- Applicable terms, refund/support details and any mandatory tax particulars such as GSTIN, HSN and place of supply if required and confirmed.
Store the PDF privately, provide an authorized Download button, and send an email copy or secure download link. Never publish invoices at guessable public URLs. Use appropriate PDF and email escaping and guard against arbitrary file/path access. Document creation and delivery must be retryable without duplicate financial records. Test PDFs should be visibly marked TEST and isolated from real numbering and records.
10. User interface acceptance requirements
10.1 Arrival and journey
- [ ] First screen looks like a branded immersive environment, not a generic card-based questionnaire.
- [ ] Customer can start immediately and identify the nature of the pre-booking and price when configured.
- [ ] At least three meaningfully different composed views/chapters, when supported by the supplied assets; no arbitrary camera spins.
- [ ] After a valid answer, the next scene and fixed image follow the authored sequence.
- [ ] Outgoing/incoming question text never overlaps; image remains visible long enough to appreciate.
- [ ] Two different names and ages produce identical approved image paths/order at corresponding stages.
- [ ] No product configurator or 3D/AI watch generation is present.
- [ ] Public assets and checkout/document/email output contain no complete unreleased product.
- [ ] Desktop pointer effects, touch feedback, Back/Edit and reduced motion work.
- [ ] Forms are usable with keyboard, mobile keyboard, and failed WebGL.
10.2 Payments and operational readiness
- [ ] Missing/unapproved commercial settings prevent real payments.
- [ ] Exact total, due-now amount, balance and policies are clear before checkout.
- [ ] Successful Razorpay Test Mode transaction is recorded and reconciled as captured.
- [ ] Test declined payment, cancellation, delayed capture, lost callback, page refresh and safe retry.
- [ ] Tampered client price or payment signature, mismatched order/payment and invalid webhook are rejected.
- [ ] Duplicate or out-of-order webhook/callback events and concurrent clicks cannot duplicate paid records/documents.
- [ ] Confirmed payment generates the approved PDF document exactly once per accounting event.
- [ ] Document download is authorized and another customer cannot access it.
- [ ] Email/document failure can be recovered without charging again.
- [ ] Refund/reconciliation handling and admin access are tested before live release.
11. Performance, accessibility and security
- Serve a fast HTML shell with progressive scene loading. Compress the panorama, use responsive approved derivatives where appropriate, preload the next image, and avoid fetching unused heavy assets.
- Limit rendering resolution and foreground complexity on mobile. Stop unnecessary rendering in hidden tabs; dispose textures, renderers, animations and listeners. Handle WebGL context loss and asset load failures.
- Target good Core Web Vitals at the 75th percentile: LCP at most 2.5 seconds, INP at most 200 ms and CLS at most 0.1. These are targets to measure, not claimed results. Test with a mid-range Android phone and a throttled connection.
- Use semantic controls, labels, clear errors, visible focus, sufficient contrast and touch targets. Announce step changes appropriately without reading decorative effects aloud. Respect reduced motion; provide controls to stop nonessential persistent motion and mute any audio.
- HTTPS, server-side validation, secure secret storage, constrained permissions, protected records, redacted logging and safe checkout integration are mandatory. Do not expose confidential source assets, personal information, environment secrets or payment records in public analytics.
- Track optional, privacy-respecting funnel events (start, step completed, review, checkout opened, verified booking) without including names, ages, email addresses or phone numbers. Measure abandonment and latency, not just animation complexity.
12. Implementation roadmap for Antigravity
Phase	Work	Exit criteria
0. Audit & checkpoint	Inspect repository, asset paths, old form/configurator, motion setting, backend and payment status. Create safe branch/checkpoint.	Document what exists, what is missing, and exact files to change.
1. Visual prototype	Build full-screen panorama + one fixed image reveal + a name-to-next-question transition. Remove obstructive demo panels.	Founder can see a working desktop/mobile preview and approve the direction.
2. Complete the journey	Remove configurator, implement approved steps, image manifest, transition controller, Back/Edit, errors and fallback.	End-to-end form preview works; all visitors see same images.
3. Booking backend	Implement validation, database, offer snapshot, private recovery access and review.	Real booking persists safely; no false success.
4. Razorpay Test Mode	Create server orders, wire checkout, verify result, add signed webhooks and reconciliation.	Test payments succeed and fail correctly; duplicates handled.
5. Billing & email	Build approved PDF template, private download, retryable email and admin reporting.	Verified test payment produces one correct test document.
6. Quality assurance	Test desktop/mobile, reduced motion, failures, security, persistence, payment races and visual timing.	Actual check results and recording/screenshots reviewed.
7. Launch readiness	Approve product assets, commercial terms, merchant/KYC, accounting, policies, domain, hosting, live gateway configuration and monitoring.	Founder explicitly approves production enablement; no test data or fake success in live.


Do not attempt to solve visual quality by adding all features at once. Get Phase 1 visually right first, then proceed through the remaining phases. Continue implementing safe test-mode work when a business input is missing; report the blocker instead of guessing or taking live payments.
13. Founder decisions and missing inputs
The following must be supplied or approved; this plan does not claim they exist:
Input	Required for
Existing project ZIP/repository and run instructions	Actual code changes and regression tests.
Original exported Gujarat panorama, permitted commercial license	Final visual environment.
Approved partial-watch PNG/JPG files, sequence and safe crops	Product reveals; public confidentiality audit.
GTC logo, approved brand wording and final legal merchant name	Branding, checkout and billing.
Confirmed form fields, age purpose and minor/consent policy	Production data collection and eligibility handling.
Pre-booking model, amount due now, total price, tax/shipping and balance terms	Accurate checkout.
Refund/cancellation rules, delivery information, support contact, privacy and terms	Transparent purchase and launch readiness.
Merchant GST/accounting decisions and document numbering	Legally appropriate PDF receipt/voucher/invoice.
Razorpay merchant activation, Test/Live access and webhook setup	Real payment integration; credentials entered securely outside this document.
Database, hosting, email and storage configuration	Reliable operations and customer delivery.


Proposed defaults in this document (palette, storyboard, timing, one-unit MVP, fields, stack and route names) are recommendations, not confirmed brand or business decisions. Do not interpret earlier AI output as founder approval.
14. Master execution prompt for Google Antigravity
Add this Markdown file to the root of the existing GTC project as GTC_MASTER_PLAN.md. Supply actual panorama and approved image assets. Then paste the following instruction into Antigravity:
Read GTC_MASTER_PLAN.md completely. Treat it as the master source of
truth for my GTC pre-booking website. It overrides conflicting earlier
prompts. Inspect the existing repository and work in it, not a parallel
demo. First report the actual framework, current form/configurator,
asset files, animation settings, backend, and payment integration.
Create a safe implementation checkpoint.

My vision is an original Gujarat-themed cinematic, interactive journey,
with one question at a time and meaningful ambient, pointer/touch and
chapter transitions that make customers curious about the product.

My watch glimpses are PREDEFINED approved PNG/JPG images of my own watch.
Do not create, generate, configure, assemble, recolour or rotate a 3D
watch. Remove all answer-driven watch logic and invented watch style,
finish, strap, wrist-size and engraving questions. Use the same fixed
image sequence for every visitor. Never expose the complete watch in any
public asset, final screen, checkout, email or billing document.

Build the Gujarat environment using my supplied 360-degree panorama
and custom WebGL/Three.js when useful. No Spline dependency. Keep the
camera at one viewpoint for a single panorama. Compose the full-screen
experience around the real fixed images and accessible HTML questions.
Do not recreate the previous two-panel static-looking layout.

Implement Phase 1 first and run it: opening, name input, one meaningful
scene change and approved image reveal. Test and capture the actual
result. Then implement the complete approved form, validation, Back/Edit,
review, reduced motion and mobile fallback according to this plan.

At the end implement Razorpay Standard Checkout in TEST MODE first:
server-owned offer and price, persisted booking, server-created order,
signature and captured-status verification, signed webhooks, duplicate
and retry protection, and a recoverable payment state.

After verified capture, issue the correct approved PDF billing document,
provide a private download, and send a confirmation email when configured.
Never create a second payable invoice for an already-paid amount.
Never confirm payment solely from a frontend callback.

Do not invent prices, tax rates, specifications, stock, delivery dates,
refund terms, eligibility requirements, merchant details or credentials.
Mark missing inputs and continue with safe development placeholders or
test mode. Keep live payments disabled until every required input is
approved and the founder explicitly authorizes production launch.

Follow the roadmap and acceptance checklist. Deliver changed files,
actual preview URL, actual assets used, desktop/mobile screenshots and
transition recording if supported, tests run with their results, missing
inputs and remaining launch blockers. Do not claim verification you did
not perform. Implement the working application, not just another plan.
15. Technical references and verification notes
These references support the technical recommendations. Check current documentation and installed versions at implementation time.
- Three.js — Backgrounds and Skyboxes: equirectangular panorama rendering.
- MDN — prefers-reduced-motion: system motion preferences.
- Razorpay — Standard Checkout integration: server order creation, checkout, signature verification and testing.
- Razorpay — Standard Checkout best practices: capture, status reconciliation and webhooks.
- Razorpay — Validate and Test Webhooks: authenticating events, handling duplicates and event ordering.
- Razorpay — Invoices: invoice-led payment collection as an alternative workflow; not a reason to request another payment after checkout.
- CBIC — CGST Act and CBIC — Invoice and voucher rules: distinction between invoicing and advance-payment documentation. Confirm current applicable rules and GTC's circumstances with the accountant before issuing live documents.
- web.dev — Web Vitals: performance targets and measurement.
Razorpay checkout, webhook and invoice documentation was consulted on 14 December 2026. This plan incorporates the earlier supplied GTC fixed-image correction and recording observations, including the unwanted configurator, repeated choice-card layout, overlapping text and visible reduced-motion label. These are requirements and review findings, not evidence that the website has been modified or that the payment/invoice system has passed tests. No project source, complete approved asset set, merchant credentials or commercial configuration was supplied for implementing and validating this master plan.
Definition of done: A visitor enters an original Gujarat-inspired world, discovers approved fixed glimpses of GTC's watch, completes a genuinely interactive yet usable pre-booking form, understands the purchase terms, pays through Razorpay, and receives a verified booking and appropriate billing document — without the complete watch ever being exposed by the website.