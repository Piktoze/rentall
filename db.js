import {inspectListingIntakeStorage,isProductionListingIntake} from './modules/listing-intake-storage.js';
import {listingIntakeAccess} from './modules/listing-intake-access.js';
import {listingIntakeInitialPassword} from './modules/listing-intake-admin.js';
import {commercialCutoverFreezeEnabled,prepareFrozenCatalog} from './modules/commercial-cutover-freeze.js';
import {backupWrites} from './modules/backup-write-coordinator.js';
import crypto from 'crypto';
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'node:fs';
import { fileURLToPath } from 'url';
import {assertProductionConfig,assertProductionStorage,isDeploymentEnvironment,isStagingEnvironment,runtimeConfig} from './config.js';
import {supplierResponseSchedule,supplierTimezoneForListing} from './modules/supplier-response-clock-v187.js';
import {installStripeRentalDisputes} from './modules/stripe-rental-disputes.js';
import {installSctPaymentSettlements} from './modules/sct-test-payment-settlement.js';
import {installSctBookingBindings} from './modules/sct-booking-binding.js';
import {installStripeDirectChargeSchema} from './modules/stripe-connect-store-v195.js';
import {installSupplierPricingSchema} from './modules/pricing-store-v194.js';
import {COMMERCIAL_FULL_REFUND_POLICY,policyVersion,refundFromBooking} from './modules/cancellation-policy-v197.js';
import {validateAtomicBookingWindow} from './modules/atomic-booking-validation-v285.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

assertProductionConfig();
assertProductionStorage();
const dbPath = runtimeConfig.database.path || process.env.DB_PATH || path.join(__dirname, 'rentinorbit.sqlite');
export const REQUIRED_SCHEMA_VERSION=184;

const listingIntakeOnly = process.env.RENTINORBIT_LISTING_INTAKE_ONLY === 'true';
if (listingIntakeOnly) {
  const fail = code => { throw Object.assign(new Error(code), {code}); };
  const env = process.env;
  listingIntakeAccess(env);
  const storage = inspectListingIntakeStorage(env);
  if (env.RENTINORBIT_CATALOG_ONLY !== 'false' ||
      env.EMAIL_PROVIDER !== 'resend' || (env.EMAIL_WORKER_ENABLED !== 'true' && !isProductionListingIntake(env)) ||
      !/^re_[A-Za-z0-9_-]{8,}$/.test(env.RESEND_API_KEY || '') ||
      dbPath !== storage.db || runtimeConfig.uploadsDir !== storage.uploads) {
    fail('LISTING_INTAKE_RUNTIME_CONFIG_INVALID');
  }
  if (!fs.readFileSync('/proc/self/mountinfo', 'utf8').split('\n').some(line => line.split(' ')[4] === '/data')) {
    fail('LISTING_INTAKE_VOLUME_NOT_MOUNTED');
  }
  if (fs.statSync(storage.db).size === 0) {
    if (env.LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED !== 'true' ||
        fs.existsSync(storage.db + '-wal') || fs.existsSync(storage.db + '-shm')) {
      fail('LISTING_INTAKE_DB_BOOTSTRAP_NOT_APPROVED');
    }
    listingIntakeInitialPassword(env);
  } else {
    const current = new Database(storage.db, {readonly:true, fileMustExist:true});
    try {
      const migration = current.prepare('SELECT MAX(version) AS version FROM schema_migrations').get();
      const admin = current.prepare('SELECT role FROM app_users WHERE email=? COLLATE NOCASE').get('info@rentinorbit.com');
      if (migration.version !== REQUIRED_SCHEMA_VERSION || admin?.role !== 'admin') {
        fail('LISTING_INTAKE_EXISTING_DATABASE_REQUIRES_REVIEW');
      }
    } finally {
      current.close();
    }
  }
} else if (dbPath !== ':memory:') {
  fs.mkdirSync(path.dirname(dbPath), {recursive:true});
}
export const frozenCatalog = commercialCutoverFreezeEnabled()
 ? await prepareFrozenCatalog({openReadOnly:file=>new Database(file,{readonly:true,fileMustExist:true}),
   database:dbPath,uploads:runtimeConfig.uploadsDir}) : null;
export const db = backupWrites.guardDatabase(new Database(frozenCatalog?.database||dbPath, {fileMustExist:listingIntakeOnly}));

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');
db.pragma('synchronous = NORMAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  INSERT OR IGNORE INTO schema_migrations(version,name) VALUES(146,'rc44-production-foundation');
`);

export const databaseRuntime=Object.freeze({driver:'sqlite',source:runtimeConfig.database.source,path:dbPath,persistent:!['default-local','private-test'].includes(runtimeConfig.database.source)});
export function checkDatabase(){
  try{
    const row=db.prepare('SELECT 1 AS ok').get();
    const migration=db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get();
    return {ok:row?.ok===1,migrationVersion:Number(migration?.version||0),driver:'sqlite',source:databaseRuntime.source,persistent:databaseRuntime.persistent};
  }catch{return {ok:false,migrationVersion:0,driver:'sqlite',source:databaseRuntime.source,persistent:databaseRuntime.persistent}}
}

export function closeDatabase(){
  if(db.open){db.pragma('wal_checkpoint(TRUNCATE)');db.close();}
  if(frozenCatalog?.source.open)frozenCatalog.source.close();
}

db.exec(`
  CREATE TABLE IF NOT EXISTS webhook_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT NOT NULL UNIQUE,
    event_type TEXT NOT NULL,
    stripe_account TEXT,
    source TEXT NOT NULL DEFAULT 'stripe',
    received_at TEXT NOT NULL,
    processing_started_at TEXT,
    processed_at TEXT,
    status TEXT NOT NULL DEFAULT 'received',
    error_message TEXT,
    payload_json TEXT,
    attempt_count INTEGER NOT NULL DEFAULT 1
  );

  CREATE INDEX IF NOT EXISTS idx_webhook_events_received_at
    ON webhook_events(received_at DESC);

  CREATE INDEX IF NOT EXISTS idx_webhook_events_type
    ON webhook_events(event_type);

  CREATE INDEX IF NOT EXISTS idx_webhook_events_status
    ON webhook_events(status);
`);


db.exec(`
  CREATE TABLE IF NOT EXISTS rental_listings (
    listing_id TEXT PRIMARY KEY,
    owner_email TEXT,
    title TEXT NOT NULL,
    total_quantity INTEGER NOT NULL CHECK(total_quantity >= 0)
  );

  CREATE TABLE IF NOT EXISTS rental_bookings (
    booking_id TEXT PRIMARY KEY,
    listing_id TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    status TEXT NOT NULL DEFAULT 'confirmed',
    created_at TEXT NOT NULL,
    FOREIGN KEY(listing_id) REFERENCES rental_listings(listing_id)
  );

  CREATE INDEX IF NOT EXISTS idx_rental_bookings_listing_dates
    ON rental_bookings(listing_id, start_date, end_date);

  CREATE INDEX IF NOT EXISTS idx_rental_bookings_status
    ON rental_bookings(status);
`);

// Forward-compatible columns for lifecycle / audit data.
for (const sql of [
  `ALTER TABLE rental_bookings ADD COLUMN updated_at TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN cancelled_at TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN returned_at TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN cancellation_reason TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN customer_name TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN customer_email TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN customer_phone TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN accommodation_name TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN delivery_city TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN delivery_address TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN room_number TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN contact_person TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN delivery_instructions TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN order_value REAL`,
  `ALTER TABLE rental_bookings ADD COLUMN customer_legal_kind TEXT NOT NULL DEFAULT 'individual'`,
  `ALTER TABLE rental_bookings ADD COLUMN customer_company_name TEXT`
]) {
  try { db.exec(sql); } catch (err) {
    if (!String(err.message).includes('duplicate column name')) throw err;
  }
}


// V33: run all schema migrations BEFORE any statement that references
// the migrated columns. This avoids "no such column" errors at import time.
for (const sql of [
  `ALTER TABLE rental_listings ADD COLUMN cancellation_policy TEXT DEFAULT 'moderate'`,
  `ALTER TABLE rental_listings ADD COLUMN moderation_status TEXT DEFAULT 'active'`,
  `ALTER TABLE rental_listings ADD COLUMN data_json TEXT`,
  `ALTER TABLE rental_listings ADD COLUMN created_at TEXT`,
  `ALTER TABLE rental_listings ADD COLUMN updated_at TEXT`,
  `ALTER TABLE rental_listings ADD COLUMN lifecycle_status TEXT DEFAULT 'active'`,
  `ALTER TABLE rental_listings ADD COLUMN availability_confirmed_at TEXT`,
  `ALTER TABLE rental_listings ADD COLUMN booking_mode TEXT DEFAULT 'request'`,
  `ALTER TABLE rental_listings ADD COLUMN supplier_response_hours INTEGER DEFAULT 4`,

  `ALTER TABLE rental_bookings ADD COLUMN expires_at TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN stripe_refund_id TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN refund_status TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN refund_amount REAL`,
  `ALTER TABLE rental_bookings ADD COLUMN return_condition TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN return_notes TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN payment_token_hash TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN guest_access_revoked_at TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN stripe_payment_intent_id TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN payment_status TEXT DEFAULT 'unpaid'`,
  `ALTER TABLE rental_bookings ADD COLUMN platform_fee_amount REAL`,
  `ALTER TABLE rental_bookings ADD COLUMN supplier_amount REAL`,
  `ALTER TABLE rental_bookings ADD COLUMN security_deposit_amount REAL DEFAULT 0`,
  `ALTER TABLE rental_bookings ADD COLUMN security_deposit_status TEXT DEFAULT 'not_required'`,
  `ALTER TABLE rental_bookings ADD COLUMN security_deposit_resolution TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN security_deposit_resolved_at TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN security_deposit_payment_intent_id TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN security_deposit_provider_status TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN payment_provider TEXT DEFAULT 'stripe'`,
  `ALTER TABLE rental_bookings ADD COLUMN payout_status TEXT DEFAULT 'not_ready'`,
  `ALTER TABLE rental_bookings ADD COLUMN payout_amount REAL DEFAULT 0`,
  `ALTER TABLE rental_bookings ADD COLUMN payout_reference TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN payout_ready_at TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN payout_completed_at TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN supplier_response_due_at TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN supplier_reminder_stage INTEGER DEFAULT 0`,
  `ALTER TABLE rental_bookings ADD COLUMN supplier_responded_at TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN supplier_auto_declined_at TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN rental_start_at TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN rental_start_time TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN rental_time_zone TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN cancellation_policy_snapshot TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN cancellation_policy_version TEXT`
]) {
  try { db.exec(sql); } catch (err) {
    if (!String(err.message).includes('duplicate column name')) throw err;
  }
}

const insertEventStmt = db.prepare(`
  INSERT INTO webhook_events (
    event_id, event_type, stripe_account, source, received_at,
    status, payload_json, attempt_count
  )
  VALUES (
    @event_id, @event_type, @stripe_account, @source, @received_at,
    @status, @payload_json, 1
  )
`);

const incrementDuplicateStmt = db.prepare(`
  UPDATE webhook_events
  SET attempt_count = attempt_count + 1
  WHERE event_id = ?
`);

const getEventStmt = db.prepare(`
  SELECT
    id,
    event_id AS eventId,
    event_type AS type,
    stripe_account AS account,
    source,
    received_at AS receivedAt,
    processing_started_at AS processingStartedAt,
    processed_at AS processedAt,
    status,
    error_message AS error,
    attempt_count AS attemptCount
  FROM webhook_events
  WHERE event_id = ?
`);

const markProcessingStmt = db.prepare(`
  UPDATE webhook_events
  SET status = 'processing',
      processing_started_at = @processing_started_at,
      error_message = NULL
  WHERE event_id = @event_id
`);

const markProcessedStmt = db.prepare(`
  UPDATE webhook_events
  SET status = 'processed',
      processed_at = @processed_at,
      error_message = NULL
  WHERE event_id = @event_id
`);

const markFailedStmt = db.prepare(`
  UPDATE webhook_events
  SET status = 'failed',
      processed_at = @processed_at,
      error_message = @error_message
  WHERE event_id = @event_id
`);

export function beginWebhookEvent({
  eventId,
  type,
  account = null,
  source = 'stripe',
  payload = null
}) {
  const receivedAt = new Date().toISOString();

  const tx = db.transaction(() => {
    try {
      insertEventStmt.run({
        event_id: eventId,
        event_type: type || 'unknown',
        stripe_account: account,
        source,
        received_at: receivedAt,
        status: 'received',
        payload_json: payload ? JSON.stringify(payload) : null
      });

      markProcessingStmt.run({
        event_id: eventId,
        processing_started_at: new Date().toISOString()
      });

      return { duplicate: false, event: getWebhookEvent(eventId) };
    } catch (err) {
      // SQLite UNIQUE constraint = same Stripe event already received.
      if (String(err.message).includes('UNIQUE constraint failed')) {
        incrementDuplicateStmt.run(eventId);
        return { duplicate: true, event: getWebhookEvent(eventId) };
      }
      throw err;
    }
  });

  return tx();
}

export function markWebhookProcessed(eventId) {
  markProcessedStmt.run({
    event_id: eventId,
    processed_at: new Date().toISOString()
  });
  return getWebhookEvent(eventId);
}

export function markWebhookFailed(eventId, errorMessage) {
  markFailedStmt.run({
    event_id: eventId,
    processed_at: new Date().toISOString(),
    error_message: String(errorMessage || 'Unknown webhook processing error')
  });
  return getWebhookEvent(eventId);
}

export function getWebhookEvent(eventId) {
  return getEventStmt.get(eventId) || null;
}

export function listWebhookEvents({
  limit = 50,
  type = null,
  status = null,
  from = null,
  to = null
} = {}) {
  const safeLimit = Math.max(1, Math.min(Number(limit || 50), 500));

  const where = [];
  const params = {};

  if (type && type !== 'all') {
    where.push('event_type = @type');
    params.type = type;
  }
  if (status && status !== 'all') {
    where.push('status = @status');
    params.status = status;
  }
  if (from) {
    where.push('received_at >= @from');
    params.from = from;
  }
  if (to) {
    where.push('received_at <= @to');
    params.to = to;
  }

  const sql = `
    SELECT
      id,
      event_id AS eventId,
      event_type AS type,
      stripe_account AS account,
      source,
      received_at AS receivedAt,
      processing_started_at AS processingStartedAt,
      processed_at AS processedAt,
      status,
      error_message AS error,
      attempt_count AS attemptCount
    FROM webhook_events
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY received_at DESC
    LIMIT ${safeLimit}
  `;

  return db.prepare(sql).all(params);
}

export function insertSimulatedWebhook({
  eventId,
  type,
  account = null,
  status = 'processed',
  error = null,
  source = 'simulator',
  payload = null
}) {
  const result = beginWebhookEvent({
    eventId,
    type,
    account,
    source,
    payload
  });

  if (result.duplicate) return result.event;

  if (status === 'failed') return markWebhookFailed(eventId, error || 'Simulated processing error');
  return markWebhookProcessed(eventId);
}


// ---- Rental inventory / availability ----
const upsertListingStmt = db.prepare(`
  INSERT INTO rental_listings (listing_id, owner_email, title, total_quantity, cancellation_policy)
  VALUES (@listing_id, @owner_email, @title, @total_quantity, @cancellation_policy)
  ON CONFLICT(listing_id) DO UPDATE SET
    owner_email=excluded.owner_email,
    title=excluded.title,
    total_quantity=excluded.total_quantity,
    cancellation_policy=excluded.cancellation_policy
`);



const listingStmt = db.prepare(`
  SELECT listing_id AS listingId, owner_email AS ownerEmail, title,
         total_quantity AS totalQuantity,
         cancellation_policy AS cancellationPolicy,
         COALESCE(moderation_status,'active') AS moderationStatus,
         COALESCE(lifecycle_status,'active') AS lifecycleStatus,
         availability_confirmed_at AS availabilityConfirmedAt,
         COALESCE(booking_mode,'request') AS bookingMode,
         COALESCE(supplier_response_hours,4) AS supplierResponseHours
  FROM rental_listings WHERE listing_id = ?
`);

const overlappingBookedStmt = db.prepare(`
  SELECT start_date AS startDate, end_date AS endDate, quantity
  FROM rental_bookings
  WHERE listing_id = @listing_id
    AND (
      status IN ('confirmed','active')
      OR (
        status='pending'
        AND (
          payment_status='paid'
          OR expires_at IS NULL
          OR expires_at > @now
          -- A provider-side charge/hold can finish after local expiry.
          -- Do not resell inventory until payment/deposit reconciliation.
          OR stripe_payment_intent_id IS NOT NULL
          OR security_deposit_payment_intent_id IS NOT NULL
        )
      )
    )
    AND NOT (end_date <= @start_date OR start_date >= @end_date)
`);

const insertRentalBookingStmt = db.prepare(`
  INSERT INTO rental_bookings (
    booking_id, listing_id, start_date, end_date, quantity, status, created_at,
    customer_name, customer_email, customer_phone, accommodation_name,
    delivery_city, delivery_address, room_number, contact_person,
    delivery_instructions, order_value, customer_legal_kind, customer_company_name, payment_token_hash, expires_at,
    supplier_response_due_at, supplier_reminder_stage, security_deposit_amount
  )
  VALUES (
    @booking_id, @listing_id, @start_date, @end_date, @quantity, @status, @created_at,
    @customer_name, @customer_email, @customer_phone, @accommodation_name,
    @delivery_city, @delivery_address, @room_number, @contact_person,
    @delivery_instructions, @order_value, @customer_legal_kind, @customer_company_name, @payment_token_hash, @expires_at,
    @supplier_response_due_at, 0, @security_deposit_amount
  )
`);

const saveBookingTermsStmt=db.prepare(`UPDATE rental_bookings SET rental_start_at=?, rental_start_time=?, rental_time_zone=?, cancellation_policy_snapshot=?, cancellation_policy_version=? WHERE booking_id=?`);

const rentalBookingStmt = db.prepare(`
  SELECT booking_id AS bookingId, listing_id AS listingId, start_date AS startDate,
         rental_start_at AS rentalStartAt, rental_start_time AS rentalStartTime, rental_time_zone AS rentalTimeZone,
         cancellation_policy_snapshot AS cancellationPolicySnapshot, cancellation_policy_version AS cancellationPolicyVersion,
         end_date AS endDate, quantity, status, created_at AS createdAt,
         updated_at AS updatedAt, cancelled_at AS cancelledAt,
         returned_at AS returnedAt, cancellation_reason AS cancellationReason,
         customer_legal_kind AS customerLegalKind, customer_company_name AS customerCompanyName,
         customer_name AS customerName, customer_email AS customerEmail,
         customer_phone AS customerPhone, accommodation_name AS accommodationName,
         delivery_city AS deliveryCity, delivery_address AS deliveryAddress,
         room_number AS roomNumber, contact_person AS contactPerson,
         delivery_instructions AS deliveryInstructions, order_value AS orderValue,
         refund_amount AS refundAmount,
         return_condition AS returnCondition,
         return_notes AS returnNotes,
         stripe_payment_intent_id AS stripePaymentIntentId,
         payment_status AS paymentStatus,
         platform_fee_amount AS platformFeeAmount,
         supplier_amount AS supplierAmount,
         security_deposit_amount AS securityDepositAmount,
         security_deposit_status AS securityDepositStatus,
         security_deposit_resolution AS securityDepositResolution,
         security_deposit_resolved_at AS securityDepositResolvedAt,
         security_deposit_payment_intent_id AS securityDepositPaymentIntentId,
         security_deposit_provider_status AS securityDepositProviderStatus,
         payment_provider AS paymentProvider,
         payout_status AS payoutStatus,
         payout_amount AS payoutAmount,
         payout_reference AS payoutReference,
         payout_ready_at AS payoutReadyAt,
         payout_completed_at AS payoutCompletedAt,
         expires_at AS expiresAt,
         stripe_refund_id AS stripeRefundId,
         refund_status AS refundStatus,
         supplier_response_due_at AS supplierResponseDueAt,
         COALESCE(supplier_reminder_stage,0) AS supplierReminderStage,
         supplier_responded_at AS supplierRespondedAt,
         supplier_auto_declined_at AS supplierAutoDeclinedAt
  FROM rental_bookings
  WHERE booking_id = ?
`);

const updateRentalBookingStatusStmt = db.prepare(`
  UPDATE rental_bookings
  SET status = @status,
      updated_at = @updated_at,
      cancelled_at = CASE WHEN @status = 'cancelled' THEN @updated_at ELSE cancelled_at END,
      returned_at = CASE WHEN @status IN ('returned','completed') THEN @updated_at ELSE returned_at END,
      cancellation_reason = CASE WHEN @status = 'cancelled' THEN @reason ELSE cancellation_reason END
  WHERE booking_id = @booking_id
`);

const listRentalBookingsStmt = db.prepare(`
  SELECT rb.booking_id AS bookingId,
         rb.listing_id AS listingId,
         rb.start_date AS startDate,
         rb.rental_start_at AS rentalStartAt, rb.rental_start_time AS rentalStartTime, rb.rental_time_zone AS rentalTimeZone,
         rb.cancellation_policy_snapshot AS cancellationPolicySnapshot, rb.cancellation_policy_version AS cancellationPolicyVersion,
         rb.end_date AS endDate,
         rb.quantity,
         rb.status,
         rb.created_at AS createdAt,
         rb.updated_at AS updatedAt,
         rb.cancelled_at AS cancelledAt,
         rb.returned_at AS returnedAt,
         rb.cancellation_reason AS cancellationReason,
         rb.customer_name AS customerName,
         rb.customer_email AS customerEmail,
         rb.customer_phone AS customerPhone,
         rb.accommodation_name AS accommodationName,
         rb.delivery_city AS deliveryCity,
         rb.delivery_address AS deliveryAddress,
         rb.room_number AS roomNumber,
         rb.contact_person AS contactPerson,
         rb.delivery_instructions AS deliveryInstructions,
         rb.order_value AS orderValue,
         rb.refund_amount AS refundAmount,
         rb.return_condition AS returnCondition,
         rb.return_notes AS returnNotes,
         rb.stripe_payment_intent_id AS stripePaymentIntentId,
         rb.payment_status AS paymentStatus,
         rb.platform_fee_amount AS platformFeeAmount,
         rb.supplier_amount AS supplierAmount,
         rb.payment_provider AS paymentProvider,
         rb.payout_status AS payoutStatus,
         rb.payout_amount AS payoutAmount,
         rb.payout_reference AS payoutReference,
         rb.payout_ready_at AS payoutReadyAt,
         rb.payout_completed_at AS payoutCompletedAt,
         rb.security_deposit_amount AS securityDepositAmount,
         rb.security_deposit_status AS securityDepositStatus,
         rb.security_deposit_provider_status AS securityDepositProviderStatus,
         rb.expires_at AS expiresAt,
         rb.stripe_refund_id AS stripeRefundId,
         rb.refund_status AS refundStatus,
         rl.title,
         rl.owner_email AS ownerEmail,
         rl.total_quantity AS totalQuantity
  FROM rental_bookings rb
  JOIN rental_listings rl ON rl.listing_id = rb.listing_id
  WHERE (@owner_email IS NULL OR LOWER(COALESCE(rl.owner_email,'')) = LOWER(@owner_email))
  ORDER BY rb.start_date ASC, rb.created_at DESC
