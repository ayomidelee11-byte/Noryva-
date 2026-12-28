import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Captions,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DEMO_CHAPTERS,
  TOTAL_DEMO_SECONDS,
  formatPlaybackTime,
  type DemoCameraCue,
  type DemoChapterId,
} from '@/src/components/demo/demoChapters';
import { DemoStageScene } from '@/src/components/demo/DemoStages';

interface DemoWalkthroughModalProps {
  open: boolean;
  onClose: () => void;
  isAuthenticated?: boolean;
  onPrimaryAction?: () => void;
  initialChapterId?: DemoChapterId;
}

type VoiceMode = 'studio' | 'browser' | 'loading' | 'muted';

function pickWarmMaleBrowserVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const preferredNames = [
    'daniel',
    'oliver',
    'arthur',
    'george',
    'guy',
    'andrew',
    'brian',
    'christopher',
    'matthew',
    'david',
    'mark',
    'microsoft george',
    'google uk english male',
  ];
  for (const name of preferredNames) {
    const match = voices.find((v) => v.name.toLowerCase().includes(name) && v.lang.toLowerCase().startsWith('en'));
    if (match) return match;
  }
  return voices.find((v) => v.lang.toLowerCase().startsWith('en')) || voices[0];
}

function getActiveCameraCue(cues: DemoCameraCue[], progress: number): DemoCameraCue {
  let active = cues[0];
  for (const cue of cues) {
    if (progress >= cue.at) active = cue;
  }
  return active;
}

