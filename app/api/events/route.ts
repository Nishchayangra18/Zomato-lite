import { isUuid, problem, readJson } from "@/lib/http";
import { EVENT_TYPES, parseId, recordEvent, type EventType } from "@/lib/reviews";

export async function POST(request: Request) {
  const body = await readJson(request);
  const restaurantId = parseId(body?.restaurant_id);
  const type = body?.type as EventType;
  if (!restaurantId || !EVENT_TYPES.includes(type) || !isUuid(body?.session_id))
    return problem(400, "bad_request", "That event isn’t valid.");
  await recordEvent(restaurantId, type, body.session_id);
  return new Response(null, { status: 204 });
}
