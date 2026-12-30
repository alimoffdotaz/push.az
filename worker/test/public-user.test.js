import test from 'node:test';
import assert from 'node:assert/strict';
import { publicUserFromRow } from '../src/auth.js';

test('login profile keeps namaz and asma enabled from the user row', () => {
  const user = publicUserFromRow(
    'user-1',
    {
      display_name: 'Aysel',
      lang: 'az',
      news_categories: '["world"]',
      namaz_enabled: 1,
      namaz_lat: 40.4093,
      namaz_lng: 49.8671,
      namaz_city: 'Baku',
      namaz_timezone: 'Asia/Baku',
      namaz_prayers: '["fajr","maghrib"]',
      namaz_lead_min: 15,
      namaz_fajr_pre1h: 1,
    },
    true,
  );

  assert.equal(user.id, 'user-1');
  assert.equal(user.displayName, 'Aysel');
  assert.equal(user.lang, 'az');
  assert.deepEqual(user.newsCategories, ['world']);
  assert.equal(user.asmaEnabled, true);
  assert.equal(user.namaz.enabled, true);
  assert.equal(user.namaz.lat, 40.4093);
  assert.equal(user.namaz.lng, 49.8671);
  assert.equal(user.namaz.city, 'Baku');
  assert.equal(user.namaz.timezone, 'Asia/Baku');
  assert.deepEqual(user.namaz.prayers, ['fajr', 'maghrib']);
  assert.equal(user.namaz.leadMin, 15);
  assert.equal(user.namaz.fajrPre1h, true);
});

test('partial login payload used to look like namaz and asma were off', () => {
  const partial = {
    id: 'user-1',
    displayName: 'Aysel',
    lang: 'az',
    newsCategories: ['world'],
  };
  assert.equal(partial.namaz, undefined);
  assert.equal(partial.asmaEnabled, undefined);
  assert.equal(!!partial.namaz?.enabled, false);
  assert.equal(!!partial.asmaEnabled, false);
});
