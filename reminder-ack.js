/** Local reminder state after the user confirms Done. */

export function isRepeatingReminder(reminder) {
  return !!(reminder && reminder.repeat && reminder.repeat !== 'none');
}

/** Next future occurrence, matching the PWA local stepper. */
export function nextLocalFireAt(reminder, now = Date.now()) {
  if (!isRepeatingReminder(reminder)) return reminder?.fireAt;
  let t = Number(reminder.fireAt);
  if (!Number.isFinite(t)) return reminder.fireAt;
  while (t <= now) {
    const d = new Date(t);
    if (reminder.repeat === 'daily') d.setDate(d.getDate() + 1);
    else if (reminder.repeat === 'weekly') d.setDate(d.getDate() + 7);
    else if (reminder.repeat === 'monthly') d.setMonth(d.getMonth() + 1);
    else break;
    const next = d.getTime();
    if (next === t) break;
    t = next;
  }
  return t;
}

/**
 * After Done: one-shot reminders leave the list; repeating ones stay and move
 * to the next occurrence. Prefer the server's nextFire when the ack succeeded.
 */
export function localStateAfterDone(reminder, ack = null, now = Date.now()) {
  if (!reminder) return { action: 'missing' };
  if (!isRepeatingReminder(reminder)) return { action: 'delete', id: reminder.id };

  const serverNext = Number(ack?.nextFire);
  const fireAt =
    Number.isFinite(serverNext) && serverNext > now
      ? serverNext
      : nextLocalFireAt(reminder, now);

  return {
    action: 'reschedule',
    reminder: {
      ...reminder,
      fireAt,
      status: 'active',
      acked: false,
      updatedAt: now,
    },
  };
}