export function DemoWalkthroughModal({
  open,
  onClose,
  isAuthenticated = false,
  onPrimaryAction,
  initialChapterId = 'overview',
}: DemoWalkthroughModalProps) {
  const initialIdx = Math.max(
    0,
    DEMO_CHAPTERS.findIndex((c) => c.id === initialChapterId)
  );

  const [chapterIdx, setChapterIdx] = useState(initialIdx);
  const [elapsedInChapter, setElapsedInChapter] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isEnded, setIsEnded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [speed, setSpeed] = useState<1 | 1.25 | 1.5>(1);
  const [isExpanded, setIsExpanded] = useState(false);
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('loading');
  const [reducedMotion, setReducedMotion] = useState(false);

  const modalCardRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioBlobCacheRef = useRef<Map<DemoChapterId, string>>(new Map());
  const ttsUnavailableRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);

  const chapter = DEMO_CHAPTERS[chapterIdx];
  const chapterProgress = Math.min(1, Math.max(0, elapsedInChapter / chapter.durationSec));

  const cumulativeElapsedBefore = useMemo(
    () => DEMO_CHAPTERS.slice(0, chapterIdx).reduce((sum, ch) => sum + ch.durationSec, 0),
    [chapterIdx]
  );
  const totalElapsed = cumulativeElapsedBefore + elapsedInChapter;

  const activeCue = useMemo(
    () => getActiveCameraCue(chapter.cameraCues, chapterProgress),
    [chapter.cameraCues, chapterProgress]
  );

  const activeCaption = useMemo(() => {
    const found = chapter.captions.find(
      (b) => chapterProgress >= b.from && chapterProgress <= b.to
    );
    return found?.text || chapter.captions[chapter.captions.length - 1]?.text || '';
  }, [chapter.captions, chapterProgress]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Reset playback cleanly whenever modal opens
  useEffect(() => {
    if (!open) {
      audioRef.current?.pause();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }
    const startIdx = Math.max(
      0,
      DEMO_CHAPTERS.findIndex((c) => c.id === initialChapterId)
    );
    setChapterIdx(startIdx);
    setElapsedInChapter(0);
    setIsEnded(false);
    setIsPlaying(true);
    lastTickRef.current = performance.now();
  }, [open, initialChapterId]);

  const stopAllAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const fetchChapterAudioUrl = useCallback(async (chapterId: DemoChapterId): Promise<string | null> => {
    const target = DEMO_CHAPTERS.find((c) => c.id === chapterId);
    if (target?.customAudioUrl) return target.customAudioUrl;

    const cached = audioBlobCacheRef.current.get(chapterId);
    if (cached) return cached;
    if (ttsUnavailableRef.current) return null;

    try {
      const res = await fetch('/api/demo/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chapterId }),
      });
      if (!res.ok) {
        if (res.status === 503 || res.status === 404) ttsUnavailableRef.current = true;
        return null;
      }
      const blob = await res.blob();
      if (!blob || blob.size === 0) return null;
      const url = URL.createObjectURL(blob);
      audioBlobCacheRef.current.set(chapterId, url);
      return url;
    } catch {
      return null;
    }
  }, []);

  // Load & play warm male voiceover for current chapter, plus prefetch next chapter
  useEffect(() => {
    if (!open || !isPlaying || isEnded) {
      stopAllAudio();
      return;
    }
    if (muted) {
      stopAllAudio();
      setVoiceMode('muted');
      return;
    }

    let cancelled = false;
    stopAllAudio();
    setVoiceMode('loading');

    const startBrowserFallback = () => {
      if (cancelled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      setVoiceMode('browser');
      const utter = new SpeechSynthesisUtterance(chapter.narration);
      const maleVoice = pickWarmMaleBrowserVoice();
      if (maleVoice) utter.voice = maleVoice;
      utter.rate = Math.min(1.45, 0.94 * speed);
      utter.pitch = 0.92;
      utter.volume = 1;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
    };

    (async () => {
      const url = await fetchChapterAudioUrl(chapter.id);
      if (cancelled) return;

      if (url && audioRef.current) {
        const el = audioRef.current;
        if (el.src !== url) el.src = url;
        el.playbackRate = speed;
        el.currentTime = elapsedInChapter > 0.4 ? Math.min(elapsedInChapter, Math.max(0, (el.duration || 0) - 0.5)) : 0;
        try {
          await el.play();
          if (!cancelled) setVoiceMode('studio');
        } catch {
          if (!cancelled) startBrowserFallback();
        }
      } else {
        startBrowserFallback();
      }

      // Silently prefetch next chapter's voiceover for seamless transitions
      const next = DEMO_CHAPTERS[chapterIdx + 1];
      if (next && !ttsUnavailableRef.current) {
        void fetchChapterAudioUrl(next.id);
      }
    })();

    return () => {
      cancelled = true;
    };
    // Intentionally trigger on chapter / play / mute / open changes (not every tick)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, chapterIdx, isPlaying, muted, isEnded]);

  // Keep HTMLAudio playbackRate synced when speed changes
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);

  // Frame-accurate visual timeline progression
  useEffect(() => {
    if (!open || !isPlaying || isEnded) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    lastTickRef.current = performance.now();
    const step = (now: number) => {
      const dt = ((now - lastTickRef.current) / 1000) * speed;
      lastTickRef.current = now;

      setElapsedInChapter((prev) => {
        const next = prev + dt;
        const audio = audioRef.current;
        const targetDur =
          audio && !muted && voiceMode === 'studio' && Number.isFinite(audio.duration) && audio.duration > 4
            ? Math.max(chapter.durationSec, audio.duration + 0.35)
            : chapter.durationSec;

        if (next >= targetDur) {
          if (chapterIdx < DEMO_CHAPTERS.length - 1) {
            setChapterIdx((i) => i + 1);
            return 0;
          }
          setIsPlaying(false);
          setIsEnded(true);
          return targetDur;
        }
        return next;
      });

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [open, isPlaying, isEnded, speed, chapterIdx, chapter.durationSec, muted, voiceMode]);

  // Clean up object URLs on unmount
  useEffect(() => {
    const cache = audioBlobCacheRef.current;
    return () => {
      cache.forEach((url) => URL.revokeObjectURL(url));
      cache.clear();
    };
  }, []);

  const jumpToChapter = useCallback((idx: number) => {
    const bounded = Math.max(0, Math.min(DEMO_CHAPTERS.length - 1, idx));
    setChapterIdx(bounded);
    setElapsedInChapter(0);
    setIsEnded(false);
    setIsPlaying(true);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isEnded) {
      jumpToChapter(0);
      return;
    }
    setIsPlaying((p) => !p);
  }, [isEnded, jumpToChapter]);

  const handleToggleFullscreen = useCallback(() => {
    const el = modalCardRef.current;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => undefined);
      setIsExpanded(false);
      return;
    }
    if (el?.requestFullscreen) {
      el.requestFullscreen()
        .then(() => setIsExpanded(true))
        .catch(() => setIsExpanded((v) => !v));
    } else {
      setIsExpanded((v) => !v);
    }
  }, []);

  // Keyboard shortcuts while modal is open
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowRight') {
        jumpToChapter(chapterIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        jumpToChapter(chapterIdx - 1);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((m) => !m);
      } else if (e.key.toLowerCase() === 'c') {
        setCaptionsOn((c) => !c);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, handleTogglePlay, jumpToChapter, chapterIdx]);

  if (!open) return null;

  const cameraScale = reducedMotion ? 1 : activeCue.scale;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Noryva Interactive Product Walkthrough"
    >
      <audio ref={audioRef} preload="auto" className="hidden" />

      <div
        ref={modalCardRef}
        className={`relative bg-[#0B0F14] text-[#F1F5F9] border border-[#242D3A] rounded-2xl overflow-hidden flex flex-col shadow-2xl w-full transition-all ${
          isExpanded ? 'max-w-[96vw] h-[94vh]' : 'max-w-6xl max-h-[92vh]'
        }`}
      >
        {/* Theater Header */}
        <div className="px-5 py-3.5 bg-[#0F172A] border-b border-[#242D3A] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#EAB308] shrink-0" />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-white truncate">
                Noryva Platform Walkthrough
              </p>
              <p className="text-[11px] text-[#94A3B8] truncate tabular-nums">
                {chapter.title} · {formatPlaybackTime(TOTAL_DEMO_SECONDS)} total ·{' '}
                {voiceMode === 'studio'
                  ? 'Studio Male Voice'
                  : voiceMode === 'browser'
                  ? 'Warm Male Narrator'
                  : voiceMode === 'muted'
                  ? 'Audio Muted'
                  : 'Preparing Audio...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={isExpanded ? 'Exit expanded view' : 'Expand player'}
              aria-label={isExpanded ? 'Exit expanded view' : 'Expand player'}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#CBD5E1] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close walkthrough"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#CBD5E1] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Stage + Desktop Chapter List */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          {/* Interactive Animated Stage */}
          <div className="flex-1 min-w-0 flex flex-col bg-[#0B0F14] relative">
            <div
              className="relative w-full aspect-[16/9] lg:aspect-auto lg:flex-1 min-h-[260px] overflow-hidden cursor-pointer"
              onClick={handleTogglePlay}
            >
              {/* Camera Zoom & Pan Layer */}
              <div
                className="w-full h-full relative"
                style={{
                  transform: `scale(${cameraScale})`,
                  transformOrigin: `${activeCue.originX}% ${activeCue.originY}%`,
                  transition: reducedMotion ? 'none' : 'transform 1100ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <DemoStageScene chapterId={chapter.id} progress={chapterProgress} />

                {/* Animated Cursor Pointer + Click Ripple */}
                {!reducedMotion && chapter.id !== 'recap' && (
                  <div
                    className="pointer-events-none absolute z-20 -translate-x-1 -translate-y-1"
                    style={{
                      left: `${activeCue.cursorX}%`,
                      top: `${activeCue.cursorY}%`,
                      transition: 'left 950ms cubic-bezier(0.22, 1, 0.36, 1), top 950ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    {activeCue.click && (
                      <span
                        key={`${chapter.id}-${activeCue.at}`}
                        className="absolute -left-3 -top-3 w-7 h-7 rounded-full border-2 border-[#EAB308] bg-[#EAB308]/25 animate-ping"
                      />
                    )}
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="drop-shadow-lg">
                      <path
                        d="M5 3L19 12L12.5 13.5L9.5 20L5 3Z"
                        fill="#0F172A"
                        stroke="#FFFFFF"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                )}
              </div>

              {/* Subtle Focus Callout Label */}
              {activeCue.focusLabel && (
                <div className="pointer-events-none absolute top-3.5 left-3.5 z-20 bg-[#0F172A]/85 backdrop-blur-sm border border-[#EAB308]/50 text-[#F1F5F9] px-3 py-1 rounded-md text-[11px] font-medium">
                  {activeCue.focusLabel}
                </div>
              )}

              {/* Synchronized Caption Overlay */}
              {captionsOn && activeCaption && (
                <div className="pointer-events-none absolute inset-x-4 bottom-4 z-20 flex justify-center">
                  <div className="max-w-2xl bg-[#0B0F14]/88 backdrop-blur-md border border-white/15 rounded-lg px-4 py-2 text-center text-xs sm:text-sm text-[#F8FAFC] leading-snug shadow-lg">
                    {activeCaption}
                  </div>
                </div>
              )}

              {/* End Screen Overlay */}
              {isEnded && (
                <div
                  className="absolute inset-0 z-30 bg-[#0B0F14]/75 backdrop-blur-xs flex flex-col items-center justify-center gap-4 p-6 text-center"
                  onClick={(e) => e.stopPropagation()}
                >
                  <p className="font-display text-lg sm:text-xl font-bold text-white">
                    Walkthrough Complete
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {onPrimaryAction && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onPrimaryAction();
                        }}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A] text-sm font-semibold transition-colors cursor-pointer"
                      >
                        {isAuthenticated ? 'Open Workspace' : 'Start 60-Point Free Trial'}
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => jumpToChapter(0)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Replay Walkthrough
                    </button>
                  </div>
                </div>
              )}

              {/* Subtle Paused Center Icon */}
              {!isPlaying && !isEnded && (
                <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/25">
                  <div className="w-14 h-14 rounded-full bg-[#EAB308] text-[#0F172A] flex items-center justify-center shadow-xl">
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  </div>
                </div>
              )}
            </div>

            {/* Playback Transport Controls & Segmented Chapter Rail */}
            <div className="px-4 sm:px-5 py-3 bg-[#0F172A] border-t border-[#242D3A] space-y-2.5 shrink-0">
              {/* Interactive Multi-Segment Chapter Progress Bar */}
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Walkthrough chapters">
                {DEMO_CHAPTERS.map((ch, idx) => {
                  const pct =
                    idx < chapterIdx ? 100 : idx === chapterIdx ? Math.round(chapterProgress * 100) : 0;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      title={`${ch.title} (${ch.durationSec}s)`}
                      aria-label={`Jump to ${ch.title}`}
                      onClick={() => jumpToChapter(idx)}
                      style={{ flexGrow: ch.durationSec }}
                      className="group relative h-3 flex items-center cursor-pointer"
                    >
                      <div className="w-full h-1.5 group-hover:h-2 transition-all bg-white/15 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#EAB308] rounded-full transition-[width] duration-150"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Control Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => jumpToChapter(chapterIdx - 1)}
                    disabled={chapterIdx === 0}
                    aria-label="Previous chapter"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[#CBD5E1] hover:text-white hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    aria-label={isEnded ? 'Replay' : isPlaying ? 'Pause' : 'Play'}
                    className="w-9 h-9 rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {isEnded ? (
                      <RotateCcw className="w-4 h-4" />
                    ) : isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => jumpToChapter(chapterIdx + 1)}
                    disabled={chapterIdx === DEMO_CHAPTERS.length - 1}
                    aria-label="Next chapter"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[#CBD5E1] hover:text-white hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <span className="text-xs tabular-nums text-[#CBD5E1] ml-1.5">
                    {formatPlaybackTime(totalElapsed)} / {formatPlaybackTime(TOTAL_DEMO_SECONDS)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => setSpeed((s) => (s === 1 ? 1.25 : s === 1.25 ? 1.5 : 1))}
                    title="Playback speed"
                    className="h-8 px-2.5 rounded-lg text-xs font-semibold tabular-nums text-[#CBD5E1] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    {speed}x
                  </button>

                  <button
                    type="button"
                    onClick={() => setCaptionsOn((c) => !c)}
                    title={captionsOn ? 'Hide captions (C)' : 'Show captions (C)'}
                    aria-label={captionsOn ? 'Hide captions' : 'Show captions'}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                      captionsOn
                        ? 'bg-[#EAB308]/20 text-[#EAB308]'
                        : 'text-[#94A3B8] hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Captions className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    title={muted ? 'Unmute voiceover (M)' : 'Mute voiceover (M)'}
                    aria-label={muted ? 'Unmute voiceover' : 'Mute voiceover'}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                      muted
                        ? 'text-[#EF4444] hover:bg-white/10'
                        : 'text-[#CBD5E1] hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Desktop Chapter List / Mobile Horizontal Strip */}
          <aside className="lg:w-72 shrink-0 bg-[#141A22] border-t lg:border-t-0 lg:border-l border-[#242D3A] flex flex-col max-h-48 lg:max-h-none overflow-hidden">
            <div className="px-4 py-3 border-b border-[#242D3A] flex items-center justify-between shrink-0">
              <p className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[#94A3B8]">
                Chapters
              </p>
              <span className="text-[11px] text-[#64748B] tabular-nums">
                {chapterIdx + 1} / {DEMO_CHAPTERS.length}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#242D3A]/60">
              {DEMO_CHAPTERS.map((ch, idx) => {
                const active = idx === chapterIdx;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => jumpToChapter(idx)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      active ? 'bg-[#EAB308]/12' : 'hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold truncate ${
                          active ? 'text-[#EAB308]' : 'text-[#F1F5F9]'
                        }`}
                      >
                        {ch.title}
                      </span>
                      <span className="text-[10px] tabular-nums text-[#94A3B8] shrink-0">
                        {ch.durationSec}s
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94A3B8] mt-1 leading-snug line-clamp-2">
                      {ch.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
export default DemoWalkthroughModal;
