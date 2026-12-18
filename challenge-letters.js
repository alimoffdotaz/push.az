/** Letters the takeover asks the user to type from a reminder title. */

const DEFAULT_LETTER_COUNT = 3;

/**
 * Case fold one letter for the challenge.
 * Default Unicode lowercase of İ (U+0130) is "i" plus a combining dot (U+0307).
 * That never equals a typed "i" or "I", and it inflates string length so the
 * prompt asks for one letter too many. The dot is not a separate letter.
 * Dotless ı (U+0131) is left as-is: it is a different Azerbaijani letter.
 */
export function foldChallengeLetter(ch) {
  return ch.toLocaleLowerCase('und').replace(/\u0307/g, '');
}

function collectLetters(raw, maxLetters, trim) {
  const letters = [];
  const limit = Number(maxLetters) > 0 ? Number(maxLetters) : 0;
  let text = String(raw || '').normalize('NFC');
  if (trim) text = text.trim();
  for (const ch of text) {
    if (!/\p{L}/u.test(ch)) continue;
    letters.push(foldChallengeLetter(ch));
    if (letters.length >= limit) break;
  }
  return letters;
}

/** First N letters of the title, or null when the title has no letters. */
export function challengeAnswer(title, maxLetters = DEFAULT_LETTER_COUNT) {
  const letters = collectLetters(title, maxLetters, true);
  if (!letters.length) return null;
  return { text: letters.join(''), count: letters.length };
}

/** First N letters typed into the challenge field. */
export function challengeGuess(raw, maxLetters) {
  return collectLetters(raw, maxLetters, false).join('');
}
