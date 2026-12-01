// Svezhie zagolovki iz RSS. Ne vydumyvaem tekst: title + istochnik, kesh v D1, bez povtora odnomu useru.

export const NEWS_CATEGORY_IDS = [
  'tech',
  'science',
  'space',
  'health',
  'nature',
  'culture',
  'business',
  'world',
];

const ID_SET = new Set(NEWS_CATEGORY_IDS);
const STALE_MS = 20 * 60 * 1000;
const FRESH_MS = 36 * 60 * 60 * 1000;
const MAX_AGE_MS = 72 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 7000;
const MAX_ITEMS_PER_FEED = 16;
const UA = 'push.az/1.2 (https://push.az)';

/** @type {Record<string, { lang: 'ru'|'en', source: string, url: string }[]>} */
const FEEDS = {
  tech: [
    { lang: 'ru', source: 'Habr', url: 'https://habr.com/ru/rss/news/?fl=ru' },
    { lang: 'en', source: 'BBC', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml' },
    { lang: 'en', source: 'The Verge', url: 'https://www.theverge.com/rss/index.xml' },
  ],
  science: [
    { lang: 'ru', source: 'N+1', url: 'https://nplus1.ru/rss' },
    { lang: 'en', source: 'BBC', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml' },
  ],
  space: [
    { lang: 'ru', source: 'N+1', url: 'https://nplus1.ru/rss' },
    { lang: 'en', source: 'NASA', url: 'https://www.nasa.gov/news-release/feed/' },
  ],
  health: [
    { lang: 'en', source: 'BBC', url: 'https://feeds.bbci.co.uk/news/health/rss.xml' },
  ],
  nature: [
    { lang: 'en', source: 'BBC', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml' },
    { lang: 'en', source: 'The Guardian', url: 'https://www.theguardian.com/environment/rss' },
  ],
  culture: [
    { lang: 'en', source: 'BBC', url: 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml' },
  ],
  business: [
    { lang: 'ru', source: 'Коммерсантъ', url: 'https://www.kommersant.ru/RSS/section-economics.xml' },
    { lang: 'en', source: 'BBC', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
  ],
  world: [
    { lang: 'ru', source: 'BBC', url: 'https://feeds.bbci.co.uk/russian/rss.xml' },
    { lang: 'en', source: 'BBC', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  ],
};

function isHarshHeadline(title) {
  const s = String(title || '').toLowerCase();
  return /бпла|беспилот|дрон|ракет|обстрел|взрыв|погиб|убит|убий|теракт|военн|войн|фронт|артил|санкц|airstrike|missile|drone|killed|troops|shelling|invasion/.test(s);
}

function hash32(s) {
  let h = 0;
  const str = String(s);
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return h;
}

function itemId(url, title) {
  const a = (Math.abs(hash32(url || title)) >>> 0).toString(16);
  const b = (Math.abs(hash32(title || url)) >>> 0).toString(16);
  return `${a}${b}`.slice(0, 24);
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => {
      const c = Number(n);
      return Number.isFinite(c) && c > 31 ? String.fromCodePoint(c) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      const c = parseInt(h, 16);
      return Number.isFinite(c) && c > 31 ? String.fromCodePoint(c) : '';
    });
}

function cleanText(raw) {
  return decodeEntities(String(raw || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function tagText(block, name) {
  const cdata = block.match(new RegExp(`<${name}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>`, 'i'));
  if (cdata) return cleanText(cdata[1]);
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? cleanText(m[1]) : '';
}

function extractLink(block) {
  const atom = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*\/?>/i);
  if (atom) return atom[1].trim();
  const t = tagText(block, 'link');
  if (/^https?:\/\//i.test(t)) return t;
  const guid = tagText(block, 'guid');
  if (/^https?:\/\//i.test(guid)) return guid;
  return '';
}

function parseTime(raw) {
  if (!raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

export function parseFeedItems(xml, fallbackSource) {
  const chunks = [];
  const itemRe = /<(item|entry)\b[^>]*>[\s\S]*?<\/\1>/gi;
  let m;
  const text = String(xml || '');
  while ((m = itemRe.exec(text)) && chunks.length < MAX_ITEMS_PER_FEED) chunks.push(m[0]);
  const out = [];
  for (const block of chunks) {
    const title = tagText(block, 'title');
    if (!title || title.length < 12 || isHarshHeadline(title)) continue;
    const url = extractLink(block);
    const published =
      parseTime(tagText(block, 'pubDate')) ||
      parseTime(tagText(block, 'published')) ||
      parseTime(tagText(block, 'updated')) ||
      parseTime(tagText(block, 'dc:date'));
    out.push({
      title,
      url,
      publishedAt: published,
      source: tagText(block, 'source') || fallbackSource || '',
    });
  }
  return out;
}

function langPref(lang) {
  if (lang === 'en') return ['en', 'ru'];
  return ['ru', 'en'];
}

function formatLine(title, source) {
  let t = String(title || '').replace(/\s+[—–-]\s+[^-—–]{2,40}$/, '').trim();
  if (t.length > 140) t = t.slice(0, 137).replace(/\s+\S*$/, '') + '…';
  const src = String(source || '').trim();
  if (!src || t.toLowerCase().includes(src.toLowerCase())) return t;
  const line = `${t} — ${src}`;
  return line.length > 170 ? t : line;
}

async function fetchText(url) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
        'User-Agent': UA,
      },
      signal: ac.signal,
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function feedFetchedAt(env, feedKey) {
  try {
    const row = await env.DB.prepare(`SELECT fetched_at FROM news_feed_state WHERE feed_key = ?1`)
      .bind(feedKey)
      .first();
    return Number(row?.fetched_at || 0);
  } catch {
    return 0;
  }
}

async function ingestFeed(env, category, feed, now) {
  const feedKey = `${category}|${feed.url}`;
  if (now - (await feedFetchedAt(env, feedKey)) < STALE_MS) return 0;
  const xml = await fetchText(feed.url);
  const items = parseFeedItems(xml, feed.source);
  const stmts = [
    env.DB.prepare(
      `INSERT INTO news_feed_state (feed_key, fetched_at) VALUES (?1, ?2)
       ON CONFLICT(feed_key) DO UPDATE SET fetched_at = excluded.fetched_at`,
    ).bind(feedKey, now),
  ];
  for (const it of items) {
    const publishedAt = it.publishedAt;
    if (!publishedAt || now - publishedAt > MAX_AGE_MS) continue;
    stmts.push(
      env.DB.prepare(
        `INSERT INTO news_cache (id, lang, category, title, source, url, published_at, fetched_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT(id, category) DO UPDATE SET
           title = excluded.title,
           source = excluded.source,
           url = excluded.url,
           fetched_at = excluded.fetched_at,
           published_at = CASE
             WHEN excluded.published_at > news_cache.published_at THEN excluded.published_at
             ELSE news_cache.published_at END`,
      ).bind(
        itemId(it.url || it.title, it.title),
        feed.lang,
        category,
        it.title.slice(0, 280),
        (it.source || feed.source).slice(0, 80),
        (it.url || '').slice(0, 500),
        publishedAt,
        now,
      ),
    );
  }
  await env.DB.batch(stmts);
  return stmts.length - 1;
}

async function refreshCategories(env, categoryIds, now) {
  const cats = [...new Set((categoryIds || []).filter((id) => ID_SET.has(id)))];
  const jobs = [];
  for (const cat of cats) {
    for (const feed of FEEDS[cat] || []) jobs.push({ cat, feed });
  }
  for (let i = 0; i < jobs.length; i += 4) {
    await Promise.all(
      jobs.slice(i, i + 4).map(async (j) => {
        try {
          await ingestFeed(env, j.cat, j.feed, now);
        } catch (err) {
          console.warn('[news] feed', j.feed.source, err?.message || err);
        }
      }),
    );
  }
}

async function pickFromCache(env, userId, langs, categoryIds, now, maxAgeMs) {
  const cats = categoryIds.filter((id) => ID_SET.has(id));
  const useLangs = langs.filter((l) => l === 'ru' || l === 'en');
  if (!cats.length || !useLangs.length) return null;
  const catPh = cats.map(() => '?').join(',');
  const langPh = useLangs.map(() => '?').join(',');
  const langOrder = useLangs.map((l, i) => `WHEN '${l}' THEN ${i}`).join(' ');
  const sql = `SELECT c.id, c.title, c.source, c.lang, c.published_at
     FROM news_cache c
     WHERE c.category IN (${catPh})
       AND c.lang IN (${langPh})
       AND c.published_at >= ?
       AND NOT EXISTS (
         SELECT 1 FROM news_sent s WHERE s.user_id = ? AND s.item_id = c.id
       )
     ORDER BY CASE c.lang ${langOrder} ELSE 9 END, c.published_at DESC
     LIMIT 30`;
  const rows = await env.DB.prepare(sql).bind(...cats, ...useLangs, now - maxAgeMs, userId).all();
  const list = rows.results || [];
  return list.find((row) => !isHarshHeadline(row.title)) || null;
}

async function markSent(env, userId, id, now) {
  await env.DB.prepare(
    `INSERT OR REPLACE INTO news_sent (user_id, item_id, sent_at) VALUES (?1, ?2, ?3)`,
  )
    .bind(userId, id, now)
    .run();
}

export async function refreshNewsForActiveUsers(env) {
  if (!env?.DB) return;
  try {
    const rows = await env.DB.prepare(
      `SELECT news_categories FROM users
       WHERE news_categories IS NOT NULL AND news_categories != '[]' AND news_categories != ''
       LIMIT 200`,
    ).all();
    const cats = new Set();
    for (const r of rows.results || []) {
      try {
        const p = JSON.parse(r.news_categories);
        if (Array.isArray(p)) for (const id of p) if (ID_SET.has(id)) cats.add(id);
      } catch {}
    }
    if (!cats.size) return;
    await env.DB.prepare(`DELETE FROM news_cache WHERE source = 'Interfax'`).run();
    await refreshCategories(env, [...cats], Date.now());
    if (Math.random() < 0.05) {
      const now = Date.now();
      await env.DB.prepare(`DELETE FROM news_cache WHERE published_at < ?1`).bind(now - MAX_AGE_MS).run();
      await env.DB.prepare(`DELETE FROM news_sent WHERE sent_at < ?1`).bind(now - 21 * 24 * 3600 * 1000).run();
    }
  } catch (err) {
    console.warn('[news] warm', err?.message || err);
  }
}

/**
 * Odin svezhiy zagolovok. null esli tem net ili v lente nichego novogo.
 */
export async function pickNewsLine(env, lang, categoryIds, userId) {
  const arr = (categoryIds || []).filter((id) => typeof id === 'string' && ID_SET.has(id));
  if (!arr.length || !env?.DB || !userId) return null;
  const now = Date.now();
  const langs = langPref(lang);
  try {
    await refreshCategories(env, arr, now);
    let row = await pickFromCache(env, userId, langs, arr, now, FRESH_MS);
    if (!row) row = await pickFromCache(env, userId, langs, arr, now, MAX_AGE_MS);
    if (!row) return null;
    await markSent(env, userId, row.id, now);
    return formatLine(row.title, row.source);
  } catch (err) {
    console.warn('[news] pick', err?.message || err);
    return null;
  }
}

export function normalizeNewsCategoryIds(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const x of input) {
    if (typeof x === 'string' && ID_SET.has(x) && !out.includes(x)) out.push(x);
    if (out.length >= 6) break;
  }
  return out;
}
