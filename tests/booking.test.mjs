import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, createHmac } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync, rmSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

const secret = () => randomBytes(32).toString("hex");
const customer = {
  firstName: "મીરા", email: "sample@example.invalid", phone: "9876543210", ageBracket: "18+",
  addressLine1: "12 Test Street", city: "સુરત", state: "ગુજરાત", postalCode: "395007",
  privacyConsent: true, marketingConsent: false, termsAccepted: true,
};

async function fixture(t, configured = true) {
  const dir = mkdtempSync(join(tmpdir(), "gtc-bookings-"));
  const dbPath = join(dir, "bookings.sqlite");
  const documents = join(dir, "documents");
  const file = join(dir, "provider.json");
  const read = () => JSON.parse(readFileSync(file));
  const save = data => writeFileSync(file, JSON.stringify(data));
  save({ count: 0, orders: [], payments: [], emails: [] });
  const key = secret(), webhook = secret();
  let child, base;
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const done = once(child, "exit");
      child.kill();
      await done;
    }
  }
  t.after(async () => { await stop(); rmSync(dir, { recursive: true, force: true }); });
  async function start(due = "100000") {
    await stop();
    const port = 19000 + Math.floor(Math.random() * 12000);
    base = `http://127.0.0.1:${port}/api/`;
    child = spawn(process.execPath, ["--import", "./tests/sandbox.mjs", "node_modules/next/dist/bin/next",
      "start", "-H", "127.0.0.1", "-p", String(port)], {
      stdio: "inherit",
      env: {
        PATH: process.env.PATH, HOME: process.env.HOME, NEXT_TELEMETRY_DISABLED: "1",
        GTC_TEST_DATA_DIR: dir, INVOICE_STORAGE_DIR: documents, DATABASE_PATH: dbPath,
        PAYMENT_MODE: "test", LIVE_PAYMENTS_ENABLED: "false", GTC_TEST_DEPOSIT_PAISE: due,
        GTC_AMOUNT_DUE_NOW_PAISE: "", GTC_FULL_PRICE_PAISE: "500000", GTC_BOOKING_TYPE: "advance_deposit",
        GTC_REFUND_POLICY: "This is a long cancellation policy. ".repeat(8) + "End of policy.",
        RAZORPAY_API_BASE_URL: "https://api.razorpay.com/v1",
        RAZORPAY_KEY_ID: configured ? "rzp_test_" + secret() : "",
        RAZORPAY_KEY_SECRET: key, RAZORPAY_WEBHOOK_SECRET: webhook,
        GMAIL_USER: "", GMAIL_APP_PASSWORD: "", EMAIL_WEBHOOK_URL: "", GOOGLE_SHEETS_WEBHOOK_URL: "",
        NEXT_PUBLIC_SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
      },
    });
    for (let i = 0; i < 120; i++) {
      await delay(100);
      assert.equal(child.exitCode, null);
      const res = await fetch(base + "offer").catch(() => undefined);
      if (res?.ok) return (await res.json()).offer;
    }
    assert.fail("Next server did not become ready");
  }
  const request = (path, body, token, method = "POST") => fetch(base + path, {
    method: body ? method : "GET", body: body ? JSON.stringify(body) : undefined,
    headers: { "Content-Type": "application/json", ...(token && { "x-booking-token": token }) },
  });
  const send = async (...args) => (await request(...args)).json();
  const offer = await start();
  const payload = { ...customer, termsVersion: offer.termsVersion, offerVersion: offer.version };
  return { offer, start, send, request, read, save, key, payload, documents, dbPath };
}

test("unavailable checkout accepts only consenting adults on the separate launch list", async t => {
  const { offer, send, payload, dbPath } = await fixture(t, false);
  assert.equal(offer.checkoutEnabled, false);
  assert.equal((await send("bookings", payload)).code, "CHECKOUT_UNAVAILABLE");
  const signup = { adult: true, email: customer.email, consent: true };
  assert.equal((await send("launch", { ...signup, adult: false })).ok, false);
  assert.equal((await send("launch", { ...signup, consent: false })).ok, false);
  assert.equal((await send("launch", signup)).ok, true);
  assert.equal((await send("launch", signup)).ok, true);
  const db = new DatabaseSync(dbPath, { readOnly: true });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM bookings").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM launch_notifications").get().n, 1);
  db.close();
});

test("reviewed offer survives restarts and rejects repricing before checkout", async t => {
  const { send, start, payload, read } = await fixture(t);
  const booking = await send("bookings", payload);
  const offer = await start("120000");
  assert.notEqual(offer.version, payload.offerVersion);
  assert.equal((await send("bookings", payload)).code, "OFFER_CHANGED");
  const { bookingId, bookingToken, revision } = booking;
  const startOrder = (version, rev) => send("payments/create-order", { bookingId, revision: rev, offerVersion: version }, bookingToken);
  assert.equal((await startOrder(payload.offerVersion, revision)).code, "OFFER_CHANGED");
  assert.equal(read().count, 0);
  const updated = await send("bookings", { ...payload, bookingId, revision, offerVersion: offer.version }, bookingToken, "PATCH");
  assert.equal((await startOrder(offer.version, updated.revision)).amountPaise, 120000);
});

