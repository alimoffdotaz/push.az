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
