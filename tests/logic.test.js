import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newData, addSlip, removeLastSlip, currentStreakMs, bestStreakMs,
  countByApp, splitDuration, parseBackup, setLastReason, countByReason, removeSlip,
} from '../logic.js';

const at = (iso) => new Date(iso);
const HOUR = 3600_000;
const DAY = 24 * HOUR;
const start = at('2026-12-01T00:00:00Z');

test('a new record starts counting from now with no slips', () => {
  assert.deepEqual(newData(start), { version: 1, startedAt: '2026-12-01T00:00:00.000Z', slips: [] });
});

test('current streak runs from the start when there are no slips', () => {
  assert.equal(currentStreakMs(newData(start), at('2026-12-03T00:00:00Z')), 2 * DAY);
});

test('a slip restarts the current streak', () => {
  const data = addSlip(newData(start), 'reddit', at('2026-12-03T00:00:00Z'));
  assert.equal(currentStreakMs(data, at('2026-12-03T05:00:00Z')), 5 * HOUR);
});

test('current streak is never negative if the phone clock moves back', () => {
  assert.equal(currentStreakMs(newData(start), at('2026-11-30T00:00:00Z')), 0);
});

test('adding a slip leaves the old record unchanged', () => {
  const before = newData(start);
  addSlip(before, 'reels', at('2026-12-02T00:00:00Z'));
  assert.equal(before.slips.length, 0);
});

test('undo removes the latest slip and restores the streak', () => {
  const data = removeLastSlip(addSlip(newData(start), 'shorts', at('2026-12-03T00:00:00Z')));
  assert.equal(currentStreakMs(data, at('2026-12-04T00:00:00Z')), 3 * DAY);
});

test('best streak is the longest gap, even if it is in the past', () => {
  let data = addSlip(newData(start), 'reddit', at('2026-12-11T00:00:00Z'));
  data = addSlip(data, 'reddit', at('2026-12-12T00:00:00Z'));
  assert.equal(bestStreakMs(data, at('2026-12-14T00:00:00Z')), 10 * DAY);
});

test('best streak can be the one running now', () => {
  const data = addSlip(newData(start), 'other', at('2026-12-02T00:00:00Z'));
  assert.equal(bestStreakMs(data, at('2026-12-09T00:00:00Z')), 7 * DAY);
});

test('counts slips for each app', () => {
  let data = addSlip(newData(start), 'reddit', at('2026-12-02T00:00:00Z'));
  data = addSlip(data, 'reddit', at('2026-12-03T00:00:00Z'));
  data = addSlip(data, 'reels', at('2026-12-04T00:00:00Z'));
  assert.deepEqual(countByApp(data), { reddit: 2, shorts: 0, reels: 1, other: 0 });
});

test('splits a duration into days, hours, minutes and seconds', () => {
  assert.deepEqual(splitDuration(12 * DAY + 4 * HOUR + 31 * 60_000 + 59_900), { days: 12, hours: 4, minutes: 31, seconds: 59 });
});

test('reads back a saved backup', () => {
  const data = addSlip(newData(start), 'shorts', at('2026-12-02T00:00:00Z'));
  assert.deepEqual(parseBackup(JSON.stringify(data)), data);
});

test('rejects files that are not a backup', () => {
  const bad = [
    'hello',
    'null',
    '{}',
    '{"version":2,"startedAt":"2026-12-01T00:00:00Z","slips":[]}',
    '{"version":1,"startedAt":"soon","slips":[]}',
    '{"version":1,"startedAt":"2026-12-01T00:00:00Z","slips":{}}',
    '{"version":1,"startedAt":"2026-12-01T00:00:00Z","slips":[null]}',
    '{"version":1,"startedAt":"2026-12-01T00:00:00Z","slips":[{"at":"x","app":"reddit"}]}',
    '{"version":1,"startedAt":"2026-12-01T00:00:00Z","slips":[{"at":"2026-12-02T00:00:00Z","app":"<img>"}]}',
  ];
  for (const text of bad) {
    assert.throws(() => parseBackup(text), /isn't a Scroll Free backup/, text);
  }
});

test('puts restored slips in time order', () => {
  const data = parseBackup(JSON.stringify({
    version: 1,
    startedAt: '2026-12-01T00:00:00Z',
    slips: [
      { at: '2026-12-05T00:00:00Z', app: 'reddit' },
      { at: '2026-12-02T00:00:00Z', app: 'reels' },
    ],
  }));
  assert.deepEqual(data.slips.map((s) => s.app), ['reels', 'reddit']);
});

const twoSlips = () => addSlip(
  addSlip(newData(start), 'reddit', at('2026-12-02T00:00:00Z')),
  'reels', at('2026-12-05T00:00:00Z'),
);

test('adds the reason to the latest slip only', () => {
  const before = twoSlips();
  const after = setLastReason(before, 'eating');
  assert.deepEqual(after.slips.map((s) => s.why), [undefined, 'eating']);
  assert.equal(before.slips[1].why, undefined);
});

test('counts slips for each reason and ignores slips without one', () => {
  assert.deepEqual(countByReason(setLastReason(twoSlips(), 'bed')), { eating: 0, bored: 0, bed: 1, stressed: 0 });
});

test('deleting a slip removes that one and reworks the streak', () => {
  const data = removeSlip(twoSlips(), 1);
  assert.deepEqual(data.slips.map((s) => s.app), ['reddit']);
  assert.equal(currentStreakMs(data, at('2026-12-06T00:00:00Z')), 4 * DAY);
});

test('a backup keeps the reasons', () => {
  const data = setLastReason(twoSlips(), 'stressed');
  assert.deepEqual(parseBackup(JSON.stringify(data)), data);
});

test('rejects a backup with an unknown reason', () => {
  const text = '{"version":1,"startedAt":"2026-12-01T00:00:00Z","slips":[{"at":"2026-12-02T00:00:00Z","app":"reddit","why":"<img>"}]}';
  assert.throws(() => parseBackup(text), /isn't a Scroll Free backup/);
});
