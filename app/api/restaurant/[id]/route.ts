import { problem } from "@/lib/http";
import { countReviews, overallRating, ratingLabel } from "@/lib/rating";
import { getRestaurant, getSummary, parseId } from "@/lib/reviews";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  const restaurant = id && (await getRestaurant(id));
  if (!restaurant) return problem(404, "not_found", "We can’t find that restaurant.");
  const summary = await getSummary(restaurant.id);
  const rating = overallRating(summary.breakdown);
  return Response.json({
    ...restaurant,
    rating,
    label: ratingLabel(rating),
    reviewCount: countReviews(summary.breakdown),
    ...summary,
  });
}
