import { sendWebPush } from './push.js';
import { ASMA } from './asma-data.js';

const ABJAD = {
  ا: 1, أ: 1, إ: 1, آ: 1, ٱ: 1,
  ب: 2, ج: 3, د: 4, ه: 5, ة: 5,
  و: 6, ؤ: 6,
  ز: 7, ح: 8, ط: 9,
  ي: 10, ى: 10, ئ: 10,
  ك: 20, ک: 20, ل: 30, م: 40, ن: 50, س: 60, ع: 70, ف: 80, ص: 90,
  ق: 100, ر: 200, ش: 300, ت: 400, ث: 500, خ: 600, ذ: 700, ض: 800, ظ: 900, غ: 1000,
};

const COPY = {
  ru: {
    title: (n, total) => `Имя Аллаха · ${n} из ${total}`,
    tafsir: 'Тафсир',
    source: 'Источник: аш-Шайх ас-Садук, «ат-Таухид».',
    abjad: 'Абджад',
  },
  az: {
    title: (n, total) => `Allahın adı · ${n} / ${total}`,
    tafsir: 'Təfsir',
    source: 'Mənbə: Şeyx Səduq, «ət-Tövhid».',
    abjad: 'Əbcəd',
  },
  en: {
    title: (n, total) => `Name of Allah · ${n} of ${total}`,
    tafsir: 'Tafsir',
    source: 'Source: Shaykh al-Saduq, al-Tawhid.',
    abjad: 'Abjad',
  },
};

const SEND_HOUR = 8;
const WINDOW_MIN = 2;

export function abjadOf(letters) {
  let n = 0;
  for (const ch of String(letters || '')) {
    if (ABJAD[ch]) n += ABJAD[ch];
  }
  return n;
}

function langIndex(lang) {
  if (lang === 'az') return 1;
  if (lang === 'en') return 2;
  return 0;
}

function pickLang(lang) {
  return lang === 'az' || lang === 'en' ? lang : 'ru';
}

export function buildAsmaMessage(index, lang) {
  const item = ASMA[index];
  const L = COPY[pickLang(lang)];
  const i = langIndex(lang);
  const n = index + 1;
  const abjad = abjadOf(item.letters);
  const title = `📖 ${item.ar}`;
  const body = [
    L.title(n, ASMA.length),
    item.read[i],
    '',
    item.tr[i],
    '',
    `${L.tafsir}. ${item.tafsir[i]}`,
    L.source,
    '',
    `${L.abjad}: ${abjad}`,
  ].join('\n');
  return { title, body, abjad, ar: item.ar };
}

function zonedParts(nowMs, timeZone) {
  const tz = timeZone || 'Asia/Baku';
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const parts = {};
    for (const p of dtf.formatToParts(new Date(nowMs))) {
      if (p.type !== 'literal') parts[p.type] = p.value;
    }
    const year = Number(parts.year);
    const month = Number(parts.month);
    const day = Number(parts.day);
    const hour = Number(parts.hour);
    const minute = Number(parts.minute);
    const dayNumber = Math.floor(Date.UTC(year, month - 1, day) / 86400000);
    return {
      dateKey: `${parts.year}-${parts.month}-${parts.day}`,
      minutes: hour * 60 + minute,
      dayNumber,
    };
  } catch {
    const d = new Date(nowMs);
    return {
      dateKey: d.toISOString().slice(0, 10),
      minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
      dayNumber: Math.floor(nowMs / 86400000),
    };
  }
}

async function alreadySent(env, userId, dateKey) {
  const row = await env.DB.prepare(
    `SELECT sent_at FROM asma_sent WHERE user_id = ?1 AND date_key = ?2`,
  )
    .bind(userId, dateKey)
    .first();
  return !!row;
}

async function markSent(env, userId, dateKey, nameIndex, nowMs) {
  await env.DB.prepare(
    `INSERT OR REPLACE INTO asma_sent (user_id, date_key, name_index, sent_at) VALUES (?1, ?2, ?3, ?4)`,
  )
    .bind(userId, dateKey, nameIndex, nowMs)
    .run();
}

async function sendWeb(env, vapid, userId, lang, copy) {
  if (!vapid) return 0;
  const devicesRows = await env.DB.prepare(
    `SELECT * FROM devices WHERE user_id = ?1 AND revoked_at IS NULL`,
  )
    .bind(userId)
    .all();
  let web = 0;
  for (const d of devicesRows.results || []) {
    let result;
    try {
      result = await sendWebPush(
        { endpoint: d.endpoint, p256dh: d.p256dh, auth: d.auth },
        {
          type: 'asma',
          title: copy.title,
          body: copy.body,
          lang: lang || 'ru',
          url: '/',
        },
        vapid,
        { ttl: 60 * 60 * 12, urgency: 'normal', topic: `asma-${userId.slice(0, 8)}` },
      );
    } catch (err) {
      // A bad key or a network error must not skip the other devices or Telegram.
      console.warn('[asma] web', err?.message || err);
      continue;
    }
    if (result.gone) {
      await env.DB.prepare(`UPDATE devices SET revoked_at = ?1 WHERE id = ?2`)
        .bind(Date.now(), d.id)
        .run();
      continue;
    }
    if (result.ok) web++;
  }
  return web;
}

export async function runAsmaScheduler(env, vapid, sendTelegramFn) {
  let rows;
  try {
    rows = await env.DB.prepare(
      `SELECT id, lang, namaz_timezone FROM users WHERE asma_enabled = 1 LIMIT 300`,
    ).all();
  } catch (err) {
    console.warn('[asma] users query failed (migration?)', err?.message || err);
    return;
  }
  const list = rows.results || [];
  if (!list.length) return;
  const nowMs = Date.now();
  const target = SEND_HOUR * 60;

  for (const u of list) {
    try {
      const zoned = zonedParts(nowMs, u.namaz_timezone || 'Asia/Baku');
      let delta = zoned.minutes - target;
      if (delta < 0) delta += 1440;
      if (delta >= WINDOW_MIN) continue;
      if (await alreadySent(env, u.id, zoned.dateKey)) continue;
      const index = ((zoned.dayNumber % ASMA.length) + ASMA.length) % ASMA.length;
      const lang = u.lang || 'ru';
      const copy = buildAsmaMessage(index, lang);
      const web = await sendWeb(env, vapid, u.id, lang, copy);
      let tg = 0;
      if (typeof sendTelegramFn === 'function') {
        try {
          const tgResult = await sendTelegramFn(env, u.id, copy.title, copy.body);
          tg = Number(tgResult?.sent) || 0;
        } catch (err) {
          console.warn('[asma] tg', err?.message || err);
        }
      }
      // The send window is only two minutes. Recording a miss as sent drops the name for the day.
      if (web + tg > 0) await markSent(env, u.id, zoned.dateKey, index, nowMs);
    } catch (err) {
      console.warn('[asma] user', u.id, err?.message || err);
    }
  }
}

export async function handleSetAsma(request, env, user) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const enabled = !!body.enabled;
  await env.DB.prepare(`UPDATE users SET asma_enabled = ?1 WHERE id = ?2`)
    .bind(enabled ? 1 : 0, user.userId)
    .run();
  return { ok: true, asmaEnabled: enabled };
}
