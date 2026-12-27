"use client";

import { useState } from "react";
import { formatDate } from "@/lib/format";
import type { Review } from "@/lib/reviews";
import { Stars } from "./stars";

const REASONS = [
  ["fake", "Looks fake"],
  ["spam", "Spam or advertising"],
  ["offensive", "Offensive or abusive"],
  ["off-topic", "Not about this restaurant"],
] as const;

export function ReviewCard({ review, canReport }: { review: Review; canReport: boolean }) {
  return (
    <article className="review">
      <div className="review-head">
        <span className="avatar" aria-hidden="true">G</span>
        <div>
          <strong>Guest reviewer</strong>
          <time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time>
        </div>
        <span className="score"><Stars value={review.rating} /> {review.rating}/5</span>
      </div>
      {review.text ? <p className="review-text">{review.text}</p> : <p className="muted">Star rating only</p>}
      {(review.tags.length > 0 || canReport) && (
        <div className="review-foot">
          {review.tags.map((tag) => <span className="tag" key={tag}>{tag}</span>)}
          {canReport && <Report reviewId={review.id} />}
        </div>
      )}
    </article>
  );
}

function Report({ reviewId }: { reviewId: number }) {
  const [state, setState] = useState<"closed" | "open" | "sending" | "sent">("closed");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get("reason");
    setState("sending");
    setError("");
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ review_id: reviewId, reason }),
      });
      if (response.ok) return setState("sent");
      setError((await response.json()).message);
    } catch {
      setError("Your report didn’t send. Check your connection and try again.");
    }
    setState("open");
  }

  if (state === "sent") return <span className="report-done" role="status">Reported. A moderator will check it.</span>;
  if (state === "closed")
    return <button className="link report" onClick={() => setState("open")}>Report</button>;
  return (
    <form className="report-form" onSubmit={submit}>
      <label>
        What’s wrong with this review?
        <select name="reason" autoFocus>
          {REASONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <button className="button small" disabled={state === "sending"}>Send report</button>
      <button className="link" type="button" onClick={() => setState("closed")}>Cancel</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
