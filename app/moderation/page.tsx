import type { Metadata } from "next";
import { formatDate } from "@/lib/format";
import { Stars } from "@/components/stars";
import { isModerator, moderationEnabled } from "@/lib/admin";
import { moderationQueue, type QueueItem } from "@/lib/reviews";
import { decide, login } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Moderation", robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ModerationPage({ searchParams }: Props) {
  if (!moderationEnabled())
    return (
      <main className="page narrow">
        <h1>Moderation is off</h1>
        <p className="muted">Set ADMIN_PASSWORD to at least 12 characters, then restart or redeploy.</p>
      </main>
    );
  if (!(await isModerator()))
    return (
      <main className="page narrow">
        <h1>Moderation</h1>
        <form action={login} className="field login">
          <label htmlFor="password">Moderator password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required />
          {(await searchParams).error && <p className="error" role="alert">That password isn’t right.</p>}
          <button className="button">Sign in</button>
        </form>
      </main>
    );

  const queue = await moderationQueue();
  const open = queue.filter((r) => Object.keys(r.reasons).length > 0);
  const hidden = queue.filter((r) => Object.keys(r.reasons).length === 0);
  return (
    <main className="page narrow">
      <h1>Moderation</h1>
      <h2>Reported reviews</h2>
      {open.length === 0 && <p className="empty">Nothing to check. Reported reviews appear here.</p>}
      <div className="list">{open.map((r) => <Item key={r.id} review={r} />)}</div>
      {hidden.length > 0 && <h2>Not shown to diners</h2>}
      <div className="list">{hidden.map((r) => <Item key={r.id} review={r} />)}</div>
    </main>
  );
}

function Item({ review }: { review: QueueItem }) {
  const shown = review.status === "published";
  return (
    <article className="review" aria-label={`Review ${review.id}`}>
      <div className="review-head">
        <div><strong>{review.restaurant}</strong><time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time></div>
        <span className="score"><Stars value={review.rating} /> {review.rating}/5</span>
      </div>
      <p className="review-text">{review.text || "Star rating only"}</p>
      <p className="muted">
        {{ published: "Shown to diners", flagged: "Hidden while you check", removed: "Removed" }[review.status]}
        {Object.entries(review.reasons).map(([reason, n]) => ` · ${reason} ×${n}`)}
      </p>
      <form action={decide} className="decisions">
        <input type="hidden" name="id" value={review.id} />
        <button className="button small secondary" name="status" value="published">{shown ? "Keep" : "Show again"}</button>
        {review.status !== "flagged" && <button className="button small secondary" name="status" value="flagged">Hide</button>}
        {review.status !== "removed" && <button className="button small secondary" name="status" value="removed">Remove</button>}
      </form>
    </article>
  );
}
