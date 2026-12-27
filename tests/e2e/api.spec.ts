import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

// Every test uses its own seeded restaurant, so tests can run side by side.
// Each starts with 6 reviews: 5, 5, 4, 2, 1, 1 (average 3.0).
const kitchen = (n: number) => 27 + n;
const text = () => `Fresh wrap with plenty of filling ${randomUUID().slice(0, 8)}`;

const post = (request: APIRequestContext, restaurant: number, body: object = {}) =>
  request.post("/api/review", {
    data: { restaurant_id: restaurant, rating: 5, text: text(), tags: [], submission_id: randomUUID(), ...body },
  });
const summary = async (request: APIRequestContext, id: number) => (await request.get(`/api/restaurant/${id}`)).json();

test("a new review updates count, average, breakdown and latest", async ({ request }) => {
  const words = text();
  expect((await post(request, kitchen(0), { text: words, tags: ["Taste"] })).status()).toBe(201);
  const after = await summary(request, kitchen(0));
  expect(after).toMatchObject({ reviewCount: 7, rating: 3.3, breakdown: [2, 1, 0, 1, 3] });
  expect(after.latest).toMatchObject({ text: words, tags: ["Taste"] });
});

test("bad input is rejected", async ({ request }) => {
  const id = kitchen(1);
  for (const body of [
    { rating: 0 }, { rating: 6 }, { rating: 4.5 }, { rating: "5" }, { text: "too short" }, { text: "      " },
    { text: "Good food here. ".repeat(40) }, { text: "asdfghjkl qwertyuiop zxcvbnm" },
    { tags: ["Taste", "Portion", "Value", "Packaging"] }, { tags: ["Nope"] }, { tags: ["Taste", "Taste"] },
  ])
    expect((await post(request, id, body)).status(), JSON.stringify(body)).toBe(422);
  expect((await post(request, id, { submission_id: "x" })).status()).toBe(400);
  expect((await request.post("/api/review", { data: "[]" })).status()).toBe(400);
  expect((await post(request, 999999)).status()).toBe(404);
  expect((await summary(request, id)).reviewCount).toBe(6);
});

test("parallel copies of one submission create one review", async ({ request }) => {
  await request.post("/api/reports", { data: { review_id: 1, reason: "spam" } }); // sets the device cookie
  const body = { submission_id: randomUUID(), text: text() };
  const responses = await Promise.all(Array.from({ length: 5 }, () => post(request, kitchen(2), body)));
  expect(responses.map((r) => r.status())).toEqual([201, 201, 201, 201, 201]);
  expect(new Set(await Promise.all(responses.map(async (r) => (await r.json()).id))).size).toBe(1);
  expect((await summary(request, kitchen(2))).reviewCount).toBe(7);
});

test("one review per device per restaurant per day, even in parallel", async ({ request }) => {
  await request.post("/api/reports", { data: { review_id: 1, reason: "spam" } });
  const statuses = (await Promise.all([1, 2, 3, 4].map(() => post(request, kitchen(3))))).map((r) => r.status());
  expect(statuses.sort()).toEqual([201, 429, 429, 429]);
  expect((await post(request, kitchen(4))).status()).toBe(201); // another restaurant is fine
});

test("exact duplicate text is rejected, ignoring case and spacing", async ({ request, playwright, baseURL }) => {
  const words = text();
  expect((await post(request, kitchen(5), { text: words })).status()).toBe(201);
  const other = await playwright.request.newContext({ baseURL });
  const response = await post(other, kitchen(5), { text: `  ${words.toUpperCase().replace(" ", "   ")} ` });
  expect(response.status()).toBe(422);
  expect((await response.json()).code).toBe("duplicate");
  await other.dispose();
});

test("star and text mismatch asks first, then keeps the chosen rating", async ({ request }) => {
  const body = { rating: 5, text: "Worst burrito in the whole city" };
  const first = await post(request, kitchen(6), body);
  expect([first.status(), (await first.json()).code]).toEqual([409, "confirm_rating"]);
  expect((await post(request, kitchen(6), { ...body, confirmed: true })).status()).toBe(201);
  expect((await summary(request, kitchen(6))).breakdown[4]).toBe(3);
});

test("paging covers every review once in each order", async ({ request }) => {
  for (const sort of ["newest", "highest", "lowest"]) {
    const seen: { id: number; rating: number; createdAt: string }[] = [];
    for (let after = ""; ; ) {
      const page = await (await request.get(`/api/review?restaurant_id=1&sort=${sort}${after}`)).json();
      seen.push(...page.reviews);
      if (!page.hasMore) break;
      expect(page.reviews).toHaveLength(10);
      after = `&after=${seen.at(-1)!.id}`;
    }
    expect(new Set(seen.map((r) => r.id)).size).toBe(57);
    const ratings = seen.map((r) => r.rating);
    if (sort === "highest") expect(ratings).toEqual([...ratings].sort((a, b) => b - a));
    if (sort === "lowest") expect(ratings).toEqual([...ratings].sort((a, b) => a - b));
    if (sort === "newest") expect(seen.map((r) => r.createdAt)).toEqual(seen.map((r) => r.createdAt).sort().reverse());
  }
});

test("filters by stars and topic", async ({ request }) => {
  const two = await (await request.get("/api/review?restaurant_id=1&rating=2")).json();
  expect(two.reviews.map((r: { rating: number }) => r.rating)).toEqual([2, 2, 2, 2, 2]);
  const both = await (await request.get("/api/review?restaurant_id=1&rating=4&tag=Portion")).json();
  expect(both.reviews).toHaveLength(9);
  expect((await request.get("/api/review?restaurant_id=1&sort=random")).status()).toBe(400);
  expect((await request.get("/api/review?restaurant_id=1&tag=Nope")).status()).toBe(400);
});

test("a report never hides a review by itself", async ({ request }) => {
  const { id } = await (await post(request, kitchen(7))).json();
  for (let i = 0; i < 2; i++)
    expect((await request.post("/api/reports", { data: { review_id: id, reason: "fake" } })).status()).toBe(201);
  expect((await summary(request, kitchen(7))).latest.id).toBe(id);
  expect((await request.post("/api/reports", { data: { review_id: 999999, reason: "fake" } })).status()).toBe(404);
  expect((await request.post("/api/reports", { data: { review_id: id, reason: "dislike" } })).status()).toBe(400);
});

test("events accept only known types", async ({ request }) => {
  const event = { restaurant_id: kitchen(8), type: "order_intent", session_id: randomUUID() };
  expect((await request.post("/api/events", { data: event })).status()).toBe(204);
  expect((await request.post("/api/events", { data: event })).status()).toBe(204);
  expect((await request.post("/api/events", { data: { ...event, type: "other" } })).status()).toBe(400);
});

test("unknown restaurants are not found", async ({ request }) => {
  for (const id of ["999999", "abc", "0", "99999999999"]) {
    expect((await request.get(`/api/restaurant/${id}`)).status()).toBe(404);
    expect((await request.get(`/restaurant/${id}`)).status()).toBe(404);
    expect((await request.get(`/review/${id}`)).status()).toBe(404);
  }
});
