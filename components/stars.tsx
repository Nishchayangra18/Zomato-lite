/** Shows the true value: 3.7 fills three stars and 70% of the fourth. */
export function Stars({ value, large }: { value: number; large?: boolean }) {
  return (
    <span className={large ? "stars large" : "stars"} role="img" aria-label={`${value} out of 5 stars`}>
      <span aria-hidden="true">★★★★★</span>
      <span aria-hidden="true" className="fill" style={{ width: `${(value / 5) * 100}%` }}>★★★★★</span>
    </span>
  );
}
