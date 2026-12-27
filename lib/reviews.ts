import "server-only";
import { db, type Row } from "./db";
import type { Breakdown } from "./rating";

export const PAGE_SIZE = 10;
export const SORTS = ["newest", "highest", "lowest"] as const;
export type Sort = (typeof SORTS)[number];
export const REPORT_REASONS = ["fake", "spam", "offensive", "off-topic"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const EVENT_TYPES = [
  "restaurant_view",
  "controls_used",
  "order_intent",
  "review_form_view",
  "review_submitted",
  "review_failed",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export type Restaurant = { id: number; name: string; cuisine: string; location: string };
export type Review = { id: number; rating: number; text: string; tags: string[]; createdAt: string };
export type Summary = {
  breakdown: Breakdown;
  recentCount: number;
  tagCounts: Record<string, number>;
  latest: Review | null;
};

const REVIEW_COLUMNS = "r.id, r.rating, coalesce(r.comment, '') AS text, r.tags, r.time_stamp";
/** How two review texts are compared for an exact duplicate. */
const sameText = (sql: string) => `lower(regexp_replace(btrim(${sql}), '\\s+', ' ', 'g'))`;

function toReview(row: Row): Review {
  return {
    id: Number(row.id),
    rating: Number(row.rating),
    text: String(row.text).trim(),
    tags: row.tags as string[],
    createdAt: new Date(row.time_stamp as string).toISOString(),
  };
}

/** Accepts a positive 32-bit integer in text or number form; anything else is null. */
export function parseId(value: unknown): number | null {
  const text = String(value ?? "");
  if (!/^[1-9]\d{0,9}$/.test(text)) return null;
  const id = Number(text);
  return id <= 2147483647 ? id : null;
}

export async function listRestaurants(): Promise<Restaurant[]> {
  return (await db()).query<Restaurant>("SELECT id, name, cuisine, location FROM restaurants ORDER BY id LIMIT 50");
}

export async function getRestaurant(id: number): Promise<Restaurant | null> {
  const rows = await (await db()).query<Restaurant>(
    "SELECT id, name, cuisine, location FROM restaurants WHERE id = $1",
    [id],
  );
  return rows[0] ?? null;
}

export async function getSummary(restaurantId: number): Promise<Summary> {
  const [stars, tags, latest] = await (await db()).transaction([
    [
      `SELECT rating, count(*)::int AS n,
              (count(*) FILTER (WHERE time_stamp > now() - interval '30 days'))::int AS recent
         FROM reviews WHERE restaurant_id = $1 AND status = 'published' GROUP BY rating`,
      [restaurantId],
    ],
    [
      `SELECT tag, count(*)::int AS n FROM reviews, unnest(tags) AS tag
        WHERE restaurant_id = $1 AND status = 'published' GROUP BY tag`,
      [restaurantId],
    ],
    [
      `SELECT ${REVIEW_COLUMNS} FROM reviews r
        WHERE restaurant_id = $1 AND status = 'published' AND btrim(coalesce(comment, '')) <> ''
        ORDER BY time_stamp DESC, id DESC LIMIT 1`,
      [restaurantId],
    ],
  ]);
  const breakdown: Breakdown = [0, 0, 0, 0, 0];
  for (const row of stars) breakdown[Number(row.rating) - 1] = Number(row.n);
  return {
    breakdown,
    recentCount: stars.reduce((total, row) => total + Number(row.recent), 0),
    tagCounts: Object.fromEntries(tags.map((row) => [row.tag, Number(row.n)])),
    latest: latest[0] ? toReview(latest[0]) : null,
  };
}

export type ReviewQuery = {
  restaurantId: number;
  sort: Sort;
  rating?: number | null;
  tag?: string | null;
  /** Id of the last review already shown. */
  after?: number | null;
  /** Leaves out one review, used when it is already shown as Latest. */
  exclude?: number | null;
  limit?: number;
};

export async function listReviews(q: ReviewQuery): Promise<{ reviews: Review[]; hasMore: boolean }> {
  const limit = q.limit ?? PAGE_SIZE;
  const newer = "(r.time_stamp, r.id) < (c.time_stamp, c.id)";
  const afterCursor = {
    newest: newer,
    highest: `(r.rating < c.rating OR (r.rating = c.rating AND ${newer}))`,
    lowest: `(r.rating > c.rating OR (r.rating = c.rating AND ${newer}))`,
  }[q.sort];
  const order = { newest: "", highest: "r.rating DESC,", lowest: "r.rating ASC," }[q.sort];
  const rows = await (await db()).query(
    `SELECT ${REVIEW_COLUMNS} FROM reviews r
      WHERE r.restaurant_id = $1 AND r.status = 'published'
        AND ($2::int IS NULL OR r.rating = $2)
        AND ($3::text IS NULL OR $3 = ANY (r.tags))
        AND ($4::int IS NULL OR r.id <> $4)
        AND ($5::int IS NULL OR EXISTS (SELECT 1 FROM reviews c WHERE c.id = $5 AND ${afterCursor}))
      ORDER BY ${order} r.time_stamp DESC, r.id DESC LIMIT $6`,
    [q.restaurantId, q.rating ?? null, q.tag ?? null, q.exclude ?? null, q.after ?? null, limit + 1],
  );
  return { reviews: rows.slice(0, limit).map(toReview), hasMore: rows.length > limit };
}

export type NewReview = {
  restaurantId: number;
  rating: number;
  text: string;
  tags: string[];
  deviceHash: string;
  submissionId: string;
};
export type CreateResult = { ok: true; id: number } | { ok: false; reason: "rate_limited" | "duplicate" };

export async function createReview(r: NewReview): Promise<CreateResult> {
  const [, [row]] = await (await db()).transaction([
    // One submission at a time per restaurant, so parallel requests cannot pass the checks together.
    ["SELECT pg_advisory_xact_lock(hashtext('review:' || $1::text))", [r.restaurantId]],
    [
      `WITH recent AS (
         SELECT 1 FROM reviews WHERE restaurant_id = $1 AND device_hash = $5
            AND time_stamp > now() - interval '24 hours'
       ), same_text AS (
         SELECT 1 FROM reviews WHERE restaurant_id = $1 AND status <> 'removed' AND $3::text <> ''
            AND ${sameText("comment")} = ${sameText("$3::text")}
       ), added AS (
         INSERT INTO reviews (restaurant_id, rating, comment, tags, device_hash, submission_id, time_stamp)
         SELECT $1, $2, nullif($3::text, ''), $4::text[], $5, $6::uuid, clock_timestamp()
          WHERE NOT EXISTS (SELECT 1 FROM recent) AND NOT EXISTS (SELECT 1 FROM same_text)
         ON CONFLICT (submission_id) DO NOTHING
         RETURNING id
       )
       SELECT (SELECT id FROM added) AS added,
              (SELECT id FROM reviews WHERE submission_id = $6::uuid AND device_hash = $5) AS existing,
              EXISTS (SELECT 1 FROM recent) AS recent`,
      [r.restaurantId, r.rating, r.text, r.tags, r.deviceHash, r.submissionId],
    ],
  ]);
  const id = row.added ?? row.existing;
  if (id) return { ok: true, id: Number(id) };
  return { ok: false, reason: row.recent ? "rate_limited" : "duplicate" };
}

/** False when the review does not exist or is not public. Reporting never hides a review by itself. */
export async function reportReview(reviewId: number, reason: ReportReason, deviceHash: string): Promise<boolean> {
  const [, found] = await (await db()).transaction([
    [
      `INSERT INTO review_reports (review_id, reason, device_hash)
       SELECT id, $2, $3 FROM reviews WHERE id = $1 AND status = 'published'
       ON CONFLICT (review_id, device_hash) DO NOTHING`,
      [reviewId, reason, deviceHash],
    ],
    ["SELECT 1 FROM reviews WHERE id = $1 AND status = 'published'", [reviewId]],
  ]);
  return found.length > 0;
}

export async function recordEvent(restaurantId: number, type: EventType, sessionId: string): Promise<void> {
  await (await db()).query(
    `INSERT INTO events (restaurant_id, type, session_id)
     SELECT id, $2, $3::uuid FROM restaurants WHERE id = $1
     ON CONFLICT (restaurant_id, type, session_id) DO NOTHING`,
    [restaurantId, type, sessionId],
  );
}

export type QueueItem = Review & {
  status: "published" | "flagged" | "removed";
  restaurant: string;
  reasons: Record<string, number>;
};

/** Reviews with open reports, then those a moderator has hidden or removed. */
export async function moderationQueue(): Promise<QueueItem[]> {
  const rows = await (await db()).query(
    `SELECT ${REVIEW_COLUMNS}, r.status, s.name AS restaurant, p.reasons
       FROM reviews r JOIN restaurants s ON s.id = r.restaurant_id
       LEFT JOIN LATERAL (
         SELECT array_agg(reason) AS reasons, min(created_at) AS first
           FROM review_reports WHERE review_id = r.id AND resolved_at IS NULL
       ) p ON true
      WHERE p.reasons IS NOT NULL OR r.status <> 'published'
      ORDER BY (p.reasons IS NULL), p.first, r.time_stamp DESC LIMIT 100`,
  );
  return rows.map((row) => {
    const reasons: Record<string, number> = {};
    for (const reason of (row.reasons as string[] | null) ?? []) reasons[reason] = (reasons[reason] ?? 0) + 1;
    return { ...toReview(row), status: row.status as QueueItem["status"], restaurant: String(row.restaurant), reasons };
  });
}

/** Sets the status and closes the open reports, since a person has now looked at them. */
export async function moderate(reviewId: number, status: QueueItem["status"]): Promise<void> {
  await (await db()).transaction([
    ["UPDATE reviews SET status = $2 WHERE id = $1", [reviewId, status]],
    ["UPDATE review_reports SET resolved_at = now() WHERE review_id = $1 AND resolved_at IS NULL", [reviewId]],
  ]);
}
