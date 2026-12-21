/** Placeholder push rows so reminders can be stored before the browser subscribes. */

export function pendingEndpoint(deviceId) {
  return 'pending:' + deviceId;
}

/**
 * reminders.device_id references devices(id), and D1 enforces that foreign key.
 * A logged-in browser has a device id before /api/subscribe creates the row.
 * Insert a revoked placeholder so the reminder upsert can succeed; a later
 * subscribe updates the same id and clears revoked_at.
 */
export async function ensureDeviceRow(db, { deviceId, userId, userAgent = '', now = Date.now() }) {
  if (!deviceId || !userId) return { created: false };

  const existing = await db.prepare(`SELECT id FROM devices WHERE id = ?1`).bind(deviceId).first();
  if (existing) return { created: false };

  try {
    await db
      .prepare(
        `INSERT INTO devices (id, user_id, endpoint, p256dh, auth, user_agent, created_at, last_seen_at, revoked_at)
         VALUES (?1, ?2, ?3, 'pending', 'pending', ?4, ?5, ?5, ?5)`,
      )
      .bind(deviceId, userId, pendingEndpoint(deviceId), userAgent || '', now)
      .run();
    return { created: true };
  } catch (err) {
    const raced = await db.prepare(`SELECT id FROM devices WHERE id = ?1`).bind(deviceId).first();
    if (raced) return { created: false };
    throw err;
  }
}

/**
 * The scheduler postpones never-sent reminders by an hour when the user has no
 * active push device. After a real subscription arrives, put those reminders
 * back on their original fire time.
 */
export async function restoreUnsentReminderSchedule(db, userId, now = Date.now()) {
  if (!userId) return;
  await db
    .prepare(
      `UPDATE reminders
       SET next_attempt_at = fire_at, updated_at = ?1
       WHERE user_id = ?2
         AND status = 'active'
         AND send_count = 0
         AND next_attempt_at > fire_at`,
    )
    .bind(now, userId)
    .run();
}
