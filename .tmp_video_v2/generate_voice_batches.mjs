import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { GoogleGenAI } from '@google/genai';

const WORK_DIR = path.resolve('.tmp_video_v2');
const SLIDE_DIR = path.join(WORK_DIR, 'slides');
const BATCH_DIR = path.join(WORK_DIR, 'batches');
const AUDIO_DIR = path.join(WORK_DIR, 'audio_v2');
const SEG_DIR = path.join(WORK_DIR, 'segments_v2');
const OUT_DIR = path.resolve('public/videos');

for (const d of [BATCH_DIR, AUDIO_DIR, SEG_DIR, OUT_DIR]) {
  fs.mkdirSync(d, { recursive: true });
}

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Concise, rich, crystal-clear narration scripts for all 20 chapters (~75-115 words each => ~10-12 min total!)
const CHAPTERS = [
  {
    slug: '00_welcome',
    title: 'Welcome & What You Will Learn',
    text: `Welcome to Noryva. In this complete voice-guided walkthrough, I will show you how to operate every part of the website from A to Z—starting with account creation, sign-in, and password reset, all the way through guided setup, daily income and expense tracking, the receipt vault, and accurate tax calculations. We will walk through real worked examples under the Nigeria Tax Act twenty twenty-five, including Personal Income Tax with Rent Relief, the Rent Relief cap, Company Income Tax with the four percent Development Levy, and Value Added Tax. Please remember that every result in Noryva is an estimate to help you plan—always verify with your tax authority before filing.`,
  },
  {
    slug: '01_homepage',
    title: 'Homepage, Theme Switch & Navigation',
    text: `Let's begin on the homepage. At the top is a floating rounded navbar with links to Features, the Tax Calculator, Pricing, and Help. On the right is the theme switch to toggle between Light view and Midnight Lime dark view—your choice is saved automatically. The hero cards show sample figures labeled Example so you never confuse them with real data. You can jump straight to slash tax to test calculations without logging in. In the footer, you will find Feedback, Privacy Policy, Terms, an estimates-only notice, and support email ayomidelee11 at gmail dot com. Click Log in whenever you are ready.`,
  },
  {
    slug: '02_create_account',
    title: 'Creating an Account & Email Verification',
    text: `On slash login, switch to the Create Account tab. Enter your display name, your email address, and a password of at least six characters. Select your account type—Individual for personal taxes and rent relief, or M S M E slash Small Business for company turnover, development levy, and V A T. Choose your primary country and default currency; Nigeria and Nigerian naira are the defaults. After submitting, check your inbox for a confirmation code and enter it right on screen. If needed, click Resend Code. Once confirmed, log in and your Free Trial automatically begins with three free tries for Nigeria.`,
  },
  {
    slug: '03_sign_in',
    title: 'Signing In with Email or Google',
    text: `To sign back in, stay on the Sign In tab on slash login, enter your email and password, and click Show if you want to check your typing. Click Log in to Workspace to open your private dashboard. You can also choose Sign in with Google for fast one-click access without managing another password. Both email and Google login enforce account checks and provision your profile, wallet, and plan automatically. Even better, Noryva remembers your last safe internal page and workspace tab, returning you straight to where you stopped.`,
  },
  {
    slug: '04_forgot_reset',
    title: 'Forgot Password & Secure Reset',
    text: `If you forget your password, click Forgot password below the password field to open slash forgot-password. Enter your email—capitals and extra spaces are ignored. The server checks your email safely with a limit of five attempts per fifteen minutes per I P address. If registered, you see: We have sent a reset link to your email. If not registered, nothing is sent and you see: This email hasn't been registered, with a Create account link. When you open the emailed link, slash reset-password lets you set a new password with show and hide toggles. You stay on that page until you save, then Noryva signs you out and shows: Password updated. Please log in.`,
  },
  {
    slug: '05_guided_setup',
    title: 'Guided Setup: Individual vs Business Mode',
    text: `On your first visit inside the workspace, Guided Setup opens in three quick steps. First, choose Individual or Business mode. Individual mode highlights Personal Income Tax, pension, and Rent Relief. Business mode puts the small-company exemption check, Company Income Tax, four percent Development Levy, and V A T up front. Next, confirm your primary country—Nigeria by default—and your currency. That single choice loads matching deadlines, worked examples, and currency formatting across the whole app. You can skip setup anytime or reopen Guided Setup from the top-right Profile Menu without losing your records.`,
  },
  {
    slug: '06_dashboard',
    title: 'Dashboard Overview, Pinned Sidebar & Profile Menu',
    text: `Here is your main dashboard. On the left, the rounded sidebar uses a lime pill to mark your active page across Overview, Income, Expenses, Tax Centre, Receipt Vault, Reports and Calendar, Ask a Tax Expert, and Profile and Settings. The footer of the sidebar stays pinned while you scroll, keeping your profile card, Return to homepage, Log out, Demo, and Help visible at all times. In the top-right corner on both desktop and phone, a sticky Profile Menu displays your photo or initials. In the center of Overview, track Income, Expenses, and Estimated Tax cards, switch the Cash Flow chart between seven-day, thirty-day, and twelve-month views, and tap Quick Add anytime.`,
  },
  {
    slug: '07_profile_settings',
    title: 'Profile & Settings Page',
    text: `Inside Profile and Settings, you see your real profile photo or lime initials badge, your email, and your current plan tier. Update your display name, switch between Individual and Business mode, and change your default country, currency, or filing status anytime. Unsaved edits stay saved as a private draft for your account until you click Save or discard them. At the bottom, handy shortcuts take you to Return to homepage, Watch Demo, Help and Guides, or Send Feedback, alongside a clear Session Security summary and Log out button.`,
  },
  {
    slug: '08_transactions',
    title: 'Recording Income, Expenses & Draft Auto-Save',
    text: `Both the Income and Expenses pages share one fast workflow. Enter a description, pick a category, type the amount, select the date, and flag whether it is taxable or a relief-eligible deduction. Every entry updates your Overview KPIs, Expense Breakdown, and searchable ledger instantly. If you step away mid-form, Noryva auto-saves your unfinished entry privately for your account—just look for the lime draft badge and optional Discard button when you return. Drafts clear automatically the moment you save the entry, or when you explicitly click Log out.`,
  },
  {
    slug: '09_receipts',
    title: 'Receipt Vault: Audit-Ready Proof',
    text: `Open the Receipt Vault to store proof behind your numbers. Attach tenancy agreements, rent payment receipts, pension R S A statements, and business vendor invoices with a category tag, date, and amount. Under the Nigeria Tax Act twenty twenty-five, verifiable rent records support Rent Relief claims, and vendor tax invoices back up claimable input V A T credits. When Ask a Tax Expert launches with verified partners, you will be able to select exactly which receipts to share for review.`,
  },
  {
    slug: '10_what_do_i_owe',
    title: 'Tax Centre & "What Do I Owe, and When?"',
    text: `Inside the Tax Centre, start with the What do I owe, and when? questionnaire if you are unsure which taxes apply. Answer three plain-English questions: whether you file as an Individual or Business, which country rules apply, and which activities you have—like salary, rent paid, taxable sales, or staff payroll. Noryva instantly returns a tailored checklist linking straight to live Phase 1 calculators, honestly marking Phase 2 tools Coming soon, and flagging petroleum taxes as Specialist only.`,
  },
  {
    slug: '11_ng_pit_rules',
    title: 'Nigeria PIT Formula & All 6 Bands',
    text: `Under the Nigeria Tax Act twenty twenty-five, effective January first, twenty twenty-six, Personal Income Tax follows one clear formula. Start with annual gross income. Subtract statutory reliefs: Pension, N H F, N H I S, and Rent Relief—which is twenty percent of annual rent paid, capped at five hundred thousand naira. That gives your Chargeable Income. Next, apply six progressive bands slice by slice: first eight hundred thousand at zero percent, next two point two million at fifteen percent, next nine million at eighteen percent, next thirteen million at twenty-one percent, next twenty-five million at twenty-three percent, and income above fifty million at twenty-five percent. Every screen shows the formula, legal source, and last-checked date.`,
  },
  {
    slug: '12_pit_ex1',
    title: 'Worked Example 1: Lagos Salaried Designer (₦12M)',
    text: `Let's trace Worked Example One. A Lagos designer earns twelve million naira a year, contributes nine hundred and sixty thousand naira to pension, and pays two point five million naira in rent. Twenty percent of two point five million is exactly five hundred thousand, so total reliefs equal one million, four hundred and sixty thousand naira. Chargeable income is ten million, five hundred and forty thousand naira. Across the bands: zero on the first eight hundred thousand, three hundred and thirty thousand at fifteen percent, and one million, three hundred and fifty-seven thousand, two hundred at eighteen percent. Total annual tax is one million, six hundred and eighty-seven thousand, two hundred naira—fourteen point zero six percent effective rate—leaving net pay of ten million, three hundred and twelve thousand, eight hundred naira.`,
  },
  {
    slug: '13_pit_rent_cap',
    title: 'Worked Example 2: Rent Relief Cap Check (₦18M)',
    text: `Now let's verify the Rent Relief cap with an eighteen million naira earner who contributes one million, four hundred and forty thousand in pension and pays four million naira in annual rent. Twenty percent of four million would be eight hundred thousand, but Noryva automatically caps Rent Relief at five hundred thousand naira so you never overstate your deduction. That leaves sixteen million and sixty thousand naira chargeable. Running four bands gives zero, plus three hundred and thirty thousand, plus one million, six hundred and twenty thousand, plus eight hundred and fifty-two thousand, six hundred at twenty-one percent. Total estimated tax is two million, eight hundred and two thousand, six hundred naira—fifteen point five seven percent effective rate—and net annual income is fifteen million, one hundred and ninety-seven thousand, four hundred naira.`,
  },
  {
    slug: '14_ng_cit',
    title: 'Companies Income Tax (CIT) & 4% Development Levy',
    text: `In Business mode, the Company Income Tax calculator tests Nigeria's small-company exemption automatically. A non-excluded company with turnover up to one hundred million naira and fixed assets up to two hundred and fifty million naira pays zero percent C I T and zero percent Development Levy—so Example A with sixty million turnover and fourteen million profit owes zero naira. Example B, with one hundred and fifty million turnover and three hundred million in assets, exceeds the limits. On thirty million assessable profit, thirty percent C I T is nine million naira, plus the unified four percent Development Levy of one point two million—total tax of ten point two million naira, leaving nineteen point eight million profit after tax. Remember, even exempt companies must still file within six months of year-end.`,
  },
  {
    slug: '15_ng_vat',
    title: 'Value Added Tax (VAT 7.5%) & Input Credit',
    text: `Nigeria's V A T calculator uses the seven point five percent statutory rate. Enter taxable supplies separately from zero-rated or exempt supplies, then enter your claimable input V A T from vendor invoices. In our example, five million naira in taxable supplies multiplied by seven point five percent gives three hundred and seventy-five thousand naira in Output V A T. Subtract one hundred and fifty thousand naira in claimable Input V A T, leaving two hundred and twenty-five thousand naira Net V A T payable to the N R S. If Input V A T exceeds Output V A T, Noryva flags the negative result as an Input V A T credit. Remember: monthly V A T is due on or before the twenty-first of the following month.`,
  },
  {
    slug: '16_global_phases',
    title: 'Nigeria Phases 1–3 & Global Country Profiles',
    text: `Noryva never publishes unverified tax rates. For Nigeria, Phase 1—Personal Income Tax with Rent Relief, Company Income Tax with Development Levy, and V A T—is live now. Phase 2 tools for Withholding Tax, P A Y E payroll, and Capital Gains Tax are marked Coming soon. Phase 3 covers petroleum taxes, which require a specialist. Because country rules stay cleanly isolated, you can also switch between six calculator profiles: Nigeria, Ghana, United Kingdom, Canada, China, and the United States.`,
  },
  {
    slug: '17_calendar',
    title: 'Deadline Calendar, Reminders & .ics Export',
    text: `Open Reports and Calendar to keep ahead of statutory filing dates. Nigeria defaults include monthly P A Y E remittance by the tenth, monthly V A T and Withholding Tax returns by the twenty-first, the annual employer Form H 1 on January thirty-first, and Company Income Tax returns within six months of year-end. You can add custom reminders with private draft auto-save right below the table. Click Download dot I C S File to import your entire tax calendar straight into Google Calendar, Apple Calendar, or Outlook.`,
  },
  {
    slug: '18_reports_plans',
    title: 'Reports, Ask a Tax Expert, AI Assistant & Plans',
    text: `Inside Reports and Calendar, download a Tax-Ready Report Pack anytime. P D F exports are included on all plans including the Free Trial with three free tries. Monthly unlocks the spreadsheet workspace, C S V exports, and one hundred and fifty A I questions. Quarterly adds six hundred questions, P N G exports, advanced graphs, and Ghana rules. Yearly adds three thousand questions, annual reports, priority support, and all supported countries. Ask a Tax Expert is previewed as Coming soon. For help anytime, use the floating A I assistant, visit slash help, or share private Feedback at slash feedback.`,
  },
  {
    slug: '19_security_outro',
    title: '30-Minute Auto-Logout, Resume & Wrap-Up',
    text: `Finally, let's check session security. After thirty minutes without activity, Noryva signs you out and redirects to login with: You were signed out due to inactivity. One minute beforehand, a warning dialog lets you click Stay signed in or Log out. Activity syncs across all open browser tabs, and reopening a tab after thirty minutes away checks the clock before showing the workspace. An inactivity timeout keeps your last page, tab, and unfinished drafts ready to resume—whereas clicking explicit Log out clears your drafts for privacy and returns you to the homepage. Thanks for watching this complete Noryva walkthrough! Email ayomidelee11 at gmail dot com with any questions, and always verify tax estimates before filing.`,
  },
];

