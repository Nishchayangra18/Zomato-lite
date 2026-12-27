"use client";

export default function ErrorPage() {
  return (
    <main className="page narrow">
      <h1>This page didn’t load</h1>
      <p className="muted">Something went wrong on our side. Try again in a moment.</p>
      <button className="button" onClick={() => window.location.reload()}>Try again</button>
    </main>
  );
}
