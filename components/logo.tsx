export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight">
      <svg viewBox="0 0 32 32" className="size-9" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill={dark ? '#fff' : '#5a27b8'} />
        <circle cx="16" cy="16" r="9.5" fill="none" stroke={dark ? '#5a27b8' : '#fff'} strokeWidth="2" />
        <circle cx="16" cy="16" r="4.5" fill="#ffc533" />
        <circle cx="22.7" cy="9.3" r="3" fill={dark ? '#5a27b8' : '#fff'} />
      </svg>
      Workers Universe
    </span>
  );
}
