import assert from 'node:assert/strict';
import test from 'node:test';
import { computeNextFireAt, nextFireAfterAck } from './repeat.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

test('confirm after the final push keeps the next daily occurrence', () => {
  const nextDay = Date.UTC(2026, 11, 18, 9, 0, 0);
  const now = Date.UTC(2026, 11, 17, 10, 0, 0);
  const next = nextFireAfterAck(
    { fire_at: nextDay, repeat: 'daily', last_sent_at: now - HOUR, send_count: 0 },
    now,
  );
  assert.equal(next, nextDay);
});

test('confirm keeps the next occurrence after sync has cleared last_sent_at', () => {
  const nextDay = Date.UTC(2026, 11, 18, 9, 0, 0);
  const now = Date.UTC(2026, 11, 17, 12, 0, 0);
  const next = nextFireAfterAck(
    { fire_at: nextDay, repeat: 'daily', last_sent_at: null, send_count: 0 },
    now,
  );
  assert.equal(next, nextDay);
});

test('confirm in the last hour keeps the next fire while the scheduler anchor remains', () => {
  const now = Date.UTC(2026, 11, 18, 8, 30, 0);
  const fireAt = Date.UTC(2026, 11, 18, 9, 0, 0);
  const next = nextFireAfterAck(
    { fire_at: fireAt, repeat: 'daily', last_sent_at: now - DAY, send_count: 0 },
    now,
  );
  assert.equal(next, fireAt);
});

test('confirm during escalation still schedules the following day', () => {
  const fireAt = Date.UTC(2026, 11, 17, 9, 0, 0);
  const now = Date.UTC(2026, 11, 17, 9, 15, 0);
  const next = nextFireAfterAck(
    { fire_at: fireAt, repeat: 'daily', last_sent_at: fireAt, send_count: 2 },
    now,
  );
  assert.equal(next, Date.UTC(2026, 11, 18, 9, 0, 0));
});

test('done on a snoozed daily reminder cancels the snooze and steps one day', () => {
  const now = Date.UTC(2026, 11, 17, 9, 20, 0);
  const snoozeAt = now + 10 * 60 * 1000;
  const next = nextFireAfterAck(
    { fire_at: snoozeAt, repeat: 'daily', last_sent_at: null, send_count: 0 },
    now,
  );
  assert.equal(next, snoozeAt + DAY);
});

test('a 60 minute snooze still advances a weekly reminder', () => {
  const now = Date.UTC(2026, 11, 17, 9, 0, 0);
  const snoozeAt = now + HOUR;
  const next = nextFireAfterAck(
    { fire_at: snoozeAt, repeat: 'weekly', last_sent_at: null, send_count: 0 },
    now,
  );
  assert.equal(next, snoozeAt + 7 * DAY);
});

test('missed daily slots catch up to the next future time', () => {
  const fireAt = Date.UTC(2026, 11, 10, 9, 0, 0);
  const now = Date.UTC(2026, 11, 17, 8, 0, 0);
  assert.equal(computeNextFireAt(fireAt, 'daily', now), Date.UTC(2026, 11, 17, 9, 0, 0));
});

test('the scheduler steps a due weekly reminder forward once', () => {
  const fireAt = Date.UTC(2026, 11, 17, 9, 0, 0);
  const now = fireAt + 40 * 60 * 1000;
  assert.equal(computeNextFireAt(fireAt, 'weekly', now), fireAt + 7 * DAY);
});
