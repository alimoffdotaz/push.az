import assert from 'node:assert/strict';
import test from 'node:test';
import { runAsmaScheduler } from './asma.js';

function bakuAt(hour, minute) {
  const ms = Date.UTC(2026, 11, 1, hour - 4, minute, 20);
  const parts = {};
  for (const p of new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Baku',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms))) {
    if (p.type !== 'literal') parts[p.type] = p.value;
  }
  assert.equal(Number(parts.hour), hour);
  assert.equal(Number(parts.minute), minute);
  return ms;
}

function createDb(state) {
  return {
    prepare(sql) {
      const stmt = {
        args: [],
        bind(...args) {
          this.args = args;
          return this;
        },
        async all() {
          if (sql.includes('FROM users')) return { results: state.users };
          if (sql.includes('FROM devices')) return { results: state.devices || [] };
          return { results: [] };
        },
        async first() {
          if (sql.includes('FROM asma_sent')) {
            const key = `${this.args[0]}|${this.args[1]}`;
            return state.sentKeys.has(key) ? { sent_at: 1 } : null;
          }
          return null;
        },
        async run() {
          if (sql.includes('asma_sent')) {
            state.sentKeys.add(`${this.args[0]}|${this.args[1]}`);
            state.inserts.push(this.args);
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };
}

function user() {
  return { id: 'user-1', lang: 'ru', namaz_timezone: 'Asia/Baku' };
}

async function withNow(ms, fn) {
  const original = Date.now;
  Date.now = () => ms;
  try {
    return await fn();
  } finally {
    Date.now = original;
  }
}

test('failed asma delivery is not marked sent inside the 8:00 window', async () => {
  const state = { users: [user()], sentKeys: new Set(), inserts: [] };
  let calls = 0;
  await withNow(bakuAt(8, 0), () =>
    runAsmaScheduler({ DB: createDb(state) }, null, async () => {
      calls += 1;
      return { sent: 0, failed: 1 };
    }),
  );
  assert.equal(calls, 1);
  assert.equal(state.inserts.length, 0);

  await withNow(bakuAt(8, 1), () =>
    runAsmaScheduler({ DB: createDb(state) }, null, async () => {
      calls += 1;
      return { sent: 1, failed: 0 };
    }),
  );
  assert.equal(calls, 2);
  assert.equal(state.inserts.length, 1);
  assert.equal(state.inserts[0][0], 'user-1');
  assert.equal(state.inserts[0][1], '2026-12-01');
  assert.equal(typeof state.inserts[0][2], 'number');
});

test('a delivered asma name is not sent again the same day', async () => {
  const state = { users: [user()], sentKeys: new Set(['user-1|2026-12-01']), inserts: [] };
  let calls = 0;
  await withNow(bakuAt(8, 0), () =>
    runAsmaScheduler({ DB: createDb(state) }, null, async () => {
      calls += 1;
      return { sent: 1, failed: 0 };
    }),
  );
  assert.equal(calls, 0);
  assert.equal(state.inserts.length, 0);
});

test('asma is not sent outside the two-minute window', async () => {
  const state = { users: [user()], sentKeys: new Set(), inserts: [] };
  let calls = 0;
  await withNow(bakuAt(8, 2), () =>
    runAsmaScheduler({ DB: createDb(state) }, null, async () => {
      calls += 1;
      return { sent: 1, failed: 0 };
    }),
  );
  assert.equal(calls, 0);
  assert.equal(state.inserts.length, 0);
});

test('a throwing web push still allows Telegram to deliver the name', async () => {
  const state = {
    users: [user()],
    devices: [{ id: 'dev-1', endpoint: 'https://push.example/send', p256dh: '!!!', auth: '!!!' }],
    sentKeys: new Set(),
    inserts: [],
  };
  let calls = 0;
  await withNow(bakuAt(8, 0), () =>
    runAsmaScheduler(
      { DB: createDb(state) },
      { privateKey: 'x', publicKey: 'y', subject: 'mailto:push@push.az' },
      async () => {
        calls += 1;
        return { sent: 1, failed: 0 };
      },
    ),
  );
  assert.equal(calls, 1);
  assert.equal(state.inserts.length, 1);
});
