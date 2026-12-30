interface BrandMarkProps {
  variant?: 'auto' | 'light' | 'dark';
  showWordmark?: boolean;
  className?: string;
}

export function BrandMark({ variant = 'auto', showWordmark = true, className = '' }: BrandMarkProps) {
  const textColor =
    variant === 'light'
      ? 'text-white'
      : variant === 'dark'
        ? 'text-[#111418]'
        : 'text-[var(--text-primary)]';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="28" height="28" rx="9" fill="#CCFF33" />
        <path
          d="M8.5 20V8H11.4L16.7 16.2V8H19.5V20H16.6L11.3 11.8V20H8.5Z"
          fill="#111418"
        />
      </svg>
      {showWordmark && (
        <span className={`font-display text-lg font-extrabold tracking-tight ${textColor}`}>
          Noryva
        </span>
      )}
    </span>
  );
}
