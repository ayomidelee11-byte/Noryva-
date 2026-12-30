import { useState } from 'react';
import { Loader2, MessageSquareText, Send, ShieldCheck, X } from 'lucide-react';

interface LandingAiDrawerProps {
  onClose: () => void;
  onOpenLogin: () => void;
  onOpenHelp: () => void;
}

interface Msg {
  role: 'user' | 'assistant';
  text: string;
}

export default function LandingAiDrawer({ onClose, onOpenLogin, onOpenHelp }: LandingAiDrawerProps) {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: 'assistant',
      text: 'Welcome to Noryva. Ask how our Tax Analysis spreadsheet, multi-currency tracking, or 3 free tries (60 points, 20 per tax calculation) work—or sign in for answers grounded in your own records.',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || busy) return;
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setBusy(true);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: 'landing-preview',
          question: trimmed,
          context: {
            countryCode: 'NG',
            countryName: 'Nigeria',
            taxYear: 2026,
            ruleVersion: 'NG-NTA2025-2026.1',
            currency: 'NGN',
            recordsUsedCount: 0,
            summary: {},
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', text: data.error || 'Assistant is currently unavailable. Sign in or visit /help for guides.' },
        ]);
        return;
      }
      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: 'Unable to reach the assistant right now. Visit /help for quick-start documentation.' },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35">
      <div className="w-full max-w-md h-full bg-[var(--bg-panel)] border-l border-[var(--border-hairline)] flex flex-col">
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full border border-[#EAB308] bg-[var(--bg-panel-subtle)] flex items-center justify-center">
              <MessageSquareText className="w-4 h-4 text-[#EAB308]" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">Noryva Assistant</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">Guided platform help</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close assistant"
            className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 bg-[var(--bg-panel-subtle)] border-b border-[var(--border-hairline)] flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
            Never invents tax rates
          </span>
          <button type="button" onClick={onOpenHelp} className="text-[var(--accent-cobalt)] hover:underline cursor-pointer">
            Open /help
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[86%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#EAB308] text-[#0F172A] font-medium'
                    : 'bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EAB308]" />
              Thinking...
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[var(--border-hairline)] space-y-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about Noryva or exports..."
              className="flex-1 h-10 px-3.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send question"
              className="w-10 h-10 rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] disabled:opacity-50 text-[#0F172A] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
          <button
            type="button"
            onClick={onOpenLogin}
            className="w-full py-2 text-xs font-medium text-[var(--accent-cobalt)] hover:underline cursor-pointer"
          >
            Sign in for answers over your own records
          </button>
        </div>
      </div>
    </div>
  );
}
