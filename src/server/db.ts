import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS launch_notifications (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  privacy_version TEXT NOT NULL,
  requested_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  booking_reference TEXT NOT NULL UNIQUE,
  access_token_hash TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  age_bracket TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  city TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  address_state TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  privacy_consent INTEGER NOT NULL,
  privacy_notice_version TEXT NOT NULL,
  marketing_consent INTEGER NOT NULL,
  terms_accepted INTEGER NOT NULL,
  terms_version TEXT NOT NULL,
  offer_snapshot_json TEXT NOT NULL,
  amount_due_paise INTEGER NOT NULL,
  amount_paid_paise INTEGER NOT NULL DEFAULT 0,
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('test', 'live')),
  booking_status TEXT NOT NULL CHECK (
    booking_status IN (
      'DRAFT_SAVED',
      'PAYMENT_PENDING',
      'CAPTURE_PENDING',
      'CONFIRMED',
      'PAYMENT_FAILED',
      'REFUNDED'
    )
  ),
  razorpay_order_id TEXT UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  confirmed_at TEXT
);

CREATE TABLE IF NOT EXISTS payment_attempts (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL REFERENCES bookings(id),
  razorpay_order_id TEXT NOT NULL,
  razorpay_payment_id TEXT UNIQUE,
  amount_paise INTEGER NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('ORDER_CREATED', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUNDED')
  ),
  failure_code TEXT,
  failure_description TEXT,
  verified_via TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  captured_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_payment_attempts_booking
  ON payment_attempts(booking_id);
CREATE INDEX IF NOT EXISTS idx_payment_attempts_order
  ON payment_attempts(razorpay_order_id);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  processing_state TEXT NOT NULL CHECK (
    processing_state IN ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED')
  ),
  error_message TEXT,
  received_at TEXT NOT NULL,
  processed_at TEXT
);

CREATE TABLE IF NOT EXISTS billing_documents (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL REFERENCES bookings(id),
  payment_id TEXT NOT NULL UNIQUE,
  document_number TEXT NOT NULL UNIQUE,
  document_type TEXT NOT NULL CHECK (
    document_type IN ('ADVANCE_PAYMENT_RECEIPT', 'PREORDER_RECEIPT')
  ),
  is_test_document INTEGER NOT NULL,
  amount_paise INTEGER NOT NULL,
  currency TEXT NOT NULL,
  billing_snapshot_json TEXT NOT NULL,
  storage_rel_path TEXT NOT NULL,
  issued_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS document_sequences (
  series_key TEXT PRIMARY KEY,
  next_seq INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL REFERENCES bookings(id),
  dedup_key TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('PENDING', 'SENT', 'SKIPPED_NOT_CONFIGURED', 'FAILED')
  ),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  sent_at TEXT
);
`;

declare global {
  var __gtcSqliteDb: { path: string; instance: DatabaseSync } | undefined;
}

function resolveDatabasePath(): string {
  const configured = process.env.DATABASE_PATH?.trim() || process.env.DATABASE_URL?.trim();
  if (configured && !configured.includes("://")) {
    return path.isAbsolute(configured)
      ? configured
      : path.join(/*turbopackIgnore: true*/ process.cwd(), configured);
  }
  return path.join(process.cwd(), ".data", "gtc-bookings.sqlite");
}

export function getDb(): DatabaseSync {
  const dbPath = resolveDatabasePath();
  if (globalThis.__gtcSqliteDb?.path === dbPath) {
    return globalThis.__gtcSqliteDb.instance;
  }

  mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA_SQL);
  // A lease prevents the verify route and the webhook from mailing the same
  // receipt at once, including when Next loads them in separate workers.
  if (!db.prepare("SELECT 1 FROM pragma_table_info('notifications') WHERE name='attempt_at'").get()) {
    db.exec("ALTER TABLE notifications ADD COLUMN attempt_at TEXT");
  }

  globalThis.__gtcSqliteDb = { path: dbPath, instance: db };
  return db;
}

export function withWriteTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE;");
  try {
    const result = fn(db);
    db.exec("COMMIT;");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      // Ignore rollback errors after fatal sqlite errors.
    }
    throw err;
  }
}
