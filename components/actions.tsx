"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { EventType } from "@/lib/reviews";
import { track } from "@/lib/track";

/** Order now, with Write a review below it. Stays in reach at the bottom of a phone screen. */
export function Actions({ restaurantId }: { restaurantId: number }) {
  const [state, setState] = useState<"idle" | "sending" | "saved" | "failed">("idle");
  async function order() {
    setState("sending");
    setState((await track(restaurantId, "order_intent")) ? "saved" : "failed");
  }
  return (
    <div className="actions">
      <p role="status" className={state === "failed" ? "error" : "order-note"}>
        {state === "saved" && "Thanks, we’ve noted your interest. Ordering isn’t open here yet."}
        {state === "failed" && "That didn’t go through. Try again."}
      </p>
      <button className="button" onClick={order} disabled={state === "sending"}>Order now</button>
      <Link className="button secondary" href={`/review/${restaurantId}`}>Write a review</Link>
    </div>
  );
}

export function TrackView({ restaurantId, type }: { restaurantId: number; type: EventType }) {
  useEffect(() => void track(restaurantId, type), [restaurantId, type]);
  return null;
}
