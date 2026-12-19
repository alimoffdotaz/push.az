import test from 'node:test';
import assert from 'node:assert/strict';
import { localStateAfterDone, nextLocalFireAt } from './reminder-ack.js';

const NOW = Date.parse('2026-12-19T12:00:00Z');

test('one-shot confirm deletes the reminder', () => {
  const reminder = {
    id: 'once',
    title: 'Call',
    fireAt: NOW - 60_000,
    repeat: 'none',
  };
  assert.deepEqual(localStateAfterDone(reminder, { ok: true, acked: true }, NOW), {
    action: 'delete',
    id: 'once',
  });
});

test('daily confirm keeps the series and uses the server nextFire', () => {
  const reminder = {
    id: 'daily-1',
    title: 'Pills',
    fireAt: NOW - 60_000,
    repeat: 'daily',
    status: 'active',
    acked: false,
  };
  const nextFire = NOW + 24 * 60 * 60 * 1000;
  const result = localStateAfterDone(reminder, { ok: true, nextFire }, NOW);
  assert.equal(result.action, 'reschedule');
  assert.equal(result.reminder.id, 'daily-1');
  assert.equal(result.reminder.fireAt, nextFire);
  assert.equal(result.reminder.repeat, 'daily');
  assert.equal(result.reminder.status, 'active');
  assert.equal(result.reminder.acked, false);
  assert.equal(result.reminder.updatedAt, NOW);
});

test('daily confirm without a server nextFire still advances locally', () => {
  const fireAt = Date.parse('2026-12-19T09:00:00');
  const reminder = { id: 'daily-2', fireAt, repeat: 'daily' };
  const result = localStateAfterDone(reminder, null, Date.parse('2026-12-19T09:05:00'));
  assert.equal(result.action, 'reschedule');
  assert.equal(result.reminder.fireAt, nextLocalFireAt(reminder, Date.parse('2026-12-19T09:05:00')));
  assert.ok(result.reminder.fireAt > Date.parse('2026-12-19T09:05:00'));
});

test('weekly and monthly confirms also keep the reminder', () => {
  for (const repeat of ['weekly', 'monthly']) {
    const reminder = { id: repeat, fireAt: NOW - 1000, repeat };
    const result = localStateAfterDone(reminder, { nextFire: NOW + 7 * 24 * 60 * 60 * 1000 }, NOW);
    assert.equal(result.action, 'reschedule');
    assert.equal(result.reminder.repeat, repeat);
  }
});
