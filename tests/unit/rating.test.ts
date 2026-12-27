import { expect, test } from "vitest";
import { overallRating, ratingLabel } from "../../lib/rating";

test("matches the PRD audit: 57 reviews average 3.7", () => {
  expect(overallRating([10, 5, 6, 9, 27])).toBe(3.7);
});
test("shows no score below 5 reviews", () => {
  expect(overallRating([0, 0, 0, 0, 4])).toBeNull();
  expect(overallRating([0, 0, 0, 0, 5])).toBe(5);
  expect(ratingLabel(null)).toBe("New");
});
test("rounds halves up", () => {
  expect(overallRating([0, 0, 0, 11, 9])).toBe(4.5); // 4.45
  expect(overallRating([0, 0, 19, 1, 0])).toBe(3.1); // 3.05
});
test.each([[5, "Excellent"], [4.5, "Excellent"], [4.4, "Very Good"], [4, "Very Good"], [3.9, "Good"], [3, "Good"], [2.9, "Average"], [2, "Average"], [1.9, "Poor"]])(
  "%s is %s", (rating, label) => expect(ratingLabel(rating)).toBe(label),
);
