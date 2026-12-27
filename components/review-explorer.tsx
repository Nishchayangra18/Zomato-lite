"use client";

import { useRef, useState } from "react";
import { TAGS } from "@/lib/quality";
import { countReviews, overallRating, ratingLabel } from "@/lib/rating";
import type { Review, Sort, Summary } from "@/lib/reviews";
import { track } from "@/lib/track";
import { Actions } from "./actions";
import { ReviewCard } from "./review-card";
import { Stars } from "./stars";

type Filters = { sort: Sort; rating: number | null; tag: string | null };
const DEFAULTS: Filters = { sort: "newest", rating: null, tag: null };
const SORT_LABELS: Record<Sort, string> = { newest: "Newest", highest: "Highest", lowest: "Lowest" };

type Props = {
  restaurantId: number;
  summary: Summary;
  first: { reviews: Review[]; hasMore: boolean };
  thanks: boolean;
};

export function ReviewExplorer({ restaurantId, summary, first, thanks }: Props) {
  const [filters, setFilters] = useState<Filters>(DEFAULTS);
  const [list, setList] = useState(first);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const retry = useRef<() => void>(() => {});
  const latestRequest = useRef(0);

  const { breakdown, tagCounts, latest, recentCount } = summary;
  const total = countReviews(breakdown);
  const rating = overallRating(breakdown);
  const isDefault = filters.sort === "newest" && !filters.rating && !filters.tag;
  const tags = TAGS.filter((tag) => tagCounts[tag]);

  async function load(next: Filters, after?: number) {
    retry.current = () => load(next, after);
    const request = ++latestRequest.current;
    setState("loading");
    const query = new URLSearchParams({ restaurant_id: String(restaurantId), sort: next.sort });
    if (next.rating) query.set("rating", String(next.rating));
    if (next.tag) query.set("tag", next.tag);
    if (after) query.set("after", String(after));
    // The plain list leaves out the review already shown as Latest.
    if (latest && next.sort === "newest" && !next.rating && !next.tag) query.set("exclude", String(latest.id));
    try {
      const response = await fetch(`/api/review?${query}`);
      if (!response.ok) throw new Error(String(response.status));
      const page: Props["first"] = await response.json();
      if (request !== latestRequest.current) return; // a newer choice replaced this one
      setList((old) => (after ? { ...page, reviews: [...old.reviews, ...page.reviews] } : page));
      setState("idle");
    } catch {
      if (request === latestRequest.current) setState("failed");
    }
  }

  function change(patch: Partial<Filters>) {
    const next = { ...filters, ...patch };
    setFilters(next);
    track(restaurantId, "controls_used");
    load(next);
  }

  const heading = [
    filters.rating && `${filters.rating}-star reviews`,
    filters.tag && (filters.rating ? `about ${filters.tag.toLowerCase()}` : `Reviews about ${filters.tag.toLowerCase()}`),
  ].filter(Boolean).join(" ") || (isDefault && latest ? "Earlier reviews" : "All reviews");

  return (
    <div className="columns">
      <section className="summary" aria-labelledby="rating-heading">
        <h2 id="rating-heading" className="visually-hidden">Rating</h2>
        <div className="overall">
          <span className="number">{rating === null ? "New" : rating.toFixed(1)}</span>
          <div>
            {rating !== null && <><Stars value={rating} large /><strong>{ratingLabel(rating)}</strong></>}
            <p className="muted">
              {total === 1 ? "1 review" : `${total} reviews`}
              {total > 0 && ` · ${recentCount} in last 30 days`}
            </p>
          </div>
        </div>
        {total > 0 && (
          <div className="bars" role="group" aria-label="Filter by star rating">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = breakdown[star - 1];
              return (
                <button
                  key={star}
                  className="bar"
                  aria-pressed={filters.rating === star}
                  disabled={count === 0}
                  onClick={() => change({ rating: filters.rating === star ? null : star })}
                >
                  <span>{star} star</span>
                  <span className="track"><span style={{ width: `${(count / total) * 100}%` }} /></span>
                  <span className="count">{count}<span className="visually-hidden">{count === 1 ? " review" : " reviews"}</span></span>
                </button>
              );
            })}
          </div>
        )}
        <Actions restaurantId={restaurantId} />
      </section>

      <div>
        {thanks && <p className="notice" role="status">Thanks, your review is published.</p>}

        {total === 0 ? (
          <p className="empty">No reviews yet. Be the first to write one.</p>
        ) : (
          <>
            {tags.length > 0 && (
              <div className="chips" role="group" aria-label="Filter by topic">
                {tags.map((tag) => (
                  <button
                    key={tag}
                    className="chip"
                    aria-pressed={filters.tag === tag}
                    onClick={() => change({ tag: filters.tag === tag ? null : tag })}
                  >
                    {tag} <span>{tagCounts[tag]}</span>
                  </button>
                ))}
              </div>
            )}

            {isDefault && latest && (
              <section className="latest" aria-labelledby="latest-heading">
                <h2 id="latest-heading">Latest review</h2>
                <ReviewCard review={latest} canReport />
              </section>
            )}

            <section aria-labelledby="list-heading" aria-busy={state === "loading"}>
              <div className="list-head">
                <h2 id="list-heading" aria-live="polite">{heading}</h2>
                <div className="sorts" role="group" aria-label="Sort reviews">
                  {(Object.keys(SORT_LABELS) as Sort[]).map((sort) => (
                    <button key={sort} aria-pressed={filters.sort === sort} onClick={() => change({ sort })}>
                      {SORT_LABELS[sort]}
                    </button>
                  ))}
                </div>
              </div>
              {(filters.rating || filters.tag) && (
                <button className="link" onClick={() => change({ rating: null, tag: null })}>Clear filters</button>
              )}
              <div className="list">
                {list.reviews.map((review) => <ReviewCard key={review.id} review={review} canReport />)}
              </div>
              {list.reviews.length === 0 && state === "idle" && (
                <p className="empty">{isDefault ? "No earlier reviews." : "No reviews match these filters."}</p>
              )}
              {state === "failed" ? (
                <p className="error" role="alert">
                  The reviews didn’t load. <button className="link" onClick={() => retry.current()}>Try again</button>
                </p>
              ) : (
                list.hasMore && (
                  <button
                    className="button secondary more"
                    disabled={state === "loading"}
                    onClick={() => load(filters, list.reviews.at(-1)!.id)}
                  >
                    {state === "loading" ? "Loading…" : "Show 10 more"}
                  </button>
                )
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
