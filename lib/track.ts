import type { EventType } from "./reviews";

let memoryId: string | undefined;

export function newId(): string {
  // randomUUID needs a secure page; getRandomValues also works on http during local phone testing.
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function sessionId(): string {
  try {
    const saved = sessionStorage.getItem("session") ?? newId();
    sessionStorage.setItem("session", saved);
    return saved;
  } catch {
    return (memoryId ??= newId()); // storage blocked
  }
}

/** Records an event. The database keeps one per session, so repeats are harmless. */
export async function track(restaurantId: number, type: EventType): Promise<boolean> {
  try {
    const response = await fetch("/api/events", {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ restaurant_id: restaurantId, type, session_id: sessionId() }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
