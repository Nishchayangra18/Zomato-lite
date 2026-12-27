// Quality gates for review text. Shared by the form (instant feedback) and the
// API (the check that counts).

export const MIN_TEXT = 20;
export const MAX_TEXT = 500;
export const MAX_TAGS = 3;
export const TAGS = ["Taste", "Portion", "Packaging", "Delivery time", "Value"] as const;
export type Tag = (typeof TAGS)[number];

/** Trims, and drops characters that Postgres rejects or that nobody can see. */
export function cleanText(raw: string): string {
  return raw
    .toWellFormed()
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u2060\ufeff]/g, (c) => (c === "\t" ? " " : ""))
    .trim();
}

/** Length as a person would count it: one emoji is one character, padding is not counted. */
export function textLength(raw: string): number {
  return Array.from(cleanText(raw).replace(/\s+/g, " ")).length;
}

/** Five neighbouring keys in a row. Four would also catch real words such as "property". */
const RUN = 5;
const KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const KEY_RUNS = new Set(
  KEY_ROWS.flatMap((row) => [row, [...row].reverse().join("")]).flatMap((row) =>
    Array.from({ length: row.length - RUN + 1 }, (_, i) => row.slice(i, i + RUN)),
  ),
);

function looksMashed(word: string): boolean {
  if (/^(.{1,3})\1{2,}.?$/u.test(word)) return true; // hihihi, jkjkjk, aaaa
  if (!/^[a-z]+$/.test(word) || word.length < 4) return false;
  if (!/[aeiouy]/.test(word)) return true; // dffsf
  if (/[^aeiouy]{6,}/.test(word)) return true;
  for (let i = 0; i + RUN <= word.length; i++) {
    if (KEY_RUNS.has(word.slice(i, i + RUN))) return true;
  }
  return false;
}

function isFiller(text: string): boolean {
  const lower = text.toLowerCase();
  const letters = lower.match(/\p{L}/gu) ?? [];
  if (letters.length < 5) return true; // only emoji, digits or punctuation
  if (new Set(letters).size < 5) return true;
  if (/(\S)\1{9,}/u.test(lower)) return true;

  const words = lower.match(/[\p{L}\p{M}]+/gu) ?? [];
  if (words.length >= 4 && new Set(words).size / words.length <= 1 / 3) return true;

  const total = words.reduce((n, w) => n + w.length, 0);
  const mashed = words.filter(looksMashed).reduce((n, w) => n + w.length, 0);
  return mashed / total >= 0.5;
}

/** Returns a plain message for the reviewer, or null when the text is fine. Empty text is allowed. */
export function textProblem(raw: string): string | null {
  if (raw === "") return null;
  const text = cleanText(raw);
  if (text === "") return "Your review only has spaces. Write a few words, or clear the box.";
  const length = textLength(raw);
  if (length < MIN_TEXT)
    return `Write at least ${MIN_TEXT} characters, or clear the box to leave only a star rating.`;
  if (Array.from(text).length > MAX_TEXT) return `Keep your review to ${MAX_TEXT} characters or fewer.`;
  if (isFiller(text))
    return "This looks like random or repeated typing. Say what you liked or didn’t like about the food.";
  return null;
}

const POSITIVE =
  /^(good|great|tasty|delicious|excellent|amazing|awesome|love|loved|best|perfect|fantastic|yummy|fresh|wonderful|superb|mast|badhiya|accha|acha|swadisht|lajawab|अच्छा|अच्छी|स्वादिष्ट|बढ़िया)$/;
const NEGATIVE =
  /^(bad|worst|terrible|awful|horrible|disgusting|stale|tasteless|pathetic|disappointing|disappointed|gross|inedible|rotten|bekar|bekaar|ganda|kharab|बेकार|खराब|ख़राब|गंदा)$/;
const NEGATION = /^(not|never|isnt|wasnt|dont|didnt|nothing|no|nahi|nahin|नहीं)$/;

/** True when the words clearly disagree with the stars. Only ever used to ask, never to change. */
export function ratingMismatch(rating: number, raw: string): boolean {
  const words = cleanText(raw).toLowerCase().replace(/['’]/g, "").match(/[\p{L}\p{M}]+/gu) ?? [];
  let positive = 0;
  let negative = 0;
  words.forEach((word, i) => {
    const isPositive = POSITIVE.test(word);
    if (!isPositive && !NEGATIVE.test(word)) return;
    // "not tasty", "not very good", and Hindi order "accha nahi"
    const negated =
      words.slice(Math.max(0, i - 2), i).some((w) => NEGATION.test(w)) ||
      /^(nahi|nahin|नहीं)$/.test(words[i + 1] ?? "");
    if (isPositive !== negated) positive++;
    else negative++;
  });
  if (rating >= 4) return negative > 0 && positive === 0;
  if (rating <= 2) return positive > 0 && negative === 0;
  return false;
}
