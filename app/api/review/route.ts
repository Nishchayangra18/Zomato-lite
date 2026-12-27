import { deviceHash, isUuid, problem, readJson } from "@/lib/http";
import { cleanText, MAX_TAGS, ratingMismatch, TAGS, textProblem } from "@/lib/quality";
import { createReview, getRestaurant, listReviews, parseId, SORTS, type Sort } from "@/lib/reviews";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const restaurantId = parseId(q.get("restaurant_id"));
  const sort = (q.get("sort") ?? "newest") as Sort;
  const rating = q.get("rating");
  const tag = q.get("tag");
  const after = q.get("after");
  const exclude = q.get("exclude");
  if (
    !restaurantId ||
    !SORTS.includes(sort) ||
    (rating !== null && !/^[1-5]$/.test(rating)) ||
    (tag !== null && !(TAGS as readonly string[]).includes(tag)) ||
    (after !== null && !parseId(after)) ||
    (exclude !== null && !parseId(exclude))
  )
    return problem(400, "bad_request", "That filter isn’t valid.");
  return Response.json(
    await listReviews({
      restaurantId,
      sort,
      rating: rating ? Number(rating) : null,
      tag,
      after: parseId(after),
      exclude: parseId(exclude),
    }),
  );
}

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return problem(400, "bad_request", "We couldn’t read that review.");
  const { rating, text = "", tags = [], submission_id: submissionId, confirmed } = body;

  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5)
    return problem(422, "rating", "Choose a rating from 1 to 5 stars.");
  if (typeof text !== "string") return problem(400, "bad_request", "We couldn’t read that review.");
  if (
    !Array.isArray(tags) ||
    tags.length > MAX_TAGS ||
    new Set(tags).size !== tags.length ||
    !tags.every((t) => (TAGS as readonly unknown[]).includes(t))
  )
    return problem(422, "tags", `Pick up to ${MAX_TAGS} topics from the list.`);
  if (!isUuid(submissionId)) return problem(400, "bad_request", "We couldn’t read that review.");
  const textIssue = textProblem(text);
  if (textIssue) return problem(422, "text", textIssue);

  const id = parseId(body.restaurant_id);
  const restaurant = id && (await getRestaurant(id));
  if (!restaurant) return problem(404, "not_found", "We can’t find that restaurant.");
  if (confirmed !== true && ratingMismatch(rating, text))
    return problem(409, "confirm_rating", "Did you mean this rating?");

  const result = await createReview({
    restaurantId: restaurant.id,
    rating,
    text: cleanText(text),
    tags: tags as string[],
    deviceHash: await deviceHash(),
    submissionId,
  });
  if (result.ok) return Response.json({ id: result.id }, { status: 201 });
  return result.reason === "rate_limited"
    ? problem(429, "rate_limited", "You’ve already reviewed this restaurant today. You can review it again in 24 hours.")
    : problem(422, "duplicate", "Someone has already posted this exact text. Describe your own order.");
}
