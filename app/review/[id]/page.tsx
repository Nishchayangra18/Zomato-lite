import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TrackView } from "@/components/actions";
import { ReviewForm } from "@/components/review-form";
import { getRestaurant, parseId } from "@/lib/reviews";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Write a review" };

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  const restaurant = id && (await getRestaurant(id));
  if (!restaurant) notFound();
  return (
    <main className="page narrow">
      <TrackView restaurantId={restaurant.id} type="review_form_view" />
      <Link className="link" href={`/restaurant/${restaurant.id}`}>Back to {restaurant.name}</Link>
      <h1>Review {restaurant.name}</h1>
      <p className="muted">{restaurant.cuisine} · {restaurant.location}</p>
      <ReviewForm restaurantId={restaurant.id} showTags={process.env.TRUSTED_REVIEWS !== "off"} />
    </main>
  );
}
