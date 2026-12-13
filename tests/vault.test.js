import test from 'node:test';
import assert from 'node:assert/strict';
import { createLock, openLock, isLocked } from '../vault.js';

const record = { version: 1, startedAt: '2026-12-01T00:00:00.000Z', slips: [{ at: '2026-12-02T00:00:00.000Z', app: 'other', why: 'bored' }] };

test('the right passcode opens what was locked', async () => {
  const box = await (await createLock('2468')).seal(record);
  assert.deepEqual((await openLock(box, '2468')).data, record);
});

test('a wrong passcode does not open it', async () => {
  const box = await (await createLock('2468')).seal(record);
  await assert.rejects(openLock(box, '1357'));
});

test('the stored form shows nothing about the record', async () => {
  const text = JSON.stringify(await (await createLock('2468')).seal(record));
  for (const word of ['startedAt', 'slips', 'bored', '2026', '2468']) assert.ok(!text.includes(word), word);
});

test('saving again after opening still works with the same passcode', async () => {
  const box = await (await createLock('2468')).seal(record);
  const { lock } = await openLock(box, '2468');
  const next = await lock.seal({ ...record, slips: [] });
  assert.notEqual(next.data, box.data);
  assert.deepEqual((await openLock(next, '2468')).data.slips, []);
});

test('recognises a locked record', async () => {
  assert.ok(isLocked(await (await createLock('2468')).seal(record)));
  for (const bad of [undefined, null, 'x', {}, { salt: 'a', iv: 'b' }]) assert.ok(!isLocked(bad));
});
