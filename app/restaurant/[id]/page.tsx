import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Actions, TrackView } from "@/components/actions";
import { Hero } from "@/components/hero";
import { ReviewCard } from "@/components/review-card";
import { ReviewExplorer } from "@/components/review-explorer";
import { Stars } from "@/components/stars";
import { countReviews, overallRating, ratingLabel } from "@/lib/rating";
import { getRestaurant, getSummary, listReviews, parseId, type Restaurant } from "@/lib/reviews";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const load = cache(async (rawId: string) => {
  const id = parseId(rawId);
  return id ? getRestaurant(id) : null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const restaurant = await load((await params).id);
  return { title: restaurant ? `${restaurant.name} reviews` : "Restaurant not found" };
}

export default async function RestaurantPage({ params, searchParams }: Props) {
  const restaurant = await load((await params).id);
  if (!restaurant) notFound();
  if (process.env.TRUSTED_REVIEWS === "off") return <OriginalPage restaurant={restaurant} />;

  const summary = await getSummary(restaurant.id);
  const first = await listReviews({ restaurantId: restaurant.id, sort: "newest", exclude: summary.latest?.id });
  return (
    <main className="page">
      <TrackView restaurantId={restaurant.id} type="restaurant_view" />
      <Hero {...restaurant} />
      <ReviewExplorer
        restaurantId={restaurant.id}
        summary={summary}
        first={first}
        thanks={(await searchParams).posted === "1"}
      />
    </main>
  );
}

/** The page before the trust features, shown when TRUSTED_REVIEWS is "off". */
async function OriginalPage({ restaurant }: { restaurant: Restaurant }) {
  const { breakdown, latest } = await getSummary(restaurant.id);
  const { reviews } = await listReviews({
    restaurantId: restaurant.id, sort: "newest", exclude: latest?.id, limit: 500,
  });
  const rating = overallRating(breakdown);
  return (
    <main className="page narrow">
      <TrackView restaurantId={restaurant.id} type="restaurant_view" />
      <Hero {...restaurant} />
      <div className="overall">
        <span className="number">{rating === null ? "New" : rating.toFixed(1)}</span>
        <div>
          {rating !== null && <><Stars value={rating} large /><strong>{ratingLabel(rating)}</strong></>}
          <p className="muted">based on {countReviews(breakdown)} reviews</p>
        </div>
      </div>
      {latest && (
        <section className="latest"><h2>Latest review</h2><ReviewCard review={latest} canReport={false} /></section>
      )}
      <h2>Earlier reviews</h2>
      <div className="list">{reviews.map((r) => <ReviewCard key={r.id} review={r} canReport={false} />)}</div>
      <Actions restaurantId={restaurant.id} />
    </main>
  );
}
