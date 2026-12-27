import { deviceHash, problem, readJson } from "@/lib/http";
import { parseId, REPORT_REASONS, reportReview, type ReportReason } from "@/lib/reviews";

export async function POST(request: Request) {
  const body = await readJson(request);
  const reviewId = parseId(body?.review_id);
  const reason = body?.reason as ReportReason;
  if (!reviewId || !REPORT_REASONS.includes(reason)) return problem(400, "bad_request", "Choose a reason for the report.");
  const found = await reportReview(reviewId, reason, await deviceHash());
  return found
    ? Response.json({ ok: true }, { status: 201 })
    : problem(404, "not_found", "That review is no longer on the page.");
}
