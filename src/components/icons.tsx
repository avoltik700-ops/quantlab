const P: Record<string, string> = {
  dashboard: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z",
  academy: "M2 8l10-5 10 5-10 5zM6 10v5c3 3 9 3 12 0v-5M22 8v6",
  roadmap: "M4 20V5l6-2 6 3 5-2v15l-5 2-6-3-6 2zM10 3v15M16 6v15",
  market: "M3 20h18M6 16V9M10 16V5M14 16v-5M18 16V7",
  library: "M4 4h4v16H4zM10 4h4v16h-4zM16 5l3.5-1 3 15-3.5 1z",
  builder: "M4 6h6v4H4zM14 14h6v4h-6zM7 10v6h7M14 6h6v4h-6",
  backtest: "M3 3v18h18M7 15l4-5 3 3 6-7",
  validation: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5",
  paper: "M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M12 8a4 4 0 100 8 4 4 0 000-8",
  notebook: "M5 3h12a2 2 0 012 2v16H7a2 2 0 01-2-2zM9 7h6M9 11h6M5 19a2 2 0 012-2h12",
  risk: "M12 3L2 20h20zM12 9v5M12 17v.5",
  python: "M8 5h6a3 3 0 013 3v3H8a3 3 0 00-3 3v2a3 3 0 003 3M16 19h-6a3 3 0 01-3-3v-3h9a3 3 0 003-3V8a3 3 0 00-3-3",
  projects: "M3 7h18v13H3zM8 7V4h8v3",
  glossary: "M4 19V5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM9 7h6",
  mentor: "M4 5h16v11H9l-5 4zM8 9h8M8 12h5",
  settings: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z",
  exam: "M9 11l3 3 8-8M20 12v7a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2h9",
  menu: "M3 6h18M3 12h18M3 18h18",
};
export function Icon({ name, size = 16 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={P[name] ?? P.dashboard} />
    </svg>
  );
}
export function Logo() {
  return (
    <svg width="18" height="18" viewBox="0 0 32 32" aria-hidden>
      <path d="M5 23 L12 15 L17 19 L27 7" stroke="var(--pos)" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="27" cy="7" r="2.5" fill="var(--accent)" />
    </svg>
  );
}
