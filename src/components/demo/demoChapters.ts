export type DemoChapterId =
  | 'overview'
  | 'tax'
  | 'exports'
  | 'subscription'
  | 'assistant'
  | 'recap';

export interface DemoCameraCue {
  /** Normalized chapter progress [0..1] when this cue activates */
  at: number;
  scale: number;
  originX: number; // percentage 0..100
  originY: number; // percentage 0..100
  cursorX: number; // percentage 0..100
  cursorY: number; // percentage 0..100
  click?: boolean;
  focusLabel?: string;
}

export interface DemoCaptionBeat {
  /** Normalized chapter progress [0..1] */
  from: number;
  to: number;
  text: string;
}

export interface DemoChapter {
  id: DemoChapterId;
  index: number;
  title: string;
  shortTitle: string;
  durationSec: number;
  summary: string;
  /** Exact narration script matching the server-side TTS allowlist */
  narration: string;
  /** Optional static MP3/WAV override placed under /public/demo/ if desired */
  customAudioUrl?: string;
  cameraCues: DemoCameraCue[];
  captions: DemoCaptionBeat[];
}

export const DEMO_CHAPTERS: DemoChapter[] = [
  {
    id: 'overview',
    index: 1,
    title: '01. Navigating Your Dashboard',
    shortTitle: 'Dashboard',
    durationSec: 16,
    summary: 'Multi-currency KPIs, sparklines, and quick sidebar navigation.',
    narration:
      'Welcome to Noryva. From your command center, you can track revenue, operating expenses, and net cash flow in one clean view. Nigeria NGN is anchored as your primary currency, with instant switching to pounds, dollars, euros, and more.',
    cameraCues: [
      { at: 0, scale: 1.0, originX: 50, originY: 50, cursorX: 50, cursorY: 52 },
      { at: 0.22, scale: 1.18, originX: 14, originY: 36, cursorX: 12, cursorY: 30, click: true, focusLabel: 'Workspace Navigation' },
      { at: 0.5, scale: 1.24, originX: 58, originY: 26, cursorX: 56, cursorY: 28, focusLabel: 'Live KPI Strip' },
      { at: 0.78, scale: 1.16, originX: 62, originY: 68, cursorX: 64, cursorY: 66, focusLabel: 'Cash Flow Trend' },
    ],
    captions: [
      { from: 0, to: 0.28, text: 'Welcome to Noryva — your global financial command center.' },
      { from: 0.28, to: 0.58, text: 'Use the persistent sidebar to jump between Overview, Income, Expenses, and Tax Analysis.' },
      { from: 0.58, to: 1, text: 'Monitor live multi-currency KPIs and cash flow trends anchored in Nigerian Naira (₦).' },
    ],
  },
  {
    id: 'tax',
    index: 2,
    title: '02. Multi-Jurisdiction Tax Calculator',
    shortTitle: 'Tax Engine',
    durationSec: 18,
    summary: 'Nigeria 2026 NTA 2025 primary rules plus UK, CA, CN, and US profiles.',
    narration:
      'Next, open the Tax Analysis grid. Nigeria loads first by default, aligned with the twenty twenty-six Nigeria Tax Act, complete with the eight hundred thousand naira zero-rate band, pension deductions, and capped rent relief. Switch countries anytime to model UK, Canada, China, or US estimates.',
    cameraCues: [
      { at: 0, scale: 1.0, originX: 50, originY: 50, cursorX: 48, cursorY: 45 },
      { at: 0.22, scale: 1.22, originX: 30, originY: 18, cursorX: 28, cursorY: 16, click: true, focusLabel: 'Nigeria Primary Switcher' },
      { at: 0.5, scale: 1.28, originX: 55, originY: 56, cursorX: 52, cursorY: 56, click: true, focusLabel: 'Editable Relief Inputs' },
      { at: 0.78, scale: 1.2, originX: 78, originY: 32, cursorX: 78, cursorY: 22, click: true, focusLabel: 'Global Jurisdiction Comparison' },
    ],
    captions: [
      { from: 0, to: 0.26, text: 'Nigeria (NG · NGN ₦) loads first under the 2026 Nigeria Tax Act 2025 rules.' },
      { from: 0.26, to: 0.58, text: 'Adjust pension, NHF, NHIS, and rent relief (20% up to ₦500,000) directly inside the grid.' },
      { from: 0.58, to: 0.82, text: 'Progressive bands (0% to 25%) recalculate net take-home pay instantaneously.' },
      { from: 0.82, to: 1, text: 'Toggle UK, Canada, China, or United States in one click with optional FX reference.' },
    ],
  },
  {
    id: 'exports',
    index: 3,
    title: '03. Exporting Formatted Documents',
    shortTitle: 'Exports',
    durationSec: 15,
    summary: 'Download audit-ready .xlsx, .csv, .pdf, and .png reports in one click.',
    narration:
      'When your numbers are ready, export them in the format your accountant or client prefers. Download Excel workbooks, CSV ledgers, clean PDF summaries, or shareable PNG snapshots—each tagged with your jurisdiction, currency, tax year, and estimate notice.',
    cameraCues: [
      { at: 0, scale: 1.0, originX: 50, originY: 50, cursorX: 50, cursorY: 42 },
      { at: 0.25, scale: 1.24, originX: 72, originY: 20, cursorX: 60, cursorY: 22, click: true, focusLabel: 'Excel & CSV Export' },
      { at: 0.56, scale: 1.24, originX: 78, originY: 22, cursorX: 79, cursorY: 22, click: true, focusLabel: 'PDF & PNG Snapshots' },
      { at: 0.8, scale: 1.15, originX: 48, originY: 66, cursorX: 50, cursorY: 66, focusLabel: 'Verified Report Header' },
    ],
    captions: [
      { from: 0, to: 0.34, text: 'Pick your preferred format right from the dashboard or Tax Analysis toolbar.' },
      { from: 0.34, to: 0.68, text: 'Generate structured .xlsx workbooks, .csv files, printable .pdf reports, or .png images.' },
      { from: 0.68, to: 1, text: 'Every sheet automatically tags Jurisdiction, Currency, Tax Year, and a non-advisory notice.' },
    ],
  },
  {
    id: 'subscription',
    index: 4,
    title: '04. Flexible Plans & Subscriptions',
    shortTitle: 'Plans',
    durationSec: 15,
    summary: 'Start with 60 free trial points, then choose Weekly, Monthly, Quarterly, or Yearly.',
    narration:
      'Every new account begins with sixty free trial points so you can explore with confidence. Whenever you are ready for unlimited access, open your wallet badge to choose Weekly, Monthly, Quarterly, or Yearly billing—saving up to thirty-one percent on annual plans.',
    cameraCues: [
      { at: 0, scale: 1.0, originX: 50, originY: 50, cursorX: 25, cursorY: 70 },
      { at: 0.28, scale: 1.2, originX: 24, originY: 26, cursorX: 26, cursorY: 28, focusLabel: '60-Point Trial Wallet' },
      { at: 0.58, scale: 1.22, originX: 62, originY: 56, cursorX: 78, cursorY: 54, click: true, focusLabel: 'Yearly · Save 31%' },
      { at: 0.82, scale: 1.08, originX: 50, originY: 50, cursorX: 78, cursorY: 74, focusLabel: 'All-Access Unlock' },
    ],
    captions: [
      { from: 0, to: 0.34, text: 'Start free with 60 trial points covering AI reviews, exports, and tax modeling.' },
      { from: 0.34, to: 0.72, text: 'Upgrade anytime to Weekly ($9), Monthly ($24), Quarterly ($59), or Yearly ($199).' },
      { from: 0.72, to: 1, text: 'Switch billing cadences smoothly with full access to every jurisdiction and export tool.' },
    ],
  },
  {
    id: 'assistant',
    index: 5,
    title: '05. Using the AI Financial Assistant',
    shortTitle: 'AI Assistant',
    durationSec: 17,
    summary: 'Ask plain-language questions grounded strictly in your records and active rules.',
    narration:
      'Finally, tap the floating assistant icon from anywhere in Noryva. Ask plain-language questions about your cash flow, deductions, or tax estimate. Every response stays strictly grounded in your workspace records and active rule version—never inventing tax rates.',
    cameraCues: [
      { at: 0, scale: 1.0, originX: 50, originY: 50, cursorX: 84, cursorY: 82, click: true },
      { at: 0.28, scale: 1.2, originX: 70, originY: 36, cursorX: 62, cursorY: 76, focusLabel: 'Ask a Grounded Question' },
      { at: 0.6, scale: 1.22, originX: 68, originY: 50, cursorX: 64, cursorY: 48, focusLabel: 'Rule-Referenced Insight' },
      { at: 0.84, scale: 1.08, originX: 55, originY: 55, cursorX: 64, cursorY: 58, focusLabel: 'Transparent Estimate Citation' },
    ],
    captions: [
      { from: 0, to: 0.3, text: 'Launch the Guided AI Assistant anytime using the floating icon.' },
      { from: 0.3, to: 0.62, text: 'Ask about deductible reliefs, expense spikes, or net take-home cash in plain English.' },
      { from: 0.62, to: 1, text: 'Every answer cites your exact workspace snapshot and active rule version (NG-NTA2025-2026.1).' },
    ],
  },
  {
    id: 'recap',
    index: 6,
    title: '06. Ready for Financial Clarity',
    shortTitle: 'Start Free',
    durationSec: 10,
    summary: 'Replay any chapter anytime from the play icon in the header or sidebar.',
    narration:
      'You are all set to take control of your finances with Noryva. Start your sixty-point free trial today, and replay this walkthrough anytime using the video icon in your navigation bar.',
    cameraCues: [
      { at: 0, scale: 1.04, originX: 50, originY: 50, cursorX: 50, cursorY: 64 },
      { at: 0.6, scale: 1.0, originX: 50, originY: 50, cursorX: 50, cursorY: 74, focusLabel: 'Start 60-Point Trial' },
    ],
    captions: [
      { from: 0, to: 0.55, text: 'Dashboard tracking · Nigeria-primary tax modeling · One-click exports · Grounded AI.' },
      { from: 0.55, to: 1, text: 'Replay this walkthrough anytime from the play icon in your header or workspace sidebar.' },
    ],
  },
];

export const TOTAL_DEMO_SECONDS = DEMO_CHAPTERS.reduce((sum, ch) => sum + ch.durationSec, 0);

export function formatPlaybackTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
