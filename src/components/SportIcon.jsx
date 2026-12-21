// Simple line icons per sport, drawn on a 24px grid.
const P = {
  run: <><circle cx="15" cy="4.5" r="2" /><path d="M8 21l3-6 3 2v5M6 11l3-3 4 1 2 4 3 1M11 15l-1-4" /></>,
  ride: <><circle cx="6" cy="16" r="4" /><circle cx="18" cy="16" r="4" /><path d="M6 16l4-7h5l3 7M10 9l2 7h-2M13 6h3" /></>,
  swim: <><path d="M2 17c2 0 2-1.5 4-1.5S8 17 10 17s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5M2 21c2 0 2-1.5 4-1.5S8 21 10 21s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5" /><circle cx="16" cy="7" r="2" /><path d="M5 13l5-5 3 3 3 2" /></>,
  strength: <path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12" />,
  walk: <><circle cx="13" cy="4.5" r="2" /><path d="M9 21l2-6 2 2v4M8 12l3-4 3 1 1 4M11 15l0-6" /></>,
  other: <><circle cx="12" cy="12" r="3.5" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /></>,
};

export default function SportIcon({ sport, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[sport] || P.other}
    </svg>
  );
}
