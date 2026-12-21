import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ensureDeviceRow, pendingEndpoint, restoreUnsentReminderSchedule } from './devices.js';

const schema = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'schema.sql'), 'utf8');

function wrapDb(sqlite) {
  return {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      let params = [];
      return {
        bind(...args) {
          params = args;
          return this;
        },
        async first() {
          return stmt.get(...params) || null;
        },
        async run() {
          stmt.run(...params);
        },
      };
    },
  };
}

function openDb() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec(schema);
  sqlite
    .prepare(`INSERT INTO users (id, display_name, created_at, last_login_at) VALUES ('user1', 'Me', 1, 1)`)
    .run();
  return { sqlite, db: wrapDb(sqlite) };
}

function insertReminder(sqlite, deviceId) {
  sqlite
    .prepare(
      `INSERT INTO reminders
        (id, user_id, device_id, title, note, fire_at, repeat, tone, status, send_count, next_attempt_at, created_at, updated_at)
       VALUES ('rem1', 'user1', ?, 'Doctor', '', 5000, 'none', 'important', 'active', 0, 5000, 1, 1)`,
    )
    .run(deviceId);
}

describe('ensureDeviceRow', () => {
  it('lets a reminder save before the browser has a push subscription', async () => {
    const { sqlite, db } = openDb();
    assert.throws(() => insertReminder(sqlite, 'dev_before_push'), /FOREIGN KEY constraint failed/);

    const result = await ensureDeviceRow(db, {
      deviceId: 'dev_before_push',
      userId: 'user1',
      userAgent: 'test',
      now: 10,
    });
    assert.equal(result.created, true);

    insertReminder(sqlite, 'dev_before_push');
    const reminder = sqlite.prepare(`SELECT id, device_id FROM reminders WHERE id = 'rem1'`).get();
    assert.equal(reminder.device_id, 'dev_before_push');

    const device = sqlite.prepare(`SELECT endpoint, revoked_at, user_id FROM devices WHERE id = 'dev_before_push'`).get();
    assert.equal(device.endpoint, pendingEndpoint('dev_before_push'));
    assert.equal(device.user_id, 'user1');
    assert.equal(device.revoked_at, 10);
  });

  it('does not overwrite an existing push subscription', async () => {
    const { sqlite, db } = openDb();
    sqlite
      .prepare(
        `INSERT INTO devices (id, user_id, endpoint, p256dh, auth, user_agent, created_at, last_seen_at)
         VALUES ('dev_live', 'user1', 'https://push.example/live', 'p256', 'auth', '', 1, 1)`,
      )
      .run();

    const result = await ensureDeviceRow(db, { deviceId: 'dev_live', userId: 'user1', now: 20 });
    assert.equal(result.created, false);

    const device = sqlite.prepare(`SELECT endpoint, revoked_at FROM devices WHERE id = 'dev_live'`).get();
    assert.equal(device.endpoint, 'https://push.example/live');
    assert.equal(device.revoked_at, null);
  });
});

describe('restoreUnsentReminderSchedule', () => {
  it('returns a postponed unsent reminder to its fire time after subscribe', async () => {
    const { sqlite, db } = openDb();
    await ensureDeviceRow(db, { deviceId: 'dev_before_push', userId: 'user1', now: 10 });
    insertReminder(sqlite, 'dev_before_push');
    sqlite.prepare(`UPDATE reminders SET next_attempt_at = 9000 WHERE id = 'rem1'`).run();

    await restoreUnsentReminderSchedule(db, 'user1', 30);

    const reminder = sqlite.prepare(`SELECT fire_at, next_attempt_at, send_count FROM reminders WHERE id = 'rem1'`).get();
    assert.equal(reminder.next_attempt_at, reminder.fire_at);
    assert.equal(reminder.send_count, 0);
  });

  it('leaves an already escalating reminder alone', async () => {
    const { sqlite, db } = openDb();
    await ensureDeviceRow(db, { deviceId: 'dev_before_push', userId: 'user1', now: 10 });
    insertReminder(sqlite, 'dev_before_push');
    sqlite.prepare(`UPDATE reminders SET send_count = 2, next_attempt_at = 9000 WHERE id = 'rem1'`).run();

    await restoreUnsentReminderSchedule(db, 'user1', 30);

    const reminder = sqlite.prepare(`SELECT next_attempt_at, send_count FROM reminders WHERE id = 'rem1'`).get();
    assert.equal(reminder.next_attempt_at, 9000);
    assert.equal(reminder.send_count, 2);
  });
});
