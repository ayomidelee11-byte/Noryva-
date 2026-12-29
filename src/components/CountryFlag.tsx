import type { CalculatorCountryCode } from '@/src/lib/taxProfiles';

interface CountryFlagProps {
  code: CalculatorCountryCode;
  className?: string;
}

/** Crisp inline SVG flags so icons render reliably across all OSes/browsers. */
export function CountryFlag({ code, className = 'w-5 h-3.5 rounded-[2px] shrink-0' }: CountryFlagProps) {
  if (code === 'NG') {
    return (
      <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
        <rect width="8" height="16" x="0" y="0" fill="#008751" />
        <rect width="8" height="16" x="8" y="0" fill="#FFFFFF" />
        <rect width="8" height="16" x="16" y="0" fill="#008751" />
      </svg>
    );
  }
  if (code === 'GH') {
    return (
      <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
        <rect width="24" height="5.34" y="0" fill="#CE1126" />
        <rect width="24" height="5.34" y="5.33" fill="#FCD116" />
        <rect width="24" height="5.34" y="10.66" fill="#006B3F" />
        <polygon points="12,5.6 12.7,7.6 14.8,7.6 13.1,8.8 13.7,10.8 12,9.6 10.3,10.8 10.9,8.8 9.2,7.6 11.3,7.6" fill="#000000" />
      </svg>
    );
  }
  if (code === 'US') {
    return (
      <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
        <rect width="24" height="16" fill="#FFFFFF" />
        <rect width="24" height="1.23" y="0" fill="#B22234" />
        <rect width="24" height="1.23" y="2.46" fill="#B22234" />
        <rect width="24" height="1.23" y="4.92" fill="#B22234" />
        <rect width="24" height="1.23" y="7.38" fill="#B22234" />
        <rect width="24" height="1.23" y="9.84" fill="#B22234" />
        <rect width="24" height="1.23" y="12.3" fill="#B22234" />
        <rect width="24" height="1.23" y="14.76" fill="#B22234" />
        <rect width="10.5" height="8.6" fill="#3C3B6E" />
      </svg>
    );
  }
  if (code === 'CA') {
    return (
      <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
        <rect width="6" height="16" x="0" y="0" fill="#D52B1E" />
        <rect width="12" height="16" x="6" y="0" fill="#FFFFFF" />
        <rect width="6" height="16" x="18" y="0" fill="#D52B1E" />
        <path
          d="M12 3.2l.9 2.2 1.8-.5-.7 2 1.6.9-1.2 1 .4 1.4-2.1-.3V12.8h-1.4V9.9l-2.1.3.4-1.4-1.2-1 1.6-.9-.7-2 1.8.5z"
          fill="#D52B1E"
        />
      </svg>
    );
  }
  if (code === 'CN') {
    return (
      <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
        <rect width="24" height="16" fill="#DE2910" />
        <polygon points="4.5,2.4 5.2,4.4 7.3,4.4 5.6,5.6 6.2,7.6 4.5,6.4 2.8,7.6 3.4,5.6 1.7,4.4 3.8,4.4" fill="#FFDE00" />
        <circle cx="8.6" cy="2.6" r="0.65" fill="#FFDE00" />
        <circle cx="9.8" cy="4.2" r="0.65" fill="#FFDE00" />
        <circle cx="9.8" cy="6.1" r="0.65" fill="#FFDE00" />
        <circle cx="8.6" cy="7.5" r="0.65" fill="#FFDE00" />
      </svg>
    );
  }
  // UK
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect width="24" height="16" fill="#012169" />
      <path d="M0 0L24 16M24 0L0 16" stroke="#FFFFFF" strokeWidth="3.2" />
      <path d="M0 0L24 16M24 0L0 16" stroke="#C8102E" strokeWidth="1.6" />
      <path d="M12 0V16M0 8H24" stroke="#FFFFFF" strokeWidth="5" />
      <path d="M12 0V16M0 8H24" stroke="#C8102E" strokeWidth="3" />
    </svg>
  );
}
