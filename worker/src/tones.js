/** Настойчивость напоминания: значок и как часто пуш возвращается, пока его не подтвердили. */

const LEGACY = {
  friendly: 'normal',
  funny: 'normal',
  urgent: 'important',
  aggressive: 'critical',
};

export const TONE_IDS = ['normal', 'important', 'critical'];

export function normalizeTone(tone, fallback = 'important') {
  if (TONE_IDS.includes(tone)) return tone;
  if (LEGACY[tone]) return LEGACY[tone];
  return fallback;
}

/** Title/note edits and background resync must not restart an in-progress push. */
export function sameReminderSchedule(existing, next) {
  if (!existing || !next) return false;
  const fireAt = Number(next.fireAt);
  const prevFire = Number(existing.fire_at);
  if (!Number.isFinite(fireAt) || !Number.isFinite(prevFire) || prevFire !== fireAt) return false;
  if ((existing.repeat || 'none') !== next.repeat) return false;
  return normalizeTone(existing.tone, 'normal') === normalizeTone(next.tone, 'normal');
}

export function tonePlan(tone) {
  const id = normalizeTone(tone);
  if (id === 'critical') {
    return { id, maxAttempts: 6, delaysMin: [1, 2, 4, 8, 12], urgency: 'high', ttl: 120 };
  }
  if (id === 'normal') {
    return { id, maxAttempts: 3, delaysMin: [10, 30], urgency: 'normal', ttl: 300 };
  }
  return { id, maxAttempts: 5, delaysMin: [2, 5, 10, 20], urgency: 'high', ttl: 60 };
}
