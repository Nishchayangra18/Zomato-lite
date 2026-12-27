export const STAR_LABELS = ["Poor", "Average", "Good", "Very Good", "Excellent"] as const;

/** Below this many published reviews the page shows "New" instead of a score. */
export const MIN_REVIEWS_FOR_SCORE = 5;

/** Review counts by star, index 0 = 1 star … index 4 = 5 stars. */
export type Breakdown = [number, number, number, number, number];

export function countReviews(breakdown: Breakdown): number {
  return breakdown.reduce((a, b) => a + b, 0);
}

/** Mean of all published ratings, to one decimal. Null when there are too few reviews. */
export function overallRating(breakdown: Breakdown): number | null {
  const count = countReviews(breakdown);
  if (count < MIN_REVIEWS_FOR_SCORE) return null;
  const sum = breakdown.reduce((total, n, i) => total + n * (i + 1), 0);
  return Math.round((sum * 10) / count) / 10;
}

export function ratingLabel(rating: number | null): string {
  if (rating === null) return "New";
  if (rating >= 4.5) return "Excellent";
  if (rating >= 4) return "Very Good";
  if (rating >= 3) return "Good";
  if (rating >= 2) return "Average";
  return "Poor";
}
