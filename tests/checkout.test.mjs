import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, createHmac } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const secret = () => randomBytes(32).toString("hex");
const sign = (key, body) => createHmac("sha256", key).update(body).digest("hex");
const sample = {
  merchant: "Sandbox", address: "Test location", support: "test@example.invalid",
  description: "Sample pre-booking", type: "advance_deposit", quantity: 1,
  currency: "INR", subtotal: 50000, tax: 0, shipping: 0, total: 50000, due: 10000,
  taxDetails: "Test only", balanceTerms: "Test balance", delivery: "Test delivery",
  cancellation: "Test cancellation", terms: "Sandbox only", termsVersion: "test-1", privacyVersion: "test-1",
};
const customer = {
  firstName: "મીરા", email: "sample@example.invalid", phone: "2025550134",
  city: "Surat", privacyConsent: true, marketingConsent: false,
};

test("checkout through the built Next app with isolated test providers", async t => {
  const dir = mkdtempSync(join(tmpdir(), "gtc-test-"));
  const file = join(dir, "provider.json");
  const read = () => JSON.parse(readFileSync(file));
  const save = data => writeFileSync(file, JSON.stringify(data));
  save({ count: 0, orders: [], payments: [], emails: [], emailFailure: true });
  const key = secret(), webhook = secret(), admin = secret();
  const port = 36000 + Math.floor(Math.random() * 10000);
  const base = "http://127.0.0.1:" + port;
  const child = spawn(process.execPath, ["--import", "./tests/sandbox.mjs", "node_modules/next/dist/bin/next",
    "start", "-H", "127.0.0.1", "-p", String(port)], {
    stdio: "inherit",
    env: {
      ...process.env, APP_BASE_URL: base, GTC_TEST_DATA_DIR: dir, PAYMENT_MODE: "test",
      GTC_TEST_OFFER: JSON.stringify(sample), RAZORPAY_TEST_KEY_ID: "rzp_test_" + secret(),
      RAZORPAY_TEST_KEY_SECRET: key, RAZORPAY_TEST_WEBHOOK_SECRET: webhook,
      GTC_MAINTENANCE_TOKEN: admin, RESEND_TEST_API_KEY: secret(),
    },
  });
  t.after(() => {
    child.kill();
    rmSync(dir, { recursive: true, force: true });
  });
  const url = base + "/api/checkout/";
  let response;
  for (let i = 0; i < 60; i++) {
    await delay(100);
    assert.equal(child.exitCode, null);
    response = await fetch(url + "offer").catch(() => undefined);
    if (response) break;
  }
  const cookie = response.headers.get("set-cookie").split(";")[0];
  const { offer, enabled } = await response.json();
  assert.equal(enabled, true);
  const other = (await fetch(url + "offer")).headers.get("set-cookie").split(";")[0];
  const get = (action, session = cookie) => fetch(url + action, { headers: { cookie: session } });
  const post = (action, body, session = cookie) => fetch(url + action, {
    method: "POST", body: JSON.stringify(body),
    headers: { cookie: session, origin: base, "content-type": "application/json", "x-gtc-request": "checkout" },
  });
  const sync = async () => (await (await post("sync", {})).json()).booking;
  const request = { customer, termsAccepted: true, version: offer.version };
  assert.equal((await post("start", { ...request, amount: 1 })).status, 400);
  assert.equal((await post("start", { ...request, version: "0".repeat(64) })).status, 409);
  assert.equal((await post("start", { ...request, termsAccepted: false })).status, 400);
  assert.equal((await fetch(url + "start", { method: "POST" })).status, 403);
  await Promise.all([post("start", request), post("start", request)]);
  assert.equal(read().count, 1);
  const { checkout } = await (await post("start", request)).json();
  assert.equal(checkout.amount, sample.due);
  assert.equal((await sync()).status, "ready");
  const order = checkout.order_id;
  const callback = {
    razorpay_order_id: order, razorpay_payment_id: "pay_new",
    razorpay_signature: sign(key, order + "|pay_new"),
  };
  assert.equal((await post("verify", { ...callback, razorpay_signature: secret() })).status, 400);
  assert.equal((await post("verify", { ...callback, razorpay_order_id: "order_wrong" })).status, 400);
  const payment = {
    id: "pay_new", order_id: order, amount: sample.due, currency: "INR",
    captured: false, amount_refunded: 0, status: "failed", created_at: 1700000000,
  };
  const failed = { ...payment, id: "pay_old" };
  save({ ...read(), payments: [failed] });
  assert.equal((await sync()).status, "failed");
  assert.equal((await (await post("start", request)).json()).checkout.order_id, order);
  payment.status = "authorized";
  save({ ...read(), payments: [failed, { ...payment, order_id: "order_wrong" }] });
  assert.equal((await post("verify", callback)).status, 409);
  save({ ...read(), payments: [failed, { ...payment, amount: 123 }] });
  assert.equal((await post("verify", callback)).status, 409);
  save({ ...read(), payments: [failed, payment] });
  assert.equal((await (await post("verify", callback)).json()).booking.status, "pending");
  assert.equal((await get("document")).status, 404);
  const send = (event, id, valid = true) => {
    const raw = JSON.stringify({ event, payload: { payment: { entity: payment } } }, null, 2);
    return fetch(base + "/api/webhooks/razorpay", {
      method: "POST", body: raw,
      headers: { "x-razorpay-event-id": id, "x-razorpay-signature": valid ? sign(webhook, raw) : secret() },
    });
  };
  assert.equal((await send("payment.captured", "bad", false)).status, 401);
  payment.status = "captured";
  payment.captured = true;
  save({ ...read(), payments: [failed, payment] });
  assert.equal((await sync()).status, "pending");
  const paid = { ...read().orders[0], status: "paid", amount_paid: sample.due };
  save({ ...read(), orders: [paid] });
  assert.equal((await send("payment.captured", "capture")).status, 202);
  const sql = new DatabaseSync(join(dir, "test.sqlite"));
  t.after(() => sql.close());
  const row = query => sql.prepare(query).get();
  for (let i = 0; i < 50 && !read().emails.length; i++) await delay(100);
  assert.equal(row("SELECT status FROM bookings").status, "confirmed");
  await Promise.all([send("payment.captured", "capture"), send("payment.failed", "late"),
    post("verify", callback), post("verify", callback)]);
  assert.equal((await sync()).status, "confirmed");
  assert.equal(row("SELECT count(*) n FROM events").n, 2);
  assert.equal(row("SELECT count(*) n FROM documents").n, 1);
  assert.equal(row("SELECT count(*) n FROM bookings").n, 1);
  assert.equal(row("SELECT count(*) n FROM attempts").n, 2);
  assert.equal((await get("document", other)).status, 404);
  assert.equal((await get("status", other)).status, 404);
  const pdf = Buffer.from(await (await get("document")).arrayBuffer());
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  assert.equal(read().emails.length, 1);
  save({ ...read(), emailFailure: false });
  sql.exec("UPDATE documents SET lease=0");
  const maintain = token => fetch(base + "/api/maintenance", {
    method: "POST", headers: { authorization: "Bearer " + token },
  });
  assert.equal((await maintain("invalid")).status, 403);
  assert.equal((await maintain(admin)).status, 200);
  assert.equal(row("SELECT delivery FROM documents").delivery, "sent");
  assert.equal(read().emails.length, 2);
  assert.equal(new Set(read().emails).size, 1);
  assert.deepEqual(Buffer.from(await (await get("document")).arrayBuffer()), pdf);
  payment.amount_refunded = sample.due;
  payment.status = "refunded";
  save({ ...read(), payments: [failed, payment] });
  assert.equal((await sync()).refunded, sample.due);
  save({ ...read(), payments: [failed, payment, { ...payment, id: "pay_extra" }], timeout: true });
  assert.equal((await sync()).reviewRequired, true);
  assert.equal((await post("start", request, other)).status, 503);
  assert.equal((await (await post("start", request, other)).json()).checkout.order_id, "order_test2");
  assert.equal(read().count, 2);
});
