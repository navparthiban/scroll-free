import test from 'node:test';
import assert from 'node:assert/strict';
import { newData, addSlip, monthDays, backupDue } from '../logic.js';

// Local times, because the calendar follows the phone's own days.
const local = (month, day, hour = 12) => new Date(2026, month - 1, day, hour);
const data = addSlip(addSlip(newData(local(12, 3)), 'reddit', local(12, 5, 23)), 'reels', local(12, 5, 8));
const december = monthDays(data, 2026, 11, local(12, 10));

test('lays out the month with the right length and first weekday', () => {
  assert.equal(december.days.length, 31);
  assert.equal(december.blanks, 2); // 1 December 2026 is a Tuesday
});

test('marks the days with a slip', () => {
  assert.deepEqual(december.days.filter((d) => d.slipped).map((d) => d.day), [5]);
});

test('only counts days from the start up to today', () => {
  const tracked = december.days.filter((d) => d.tracked).map((d) => d.day);
  assert.deepEqual([tracked[0], tracked.at(-1)], [3, 10]);
});

test('marks today', () => {
  assert.deepEqual(december.days.filter((d) => d.today).map((d) => d.day), [10]);
});

const DAY = 86_400_000;
const start = local(1, 1);
const later = (days) => new Date(start.getTime() + days * DAY);

test('no backup reminder in the first 30 days', () => {
  assert.equal(backupDue(null, start.toISOString(), later(30)), false);
});

test('reminds after 30 days without any backup', () => {
  assert.equal(backupDue(null, start.toISOString(), later(31)), true);
});

test('a recent backup stops the reminder, an old one does not', () => {
  assert.equal(backupDue(later(40).toISOString(), start.toISOString(), later(50)), false);
  assert.equal(backupDue(later(40).toISOString(), start.toISOString(), later(71)), true);
});
