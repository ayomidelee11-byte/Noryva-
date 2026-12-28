interface BrandMarkProps {
  variant?: 'auto' | 'light' | 'dark';
  showWordmark?: boolean;
  className?: string;
}

export function BrandMark({ variant = 'auto', showWordmark = true, className = '' }: BrandMarkProps) {
  const textColor =
    variant === 'light'
      ? 'text-[#F1F5F9]'
      : variant === 'dark'
        ? 'text-[#0F172A]'
        : 'text-[var(--text-primary)]';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="28" height="28" rx="7" fill="#141A22" stroke="#EAB308" strokeWidth="1.5" />
        <path
          d="M8.5 20V8H11.2L16.8 16.4V8H19.5V20H16.8L11.2 11.6V20H8.5Z"
          fill="#EAB308"
        />
      </svg>
      {showWordmark && (
        <span className={`font-display text-lg font-bold tracking-tight ${textColor}`}>
          Noryva
        </span>
      )}
    </span>
  );
}
