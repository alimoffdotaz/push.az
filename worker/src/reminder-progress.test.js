import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  cancelStaleAttempt,
  deferWithoutDevice,
  escalationProgress,
  markMissed,
  repeatRollover,
} from './reminder-progress.js';

function openDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE reminders (
      id TEXT PRIMARY KEY,
      fire_at INTEGER NOT NULL,
      repeat TEXT NOT NULL,
      status TEXT NOT NULL,
      send_count INTEGER NOT NULL,
      last_sent_at INTEGER,
      next_attempt_at INTEGER,
      acked_at INTEGER,
      updated_at INTEGER NOT NULL
    );
  `);
  return db;
}

function seed(db, row) {
  db.prepare(
    `INSERT INTO reminders
      (id, fire_at, repeat, status, send_count, last_sent_at, next_attempt_at, acked_at, updated_at)
     VALUES (?, ?, ?, ?, ?, NULL, ?, NULL, ?)`,
  ).run(row.id, row.fireAt, row.repeat, row.status, row.sendCount, row.nextAttemptAt, row.updatedAt);
}

function run(db, stmt) {
  return db.prepare(stmt.sql).run(...stmt.params);
}

function row(db, id) {
  return db.prepare(`SELECT * FROM reminders WHERE id = ?`).get(id);
}

test('escalation does not undo a snooze that landed while pushes were in flight', () => {
  const db = openDb();
  const seenUpdatedAt = 1_000;
  seed(db, {
    id: 'r1',
    fireAt: 500,
    repeat: 'daily',
    status: 'active',
    sendCount: 1,
    nextAttemptAt: 500,
    updatedAt: seenUpdatedAt,
  });

  const snoozeUntil = 1_700_000;
  db.prepare(
    `UPDATE reminders
     SET fire_at = ?1, next_attempt_at = ?1, send_count = 0, last_sent_at = NULL,
         status = 'active', acked_at = NULL, updated_at = ?2
     WHERE id = ?3`,
  ).run(snoozeUntil, 1_600_000, 'r1');

  const info = run(
    db,
    escalationProgress(2, 1_500_000, 1_500_000 + 5 * 60_000, 'r1', seenUpdatedAt),
  );
  const saved = row(db, 'r1');
  assert.equal(info.changes, 0);
  assert.equal(saved.next_attempt_at, snoozeUntil);
  assert.equal(saved.fire_at, snoozeUntil);
  assert.equal(saved.send_count, 0);
});

test('escalation still advances a reminder nobody touched', () => {
  const db = openDb();
  seed(db, {
    id: 'r1',
    fireAt: 500,
    repeat: 'none',
    status: 'active',
    sendCount: 0,
    nextAttemptAt: 500,
    updatedAt: 100,
  });
  const next = 500 + 2 * 60_000;
  const info = run(db, escalationProgress(1, 500, next, 'r1', 100));
  const saved = row(db, 'r1');
  assert.equal(info.changes, 1);
  assert.equal(saved.send_count, 1);
  assert.equal(saved.next_attempt_at, next);
  assert.equal(saved.status, 'active');
});

test('final attempt does not mark a confirmed one-shot reminder missed', () => {
  const db = openDb();
  const seenUpdatedAt = 100;
  seed(db, {
    id: 'r1',
    fireAt: 500,
    repeat: 'none',
    status: 'active',
    sendCount: 4,
    nextAttemptAt: 500,
    updatedAt: seenUpdatedAt,
  });
  db.prepare(
    `UPDATE reminders SET status = 'acked', acked_at = ?1, updated_at = ?1 WHERE id = ?2`,
  ).run(900, 'r1');

  const info = run(db, markMissed(5, 800, 'r1', seenUpdatedAt));
  const saved = row(db, 'r1');
  assert.equal(info.changes, 0);
  assert.equal(saved.status, 'acked');
});

test('repeat rollover does not pull a confirmed daily reminder back to today', () => {
  const db = openDb();
  const seenUpdatedAt = 100;
  const tomorrow = 86_400_000;
  seed(db, {
    id: 'r1',
    fireAt: 500,
    repeat: 'daily',
    status: 'active',
    sendCount: 4,
    nextAttemptAt: 500,
    updatedAt: seenUpdatedAt,
  });
  db.prepare(
    `UPDATE reminders
     SET fire_at = ?1, next_attempt_at = ?1, send_count = 0, status = 'active', updated_at = ?2
     WHERE id = ?3`,
  ).run(tomorrow, 900, 'r1');

  const info = run(db, repeatRollover(tomorrow, 800, 'r1', seenUpdatedAt));
  const saved = row(db, 'r1');
  assert.equal(info.changes, 0);
  assert.equal(saved.fire_at, tomorrow);
  assert.equal(saved.next_attempt_at, tomorrow);
  assert.equal(saved.send_count, 0);
});

test('a stale over-attempt cancel does not cancel a snoozed reminder', () => {
  const db = openDb();
  seed(db, {
    id: 'r1',
    fireAt: 500,
    repeat: 'none',
    status: 'active',
    sendCount: 6,
    nextAttemptAt: 500,
    updatedAt: 100,
  });
  const snoozeUntil = 2_000_000;
  db.prepare(
    `UPDATE reminders
     SET fire_at = ?1, next_attempt_at = ?1, send_count = 0, status = 'active', updated_at = ?2
     WHERE id = ?3`,
  ).run(snoozeUntil, 900, 'r1');

  const info = run(db, cancelStaleAttempt(800, 'r1', 100));
  assert.equal(info.changes, 0);
  assert.equal(row(db, 'r1').status, 'active');
  assert.equal(row(db, 'r1').next_attempt_at, snoozeUntil);
});

test('defer without a device does not overwrite a newer snooze', () => {
  const db = openDb();
  seed(db, {
    id: 'r1',
    fireAt: 500,
    repeat: 'none',
    status: 'active',
    sendCount: 0,
    nextAttemptAt: 500,
    updatedAt: 100,
  });
  const snoozeUntil = 3_000_000;
  db.prepare(
    `UPDATE reminders
     SET fire_at = ?1, next_attempt_at = ?1, send_count = 0, status = 'active', updated_at = ?2
     WHERE id = ?3`,
  ).run(snoozeUntil, 900, 'r1');

  const info = run(db, deferWithoutDevice(800 + 60 * 60_000, 800, 'r1', 100));
  assert.equal(info.changes, 0);
  assert.equal(row(db, 'r1').next_attempt_at, snoozeUntil);
});
