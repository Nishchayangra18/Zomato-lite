import { readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { Db, Row } from "./db";

// Sample data shaped like the PRD's page audit: 27, 9, 6, 5 and 10 reviews from 5 stars to 1.
const SAMPLES: Record<number, string[]> = {
  5: ["Burrito was fresh and the filling was generous", "Best paneer burrito in Sector 32, will order again", ""],
  4: ["Good taste, the salsa could be a bit spicier", "Solid portion for the price, packed neatly"],
  3: ["Decent food but the tortilla was slightly dry", "Okay for a quick dinner, nothing special"],
  2: ["Late delivery and the burrito arrived cold", "This is not good value for such a small portion"],
  1: ["Worst burrito I have had, it was stale", "Order was wrong and nobody picked up the phone"],
};
const SAMPLE_TAGS: Record<number, string[]> = {
  5: ["Taste"], 4: ["Taste", "Portion"], 3: ["Value"], 2: ["Delivery time"], 1: ["Taste", "Packaging"],
};

export async function localDb(): Promise<Db> {
  const pg = new PGlite();
  await pg.exec(await readFile(path.join(process.cwd(), "db", "schema.sql"), "utf8"));

  const addReviews = async (restaurant: number, stars: number[]) => {
    for (const [i, rating] of stars.entries()) {
      const texts = SAMPLES[rating];
      await pg.query(
        `INSERT INTO reviews (restaurant_id, rating, comment, tags, time_stamp)
         VALUES ($1, $2, $3, $4, now() - $5 * interval '1 day')`,
        [restaurant, rating, texts[i % texts.length], SAMPLE_TAGS[rating], i + 2],
      );
    }
  };
  const addRestaurant = async (name: string, cuisine: string, location: string) => {
    const { rows } = await pg.query<{ id: number }>(
      "INSERT INTO restaurants (name, cuisine, location) VALUES ($1, $2, $3) RETURNING id",
      [name, cuisine, location],
    );
    return rows[0].id;
  };

  // Mix the stars so the list does not read as five blocks.
  const pool = [27, 9, 6, 5, 10].flatMap((n, i) => Array<number>(n).fill(5 - i));
  const mixed = pool.map((_, i) => pool[(i * 23) % pool.length]);
  await addReviews(await addRestaurant("Ludhiana Burrito", "Indian", "Sector 32"), mixed);
  await addReviews(await addRestaurant("Chaat Corner", "Street food", "Sector 17"), [5, 4]);
  if (process.env.LOCAL_DB === "test")
    for (let i = 0; i < 40; i++) await addReviews(await addRestaurant(`Test Kitchen ${i}`, "Test", "Test"), [5, 5, 4, 2, 1, 1]);

  return {
    query: async <T,>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows,
    transaction: (statements) =>
      pg.transaction(async (tx) => {
        const results: Row[][] = [];
        for (const [text, params = []] of statements) results.push((await tx.query<Row>(text, params)).rows);
        return results;
      }),
  };
}
