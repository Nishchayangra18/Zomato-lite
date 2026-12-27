import { describe, expect, test } from "vitest";
import { cleanText, ratingMismatch, textLength, textProblem } from "../../lib/quality";

const REAL = "Fresh wrap with plenty of filling";

describe("length", () => {
  test("empty text is allowed", () => expect(textProblem("")).toBeNull());
  test("only spaces is rejected", () => expect(textProblem("    \n ")).toMatch(/only has spaces/));
  test("19 characters is rejected, 20 is accepted", () => {
    expect(textProblem("Tasty wrap, big one")).toMatch(/at least 20/); // 19
    expect(textProblem("Tasty wrap, big ones")).toBeNull(); // 20
  });
  test("padding does not count", () => expect(textProblem("nice   " + " ".repeat(30) + "food")).toMatch(/at least 20/));
  test("500 is accepted, 501 is rejected", () => {
    const long = Array.from({ length: 80 }, (_, i) => `dish${String.fromCharCode(97 + (i % 26), 97 + (i >> 2))}`).join(" ");
    expect(textProblem(long.slice(0, 499) + "x")).toBeNull();
    expect(textProblem(long.slice(0, 500) + "x")).toMatch(/500 characters or fewer/);
  });
  test("an emoji counts once", () => expect(textLength("ok 😀")).toBe(4));
  test("characters Postgres rejects are dropped", () => expect(cleanText("a\u0000b\ud800")).toBe("ab\ufffd"));
});

describe("filler", () => {
  test.each([
    "jkjkj dffsf fefe hihi jkjkj",
    "aaaaaaaaaaaaaaaaaaaaaaaa",
    "asdfghjkl qwertyuiop zxcvbnm",
    "good good good good good good",
    "hahahahahahahahahahahaha",
    "!!!!!!!!!!!! ........... ????",
    "😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀",
    "dfkjgh sdkfjh wkrjth sdfkjh",
  ])("rejects %s", (text) => expect(textProblem(text)).toMatch(/random or repeated/));

  test.each([
    REAL,
    "Not tasty at all, very dry and cold",
    "Soooo good, loved the spicy chutney!!!",
    "Bahut accha khana tha, time pe aaya",
    "खाना बहुत स्वादिष्ट था और समय पर आया",
    "ਖਾਣਾ ਬਹੁਤ ਵਧੀਆ ਸੀ ਅਤੇ ਗਰਮ ਆਇਆ",
    "Properly packed, power cut delayed it",
    "BBQ wrap w/ extra mayo, 10/10 😋😋",
    "Very very very good food and very very quick",
  ])("accepts %s", (text) => expect(textProblem(text)).toBeNull());
});

describe("rating mismatch", () => {
  test.each([
    [5, "worst"], [5, "not tasty"], [4, "This is not very good"], [5, "khana accha nahi tha"], [1, "Amazing burrito, loved it"], [5, "बहुत खराब खाना"],
  ])("asks about %s stars with %s", (rating, text) => expect(ratingMismatch(rating, text)).toBe(true));
  test.each([
    [5, "Not bad at all"], [1, "worst burrito"], [3, "worst"], [5, "Best burrito, bad parking"], [5, ""], [2, "Late delivery"], [1, "Good food but terrible packaging"],
  ])("does not ask about %s stars with %s", (rating, text) => expect(ratingMismatch(rating, text)).toBe(false));
});
