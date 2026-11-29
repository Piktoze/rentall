// Offline review from a minimized inventory. No database or deletion access.
import { readFileSync } from 'node:fs';

const rules = {
  closedAccount: [30, 'days'],
  inactiveAccount: [24, 'months'],
  removedListing: [90, 'days'],
  logistics: [90, 'days'],
  logisticsMessage: [90, 'days'],
  support: [12, 'months'],
  contractualEvidence: [120, 'months'],
  conditionEvidence: [36, 'months'],
  closedDispute: [36, 'months'],
  privacyRequestEvidence: [36, 'months'],
  technicalDiagnostics: [90, 'days'],
  identityCheckCopy: [0, 'days'],
  oneTimeToken: [0, 'days'],
};

function date(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) throw Error('Expected YYYY-MM-DD');
  const result = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(result.getTime()) || result.toISOString().slice(0, 10) !== value) {
    throw Error('Invalid calendar date');
  }
  return result;
}

function deadline(start, [amount, unit]) {
  const due = date(start);
  if (unit === 'days') {
    due.setUTCDate(due.getUTCDate() + amount);
  } else {
    const day = due.getUTCDate();
    due.setUTCDate(1);
    due.setUTCMonth(due.getUTCMonth() + amount);
    const lastDay = new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth() + 1, 0)).getUTCDate();
    due.setUTCDate(Math.min(day, lastDay));
  }
  return due.toISOString().slice(0, 10);
}

function review(record, asOf) {
  const { id, category } = record;
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw Error('Invalid opaque record ID');
  const rule = Object.hasOwn(rules, category) ? rules[category] : null;
  if (!rule && category !== 'accounting') throw Error('Unknown retention category');
  const result = { id, category };
  if (record.disputeHold || record.legalHold) {
    return { ...result, status: 'held', nextReview: deadline(record.holdReviewedOn, [6, 'months']) };
  }
  if (category === 'accounting') return { ...result, status: 'statutory-review' };
  if (record.active || !record.triggerDate) return { ...result, status: 'not-due' };
  const due = deadline(record.triggerDate, rule);
  if (record.triggerDate > asOf) throw Error('Trigger date is after review date');
  if (category === 'contractualEvidence' && record.necessityReviewed !== true) {
    return { ...result, due, status: 'necessity-review' };
  }
  if (due > asOf) return { ...result, due, status: 'not-due' };
  if (category === 'inactiveAccount') {
    if (!record.notifiedOn) return { ...result, due, status: 'notice-review' };
    if (record.notifiedOn < due || record.notifiedOn > asOf) throw Error('Notice date outside permitted period');
    const noticeDue = deadline(record.notifiedOn, [30, 'days']);
    return { ...result, due: noticeDue, status: noticeDue > asOf ? 'notice-period' : 'manual-review' };
  }
  return { ...result, due, status: 'manual-review' };
}

const { asOf, records } = JSON.parse(readFileSync(process.argv[2] ?? 0, 'utf8'));
date(asOf);
if (!Array.isArray(records)) throw Error('Expected records array');
const results = records.map(record => review(record, asOf));
process.stdout.write(JSON.stringify({ asOf, mode: 'review-only', results }, null, 2) + '\n');
