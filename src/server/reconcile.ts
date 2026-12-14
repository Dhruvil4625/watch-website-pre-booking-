import { db, findBooking, transaction, CheckoutError, type Booking } from "./store";
import { fetchPayment, paymentsForOrder, resolveOrder, type Payment } from "./razorpay";

function bindPayment(booking: Booking, payment: Payment) {
  if (payment.order_id !== booking.order_id || payment.amount !== JSON.parse(booking.offer).due ||
      payment.amount_refunded > payment.amount) {
    throw new CheckoutError(409, "Payment could not be matched to this booking.");
  }
}

// Browser callbacks, webhook events, scheduled checks and retries all take this path.
export async function reconcile(booking: Booking, expectedPayment?: string, create = false) {
  const order = await resolveOrder(booking, create);
  if (!booking.order_id) {
    db().prepare("UPDATE bookings SET order_id=? WHERE ref=? AND order_id IS NULL").run(order.id, booking.ref);
    booking = findBooking("ref", booking.ref)!;
    if (booking.order_id !== order.id) throw new CheckoutError(409, "Order already assigned.");
  }

  const payments = create && order.status === "created" ? [] : await paymentsForOrder(order.id);
  if (expectedPayment) {
    const checked = await fetchPayment(expectedPayment);
    const index = payments.findIndex(p => p.id === checked.id);
    if (index < 0) payments.push(checked);
    else payments[index] = checked;
  }
  for (const payment of payments) bindPayment(booking, payment);
  const paid = payments.filter(p => p.captured && (p.status === "captured" || p.status === "refunded"));
  const canConfirm = order.status === "paid" && order.amount_paid === order.amount && paid.length > 0;

  return transaction(() => {
    const sql = db();
    const current = findBooking("ref", booking.ref)!;
    for (const payment of payments) {
      sql.prepare(`INSERT INTO attempts VALUES(?,?,?,?,?) ON CONFLICT(payment_id)
        DO UPDATE SET status=excluded.status, updated=excluded.updated
        WHERE attempts.booking=excluded.booking AND attempts.status!='refunded'
          AND (attempts.status!='captured' OR excluded.status='refunded')
          AND (attempts.status!='failed' OR excluded.status IN ('captured','refunded'))`)
        .run(payment.id, booking.ref, payment.status, payment.amount, Date.now());
    }
    if (canConfirm && !current.payment_id) {
      const captured = paid[0];
      sql.prepare(`UPDATE bookings SET status='confirmed', payment_id=?, captured_at=?, refunded=?
        WHERE ref=? AND payment_id IS NULL`).run(captured.id, Date.now(), captured.amount_refunded, booking.ref);
      sql.prepare("INSERT INTO documents(booking,issued) VALUES (?,?) ON CONFLICT(booking) DO NOTHING")
        .run(booking.ref, Date.now());
    } else if (!current.payment_id) {
      const unsettled = sql.prepare(`SELECT 1 FROM attempts WHERE booking=? AND status != 'failed'`).get(booking.ref);
      const pending = unsettled || order.amount_paid !== 0 || order.status === "paid" ||
        (order.status === "attempted" && !payments.length);
      const state = pending ? "pending" : payments.length ? "failed" : "ready";
      sql.prepare("UPDATE bookings SET status=? WHERE ref=?").run(state, booking.ref);
    }
    if (paid.length > 1 || order.amount_paid > order.amount) {
      sql.prepare("UPDATE bookings SET flagged=1 WHERE ref=?").run(booking.ref);
    }
    for (const payment of paid) {
      sql.prepare(`UPDATE bookings SET refunded=max(refunded,?) WHERE ref=? AND payment_id=?`)
        .run(payment.amount_refunded, booking.ref, payment.id);
      sql.prepare("UPDATE bookings SET flagged=1 WHERE ref=? AND payment_id<>?").run(booking.ref, payment.id);
    }
    sql.prepare("UPDATE bookings SET checked=? WHERE ref=?").run(Date.now(), booking.ref);
    return findBooking("ref", booking.ref)!;
  });
}
