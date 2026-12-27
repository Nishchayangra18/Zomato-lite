export function Hero({ name, cuisine, location }: { name: string; cuisine: string; location: string }) {
  return (
    <header className="hero">
      <div>
        <p className="badge">Zomato Lite</p>
        <h1>{name}</h1>
        <p>{cuisine} · {location}</p>
      </div>
      <svg viewBox="0 0 220 130" aria-hidden="true">
        <ellipse cx="110" cy="108" rx="98" ry="13" fill="#8e1428" />
        <ellipse cx="110" cy="101" rx="92" ry="13" fill="#fff" />
        <g transform="rotate(-14 110 75)">
          <rect x="38" y="48" width="144" height="50" rx="25" fill="#f0c98b" />
          <path d="M150 48h7a25 25 0 0 1 0 50h-7z" fill="#e2ad62" />
          <ellipse cx="158" cy="73" rx="17" ry="24" fill="#6fa345" />
          <circle cx="153" cy="63" r="6" fill="#e0533d" />
          <circle cx="164" cy="74" r="7" fill="#fff3d6" />
          <circle cx="154" cy="84" r="6" fill="#7a3f22" />
          <path d="M38 73a25 25 0 0 1 25-25h36v50H63a25 25 0 0 1-25-25z" fill="#f7f7f8" />
          <path d="M99 48l-7 8 7 8-7 9 7 8-7 8 7 9" fill="none" stroke="#d5d7dc" strokeWidth="2" />
          <g fill="#c98d45"><circle cx="118" cy="60" r="3" /><circle cx="131" cy="78" r="4" /><circle cx="114" cy="86" r="2.5" /></g>
        </g>
      </svg>
    </header>
  );
}