test("customer form, failed attempt, corrected retry, capture, private Gujarati receipt and recovery", async t => {
  const { offer, send, request, read, save, key, payload, documents, dbPath, start } = await fixture(t);
  assert.equal(offer.checkoutEnabled, true);
  for (const bad of [{ ageBracket: "under-18" }, { privacyConsent: false }, { termsAccepted: false },
    { postalCode: "1234" }, { postalCode: "012345" }, { termsVersion: "wrong" }, { phone: "abc9876543210" }]) {
    assert.equal((await send("bookings", { ...payload, ...bad })).ok, false);
  }
  const { bookingId, bookingToken, revision } = await send("bookings", payload);
  const statusPath = "bookings/" + bookingId + "/status";
  const documentPath = "bookings/" + bookingId + "/document";
  const status = () => send(statusPath, null, bookingToken);
  const order = rev => send("payments/create-order", { bookingId, revision: rev, offerVersion: offer.version }, bookingToken);
  const patch = (rev, token) => send("bookings", {
    ...payload, bookingId, revision: rev, addressLine1: "42 નવી શેરી", email: "corrected@example.invalid",
  }, token, "PATCH");
  assert.equal((await request(statusPath)).status, 401);
  assert.equal((await patch(revision, "wrong")).ok, false);
  assert.equal((await request(documentPath, null, bookingToken)).status, 409);
  const pair = await Promise.all([order(revision), order(revision)]);
  const initial = pair.find(item => item.ok);
  assert.equal(read().count, 1);
  assert.ok(initial?.orderId, JSON.stringify(pair));
  const data = read();
  const attempt = { id: "pay_failed", order_id: initial.orderId, amount: initial.amountPaise, currency: "INR", status: "failed" };
  data.payments.push(attempt);
  save(data);
  const verify = payment => send("payments/verify", {
    bookingId, razorpayOrderId: initial.orderId, razorpayPaymentId: payment.id,
    razorpaySignature: createHmac("sha256", key).update(initial.orderId + "|" + payment.id).digest("hex"),
  }, bookingToken);
  assert.equal((await verify(attempt)).status, "PAYMENT_FAILED");
  assert.equal((await patch(revision, bookingToken)).code, "STATUS_CHANGED");
  const failure = await status();
  assert.equal(failure.canRetry, true);
  const edited = await patch(failure.revision, bookingToken);
  assert.equal(edited.ok, true, JSON.stringify(edited));
  const retry = await order(edited.revision);
  assert.equal(retry.orderId, initial.orderId);
  assert.equal(retry.prefill.email, "corrected@example.invalid");
  assert.equal(read().count, 1);
  assert.equal((await status()).details.addressLine1, "42 નવી શેરી");

  const paid = { ...attempt, id: "pay_success", status: "authorized" };
  data.payments.push(paid);
  save(data);
  assert.equal((await verify(paid)).status, "CAPTURE_PENDING");
  const pending = await status();
  assert.equal(pending.canRetry, false);
  assert.equal((await patch(pending.revision, bookingToken)).ok, false);
  assert.equal((await order(pending.revision)).ok, false);

  paid.status = "captured";
  data.orders[0].amount_paid = paid.amount;
  data.orders[0].status = "paid";
  save(data);
  const recovered = await status();
  assert.equal(recovered.bookingStatus, "CONFIRMED");
  assert.equal(recovered.razorpayPaymentId, paid.id);
  assert.equal((await verify(paid)).documentNumber, recovered.documentNumber);
  assert.equal((await verify(paid)).documentNumber, recovered.documentNumber);
  assert.equal((await patch(recovered.revision, bookingToken)).ok, false);
  assert.equal((await request(documentPath + "?token=" + bookingToken)).status, 401);
  const pdf = await request(documentPath, null, bookingToken);
  assert.equal(pdf.headers.get("content-type"), "application/pdf");
  const bytes = Buffer.from(await pdf.arrayBuffer());
  assert.match(bytes.toString("latin1"), /NotoSansGujarati/);
  const result = spawnSync("pdftotext", ["-", "-"], { input: bytes, encoding: "utf8" });
  if (!result.error) {
    for (const text of ["મીરા", "સુરત", "ગુજરાત", "End of policy."]) assert.ok(result.stdout.includes(text), result.stdout);
  }
  const db = new DatabaseSync(dbPath, { readOnly: true });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM billing_documents").get().n, 1);
  db.close();
  await start();
  assert.equal((await status()).documentNumber, recovered.documentNumber);
  unlinkSync(join(documents, recovered.documentNumber + ".pdf"));
  assert.equal((await request(documentPath, null, bookingToken)).headers.get("content-type"), "application/pdf");

  // Simulate a closed checkout tab. No callback, webhook or locally known payment ID.
  const lost = await send("bookings", payload);
  const another = await send("payments/create-order", {
    bookingId: lost.bookingId, revision: lost.revision, offerVersion: offer.version,
  }, lost.bookingToken);
  const state = read();
  const providerOrder = state.orders.find(order => order.id === another.orderId);
  providerOrder.status = "paid";
  providerOrder.amount_paid = providerOrder.amount;
  state.payments.push({ ...paid, id: "pay_no_callback", order_id: another.orderId });
  save(state);
  const resultAfterClose = await send("bookings/" + lost.bookingId + "/status", null, lost.bookingToken);
  assert.equal(resultAfterClose.bookingStatus, "CONFIRMED");
  assert.equal(resultAfterClose.razorpayPaymentId, "pay_no_callback");
});
