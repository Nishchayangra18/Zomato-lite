import Link from "next/link";
import { listRestaurants } from "@/lib/reviews";

export const dynamic = "force-dynamic";

export default async function Home() {
  const restaurants = await listRestaurants();
  return (
    <main className="page narrow">
      <p className="badge">Zomato Lite</p>
      <h1>Restaurants</h1>
      {restaurants.length === 0 && <p className="muted">No restaurants have been added yet.</p>}
      <ul className="restaurants">
        {restaurants.map((r) => (
          <li key={r.id}>
            <Link href={`/restaurant/${r.id}`}>
              <strong>{r.name}</strong>
              <span className="muted">{r.cuisine} · {r.location}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