// 5 clean batches of 4 chapters each = ONLY 5 calls to gemini-3.8-flash-tts!
const BATCH_SIZE = 4;

function getDuration(filePath) {
  const out = execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    filePath,
  ]).toString().trim();
  return parseFloat(out);
}

// Detect all silence midpoints in a WAV file
function detectSilences(wavPath, noiseDb = '-36dB', minDur = 0.65) {
  const out = execFileSync('ffmpeg', [
    '-i', wavPath,
    '-af', `silencedetect=noise=${noiseDb}:d=${minDur}`,
    '-f', 'null',
    '-',
  ], { stdio: ['ignore', 'ignore', 'pipe'] }).toString();

  // Wait: ffmpeg writes silencedetect to stderr! Capture stderr explicitly.
  return out;
}

function getSilencePoints(wavPath, noiseDb = '-35dB', minDur = 0.55) {
  let stderr = '';
  try {
    execFileSync('ffmpeg', [
      '-i', wavPath,
      '-af', `silencedetect=noise=${noiseDb}:d=${minDur}`,
      '-f', 'null',
      '-',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    // shouldn't fail, ignore
    stderr = e.stderr ? e.stderr.toString() : '';
  }
  // Actually spawnSync captures stderr cleanly even on exit code 0!
  return stderr;
}

import { spawnSync } from 'node:child_process';
function findSilences(wavPath, noiseDb = '-34dB', minDur = 0.5) {
  const res = spawnSync('ffmpeg', [
    '-hide_banner',
    '-i', wavPath,
    '-af', `silencedetect=noise=${noiseDb}:d=${minDur}`,
    '-f', 'null',
    '-',
  ], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
  const text = (res.stderr || '') + (res.stdout || '');
  const silences = [];
  let start = null;
  for (const line of text.split('\n')) {
    const ms = line.match(/silence_start:\s*([0-9.]+)/);
    const me = line.match(/silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)/);
    if (ms) start = parseFloat(ms[1]);
    if (me && start !== null) {
      const end = parseFloat(me[1]);
      const dur = parseFloat(me[2]);
      silences.push({ start, end, dur, mid: (start + end) / 2 });
      start = null;
    }
  }
  return silences;
}

async function generateBatchWav(batchIndex, batchChapters) {
  const wavPath = path.join(BATCH_DIR, `batch_${batchIndex}.wav`);
  if (fs.existsSync(wavPath) && fs.statSync(wavPath).size > 20000) {
    console.log(`  ↺ using cached ${path.basename(wavPath)}`);
    return wavPath;
  }

  // Send each chapter as its own text block with clear pause instruction so TTS inserts clean natural pauses
  const inputBlocks = batchChapters.map((ch, idx) => ({
    type: 'text',
    text: idx < batchChapters.length - 1 ? `${ch.text} ... ...` : ch.text,
    annotations: [
      {
        type: 'speech_metadata',
        style: 'Warm, calm, articulate product tutorial narrator. Speak clearly at a steady, easy-to-follow pace. Pause for two full seconds between sections.',
      },
    ],
  }));

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-tts',
    input: inputBlocks,
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [{ language: 'en-US', voice: 'Kore' }],
    },
    store: false,
  });

  const b64 = interaction.output_audio?.data;
  if (!b64) {
    throw new Error(`No audio data returned for batch ${batchIndex}`);
  }
  const buf = Buffer.from(b64, 'base64');
  fs.writeFileSync(wavPath, buf);
  console.log(`  ✓ generated batch_${batchIndex}.wav (${(buf.length / 1024 / 1024).toFixed(2)} MB)`);
  return wavPath;
}

