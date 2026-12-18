import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  isWorkday,
  isValidTime,
  paymentReminderDates,
  previousWorkday,
  toISODate,
} from '../src/lib/dates.ts';

test('10 Ocak 2027 Pazar: 8 Ocak Cuma da hatırlatılır', () => {
  const r = paymentReminderDates(2027, 1, 10).map(toISODate);
  assert.deepEqual(r, ['2027-01-08', '2027-01-10']);
});

test('15 Ocak 2027 Cuma: sadece ödeme günü', () => {
  assert.deepEqual(paymentReminderDates(2027, 1, 15).map(toISODate), ['2027-01-15']);
});

test('tatil günü atlanır', () => {
  const holidays = new Set(['2027-01-08']);
  const r = paymentReminderDates(2027, 1, 10, holidays).map(toISODate);
  assert.deepEqual(r, ['2027-01-07', '2027-01-10']);
});

test('iş günü kontrolü', () => {
  assert.equal(isWorkday(new Date(2026, 11, 18)), true); // Cuma
  assert.equal(isWorkday(new Date(2026, 11, 19)), false); // Cumartesi
  assert.equal(toISODate(previousWorkday(new Date(2026, 11, 21))), '2026-12-18');
});

test('saat formatı', () => {
  assert.equal(isValidTime('08:00'), true);
  assert.equal(isValidTime('24:00'), false);
  assert.equal(isValidTime('8:00'), false);
});
