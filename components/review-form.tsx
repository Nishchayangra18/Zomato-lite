"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MAX_TAGS, MAX_TEXT, MIN_TEXT, TAGS, textLength, textProblem } from "@/lib/quality";
import { STAR_LABELS } from "@/lib/rating";
import { newId, track } from "@/lib/track";

export function ReviewForm({ restaurantId, showTags }: { restaurantId: number; showTags: boolean }) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [state, setState] = useState<"editing" | "confirming" | "sending">("editing");
  const [textError, setTextError] = useState("");
  const [formError, setFormError] = useState<{ message: string; canRetry: boolean } | null>(null);
  // Set before React re-renders, so a double click cannot send twice.
  const sending = useRef(false);
  // The same id is sent on every retry, so a review that did save is not added again.
  const submissionId = useRef("");
  const textBox = useRef<HTMLTextAreaElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (state === "confirming") confirmButton.current?.focus();
  }, [state]);

  async function send(confirmed: boolean) {
    if (sending.current || !rating) return;
    const issue = textProblem(text);
    setTextError(issue ?? "");
    setFormError(null);
    if (issue) return textBox.current?.focus();

    sending.current = true;
    submissionId.current ||= newId();
    setState("sending");
    try {
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          restaurant_id: restaurantId, rating, text, tags, confirmed, submission_id: submissionId.current,
        }),
      });
      if (response.ok) {
        track(restaurantId, "review_submitted");
        router.push(`/restaurant/${restaurantId}?posted=1`);
        return; // stay in "sending" until the page changes
      }
      const { code, message } = await response.json();
      if (code === "confirm_rating") setState("confirming");
      else {
        setState("editing");
        if (code === "text" || code === "duplicate") {
          setTextError(message);
          textBox.current?.focus();
        } else setFormError({ message, canRetry: false });
      }
    } catch {
      track(restaurantId, "review_failed");
      setState("editing");
      setFormError({ message: "Your review didn’t send. Everything you typed is still here.", canRetry: true });
    }
    sending.current = false;
  }

  const length = textLength(text);
  return (
    <form
      className="review-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        send(false);
      }}
    >
      <fieldset>
        <legend>Your rating</legend>
        <div className="star-input">
          {STAR_LABELS.map((label, i) => (
            <label key={label} className={i < rating ? "on" : ""}>
              <input
                type="radio"
                name="rating"
                value={i + 1}
                checked={rating === i + 1}
                onChange={() => {
                  setRating(i + 1);
                  if (state === "confirming") setState("editing");
                }}
              />
              <span aria-hidden="true">★</span>
              <span className="visually-hidden">{i + 1} {i === 0 ? "star" : "stars"}, {label}</span>
            </label>
          ))}
          <strong aria-hidden="true">{rating ? STAR_LABELS[rating - 1] : ""}</strong>
        </div>
      </fieldset>

      {showTags && (
        <fieldset>
          <legend>What is it about? <span className="muted">Optional, up to {MAX_TAGS}</span></legend>
          <div className="chips">
            {TAGS.map((tag) => {
              const on = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  className="chip"
                  aria-pressed={on}
                  disabled={!on && tags.length >= MAX_TAGS}
                  onClick={() => setTags(on ? tags.filter((t) => t !== tag) : [...tags, tag])}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="field">
        <label htmlFor="text">Your review <span className="muted">Optional</span></label>
        <textarea
          id="text"
          ref={textBox}
          rows={5}
          value={text}
          placeholder="How were the taste, portion and delivery?"
          aria-invalid={Boolean(textError)}
          aria-describedby="text-help text-error"
          onChange={(event) => {
            setText(event.target.value);
            setTextError("");
            if (state === "confirming") setState("editing");
          }}
        />
        <div className="field-help">
          <span id="text-help">If you write something, use at least {MIN_TEXT} characters.</span>
          <span className={length > MAX_TEXT ? "error" : ""}>{length}/{MAX_TEXT}</span>
        </div>
        <p id="text-error" className="error" role="alert">{textError}</p>
      </div>

      {formError && (
        <div className="error-box" role="alert">
          <p>{formError.message}</p>
          {formError.canRetry && <button type="button" className="link" onClick={() => send(false)}>Try again</button>}
        </div>
      )}

      {state === "confirming" ? (
        <div className="confirm" role="group" aria-labelledby="confirm-heading">
          <h2 id="confirm-heading">Did you mean this rating?</h2>
          <p>You chose {rating} out of 5 ({STAR_LABELS[rating - 1]}), but your words sound different.</p>
          <button ref={confirmButton} type="button" className="button" onClick={() => send(true)}>
            Yes, post with {rating} {rating === 1 ? "star" : "stars"}
          </button>
          <button type="button" className="button secondary" onClick={() => setState("editing")}>Change it</button>
        </div>
      ) : (
        <button className="button" disabled={!rating || state === "sending"}>
          {state === "sending" ? "Posting…" : "Submit review"}
        </button>
      )}
      <p className="muted small-print">
        Reviews are public and shown as “Guest reviewer”. We keep a scrambled ID for this browser to limit repeat
        reviews. A moderator may hide fake or abusive reviews, but never for being negative.
      </p>
    </form>
  );
}