// Split a batch WAV cleanly into `count` chapter WAVs near proportional word positions, snapping to longest nearby silence
function splitBatchWav(wavPath, batchChapters) {
  const totalDur = getDuration(wavPath);
  const count = batchChapters.length;
  const wordCounts = batchChapters.map((c) => c.text.trim().split(/\s+/).length);
  const totalWords = wordCounts.reduce((a, b) => a + b, 0);

  // Expected boundary times proportional to words
  const expected = [];
  let acc = 0;
  for (let i = 0; i < count - 1; i++) {
    acc += wordCounts[i];
    expected.push((acc / totalWords) * totalDur);
  }

  let silences = findSilences(wavPath, '-34dB', 0.45);
  if (silences.length < count - 1) {
    silences = findSilences(wavPath, '-28dB', 0.25);
  }

  const cuts = [0];
  let lastCut = 0;
  for (let i = 0; i < expected.length; i++) {
    const target = expected[i];
    const windowLow = Math.max(lastCut + 8, target - 14);
    const windowHigh = Math.min(totalDur - 8, target + 14);
    const candidates = silences.filter((s) => s.mid >= windowLow && s.mid <= windowHigh);
    let best = target;
    if (candidates.length > 0) {
      // Score: strongly prefer longer silence close to expected word proportion
      candidates.sort((a, b) => {
        const scoreA = a.dur * 8 - Math.abs(a.mid - target) * 0.35;
        const scoreB = b.dur * 8 - Math.abs(b.mid - target) * 0.35;
        return scoreB - scoreA;
      });
      best = candidates[0].mid;
    }
    cuts.push(best);
    lastCut = best;
  }
  cuts.push(totalDur);

  console.log(`    split ${path.basename(wavPath)} (${totalDur.toFixed(1)}s) at:`, cuts.map((x) => x.toFixed(1)).join(' | '), `(silences found: ${silences.length})`);

  const outPaths = [];
  for (let i = 0; i < count; i++) {
    const ch = batchChapters[i];
    const start = cuts[i];
    const dur = Math.max(1, cuts[i + 1] - start);
    const outWav = path.join(AUDIO_DIR, `${ch.slug}.wav`);
    execFileSync('ffmpeg', [
      '-y',
      '-ss', start.toFixed(3),
      '-t', dur.toFixed(3),
      '-i', wavPath,
      '-c:a', 'pcm_s16le',
      '-ar', '24000',
      '-ac', '1',
      outWav,
    ], { stdio: 'pipe' });
    outPaths.push({ ...ch, wav: outWav, audioDur: getDuration(outWav) });
  }
  return outPaths;
}

