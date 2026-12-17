/** Longest snooze offered in the app and Telegram (60 minutes). */
export const SNOOZE_CEILING_MS = 60 * 60 * 1000;

/**
 * Next UTC instant after prevFireAt for a repeating reminder.
 * Steps at least once, then keeps stepping until the result is still ahead of now.
 */
export function computeNextFireAt(prevFireAt, repeat, now) {
  let t = Number(prevFireAt);
  do {
    const d = new Date(t);
    if (repeat === 'daily') d.setUTCDate(d.getUTCDate() + 1);
    else if (repeat === 'weekly') d.setUTCDate(d.getUTCDate() + 7);
    else if (repeat === 'monthly') d.setUTCMonth(d.getUTCMonth() + 1);
    else break;
    const next = d.getTime();
    if (!(next > t)) break;
    t = next;
  } while (t <= now);
  return t;
}

/**
 * Fire time to store when the user confirms a repeating reminder.
 *
 * The scheduler moves fire_at to the next occurrence on the final push.
 * A later confirm (takeover, notification tap, Telegram) must not step again.
 * Sync upserts clear last_sent_at, so a fire time more than a snooze ahead
 * is treated as that next occurrence. A snooze stays within an hour and
 * still advances one interval, which cancels the snooze.
 */
export function nextFireAfterAck(reminder, now) {
  const fireAt = Number(reminder.fire_at);
  const sendCount = Number(reminder.send_count || 0);
  const rolledByScheduler = reminder.last_sent_at != null && sendCount === 0;
  if (fireAt > now && (rolledByScheduler || fireAt > now + SNOOZE_CEILING_MS)) {
    return fireAt;
  }
  return computeNextFireAt(fireAt, reminder.repeat, now);
}
