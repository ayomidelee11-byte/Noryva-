import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/src/components/ThemeContext';

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className = '' }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={`inline-flex items-center justify-center w-9 h-9 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] transition-colors cursor-pointer shrink-0 ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#CCFF33]" />
      ) : (
        <Moon className="w-4 h-4 text-[#111418]" />
      )}
    </button>
  );
}
