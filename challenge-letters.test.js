import test from 'node:test';
import assert from 'node:assert/strict';
import { challengeAnswer, challengeGuess } from './challenge-letters.js';

test('İ in an Azerbaijani title matches i and I, and the letter count ignores the combining dot', () => {
  const answer = challengeAnswer('İş görüşü');
  assert.ok(answer);
  assert.equal(answer.count, 3);
  assert.equal(answer.text, 'işg');
  assert.equal(answer.text.length, 3);
  assert.equal(challengeGuess('işg', answer.count), answer.text);
  assert.equal(challengeGuess('İŞG', answer.count), answer.text);
  assert.equal(challengeGuess('İş görüşü', answer.count), answer.text);
  assert.notEqual(challengeGuess('isg', answer.count), answer.text);
});

test('typing the extra letter the old string-length prompt asked for still matches', () => {
  const answer = challengeAnswer('İlaç iç');
  assert.equal(answer.count, 3);
  assert.equal(answer.text, 'ila');
  assert.equal(challengeGuess('İlaç', answer.count), answer.text);
  assert.equal(challengeGuess('ilaç', answer.count), answer.text);
});

test('a one-letter İ title is a single i', () => {
  const answer = challengeAnswer('İ');
  assert.deepEqual(answer, { text: 'i', count: 1 });
  assert.equal(challengeGuess('i', 1), 'i');
  assert.equal(challengeGuess('I', 1), 'i');
  assert.equal(challengeGuess('İ', 1), 'i');
});

test('dotless ı stays distinct from i', () => {
  const answer = challengeAnswer('ışık');
  assert.equal(answer.text, 'ışı');
  assert.equal(challengeGuess('ışı', answer.count), answer.text);
  assert.notEqual(challengeGuess('isi', answer.count), answer.text);
  assert.notEqual(challengeGuess('Işı', answer.count), answer.text);
});

test('latin and empty titles', () => {
  const report = challengeAnswer('Report');
  assert.equal(report.text, 'rep');
  assert.equal(challengeGuess('REP', report.count), report.text);
  assert.equal(challengeAnswer('123'), null);
  assert.equal(challengeAnswer(''), null);
  const az = challengeAnswer('Əla nəticə');
  assert.equal(az.text, 'əla');
  assert.equal(challengeGuess('ƏLA', az.count), az.text);
});
