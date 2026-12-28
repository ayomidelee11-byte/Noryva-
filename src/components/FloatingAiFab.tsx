import { lazy, Suspense, useState } from 'react';
import { Loader2, MessageSquareText } from 'lucide-react';

const LazyLandingChat = lazy(() => import('@/src/components/LandingAiDrawer'));

interface FloatingAiFabProps {
  onOpenLogin: () => void;
  onOpenHelp: () => void;
}

export function FloatingAiFab({ onOpenLogin, onOpenHelp }: FloatingAiFabProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {!open && (
        <div
          data-export-ignore="true"
          className="fixed bottom-6 right-6 z-50"
        >
          <span
            aria-hidden="true"
            className="fab-ring-pulse absolute inset-0 rounded-full border-2 border-[#EAB308] pointer-events-none"
          />
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open Noryva AI Assistant"
            title="Ask Noryva Assistant"
            className="relative w-13 h-13 rounded-full bg-[var(--bg-panel)] text-[var(--text-primary)] border-2 border-[#EAB308] flex items-center justify-center transition-transform duration-150 hover:scale-105 cursor-pointer"
          >
            <MessageSquareText className="w-5 h-5 text-[#EAB308]" />
          </button>
        </div>
      )}

      {open && (
        <Suspense
          fallback={
            <div className="fixed bottom-6 right-6 z-50 w-13 h-13 rounded-full bg-[var(--bg-panel)] border-2 border-[#EAB308] flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-[#EAB308]" />
            </div>
          }
        >
          <LazyLandingChat
            onClose={() => setOpen(false)}
            onOpenLogin={onOpenLogin}
            onOpenHelp={onOpenHelp}
          />
        </Suspense>
      )}
    </>
  );
}
