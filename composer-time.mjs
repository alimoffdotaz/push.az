/** Local datetime-local value, minute precision. */
export function toLocalInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    date.getFullYear() +
    '-' +
    pad(date.getMonth() + 1) +
    '-' +
    pad(date.getDate()) +
    'T' +
    pad(date.getHours()) +
    ':' +
    pad(date.getMinutes())
  );
}

/**
 * New reminders cannot be saved in the past: an empty field becomes "in 5 minutes",
 * and an earlier value moves to one minute from now.
 * An edit must keep the stored minute. Repeating reminders stay on the list after
 * they fire, and clamping them would permanently shift the next days.
 */
export function clampWhenInput(currentValue, nowMs, preserveExisting) {
  const now = new Date(nowMs);
  now.setSeconds(0, 0);
  const minStr = toLocalInputValue(now);
  const cur = currentValue || '';
  if (preserveExisting) {
    return { min: cur && cur < minStr ? cur : minStr, value: cur };
  }
  if (!cur) {
    const suggested = new Date(now.getTime() + 5 * 60000);
    return { min: minStr, value: toLocalInputValue(suggested) };
  }
  if (cur < minStr) {
    const bump = new Date(now.getTime() + 60000);
    return { min: minStr, value: toLocalInputValue(bump) };
  }
  return { min: minStr, value: cur };
}

/** Keep the exact stored timestamp when the minute shown in the form did not change. */
export function resolveFireAt(whenStr, originalFireAt) {
  const parsed = new Date(whenStr).getTime();
  const original = Number(originalFireAt);
  if (
    originalFireAt != null &&
    Number.isFinite(original) &&
    whenStr === toLocalInputValue(new Date(original))
  ) {
    return original;
  }
  return parsed;
}
