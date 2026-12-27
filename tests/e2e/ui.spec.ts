import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const kitchen = (n: number) => (test.info().project.name === "mobile" ? 3 : 15) + n;
const text = () => `Fresh wrap with plenty of filling ${randomUUID().slice(0, 8)}`;
const submit = (page: Page) => page.getByRole("button", { name: "Submit review" });
const star = (page: Page, n: number) => page.getByRole("radio", { name: new RegExp(`^${n} star`) });

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

test("summary, filters, sorting and paging", async ({ page }) => {
  await page.goto("/restaurant/1");
  await expect(page.getByText("3.7", { exact: true })).toBeVisible();
  await expect(page.getByText(/57 reviews/)).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(11); // latest + 10
  await page.getByRole("button", { name: "Show 10 more" }).click();
  await expect(page.getByRole("article")).toHaveCount(21);

  await page.getByRole("button", { name: "2 star 5 reviews" }).click();
  await expect(page.getByRole("heading", { name: "2-star reviews" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(5);
  await page.getByRole("button", { name: /^Delivery time/ }).click();
  await expect(page.getByRole("heading", { name: "2-star reviews about delivery time" })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("button", { name: "Lowest" }).click();
  await expect(page.getByRole("article").first()).toContainText("1/5");
  await expectAccessible(page);
});

test("a filter that fails to load can be retried", async ({ page }) => {
  await page.goto("/restaurant/1");
  await page.route("**/api/review?*", (route) => route.abort(), { times: 1 });
  await page.getByRole("button", { name: "Highest" }).click();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("article")).toHaveCount(10);
  await expect(page.getByRole("article").first()).toContainText("5/5");
});

test("order now records intent", async ({ page }) => {
  await page.goto(`/restaurant/${kitchen(0)}`);
  const event = page.waitForResponse((r) => r.url().endsWith("/api/events") && r.request().postData()!.includes("order_intent"));
  await page.getByRole("button", { name: "Order now" }).click();
  expect((await event).status()).toBe(204);
  await expect(page.getByText(/noted your interest/)).toBeVisible();
});

test("fewer than 5 reviews shows New", async ({ page }) => {
  await page.goto("/restaurant/2");
  await expect(page.getByText("New", { exact: true })).toBeVisible();
});

test("double-clicking submit posts one review, shown as latest", async ({ page }) => {
  await page.goto(`/review/${kitchen(1)}`);
  await expect(submit(page)).toBeDisabled();
  await star(page, 4).check();
  await page.getByRole("button", { name: "Taste" }).click();
  const words = text();
  await page.getByLabel(/Your review/).fill(words);
  await submit(page).dblclick();
  await expect(page.getByText("Thanks, your review is published.")).toBeVisible();
  await expect(page.getByText(/7 reviews/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Latest review" })).toContainText(words);
});

test("the form works by keyboard and explains problems", async ({ page }) => {
  await page.goto(`/review/${kitchen(2)}`);
  await star(page, 1).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(star(page, 3)).toBeChecked();
  await page.getByLabel(/Your review/).fill("too short");
  await submit(page).click();
  await expect(page.getByText(/Write at least 20 characters/)).toBeVisible();
  await expect(page.getByLabel(/Your review/)).toBeFocused();
  await expectAccessible(page);
});

test("a failed send keeps the text and can be retried", async ({ page }) => {
  await page.goto(`/review/${kitchen(3)}`);
  await star(page, 5).check();
  const words = text();
  await page.getByLabel(/Your review/).fill(words);
  await page.route("**/api/review", (route) => route.abort(), { times: 1 });
  await submit(page).click();
  await expect(page.getByText(/didn’t send/)).toBeVisible();
  await expect(page.getByLabel(/Your review/)).toHaveValue(words);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Thanks, your review is published.")).toBeVisible();
});

test("a mismatch asks before posting", async ({ page }) => {
  await page.goto(`/review/${kitchen(4)}`);
  await star(page, 5).check();
  await page.getByLabel(/Your review/).fill("Worst burrito in the whole city");
  await submit(page).click();
  await expect(page.getByRole("heading", { name: "Did you mean this rating?" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Yes, post with 5 stars" }).click();
  await expect(page.getByText("Thanks, your review is published.")).toBeVisible();
});

test("HTML stays text; emoji and Hindi survive", async ({ page }) => {
  await page.goto(`/review/${kitchen(5)}`);
  await star(page, 5).check();
  const words = `<img src=x onerror="window.hacked=1"> खाना स्वादिष्ट था 😋 & fresh`;
  await page.getByLabel(/Your review/).fill(words);
  await submit(page).click();
  await expect(page.getByRole("region", { name: "Latest review" })).toContainText(words);
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
});

test("report, then a moderator removes the review", async ({ page }) => {
  const id = kitchen(6);
  await page.goto(`/restaurant/${id}`);
  const latest = page.getByRole("region", { name: "Latest review" });
  await latest.getByRole("button", { name: "Report" }).click();
  await latest.getByLabel(/What’s wrong/).selectOption("fake");
  await latest.getByRole("button", { name: "Send report" }).click();
  await expect(latest.getByText(/A moderator will check it/)).toBeVisible();

  await page.goto("/moderation");
  await page.getByLabel("Moderator password").fill("wrong password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That password isn’t right.")).toBeVisible();
  await page.getByLabel("Moderator password").fill("local-test-only-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  const item = page.getByRole("article").filter({ hasText: `Test Kitchen ${id - 3}` }).filter({ hasText: "fake ×1" });
  await expect(item).toHaveCount(1);
  await expectAccessible(page);
  await item.getByRole("button", { name: "Remove" }).click();
  await expect(item).toHaveCount(0);

  await page.goto(`/restaurant/${id}`);
  await expect(page.getByText(/5 reviews/)).toBeVisible(); // was 6
  await expect(page.getByRole("button", { name: "5 star 1 review" })).toBeVisible();
});

test("unknown restaurant shows a not-found page", async ({ page }) => {
  await page.goto("/restaurant/999999");
  await expect(page.getByRole("heading", { name: "We can’t find that page" })).toBeVisible();
});

test("nothing overflows sideways", async ({ page }) => {
  for (const path of ["/", "/restaurant/1", "/review/1", "/moderation"]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBe(0);
  }
});