async function main() {
  const onlyBatch = process.env.BATCH_ONLY ? Number(process.env.BATCH_ONLY) : null;
  const batches = [];
  for (let i = 0; i < CHAPTERS.length; i += BATCH_SIZE) {
    batches.push(CHAPTERS.slice(i, i + BATCH_SIZE));
  }
  console.log(`Generating ${batches.length} narration batches on gemini-3.8-flash-tts (voice: Kore)...`);

  const allSegments = [];
  for (let b = 0; b < batches.length; b++) {
    if (onlyBatch && b + 1 !== onlyBatch) continue;
    const wavPath = await generateBatchWav(b + 1, batches[b]);
    const split = splitBatchWav(wavPath, batches[b]);
    for (const s of split) {
      console.log(`    ✓ ${s.slug}.wav (${s.audioDur.toFixed(1)}s)`);
      allSegments.push(s);
    }
  }

  if (onlyBatch) {
    console.log(`BATCH_ONLY=${onlyBatch} complete.`);
    return;
  }

  console.log(`\nEncoding ${allSegments.length} Full HD 1080p synchronized MP4 segments...`);
  const FPS = 24;
  const PAD_END = 0.7;
  const concatLines = [];
  const manifest = [];
  let cursor = 0;

  for (const s of allSegments) {
    const pngPath = path.join(SLIDE_DIR, `${s.slug}.png`);
    if (!fs.existsSync(pngPath)) throw new Error(`Missing slide PNG: ${pngPath}`);
    const segDur = +(s.audioDur + PAD_END).toFixed(2);
    const fadeOutStart = Math.max(0, +(segDur - 0.35).toFixed(2));
    const segPath = path.join(SEG_DIR, `${s.slug}.mp4`);

    execFileSync('ffmpeg', [
      '-y',
      '-loop', '1',
      '-framerate', String(FPS),
      '-i', pngPath,
      '-i', s.wav,
      '-filter_complex',
      `[0:v]format=yuv420p,setsar=1,fade=t=in:st=0:d=0.35,fade=t=out:st=${fadeOutStart}:d=0.35[v];[1:a]aresample=48000,loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=${PAD_END},atrim=0:${segDur},afade=t=in:st=0:d=0.06,afade=t=out:st=${Math.max(0, +(segDur - 0.12).toFixed(2))}:d=0.12[a]`,
      '-map', '[v]',
      '-map', '[a]',
      '-t', String(segDur),
      '-c:v', 'libx264',
      '-tune', 'stillimage',
      '-preset', 'veryfast',
      '-crf', '23',
      '-pix_fmt', 'yuv420p',
      '-r', String(FPS),
      '-c:a', 'aac',
      '-b:a', '128k',
      '-ar', '48000',
      '-ac', '2',
      segPath,
    ], { stdio: 'pipe' });

    const startSec = Math.round(cursor);
    const mm = String(Math.floor(startSec / 60)).padStart(2, '0');
    const ss = String(startSec % 60).padStart(2, '0');
    manifest.push({ slug: s.slug, title: s.title, startSec, label: `${mm}:${ss}`, duration: +segDur.toFixed(1) });
    concatLines.push(`file '${segPath}'`);
    cursor += segDur;
    console.log(`  ✓ segment ${s.slug}.mp4 (${mm}:${ss}, ${segDur.toFixed(1)}s)`);
  }

  const listPath = path.join(WORK_DIR, 'concat_v2.txt');
  fs.writeFileSync(listPath, concatLines.join('\n'));
  const finalMp4 = path.join(OUT_DIR, 'noryva-a-to-z-walkthrough.mp4');
  execFileSync('ffmpeg', [
    '-y',
    '-f', 'concat',
    '-safe', '0',
    '-i', listPath,
    '-c', 'copy',
    '-movflags', '+faststart',
    finalMp4,
  ], { stdio: 'pipe' });

  fs.copyFileSync(path.join(SLIDE_DIR, '00_welcome.png'), path.join(OUT_DIR, 'noryva-walkthrough-poster.png'));
  fs.writeFileSync(path.join(WORK_DIR, 'chapters_v2.json'), JSON.stringify(manifest, null, 2));

  const sizeMb = (fs.statSync(finalMp4).size / (1024 * 1024)).toFixed(2);
  const totalDur = getDuration(finalMp4);
  const totalMin = Math.floor(totalDur / 60);
  const totalSec = Math.round(totalDur % 60);
  console.log(`\nALL DONE! ${finalMp4}`);
  console.log(`Size: ${sizeMb} MB | Duration: ${totalMin}m ${String(totalSec).padStart(2, '0')}s (${totalDur.toFixed(1)}s)`);
  console.log('CHAPTERS:');
  console.log(JSON.stringify(manifest, null, 2));
}

main().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
