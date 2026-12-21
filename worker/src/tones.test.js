import assert from 'node:assert/strict';
import test from 'node:test';
import { sameReminderSchedule } from './tones.js';

const fireAt = new Date(2026, 11, 2, 9, 0, 42).getTime();

test('a title edit of the same minute does not count as a new schedule', () => {
  assert.equal(
    sameReminderSchedule(
      { fire_at: fireAt, repeat: 'daily', tone: 'friendly' },
      { fireAt, repeat: 'daily', tone: 'normal' },
    ),
    true,
  );
});

test('a new clock time, repeat, or insistence is a new schedule', () => {
  const existing = { fire_at: fireAt, repeat: 'daily', tone: 'important' };
  assert.equal(sameReminderSchedule(existing, { fireAt: fireAt + 60000, repeat: 'daily', tone: 'important' }), false);
  assert.equal(sameReminderSchedule(existing, { fireAt, repeat: 'weekly', tone: 'important' }), false);
  assert.equal(sameReminderSchedule(existing, { fireAt, repeat: 'daily', tone: 'critical' }), false);
});
