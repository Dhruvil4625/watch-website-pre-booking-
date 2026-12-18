// Loaded only inside the disposable Next server launched by checkout.test.mjs.
// No gateway, email or browser request in this fixture uses a merchant account.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const file = join(process.env.GTC_TEST_DATA_DIR, "provider.json");
const original = globalThis.fetch;
globalThis.fetch = async (input, options) => {
  const url = new URL(typeof input === "string" ? input : input.url);
  if (url.hostname === "receipt.example.invalid") {
    const data = JSON.parse(readFileSync(file));
    const payload = JSON.parse(options.body);
    data.emails.push({ ...payload, key: options.headers["Idempotency-Key"] });
    writeFileSync(file, JSON.stringify(data));
    return Response.json({ ok: !data.emailFailure }, { status: data.emailFailure ? 503 : 200 });
  }
  if (url.hostname !== "api.razorpay.com" && url.hostname !== "api.resend.com") {
    return original(input, options);
  }
  const data = JSON.parse(readFileSync(file));
  const save = () => writeFileSync(file, JSON.stringify(data));
  if (url.hostname === "api.resend.com") {
    data.emails.push(options.headers["Idempotency-Key"]);
    save();
    return Response.json({ id: "test-delivery" }, { status: data.emailFailure ? 503 : 200 });
  }
  if (url.pathname === "/v1/orders" && options.method === "POST") {
    const order = {
      ...JSON.parse(options.body), id: "order_test" + ++data.count, amount_paid: 0, status: "created",
    };
    data.orders.push(order);
    save();
    if (data.timeout) throw new Error("Lost response");
    return Response.json(order);
  }
  if (url.pathname === "/v1/orders") return Response.json({ items: data.orders });
  const [, , resource, id, action] = url.pathname.split("/");
  if (resource === "payments") return Response.json(data.payments.find(p => p.id === id) ?? {});
  if (action === "payments") return Response.json({ items: data.payments.filter(p => p.order_id === id) });
  return Response.json(data.orders.find(o => o.id === id) ?? {});
};
