import assert from 'node:assert/strict';
import test from 'node:test';
import { clampWhenInput, resolveFireAt, toLocalInputValue } from './composer-time.mjs';

test('editing an overdue reminder keeps its clock time', () => {
  const original = new Date(2026, 11, 2, 9, 0, 42, 500).getTime();
  const now = new Date(2026, 11, 2, 15, 30, 10).getTime();
  const shown = toLocalInputValue(new Date(original));

  const kept = clampWhenInput(shown, now, true);
  assert.equal(kept.value, '2026-12-02T09:00');
  assert.equal(kept.min, '2026-12-02T09:00');
  assert.equal(resolveFireAt(kept.value, original), original);

  const bumped = clampWhenInput(shown, now, false);
  assert.equal(bumped.value, '2026-12-02T15:31');
  assert.notEqual(bumped.value, shown);
});

test('a future reminder is left alone', () => {
  const future = new Date(2026, 11, 2, 18, 0, 7).getTime();
  const now = new Date(2026, 11, 2, 15, 30, 0).getTime();
  const shown = toLocalInputValue(new Date(future));
  const clamped = clampWhenInput(shown, now, false);
  assert.equal(clamped.value, shown);
  assert.equal(clamped.min, '2026-12-02T15:30');
  assert.equal(resolveFireAt(shown, future), future);
});

test('changing the minute uses the new time', () => {
  const original = new Date(2026, 11, 2, 9, 0, 42).getTime();
  const moved = resolveFireAt('2026-12-02T09:15', original);
  assert.equal(moved, new Date(2026, 11, 2, 9, 15).getTime());
  assert.notEqual(moved, original);
});

test('a new reminder with an empty time is suggested five minutes ahead', () => {
  const now = new Date(2026, 11, 2, 15, 30, 45).getTime();
  const out = clampWhenInput('', now, false);
  assert.equal(out.value, '2026-12-02T15:35');
  assert.equal(out.min, '2026-12-02T15:30');
});

test('an edit with a cleared time is not given a surprise value', () => {
  const now = new Date(2026, 11, 2, 15, 30, 45).getTime();
  const out = clampWhenInput('', now, true);
  assert.equal(out.value, '');
});