`);

// Prevent edits from reducing stock below the maximum overlapping live holds.
// Sweep interval boundaries; bookings ending on a date release units that day.
export function assertRentalListingInventoryCapacity(listingId,totalQuantity){
  const capacity=Number(totalQuantity);
  if(!Number.isInteger(capacity)||capacity<0||capacity>100000)
    throw Object.assign(new Error('Invalid listing inventory quantity'),{code:'INVALID_LISTING_QUANTITY'});
  const rows=db.prepare(`SELECT start_date AS startDate,end_date AS endDate,quantity
    FROM rental_bookings WHERE listing_id=? AND
    (status IN ('confirmed','active') OR
      (status='pending' AND (payment_status='paid' OR expires_at IS NULL OR expires_at>?
        OR stripe_payment_intent_id IS NOT NULL OR security_deposit_payment_intent_id IS NOT NULL)))`)
    .all(String(listingId),new Date().toISOString());
  const changes=new Map();
  for(const row of rows){
    changes.set(row.startDate,(changes.get(row.startDate)||0)+Number(row.quantity));
    changes.set(row.endDate,(changes.get(row.endDate)||0)-Number(row.quantity));
  }
  let inUse=0;
  for(const day of [...changes.keys()].sort()){
    inUse+=changes.get(day);
    if(inUse>capacity)
      throw Object.assign(new Error('Cannot reduce quantity below reserved inventory'),{code:'INVENTORY_BELOW_RESERVED',reservedQuantity:inUse});
  }
  return capacity;
}

export function upsertRentalListing({ listingId, ownerEmail=null, title, totalQuantity, cancellationPolicy='moderate' }) {
  return db.transaction(()=>{
    const existing=getRentalListing(listingId);
    if(existing && Number(totalQuantity)<Number(existing.totalQuantity))
      assertRentalListingInventoryCapacity(listingId,totalQuantity);
    upsertListingStmt.run({
      listing_id: String(listingId),
      owner_email: ownerEmail,
      title: title || 'Rental item',
      total_quantity: Number(totalQuantity || 0),
      cancellation_policy: cancellationPolicy || 'moderate'
    });
    return listingStmt.get(String(listingId));
  }).immediate();
}

export function getRentalListing(listingId) {
  return listingStmt.get(String(listingId)) || null;
}

db.exec(`
  CREATE TABLE IF NOT EXISTS rental_listing_blocked_dates (
    listing_id TEXT NOT NULL REFERENCES rental_listings(listing_id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    PRIMARY KEY (listing_id, date)
  );
`);
const listingDateBlockInRange = db.prepare(`
  SELECT 1 FROM rental_listing_blocked_dates
  WHERE listing_id=? AND date>=? AND date<? LIMIT 1
`);
const addListingDateBlock = db.prepare('INSERT OR IGNORE INTO rental_listing_blocked_dates VALUES (?,?)');
const removeListingDateBlock = db.prepare('DELETE FROM rental_listing_blocked_dates WHERE listing_id=? AND date=?');

export function setRentalListingDateBlocked({listingId,date,blocked}){
  (blocked?addListingDateBlock:removeListingDateBlock).run(listingId,date);
}

export function getAvailability({ listingId, startDate, endDate, requestedQuantity=1 }) {
  expireStalePendingBookings();
  const listing = getRentalListing(listingId);
  if (!listing) return null;
  if (listing.moderationStatus !== 'active' || listing.lifecycleStatus !== 'active') {
    return {listingId:String(listingId),totalQuantity:Number(listing.totalQuantity||0),bookedQuantity:0,remainingQuantity:0,requestedQuantity:Number(requestedQuantity||1),available:false,unavailableReason:'listing_not_active'};
  }

  const rows = overlappingBookedStmt.all({
    listing_id: String(listingId),
    start_date: startDate,
    end_date: endDate,
    now: new Date().toISOString()
  });
  // Sum units at each interval boundary, not across all reservations that
  // happen to touch the requested window. Adjacent holds cannot overlap.
  const deltas=new Map();
  for(const row of rows){
    const from=row.startDate>startDate?row.startDate:startDate;
    const to=row.endDate<endDate?row.endDate:endDate;
    if(from>=to)continue;
    deltas.set(from,(deltas.get(from)||0)+Number(row.quantity));
    deltas.set(to,(deltas.get(to)||0)-Number(row.quantity));
  }
  let concurrent=0,booked=0;
  for(const date of [...deltas.keys()].sort()){
    concurrent+=deltas.get(date);
    booked=Math.max(booked,concurrent);
  }
  const blocked = Boolean(listingDateBlockInRange.get(String(listingId),startDate,endDate));
  const remaining = blocked ? 0 : Math.max(0, Number(listing.totalQuantity) - booked);

  return {
    listingId: String(listingId),
    totalQuantity: Number(listing.totalQuantity),
    bookedQuantity: booked,
    blocked,
    remainingQuantity: remaining,
    requestedQuantity: Number(requestedQuantity || 1),
    available: remaining >= Number(requestedQuantity || 1)
  };
}

export function createRentalBookingAtomic({
  bookingId,
  listingId,
  startDate,
  endDate,
  quantity,
  status='pending',
  customerName=null,
  customerEmail=null,
  customerPhone=null,
  customerLegalKind='individual',
  customerCompanyName=null,
  accommodationName=null,
  deliveryCity=null,
  deliveryAddress=null,
  roomNumber=null,
  contactPerson=null,
  deliveryInstructions=null,
  orderValue=null,
  securityDepositAmount=0,
  holdMinutes=30,
  rentalStartAt=null, rentalStartTime=null, rentalTimeZone=null,
  commercialFullRefund=false
}) {
  // SQL CHECK(quantity > 0) would still accept 0.5. Validate prior to
  // reserving stock so every internal caller receives identical guarantees.
  const validWindow=validateAtomicBookingWindow({startDate,endDate,quantity});
  quantity=validWindow.quantity;
  if(!Number.isFinite(securityDepositAmount)||securityDepositAmount<0)throw new Error('Invalid security deposit amount');
  if(!['individual','company'].includes(customerLegalKind))throw new Error('Invalid renter legal kind');
  if(customerLegalKind==='company' && (!String(customerCompanyName||'').trim() || String(customerCompanyName).length>180))throw new Error('Company renter name required');
  const paymentToken=crypto.randomBytes(24).toString('hex');
  const paymentTokenHash=crypto.createHash('sha256').update(paymentToken).digest('hex');
  const expiresAt=new Date(Date.now()+Math.max(5,Number(holdMinutes||30))*60000).toISOString();

  const tx = db.transaction(() => {
    const listing = getRentalListing(listingId);
    if (!listing) throw new Error('Listing not found');
    if(getFullRentalListing(listingId) && !getPublicRentalListing(listingId))
      throw Object.assign(new Error('Listing is not available for booking'),{code:'LISTING_NOT_ACTIVE'});
    if (listing.moderationStatus !== 'active' || listing.lifecycleStatus !== 'active') {
      const err=new Error('Listing is not available for booking'); err.code='LISTING_NOT_ACTIVE'; throw err;
    }

    const availability = getAvailability({
      listingId,
      startDate,
      endDate,
      requestedQuantity: quantity
    });

    if (!availability.available) {
      const err = new Error(`Only ${availability.remainingQuantity} unit(s) available for selected dates`);
      err.code = 'INSUFFICIENT_AVAILABILITY';
      err.availability = availability;
      throw err;
    }

    const supplierResponseHours=Math.max(1,Math.min(48,Number(listing.supplierResponseHours||4)));
    const fullListing=getFullRentalListing(listingId)||{};
    const supplierTimezone=supplierTimezoneForListing(fullListing);
    const supplierResponseDueAt=listing.bookingMode==='instant'?null:supplierResponseSchedule(new Date(),supplierResponseHours,supplierTimezone).dueAt;

    insertRentalBookingStmt.run({
      booking_id: bookingId,
      listing_id: String(listingId),
      start_date: startDate,
      end_date: endDate,
      quantity: Number(quantity),
      status,
      created_at: new Date().toISOString(),
      customer_name: customerName,
      customer_email: customerEmail,
      customer_phone: customerPhone,
      customer_legal_kind:customerLegalKind,
      customer_company_name:customerLegalKind==='company'?String(customerCompanyName).trim():null,
      accommodation_name: accommodationName,
      delivery_city: deliveryCity,
      delivery_address: deliveryAddress,
      room_number: roomNumber,
      contact_person: contactPerson,
      delivery_instructions: deliveryInstructions,
      order_value: orderValue == null ? null : Number(orderValue),
      payment_token_hash: paymentTokenHash,
      expires_at: listing.bookingMode==='instant'?expiresAt:null,
      supplier_response_due_at: supplierResponseDueAt,
      security_deposit_amount: securityDepositAmount
    });
    const cancellationPolicy=commercialFullRefund?'full-before-start':listing.cancellationPolicy||'moderate';
    const cancellationVersion=commercialFullRefund?COMMERCIAL_FULL_REFUND_POLICY:rentalStartAt?policyVersion(cancellationPolicy):'moderate-legacy-v1';
    saveBookingTermsStmt.run(rentalStartAt,rentalStartTime,rentalTimeZone,cancellationPolicy,cancellationVersion,bookingId);

    return {
      booking: rentalBookingStmt.get(bookingId),
      paymentToken,
      availabilityAfter: getAvailability({
        listingId,
        startDate,
        endDate,
        requestedQuantity: 1
      })
    };
  });

  return tx();
}

const ALLOWED_BOOKING_STATUSES = new Set([
  'pending','confirmed','active','returned','completed','cancelled','declined','expired'
]);

const ALLOWED_TRANSITIONS = {
  pending: new Set(['confirmed','declined','cancelled']),
  confirmed: new Set(['active','cancelled']),
  active: new Set(['returned']),
  returned: new Set(['completed']),
  completed: new Set([]),
  cancelled: new Set([]),
  declined: new Set([]),
  expired: new Set([])
};

export function updateRentalBookingStatus(bookingId, status, reason = null) {
  const booking = rentalBookingStmt.get(bookingId);
  if (!booking) return null;

  if (status === 'active' && String(booking.paymentStatus || '').toLowerCase() !== 'paid') {
    const err = new Error('Payment must be completed before the rental can be handed over');
    err.code = 'PAYMENT_REQUIRED_BEFORE_ACTIVE';
    throw err;
  }

  if (!ALLOWED_BOOKING_STATUSES.has(status)) {
    const err = new Error('Invalid booking status');
    err.code = 'INVALID_STATUS';
    throw err;
  }

  if (booking.status !== status && !ALLOWED_TRANSITIONS[booking.status]?.has(status)) {
    const err = new Error(`Cannot change booking from ${booking.status} to ${status}`);
    err.code = 'INVALID_TRANSITION';
    throw err;
  }

  updateRentalBookingStatusStmt.run({
    booking_id: bookingId,
    status,
    updated_at: new Date().toISOString(),
    reason
  });
  return rentalBookingStmt.get(bookingId) || null;
}

export function listRentalBookings({ ownerEmail = null } = {}) {
  expireStalePendingBookings();
  return listRentalBookingsStmt.all({ owner_email: ownerEmail || null });
}

export function getAvailabilityCalendar({ listingId, fromDate, toDate }) {
  const listing = getRentalListing(listingId);
  if (!listing) return null;

  const start = new Date(fromDate + 'T00:00:00Z');
  const end = new Date(toDate + 'T00:00:00Z');
  const days = [];

  for (let d = new Date(start); d < end; d.setUTCDate(d.getUTCDate() + 1)) {
    const dayStart = d.toISOString().slice(0,10);
    const next = new Date(d);
    next.setUTCDate(next.getUTCDate()+1);
    const dayEnd = next.toISOString().slice(0,10);

    const a = getAvailability({
      listingId,
      startDate: dayStart,
      endDate: dayEnd,
      requestedQuantity: 1
    });

    days.push({
      date: dayStart,
      totalQuantity: a.totalQuantity,
      bookedQuantity: a.bookedQuantity,
      remainingQuantity: a.remainingQuantity,
      blocked: Boolean(listingDateBlockInRange.get(String(listingId),dayStart,dayEnd))
    });
  }

  return { listingId: String(listingId), days };
}


db.exec(`
  CREATE TABLE IF NOT EXISTS rental_reviews (
    review_id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL UNIQUE,
    listing_id TEXT NOT NULL,
    customer_name TEXT,
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(booking_id) REFERENCES rental_bookings(booking_id),
    FOREIGN KEY(listing_id) REFERENCES rental_listings(listing_id)
  );

  CREATE INDEX IF NOT EXISTS idx_rental_reviews_listing
    ON rental_reviews(listing_id);
`);

for (const sql of [
  `ALTER TABLE rental_listings ADD COLUMN cancellation_policy TEXT DEFAULT 'moderate'`,
  `ALTER TABLE rental_bookings ADD COLUMN refund_amount REAL`,
  `ALTER TABLE rental_bookings ADD COLUMN return_condition TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN return_notes TEXT`
]) {
  try { db.exec(sql); } catch (err) {
    if (!String(err.message).includes('duplicate column name')) throw err;
  }
}


const setRefundStmt = db.prepare(`
  UPDATE rental_bookings
  SET refund_amount=@refund_amount,
      cancellation_reason=@reason,
      cancelled_at=@now,
      updated_at=@now,
      status='cancelled'
  WHERE booking_id=@booking_id
`);

const setReturnStmt = db.prepare(`
  UPDATE rental_bookings
  SET return_condition=@condition,
      return_notes=@notes,
      returned_at=@now,
      updated_at=@now,
      status='returned'
  WHERE booking_id=@booking_id
`);

const insertReviewStmt = db.prepare(`
  INSERT INTO rental_reviews
    (review_id, booking_id, listing_id, customer_name, rating, comment, created_at)
  VALUES
    (@review_id, @booking_id, @listing_id, @customer_name, @rating, @comment, @created_at)
`);

const listReviewsStmt = db.prepare(`
  SELECT review_id AS reviewId, booking_id AS bookingId, listing_id AS listingId,
         customer_name AS customerName, rating, comment, created_at AS createdAt
  FROM rental_reviews
  WHERE listing_id=?
  ORDER BY created_at DESC
`);

const ratingSummaryStmt = db.prepare(`
  SELECT COUNT(*) AS reviewCount, ROUND(AVG(rating),2) AS averageRating
  FROM rental_reviews
  WHERE listing_id=?
`);

export function calculateRefundAmount(booking,policy,now=new Date()) {
  return refundFromBooking(booking,booking?.cancellationPolicySnapshot||policy,now);
}

export function cancelRentalBookingWithRefund(bookingId, reason = null, now = new Date(), {forceFullRefund=false,refundAmountOverride=null}={}) {
  const booking = rentalBookingStmt.get(bookingId);
  if (!booking) return null;
  if (!['pending','confirmed'].includes(booking.status)) {
    const err = new Error(`Cannot cancel booking with status ${booking.status}`);
    err.code='INVALID_TRANSITION';
    throw err;
  }
  const listing=getRentalListing(booking.listingId);
  const policy=booking.cancellationPolicySnapshot || listing?.cancellationPolicy || 'moderate';
  const calculatedRefund=forceFullRefund
    ? Math.max(0,Number(booking.orderValue||0))
    : calculateRefundAmount(booking, policy, now);
  const refund=Number.isFinite(refundAmountOverride)
    ? Math.min(Math.max(0,Number(refundAmountOverride)),Math.max(0,Number(booking.orderValue||0)))
    : calculatedRefund;

  setRefundStmt.run({
    booking_id: bookingId,
    refund_amount: refund,
    reason,
    now: now.toISOString()
  });

  return {
    booking: rentalBookingStmt.get(bookingId),
    cancellationPolicy: policy,
    refundAmount: refund
  };
}

export function markRentalReturned(bookingId, condition='good', notes=null) {
  const booking=rentalBookingStmt.get(bookingId);
  if (!booking) return null;
  if (booking.status !== 'active') {
    const err = new Error(`Cannot return booking with status ${booking.status}`);
    err.code='INVALID_TRANSITION';
    throw err;
  }
  const safeCondition=String(condition||'good').trim().toLowerCase();
  if(!new Set(['good','damaged','missing']).has(safeCondition)){
    const err=new Error('Return condition must be good, damaged or missing'); err.code='INVALID_RETURN_CONDITION'; throw err;
  }
  const safeNotes=notes==null?null:String(notes).trim();
  if(safeNotes && safeNotes.length>3000){ const err=new Error('Return notes are too long'); err.code='INVALID_RETURN_NOTES'; throw err; }
  const now=new Date().toISOString();
  setReturnStmt.run({booking_id:bookingId,condition:safeCondition,notes:safeNotes,now});
  return rentalBookingStmt.get(bookingId);
}

const resolveSecurityDepositStmt=db.prepare(`
  UPDATE rental_bookings
  SET security_deposit_status=@status,
      security_deposit_resolution=@resolution,
      security_deposit_resolved_at=@now,
      updated_at=@now
  WHERE booking_id=@booking_id
`);

const setSecurityDepositProviderStmt=db.prepare(`UPDATE rental_bookings SET security_deposit_payment_intent_id=@payment_intent_id,security_deposit_provider_status=@provider_status,security_deposit_status=@deposit_status,updated_at=@now WHERE booking_id=@booking_id`);
export function setRentalSecurityDepositProviderState(bookingId,{paymentIntentId,providerStatus,depositStatus}){
  setSecurityDepositProviderStmt.run({booking_id:bookingId,payment_intent_id:paymentIntentId||null,provider_status:providerStatus||null,deposit_status:depositStatus||'required',now:new Date().toISOString()});
  return rentalBookingStmt.get(bookingId);
}
export function resolveRentalSecurityDeposit(bookingId,{status,resolution=null}={}){
  const booking=rentalBookingStmt.get(bookingId);
  if(!booking) return null;
  const amount=Math.max(0,Number(booking.securityDepositAmount||0));
  if(amount<=0) return booking;
  const safeStatus=String(status||'').trim().toLowerCase();
  if(!new Set(['release_pending','claim_pending','released','captured']).has(safeStatus)){
    const err=new Error('Invalid security deposit resolution');err.code='INVALID_DEPOSIT_RESOLUTION';throw err;
  }
  const safeResolution=resolution==null?null:String(resolution).trim().slice(0,3000);
  const now=new Date().toISOString();
  resolveSecurityDepositStmt.run({booking_id:bookingId,status:safeStatus,resolution:safeResolution,now});
  return rentalBookingStmt.get(bookingId);
}

export function createRentalReview({ bookingId, rating, comment=null }) {
  const booking=rentalBookingStmt.get(bookingId);
  if (!booking) {
    const err=new Error('Booking not found');
    err.code='BOOKING_NOT_FOUND';
    throw err;
  }
  if (!['returned','completed'].includes(booking.status)) {
    const err=new Error('Review is allowed only after return/completion');
    err.code='REVIEW_NOT_ALLOWED';
    throw err;
  }

  const reviewId=`RV-${crypto.randomUUID()}`;
  try{
    insertReviewStmt.run({
      review_id:reviewId,
      booking_id:bookingId,
      listing_id:booking.listingId,
      customer_name:booking.customerName || 'Customer',
      rating:Number(rating),
      comment,
      created_at:new Date().toISOString()
    });
  }catch(err){
    if(String(err.message||'').includes('UNIQUE constraint failed: rental_reviews.booking_id')){
      const conflict=new Error('This booking has already been reviewed');
      conflict.code='REVIEW_ALREADY_EXISTS';
      throw conflict;
    }
    throw err;
  }
  const review=listReviewsStmt.all(String(booking.listingId))
    .find(r=>r.reviewId===reviewId) || null;
  return {
    review,
    summary:ratingSummaryStmt.get(booking.listingId)
  };
}

export function listRentalReviews(listingId) {
  return {
    reviews:listReviewsStmt.all(String(listingId)),
    summary:ratingSummaryStmt.get(String(listingId))
  };
}


db.exec(`
  CREATE TABLE IF NOT EXISTS rental_disputes (
    dispute_id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL,
    opened_by TEXT,
    reason TEXT NOT NULL,
    details TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    resolution TEXT,
    created_at TEXT NOT NULL,
    resolved_at TEXT,
    FOREIGN KEY(booking_id) REFERENCES rental_bookings(booking_id)
  );

  CREATE TABLE IF NOT EXISTS moderation_actions (
    action_id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    action TEXT NOT NULL,
    reason TEXT,
    created_at TEXT NOT NULL
  );
`);

for (const sql of [
  `ALTER TABLE rental_listings ADD COLUMN moderation_status TEXT DEFAULT 'active'`
]) {
  try { db.exec(sql); } catch (err) {
    if (!String(err.message).includes('duplicate column name')) throw err;
  }
}


const createDisputeStmt=db.prepare(`
  INSERT INTO rental_disputes
    (dispute_id, booking_id, opened_by, reason, details, status, created_at)
  VALUES
    (@dispute_id,@booking_id,@opened_by,@reason,@details,'open',@created_at)
`);

const listDisputesStmt=db.prepare(`
  SELECT dispute_id AS disputeId, booking_id AS bookingId, opened_by AS openedBy,
         reason, details, status, resolution, created_at AS createdAt,
         resolved_at AS resolvedAt
  FROM rental_disputes
  ORDER BY created_at DESC
`);

const resolveDisputeStmt=db.prepare(`
  UPDATE rental_disputes
  SET status='resolved', resolution=@resolution, resolved_at=@resolved_at
  WHERE dispute_id=@dispute_id
`);

const moderationActionStmt=db.prepare(`
  INSERT INTO moderation_actions
    (action_id, entity_type, entity_id, action, reason, created_at)
  VALUES
    (@action_id,@entity_type,@entity_id,@action,@reason,@created_at)
`);

const listingModerationStmt=db.prepare(`
  UPDATE rental_listings SET moderation_status=@status WHERE listing_id=@listing_id
`);

const listAllListingsStmt=db.prepare(`
  SELECT listing_id AS listingId, owner_email AS ownerEmail, title,
         total_quantity AS totalQuantity, cancellation_policy AS cancellationPolicy,
         moderation_status AS moderationStatus,
         COALESCE(lifecycle_status,'active') AS lifecycleStatus,
         availability_confirmed_at AS availabilityConfirmedAt,
         COALESCE(booking_mode,'request') AS bookingMode,
         COALESCE(supplier_response_hours,4) AS supplierResponseHours
  FROM rental_listings
  ORDER BY title
`);

// An IMMEDIATE transaction acquires the write reservation before checking for
// an existing open dispute. Two workers cannot both pass the check and insert.
const findOpenDisputeStmt=db.prepare("SELECT dispute_id FROM rental_disputes WHERE booking_id=? AND status='open' LIMIT 1");
const getDisputeByIdStmt=db.prepare(`
  SELECT dispute_id AS disputeId, booking_id AS bookingId, opened_by AS openedBy,
         reason, details, status, resolution, created_at AS createdAt,
         resolved_at AS resolvedAt FROM rental_disputes WHERE dispute_id=?`);
const createRentalDisputeAtomic=db.transaction(({bookingId,openedBy,reason,details})=>{
  if(!rentalBookingStmt.get(bookingId)){
    const err=new Error('Booking not found');err.code='BOOKING_NOT_FOUND';throw err;
  }
  if(findOpenDisputeStmt.get(bookingId)){
    const err=new Error('An open dispute already exists for this booking');
    err.code='DISPUTE_ALREADY_OPEN';throw err;
  }
  const disputeId=`DP-${crypto.randomUUID()}`;
  createDisputeStmt.run({
    dispute_id:disputeId,booking_id:bookingId,opened_by:openedBy,
    reason,details,created_at:new Date().toISOString()
  });
  return getDisputeByIdStmt.get(disputeId);
});
export function createRentalDispute({bookingId,openedBy='customer',reason,details=null}){
  return createRentalDisputeAtomic.immediate({bookingId,openedBy,reason,details});
}

export function listRentalDisputes(){ return listDisputesStmt.all(); }

export function resolveRentalDispute(disputeId,resolution){
  const current=listDisputesStmt.all().find(d=>d.disputeId===disputeId)||null;
  if(!current) return null;
  if(current.status!=='open'){ const err=new Error('Dispute is already resolved'); err.code='DISPUTE_ALREADY_RESOLVED'; throw err; }
  const safeResolution=String(resolution||'').trim();
  if(!safeResolution || safeResolution.length>5000){ const err=new Error('Resolution must be 1–5000 characters'); err.code='INVALID_DISPUTE_RESOLUTION'; throw err; }
  resolveDisputeStmt.run({dispute_id:disputeId,resolution:safeResolution,resolved_at:new Date().toISOString()});
  return listDisputesStmt.all().find(d=>d.disputeId===disputeId)||null;
}

export function setListingModerationStatus(listingId,status,reason=null){
  const allowed=new Set(['active','paused','blocked']);
  if(!allowed.has(status)) throw new Error('Invalid moderation status');
  listingModerationStmt.run({listing_id:String(listingId),status});
  moderationActionStmt.run({
    action_id:`MA-${crypto.randomUUID()}`,
    entity_type:'listing',
    entity_id:String(listingId),
    action:status,
    reason,
    created_at:new Date().toISOString()
  });
  return listAllListingsStmt.all().find(l=>String(l.listingId)===String(listingId))||null;
}

export function getAdminDashboardData(){
  const listings=listAllListingsStmt.all();
  const bookings=listRentalBookings({});
  const disputes=listDisputesStmt.all();
  return {
    kpis:{
      listings:listings.length,
      activeListings:listings.filter(l=>l.moderationStatus==='active').length,
      bookings:bookings.length,
      openDisputes:disputes.filter(d=>d.status==='open').length,
      gmv:bookings.reduce((s,b)=>s+Number(b.orderValue||0),0)
    },
    listings,
    bookings,
    disputes,
    suppliers:listSupplierOnboarding()
  };
}


const listCustomerBookingsStmt=db.prepare(`
  SELECT rb.booking_id AS bookingId,
         rb.listing_id AS listingId,
         rb.start_date AS startDate,
         rb.rental_start_at AS rentalStartAt, rb.rental_start_time AS rentalStartTime, rb.rental_time_zone AS rentalTimeZone,
         rb.cancellation_policy_snapshot AS cancellationPolicySnapshot, rb.cancellation_policy_version AS cancellationPolicyVersion,
         rb.end_date AS endDate,
         rb.quantity,
         rb.status,
         rb.created_at AS createdAt,
         rb.customer_name AS customerName,
         rb.customer_email AS customerEmail,
         rb.customer_phone AS customerPhone,
         rb.accommodation_name AS accommodationName,
         rb.delivery_city AS deliveryCity,
         rb.delivery_address AS deliveryAddress,
         rb.room_number AS roomNumber,
         rb.contact_person AS contactPerson,
         rb.delivery_instructions AS deliveryInstructions,
         rb.order_value AS orderValue,
         rb.refund_amount AS refundAmount,
         rb.return_condition AS returnCondition,
         rb.return_notes AS returnNotes,
         rb.stripe_payment_intent_id AS stripePaymentIntentId,
         rb.payment_status AS paymentStatus,
         rb.platform_fee_amount AS platformFeeAmount,
         rb.supplier_amount AS supplierAmount,
         rb.payment_provider AS paymentProvider,
         rb.security_deposit_amount AS securityDepositAmount,
         rb.security_deposit_status AS securityDepositStatus,
         rb.security_deposit_provider_status AS securityDepositProviderStatus,
         rb.payout_status AS payoutStatus,
         rb.supplier_response_due_at AS supplierResponseDueAt,
         rb.supplier_auto_declined_at AS supplierAutoDeclinedAt,
         rb.cancellation_reason AS cancellationReason,
         COALESCE(rl.booking_mode,'request') AS bookingMode,
         COALESCE(rl.supplier_response_hours,4) AS supplierResponseHours,
         rl.title,
         rl.cancellation_policy AS cancellationPolicy
  FROM rental_bookings rb
  JOIN rental_listings rl ON rl.listing_id=rb.listing_id
  WHERE LOWER(COALESCE(rb.customer_email,''))=LOWER(@customer_email)
  ORDER BY rb.created_at DESC
`);

export function listCustomerRentalBookings(customerEmail){
  if(!customerEmail) return [];
  return listCustomerBookingsStmt.all({customer_email:customerEmail});
}


db.exec(`
  CREATE TABLE IF NOT EXISTS app_users (
    user_id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('customer','supplier','admin')),
    display_name TEXT,
    business_name TEXT,
    country TEXT,
    city TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_sessions (
    session_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES app_users(user_id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_app_sessions_user ON app_sessions(user_id);

  CREATE TABLE IF NOT EXISTS supplier_onboarding (
    email TEXT PRIMARY KEY COLLATE NOCASE,
    display_name TEXT,
    business_name TEXT,
    phone TEXT,
    country TEXT,
    city TEXT,
    status TEXT NOT NULL DEFAULT 'prelaunch',
    invite_token_hash TEXT,
    invite_expires_at TEXT,
    invite_sent_at TEXT,
    activated_at TEXT,
    last_confirmed_at TEXT,
    last_freshness_reminder_at TEXT,
    missed_response_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_supplier_onboarding_status ON supplier_onboarding(status);
`);

for (const sql of [
  `ALTER TABLE rental_listings ADD COLUMN data_json TEXT`,
  `ALTER TABLE rental_listings ADD COLUMN created_at TEXT`,
  `ALTER TABLE rental_listings ADD COLUMN updated_at TEXT`
]) {
  try { db.exec(sql); } catch (err) {
    if (!String(err.message).includes('duplicate column name')) throw err;
  }
}


function hashPassword(password, saltHex){
  const salt=Buffer.from(saltHex,'hex');
  return crypto.scryptSync(String(password),salt,64).toString('hex');
}

// Separate marketplace trader disclosure from Stripe's legal entity type.
// An individual may act commercially; user self-declarations are not verification.
try{db.exec("ALTER TABLE app_users ADD COLUMN marketplace_trader_status TEXT NOT NULL DEFAULT 'undeclared' CHECK(marketplace_trader_status IN ('undeclared','private','trader'))")}catch(err){
  if(!String(err?.message||'').includes('duplicate column name'))throw err;
}
try{db.exec("ALTER TABLE app_users ADD COLUMN marketplace_trader_declared_at TEXT")}catch(err){
  if(!String(err?.message||'').includes('duplicate column name'))throw err;
}
try{db.exec("ALTER TABLE app_users ADD COLUMN marketplace_trader_verified_at TEXT")}catch(err){
  if(!String(err?.message||'').includes('duplicate column name'))throw err;
}
export function getSupplierTraderDisclosure(email){
  const row=supplierTraderByEmailStmt.get(String(email||'').trim());
  return {status:row?.status||'undeclared',declaredAt:row?.declaredAt||null,
    verified:!!row?.verifiedAt};
}
export function declareSupplierTraderStatus(userId,status){
  if(!['private','trader'].includes(status))throw Object.assign(new Error('Invalid trader status'),{code:'INVALID_TRADER_STATUS'});
  const result=db.prepare(`UPDATE app_users
    SET marketplace_trader_status=?,marketplace_trader_declared_at=?,
        marketplace_trader_verified_at=NULL,updated_at=?
    WHERE user_id=? AND role IN ('supplier','admin')`).run(status,new Date().toISOString(),new Date().toISOString(),String(userId));
  if(result.changes!==1)throw Object.assign(new Error('Supplier account not found'),{code:'SUPPLIER_NOT_FOUND'});
  return getSupplierTraderDisclosure(db.prepare('SELECT email FROM app_users WHERE user_id=?').get(String(userId))?.email);
}

// Marketplace trader profile is distinct from Stripe identity verification.
// Store no passport images, personal identity documents or bank details here.
db.exec(`
CREATE TABLE IF NOT EXISTS marketplace_trader_profiles (
 user_id TEXT PRIMARY KEY REFERENCES app_users(user_id) ON DELETE CASCADE,
 legal_name TEXT NOT NULL,
 contact_address TEXT NOT NULL,
 contact_phone TEXT NOT NULL,
 contact_email TEXT NOT NULL,
 register_name TEXT,
 register_number TEXT,
 eu_compliance_certified INTEGER NOT NULL DEFAULT 0,
 submitted_at TEXT NOT NULL,
 verified_at TEXT
);
`);
const supplierTraderByEmailStmt=db.prepare(`SELECT u.marketplace_trader_status AS status,
 u.marketplace_trader_declared_at AS declaredAt,
 CASE WHEN u.marketplace_trader_status='trader' AND p.verified_at IS NOT NULL
 THEN u.marketplace_trader_verified_at ELSE NULL END AS verifiedAt
 FROM app_users u LEFT JOIN marketplace_trader_profiles p ON p.user_id=u.user_id
 WHERE u.email=? COLLATE NOCASE AND u.role IN ('supplier','admin')`);
const traderProfileByUserStmt=db.prepare(`SELECT legal_name AS legalName,
 contact_address AS contactAddress,contact_phone AS contactPhone,
 contact_email AS contactEmail,register_name AS registerName,
 register_number AS registerNumber,eu_compliance_certified AS euComplianceCertified,
 submitted_at AS submittedAt,verified_at AS verifiedAt
 FROM marketplace_trader_profiles WHERE user_id=?`);
export function getMarketplaceTraderProfile(userId){
 const p=traderProfileByUserStmt.get(String(userId||''));
 return p?{...p,euComplianceCertified:!!p.euComplianceCertified,verified:!!p.verifiedAt}:null;
}
export function saveMarketplaceTraderProfile(userId,data){
 const id=String(userId||'');
 const row=db.prepare('SELECT user_id,marketplace_trader_status FROM app_users WHERE user_id=?').get(id);
 if(!row||row.marketplace_trader_status!=='trader')
   throw Object.assign(new Error('Business supplier status required'),{code:'TRADER_STATUS_REQUIRED'});
 const legalName=String(data?.legalName||'').trim().slice(0,180);
 const contactAddress=String(data?.contactAddress||'').trim().slice(0,350);
 const contactPhone=String(data?.contactPhone||'').trim().slice(0,50);
 const contactEmail=String(data?.contactEmail||'').trim().toLowerCase().slice(0,180);
 const registerName=String(data?.registerName||'').trim().slice(0,180);
 const registerNumber=String(data?.registerNumber||'').trim().slice(0,90);
 if(legalName.length<2||contactAddress.length<8||
    !/^\+?[0-9 ()-]{7,25}$/.test(contactPhone)||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)||
    (registerName&&!registerNumber)||(registerNumber&&!registerName)||
    data?.euComplianceCertified!==true)
   throw Object.assign(new Error('Incomplete trader traceability declaration'),{code:'TRADER_PROFILE_INCOMPLETE'});
 const now=new Date().toISOString();
 db.transaction(()=>{
 db.prepare(`INSERT INTO marketplace_trader_profiles
 (user_id,legal_name,contact_address,contact_phone,contact_email,
  register_name,register_number,eu_compliance_certified,submitted_at,verified_at)
 VALUES(?,?,?,?,?,?,?,?,?,NULL)
 ON CONFLICT(user_id) DO UPDATE SET
 legal_name=excluded.legal_name,contact_address=excluded.contact_address,
 contact_phone=excluded.contact_phone,contact_email=excluded.contact_email,
 register_name=excluded.register_name,register_number=excluded.register_number,
 eu_compliance_certified=excluded.eu_compliance_certified,
 submitted_at=excluded.submitted_at,verified_at=NULL`).run(id,legalName,contactAddress,
 contactPhone,contactEmail,registerName||null,registerNumber||null,1,now);
 db.prepare('UPDATE app_users SET marketplace_trader_verified_at=NULL,updated_at=? WHERE user_id=?').run(now,id);
 })();
 return getMarketplaceTraderProfile(id);
}
// Public listing data must not show submitted-but-unverified contact details.
export function getVerifiedMarketplaceTraderPublicProfile(email){
 const row=db.prepare(`SELECT p.legal_name AS legalName,p.contact_address AS contactAddress,
 p.contact_phone AS contactPhone,p.contact_email AS contactEmail,
 p.register_name AS registerName,p.register_number AS registerNumber,
 p.eu_compliance_certified AS euComplianceCertified
 FROM marketplace_trader_profiles p
 JOIN app_users u ON u.user_id=p.user_id
 WHERE u.email=? COLLATE NOCASE AND u.marketplace_trader_status='trader'
 AND u.marketplace_trader_verified_at IS NOT NULL AND p.verified_at IS NOT NULL`).get(String(email||''));
 return row?{...row,euComplianceCertified:!!row.euComplianceCertified}:null;
}

// Human-reviewed trader traceability evidence. Never store identity document scans
// or Stripe bank information here. Decisions are append-only for audit purposes.
db.exec(`
 CREATE TABLE IF NOT EXISTS marketplace_trader_review_audit (
  review_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(user_id),
  reviewer_user_id TEXT NOT NULL REFERENCES app_users(user_id),
  decision TEXT NOT NULL CHECK(decision IN ('approved','rejected')),
  source_submitted_at TEXT NOT NULL,
  evidence_reference TEXT NOT NULL,
  review_note TEXT NOT NULL,
  reviewed_at TEXT NOT NULL
 );
 CREATE INDEX IF NOT EXISTS idx_trader_review_user_time
 ON marketplace_trader_review_audit(user_id,reviewed_at DESC);
`);
export function listMarketplaceTraderReviewQueue(){
 return db.prepare(`SELECT u.user_id AS userId,u.email,
  u.marketplace_trader_status AS traderStatus,
  p.legal_name AS legalName,p.contact_email AS contactEmail,
  p.contact_phone AS contactPhone,p.contact_address AS contactAddress,
  p.register_name AS registerName,p.register_number AS registerNumber,
  p.submitted_at AS submittedAt,p.verified_at AS verifiedAt,
  (SELECT a.decision FROM marketplace_trader_review_audit a
   WHERE a.user_id=u.user_id ORDER BY a.reviewed_at DESC,a.rowid DESC LIMIT 1) AS lastDecision
 FROM marketplace_trader_profiles p
 JOIN app_users u ON u.user_id=p.user_id
 WHERE u.marketplace_trader_status='trader'
 ORDER BY CASE WHEN p.verified_at IS NULL THEN 0 ELSE 1 END,p.submitted_at DESC
 LIMIT 100`).all();
}
export function reviewMarketplaceTraderProfile({userId,reviewerUserId,decision,
 submittedAt,evidenceReference,reviewNote,identityChecked=false,
 contactChecked=false,registryChecked=false,paymentAccountChecked=false}){
 const id=String(userId||''),reviewer=String(reviewerUserId||'');
 if(!['approved','rejected'].includes(decision))
  throw Object.assign(new Error('Invalid review decision'),{code:'INVALID_REVIEW_DECISION'});
 const evidence=String(evidenceReference||'').trim().slice(0,180);
 const note=String(reviewNote||'').trim().slice(0,600);
 if(evidence.length<8||note.length<8)
  throw Object.assign(new Error('Review evidence and note required'),{code:'REVIEW_EVIDENCE_REQUIRED'});
 if(decision==='approved'&&![identityChecked,contactChecked,registryChecked,paymentAccountChecked].every(x=>x===true))
  throw Object.assign(new Error('Independent verification attestations required'),{code:'REVIEW_CHECKS_REQUIRED'});
 const reviewerRole=db.prepare('SELECT role FROM app_users WHERE user_id=?').get(reviewer)?.role;
 if(reviewerRole!=='admin')
  throw Object.assign(new Error('Administrator review required'),{code:'REVIEW_ACCESS_DENIED'});
 return db.transaction(()=>{
  const row=db.prepare(`SELECT p.submitted_at AS submittedAt,p.verified_at AS verifiedAt
   FROM marketplace_trader_profiles p JOIN app_users u ON u.user_id=p.user_id
   WHERE p.user_id=? AND u.marketplace_trader_status='trader'
     AND p.eu_compliance_certified=1`).get(id);
  if(!row)throw Object.assign(new Error('Trader profile missing'),{code:'TRADER_PROFILE_MISSING'});
  if(row.submittedAt!==String(submittedAt||''))
   throw Object.assign(new Error('Trader profile changed since review'),{code:'TRADER_PROFILE_CHANGED'});
  if(row.verifiedAt && decision==='approved')
   throw Object.assign(new Error('Trader profile already approved'),{code:'TRADER_ALREADY_APPROVED'});
  const now=new Date().toISOString();
  db.prepare('UPDATE marketplace_trader_profiles SET verified_at=? WHERE user_id=?')
   .run(decision==='approved'?now:null,id);
  db.prepare(`UPDATE app_users SET marketplace_trader_verified_at=?,updated_at=?
   WHERE user_id=?`).run(decision==='approved'?now:null,now,id);
  db.prepare(`INSERT INTO marketplace_trader_review_audit
   (review_id,user_id,reviewer_user_id,decision,source_submitted_at,
    evidence_reference,review_note,reviewed_at) VALUES(?,?,?,?,?,?,?,?)`)
   .run('TRV-'+crypto.randomUUID(),id,reviewer,decision,row.submittedAt,evidence,note,now);
  return {userId:id,decision,reviewedAt:now,verified:decision==='approved'};
 })();
}

function publicUser(row){
  if(!row) return null;
  return {
    userId:row.user_id,
    email:row.email,
    role:row.role,
    displayName:row.display_name,
    businessName:row.business_name,
    marketplaceTraderStatus:row.marketplace_trader_status||'undeclared',
    country:row.country,
    city:row.city,
    createdAt:row.created_at
  };
}

const insertUserStmt=db.prepare(`
  INSERT INTO app_users
    (user_id,email,password_salt,password_hash,role,display_name,business_name,country,city,created_at,updated_at)
  VALUES
    (@user_id,@email,@password_salt,@password_hash,@role,@display_name,@business_name,@country,@city,@created_at,@updated_at)
`);

const userByEmailStmt=db.prepare(`SELECT * FROM app_users WHERE email=? COLLATE NOCASE`);
const userByIdStmt=db.prepare(`SELECT * FROM app_users WHERE user_id=?`);
const updateUserRoleStmt=db.prepare(`UPDATE app_users SET role=?, updated_at=? WHERE user_id=?`);

const insertSessionStmt=db.prepare(`
  INSERT INTO app_sessions (session_hash,user_id,created_at,expires_at)
  VALUES (@session_hash,@user_id,@created_at,@expires_at)
`);
const sessionUserStmt=db.prepare(`
  SELECT u.*
  FROM app_sessions s
  JOIN app_users u ON u.user_id=s.user_id
  WHERE s.session_hash=? AND s.expires_at>?
`);
const deleteSessionStmt=db.prepare(`DELETE FROM app_sessions WHERE session_hash=?`);

const upsertFullListingStmt=db.prepare(`
  INSERT INTO rental_listings (
    listing_id,owner_email,title,total_quantity,cancellation_policy,
    moderation_status,lifecycle_status,availability_confirmed_at,booking_mode,supplier_response_hours,
    data_json,created_at,updated_at
  )
  VALUES (
    @listing_id,@owner_email,@title,@total_quantity,@cancellation_policy,
    @moderation_status,@lifecycle_status,@availability_confirmed_at,@booking_mode,@supplier_response_hours,
    @data_json,@created_at,@updated_at
  )
  ON CONFLICT(listing_id) DO UPDATE SET
    owner_email=excluded.owner_email,
    title=excluded.title,
    total_quantity=excluded.total_quantity,
    cancellation_policy=excluded.cancellation_policy,
    moderation_status=excluded.moderation_status,
    lifecycle_status=excluded.lifecycle_status,
    availability_confirmed_at=excluded.availability_confirmed_at,
    booking_mode=excluded.booking_mode,
    supplier_response_hours=excluded.supplier_response_hours,
    data_json=excluded.data_json,
    updated_at=excluded.updated_at
  WHERE rental_listings.owner_email = excluded.owner_email COLLATE NOCASE
`);

// Existing inventory and booking rows stay intact. Publication is opt-in per revision.
db.exec(`
  CREATE TABLE IF NOT EXISTS listing_reviews (
    listing_id TEXT PRIMARY KEY REFERENCES rental_listings(listing_id),
    revision TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending_review','approved','rejected')),
    draft_json TEXT NOT NULL,
    reason TEXT,
    approved_revision TEXT
  );
  CREATE TABLE IF NOT EXISTS listing_review_history (
    revision TEXT PRIMARY KEY,
    listing_id TEXT NOT NULL,
    status TEXT NOT NULL,
    reviewed_json TEXT NOT NULL,
    admin_id TEXT NOT NULL,
    decided_at TEXT NOT NULL,
    reason TEXT
  );
`);

const publicListingFilter=`listing_id NOT LIKE 'synthetic-launch-%' AND EXISTS (SELECT 1 FROM listing_reviews r WHERE r.listing_id=rental_listings.listing_id
      AND r.status='approved' AND r.revision=r.approved_revision)
    AND COALESCE(moderation_status,'active')='active'
    AND COALESCE(lifecycle_status,'active')='active'
    AND (availability_confirmed_at IS NULL OR datetime(availability_confirmed_at) >= datetime('now','-30 days'))`;

const listPublicFullListingsStmt=db.prepare(`
  SELECT data_json FROM rental_listings WHERE ${publicListingFilter}
  ORDER BY created_at DESC, listing_id DESC
`);
const getLatestOwnerPublicListingStmt=db.prepare(`
  SELECT listing_id, owner_email, data_json FROM rental_listings
  WHERE owner_email=? COLLATE NOCASE AND ${publicListingFilter}
  ORDER BY created_at DESC, listing_id DESC LIMIT 1
`);
const getPublicFullListingStmt=db.prepare(`
  SELECT data_json FROM rental_listings WHERE listing_id=? AND ${publicListingFilter}
`);

const listOwnerFullListingsStmt=db.prepare(`
  SELECT data_json
  FROM rental_listings
  WHERE owner_email=? COLLATE NOCASE
  ORDER BY COALESCE(updated_at,created_at) DESC
`);

export function createAppUser({
  email,password,role='supplier',displayName=null,businessName=null,country=null,city=null
}){
  const normalized=String(email||'').trim().toLowerCase();
  if(!normalized || !String(password||'').length) throw new Error('Email and password are required');
  if(!['customer','supplier','admin'].includes(role)) throw new Error('Invalid role');
  if(userByEmailStmt.get(normalized)){
    const err=new Error('Email already registered'); err.code='EMAIL_EXISTS'; throw err;
  }

  const salt=crypto.randomBytes(16).toString('hex');
  const now=new Date().toISOString();
  const userId=`USR-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  insertUserStmt.run({
    user_id:userId,
    email:normalized,
    password_salt:salt,
    password_hash:hashPassword(password,salt),
    role,
    display_name:displayName,
    business_name:businessName,
    country,
    city,
    created_at:now,
    updated_at:now
  });
  return publicUser(userByIdStmt.get(userId));
}


export function enableSupplierForUser(userId){
  const row=userByIdStmt.get(String(userId||''));
  if(!row) throw new Error('User not found');
  if(row.role==='admin' || row.role==='supplier') return publicUser(row);
  updateUserRoleStmt.run('supplier',new Date().toISOString(),row.user_id);
  return publicUser(userByIdStmt.get(row.user_id));
}

const demoSupplierEmail='demo@rentinorbit.test';
const demoAdminEmail='admin@rentinorbit.test';

function demoAccountAllowed(email){
  if(!isDeploymentEnvironment()) return true;
  if(email===demoAdminEmail) return false;
  return email!==demoSupplierEmail || isStagingEnvironment();
}

export function authenticateAppUser(email,password){
  const row=userByEmailStmt.get(String(email||'').trim().toLowerCase());
  if(!row || !demoAccountAllowed(row.email)) return null;
  const supplied=Buffer.from(hashPassword(password,row.password_salt),'hex');
  const expected=Buffer.from(row.password_hash,'hex');
  if(supplied.length!==expected.length || !crypto.timingSafeEqual(supplied,expected)) return null;
  return publicUser(row);
}

export function createAppSession(userId,{days=14}={}){
  const token=crypto.randomBytes(32).toString('hex');
  const sessionHash=crypto.createHash('sha256').update(token).digest('hex');
  const created=new Date();
  const expires=new Date(created.getTime()+days*86400000);
  insertSessionStmt.run({
    session_hash:sessionHash,
    user_id:userId,
    created_at:created.toISOString(),
    expires_at:expires.toISOString()
  });
  return {token,expiresAt:expires.toISOString()};
}

export function getAppUserBySessionToken(token){
  if(!token) return null;
  const hash=crypto.createHash('sha256').update(String(token)).digest('hex');
  const row=sessionUserStmt.get(hash,new Date().toISOString());
  return row && demoAccountAllowed(row.email) ? publicUser(row) : null;
}

export function deleteAppSession(token){
  if(!token) return;
  const hash=crypto.createHash('sha256').update(String(token)).digest('hex');
  deleteSessionStmt.run(hash);
}

export function seedDefaultUsers(){
  const seeds=[
    {email:demoSupplierEmail,password:'demo123',role:'supplier',displayName:'Demo Supplier',businessName:'RentInOrbit Demo Rentals',country:'LT',city:'Klaipėda'},
    {email:demoAdminEmail,password:'admin123',role:'admin',displayName:'RentInOrbit Admin',businessName:'RentInOrbit',country:'LT',city:'Vilnius'}
  ];
  for(const s of seeds){
    if(demoAccountAllowed(s.email) && !userByEmailStmt.get(s.email)) createAppUser(s);
  }
}

function parseListingRow(row){
  if(!row?.data_json) return null;
  try{return JSON.parse(row.data_json);}catch{return null;}
}

export function saveFullRentalListing(listing, ownerEmail){
  const now=new Date().toISOString();
  const id=String(listing.id||listing.listingId||`L-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`);
  const normalized={
    ...listing,
    id,
    ownerEmail:String(ownerEmail||listing.ownerEmail||'').toLowerCase(),
    moderationStatus:listing.moderationStatus||'active',
    lifecycleStatus:listing.lifecycleStatus||'active',
    availabilityConfirmedAt:listing.availabilityConfirmedAt===null?null:(listing.availabilityConfirmedAt||now),
    bookingMode:listing.bookingMode==='instant'?'instant':'request',
    supplierResponseHours:Math.max(1,Math.min(48,Number(listing.supplierResponseHours||4)))
  };

  const existingOwner=db.prepare('SELECT owner_email FROM rental_listings WHERE listing_id=?').get(id);
  if(existingOwner && String(existingOwner.owner_email||'').toLowerCase()!==normalized.ownerEmail){
    throw Object.assign(new Error('Skelbimas nepriklauso šiai paskyrai.'),{code:'LISTING_OWNERSHIP_DENIED'});
  }
  upsertFullListingStmt.run({
    listing_id:id,
    owner_email:normalized.ownerEmail,
    title:normalized.title||'Rental item',
    total_quantity:Number(normalized.quantity||0),
    cancellation_policy:normalized.cancellationPolicy||'moderate',
    moderation_status:normalized.moderationStatus,
    lifecycle_status:normalized.lifecycleStatus,
    availability_confirmed_at:normalized.availabilityConfirmedAt,
    booking_mode:normalized.bookingMode,
    supplier_response_hours:normalized.supplierResponseHours,
    data_json:JSON.stringify(normalized),
    created_at:listing.createdAt||now,
    updated_at:now
  });
  return normalized;
}

export function getFullRentalListing(listingId){
  const row=db.prepare(`SELECT data_json FROM rental_listings WHERE listing_id=?`).get(String(listingId));
  return parseListingRow(row);
}

export function listPublicRentalListings(){
  return listPublicFullListingsStmt.all().map(parseListingRow).filter(Boolean);
}

export function getLatestOwnerPublicListing(ownerEmail){
  const row=getLatestOwnerPublicListingStmt.get(String(ownerEmail||''));
  const listing=parseListingRow(row);
  return listing?.id===row?.listing_id&&typeof listing?.title==='string'&&listing.title.trim()?{listing,ownerEmail:row.owner_email}:null;
}

export function getPublicRentalListing(listingId){
  return parseListingRow(getPublicFullListingStmt.get(String(listingId)));
}

export function listOwnerRentalListings(ownerEmail){
  return listOwnerFullListingsStmt.all(String(ownerEmail||'')).map(parseListingRow).filter(Boolean).map(listing=>{
    const review=db.prepare('SELECT * FROM listing_reviews WHERE listing_id=?').get(listing.id);
    return {...(review?JSON.parse(review.draft_json):listing),
      lifecycleStatus:listing.lifecycleStatus, moderationStatus:listing.moderationStatus,
      reviewStatus:review?.status||'pending_review', reviewReason:review?.reason||null};
  });
}

const reviewedContent=listing=>JSON.stringify(Object.keys(listing).sort()
  .filter(key=>!['id','ownerEmail','moderationStatus','lifecycleStatus','availabilityConfirmedAt','createdAt','reviewStatus','reviewReason'].includes(key))
  .map(key=>[key,listing[key]]));

export function submitListingReview(listing,ownerEmail){
  return db.transaction(()=>{
    const id=String(listing.id||`L-${crypto.randomUUID()}`);
    const existing=getRentalListing(id);
    if(existing && (existing.ownerEmail?.toLowerCase()!==ownerEmail.toLowerCase() || ['archived','deleted'].includes(existing.lifecycleStatus)))
      throw new Error('Skelbimo redaguoti negalima.');
    if(existing)assertRentalListingInventoryCapacity(id,listing.quantity);
    const draft={...listing,id,ownerEmail};
    const review=db.prepare('SELECT * FROM listing_reviews WHERE listing_id=?').get(id);
    if(review && review.status!=='rejected' && reviewedContent(JSON.parse(review.draft_json))===reviewedContent(draft))
      return {...draft,reviewStatus:review.status};
    if(!existing) saveFullRentalListing({...draft,moderationStatus:'active'},ownerEmail);
    db.prepare(`INSERT INTO listing_reviews(listing_id,revision,status,draft_json,reason) VALUES (?,?,'pending_review',?,NULL)
      ON CONFLICT(listing_id) DO UPDATE SET revision=excluded.revision,status=excluded.status,draft_json=excluded.draft_json,reason=NULL`)
      .run(id,crypto.randomUUID(),JSON.stringify(draft));
    return {...draft,reviewStatus:'pending_review'};
  }).immediate();
}

export function listPendingListingReviews(){
  return db.prepare(`SELECT l.listing_id AS listingId,l.owner_email AS ownerEmail,l.title,
      r.revision,r.draft_json AS draftJson,l.data_json AS savedJson
    FROM rental_listings l LEFT JOIN listing_reviews r ON r.listing_id=l.listing_id
    WHERE l.data_json IS NOT NULL AND COALESCE(l.lifecycle_status,'active') NOT IN ('archived','deleted')
      AND (r.status='pending_review' OR r.status IS NULL) ORDER BY l.updated_at DESC`).all()
    .map(({draftJson,savedJson,...row})=>({...row,listing:JSON.parse(draftJson||savedJson)}));
}

export function decideListingReview({listingId,revision,status,reason,adminId,validate}){
  return db.transaction(()=>{
    const current=getRentalListing(listingId);
    const review=db.prepare('SELECT * FROM listing_reviews WHERE listing_id=?').get(listingId);
    const published=getFullRentalListing(listingId);
    if(!current||!published||['archived','deleted'].includes(current.lifecycleStatus))
      throw Object.assign(new Error('Skelbimas nerastas.'),{status:404});
    if((review?.status && review.status!=='pending_review') || revision!==(review?.revision||null))
      throw Object.assign(new Error('Skelbimas pasikeitė. Atnaujinkite peržiūrą.'),{status:409});
    const draft=review?JSON.parse(review.draft_json):published;
    if(status==='approved'){
      const approved=validate(draft);
      assertRentalListingInventoryCapacity(listingId,draft.quantity);
      saveFullRentalListing({...approved,id:listingId,moderationStatus:current.moderationStatus,
        lifecycleStatus:current.lifecycleStatus,availabilityConfirmedAt:current.availabilityConfirmedAt},current.ownerEmail);
    }
    const decidedAt=new Date().toISOString();
    const decidedRevision=review?.revision||crypto.randomUUID();
    db.prepare(`INSERT INTO listing_reviews(listing_id,revision,status,draft_json,reason,approved_revision) VALUES (?,?,?,?,?,?)
      ON CONFLICT(listing_id) DO UPDATE SET status=excluded.status,reason=excluded.reason,approved_revision=excluded.approved_revision`)
      .run(listingId,decidedRevision,status,JSON.stringify(draft),reason,status==='approved'?decidedRevision:review?.approved_revision||null);
    db.prepare('INSERT INTO listing_review_history VALUES (?,?,?,?,?,?,?)')
      .run(decidedRevision,listingId,status,JSON.stringify(draft),adminId,decidedAt,reason);
    createRentalNotification({
      uniqueKey:'listing-review:'+decidedRevision,audience:'supplier',userEmail:current.ownerEmail,
      type:'listing.'+status,title:status==='approved'?'Skelbimas patvirtintas':'Skelbimas atmestas',
      message:draft.title+(reason?' · '+reason:'')
    });
    enqueueTransactionalEmail({recipient:current.ownerEmail,templateKey:'listing_review_decision',
      subject:status==='approved'?'RentInOrbit – skelbimas patvirtintas':'RentInOrbit – skelbimas atmestas',
      payload:{title:draft.title,status,reason},dedupeKey:'listing-review-decision:'+decidedRevision});
    return {listingId,status,decidedAt};
  }).immediate();
}

// Archive rather than physically delete a listing referenced by historical rentals.
export function archiveOwnerRentalListing(listingId,ownerEmail){
  const id=String(listingId||'');
  const owner=String(ownerEmail||'').trim().toLowerCase();
  const row=db.prepare('SELECT data_json FROM rental_listings WHERE listing_id=? AND owner_email=? COLLATE NOCASE').get(id,owner);
  if(!row) return null;
  const listing=parseListingRow(row);
  const archived={...listing,lifecycleStatus:'archived',moderationStatus:'paused',archivedAt:new Date().toISOString()};
  const result=db.prepare(`UPDATE rental_listings SET lifecycle_status='archived',moderation_status='paused',data_json=?,updated_at=? WHERE listing_id=? AND owner_email=? COLLATE NOCASE`)
    .run(JSON.stringify(archived),archived.archivedAt,id,owner);
  return result.changes?archived:null;
}

export function deleteOwnerRentalListing(listingId,ownerEmail){
  return !!archiveOwnerRentalListing(listingId,ownerEmail);
}


db.exec(`
  CREATE TABLE IF NOT EXISTS stripe_connections (
    user_id TEXT PRIMARY KEY,
    user_email TEXT NOT NULL,
    stripe_account_id TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

for (const sql of [
  `ALTER TABLE stripe_connections ADD COLUMN connect_api TEXT`,
  `ALTER TABLE stripe_connections ADD COLUMN transfer_capability_status TEXT DEFAULT 'unknown'`,
  `ALTER TABLE stripe_connections ADD COLUMN requirements_json TEXT DEFAULT '[]'`
]) {
  try { db.exec(sql); } catch (err) {
    if (!String(err.message).includes('duplicate column name')) throw err;
  }
}

installStripeDirectChargeSchema(db);
installStripeRentalDisputes(db);
// Additive SCT TEST snapshot table. Does not activate or convert Direct Charges.
installSctBookingBindings(db);
// Additive audit ledger; no SCT payment settlement is activated on public routes.
installSctPaymentSettlements(db);

for (const sql of [
  `ALTER TABLE rental_bookings ADD COLUMN payment_token_hash TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN stripe_payment_intent_id TEXT`,
  `ALTER TABLE rental_bookings ADD COLUMN payment_status TEXT DEFAULT 'unpaid'`,
  `ALTER TABLE rental_bookings ADD COLUMN platform_fee_amount REAL`,
  `ALTER TABLE rental_bookings ADD COLUMN supplier_amount REAL`
]) {
  try { db.exec(sql); } catch (err) {
    if (!String(err.message).includes('duplicate column name')) throw err;
  }
}


const upsertStripeConnectionStmt=db.prepare(`
  INSERT INTO stripe_connections (user_id,user_email,stripe_account_id,connect_api,transfer_capability_status,requirements_json,created_at,updated_at)
  VALUES (@user_id,@user_email,@stripe_account_id,@connect_api,@transfer_capability_status,@requirements_json,@created_at,@updated_at)
  ON CONFLICT(user_id) DO UPDATE SET
    user_email=excluded.user_email,
    stripe_account_id=excluded.stripe_account_id,
    connect_api=COALESCE(excluded.connect_api,stripe_connections.connect_api),
    transfer_capability_status=COALESCE(excluded.transfer_capability_status,stripe_connections.transfer_capability_status),
    requirements_json=COALESCE(excluded.requirements_json,stripe_connections.requirements_json),
    updated_at=excluded.updated_at
`);
const stripeConnectionByUserStmt=db.prepare(`
  SELECT user_id AS userId,user_email AS userEmail,stripe_account_id AS stripeAccountId,
         connect_api AS connectApi,transfer_capability_status AS transferCapabilityStatus,
         requirements_json AS requirementsJson,created_at AS createdAt,updated_at AS updatedAt
  FROM stripe_connections WHERE user_id=?
`);
const stripeConnectionByEmailStmt=db.prepare(`
  SELECT user_id AS userId,user_email AS userEmail,stripe_account_id AS stripeAccountId,
         connect_api AS connectApi,transfer_capability_status AS transferCapabilityStatus,
         requirements_json AS requirementsJson,created_at AS createdAt,updated_at AS updatedAt
  FROM stripe_connections WHERE user_email=? COLLATE NOCASE
`);

const bookingPaymentTokenStmt=db.prepare(`
  SELECT booking_id AS bookingId,listing_id AS listingId,order_value AS orderValue,
         payment_token_hash AS paymentTokenHash,payment_status AS paymentStatus,
         stripe_payment_intent_id AS stripePaymentIntentId,
         guest_access_revoked_at AS guestAccessRevokedAt
  FROM rental_bookings WHERE booking_id=?
`);

const setBookingPaymentStmt=db.prepare(`
  UPDATE rental_bookings
  SET stripe_payment_intent_id=@payment_intent_id,
      payment_status=@payment_status,
      platform_fee_amount=@platform_fee_amount,
      supplier_amount=@supplier_amount,
      payment_provider=COALESCE(@payment_provider,payment_provider),
      updated_at=@updated_at
  WHERE booking_id=@booking_id
`);

const setBookingPayoutStmt=db.prepare(`
  UPDATE rental_bookings
  SET payout_status=@payout_status,
      payout_amount=@payout_amount,
      payout_reference=@payout_reference,
      payout_ready_at=CASE WHEN @payout_status='ready' THEN @updated_at ELSE payout_ready_at END,
      payout_completed_at=CASE WHEN @payout_status='paid' THEN @updated_at ELSE payout_completed_at END,
      updated_at=@updated_at
  WHERE booking_id=@booking_id
`);

export function saveStripeConnection({userId,userEmail,stripeAccountId,connectApi=null,transferCapabilityStatus='unknown',requirements=[]}){
  const now=new Date().toISOString();
  upsertStripeConnectionStmt.run({
    user_id:userId,user_email:userEmail,stripe_account_id:stripeAccountId,
    connect_api:connectApi,transfer_capability_status:transferCapabilityStatus,
    requirements_json:JSON.stringify(Array.isArray(requirements)?requirements:[]),
    created_at:now,updated_at:now
  });
  return stripeConnectionByUserStmt.get(userId)||null;
}

export function updateStripeConnectionCapability({userId,connectApi='v2_merchant_direct',transferCapabilityStatus='unknown',requirements=[]}){
  const existing=stripeConnectionByUserStmt.get(userId);
  if(!existing) return null;
  return saveStripeConnection({
    userId:existing.userId,userEmail:existing.userEmail,stripeAccountId:existing.stripeAccountId,
    connectApi,transferCapabilityStatus,requirements
  });
}

export function getStripeConnectionByUserId(userId){
  return stripeConnectionByUserStmt.get(userId)||null;
}

export function getStripeConnectionByEmail(email){
  return stripeConnectionByEmailStmt.get(String(email||''))||null;
}

export function verifyBookingPaymentToken(bookingId,token){
  const row=bookingPaymentTokenStmt.get(bookingId);
  if(!row?.paymentTokenHash || row.guestAccessRevokedAt || !token) return null;
  const supplied=crypto.createHash('sha256').update(String(token)).digest('hex');
  const a=Buffer.from(row.paymentTokenHash,'hex');
  const b=Buffer.from(supplied,'hex');
  if(a.length!==b.length || !crypto.timingSafeEqual(a,b)) return null;
  return row;
}

export function revokeBookingGuestAccess(bookingId){
  return db.prepare(`UPDATE rental_bookings SET guest_access_revoked_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP
    WHERE booking_id=? AND guest_access_revoked_at IS NULL`).run(String(bookingId)).changes===1;
}

export function setBookingPaymentDetails({
  bookingId,paymentIntentId,paymentStatus='requires_payment_method',
  platformFeeAmount=0,supplierAmount=0,paymentProvider=null
}){
  setBookingPaymentStmt.run({
    booking_id:bookingId,
    payment_intent_id:paymentIntentId,
    payment_status:paymentStatus,
    platform_fee_amount:Number(platformFeeAmount||0),
    supplier_amount:Number(supplierAmount||0),
    payment_provider:paymentProvider,
    updated_at:new Date().toISOString()
  });
  return rentalBookingStmt.get(bookingId)||null;
}

export function setBookingPayoutDetails(bookingId,{status='not_ready',amount=0,reference=null}={}){
  setBookingPayoutStmt.run({
    booking_id:String(bookingId),
    payout_status:String(status||'not_ready'),
    payout_amount:Math.max(0,Number(amount||0)),
    payout_reference:reference?String(reference):null,
    updated_at:new Date().toISOString()
  });
  return rentalBookingStmt.get(String(bookingId))||null;
}

export function getRentalBookingById(bookingId){
  return rentalBookingStmt.get(bookingId)||null;
}


export function getCustomerBookingByAccessToken(bookingId, accessToken) {
  const paymentRow=verifyBookingPaymentToken(bookingId,accessToken);
  if(!paymentRow) return null;
  const booking=getRentalBookingById(bookingId);
  if(!booking) return null;
  const listing=getRentalListing(booking.listingId);
  return {
    ...booking,
    title:listing?.title || 'Rental item',
    cancellationPolicy:listing?.cancellationPolicy || 'moderate'
  };
}


const expirePendingStmt=db.prepare(`
  UPDATE rental_bookings
  SET status='expired',updated_at=@now
  WHERE status='pending'
    AND COALESCE(payment_status,'unpaid')!='paid'
    AND expires_at IS NOT NULL
    AND expires_at<=@now
    AND stripe_payment_intent_id IS NULL
    AND security_deposit_payment_intent_id IS NULL
`);

const setStripeRefundStmt=db.prepare(`
  UPDATE rental_bookings
  SET stripe_refund_id=@refund_id,
      refund_status=@refund_status,
      refund_amount=CASE WHEN @refund_amount IS NULL THEN refund_amount ELSE @refund_amount END,
      payment_status=CASE
        WHEN @refund_status='succeeded' AND COALESCE(@refund_amount,0)>=order_value THEN 'refunded'
        WHEN @refund_status='succeeded' AND COALESCE(@refund_amount,0)>0 THEN 'partially_refunded'
        ELSE payment_status
      END,
      updated_at=@updated_at
  WHERE booking_id=@booking_id
`);

export function expireStalePendingBookings(now=new Date()){
  const iso=now.toISOString();
  const stale=db.prepare(`SELECT booking_id AS bookingId FROM rental_bookings WHERE status='pending' AND COALESCE(payment_status,'unpaid')!='paid' AND expires_at IS NOT NULL AND expires_at<=? AND stripe_payment_intent_id IS NULL AND security_deposit_payment_intent_id IS NULL`).all(iso);
  if(stale.length) expirePendingStmt.run({now:iso});
  return stale.map(x=>x.bookingId);
}

// Read-only, bounded operations queue for expired pending bookings that still
// have provider objects. Excludes customer PII and all Stripe object IDs.
const unresolvedExpiryStmt=db.prepare(`
  SELECT booking_id AS bookingId,
         listing_id AS listingId,
         expires_at AS expiresAt,
         CASE WHEN stripe_payment_intent_id IS NOT NULL THEN 1 ELSE 0 END AS hasPaymentIntent,
         CASE WHEN security_deposit_payment_intent_id IS NOT NULL THEN 1 ELSE 0 END AS hasDepositIntent
  FROM rental_bookings
  WHERE status='pending'
    AND expires_at IS NOT NULL
    AND expires_at <= @now
    AND (stripe_payment_intent_id IS NOT NULL OR security_deposit_payment_intent_id IS NOT NULL)
  ORDER BY expires_at ASC, booking_id ASC
  LIMIT @limit
`);
export function listUnreconciledExpiredBookings({now=new Date(),limit=50}={}){
  const safeLimit=Number.isFinite(Number(limit))?Math.max(1,Math.min(100,Math.trunc(Number(limit)))):50;
  return unresolvedExpiryStmt.all({now:now.toISOString(),limit:safeLimit})
    .map(row=>({...row,hasPaymentIntent:Boolean(row.hasPaymentIntent),hasDepositIntent:Boolean(row.hasDepositIntent)}));
}

export function setStripeRefundDetails(bookingId,{refundId=null,refundStatus=null,refundAmount=null}={}){
  setStripeRefundStmt.run({
    booking_id:bookingId,
    refund_id:refundId,
    refund_status:refundStatus,
    refund_amount:refundAmount==null?null:Math.max(0,Number(refundAmount||0)),
    updated_at:new Date().toISOString()
  });
  return rentalBookingStmt.get(bookingId)||null;
}


const setStatusAfterRefundStmt=db.prepare(`
  UPDATE rental_bookings SET status=@status,updated_at=@updated_at WHERE booking_id=@booking_id
`);

export function setRentalBookingStatusAfterRefund(bookingId,status){
  // This operation is only for a supplier-declined request after the
  // provider-aware cancellation/refund has already reached cancelled.
  // Never expose an arbitrary state transition through this helper.
  if(status!=='declined')
    throw Object.assign(new Error('Invalid post-refund booking status'),{code:'INVALID_TRANSITION'});
  return db.transaction(()=>{
    const booking=rentalBookingStmt.get(bookingId);
    if(!booking)return null;
    if(booking.status!=='cancelled')
      throw Object.assign(new Error('Post-refund decline requires cancelled booking'),{code:'INVALID_TRANSITION'});
    setStatusAfterRefundStmt.run({
      booking_id:bookingId,
      status,
      updated_at:new Date().toISOString()
    });
    return rentalBookingStmt.get(bookingId)||null;
  }).immediate();
}


// A retry claim must be atomic. Reading status then unconditionally updating
// allows simultaneous Stripe deliveries to BOTH take ownership of one event.
const claimWebhookRetryStmt=db.prepare(`
  UPDATE webhook_events
  SET status='processing',
      processing_started_at=@now,
      processed_at=NULL,
      error_message=NULL
  WHERE event_id=@event_id
    AND (
      status='failed'
      OR (status='processing' AND processing_started_at IS NOT NULL
          AND processing_started_at < @stale_before)
    )
`);

export function claimWebhookRetry(eventId,{staleMinutes=5}={}){
  const now=new Date();
  const staleBefore=new Date(now.getTime()-Math.max(1,Number(staleMinutes||5))*60000);
  const result=claimWebhookRetryStmt.run({
    event_id:eventId,
    now:now.toISOString(),
    stale_before:staleBefore.toISOString()
  });
  return {claimed:result.changes===1,event:getWebhookEvent(eventId)};
}


db.exec(`
  CREATE TABLE IF NOT EXISTS rental_notifications (
    notification_id TEXT PRIMARY KEY,
    unique_key TEXT UNIQUE,
    audience TEXT NOT NULL,
    user_email TEXT,
    booking_id TEXT,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL,
    read_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_notifications_user_created
    ON rental_notifications(user_email,created_at DESC);

  CREATE INDEX IF NOT EXISTS idx_notifications_booking_created
    ON rental_notifications(booking_id,created_at ASC);
`);


const insertNotificationStmt=db.prepare(`
  INSERT OR IGNORE INTO rental_notifications (
    notification_id,unique_key,audience,user_email,booking_id,type,title,message,created_at,read_at
  ) VALUES (
    @notification_id,@unique_key,@audience,@user_email,@booking_id,@type,@title,@message,@created_at,NULL
  )
`);

const supplierNotificationsStmt=db.prepare(`
  SELECT notification_id AS notificationId,unique_key AS uniqueKey,
         audience,user_email AS userEmail,booking_id AS bookingId,
         type,title,message,created_at AS createdAt,read_at AS readAt
  FROM rental_notifications
  WHERE audience='supplier' AND user_email=? COLLATE NOCASE
  ORDER BY created_at DESC
  LIMIT ?
`);

const bookingNotificationsStmt=db.prepare(`
  SELECT notification_id AS notificationId,audience,user_email AS userEmail,
         booking_id AS bookingId,type,title,message,created_at AS createdAt,read_at AS readAt
  FROM rental_notifications
  WHERE booking_id=?
  ORDER BY created_at ASC
`);

const markNotificationReadStmt=db.prepare(`
  UPDATE rental_notifications SET read_at=@read_at
  WHERE notification_id=@notification_id AND user_email=@user_email COLLATE NOCASE
`);

export function createRentalNotification({
  uniqueKey=null,audience,userEmail=null,bookingId=null,type,title,message
}){
  const id=`NT-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  insertNotificationStmt.run({
    notification_id:id,
    unique_key:uniqueKey,
    audience,
    user_email:userEmail,
    booking_id:bookingId,
    type,
    title,
    message,
    created_at:new Date().toISOString()
  });
  return id;
}

export function listCustomerNotifications(userEmail,{limit=100}={}){
  return db.prepare(`SELECT notification_id AS notificationId,audience,user_email AS userEmail,booking_id AS bookingId,type,title,message,created_at AS createdAt,read_at AS readAt FROM rental_notifications WHERE audience='customer' AND user_email=? COLLATE NOCASE ORDER BY created_at DESC LIMIT ?`).all(String(userEmail||''),Math.max(1,Math.min(200,Number(limit||100))));
}
export function markCustomerNotificationRead(notificationId,userEmail){
  markNotificationReadStmt.run({notification_id:notificationId,user_email:userEmail,read_at:new Date().toISOString()});return true;
}

export function listSupplierNotifications(userEmail,{limit=100}={}){
  return supplierNotificationsStmt.all(String(userEmail||''),Math.max(1,Math.min(200,Number(limit||100))));
}

export function listBookingNotifications(bookingId){
  return bookingNotificationsStmt.all(String(bookingId));
}

export function markSupplierNotificationRead(notificationId,userEmail){
  markNotificationReadStmt.run({
    notification_id:notificationId,
    user_email:userEmail,
    read_at:new Date().toISOString()
  });
  return true;
}


db.exec(`
  CREATE TABLE IF NOT EXISTS rental_saved_searches (
    saved_search_id TEXT PRIMARY KEY,
    user_email TEXT NOT NULL,
    name TEXT NOT NULL,
    query_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_saved_searches_user
    ON rental_saved_searches(user_email, updated_at DESC);
`);

const upsertSavedSearchStmt=db.prepare(`
  INSERT INTO rental_saved_searches(saved_search_id,user_email,name,query_json,created_at,updated_at)
  VALUES(@saved_search_id,@user_email,@name,@query_json,@created_at,@updated_at)
  ON CONFLICT(saved_search_id) DO UPDATE SET
    name=excluded.name,
    query_json=excluded.query_json,
    updated_at=excluded.updated_at
`);
const listSavedSearchesStmt=db.prepare(`
  SELECT saved_search_id AS savedSearchId,name,query_json AS queryJson,
         created_at AS createdAt,updated_at AS updatedAt
  FROM rental_saved_searches
  WHERE user_email=? COLLATE NOCASE
  ORDER BY updated_at DESC
`);
const deleteSavedSearchStmt=db.prepare(`
  DELETE FROM rental_saved_searches
  WHERE saved_search_id=@saved_search_id AND user_email=@user_email COLLATE NOCASE
`);

export function saveRentalSearch(userEmail,{savedSearchId=null,name='Saved search',query={}}={}){
  const now=new Date().toISOString();
  const id=savedSearchId||`SS-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  upsertSavedSearchStmt.run({
    saved_search_id:id,user_email:userEmail,name:String(name).slice(0,80),
    query_json:JSON.stringify(query||{}),created_at:now,updated_at:now
  });
  return listSavedSearches(userEmail).find(x=>x.savedSearchId===id)||null;
}
export function listSavedSearches(userEmail){
  return listSavedSearchesStmt.all(userEmail).map(x=>{
    try{x.query=JSON.parse(x.queryJson||'{}')}catch{x.query={}}
    delete x.queryJson;
    return x;
  });
}
export function deleteRentalSavedSearch(userEmail,savedSearchId){
  return deleteSavedSearchStmt.run({user_email:userEmail,saved_search_id:savedSearchId}).changes>0;
}


// V54 transactional email outbox: durable queue for production delivery workers.
db.exec(`
CREATE TABLE IF NOT EXISTS email_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipient TEXT NOT NULL,
  template_key TEXT NOT NULL,
  subject TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_email_outbox_status_created
  ON email_outbox(status, created_at);
`);
try{ db.exec(`ALTER TABLE email_outbox ADD COLUMN dedupe_key TEXT`); }catch{}
db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_email_outbox_dedupe_key ON email_outbox(dedupe_key) WHERE dedupe_key IS NOT NULL`);

const enqueueEmailStmt=db.prepare(`
  INSERT OR IGNORE INTO email_outbox(recipient,template_key,subject,payload_json,status,dedupe_key)
  VALUES(?,?,?,?, 'pending',?)
`);
const listEmailOutboxStmt=db.prepare(`
  SELECT id,recipient,template_key AS templateKey,subject,payload_json AS payloadJson,
         status,attempts,last_error AS lastError,created_at AS createdAt,sent_at AS sentAt
  FROM email_outbox
  ORDER BY id DESC
  LIMIT ?
`);

export function enqueueTransactionalEmail({recipient,templateKey,subject,payload={},dedupeKey=null}){
  const email=String(recipient||'').trim().toLowerCase();
  if(!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const key=dedupeKey?String(dedupeKey).slice(0,180):null;
  const info=enqueueEmailStmt.run(email,String(templateKey||'generic').slice(0,80),
    String(subject||'RentInOrbit update').slice(0,180),JSON.stringify(payload||{}),key);
  if(info.changes===0 && key){
    return Number(db.prepare(`SELECT id FROM email_outbox WHERE dedupe_key=?`).get(key)?.id||0)||null;
  }
  return Number(info.lastInsertRowid);
}
export function listEmailOutbox(limit=100){
  const safe=Math.max(1,Math.min(200,Number(limit)||100));
  return listEmailOutboxStmt.all(safe).map(row=>({
    ...row,payload:(()=>{try{return JSON.parse(row.payloadJson||'{}')}catch{return {}}})()
  }));
}


const claimPendingEmailStmt=db.prepare(`
  SELECT id,recipient,template_key AS templateKey,subject,payload_json AS payloadJson,
         status,attempts,created_at AS createdAt
  FROM email_outbox
  WHERE status='pending' AND attempts < ?
  ORDER BY CASE WHEN template_key='contract_withdrawal_receipt' THEN 0 ELSE 1 END,id ASC
  LIMIT ?
`);
const markEmailSendingStmt=db.prepare(`
  UPDATE email_outbox
  SET status='sending', attempts=attempts+1, last_error=NULL
  WHERE id=? AND status='pending'
`);
const markEmailSentStmt=db.prepare(`
  UPDATE email_outbox SET status='sent', sent_at=CURRENT_TIMESTAMP, last_error=NULL WHERE id=?
`);
const markEmailFailedStmt=db.prepare(`
  UPDATE email_outbox SET status=?, last_error=? WHERE id=?
`);
// Keep the same provider key across an interrupted delivery, including process restart.
// Resend retains keys for 24h; stop at 23h rather than risk a new duplicate send.
db.exec(`CREATE TABLE IF NOT EXISTS email_delivery_attempts(
 outbox_id INTEGER PRIMARY KEY REFERENCES email_outbox(id),delivery_key TEXT NOT NULL UNIQUE,
 first_attempt_ms INTEGER NOT NULL,payload_digest TEXT)`);
export function bindTransactionalEmailPayload(id,key,digest,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(digest||''))throw Error('EMAIL_PAYLOAD_DIGEST_INVALID');
 return db.transaction(()=>{
  const row=db.prepare('SELECT * FROM email_delivery_attempts WHERE outbox_id=?').get(Number(id));
  if(!row||row.delivery_key!==key)throw Error('EMAIL_DELIVERY_BINDING_REQUIRED');
  if(now<row.first_attempt_ms||now-row.first_attempt_ms>=23*3600000)throw Error('EMAIL_DELIVERY_RECONCILIATION_REQUIRED');
  if(row.payload_digest&&row.payload_digest!==digest)throw Error('EMAIL_DELIVERY_PAYLOAD_CHANGED');
  db.prepare('UPDATE email_delivery_attempts SET payload_digest=? WHERE outbox_id=? AND payload_digest IS NULL').run(digest,Number(id));return true;
 })();
}

const claimNewPasswordResetStmt=db.prepare(`
  SELECT id,recipient,template_key AS templateKey,subject,payload_json AS payloadJson,
         status,attempts,created_at AS createdAt
  FROM email_outbox
  WHERE id=? AND status='pending' AND attempts=0 AND template_key='password_reset'
    AND created_at>=datetime(?, 'unixepoch', '-1 minute')
`);

export function claimTransactionalEmails({limit=20,maxAttempts=5,now=Date.now(),listingIntakeOnly=false,passwordResetId=null}={}){
  const safeLimit=Math.max(1,Math.min(100,Number(limit)||20));
  const safeAttempts=Math.max(1,Math.min(20,Number(maxAttempts)||5));
  const candidates=passwordResetId!==null?claimNewPasswordResetStmt.all(passwordResetId,Math.floor(now/1000)):listingIntakeOnly?db.prepare(`SELECT id,recipient,template_key AS templateKey,subject,payload_json AS payloadJson,status,attempts,created_at AS createdAt FROM email_outbox WHERE status='pending' AND attempts < ? AND template_key IN ('password_reset','listing_intake_welcome','listing_review_submitted','listing_review_decision','contract_withdrawal_receipt','contract_withdrawal_notice') ORDER BY CASE WHEN template_key='contract_withdrawal_receipt' THEN 0 ELSE 1 END,id ASC LIMIT ?`).all(safeAttempts,safeLimit):claimPendingEmailStmt.all(safeAttempts,safeLimit);
  const claimed=[];
  const claim=db.transaction(()=>{
    for(const row of candidates){
      const changed=markEmailSendingStmt.run(row.id);
      if(changed.changes===1){
        let attempt=db.prepare('SELECT * FROM email_delivery_attempts WHERE outbox_id=?').get(row.id);
        if(!attempt&&Number(row.attempts)>0){markEmailFailedStmt.run('failed','EMAIL_DELIVERY_RECONCILIATION_REQUIRED',row.id);continue;}
        if(!attempt){
          db.prepare('INSERT INTO email_delivery_attempts(outbox_id,delivery_key,first_attempt_ms) VALUES(?,?,?)').run(row.id,'rio-mail-'+crypto.randomUUID(),now);
          attempt=db.prepare('SELECT * FROM email_delivery_attempts WHERE outbox_id=?').get(row.id);
        }
        if(now<attempt.first_attempt_ms||now-attempt.first_attempt_ms>=23*3600000){markEmailFailedStmt.run('failed','EMAIL_DELIVERY_RECONCILIATION_REQUIRED',row.id);continue;}
        let payload={}; try{ payload=JSON.parse(row.payloadJson||'{}') }catch{}
        claimed.push({...row,payload,attempts:Number(row.attempts||0)+1,status:'sending',deliveryIdempotencyKey:attempt.delivery_key,firstAttemptMs:attempt.first_attempt_ms});
      }
    }
  });
  claim();
  return claimed;
}
db.exec(`CREATE TABLE IF NOT EXISTS email_delivery_receipts(
 outbox_id INTEGER PRIMARY KEY REFERENCES email_outbox(id),provider TEXT NOT NULL,
 provider_id TEXT NOT NULL UNIQUE,accepted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
export function completeTransactionalEmail(id,delivery=null){
  return db.transaction(()=>{
    if(delivery?.provider==='resend'){
      if(!/^[a-f0-9-]{36}$/i.test(delivery.id||''))throw new Error('EMAIL_PROVIDER_RECEIPT_REQUIRED');
      const prior=db.prepare('SELECT provider_id FROM email_delivery_receipts WHERE outbox_id=?').get(Number(id));
      if(prior&&prior.provider_id!==delivery.id)throw new Error('EMAIL_RECEIPT_CONFLICT');
      db.prepare('INSERT OR IGNORE INTO email_delivery_receipts(outbox_id,provider,provider_id) VALUES(?,?,?)').run(Number(id),'resend',delivery.id);
    }
    // sent means provider accepted, not mailbox delivery. Inspect provider events.
    return markEmailSentStmt.run(Number(id)).changes===1;
  })();
}
export function failTransactionalEmail(id,error,{maxAttempts=5}={}){
  const row=db.prepare('SELECT attempts FROM email_outbox WHERE id=?').get(Number(id));
  if(!row) return false;
  const terminal=Number(row.attempts)>=Math.max(1,Number(maxAttempts)||5);
  const status=terminal?'failed':'pending';
  return markEmailFailedStmt.run(status,String(error||'Delivery failed').slice(0,1000),Number(id)).changes===1;
}

export function recoverInterruptedTransactionalEmails(){
  return db.prepare(`UPDATE email_outbox
    SET status='pending', last_error='Recovered after process restart'
    WHERE status='sending'`).run().changes;
}

// V57: durable protection against duplicate booking submissions.
db.exec(`
CREATE TABLE IF NOT EXISTS booking_idempotency (
 idempotency_key TEXT PRIMARY KEY,
 request_hash TEXT NOT NULL,
 response_json TEXT,
 status TEXT NOT NULL DEFAULT 'processing',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 completed_at TEXT
);`);
export function beginBookingIdempotency(key,requestHash){
 const k=String(key||'').trim().slice(0,160);
 if(!k||!requestHash)return {state:'disabled'};
 const inserted=db.prepare(`INSERT OR IGNORE INTO booking_idempotency(idempotency_key,request_hash,status) VALUES(?,?,'processing')`).run(k,String(requestHash));
 let row=db.prepare(`SELECT request_hash requestHash,response_json responseJson,status,created_at createdAt FROM booking_idempotency WHERE idempotency_key=?`).get(k);
 if(row.requestHash!==String(requestHash))return {state:'conflict'};
 if(row.status==='completed'&&row.responseJson){try{return {state:'replay',response:JSON.parse(row.responseJson)}}catch{}}
 if(inserted.changes===0){
   const staleBefore=new Date(Date.now()-10*60*1000).toISOString();
   const reclaimed=db.prepare(`UPDATE booking_idempotency
     SET created_at=CURRENT_TIMESTAMP
     WHERE idempotency_key=? AND request_hash=? AND status='processing' AND datetime(created_at) < datetime(?)`)
     .run(k,String(requestHash),staleBefore);
   if(reclaimed.changes===1) return {state:'processing',reclaimed:true};
   return {state:'in_progress'};
 }
 return {state:'processing'};
}
export function completeBookingIdempotency(key,requestHash,response){
 return db.prepare(`UPDATE booking_idempotency SET response_json=?,status='completed',completed_at=CURRENT_TIMESTAMP WHERE idempotency_key=? AND request_hash=?`)
 .run(JSON.stringify(response||{}),String(key||'').trim().slice(0,160),String(requestHash)).changes===1;
}
export function releaseBookingIdempotency(key,requestHash){
  return db.prepare(`DELETE FROM booking_idempotency
    WHERE idempotency_key=? AND request_hash=? AND status='processing'`)
    .run(String(key||'').trim().slice(0,160),String(requestHash)).changes===1;
}


// V205 staging: one-time handover/return codes with minimal retained data.
// Only a salted HMAC digest is stored; the six-digit code is returned to the renter.
db.exec(`
CREATE TABLE IF NOT EXISTS rental_transfer_codes (
  booking_id TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK(purpose IN ('pickup','return')),
  code_digest TEXT NOT NULL,
  salt TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  consumed_at TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY(booking_id,purpose),
  FOREIGN KEY(booking_id) REFERENCES rental_bookings(booking_id)
);
`);
export function rentalIdentityVerificationStatus(_bookingId){
  // Not connected to a regulated ID verification provider: do not claim VERIFIED.
  return 'not_verified';
}
// V206: separate codes per party. The two signatures are independent gates
// for issuing codes; physical transfer requires both completed signatures.
db.exec(`
CREATE TABLE IF NOT EXISTS rental_party_transfer_codes (
  booking_id TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK(purpose IN ('pickup','return')),
  party TEXT NOT NULL CHECK(party IN ('customer','supplier')),
  code_digest TEXT NOT NULL,
  salt TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  consumed_at TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (booking_id,purpose,party),
  FOREIGN KEY(booking_id) REFERENCES rental_bookings(booking_id)
);
`);
export function rentalTransferStatus(bookingId){
  const rows=db.prepare("SELECT purpose,party,expires_at,consumed_at,failed_attempts FROM rental_party_transfer_codes WHERE booking_id=? AND party='customer'").all(String(bookingId));
  return Object.fromEntries(rows.map(r=>[r.purpose+'_'+r.party,{
    expiresAt:r.expires_at?.startsWith('9999-')?null:r.expires_at,
    validUntilUsed:!!r.expires_at?.startsWith('9999-') && !r.consumed_at,
    consumedAt:r.consumed_at,attemptsRemaining:Math.max(0,5-r.failed_attempts)
  }]));
}
// An agreement timestamp alone cannot authorize transfer codes. Require the
// independently recorded acceptance event for the correct booking participant.
function verifiedRentalAgreementAcceptance(bookingId,party,agreement){
  const acceptedAt=party==='customer'?agreement?.customerAcceptedAt:agreement?.supplierAcceptedAt;
  if(!acceptedAt)return false;
  const row=getRentalAgreementAcceptanceAudit(bookingId).find(item=>item.party===party);
  if(!row || row.acceptedAt!==acceptedAt || row.termsVersion!==agreement?.termsVersion)return false;
  const booking=getRentalBookingById(bookingId);
  const listing=booking?getRentalListing(booking.listingId):null;
  const expectedEmail=party==='customer'?booking?.customerEmail:listing?.ownerEmail;
  if(!expectedEmail||String(row.actorEmail||'').toLowerCase()!==String(expectedEmail).toLowerCase())return false;
  const snapshotHash=crypto.createHash('sha256')
    .update(String(agreement.termsVersion)+'\\n'+JSON.stringify(agreement.snapshot||{})).digest('hex');
  return row.snapshotSha256===snapshotHash;
}
export function issueRentalTransferCode(bookingId,purpose,party='customer'){
  if(!['pickup','return'].includes(purpose)||party!=='customer')
    throw Object.assign(new Error('Neteisingas kodo tipas.'),{code:'INVALID_TRANSFER_PURPOSE'});
  const booking=getRentalBookingById(bookingId);
  if(!booking)throw Object.assign(new Error('Rezervacija nerasta.'),{code:'BOOKING_NOT_FOUND'});
  const agreement=getRentalAgreement(bookingId);
  // Importantly, each participant's code depends ONLY on their own signature,
  // never on whether the opposite party has signed.
  if(!agreement?.customerAcceptedAt)
    throw Object.assign(new Error('Pirmiausia patvirtinkite savo nuomos sutartį.'),{code:'OWN_AGREEMENT_REQUIRED'});
  if(!verifiedRentalAgreementAcceptance(bookingId,'customer',agreement))
    throw Object.assign(new Error('Nuomininko sutarties patvirtinimas nepatikrintas. Patikrinkite savo užsakymą.'),{code:'AGREEMENT_AUDIT_REQUIRED'});
  if(purpose==='pickup' && (booking.status!=='confirmed'||booking.paymentStatus!=='paid'))
    throw Object.assign(new Error('Rezervacija turi būti patvirtinta ir apmokėta.'),{code:'TRANSFER_NOT_READY'});
  if(purpose==='return' && booking.status!=='active')
    throw Object.assign(new Error('Grąžinti galima tik išduotą daiktą.'),{code:'TRANSFER_NOT_READY'});
  const existing=db.prepare('SELECT * FROM rental_party_transfer_codes WHERE booking_id=? AND purpose=? AND party=?')
    .get(String(bookingId),purpose,party);
  if(existing?.consumed_at)
    throw Object.assign(new Error('Šis kodas jau panaudotas.'),{code:'TRANSFER_ALREADY_USED'});
  // A keyed, booking-specific six-digit PIN can be shown again to the same
  // authenticated renter without storing it in plaintext or rotating on refresh.
  // A locked PIN may be regenerated with a fresh salt by its legitimate renter.
  const key=process.env.SESSION_SECRET ||
    (process.env.NODE_ENV==='production' ? null : 'local-test-transfer-secret-do-not-deploy');
  if(!key)throw Object.assign(new Error('Perdavimo kodų apsauga nesukonfigūruota.'),{code:'TRANSFER_CONFIG_MISSING'});
  const derivedCode=salt=>String(crypto.createHmac('sha256',key)
    .update('rentinorbit-rental-transfer-v2:'+bookingId+':'+purpose+':'+party+':'+salt)
    .digest().readUInt32BE(0)%1_000_000).padStart(6,'0');
  const matches=row=>{
    if(!row||!row.salt)return false;
    const derived=derivedCode(row.salt);
    const check=crypto.createHash('sha256').update(row.salt+':'+derived).digest('hex');
    return check===row.code_digest;
  };
  const reuse=existing && existing.failed_attempts<5 && matches(existing);
  const salt=reuse?existing.salt:crypto.randomBytes(16).toString('hex');
  const code=derivedCode(salt);
  const digest=crypto.createHash('sha256').update(salt+':'+code).digest('hex');
  // The schema keeps expires_at NOT NULL for legacy compatibility. This
  // sentinel represents "until used" and is not a 15-minute timeout.
  const untilUsed='9999-12-31T23:59:59.999Z';
  if(!reuse){
    const now=new Date().toISOString();
    db.prepare(`INSERT INTO rental_party_transfer_codes(booking_id,purpose,party,code_digest,salt,expires_at,failed_attempts,consumed_at,created_at)
      VALUES(?,?,?,?,?,?,0,NULL,?)
      ON CONFLICT(booking_id,purpose,party) DO UPDATE SET
        code_digest=excluded.code_digest,salt=excluded.salt,expires_at=excluded.expires_at,
        failed_attempts=0,consumed_at=NULL,created_at=excluded.created_at
      WHERE rental_party_transfer_codes.consumed_at IS NULL`)
      .run(String(bookingId),purpose,party,digest,salt,untilUsed,now);
  }
  return {code,purpose,party,expiresAt:null,validUntilUsed:true};
}
export function verifyAndConsumeRentalTransferCode(bookingId,purpose,customerCode,{
  supplierCode=null,returnCondition=null,returnNotes=null
}={}){
  if(!['pickup','return'].includes(purpose))
    throw Object.assign(new Error('Neteisingas perdavimo tipas.'),{code:'INVALID_TRANSFER_PURPOSE'});
  const codes={customer:String(customerCode||'').trim()};
  if(!/^\d{6}$/.test(codes.customer))
    throw Object.assign(new Error('Reikalingas šešių skaitmenų nuomininko kodas.'),{code:'INVALID_TRANSFER_CODE'});
  return db.transaction(()=>{
    const booking=getRentalBookingById(bookingId);
    const required=purpose==='pickup'?'confirmed':'active';
    if(!booking||booking.status!==required||(purpose==='pickup'&&booking.paymentStatus!=='paid'))
      throw Object.assign(new Error('Rezervacijos būsena neleidžia perdavimo.'),{code:'TRANSFER_NOT_READY'});
    const agreement=getRentalAgreement(bookingId);
    if(!agreement?.customerAcceptedAt||!agreement?.supplierAcceptedAt)
      throw Object.assign(new Error('Abi šalys turi patvirtinti sutartį prieš perdavimą.'),{code:'AGREEMENT_REQUIRED'});
    if(!verifiedRentalAgreementAcceptance(bookingId,'customer',agreement) ||
       !verifiedRentalAgreementAcceptance(bookingId,'supplier',agreement))
      throw Object.assign(new Error('Prieš perdavimą būtini atskirai patikrinti abiejų šalių sutarties patvirtinimai.'),{code:'AGREEMENT_AUDIT_REQUIRED'});
    if(purpose==='return'&&!['good','damaged','missing'].includes(String(returnCondition||'')))
      throw Object.assign(new Error('Nurodykite grąžinto daikto būklę.'),{code:'RETURN_CONDITION_REQUIRED'});
    for(const party of ['customer']){
      const row=db.prepare('SELECT * FROM rental_party_transfer_codes WHERE booking_id=? AND purpose=? AND party=?')
        .get(String(bookingId),purpose,party);
      if(!row||row.consumed_at||Date.parse(row.expires_at)<=Date.now()||row.failed_attempts>=5)
        throw Object.assign(new Error('Kodas negalioja, jau panaudotas arba pasibaigęs.'),{code:'TRANSFER_CODE_EXPIRED'});
      const digest=crypto.createHash('sha256').update(row.salt+':'+codes[party]).digest('hex');
      if(!crypto.timingSafeEqual(Buffer.from(row.code_digest,'hex'),Buffer.from(digest,'hex'))){
        db.prepare('UPDATE rental_party_transfer_codes SET failed_attempts=failed_attempts+1 WHERE booking_id=? AND purpose=? AND party=?')
          .run(String(bookingId),purpose,party);
        return {ok:false,reason:'INVALID_TRANSFER_CODE'};
      }
    }
    // Consume the renter code and advance booking in one DB transaction.
    const now=new Date().toISOString();
    const used=db.prepare('UPDATE rental_party_transfer_codes SET consumed_at=? WHERE booking_id=? AND purpose=? AND party=? AND consumed_at IS NULL');
    for(const party of ['customer']){
      if(used.run(now,String(bookingId),purpose,party).changes!==1)
        throw Object.assign(new Error('Kodas jau panaudotas.'),{code:'TRANSFER_ALREADY_USED'});
    }
    const updated=purpose==='pickup'
      ?updateRentalBookingStatus(bookingId,'active')
      :markRentalReturned(bookingId,returnCondition,returnNotes);
    return {ok:true,booking:updated};
  })();
}

// V172: marketplace trust foundation — agreement audit, conversations and two-sided reputation.
db.exec(`
CREATE TABLE IF NOT EXISTS rental_agreements (
  agreement_id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL UNIQUE,
  terms_version TEXT NOT NULL,
  snapshot_json TEXT NOT NULL,
  customer_accepted_at TEXT,
  supplier_accepted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(booking_id) REFERENCES rental_bookings(booking_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_rental_agreements_booking ON rental_agreements(booking_id);

CREATE TABLE IF NOT EXISTS rental_conversations (
  conversation_id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL,
  booking_id TEXT,
  customer_email TEXT NOT NULL COLLATE NOCASE,
  supplier_email TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(listing_id) REFERENCES rental_listings(listing_id),
  FOREIGN KEY(booking_id) REFERENCES rental_bookings(booking_id)
);
CREATE INDEX IF NOT EXISTS idx_rental_conversations_customer ON rental_conversations(customer_email,updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_rental_conversations_supplier ON rental_conversations(supplier_email,updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_rental_conversations_unique
  ON rental_conversations(listing_id,customer_email,supplier_email,COALESCE(booking_id,''));

CREATE TABLE IF NOT EXISTS rental_messages (
  message_id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  sender_email TEXT NOT NULL COLLATE NOCASE,
  sender_role TEXT NOT NULL CHECK(sender_role IN ('customer','supplier','admin')),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(conversation_id) REFERENCES rental_conversations(conversation_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_rental_messages_conversation ON rental_messages(conversation_id,created_at ASC);

CREATE TABLE IF NOT EXISTS renter_reviews (
  review_id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL UNIQUE,
  reviewer_email TEXT NOT NULL COLLATE NOCASE,
  reviewee_email TEXT NOT NULL COLLATE NOCASE,
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY(booking_id) REFERENCES rental_bookings(booking_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_renter_reviews_reviewee ON renter_reviews(reviewee_email,created_at DESC);
`);

const insertAgreementStmt=db.prepare(`INSERT INTO rental_agreements
  (agreement_id,booking_id,terms_version,snapshot_json,customer_accepted_at,supplier_accepted_at,created_at,updated_at)
  VALUES(@agreement_id,@booking_id,@terms_version,@snapshot_json,@customer_accepted_at,NULL,@created_at,@updated_at)`);
const agreementByBookingStmt=db.prepare(`SELECT agreement_id AS agreementId,booking_id AS bookingId,terms_version AS termsVersion,
  snapshot_json AS snapshotJson,customer_accepted_at AS customerAcceptedAt,supplier_accepted_at AS supplierAcceptedAt,
  created_at AS createdAt,updated_at AS updatedAt FROM rental_agreements WHERE booking_id=?`);
function publicAgreement(row){
  if(!row)return null;let snapshot={};try{snapshot=JSON.parse(row.snapshotJson||'{}')}catch{}
  const {snapshotJson,...rest}=row;return {...rest,snapshot};
}
export function createRentalAgreement({bookingId,termsVersion='rentinorbit-rental-v1',snapshot,customerAcceptedAt=null}){
  const existing=agreementByBookingStmt.get(String(bookingId));if(existing)return publicAgreement(existing);
  const now=new Date().toISOString();
  insertAgreementStmt.run({agreement_id:`AGR-${crypto.randomUUID()}`,booking_id:String(bookingId),terms_version:String(termsVersion),
    snapshot_json:JSON.stringify(snapshot||{}),customer_accepted_at:customerAcceptedAt||null,created_at:now,updated_at:now});
  return publicAgreement(agreementByBookingStmt.get(String(bookingId)));
}
export function getRentalAgreement(bookingId){return publicAgreement(agreementByBookingStmt.get(String(bookingId)));}
// Acceptance evidence contains no session or guest tokens, only the method,
// booking-bound actor and a digest of the exact stored agreement text.
db.exec(`
CREATE TABLE IF NOT EXISTS rental_agreement_acceptance_audit (
  booking_id TEXT NOT NULL,
  party TEXT NOT NULL CHECK(party IN ('customer','supplier')),
  actor_email TEXT NOT NULL,
  auth_method TEXT NOT NULL CHECK(auth_method IN ('session','booking_guest_token')),
  terms_version TEXT NOT NULL,
  snapshot_sha256 TEXT NOT NULL,
  accepted_at TEXT NOT NULL,
  PRIMARY KEY (booking_id,party),
  FOREIGN KEY(booking_id) REFERENCES rental_bookings(booking_id)
);
`);
export function acceptRentalAgreement(bookingId,role,evidence=null){
  if(!['customer','supplier'].includes(role))throw new Error('Invalid agreement actor');
  const field=role==='customer'?'customer_accepted_at':'supplier_accepted_at';
  return db.transaction(()=>{
    const booking=getRentalBookingById(bookingId);
    if(!booking || !['pending','confirmed'].includes(String(booking.status||'')))
      throw Object.assign(new Error('Šios rezervacijos sutarties patvirtinti nebegalima.'),{code:'AGREEMENT_BOOKING_CLOSED'});
    const agreement=agreementByBookingStmt.get(String(bookingId));
    if(!agreement)throw Object.assign(new Error('Sutartis nerasta.'),{code:'AGREEMENT_NOT_FOUND'});
    const existing=agreement[role==='customer'?'customerAcceptedAt':'supplierAcceptedAt'];
    // Existing legacy timestamps without matching audit evidence cannot be
    // treated as consent. An authorized actor may explicitly re-accept.
    if(existing && verifiedRentalAgreementAcceptance(bookingId,role,publicAgreement(agreement)))
      return publicAgreement(agreement);
    const now=new Date().toISOString();
    const actorEmail=String(evidence?.actorEmail||'').trim().toLowerCase();
    const authMethod=String(evidence?.authMethod||'');
    // Internal acceptance may only be used by known authenticated routes;
    // a fallback is retained for legacy offline fixtures, not public requests.
    const safeActor=actorEmail||'legacy-unattributed';
    const safeMethod=['session','booking_guest_token'].includes(authMethod)?authMethod:'session';
    const digest=crypto.createHash('sha256').update(String(agreement.termsVersion)+'\\n'+String(agreement.snapshotJson||'')).digest('hex');
    const changed=db.prepare(`UPDATE rental_agreements SET ${field}=?,updated_at=? WHERE booking_id=?`)
      .run(now,now,String(bookingId)).changes;
    if(changed===1){
      db.prepare(`INSERT INTO rental_agreement_acceptance_audit
        (booking_id,party,actor_email,auth_method,terms_version,snapshot_sha256,accepted_at)
        VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(booking_id,party) DO UPDATE SET
          actor_email=excluded.actor_email,auth_method=excluded.auth_method,
          terms_version=excluded.terms_version,snapshot_sha256=excluded.snapshot_sha256,
          accepted_at=excluded.accepted_at`).run(String(bookingId),role,safeActor,safeMethod,agreement.termsVersion,digest,now);
    }
    return getRentalAgreement(bookingId);
  })();
}
export function getRentalAgreementAcceptanceAudit(bookingId){
  return db.prepare('SELECT booking_id AS bookingId,party,actor_email AS actorEmail,auth_method AS authMethod,terms_version AS termsVersion,snapshot_sha256 AS snapshotSha256,accepted_at AS acceptedAt FROM rental_agreement_acceptance_audit WHERE booking_id=? ORDER BY accepted_at,party').all(String(bookingId));
}

// Optional client-generated idempotency key: retries of one message must not create copies.
try{db.exec('ALTER TABLE rental_messages ADD COLUMN client_message_id TEXT')}catch(error){
  if(!String(error.message).includes('duplicate column name'))throw error;
}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_rental_message_request ON rental_messages(conversation_id,sender_email,client_message_id) WHERE client_message_id IS NOT NULL');

const conversationByIdStmt=db.prepare(`SELECT conversation_id AS conversationId,listing_id AS listingId,booking_id AS bookingId,
 customer_email AS customerEmail,supplier_email AS supplierEmail,created_at AS createdAt,updated_at AS updatedAt
 FROM rental_conversations WHERE conversation_id=?`);
export function createOrGetRentalConversation({listingId,bookingId=null,customerEmail,supplierEmail}){
  const listing=String(listingId),customer=String(customerEmail||'').trim().toLowerCase(),supplier=String(supplierEmail||'').trim().toLowerCase();
  if(!listing||!customer||!supplier)throw new Error('Conversation participants are required');
  const existing=db.prepare(`SELECT conversation_id AS conversationId FROM rental_conversations
    WHERE listing_id=? AND customer_email=? COLLATE NOCASE AND supplier_email=? COLLATE NOCASE AND COALESCE(booking_id,'')=COALESCE(?,'')`)
    .get(listing,customer,supplier,bookingId?String(bookingId):null);
  if(existing)return conversationByIdStmt.get(existing.conversationId);
  const now=new Date().toISOString(),id=`CONV-${crypto.randomUUID()}`;
  db.prepare(`INSERT INTO rental_conversations(conversation_id,listing_id,booking_id,customer_email,supplier_email,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?)`).run(id,listing,bookingId?String(bookingId):null,customer,supplier,now,now);
  return conversationByIdStmt.get(id);
}
export function getRentalConversation(conversationId){return conversationByIdStmt.get(String(conversationId))||null;}
export function listRentalConversationsForUser(email){
  const e=String(email||'').trim().toLowerCase();if(!e)return [];
  return db.prepare(`SELECT c.conversation_id AS conversationId,c.listing_id AS listingId,c.booking_id AS bookingId,
    c.customer_email AS customerEmail,c.supplier_email AS supplierEmail,c.created_at AS createdAt,c.updated_at AS updatedAt,
    l.title AS listingTitle,(SELECT body FROM rental_messages m WHERE m.conversation_id=c.conversation_id ORDER BY m.created_at DESC LIMIT 1) AS lastMessage
    FROM rental_conversations c JOIN rental_listings l ON l.listing_id=c.listing_id
    WHERE c.customer_email=? COLLATE NOCASE OR c.supplier_email=? COLLATE NOCASE ORDER BY c.updated_at DESC`).all(e,e);
}
export function listRentalMessages(conversationId){
  return db.prepare(`SELECT message_id AS messageId,conversation_id AS conversationId,sender_email AS senderEmail,sender_role AS senderRole,
    body,created_at AS createdAt FROM rental_messages WHERE conversation_id=? ORDER BY created_at ASC`).all(String(conversationId));
}
export function addRentalMessage({conversationId,senderEmail,senderRole,body,clientMessageId=null}){
  const clean=String(body||'').trim();
  if(!clean||clean.length>2000)throw Object.assign(new Error('Message must be 1–2000 characters'),{code:'INVALID_MESSAGE_BODY'});
  const sender=String(senderEmail||'').trim().toLowerCase();
  const key=clientMessageId==null?null:String(clientMessageId).trim();
  if(key!==null && !/^[a-zA-Z0-9_-]{12,100}$/.test(key))
    throw Object.assign(new Error('Invalid message request identifier'),{code:'INVALID_MESSAGE_REQUEST_ID'});
  return db.transaction(()=>{
    if(key){
      const prior=db.prepare('SELECT message_id AS messageId,conversation_id AS conversationId,sender_email AS senderEmail,sender_role AS senderRole,body,created_at AS createdAt FROM rental_messages WHERE conversation_id=? AND sender_email=? COLLATE NOCASE AND client_message_id=?').get(String(conversationId),sender,key);
      if(prior){
        if(prior.body!==clean)
          throw Object.assign(new Error('Message request identifier reused for different text'),{code:'MESSAGE_REQUEST_CONFLICT'});
        return {...prior,idempotentReplay:true};
      }
    }
    const id=`MSG-${crypto.randomUUID()}`,now=new Date().toISOString();
    db.prepare('INSERT INTO rental_messages(message_id,conversation_id,sender_email,sender_role,body,created_at,client_message_id) VALUES(?,?,?,?,?,?,?)')
      .run(id,String(conversationId),sender,String(senderRole),clean,now,key);
    db.prepare('UPDATE rental_conversations SET updated_at=? WHERE conversation_id=?').run(now,String(conversationId));
    return {messageId:id,conversationId:String(conversationId),senderEmail:sender,senderRole,body:clean,createdAt:now,idempotentReplay:false};
  }).immediate();
}

export function createRenterReview({bookingId,reviewerEmail,revieweeEmail,rating,comment=null}){
  const booking=getRentalBookingById(bookingId);if(!booking){const e=new Error('Booking not found');e.code='BOOKING_NOT_FOUND';throw e;}
  if(!['returned','completed'].includes(booking.status)){const e=new Error('Renter review is allowed only after return/completion');e.code='REVIEW_NOT_ALLOWED';throw e;}
  const safe=Number(rating);if(!Number.isInteger(safe)||safe<1||safe>5)throw new Error('Rating must be 1–5');
  const id=`RR-${crypto.randomUUID()}`;
  try{db.prepare(`INSERT INTO renter_reviews(review_id,booking_id,reviewer_email,reviewee_email,rating,comment,created_at) VALUES(?,?,?,?,?,?,?)`)
    .run(id,String(bookingId),String(reviewerEmail||'').toLowerCase(),String(revieweeEmail||'').toLowerCase(),safe,String(comment||'').trim().slice(0,2000)||null,new Date().toISOString());}
  catch(err){if(String(err.message).includes('UNIQUE constraint failed')){const e=new Error('This renter has already been reviewed for this booking');e.code='REVIEW_ALREADY_EXISTS';throw e;}throw err;}
  return {reviewId:id,...getRenterReputation(revieweeEmail)};
}
export function getRenterReputation(email){
  const e=String(email||'').toLowerCase();
  const summary=db.prepare(`SELECT COUNT(*) AS reviewCount,ROUND(AVG(rating),2) AS averageRating FROM renter_reviews WHERE reviewee_email=? COLLATE NOCASE`).get(e);
  const reviews=db.prepare(`SELECT review_id AS reviewId,booking_id AS bookingId,rating,comment,created_at AS createdAt FROM renter_reviews WHERE reviewee_email=? COLLATE NOCASE ORDER BY created_at DESC LIMIT 20`).all(e);
  return {summary:{reviewCount:Number(summary?.reviewCount||0),averageRating:summary?.averageRating==null?null:Number(summary.averageRating)},reviews};
}
export function getSupplierReputation(ownerEmail){
  const e=String(ownerEmail||'').toLowerCase();
  const summary=db.prepare(`SELECT COUNT(rr.review_id) AS reviewCount,ROUND(AVG(rr.rating),2) AS averageRating
    FROM rental_reviews rr JOIN rental_listings rl ON rl.listing_id=rr.listing_id WHERE rl.owner_email=? COLLATE NOCASE`).get(e);
  return {reviewCount:Number(summary?.reviewCount||0),averageRating:summary?.averageRating==null?null:Number(summary.averageRating)};
}


// V182 supplier pre-launch onboarding, listing freshness and response reliability.
function normalizeSupplierEmail(email){
  return String(email||'').trim().toLowerCase();
}
function supplierPublicRow(row){
  if(!row) return null;
  return {
    email:row.email,displayName:row.display_name,businessName:row.business_name,phone:row.phone,
    country:row.country,city:row.city,status:row.status,inviteSentAt:row.invite_sent_at,
    inviteExpiresAt:row.invite_expires_at,activatedAt:row.activated_at,lastConfirmedAt:row.last_confirmed_at,
    lastFreshnessReminderAt:row.last_freshness_reminder_at,missedResponseCount:Number(row.missed_response_count||0),
    createdAt:row.created_at,updatedAt:row.updated_at
  };
}
function patchListingLifecycleJson(listingId,patch){
  const row=db.prepare(`SELECT data_json FROM rental_listings WHERE listing_id=?`).get(String(listingId));
  let data={}; try{data=JSON.parse(row?.data_json||'{}')}catch{}
  data={...data,...patch};
  db.prepare(`UPDATE rental_listings SET data_json=?,updated_at=? WHERE listing_id=?`)
    .run(JSON.stringify(data),new Date().toISOString(),String(listingId));
}
export function upsertPrelaunchSupplier({email,displayName=null,businessName=null,phone=null,country=null,city=null}={}){
  const e=normalizeSupplierEmail(email);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error('Valid supplier email is required');
  const now=new Date().toISOString();
  const existing=db.prepare(`SELECT * FROM supplier_onboarding WHERE email=? COLLATE NOCASE`).get(e);
  if(existing){
    db.prepare(`UPDATE supplier_onboarding SET display_name=?,business_name=?,phone=?,country=?,city=?,updated_at=? WHERE email=? COLLATE NOCASE`)
      .run(displayName??existing.display_name,businessName??existing.business_name,phone??existing.phone,country??existing.country,city??existing.city,now,e);
  }else{
    db.prepare(`INSERT INTO supplier_onboarding(email,display_name,business_name,phone,country,city,status,created_at,updated_at) VALUES(?,?,?,?,?,?,'prelaunch',?,?)`)
      .run(e,displayName,businessName,phone,country,city,now,now);
  }
  return supplierPublicRow(db.prepare(`SELECT * FROM supplier_onboarding WHERE email=? COLLATE NOCASE`).get(e));
}
export function ensureSupplierOnboarding(email,{active=false}={}){
  const e=normalizeSupplierEmail(email); if(!e) return null;
  let row=db.prepare(`SELECT * FROM supplier_onboarding WHERE email=? COLLATE NOCASE`).get(e);
  if(!row){ upsertPrelaunchSupplier({email:e}); row=db.prepare(`SELECT * FROM supplier_onboarding WHERE email=? COLLATE NOCASE`).get(e); }
  if(active && row.status!=='active'){
    const now=new Date().toISOString();
    db.prepare(`UPDATE supplier_onboarding SET status='active',activated_at=COALESCE(activated_at,?),updated_at=? WHERE email=? COLLATE NOCASE`).run(now,now,e);
    row=db.prepare(`SELECT * FROM supplier_onboarding WHERE email=? COLLATE NOCASE`).get(e);
  }
  return supplierPublicRow(row);
}
export function listSupplierOnboarding(){
  const rows=db.prepare(`SELECT s.*,(SELECT COUNT(*) FROM rental_listings l WHERE l.owner_email=s.email COLLATE NOCASE) AS listing_count,(SELECT COUNT(*) FROM rental_listings l WHERE l.owner_email=s.email COLLATE NOCASE AND COALESCE(l.lifecycle_status,'active')='active') AS active_listing_count FROM supplier_onboarding s ORDER BY s.created_at DESC`).all();
  return rows.map(r=>({...supplierPublicRow(r),listingCount:Number(r.listing_count||0),activeListingCount:Number(r.active_listing_count||0)}));
}
export function createSupplierActivationInvite(email,{hours=168}={}){
  const e=normalizeSupplierEmail(email);
  const supplier=db.prepare(`SELECT * FROM supplier_onboarding WHERE email=? COLLATE NOCASE`).get(e);
  if(!supplier) throw new Error('Supplier not found');
  const token=crypto.randomBytes(32).toString('hex');
  const hash=crypto.createHash('sha256').update(token).digest('hex');
  const now=new Date(); const expires=new Date(now.getTime()+Math.max(1,Math.min(720,Number(hours||168)))*3600000);
  db.prepare(`UPDATE supplier_onboarding SET status=CASE WHEN status='active' THEN status ELSE 'invited' END,invite_token_hash=?,invite_expires_at=?,invite_sent_at=?,updated_at=? WHERE email=? COLLATE NOCASE`)
    .run(hash,expires.toISOString(),now.toISOString(),now.toISOString(),e);
  return {supplier:supplierPublicRow(db.prepare(`SELECT * FROM supplier_onboarding WHERE email=? COLLATE NOCASE`).get(e)),token,expiresAt:expires.toISOString()};
}
export function activateSupplierInvite(token,{password}={}){
  const hash=crypto.createHash('sha256').update(String(token||'')).digest('hex');
  const row=db.prepare(`SELECT * FROM supplier_onboarding WHERE invite_token_hash=?`).get(hash);
  if(!row){const err=new Error('Activation link is invalid');err.code='INVITE_INVALID';throw err;}
  if(!row.invite_expires_at || new Date(row.invite_expires_at).getTime()<Date.now()){const err=new Error('Activation link has expired');err.code='INVITE_EXPIRED';throw err;}
  let user=userByEmailStmt.get(row.email);
  if(!user){
    if(String(password||'').length<8){const err=new Error('Password must contain at least 8 characters');err.code='PASSWORD_REQUIRED';throw err;}
    createAppUser({email:row.email,password,role:'supplier',displayName:row.display_name||row.business_name||'Supplier',businessName:row.business_name||row.display_name||null,country:row.country,city:row.city});
    user=userByEmailStmt.get(row.email);
  }else if(user.role==='customer'){
    enableSupplierForUser(user.user_id); user=userByEmailStmt.get(row.email);
  }
  const now=new Date().toISOString();
  db.prepare(`UPDATE supplier_onboarding SET status='active',activated_at=COALESCE(activated_at,?),invite_token_hash=NULL,invite_expires_at=NULL,updated_at=? WHERE email=? COLLATE NOCASE`).run(now,now,row.email);
  const listingRows=db.prepare(`SELECT listing_id FROM rental_listings WHERE owner_email=? COLLATE NOCASE AND COALESCE(lifecycle_status,'active')!='archived'`).all(row.email);
  for(const l of listingRows){
    db.prepare(`UPDATE rental_listings SET lifecycle_status='pending_confirmation',availability_confirmed_at=NULL,updated_at=? WHERE listing_id=?`).run(now,l.listing_id);
    patchListingLifecycleJson(l.listing_id,{lifecycleStatus:'pending_confirmation',availabilityConfirmedAt:null});
  }
  return {user:publicUser(userByEmailStmt.get(row.email)),supplier:supplierPublicRow(db.prepare(`SELECT * FROM supplier_onboarding WHERE email=? COLLATE NOCASE`).get(row.email)),listingCount:listingRows.length};
}
export function confirmSupplierListings(email,{listingIds=null}={}){
  const e=normalizeSupplierEmail(email), now=new Date().toISOString();
  const all=db.prepare(`SELECT listing_id FROM rental_listings WHERE owner_email=? COLLATE NOCASE AND COALESCE(moderation_status,'active')!='blocked' AND COALESCE(lifecycle_status,'active')!='archived'`).all(e);
  const allowed=new Set(Array.isArray(listingIds)?listingIds.map(String):all.map(x=>String(x.listing_id)));
  let count=0;
  for(const row of all){
    if(!allowed.has(String(row.listing_id))) continue;
    db.prepare(`UPDATE rental_listings SET lifecycle_status='active',availability_confirmed_at=?,updated_at=? WHERE listing_id=?`).run(now,now,row.listing_id);
    patchListingLifecycleJson(row.listing_id,{lifecycleStatus:'active',availabilityConfirmedAt:now}); count++;
  }
  ensureSupplierOnboarding(e,{active:true});
  db.prepare(`UPDATE supplier_onboarding SET last_confirmed_at=?,last_freshness_reminder_at=NULL,updated_at=? WHERE email=? COLLATE NOCASE`).run(now,now,e);
  return {confirmed:count,confirmedAt:now,listings:listOwnerRentalListings(e)};
}
export function markStaleSupplierListings({days=30}={}){
  const cutoff=new Date(Date.now()-Math.max(1,Number(days||30))*86400000).toISOString();
  const rows=db.prepare(`SELECT listing_id,owner_email FROM rental_listings WHERE lifecycle_status='active' AND availability_confirmed_at IS NOT NULL AND availability_confirmed_at<?`).all(cutoff);
  const now=new Date().toISOString();
  const suppliers=new Set();
  for(const row of rows){
    db.prepare(`UPDATE rental_listings SET lifecycle_status='stale',updated_at=? WHERE listing_id=?`).run(now,row.listing_id);
    patchListingLifecycleJson(row.listing_id,{lifecycleStatus:'stale'}); suppliers.add(normalizeSupplierEmail(row.owner_email));
  }
  return {count:rows.length,suppliers:[...suppliers].filter(Boolean)};
}
export function listSuppliersNeedingFreshnessReminder({days=25,cooldownDays=5}={}){
  const cutoff=new Date(Date.now()-Math.max(1,Number(days))*86400000).toISOString();
  const cooldown=new Date(Date.now()-Math.max(1,Number(cooldownDays))*86400000).toISOString();
  return db.prepare(`SELECT * FROM supplier_onboarding WHERE status='active' AND last_confirmed_at IS NOT NULL AND last_confirmed_at<? AND (last_freshness_reminder_at IS NULL OR last_freshness_reminder_at<?)`).all(cutoff,cooldown).map(supplierPublicRow);
}
export function markSupplierFreshnessReminder(email){
  const now=new Date().toISOString();
  db.prepare(`UPDATE supplier_onboarding SET last_freshness_reminder_at=?,updated_at=? WHERE email=? COLLATE NOCASE`).run(now,now,normalizeSupplierEmail(email));
}
export function listSupplierResponseMaintenance(now=new Date()){
  const iso=now.toISOString();
  return db.prepare(`SELECT rb.booking_id AS bookingId,rb.listing_id AS listingId,rb.created_at AS createdAt,rb.payment_status AS paymentStatus,rb.supplier_response_due_at AS supplierResponseDueAt,COALESCE(rb.supplier_reminder_stage,0) AS supplierReminderStage,rl.owner_email AS supplierEmail,rl.title,COALESCE(rl.supplier_response_hours,4) AS supplierResponseHours,rl.data_json AS listingDataJson FROM rental_bookings rb JOIN rental_listings rl ON rl.listing_id=rb.listing_id WHERE rb.status='pending' AND rb.supplier_responded_at IS NULL AND COALESCE(rl.booking_mode,'request')='request' AND (rb.expires_at IS NULL OR rb.expires_at>? OR rb.payment_status='paid') ORDER BY rb.created_at`).all(iso).map(row=>{let data={};try{data=JSON.parse(row.listingDataJson||'{}')}catch{};return {...row,supplierTimezone:supplierTimezoneForListing(data)}});
}
export function setSupplierReminderStage(bookingId,stage){
  db.prepare(`UPDATE rental_bookings SET supplier_reminder_stage=? WHERE booking_id=?`).run(Math.max(0,Math.min(9,Number(stage)||0)),String(bookingId));
}
export function markSupplierResponded(bookingId){
  db.prepare(`UPDATE rental_bookings SET supplier_responded_at=COALESCE(supplier_responded_at,?),updated_at=? WHERE booking_id=?`).run(new Date().toISOString(),new Date().toISOString(),String(bookingId));
}
export function markSupplierAutoDeclined(bookingId){
  const now=new Date().toISOString();
  db.prepare(`UPDATE rental_bookings SET supplier_auto_declined_at=?,supplier_responded_at=COALESCE(supplier_responded_at,?),updated_at=? WHERE booking_id=?`).run(now,now,now,String(bookingId));
}
export function recordSupplierMissedResponse(email,{suspendAt=3}={}){
  const e=normalizeSupplierEmail(email); ensureSupplierOnboarding(e,{active:true});
  const now=new Date().toISOString();
  db.prepare(`UPDATE supplier_onboarding SET missed_response_count=missed_response_count+1,updated_at=? WHERE email=? COLLATE NOCASE`).run(now,e);
  const row=db.prepare(`SELECT * FROM supplier_onboarding WHERE email=? COLLATE NOCASE`).get(e);
  if(Number(row?.missed_response_count||0)>=Math.max(1,Number(suspendAt||3))){
    db.prepare(`UPDATE supplier_onboarding SET status='suspended',updated_at=? WHERE email=? COLLATE NOCASE`).run(now,e);
    const listings=db.prepare(`SELECT listing_id FROM rental_listings WHERE owner_email=? COLLATE NOCASE AND COALESCE(lifecycle_status,'active')='active'`).all(e);
    for(const l of listings){db.prepare(`UPDATE rental_listings SET lifecycle_status='suspended',updated_at=? WHERE listing_id=?`).run(now,l.listing_id);patchListingLifecycleJson(l.listing_id,{lifecycleStatus:'suspended'});}
  }
  return supplierPublicRow(db.prepare(`SELECT * FROM supplier_onboarding WHERE email=? COLLATE NOCASE`).get(e));
}
export function resetSupplierMissedResponses(email){
  const e=normalizeSupplierEmail(email); if(!e) return;
  db.prepare(`UPDATE supplier_onboarding SET missed_response_count=0,updated_at=? WHERE email=? COLLATE NOCASE`).run(new Date().toISOString(),e);
}

installSupplierPricingSchema(db);

// This marker is written only after every idempotent schema operation and
// prepared statement above initialized successfully. Startup readiness requires it.
db.prepare('INSERT OR IGNORE INTO schema_migrations(version,name) VALUES(?,?)')
  .run(REQUIRED_SCHEMA_VERSION,'v195-direct-charges-accounts-v2');


// SF_LEDGER_V286_SAFE_DRAFTS
// Invoice documents remain DRAFT ONLY until an independent accounting and tax review.
// No legacy bookings are backfilled. No automatic customer-facing invoices are issued.
db.exec(`
CREATE TABLE IF NOT EXISTS accounting_invoice_documents (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 document_key TEXT NOT NULL UNIQUE,
 issuer_key TEXT NOT NULL,
 recipient_key TEXT NOT NULL,
 booking_id TEXT,
 kind TEXT NOT NULL CHECK(kind IN ('platform_fee','rental','rental_confirmation','credit')),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','issued','void')),
 currency TEXT NOT NULL DEFAULT 'EUR',
 amount_cents INTEGER NOT NULL CHECK(amount_cents>=0),
 tax_mode TEXT NOT NULL CHECK(tax_mode IN ('not_vat_registered','lt_svs','vat_registered','pending_review')),
 payload_json TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 issued_at TEXT,
 invoice_number TEXT UNIQUE,
 CHECK(status!='issued' OR (invoice_number IS NOT NULL AND issued_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_accounting_invoice_documents_issuer ON accounting_invoice_documents(issuer_key,created_at);
CREATE INDEX IF NOT EXISTS idx_accounting_invoice_documents_booking ON accounting_invoice_documents(booking_id);
CREATE TABLE IF NOT EXISTS accounting_invoice_number_sequences (
 issuer_key TEXT NOT NULL,
 series TEXT NOT NULL,
 last_number INTEGER NOT NULL DEFAULT 0 CHECK(last_number>=0),
 PRIMARY KEY(issuer_key,series)
);
CREATE TABLE IF NOT EXISTS accounting_invoice_audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 document_id INTEGER NOT NULL,
 action TEXT NOT NULL,
 actor TEXT NOT NULL,
 happened_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 details_json TEXT NOT NULL DEFAULT '{}',
 FOREIGN KEY(document_id) REFERENCES accounting_invoice_documents(id)
);
`);
const cleanInvoiceKey=v=>String(v||'').trim().slice(0,160);
export function createAccountingInvoiceDraft({documentKey,issuerKey,recipientKey,bookingId=null,kind='platform_fee',amountCents,taxMode='pending_review',payload={},actor='system'}={}){
 const key=cleanInvoiceKey(documentKey),issuer=cleanInvoiceKey(issuerKey),recipient=cleanInvoiceKey(recipientKey);
 const amount=Number(amountCents);
 if(!key||!issuer||!recipient||!Number.isSafeInteger(amount)||amount<0)throw new Error('Invalid invoice draft metadata');
 if(!['platform_fee','rental','rental_confirmation','credit'].includes(kind))throw new Error('Invalid invoice draft kind');
 if(!['not_vat_registered','lt_svs','vat_registered','pending_review'].includes(taxMode))throw new Error('Invalid tax mode');
 if(typeof payload!=='object'||payload===null||Array.isArray(payload))throw new Error('Invalid invoice payload');
 if(JSON.stringify(payload).length>20000)throw new Error('Invoice draft payload too large');
 return db.transaction(()=>{
  db.prepare(`INSERT OR IGNORE INTO accounting_invoice_documents
   (document_key,issuer_key,recipient_key,booking_id,kind,amount_cents,tax_mode,payload_json)
   VALUES(?,?,?,?,?,?,?,?)`).run(key,issuer,recipient,bookingId?String(bookingId):null,kind,amount,taxMode,JSON.stringify(payload));
  const row=db.prepare('SELECT * FROM accounting_invoice_documents WHERE document_key=?').get(key);
  if(row.issuer_key!==issuer||row.recipient_key!==recipient||row.kind!==kind||row.amount_cents!==amount||row.tax_mode!==taxMode||row.booking_id!==(bookingId?String(bookingId):null)){
   throw new Error('Invoice idempotency key was reused with different metadata');
  }
  if(!db.prepare('SELECT id FROM accounting_invoice_audit WHERE document_id=? AND action=?').get(row.id,'created')){
   db.prepare('INSERT INTO accounting_invoice_audit(document_id,action,actor) VALUES(?,?,?)').run(row.id,'created',cleanInvoiceKey(actor)||'system');
  }
  return {...row,payload:JSON.parse(row.payload_json),payload_json:undefined};
 })();
}
export function listAccountingInvoiceDrafts({limit=50,issuerKey=null}={}){
 const n=Math.max(1,Math.min(100,Math.floor(Number(limit)||50)));
 return (issuerKey?
  db.prepare('SELECT * FROM accounting_invoice_documents WHERE issuer_key=? ORDER BY id DESC LIMIT ?').all(cleanInvoiceKey(issuerKey),n):
  db.prepare('SELECT * FROM accounting_invoice_documents ORDER BY id DESC LIMIT ?').all(n))
  .map(row=>({...row,payload:JSON.parse(row.payload_json),payload_json:undefined}));
}
export function accountingInvoiceSummary(){
 const totals=db.prepare(`SELECT kind,status,currency,COUNT(*) AS count,SUM(amount_cents) AS amount_cents
 FROM accounting_invoice_documents GROUP BY kind,status,currency ORDER BY kind,status`).all();
 return {automatedIssuanceEnabled:false,realEmailsEnabled:false,totals};
}

export function voidAccountingInvoiceDraftOnFullRefund({bookingId,actor='stripe-test-refund'}={}){
 const id=String(bookingId||'').trim();
 if(!id)throw new Error('Booking ID required');
 return db.transaction(()=>{
  const rows=db.prepare("SELECT id,status FROM accounting_invoice_documents WHERE booking_id=? AND kind='platform_fee'").all(id);
  let voided=0,requiresReview=0;
  for(const row of rows){
   if(row.status==='draft'){
    db.prepare("UPDATE accounting_invoice_documents SET status='void' WHERE id=? AND status='draft'").run(row.id);
    db.prepare("INSERT INTO accounting_invoice_audit(document_id,action,actor) VALUES(?,?,?)").run(row.id,'full_refund_void',String(actor).slice(0,160));
    db.prepare("UPDATE accounting_invoice_delivery_previews SET status='void',voided_at=CURRENT_TIMESTAMP WHERE document_id=? AND status='preview_only'").run(row.id);
    voided++;
   }else if(row.status==='issued'){requiresReview++;}
  }
  return {voided,requiresReview};
 })();
}


// SF_SUPPLIER_PROFILE_V286 – collected from authenticated supplier, never assumed verified.
db.exec(`
CREATE TABLE IF NOT EXISTS accounting_supplier_profiles (
 supplier_email TEXT PRIMARY KEY COLLATE NOCASE,
 legal_kind TEXT NOT NULL CHECK(legal_kind IN ('private','individual','company')),
 legal_name TEXT NOT NULL,
 business_address TEXT,
 registration_number TEXT,
 vat_mode TEXT NOT NULL CHECK(vat_mode IN ('not_vat_registered','lt_svs','vat_registered','pending_review')),
 can_issue_on_behalf INTEGER NOT NULL DEFAULT 0 CHECK(can_issue_on_behalf IN (0,1)),
 reviewed INTEGER NOT NULL DEFAULT 0 CHECK(reviewed IN (0,1)),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);
export function getAccountingSupplierProfile(email){
 const e=String(email||'').trim().toLowerCase();
 if(!e)return null;
 return db.prepare('SELECT * FROM accounting_supplier_profiles WHERE supplier_email=? COLLATE NOCASE').get(e)||null;
}
export function saveAccountingSupplierProfile(email,input={}){
 const e=String(email||'').trim().toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))throw new Error('Authenticated supplier email required');
 const legalKind=String(input.legalKind||'').trim();
 const legalName=String(input.legalName||'').trim();
 const address=String(input.businessAddress||'').trim();
 const registration=String(input.registrationNumber||'').trim();
 const vatMode=String(input.vatMode||'pending_review').trim();
 if(!['private','individual','company'].includes(legalKind))throw new Error('Invalid legal kind');
 if(!legalName||legalName.length>180||address.length>240||registration.length>60)throw new Error('Invalid business profile values');
 if(!['not_vat_registered','lt_svs','vat_registered','pending_review'].includes(vatMode))throw new Error('Invalid VAT mode');
 const authorization=input.canIssueOnBehalf===true?1:0;
 db.prepare(`INSERT INTO accounting_supplier_profiles
 (supplier_email,legal_kind,legal_name,business_address,registration_number,vat_mode,can_issue_on_behalf,reviewed)
 VALUES(?,?,?,?,?,?,?,0)
 ON CONFLICT(supplier_email) DO UPDATE SET
 legal_kind=excluded.legal_kind,legal_name=excluded.legal_name,business_address=excluded.business_address,
 registration_number=excluded.registration_number,vat_mode=excluded.vat_mode,
 can_issue_on_behalf=excluded.can_issue_on_behalf,reviewed=0,updated_at=CURRENT_TIMESTAMP`)
 .run(e,legalKind,legalName,address||null,registration||null,vatMode,authorization);
 // Record an immutable revocation before invalidating an accepted/approved mandate.
 db.prepare(`INSERT INTO accounting_invoice_mandate_audit
 (supplier_email,event,actor_user_id,version,terms_digest,reason)
 SELECT m.supplier_email,'revoked',COALESCE((SELECT u.user_id FROM app_users u WHERE u.email=m.supplier_email COLLATE NOCASE LIMIT 1),'supplier-profile-edit'),m.version,m.terms_digest,'Supplier business profile changed'
 FROM accounting_invoice_mandates m WHERE m.supplier_email=? COLLATE NOCASE AND m.status IN ('pending_review','approved')`).run(e);
 db.prepare("UPDATE accounting_invoice_mandates SET status='revoked',revoked_at=CURRENT_TIMESTAMP WHERE supplier_email=? COLLATE NOCASE AND status IN ('pending_review','approved')").run(e);
 return getAccountingSupplierProfile(e);
}


// Only synthetic TEST documents may receive a mock number.
// This is NOT a legal issuance mechanism and cannot issue real tax invoices.
export function issueAccountingSyntheticInvoice(documentKey,{actor='staging-test-admin',date=new Date()}={}){
 const key=String(documentKey||'').trim();
 if(!/^TEST-[A-Za-z0-9_-]{8,120}$/.test(key))throw new Error('Only synthetic TEST documents may be numbered');
 const year=new Date(date).getUTCFullYear();
 if(!Number.isInteger(year)||year<2020||year>2100)throw new Error('Invalid TEST invoice date');
 return db.transaction(()=>{
  const row=db.prepare('SELECT * FROM accounting_invoice_documents WHERE document_key=?').get(key);
  if(!row)throw new Error('Invoice draft not found');
  if(row.status==='issued')return row;
  if(row.status!=='draft')throw new Error('Only invoice drafts may be numbered');
  if(row.tax_mode!=='pending_review')throw new Error('Only review-only synthetic invoices supported');
  const series='TEST-RIO-'+year;
  db.prepare('INSERT OR IGNORE INTO accounting_invoice_number_sequences(issuer_key,series,last_number) VALUES(?,?,0)').run(row.issuer_key,series);
  const seq=db.prepare('UPDATE accounting_invoice_number_sequences SET last_number=last_number+1 WHERE issuer_key=? AND series=? RETURNING last_number').get(row.issuer_key,series);
  const number=series+'-'+String(seq.last_number).padStart(6,'0');
  db.prepare('UPDATE accounting_invoice_documents SET status=?,invoice_number=?,issued_at=CURRENT_TIMESTAMP WHERE id=? AND status=?')
    .run('issued',number,row.id,'draft');
  db.prepare('INSERT INTO accounting_invoice_audit(document_id,action,actor,details_json) VALUES(?,?,?,?)')
    .run(row.id,'synthetic_number_assigned',String(actor).slice(0,120),JSON.stringify({number}));
  return db.prepare('SELECT * FROM accounting_invoice_documents WHERE id=?').get(row.id);
 })();
}


// ACCOUNTING_EXPENSES_V286 - staging-only preparation for IV expense records.
// Foreign-vendor VAT treatment is always pending an accountant's review.
db.exec(`
CREATE TABLE IF NOT EXISTS accounting_expenses (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 record_key TEXT NOT NULL UNIQUE,
 supplier_name TEXT NOT NULL,
 supplier_country TEXT,
 category TEXT NOT NULL CHECK(category IN ('stripe','railway','domain','resend','advertising','other')),
 invoice_date TEXT NOT NULL,
 currency TEXT NOT NULL,
 gross_amount_cents INTEGER NOT NULL CHECK(gross_amount_cents>=0),
 expense_owner TEXT NOT NULL CHECK(expense_owner IN ('platform','supplier','undetermined')),
 vat_review_status TEXT NOT NULL DEFAULT 'pending_review' CHECK(vat_review_status IN ('pending_review','reviewed')),
 reverse_charge_assessed INTEGER NOT NULL DEFAULT 0 CHECK(reverse_charge_assessed IN (0,1)),
 source_reference TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_accounting_expenses_invoice_date ON accounting_expenses(invoice_date);
`);
export function addAccountingExpenseDraft({
 recordKey,supplierName,supplierCountry='',category,invoiceDate,
 currency='EUR',grossAmountCents,expenseOwner='undetermined',sourceReference=''
}={}){
 const key=String(recordKey||'').trim(),supplier=String(supplierName||'').trim();
 const country=String(supplierCountry||'').trim().toUpperCase();
 const date=String(invoiceDate||'').trim(),unit=String(currency||'').trim().toUpperCase();
 const amount=Number(grossAmountCents),ref=String(sourceReference||'').trim();
 if(!/^TEST-[a-zA-Z0-9_-]{8,90}$/.test(key))throw new Error('Only synthetic TEST expense entries are enabled');
 if(!supplier||supplier.length>160||country.length>2||ref.length>240)throw new Error('Invalid expense supplier');
 if(!['stripe','railway','domain','resend','advertising','other'].includes(category))throw new Error('Invalid expense category');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(new Date(date+'T00:00:00Z').getTime()))throw new Error('Invalid expense date');
 if(!/^[A-Z]{3}$/.test(unit)||!Number.isSafeInteger(amount)||amount<0)throw new Error('Invalid expense amount');
 if(!['platform','supplier','undetermined'].includes(expenseOwner))throw new Error('Invalid expense owner');
 return db.transaction(()=>{
  db.prepare(`INSERT OR IGNORE INTO accounting_expenses
  (record_key,supplier_name,supplier_country,category,invoice_date,currency,gross_amount_cents,expense_owner,source_reference)
  VALUES(?,?,?,?,?,?,?,?,?)`).run(key,supplier,country||null,category,date,unit,amount,expenseOwner,ref||null);
  const row=db.prepare('SELECT * FROM accounting_expenses WHERE record_key=?').get(key);
  if(row.supplier_name!==supplier||row.category!==category||row.invoice_date!==date||row.currency!==unit||
      row.gross_amount_cents!==amount||row.expense_owner!==expenseOwner||row.supplier_country!==(country||null)){
    throw new Error('Expense idempotency key was reused with different values');
  }
  return row;
 })();
}
export function listAccountingExpenses({limit=100}={}){
 return db.prepare('SELECT * FROM accounting_expenses ORDER BY invoice_date DESC,id DESC LIMIT ?')
   .all(Math.max(1,Math.min(200,Math.floor(Number(limit)||100))));
}


export function listAccountingRecipientDrafts(email,{limit=100}={}){
 const recipient=String(email||'').trim().toLowerCase();
 if(!recipient)return [];
 const n=Math.max(1,Math.min(100,Math.floor(Number(limit)||100)));
 return db.prepare("SELECT * FROM accounting_invoice_documents WHERE recipient_key=? COLLATE NOCASE AND document_key LIKE 'TEST-%' ORDER BY id DESC LIMIT ?")
   .all(recipient,n).map(row=>({...row,payload:JSON.parse(row.payload_json),payload_json:undefined}));
}


// B2B_ACCOUNTING_REVIEW_V288
// Only a separately authenticated platform admin can call this function through
// a staging-only endpoint. Audit entries are append-only and supplier edits reset review.
db.exec(`
CREATE TABLE IF NOT EXISTS accounting_supplier_review_audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 supplier_email TEXT NOT NULL COLLATE NOCASE,
 reviewer_user_id TEXT NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('approve','reject')),
 evidence_reference TEXT NOT NULL,
 review_note TEXT NOT NULL,
 legal_kind_snapshot TEXT NOT NULL,
 registration_number_snapshot TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_supplier_review_audit_supplier
 ON accounting_supplier_review_audit(supplier_email,created_at);
`);
export function reviewAccountingSupplierProfile({supplierEmail,reviewerUserId,decision,evidenceReference,reviewNote}={}){
 const email=String(supplierEmail||'').trim().toLowerCase();
 const reviewer=String(reviewerUserId||'').trim();
 const evidence=String(evidenceReference||'').trim();
 const note=String(reviewNote||'').trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !reviewer || reviewer.length>160)throw new Error('Supplier and reviewer required');
 if(!['approve','reject'].includes(decision))throw new Error('Explicit review decision required');
 if(evidence.length<8 || evidence.length>220 || note.length<12 || note.length>700)throw new Error('Review evidence and reason are required');
 return db.transaction(()=>{
  const supplier=db.prepare('SELECT role FROM app_users WHERE email=? COLLATE NOCASE').get(email);
  const reviewerRow=db.prepare('SELECT role FROM app_users WHERE user_id=?').get(reviewer);
  if(!supplier || !['supplier','admin'].includes(supplier.role) || reviewerRow?.role!=='admin')throw new Error('Admin review and valid supplier required');
  const profile=getAccountingSupplierProfile(email);
  if(!profile)throw new Error('Supplier invoice profile not found');
  if(decision==='approve'){
   if(!['individual','company'].includes(profile.legal_kind))throw new Error('Private person cannot be approved for B2B business supplier checkout');
   if(!profile.business_address || !profile.registration_number || profile.vat_mode==='pending_review')
    throw new Error('Complete business identity and VAT classification required before approval');
  }
  db.prepare('UPDATE accounting_supplier_profiles SET reviewed=?,updated_at=CURRENT_TIMESTAMP WHERE supplier_email=? COLLATE NOCASE')
    .run(decision==='approve'?1:0,email);
  db.prepare(`INSERT INTO accounting_supplier_review_audit
   (supplier_email,reviewer_user_id,decision,evidence_reference,review_note,legal_kind_snapshot,registration_number_snapshot)
   VALUES(?,?,?,?,?,?,?)`)
   .run(email,reviewer,decision,evidence,note,profile.legal_kind,profile.registration_number);
  return {supplierEmail:email,decision,reviewed:decision==='approve',reviewedProfile:getAccountingSupplierProfile(email)};
 })();
}
export function listAccountingSupplierProfilesForReview({limit=100}={}){
 const n=Math.max(1,Math.min(100,Math.floor(Number(limit)||100)));
 return db.prepare(`SELECT supplier_email,legal_kind,legal_name,business_address,registration_number,vat_mode,can_issue_on_behalf,reviewed,updated_at
 FROM accounting_supplier_profiles ORDER BY reviewed ASC,updated_at DESC LIMIT ?`).all(n);
}
export function listAccountingSupplierReviewAudit(supplierEmail,{limit=100}={}){
 return db.prepare(`SELECT id,supplier_email,reviewer_user_id,decision,evidence_reference,review_note,
 legal_kind_snapshot,registration_number_snapshot,created_at
 FROM accounting_supplier_review_audit WHERE supplier_email=? COLLATE NOCASE ORDER BY id DESC LIMIT ?`)
 .all(String(supplierEmail||'').trim().toLowerCase(),Math.max(1,Math.min(100,Math.floor(Number(limit)||100))));
}

// ACCOUNTING_INVOICE_PREVIEW_OUTBOX_V289
// This isolated table is NOT email_outbox. No worker delivers these records.
// It proves recipient isolation, idempotency and cancellation of invalidated drafts.
db.exec(`
CREATE TABLE IF NOT EXISTS accounting_invoice_delivery_previews (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 document_id INTEGER NOT NULL,
 recipient_email TEXT NOT NULL COLLATE NOCASE,
 purpose TEXT NOT NULL CHECK(purpose IN ('platform_fee')),
 status TEXT NOT NULL DEFAULT 'preview_only' CHECK(status IN ('preview_only','void')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 voided_at TEXT,
 UNIQUE(document_id,recipient_email,purpose),
 FOREIGN KEY(document_id) REFERENCES accounting_invoice_documents(id)
);
CREATE INDEX IF NOT EXISTS idx_accounting_invoice_previews_recipient
 ON accounting_invoice_delivery_previews(recipient_email,status);
`);
export function scheduleAccountingInvoicePreview({documentKey,recipientEmail}={}){
 const key=String(documentKey||'').trim();
 const email=String(recipientEmail||'').trim().toLowerCase();
 if(!/^TEST-[A-Za-z0-9_-]{8,140}$/.test(key))throw new Error('Only synthetic invoice previews allowed');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Valid recipient email required');
 return db.transaction(()=>{
  const doc=db.prepare('SELECT * FROM accounting_invoice_documents WHERE document_key=?').get(key);
  if(!doc || doc.kind!=='platform_fee' || doc.status!=='draft' || String(doc.recipient_key).trim().toLowerCase()!==email)
   throw new Error('Preview recipient and draft state must match the invoice');
  db.prepare(`INSERT OR IGNORE INTO accounting_invoice_delivery_previews
   (document_id,recipient_email,purpose) VALUES(?,?,'platform_fee')`).run(doc.id,email);
  const row=db.prepare(`SELECT * FROM accounting_invoice_delivery_previews
   WHERE document_id=? AND recipient_email=? AND purpose='platform_fee'`).get(doc.id,email);
  if(row.status!=='preview_only')throw new Error('Voided delivery preview cannot be reopened');
  return row;
 })();
}
export function listAccountingInvoiceDeliveryPreviews({recipientEmail=null,limit=100}={}){
 const n=Math.max(1,Math.min(100,Math.floor(Number(limit)||100)));
 const email=recipientEmail?String(recipientEmail).trim().toLowerCase():null;
 return (email?
  db.prepare(`SELECT d.id,d.document_id AS documentId,d.recipient_email AS recipientEmail,
   d.purpose,d.status,d.created_at AS createdAt,d.voided_at AS voidedAt,
   i.document_key AS documentKey,i.status AS invoiceStatus,i.amount_cents AS amountCents
   FROM accounting_invoice_delivery_previews d JOIN accounting_invoice_documents i ON i.id=d.document_id
   WHERE d.recipient_email=? COLLATE NOCASE ORDER BY d.id DESC LIMIT ?`).all(email,n):
  db.prepare(`SELECT d.id,d.document_id AS documentId,d.recipient_email AS recipientEmail,
   d.purpose,d.status,d.created_at AS createdAt,d.voided_at AS voidedAt,
   i.document_key AS documentKey,i.status AS invoiceStatus,i.amount_cents AS amountCents
   FROM accounting_invoice_delivery_previews d JOIN accounting_invoice_documents i ON i.id=d.document_id
   ORDER BY d.id DESC LIMIT ?`).all(n));
}
export function voidAccountingInvoicePreviewsForDocument(documentKey){
 const key=String(documentKey||'').trim();
 if(!key.startsWith('TEST-'))throw new Error('Synthetic document key required');
 return db.prepare(`UPDATE accounting_invoice_delivery_previews SET status='void',voided_at=CURRENT_TIMESTAMP
  WHERE status='preview_only' AND document_id IN (SELECT id FROM accounting_invoice_documents WHERE document_key=?)`).run(key).changes;
}


// ACCOUNTING_INVOICE_MANDATE_V291 - explicit independently reviewed delegation.
// Nothing here enables fiscal invoice issuance. Production issuance stays disabled.
db.exec(`
CREATE TABLE IF NOT EXISTS accounting_invoice_mandates (
 supplier_email TEXT PRIMARY KEY COLLATE NOCASE,
 version TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('pending_review','approved','rejected','revoked')),
 terms_digest TEXT NOT NULL,
 accepted_at TEXT NOT NULL,
 approved_at TEXT,
 approved_by TEXT,
 revoked_at TEXT,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(supplier_email) REFERENCES accounting_supplier_profiles(supplier_email)
);
CREATE TABLE IF NOT EXISTS accounting_invoice_mandate_audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 supplier_email TEXT NOT NULL COLLATE NOCASE,
 event TEXT NOT NULL CHECK(event IN ('accepted','approved','rejected','revoked')),
 actor_user_id TEXT NOT NULL,
 version TEXT NOT NULL,
 terms_digest TEXT NOT NULL,
 evidence_reference TEXT,
 reason TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_invoice_mandate_audit_supplier
 ON accounting_invoice_mandate_audit(supplier_email,id);
`);
const INVOICE_MANDATE_VERSION='LT-SUPPLIER-INVOICE-DELEGATION-V1';
const INVOICE_MANDATE_TERMS='RentInOrbit gali parengti ir techniniu būdu išrašyti nuomos sąskaitą tik patikrinto nuomotojo vardu, kai galioja atskiras patikrintas įgaliojimas. Nuomotojas yra nuomos paslaugos teikėjas, atsako už rekvizitus, sąskaitos išrašymo pagrindą ir mokesčius. RentInOrbit platformos tarpininkavimo komisinis yra atskira platformos paslauga, o visa nuomos suma nelaikoma platformos paslaugos suma. Įgaliojimą nuomotojas gali atšaukti. Ši TEST redakcija neįjungia tikro SF išrašymo.';
const INVOICE_MANDATE_TERMS_DIGEST=crypto.createHash('sha256').update(INVOICE_MANDATE_TERMS,'utf8').digest('hex');
export function getAccountingInvoiceMandate(supplierEmail){
 const e=String(supplierEmail||'').trim().toLowerCase();
 return e?db.prepare('SELECT * FROM accounting_invoice_mandates WHERE supplier_email=? COLLATE NOCASE').get(e)||null:null;
}
export function listAccountingInvoiceMandateAudit(supplierEmail,{limit=100}={}){
 return db.prepare('SELECT * FROM accounting_invoice_mandate_audit WHERE supplier_email=? COLLATE NOCASE ORDER BY id DESC LIMIT ?')
   .all(String(supplierEmail||'').trim().toLowerCase(),Math.max(1,Math.min(100,Math.floor(Number(limit)||100))));
}
export function acceptAccountingInvoiceMandate({supplierEmail,actorUserId,version,termsDigest}={}){
 const email=String(supplierEmail||'').trim().toLowerCase(),actor=String(actorUserId||'').trim();
 if(version!==INVOICE_MANDATE_VERSION||termsDigest!==INVOICE_MANDATE_TERMS_DIGEST)
  throw new Error('Current supplier delegation terms must be explicitly accepted');
 return db.transaction(()=>{
  const user=db.prepare('SELECT user_id,role,email FROM app_users WHERE user_id=?').get(actor);
  if(!user||user.role!=='supplier'||user.email.toLowerCase()!==email)throw new Error('Only the authenticated supplier may accept its delegation');
  const p=getAccountingSupplierProfile(email);
  if(!p || p.reviewed!==1 || p.can_issue_on_behalf!==1 || !['company','individual'].includes(p.legal_kind))
   throw new Error('Independently reviewed business seller and supplier opt-in required');
  const current=getAccountingInvoiceMandate(email);
  if(current?.status==='pending_review' && current.version===version && current.terms_digest===termsDigest)return current;
  if(current?.status==='approved')return current;
  db.prepare(`INSERT INTO accounting_invoice_mandates(supplier_email,version,status,terms_digest,accepted_at,approved_at,approved_by,revoked_at,updated_at)
   VALUES(?,?,'pending_review',?,CURRENT_TIMESTAMP,NULL,NULL,NULL,CURRENT_TIMESTAMP)
   ON CONFLICT(supplier_email) DO UPDATE SET
   version=excluded.version,status='pending_review',terms_digest=excluded.terms_digest,
   accepted_at=CURRENT_TIMESTAMP,approved_at=NULL,approved_by=NULL,revoked_at=NULL,updated_at=CURRENT_TIMESTAMP`)
   .run(email,version,termsDigest);
  db.prepare(`INSERT INTO accounting_invoice_mandate_audit(supplier_email,event,actor_user_id,version,terms_digest)
   VALUES(?,'accepted',?,?,?)`).run(email,actor,version,termsDigest);
  return getAccountingInvoiceMandate(email);
 })();
}
export function reviewAccountingInvoiceMandate({supplierEmail,adminUserId,decision,evidenceReference,reason}={}){
 const email=String(supplierEmail||'').trim().toLowerCase(),admin=String(adminUserId||'').trim();
 const evidence=String(evidenceReference||'').trim(),note=String(reason||'').trim();
 if(!['approve','reject'].includes(decision)||evidence.length<8||evidence.length>220||note.length<12||note.length>700)
  throw new Error('Admin delegation decision, evidence and review note required');
 return db.transaction(()=>{
  const user=db.prepare('SELECT role FROM app_users WHERE user_id=?').get(admin);
  if(user?.role!=='admin')throw new Error('Independent platform admin required');
  const current=getAccountingInvoiceMandate(email);
  if(!current||current.status!=='pending_review')throw new Error('No pending supplier delegation available');
  const profile=getAccountingSupplierProfile(email);
  if(!profile||profile.reviewed!==1||profile.can_issue_on_behalf!==1||
     !['company','individual'].includes(profile.legal_kind))
    throw new Error('Supplier profile no longer meets delegation requirements');
  const status=decision==='approve'?'approved':'rejected';
  db.prepare(`UPDATE accounting_invoice_mandates SET status=?,approved_at=?,approved_by=?,updated_at=CURRENT_TIMESTAMP
   WHERE supplier_email=? COLLATE NOCASE AND status='pending_review'`)
   .run(status,decision==='approve'?new Date().toISOString():null,decision==='approve'?admin:null,email);
  db.prepare(`INSERT INTO accounting_invoice_mandate_audit
   (supplier_email,event,actor_user_id,version,terms_digest,evidence_reference,reason)
   VALUES(?,?,?,?,?,?,?)`).run(email,decision==='approve'?'approved':'rejected',admin,current.version,current.terms_digest,evidence,note);
  return getAccountingInvoiceMandate(email);
 })();
}
export function revokeAccountingInvoiceMandate({supplierEmail,actorUserId}={}){
 const email=String(supplierEmail||'').trim().toLowerCase(),actor=String(actorUserId||'').trim();
 return db.transaction(()=>{
  const user=db.prepare('SELECT role,email FROM app_users WHERE user_id=?').get(actor);
  if(!user||!((user.role==='supplier'&&user.email.toLowerCase()===email)||user.role==='admin'))
   throw new Error('Only owning supplier or platform administrator may revoke delegation');
  const mandate=getAccountingInvoiceMandate(email);
  if(!mandate)return null;
  if(mandate.status==='revoked')return mandate;
  db.prepare("UPDATE accounting_invoice_mandates SET status='revoked',revoked_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE supplier_email=? COLLATE NOCASE").run(email);
  db.prepare(`INSERT INTO accounting_invoice_mandate_audit
   (supplier_email,event,actor_user_id,version,terms_digest)
   VALUES(?,'revoked',?,?,?)`).run(email,actor,mandate.version,mandate.terms_digest);
  return getAccountingInvoiceMandate(email);
 })();
}
export function invoiceIssuanceAuthorityStatus(supplierEmail){
 const profile=getAccountingSupplierProfile(supplierEmail),mandate=getAccountingInvoiceMandate(supplierEmail);
 return {profileReviewed:profile?.reviewed===1,delegationApproved:mandate?.status==='approved'&&
   mandate.version===INVOICE_MANDATE_VERSION&&mandate.terms_digest===INVOICE_MANDATE_TERMS_DIGEST,
   realInvoiceIssuanceEnabled:false};
}
export function invoiceDelegationTerms(){
 return {version:INVOICE_MANDATE_VERSION,termsDigest:INVOICE_MANDATE_TERMS_DIGEST,
  explanation:INVOICE_MANDATE_TERMS};
}
