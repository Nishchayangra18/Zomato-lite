import Link from "next/link";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="page narrow">
      <h1>We can’t find that page</h1>
      <p className="muted">The restaurant may have been removed, or the link may be wrong.</p>
      <Link className="button secondary" href="/">See all restaurants</Link>
    </main>
  );
}
