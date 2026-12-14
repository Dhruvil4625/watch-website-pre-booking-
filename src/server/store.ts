import { randomBytes, createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { BookingStatus, Offer } from "@/lib/checkout";
import type { ReservationFormState } from "@/types/reservation";

let connection: DatabaseSync | undefined;

export function db() {
  if (connection) return connection;
  const dir = process.env.GTC_TEST_DATA_DIR || path.join(process.cwd(), ".data", "checkout-test");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const sql = new DatabaseSync(path.join(dir, "test.sqlite"));
  sql.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS bookings (
      ref TEXT PRIMARY KEY, session TEXT UNIQUE NOT NULL, customer TEXT NOT NULL,
      offer TEXT NOT NULL, created INTEGER NOT NULL, checked INTEGER DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending', order_id TEXT UNIQUE, payment_id TEXT UNIQUE,
      captured_at INTEGER, refunded INTEGER DEFAULT 0, flagged INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS attempts (
      payment_id TEXT PRIMARY KEY, booking TEXT REFERENCES bookings(ref),
      status TEXT NOT NULL, amount INTEGER NOT NULL, updated INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, order_id TEXT, payment_id TEXT, received INTEGER, last_check INTEGER DEFAULT 0, processed INTEGER
    );
    CREATE TABLE IF NOT EXISTS documents (
      serial INTEGER PRIMARY KEY AUTOINCREMENT, booking TEXT UNIQUE REFERENCES bookings(ref),
      issued INTEGER NOT NULL, pdf BLOB, delivery TEXT DEFAULT 'queued', lease INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS limits (bucket TEXT PRIMARY KEY, expires INTEGER, hits INTEGER);
  `);
  const columns = sql.prepare("PRAGMA table_info(events)").all();
  if (!columns.some(column => column.name === "last_check")) {
    sql.exec("ALTER TABLE events ADD COLUMN last_check INTEGER DEFAULT 0");
  }
  connection = sql;
  return sql;
}

export function transaction<T>(operation: () => T): T {
  const sql = db();
  sql.exec("BEGIN IMMEDIATE");
  try {
    const result = operation();
    sql.exec("COMMIT");
    return result;
  } catch (error) {
    sql.exec("ROLLBACK");
    throw error;
  }
}

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export class CheckoutError extends Error {
  constructor(public code: number, message: string) {
    super(message);
  }
}

export interface Booking {
  ref: string;
  customer: string;
  offer: string;
  created: number;
  status: BookingStatus["status"];
  order_id: string | null;
  payment_id: string | null;
  captured_at: number | null;
  refunded: number;
  flagged: number;
}

export function findBooking(column: "ref" | "session" | "order_id", value: string) {
  return db().prepare(`SELECT * FROM bookings WHERE ${column} = ?`).get(value) as unknown as Booking | undefined;
}

export function reserve(session: string, customer: ReservationFormState, offer: Offer) {
  return transaction(() => {
    const existing = findBooking("session", session);
    if (existing) {
      if (existing.offer !== JSON.stringify(offer) || existing.customer !== JSON.stringify(customer)) {
        throw new CheckoutError(409, "This session already has a booking. Refresh to recover it.");
      }
      return { booking: existing, created: false };
    }
    const ref = "TEST-" + randomBytes(12).toString("hex");
    db().prepare("INSERT INTO bookings(ref,session,customer,offer,created) VALUES(?,?,?,?,?)")
      .run(ref, session, JSON.stringify(customer), JSON.stringify(offer), Date.now());
    return { booking: findBooking("ref", ref)!, created: true };
  });
}

export function statusOf(booking: Booking): BookingStatus {
  const pdf = db().prepare("SELECT 1 FROM documents WHERE booking=? AND pdf IS NOT NULL").get(booking.ref);
  return {
    reference: booking.ref, status: booking.status, refunded: booking.refunded,
    reviewRequired: Boolean(booking.flagged), documentReady: Boolean(pdf),
    offer: JSON.parse(booking.offer),
    customer: booking.payment_id ? undefined : JSON.parse(booking.customer),
  };
}

export function withinLimit(bucket: string, max: number) {
  const now = Date.now();
  db().prepare("DELETE FROM limits WHERE expires < ?").run(now);
  const row = db().prepare(`INSERT INTO limits VALUES (?, ?, 1)
    ON CONFLICT(bucket) DO UPDATE SET hits = hits + 1 RETURNING hits`).get(bucket, now + 60000);
  return Number(row?.hits) <= max;
}
