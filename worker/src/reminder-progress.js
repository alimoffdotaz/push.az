// Scheduler commits delivery progress only if the row is still the one we read.
// Telegram is sent before web push, and sendWebPush has no timeout, so the user
// can ack or snooze while devices are still being contacted. Those handlers bump
// updated_at. An unconditional write would put next_attempt_at back on the short
// retry timer, or mark an already-confirmed reminder missed.

export function cancelStaleAttempt(now, id, seenUpdatedAt) {
  return {
    sql: `UPDATE reminders
       SET status = 'cancelled', updated_at = ?1
       WHERE id = ?2 AND status = 'active' AND updated_at = ?3`,
    params: [now, id, seenUpdatedAt],
  };
}

export function deferWithoutDevice(nextAttemptAt, now, id, seenUpdatedAt) {
  return {
    sql: `UPDATE reminders
       SET next_attempt_at = ?1, updated_at = ?2
       WHERE id = ?3 AND status = 'active' AND updated_at = ?4`,
    params: [nextAttemptAt, now, id, seenUpdatedAt],
  };
}

export function repeatRollover(nextFire, now, id, seenUpdatedAt) {
  return {
    sql: `UPDATE reminders
       SET fire_at = ?1, next_attempt_at = ?1, send_count = 0, last_sent_at = ?2, updated_at = ?2
       WHERE id = ?3 AND status = 'active' AND updated_at = ?4`,
    params: [nextFire, now, id, seenUpdatedAt],
  };
}

export function markMissed(attempt, now, id, seenUpdatedAt) {
  return {
    sql: `UPDATE reminders
       SET status = 'missed', send_count = ?1, last_sent_at = ?2, updated_at = ?2
       WHERE id = ?3 AND status = 'active' AND updated_at = ?4`,
    params: [attempt, now, id, seenUpdatedAt],
  };
}

export function escalationProgress(attempt, now, nextAttemptAt, id, seenUpdatedAt) {
  return {
    sql: `UPDATE reminders
       SET send_count = ?1, last_sent_at = ?2, next_attempt_at = ?3, updated_at = ?2
       WHERE id = ?4 AND status = 'active' AND updated_at = ?5`,
    params: [attempt, now, nextAttemptAt, id, seenUpdatedAt],
  };
}
