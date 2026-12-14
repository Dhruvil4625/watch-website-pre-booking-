import { db, findBooking } from "./store";
import { fetchPayment } from "./razorpay";
import { reconcile } from "./reconcile";
import { processDocument } from "./billing";

export async function processEvent(id: string) {
  const sql = db();
  const event = sql.prepare("SELECT * FROM events WHERE id=? AND processed IS NULL").get(id);
  if (!event) return;
  const payment = event.payment_id ? String(event.payment_id) : undefined;
  const order = event.order_id || (payment && (await fetchPayment(payment)).order_id);
  if (!order) return;
  const booking = findBooking("order_id", String(order));
  if (!booking) return;
  const result = await reconcile(booking, payment);
  if (event.kind === "refund.processed" && !result.refunded) return;
  if ((event.kind === "payment.captured" || event.kind === "order.paid") && !result.payment_id) return;
  sql.prepare("UPDATE events SET processed=? WHERE id=?").run(Date.now(), id);
  await processDocument(booking.ref);
}

export async function runMaintenance() {
  const sql = db();
  let pending = 0;
  for (const event of sql.prepare("SELECT id FROM events WHERE processed IS NULL ORDER BY last_check, received LIMIT 20").all()) {
    try {
      await processEvent(String(event.id));
    } catch {
      pending++;
    } finally {
      // Move unresolved events behind newer work so one stale order cannot block the queue.
      sql.prepare("UPDATE events SET last_check=? WHERE id=? AND processed IS NULL")
        .run(Date.now(), String(event.id));
    }
  }
  const stale = sql.prepare(`SELECT ref FROM bookings WHERE status!='confirmed' AND checked < ?
    ORDER BY checked LIMIT 20`).all(Date.now() - 30000);
  for (const row of stale) {
    try {
      await reconcile(findBooking("ref", String(row.ref))!);
    } catch {
      sql.prepare("UPDATE bookings SET checked=? WHERE ref=?").run(Date.now(), row.ref);
      pending++;
    }
  }
  const jobs = sql.prepare("SELECT booking FROM documents WHERE lease<=? AND delivery='queued' LIMIT 20").all(Date.now());
  for (const job of jobs) await processDocument(String(job.booking));
  return {
    failedChecks: pending,
    pendingEvents: sql.prepare("SELECT count(*) AS count FROM events WHERE processed IS NULL").get()?.count,
    unresolvedOrders: sql.prepare("SELECT ref FROM bookings WHERE order_id IS NULL").all(),
    flagged: sql.prepare("SELECT ref FROM bookings WHERE flagged=1").all(),
    documentStates: sql.prepare("SELECT delivery,count(*) AS count FROM documents GROUP BY delivery").all(),
  };
}
