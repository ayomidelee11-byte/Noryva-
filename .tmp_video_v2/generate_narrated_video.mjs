import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { GoogleGenAI } from '@google/genai';

const W = 1920;
const H = 1080;
const FPS = 24;
const PAD_END_SEC = 1.1; // Natural breathing pause after narration finishes
const FONT_REG = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';

const OUT_DIR = path.resolve('public/videos');
const WORK_DIR = path.resolve('.tmp_video_v2');
const SLIDE_DIR = path.join(WORK_DIR, 'slides');
const AUDIO_DIR = path.join(WORK_DIR, 'audio');
const SEG_DIR = path.join(WORK_DIR, 'segments');

for (const d of [OUT_DIR, SLIDE_DIR, AUDIO_DIR, SEG_DIR]) {
  fs.mkdirSync(d, { recursive: true });
}

if (!process.env.GEMINI_API_KEY) {
  throw new Error('GEMINI_API_KEY is not set in environment.');
}

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function esc(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

class Canvas {
  constructor(dark = false) {
    this.dark = dark;
    this.cmds = [];
    this.bg = dark ? '#0D1326' : '#F6F7F2';
    this.card = dark ? '#18213F' : '#FFFFFF';
    this.cardSub = dark ? '#1F2A4E' : '#F1F3EC';
    this.text = dark ? '#FFFFFF' : '#111418';
    this.muted = dark ? '#AEB6D0' : '#5B616E';
    this.border = dark ? 'rgba(255,255,255,0.12)' : 'rgba(17,20,24,0.10)';
    this.danger = dark ? '#FB7185' : '#C4211D';
    this.lime = '#CCFF33';
    this.grid = dark ? 'rgba(255,255,255,0.035)' : 'rgba(17,20,24,0.04)';
  }

  fillBg() {
    this.cmds.push(`fill '${this.bg}'`, 'stroke none', `rectangle 0,0 ${W},${H}`);
    this.cmds.push(`stroke '${this.grid}'`, 'stroke-width 1');
    for (let x = 80; x < W; x += 80) this.cmds.push(`line ${x},0 ${x},${H}`);
    for (let y = 80; y < H; y += 80) this.cmds.push(`line 0,${y} ${W},${y}`);
    this.cmds.push('stroke none');
    return this;
  }

  rect(x, y, w, h, r = 0, fill = '#FFFFFF', stroke = null, sw = 1) {
    this.cmds.push(`fill '${fill}'`);
    if (stroke && sw > 0) this.cmds.push(`stroke '${stroke}'`, `stroke-width ${sw}`);
    else this.cmds.push('stroke none');
    if (r > 0) this.cmds.push(`roundrectangle ${x},${y} ${x + w},${y + h} ${r},${r}`);
    else this.cmds.push(`rectangle ${x},${y} ${x + w},${y + h}`);
    this.cmds.push('stroke none');
    return this;
  }

  cardBox(x, y, w, h, r = 24, fill = null) {
    const sh = this.dark ? 'rgba(3,7,18,0.42)' : 'rgba(17,20,24,0.05)';
    this.rect(x + 2, y + 8, w, h, r, sh);
    this.rect(x, y, w, h, r, fill || this.card, this.border, 1.5);
    return this;
  }

  circle(cx, cy, radius, fill = '#CCFF33', stroke = null, sw = 1) {
    this.cmds.push(`fill '${fill}'`);
    if (stroke && sw > 0) this.cmds.push(`stroke '${stroke}'`, `stroke-width ${sw}`);
    else this.cmds.push('stroke none');
    this.cmds.push(`circle ${cx},${cy} ${cx + radius},${cy}`, 'stroke none');
    return this;
  }

  line(x1, y1, x2, y2, stroke = '#111418', sw = 2) {
    this.cmds.push('fill none', `stroke '${stroke}'`, `stroke-width ${sw}`, `line ${x1},${y1} ${x2},${y2}`, 'stroke none');
    return this;
  }

  t(str, x, y, size = 22, color = null, bold = false) {
    const font = bold ? FONT_BOLD : FONT_REG;
    this.cmds.push(
      'push graphic-context',
      `font '${font}'`,
      `font-size ${size}`,
      `fill '${color || this.text}'`,
      'stroke none',
      'gravity NorthWest',
      `text ${x},${y} '${esc(str)}'`,
      'pop graphic-context'
    );
    return this;
  }

  tCenteredInBox(str, x, y, boxW, size = 18, color = '#111418', bold = true) {
    const s = String(str);
    const estW = Array.from(s).reduce((acc, ch) => {
      if (ch === ' ') return acc + size * 0.32;
      if ('ilI.,:!·|()'.includes(ch)) return acc + size * 0.34;
      if ('MW@#%&₦–—'.includes(ch)) return acc + size * 0.90;
      if (ch >= 'A' && ch <= 'Z') return acc + size * (bold ? 0.72 : 0.66);
      return acc + size * (bold ? 0.62 : 0.57);
    }, 0);
    const tx = Math.round(x + Math.max(10, (boxW - estW) / 2));
    this.t(s, tx, y, size, color, bold);
    return this;
  }

  pill(x, y, w, h, label, bg = '#CCFF33', fg = '#111418', size = 16, bold = true) {
    this.rect(x, y, w, h, Math.round(h / 2), bg);
    const ty = y + Math.round((h - size * 1.18) / 2);
    this.tCenteredInBox(label, x, ty, w, size, fg, bold);
    return this;
  }

  brandMark(x, y, dark = null) {
    const isDark = dark === null ? this.dark : dark;
    this.rect(x, y, 42, 42, 12, '#CCFF33');
    this.rect(x + 11, y + 11, 5, 20, 2, '#111418');
    this.rect(x + 26, y + 11, 5, 20, 2, '#111418');
    this.line(x + 14, y + 13, x + 28, y + 29, '#111418', 4.5);
    this.t('NORYVA', x + 54, y + 8, 24, isDark ? '#FFFFFF' : '#111418', true);
  }

  header(idx, total, stepLabel, title, subtitle) {
    this.fillBg();
    this.brandMark(72, 38, this.dark);
    const counterLabel = `CHAPTER ${String(idx).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    this.pill(W - 294, 40, 222, 38, counterLabel, this.dark ? '#1F2A4E' : '#111418', this.dark ? '#CCFF33' : '#FFFFFF', 14, true);
    if (stepLabel) {
      const pw = Math.min(540, Math.max(220, 92 + stepLabel.length * 10.6));
      this.pill(72, 102, pw, 34, stepLabel.toUpperCase(), '#CCFF33', '#111418', 13, true);
    }
    this.t(title, 72, 148, 40, this.text, true);
    if (subtitle) this.t(subtitle, 72, 202, 20, this.muted, false);
    return this;
  }

  footerBar(idx, total, caption, tip = null) {
    const barY = H - 108;
    this.rect(0, barY, W, 108, 0, '#0D1326');
    this.line(0, barY, W, barY, 'rgba(204,255,51,0.35)', 2);
    const progW = Math.round((idx / total) * W);
    this.rect(0, barY, progW, 6, 0, '#CCFF33');
    this.circle(86, barY + 56, 7, '#CCFF33');
    this.t(caption, 112, barY + 34, 20, '#FFFFFF', true);
    if (tip) this.t(tip, 112, barY + 66, 15, '#AEB6D0', false);
    this.t('Narrated Guide  ·  Estimates only', W - 360, barY + 46, 15, '#AEB6D0', false);
    return this;
  }

  bulletItem(x, y, num, head, body, accent = '#CCFF33') {
    this.circle(x + 20, y + 20, 18, accent);
    this.tCenteredInBox(String(num), x + 2, y + 8, 36, 17, '#111418', true);
    this.t(head, x + 52, y + 2, 19, this.text, true);
    const lines = Array.isArray(body) ? body : [body];
    lines.forEach((ln, i) => this.t(ln, x + 52, y + 30 + i * 24, 15.5, this.muted, false));
  }

  drawMiniWorkspace(x, y, w, h, activeId = 'overview') {
    this.cardBox(x, y, w, h, 26, this.dark ? '#121A33' : '#F6F7F2');
    const sbX = x + 16, sbY = y + 16, sbW = 248, sbH = h - 32;
    this.rect(sbX, sbY, sbW, sbH, 22, this.dark ? '#18213F' : '#FFFFFF', this.border, 1.5);
    this.rect(sbX + 20, sbY + 20, 28, 28, 8, '#CCFF33');
    this.rect(sbX + 27, sbY + 27, 3.5, 14, 1, '#111418');
    this.rect(sbX + 37.5, sbY + 27, 3.5, 14, 1, '#111418');
    this.line(sbX + 29, sbY + 28, sbX + 39, sbY + 40, '#111418', 3);
    this.t('NORYVA', sbX + 58, sbY + 22, 18, this.text, true);

    const nav = [
      ['overview', 'Overview'],
      ['income', 'Income'],
      ['expenses', 'Expenses'],
      ['tax', 'Tax Centre'],
      ['receipts', 'Receipt Vault'],
      ['reports', 'Reports & Calendar'],
      ['expert', 'Ask a Tax Expert'],
      ['profile', 'Profile & Settings'],
    ];
    nav.forEach(([id, label], i) => {
      const ny = sbY + 72 + i * 44;
      const isAct = id === activeId;
      if (isAct) this.rect(sbX + 12, ny, sbW - 24, 38, 19, '#CCFF33');
      this.t(label, sbX + 28, ny + 10, 14, isAct ? '#111418' : this.muted, isAct);
      if (id === 'expert') {
        this.pill(sbX + sbW - 64, ny + 9, 44, 20, 'Soon', this.dark ? '#283560' : '#ECEFE4', this.muted, 10, true);
      }
    });

    this.line(sbX + 16, sbY + sbH - 134, sbX + sbW - 16, sbY + sbH - 134, this.border, 1.5);
    this.circle(sbX + 36, sbY + sbH - 104, 16, '#CCFF33');
    this.t('AL', sbX + 26, sbY + sbH - 113, 13, '#111418', true);
    this.t('Ada Lovelace', sbX + 60, sbY + sbH - 118, 13, this.text, true);
    this.t('Profile & Settings', sbX + 60, sbY + sbH - 100, 11, this.muted, false);
    this.t('Return to homepage', sbX + 24, sbY + sbH - 68, 13, this.muted, false);
    this.t('Log out', sbX + 24, sbY + sbH - 40, 13, this.danger, true);

    const mainX = sbX + sbW + 24;
    const mainW = w - sbW - 56;
    this.rect(mainX, sbY, mainW, 54, 18, this.dark ? '#18213F' : '#FFFFFF', this.border, 1);
    this.pill(mainX + 18, sbY + 12, 162, 30, 'NG · 3 free tries', this.dark ? '#1F2A4E' : '#F1F3EC', this.text, 12, true);
    this.rect(mainX + mainW - 148, sbY + 10, 134, 34, 17, this.dark ? '#1F2A4E' : '#111418');
    this.circle(mainX + mainW - 129, sbY + 27, 11, '#CCFF33');
    this.t('AL', mainX + mainW - 136, sbY + 20, 10, '#111418', true);
    this.t('Ada  ▾', mainX + mainW - 108, sbY + 19, 13, '#FFFFFF', true);

    return { mainX, mainY: sbY + 72, mainW, mainH: sbH - 72 };
  }

  save(filename) {
    const pngPath = path.join(SLIDE_DIR, filename);
    execFileSync('convert', [
      '-size', `${W}x${H}`,
      `xc:${this.bg}`,
      '-antialias',
      '-draw', this.cmds.join('\n'),
      pngPath,
    ]);
    return pngPath;
  }
}

const TOTAL = 19; // Chapters 01..19 (+ 00 Welcome intro = 20 narrated slides!)
const chapters = [];

function addChapter(slug, title, narration, builder) {
  chapters.push({ slug, title, narration, builder });
}

// 00: Intro
addChapter(
  '00_welcome',
  'Welcome & What You Will Learn',
  `Welcome to Noryva. In this complete, voice-guided walkthrough, I will take you from your very first visit on the homepage all the way through signing in, setting up your account, tracking daily income and expenses, storing receipts, and calculating taxes accurately step by step. We will cover real worked examples under the Nigeria Tax Act twenty twenty-five, including Personal Income Tax with Rent Relief, the Rent Relief cap for higher earners, Small versus Standard Company Income Tax with the four percent Development Levy, and Value Added Tax. I will also explain our global country rules, filing deadline calendar, downloadable reports, and automatic session security. Please remember throughout this guide that Noryva provides estimates to help you plan clearly—always verify final figures with your tax authority or advisor before filing.`,
  () => {
    const c = new Canvas(true);
    c.fillBg();
    c.circle(1680, 160, 260, 'rgba(204,255,51,0.07)');
    c.circle(260, 900, 220, 'rgba(204,255,51,0.05)');
    c.brandMark(96, 60, true);
    c.pill(96, 178, 492, 42, 'FULL NARRATED A–Z VIDEO WALKTHROUGH', '#CCFF33', '#111418', 14, true);
    c.t('How to Operate Noryva', 96, 250, 72, '#FFFFFF', true);
    c.t('& Master Tax Calculations', 96, 338, 72, '#CCFF33', true);
    c.t('With step-by-step voice guidance covering every page, button, formula, and real worked example.', 96, 444, 24, '#AEB6D0', false);

    const pills = [
      ['01', 'Homepage & Theme'], ['02', 'Create Account'], ['03', 'Sign In & Google'], ['04', 'Password Reset'], ['05', 'Guided Setup'],
      ['06', 'Dashboard Shell'], ['07', 'Profile & Settings'], ['08', 'Income & Drafts'], ['09', 'Receipt Vault'], ['10', 'What Do I Owe?'],
      ['11', 'NG PIT Formula'], ['12', 'PIT Example ₦12M'], ['13', 'Rent Cap ₦18M'], ['14', 'CIT & 4% Dev Levy'], ['15', 'VAT 7.5% Guide'],
      ['16', 'Global & Phases'], ['17', 'Calendar & .ics'], ['18', 'Reports & Plans'], ['19', 'Auto-Logout'],
    ];
    pills.forEach(([num, label], i) => {
      const col = i % 5;
      const row = Math.floor(i / 5);
      const px = 96 + col * 348;
      const py = 530 + row * 72;
      c.rect(px, py, 328, 54, 16, '#18213F', 'rgba(255,255,255,0.12)', 1.5);
      c.pill(px + 10, py + 11, 46, 32, num, '#CCFF33', '#111418', 13, true);
      c.t(label, px + 68, py + 16, 16, '#FFFFFF', true);
    });
    c.footerBar(0, TOTAL, 'Narrated Full HD 1080p Guide  ·  20 detailed chapters covering A–Z operation & tax math.', 'Tip: Use the chapter index below the video player to jump directly to any topic.');
    return c.save('00_welcome.png');
  }
);

// 01: Homepage & Navigation
addChapter(
  '01_homepage',
  'Homepage, Theme Switch & Navigation',
  `Let's start on the Noryva homepage. At the top, you will see the floating rounded navigation bar with quick links to Features, the Tax Calculator, Pricing, and Help. On the right side of that bar is the theme switch—click it anytime to toggle between the crisp Light view and the Midnight Lime dark view. Your choice is saved automatically in your browser so Noryva remembers how you like to work. Right behind the hero section, you can preview example income, expense, and estimated tax cards, clearly labeled as Example so you never confuse them with live account figures. If you want to test tax rules without signing in first, click Try Calculator or visit slash tax directly. At the bottom of the site, the footer provides direct access to Feedback, Privacy Policy, Terms, an estimates-only notice, and support email ayomidelee11 at gmail dot com. When you are ready to save your real numbers, click Log in to go to the sign-in screen.`,
  () => {
    const c = new Canvas(false);
    c.header(1, TOTAL, 'Part A · Getting Started', 'Homepage, Theme Switch & Main Routes', 'Explore Noryva in Light or Midnight Lime view, jump straight to the calculator, or sign in.');

    c.cardBox(72, 260, 1140, 654, 26);
    c.rect(72, 260, 1140, 50, 0, '#111418');
    c.circle(106, 285, 7, '#FB7185');
    c.circle(130, 285, 7, '#FBBF24');
    c.circle(154, 285, 7, '#CCFF33');
    c.pill(198, 271, 520, 28, 'https://noryvawebsite.vercel.app', 'rgba(255,255,255,0.12)', '#FFFFFF', 13, false);

    c.cardBox(118, 336, 1048, 66, 33);
    c.rect(142, 351, 36, 36, 10, '#CCFF33');
    c.t('NORYVA', 190, 357, 20, '#111418', true);
    c.t('Features', 380, 360, 16, '#5B616E', true);
    c.t('Tax Calculator', 490, 360, 16, '#5B616E', true);
    c.t('Pricing', 652, 360, 16, '#5B616E', true);
    c.t('Help', 748, 360, 16, '#5B616E', true);
    c.pill(834, 351, 134, 36, 'Light / Dark', '#F1F3EC', '#111418', 13, true);
    c.pill(982, 351, 160, 36, 'Log in  →', '#111418', '#FFFFFF', 14, true);

    c.t('Track Income, Expenses', 132, 448, 44, '#111418', true);
    c.t('& Estimate Your Taxes', 132, 502, 44, '#111418', true);
    c.t('Built for Nigeria first — structured for global tax rules.', 132, 568, 20, '#5B616E', false);
    c.pill(132, 616, 224, 52, 'Start Free Trial', '#CCFF33', '#111418', 16, true);
    c.pill(374, 616, 214, 52, 'Try Calculator', '#111418', '#FFFFFF', 16, true);

    c.cardBox(740, 438, 384, 106, 20, '#F6F7F2');
    c.t('Income (Example)', 768, 456, 14, '#5B616E', true);
    c.t('₦12,000,000', 768, 484, 30, '#111418', true);
    c.cardBox(740, 560, 384, 106, 20, '#F6F7F2');
    c.t('Estimated Tax (Example)', 768, 578, 14, '#5B616E', true);
    c.t('₦1,687,200', 768, 606, 30, '#C4211D', true);

    c.rect(118, 718, 1048, 160, 22, '#0D1326');
    c.t('NORYVA', 154, 760, 36, '#FFFFFF', true);
    c.t('Footer:  Feedback  ·  Help  ·  Privacy Policy  ·  Terms  ·  ayomidelee11@gmail.com', 154, 818, 16, '#AEB6D0', false);
    c.pill(878, 756, 246, 38, 'Estimates only notice', '#CCFF33', '#111418', 13, true);

    c.cardBox(1250, 260, 598, 654, 26);
    c.t('Key Website Routes', 1290, 298, 26, '#111418', true);
    const routes = [
      ['/', 'Landing page, features, pricing & FAQ'],
      ['/tax', 'Direct jump to public tax calculator'],
      ['/login', 'Email, Google Sign-In & Create Account'],
      ['/forgot-password', 'Request a secure password reset link'],
      ['/reset-password', 'Set new password from email link'],
      ['/workspace', 'Private dashboard & Phase 1 suite'],
      ['/help', 'Beginner guides, checklist & FAQ'],
      ['/feedback', 'Suggestion, Problem or Praise form'],
      ['/privacy · /terms', 'Legal, data & feedback disclosures'],
    ];
    routes.forEach(([r, d], i) => {
      const ry = 352 + i * 58;
      c.pill(1290, ry, 212, 34, r, i === 2 || i === 5 ? '#CCFF33' : '#F1F3EC', '#111418', 13, true);
      c.t(d, 1518, ry + 8, 14, '#5B616E', false);
    });
    c.footerBar(1, TOTAL, 'Use the floating navbar to switch theme, jump to /tax, or open /login.', 'Sample figures on the homepage are labeled "Example" so they stay distinct from your real data.');
    return c.save('01_homepage.png');
  }
);

// 02: Create Account & Email Confirmation
addChapter(
  '02_create_account',
  'Creating an Account & Email Verification',
  `To create a new Noryva account, go to slash login and click the Create Account tab at the top of the card. Enter your full display name, your email address, and choose a password of at least six characters. Next, select your account type: pick Individual if you earn a salary, freelance, or want personal income tax and rent relief calculations—or pick M S M E slash Small Business if you track company turnover, development levy, and V A T. Also pick your primary country and default currency; Nigeria and Nigerian naira are selected by default, and you can change them anytime later. After submitting, Noryva sends a confirmation code to your email inbox. Enter that code right on the login screen to activate your account. If the email takes a moment or expires, click Resend Code. Once confirmed, log in and your Free Trial automatically begins with three free tries for Nigeria.`,
  () => {
    const c = new Canvas(false);
    c.header(2, TOTAL, 'Part B · Account Access', 'Creating an Account & Email Verification (/login)', 'Choose Individual or MSME / Small Business, verify your email code, and start your Free Trial.');

    c.cardBox(72, 260, 760, 654, 28);
    c.rect(112, 298, 680, 52, 26, '#F1F3EC');
    c.pill(118, 304, 330, 40, 'Sign In', '#F1F3EC', '#5B616E', 15, true);
    c.pill(456, 304, 330, 40, 'Create Account', '#111418', '#FFFFFF', 15, true);

    const fields = [
      ['Display Name', 'Ada Lovelace'],
      ['Email Address', 'ada@example.com'],
      ['Password (min 6 characters)', '••••••••••••'],
      ['Account Type', 'Individual  /  MSME / Small Business'],
      ['Country & Currency', 'Nigeria (NG)  ·  NGN (₦)'],
    ];
    fields.forEach(([lbl, val], i) => {
      const fy = 376 + i * 82;
      c.t(lbl, 112, fy, 14, '#111418', true);
      c.rect(112, fy + 26, 680, 44, 12, '#F6F7F2', 'rgba(17,20,24,0.16)', 1.5);
      c.t(val, 132, fy + 38, 16, '#111418', false);
    });
    c.pill(112, 804, 680, 52, 'Create Account & Send Verification Code', '#CCFF33', '#111418', 16, true);
    c.tCenteredInBox('Already verified? Switch back to Sign In above', 112, 870, 680, 14, '#5B616E', false);

    c.cardBox(870, 260, 978, 654, 28);
    c.t('Step-by-Step Verification', 914, 300, 26, '#111418', true);
    c.bulletItem(914, 366, 1, 'Fill In Your Details', ['Enter name, email, and a password with at least 6 characters.']);
    c.bulletItem(914, 446, 2, 'Pick Individual or MSME / Small Business', ['You can switch modes anytime inside Profile & Settings later.']);
    c.bulletItem(914, 526, 3, 'Enter the Email Confirmation Code', ['Check your inbox for the verification code and enter it on screen.', 'Unverified email accounts are kept paused until confirmed.']);
    c.bulletItem(914, 622, 4, 'Didn’t Receive the Code?', ['Click "Resend confirmation code" directly below the input box.']);
    c.bulletItem(914, 702, 5, 'Start With Your Free Trial', ['Once confirmed, sign in to receive 3 free tries for Nigeria right away.']);

    c.rect(914, 790, 886, 86, 18, '#0D1326');
    c.pill(942, 814, 118, 38, 'SECURITY', '#CCFF33', '#111418', 13, true);
    c.t('After confirming your email, Noryva shows "Account confirmed. Please log in."', 1082, 810, 16, '#FFFFFF', true);
    c.t('and creates your private workspace profile and free-trial balance automatically.', 1082, 838, 15, '#AEB6D0', false);
    c.footerBar(2, TOTAL, 'Switch to "Create Account" on /login, verify your email code, and unlock your Free Trial.', 'Tip: Check spam or promotions if the confirmation email does not appear within a minute.');
    return c.save('02_create_account.png');
  }
);

// 03: Sign In & Google Login
addChapter(
  '03_sign_in',
  'Signing In with Email or Google',
  `Once your account is confirmed, signing in is simple. On slash login, stay on the Sign In tab, enter your email address and password, and use the Show toggle if you want to verify what you typed before submitting. Click Log in to Workspace to enter your private dashboard. If you prefer faster access without managing a separate password, click Sign in with Google below the divider. Google sign-in verifies your identity securely and provisions your profile, free-trial wallet, and plan automatically on your first visit. Better yet, whether you sign in with email or Google, Noryva automatically returns you to the last safe internal page and workspace tab you were viewing before you left—so you never have to hunt back to where you stopped.`,
  () => {
    const c = new Canvas(false);
    c.header(3, TOTAL, 'Part B · Account Access', 'Signing In with Email or Google (/login)', 'Fast, secure access that resumes the exact page and workspace tab you last used.');

    c.cardBox(72, 260, 760, 654, 28);
    c.rect(112, 300, 680, 52, 26, '#F1F3EC');
    c.pill(118, 306, 330, 40, 'Sign In', '#111418', '#FFFFFF', 15, true);
    c.pill(456, 306, 330, 40, 'Create Account', '#F1F3EC', '#5B616E', 15, true);

    c.t('Email address', 112, 386, 15, '#111418', true);
    c.rect(112, 416, 680, 54, 14, '#F6F7F2', 'rgba(17,20,24,0.16)', 1.5);
    c.t('ada@example.com', 132, 432, 18, '#111418', false);

    c.t('Password', 112, 494, 15, '#111418', true);
    c.rect(112, 524, 680, 54, 14, '#F6F7F2', 'rgba(17,20,24,0.16)', 1.5);
    c.t('••••••••••••', 132, 540, 18, '#111418', false);
    c.t('Show', 722, 541, 14, '#5B616E', true);

    c.t('Forgot password?', 112, 594, 15, '#111418', true);
    c.line(112, 616, 258, 616, '#111418', 1.5);

    c.pill(112, 646, 680, 56, 'Log in to Workspace', '#CCFF33', '#111418', 17, true);
    c.tCenteredInBox('—  or continue with  —', 112, 720, 680, 14, '#5B616E', false);
    c.rect(112, 756, 680, 54, 27, '#FFFFFF', 'rgba(17,20,24,0.18)', 1.5);
    c.tCenteredInBox('G   Sign in with Google', 112, 772, 680, 16, '#111418', true);
    c.rect(112, 834, 680, 50, 14, '#F1F3EC');
    c.tCenteredInBox('Resumes your last safe page & tab automatically', 112, 850, 680, 14, '#111418', true);

    c.cardBox(870, 260, 978, 654, 28);
    c.t('What Happens When You Sign In', 914, 300, 26, '#111418', true);
    c.bulletItem(914, 370, 1, 'Profile & Wallet Check', ['Loads your saved profile, country, currency, plan limits', 'and free-trial balance safely from your account.']);
    c.bulletItem(914, 468, 2, 'Email Confirmation Guard', ['Unconfirmed email accounts cannot skip verification—', 'you are guided straight back to the code entry step.']);
    c.bulletItem(914, 566, 3, 'Safe Resume Redirect', ['Returns you to your last allowed internal page and tab', '(such as Tax Centre, Receipt Vault, or Reports).', 'External URLs and admin paths are strictly blocked.']);
    c.bulletItem(914, 682, 4, 'One-Click Google Option', ['No separate password to remember. Also resumes your', 'saved workspace tab on both popup and redirect sign-in.']);

    c.footerBar(3, TOTAL, 'Log in with Email + Password or click "Sign in with Google" to open your workspace.', 'Both methods restore your last safe internal page and active tab automatically.');
    return c.save('03_sign_in.png');
  }
);

// 04: Forgot Password & Reset Password
addChapter(
  '04_forgot_reset',
  'Forgot Password & Secure Password Reset',
  `If you ever forget your password, click the Forgot password link right below the password box on the login page. That takes you to slash forgot-password. Enter your email address—capital letters and extra spaces are ignored automatically. Behind the scenes, Noryva checks your email safely on the server with rate limiting of five attempts every fifteen minutes per I P address, without ever exposing a user list to the browser. You will see one of three clear messages: if the email is registered and the email sends, it says "We have sent a reset link to your email." If it is not registered, nothing is sent and it shows "This email hasn't been registered" alongside a helpful Create account link. If email sending fails, you see "We couldn't send the link. Please try again later." When you click the link in your email, slash reset-password opens with New password and Confirm password boxes plus show and hide toggles. You will stay on that page until you save your new password—never skipped to the workspace early. Once updated, Noryva signs you out and sends you back to login with the message "Password updated. Please log in."`,
  () => {
    const c = new Canvas(false);
    c.header(4, TOTAL, 'Part B · Account Recovery', 'Forgot Password & Secure Reset Flow', 'Server-side checked email lookup (rate limited), dedicated /reset-password, and clean sign-out.');

    c.cardBox(72, 268, 560, 636, 26);
    c.pill(108, 304, 232, 34, '1. /forgot-password', '#CCFF33', '#111418', 13, true);
    c.t('Request Reset Link', 108, 356, 26, '#111418', true);
    c.rect(108, 416, 488, 50, 14, '#F6F7F2', 'rgba(17,20,24,0.16)', 1.5);
    c.t('user@example.com', 128, 430, 17, '#111418', false);
    c.pill(108, 486, 488, 48, 'Send Reset Link', '#111418', '#FFFFFF', 15, true);

    c.t('Exact messages shown:', 108, 564, 15, '#5B616E', true);
    c.rect(108, 598, 488, 72, 14, '#E8F7C8');
    c.t('Registered email:', 126, 610, 13, '#111418', true);
    c.t('"We\'ve sent a reset link to your email."', 126, 634, 14, '#111418', false);

    c.rect(108, 684, 488, 86, 14, 'rgba(196,33,29,0.09)');
    c.t('Not registered (no email sent):', 126, 696, 13, '#C4211D', true);
    c.t('"This email hasn\'t been registered."', 126, 720, 14, '#111418', false);
    c.t('+ "Create account" link (prefills email)', 126, 744, 13, '#5B616E', true);

    c.rect(108, 784, 488, 82, 14, '#F1F3EC');
    c.t('If email sending fails:', 126, 796, 13, '#111418', true);
    c.t('"We couldn\'t send the link. Please try', 126, 820, 14, '#5B616E', false);
    c.t('again later."', 126, 842, 14, '#5B616E', false);

    c.t('→', 645, 560, 40, '#111418', true);

    c.cardBox(698, 268, 560, 636, 26);
    c.pill(734, 304, 232, 34, '2. /reset-password', '#CCFF33', '#111418', 13, true);
    c.t('Set New Password', 734, 356, 26, '#111418', true);
    c.t('New password (min 6 characters)', 734, 410, 14, '#111418', true);
    c.rect(734, 436, 488, 50, 14, '#F6F7F2', 'rgba(17,20,24,0.16)', 1.5);
    c.t('••••••••••', 754, 450, 17, '#111418', false);
    c.t('Show', 1152, 451, 14, '#5B616E', true);

    c.t('Confirm password', 734, 510, 14, '#111418', true);
    c.rect(734, 536, 488, 50, 14, '#F6F7F2', 'rgba(17,20,24,0.16)', 1.5);
    c.t('••••••••••', 754, 550, 17, '#111418', false);
    c.t('Show', 1152, 551, 14, '#5B616E', true);

    c.pill(734, 616, 488, 52, 'Update Password', '#CCFF33', '#111418', 16, true);
    c.t('Expired or already-used link?', 734, 704, 15, '#111418', true);
    c.t('Displays a clear notice with a one-click', 734, 732, 15, '#5B616E', false);
    c.t('button to request a brand-new link.', 734, 756, 15, '#5B616E', false);
    c.t('Stays on /reset-password until saved —', 734, 808, 14, '#C4211D', true);
    c.t('never redirects early to /workspace.', 734, 832, 14, '#C4211D', false);

    c.t('→', 1271, 560, 40, '#111418', true);

    c.cardBox(1324, 268, 524, 636, 26, '#0D1326');
    c.pill(1360, 304, 232, 34, '3. Back to /login', '#CCFF33', '#111418', 13, true);
    c.t('Signed Out Cleanly', 1360, 356, 26, '#FFFFFF', true);
    c.rect(1360, 422, 452, 86, 18, '#18213F', 'rgba(204,255,51,0.35)', 1.5);
    c.t('Login screen notice:', 1384, 438, 13, '#CCFF33', true);
    c.t('"Password updated. Please log in."', 1384, 466, 17, '#FFFFFF', true);

    c.t('Built-in protections:', 1360, 550, 16, '#FFFFFF', true);
    c.t('✓  Email check runs strictly on server', 1360, 592, 15, '#AEB6D0', false);
    c.t('✓  Ignores capitals & extra spaces', 1360, 630, 15, '#AEB6D0', false);
    c.t('✓  Rate limit: 5 tries / 15 min / IP', 1360, 668, 15, '#AEB6D0', false);
    c.t('✓  Never leaks user list to browser', 1360, 706, 15, '#AEB6D0', false);
    c.t('✓  noindex header on reset routes', 1360, 744, 15, '#AEB6D0', false);
    c.t('✓  Works opened directly on Vercel', 1360, 782, 15, '#AEB6D0', false);
    c.footerBar(4, TOTAL, 'Click "Forgot password?" on /login, use the emailed link, and log back in with your new password.', 'Server-side lookup protects accounts with rate limiting while giving clear feedback.');
    return c.save('04_forgot_reset.png');
  }
);

// 05: Guided Setup
addChapter(
  '05_guided_setup',
  'Guided Setup: Individual vs Business Mode',
  `When you enter the workspace for the first time, Noryva opens a short three-step Guided Setup dialog. First, choose whether you are using Noryva as an Individual or as a Business. Individual mode puts Personal Income Tax, salary and freelance earnings, pension deductions, and Rent Relief front and center. Business mode prioritizes Company Income Tax, the small-company exemption check, the unified four percent Development Levy, and seven point five percent V A T. Next, confirm your primary country—Nigeria is selected by default—and your default currency. That single choice automatically loads the matching statutory deadlines, worked examples, and currency formatting across the whole workspace. If you want to skip setup for now, you can—and whenever your situation changes, just click the top-right profile menu and reopen Guided Setup without losing a single saved record.`,
  () => {
    const c = new Canvas(false);
    c.header(5, TOTAL, 'Part C · Setup & Personalization', 'Guided Setup: Individual or Business Mode', 'A quick 3-step onboarding modal tailors calculators, worked examples, currency & deadlines.');

    c.cardBox(118, 266, 1044, 644, 30);
    c.pill(168, 304, 224, 34, 'GUIDED SETUP  ·  1 OF 3', '#CCFF33', '#111418', 12, true);
    c.t('Tell Noryva how you file taxes', 168, 356, 32, '#111418', true);
    c.t('Switch modes anytime from Profile & Settings or the top-right Profile Menu.', 168, 404, 17, '#5B616E', false);

    c.rect(168, 456, 456, 210, 22, '#F6F7F2', '#111418', 2.5);
    c.pill(194, 480, 134, 28, 'SELECTED', '#CCFF33', '#111418', 12, true);
    c.t('Individual', 194, 526, 26, '#111418', true);
    c.t('Salaries, side income, freelance', 194, 566, 15, '#5B616E', false);
    c.t('consulting, Rent Relief & PIT.', 194, 592, 15, '#5B616E', false);

    c.rect(654, 456, 456, 210, 22, '#FFFFFF', 'rgba(17,20,24,0.14)', 1.5);
    c.t('Business (MSME)', 682, 526, 26, '#111418', true);
    c.t('Turnover, CIT, 4% Development', 682, 566, 15, '#5B616E', false);
    c.t('Levy, VAT 7.5% & company filings.', 682, 592, 15, '#5B616E', false);

    c.t('Primary Country', 168, 704, 15, '#111418', true);
    c.rect(168, 732, 456, 52, 14, '#F6F7F2', 'rgba(17,20,24,0.16)', 1.5);
    c.t('NG  ·  Nigeria (Default — Phase 1 Live)', 188, 748, 16, '#111418', true);

    c.t('Default Currency', 654, 704, 15, '#111418', true);
    c.rect(654, 732, 456, 52, 14, '#F6F7F2', 'rgba(17,20,24,0.16)', 1.5);
    c.t('NGN  (₦ Nigerian Naira)', 674, 748, 16, '#111418', true);

    c.pill(168, 822, 174, 48, 'Skip for now', '#F1F3EC', '#111418', 15, true);
    c.pill(862, 822, 248, 48, 'Save & Continue  →', '#CCFF33', '#111418', 15, true);

    c.cardBox(1208, 266, 640, 644, 28);
    c.t('What Guided Setup Adapts', 1248, 308, 26, '#111418', true);
    c.bulletItem(1248, 378, 1, 'Individual Mode', ['Highlights PIT, Pension, NHF, NHIS & Rent Relief first.']);
    c.bulletItem(1248, 468, 2, 'Business (MSME) Mode', ['Prioritizes Small-Company CIT check (₦100M / ₦250M),', '30% CIT, 4% Development Levy & 7.5% VAT.']);
    c.bulletItem(1248, 578, 3, 'Country & Deadlines', ['Loads statutory filing dates automatically into', 'Reports & Calendar for your chosen jurisdiction.']);
    c.bulletItem(1248, 688, 4, 'Re-Run Anytime', ['Open top-right Profile Menu → "Guided Setup"', 'without losing any saved transactions or receipts.']);
    c.pill(1248, 804, 560, 46, 'Global Ready: NG · GH · UK · CA · CN · US', '#111418', '#FFFFFF', 14, true);

    c.footerBar(5, TOTAL, 'Pick Individual or Business, confirm country and currency, and Noryva adapts automatically.', 'Tip: You can revisit Guided Setup anytime from the top-right Profile Menu.');
    return c.save('05_guided_setup.png');
  }
);

// 06: Dashboard Overview, Pinned Sidebar & Profile Menu
addChapter(
  '06_dashboard',
  'Dashboard Overview, Pinned Sidebar & Profile Menu',
  `Here is the main Noryva dashboard. On the left is your rounded navigation sidebar with a bright lime pill highlighting the active page. Your modules are Overview, Income, Expenses, Tax Centre, Receipt Vault, Reports and Calendar, Ask a Tax Expert marked Coming Soon, and Profile and Settings. Notice the sidebar scrolls independently so the bottom footer—with your profile card, Return to homepage, Log out, Demo, and Help—always stays visible even on tall pages. In the top-right corner, a sticky Profile Menu displays your real photo or initials on both desktop and phone screens. Tap it anytime for Profile and Settings, Guided Setup, Watch Demo, Return to homepage, or Log out. In the center of Overview, you get your welcome greeting, three summary cards for Income, Expenses, and Estimated Tax, a Cash Flow trend chart with seven-day, thirty-day, and twelve-month filters, Expense Breakdown, searchable transactions, your free-trial counter, and a quick-add button.`,
  () => {
    const c = new Canvas(false);
    c.header(6, TOTAL, 'Part D · Workspace Navigation', 'Dashboard Overview, Pinned Sidebar & Profile Menu', 'Key controls stay visible while scrolling on both desktop computers and mobile phones.');

    const { mainX, mainY, mainW } = c.drawMiniWorkspace(72, 260, 1260, 654, 'overview');
    c.t('Welcome back, Ada', mainX + 8, mainY + 4, 24, '#111418', true);
    c.t('Here is your live financial snapshot.', mainX + 8, mainY + 34, 13, '#5B616E', false);
    c.pill(mainX + mainW - 160, mainY + 6, 152, 34, '+ Quick Add', '#CCFF33', '#111418', 13, true);

    const kw = Math.floor((mainW - 36) / 3);
    const kpis = [
      ['Total Income', '₦12,000,000', '+12.4%', '#111418'],
      ['Total Expenses', '₦3,420,000', '−4.1%', '#C4211D'],
      ['Estimated Tax', '₦1,687,200', '14.06% eff.', '#111418'],
    ];
    kpis.forEach(([lbl, val, delta, col], i) => {
      const kx = mainX + i * (kw + 18);
      c.rect(kx, mainY + 68, kw, 114, 18, '#FFFFFF', 'rgba(17,20,24,0.08)', 1.5);
      c.t(lbl, kx + 18, mainY + 84, 13, '#5B616E', true);
      c.t(val, kx + 18, mainY + 110, 24, col, true);
      c.pill(kx + 18, mainY + 146, 98, 22, delta, i === 1 ? 'rgba(196,33,29,0.1)' : '#F1F3EC', col, 11, true);
    });

    c.rect(mainX, mainY + 202, mainW, 244, 20, '#FFFFFF', 'rgba(17,20,24,0.08)', 1.5);
    c.t('Cash Flow Trend', mainX + 20, mainY + 220, 17, '#111418', true);
    c.pill(mainX + mainW - 266, mainY + 214, 72, 26, '7-day', '#F1F3EC', '#5B616E', 11, true);
    c.pill(mainX + mainW - 186, mainY + 214, 80, 26, '30-day', '#CCFF33', '#111418', 11, true);
    c.pill(mainX + mainW - 98, mainY + 214, 82, 26, '12-mo', '#F1F3EC', '#5B616E', 11, true);
    [90, 120, 82, 138, 108, 152, 128, 144].forEach((bh, i) => {
      const bx = mainX + 44 + i * 106;
      c.rect(bx, mainY + 412 - bh, 42, bh, 8, '#111418');
      c.rect(bx + 46, mainY + 412 - Math.round(bh * 0.42), 24, Math.round(bh * 0.42), 6, '#CCFF33');
    });
    c.line(mainX + 24, mainY + 414, mainX + mainW - 24, mainY + 414, 'rgba(17,20,24,0.12)', 1.5);

    c.rect(mainX, mainY + 466, mainW, 56, 16, '#FFFFFF', 'rgba(17,20,24,0.08)', 1.5);
    c.t('Trial Counter  ·  Expense Breakdown  ·  Searchable Transactions  ·  PDF Export', mainX + 20, mainY + 485, 13, '#5B616E', true);

    c.cardBox(1366, 260, 482, 654, 26);
    c.t('Always-Visible Controls', 1400, 300, 24, '#111418', true);
    c.bulletItem(1400, 366, 1, 'Pinned Sidebar Footer', ['Profile, "Return to homepage",', '"Log out", Demo & Help stay', 'visible while you scroll.']);
    c.bulletItem(1400, 486, 2, 'Sticky Top-Right Menu', ['Shows your photo or initials on', 'desktop & phone. Opens Profile,', 'Guided Setup, Home & Log out.']);
    c.bulletItem(1400, 606, 3, 'Mobile-Friendly Header', ['Compact slide-out menu prevents', 'any sideways scrolling on phones.']);
    c.bulletItem(1400, 718, 4, 'Quick Filters & Tooltips', ['Switch Cash Flow between 7-day,', '30-day & 12-month views anytime.']);

    c.footerBar(6, TOTAL, 'The lime active pill highlights where you are; Profile, Return to homepage & Log out stay pinned.', 'On phones, tap the top-right initials badge anytime to jump to Profile or Log out.');
    return c.save('06_dashboard.png');
  }
);

// 07: Profile & Settings Page
addChapter(
  '07_profile_settings',
  'Profile & Settings Page',
  `Open Profile and Settings from either the sidebar or the top-right menu. At the top you see your profile avatar—displaying your uploaded photo or clean initials on a lime badge—along with your email address and current plan tier. Here you can edit your display name, switch between Individual and Business account modes, update your primary country and default currency, and pick your filing status. Just like our transaction forms, any unsaved edits in Profile and Settings are stored privately for your account until you save them or discard them. Below the form you will also find direct shortcut buttons to Return to homepage, Watch Demo, Help and Guides, Send Feedback, a summary of Session Security covering the thirty-minute inactivity logout, and a clear Log out button.`,
  () => {
    const c = new Canvas(false);
    c.header(7, TOTAL, 'Part D · Account Management', 'Profile & Settings Page', 'Manage your name, account mode, country, currency, shortcuts, and session security in one place.');

    const { mainX, mainY, mainW } = c.drawMiniWorkspace(72, 260, 1260, 654, 'profile');

    // Profile summary strip
    c.rect(mainX, mainY, mainW, 112, 20, '#FFFFFF', 'rgba(17,20,24,0.08)', 1.5);
    c.circle(mainX + 62, mainY + 56, 34, '#CCFF33');
    c.t('AL', mainX + 43, mainY + 42, 22, '#111418', true);
    c.t('Ada Lovelace', mainX + 118, mainY + 28, 22, '#111418', true);
    c.t('ada@example.com  ·  Free Trial (Nigeria)', mainX + 118, mainY + 62, 14, '#5B616E', false);
    c.pill(mainX + mainW - 186, mainY + 38, 166, 36, 'Individual Mode', '#111418', '#CCFF33', 12, true);

    // Form card
    c.rect(mainX, mainY + 132, mainW, 290, 20, '#FFFFFF', 'rgba(17,20,24,0.08)', 1.5);
    c.t('Account Preferences', mainX + 24, mainY + 152, 18, '#111418', true);
    const iw = Math.floor((mainW - 72) / 2);
    const pFields = [
      ['Display Name', 'Ada Lovelace', 0, 0],
      ['Primary Country', 'NG · Nigeria', 1, 0],
      ['Default Currency', 'NGN (₦)', 0, 1],
      ['Account Mode', 'Individual / Business (MSME)', 1, 1],
    ];
    pFields.forEach(([lbl, val, col, row]) => {
      const fx = mainX + 24 + col * (iw + 24);
      const fy = mainY + 196 + row * 76;
      c.t(lbl, fx, fy, 12, '#5B616E', true);
      c.rect(fx, fy + 22, iw, 40, 10, '#F6F7F2', 'rgba(17,20,24,0.14)', 1);
      c.t(val, fx + 14, fy + 32, 14, '#111418', true);
    });
    c.pill(mainX + 24, mainY + 362, 182, 38, 'Save Preferences', '#CCFF33', '#111418', 13, true);
    c.t('Unsaved changes auto-save as a private draft', mainX + 224, mainY + 373, 13, '#5B616E', false);

    // Bottom shortcuts row
    c.rect(mainX, mainY + 442, mainW, 82, 18, '#0D1326');
    c.pill(mainX + 20, mainY + 464, 198, 36, 'Return to homepage', '#18213F', '#FFFFFF', 12, true);
    c.pill(mainX + 232, mainY + 464, 138, 36, 'Watch Demo', '#18213F', '#FFFFFF', 12, true);
    c.pill(mainX + 384, mainY + 464, 148, 36, 'Help & Guides', '#18213F', '#FFFFFF', 12, true);
    c.pill(mainX + 546, mainY + 464, 152, 36, 'Send Feedback', '#18213F', '#FFFFFF', 12, true);
    c.pill(mainX + mainW - 134, mainY + 464, 114, 36, 'Log out', '#FB7185', '#111418', 12, true);

    c.cardBox(1366, 260, 482, 654, 26);
    c.t('Why This Page Matters', 1400, 300, 24, '#111418', true);
    c.bulletItem(1400, 368, 1, 'Real Initials or Photo', ['Never shows generic stock avatars.', 'Falls back cleanly to your initials.']);
    c.bulletItem(1400, 474, 2, 'Instant Mode Switch', ['Switch between Individual & Business', 'whenever your tax needs evolve.']);
    c.bulletItem(1400, 580, 3, 'Session Security Note', ['Reminds you of the 30-minute idle', 'timeout & cross-tab sync protection.']);
    c.bulletItem(1400, 686, 4, 'Clean Sign-Out Control', ['Explicit Log out wipes unfinished', 'drafts and returns to the homepage.']);

    c.footerBar(7, TOTAL, 'Update your name, country, currency, or Individual/Business mode inside Profile & Settings.', 'Shortcuts at the bottom link straight to Homepage, Demo, Help, Feedback & Log out.');
    return c.save('07_profile_settings.png');
  }
);

// 08: Recording Income & Expenses + Auto-Saved Drafts
addChapter(
  '08_transactions',
  'Recording Income, Expenses & Draft Auto-Save',
  `Now let's record your real numbers using the Income and Expenses pages. Both screens share the same clean layout so tracking stays effortless. Enter a clear description—such as Annual Base Salary or Consulting Retainer—choose a category, enter the amount in your currency, pick the date, and mark whether it is taxable or a relief-eligible expense. Everything you record flows immediately into your Overview totals, Expense Breakdown, and searchable ledger, where you can filter by keyword anytime. Here is a great safeguard: if you start typing an entry and get interrupted or timed out, Noryva automatically saves your unfinished draft privately for your account. When you return, you will see the lime badge "Unfinished draft saved for your account" with a Discard button. Drafts clear automatically the moment you save the entry, or when you explicitly click Log out.`,
  () => {
    const c = new Canvas(false);
    c.header(8, TOTAL, 'Part E · Daily Bookkeeping', 'Recording Income & Expenses (+ Draft Auto-Save)', 'Add every income stream and allowable expense — unfinished entries stay saved safely for you.');

    const { mainX, mainY, mainW } = c.drawMiniWorkspace(72, 260, 1260, 654, 'income');

    c.rect(mainX, mainY, mainW, 200, 20, '#FFFFFF', '#111418', 2);
    c.t('Add Income Entry', mainX + 20, mainY + 18, 18, '#111418', true);
    c.pill(mainX + 208, mainY + 14, 304, 28, 'Unfinished draft saved for your account', '#CCFF33', '#111418', 11, true);
    c.t('Discard', mainX + mainW - 92, mainY + 20, 13, '#C4211D', true);

    const iw = Math.floor((mainW - 72) / 3);
    c.t('Description', mainX + 20, mainY + 62, 12, '#5B616E', true);
    c.rect(mainX + 20, mainY + 82, iw, 42, 10, '#F6F7F2', 'rgba(17,20,24,0.14)', 1);
    c.t('UI Design Retainer — Lagos', mainX + 34, mainY + 94, 13, '#111418', false);

    c.t('Category', mainX + 36 + iw, mainY + 62, 12, '#5B616E', true);
    c.rect(mainX + 36 + iw, mainY + 82, iw, 42, 10, '#F6F7F2', 'rgba(17,20,24,0.14)', 1);
    c.t('Consulting / Services', mainX + 50 + iw, mainY + 94, 13, '#111418', false);

    c.t('Amount (NGN)', mainX + 52 + iw * 2, mainY + 62, 12, '#5B616E', true);
    c.rect(mainX + 52 + iw * 2, mainY + 82, iw, 42, 10, '#F6F7F2', 'rgba(17,20,24,0.14)', 1);
    c.t('1,250,000', mainX + 66 + iw * 2, mainY + 94, 13, '#111418', true);

    c.pill(mainX + 20, mainY + 140, 224, 38, 'Save Entry (Clears Draft)', '#111418', '#FFFFFF', 12, true);
    c.t('Date: 2026-12-30  ·  Taxable: Yes', mainX + 264, mainY + 151, 13, '#5B616E', false);

    c.rect(mainX, mainY + 220, mainW, 304, 20, '#FFFFFF', 'rgba(17,20,24,0.08)', 1.5);
    c.t('Searchable Ledger', mainX + 20, mainY + 240, 17, '#111418', true);
    c.rect(mainX + mainW - 260, mainY + 234, 240, 34, 17, '#F6F7F2', 'rgba(17,20,24,0.12)', 1);
    c.t('Search description...', mainX + mainW - 242, mainY + 244, 12, '#5B616E', false);
    c.line(mainX + 20, mainY + 286, mainX + mainW - 20, mainY + 286, 'rgba(17,20,24,0.10)', 1);
    const rows = [
      ['Annual Base Salary', 'Salary / PAYE', '2026-12-15', '₦12,000,000', '#111418'],
      ['Pension Contribution (8%)', 'Relief / Deductible', '2026-12-15', '− ₦960,000', '#C4211D'],
      ['Apartment Rent Receipt', 'Rent Relief Proof', '2026-12-01', '− ₦2,500,000', '#C4211D'],
      ['Client Advisory Retainer', 'Consulting', '2026-11-28', '₦1,250,000', '#111418'],
    ];
    rows.forEach(([desc, cat, dt, amt, col], i) => {
      const ry = mainY + 306 + i * 50;
      c.t(desc, mainX + 20, ry, 14, '#111418', true);
      c.pill(mainX + 340, ry - 4, 178, 28, cat, '#F1F3EC', '#111418', 11, true);
      c.t(dt, mainX + 548, ry, 13, '#5B616E', false);
      c.t(amt, mainX + 716, ry, 14, col, true);
      if (i < rows.length - 1) c.line(mainX + 20, ry + 36, mainX + mainW - 20, ry + 36, 'rgba(17,20,24,0.06)', 1);
    });

    c.cardBox(1366, 260, 482, 654, 26);
    c.t('Per-User Draft Protection', 1400, 300, 24, '#111418', true);
    c.bulletItem(1400, 366, 1, 'Scoped to Your Account', ['Another user on the same device', 'will never see your unfinished entries.']);
    c.bulletItem(1400, 466, 2, 'Cleared When Saved', ['Saving the transaction wipes the', 'draft immediately so no duplicates.']);
    c.bulletItem(1400, 566, 3, 'Cleared on Explicit Log Out', ['Clicking Log out clears all your', 'unfinished form drafts for privacy.']);
    c.rect(1400, 686, 414, 114, 18, '#0D1326');
    c.t('Inactivity logout keeps drafts!', 1424, 710, 15, '#CCFF33', true);
    c.t('If timed out after 30 min idle, simply', 1424, 740, 14, '#FFFFFF', false);
    c.t('sign back in to finish your entry.', 1424, 764, 14, '#AEB6D0', false);
    c.footerBar(8, TOTAL, 'Add Income & Expenses to feed Overview totals, Expense Breakdown, and tax estimates.', 'Unfinished entries auto-save per user and clear on Save or explicit Log out.');
    return c.save('08_transactions.png');
  }
);

// 09: Receipt Vault
addChapter(
  '09_receipts',
  'Receipt Vault: Audit-Ready Proof',
  `Next in the sidebar is the Receipt Vault. Good tax estimates are only half the story—when it is time to claim deductions or reliefs, tax authorities expect verifiable proof. Inside the Receipt Vault, you can attach tenancy agreements, annual rent payment receipts, pension R S A statements, and business vendor invoices with a clear category tag, date, and amount. Keeping your rent proof organized here is especially important under the Nigeria Tax Act twenty twenty-five if you plan to claim Rent Relief, and keeping vendor V A T invoices protects every claimable input V A T credit. Later, when our verified tax partner review feature launches under Ask a Tax Expert, you will be able to pick exactly which receipts and records to share.`,
  () => {
    const c = new Canvas(false);
    c.header(9, TOTAL, 'Part E · Audit-Ready Records', 'Receipt Vault: Store Proof of Rent & Expenses', 'Organize rent receipts, pension RSA statements & vendor invoices by category, date and amount.');

    const { mainX, mainY, mainW } = c.drawMiniWorkspace(72, 260, 1260, 654, 'receipts');
    c.t('Receipt Vault', mainX + 8, mainY + 4, 24, '#111418', true);
    c.pill(mainX + mainW - 196, mainY + 4, 188, 36, '+ Upload Receipt', '#CCFF33', '#111418', 13, true);

    c.rect(mainX, mainY + 56, mainW, 118, 20, '#FFFFFF', '#111418', 1.5);
    c.tCenteredInBox('Attach Rent Receipt, Invoice or Tax Statement (PDF / JPG / PNG)', mainX, mainY + 90, mainW, 16, '#111418', true);
    c.tCenteredInBox('Tag with Category, Date, Amount & Notes for audit readiness', mainX, mainY + 120, mainW, 13, '#5B616E', false);

    const rw = Math.floor((mainW - 36) / 3);
    const recs = [
      ['Annual Apartment Rent', 'Rent Relief', '2026-01-10', '₦2,500,000', 'rent_2026.pdf'],
      ['Pension RSA Statement', 'Pension Relief', '2026-12-01', '₦960,000', 'rsa_statement.pdf'],
      ['Office Laptop Invoice', 'Allowable Expense', '2026-09-14', '₦850,000', 'laptop_inv.jpg'],
    ];
    recs.forEach(([title, tag, dt, amt, fn], i) => {
      const rx = mainX + i * (rw + 18);
      c.rect(rx, mainY + 196, rw, 232, 20, '#FFFFFF', 'rgba(17,20,24,0.08)', 1.5);
      c.rect(rx + 18, mainY + 214, rw - 36, 78, 12, '#F1F3EC');
      c.tCenteredInBox(fn, rx + 18, mainY + 244, rw - 36, 13, '#5B616E', true);
      c.pill(rx + 18, mainY + 306, 164, 24, tag, '#CCFF33', '#111418', 11, true);
      c.t(title, rx + 18, mainY + 342, 15, '#111418', true);
      c.t(dt, rx + 18, mainY + 370, 12, '#5B616E', false);
      c.t(amt, rx + 18, mainY + 394, 17, '#111418', true);
    });

    c.rect(mainX, mainY + 450, mainW, 64, 16, '#FFFFFF', 'rgba(17,20,24,0.08)', 1.5);
    c.t('Tip: Keep tenancy agreement + payment receipts together to substantiate Rent Relief claims.', mainX + 20, mainY + 472, 13, '#5B616E', false);

    c.cardBox(1366, 260, 482, 654, 26);
    c.t('Why Receipts Matter', 1400, 300, 24, '#111418', true);
    c.bulletItem(1400, 368, 1, 'Rent Relief Evidence', ['Claiming up to ₦500,000 Rent Relief', 'requires clear annual rent records.']);
    c.bulletItem(1400, 474, 2, 'VAT Input Credit Proof', ['Vendor tax invoices back up every', 'input VAT credit you subtract.']);
    c.bulletItem(1400, 580, 3, 'Pension & NHF Statements', ['Keep annual RSA & NHF totals ready', 'for year-end review or employer check.']);
    c.bulletItem(1400, 686, 4, 'Selective Sharing', ['Choose exactly which receipts to', 'share when expert review launches.']);
    c.footerBar(9, TOTAL, 'Keep rent receipts, pension statements & vendor invoices tagged inside Receipt Vault.', 'Well-organized records make year-end filing and tax reviews dramatically faster.');
    return c.save('09_receipts.png');
  }
);

// 10: What Do I Owe, and When?
addChapter(
  '10_what_do_i_owe',
  'Tax Centre & "What Do I Owe, and When?"',
  `Now let's head into the Tax Centre—the heart of Noryva's tax engine. If you are ever unsure which taxes apply to your situation, open the "What do I owe, and when?" questionnaire. Answer three straightforward questions: first, who you are filing for—an Individual or a Registered Business. Second, which country rules apply—Nigeria, Ghana, United Kingdom, Canada, China, or United States. Third, check off your actual activities, such as Salary or freelance income, Rent paid, Taxable goods or V A T, or Staff payroll. Instantly, Noryva generates a personalized checklist showing every obligation that likely applies to you. Live Phase 1 calculators link directly to the right tab, Phase 2 tools are honestly marked Coming soon, and petroleum taxes are flagged as Specialist only.`,
  () => {
    const c = new Canvas(false);
    c.header(10, TOTAL, 'Part F · Tax Centre Wizard', '"What Do I Owe, and When?" Questionnaire', 'Answer three quick plain-English questions to get your tailored tax checklist & due dates.');

    c.cardBox(72, 266, 920, 642, 28);
    c.pill(112, 304, 274, 34, 'INTERACTIVE QUESTIONNAIRE', '#CCFF33', '#111418', 12, true);
    c.t('Step-by-step obligations check', 112, 354, 28, '#111418', true);

    c.rect(112, 414, 840, 114, 18, '#F6F7F2', 'rgba(17,20,24,0.10)', 1.5);
    c.t('Q1.  Who are you filing for?', 140, 434, 17, '#111418', true);
    c.pill(140, 472, 182, 36, '✓ Individual', '#111418', '#FFFFFF', 14, true);
    c.pill(336, 472, 232, 36, 'Registered Business', '#FFFFFF', '#5B616E', 14, true);

    c.rect(112, 544, 840, 114, 18, '#F6F7F2', 'rgba(17,20,24,0.10)', 1.5);
    c.t('Q2.  Which country rules apply?', 140, 564, 17, '#111418', true);
    c.pill(140, 602, 152, 36, '✓ Nigeria', '#CCFF33', '#111418', 14, true);
    c.pill(304, 602, 116, 36, 'Ghana', '#FFFFFF', '#5B616E', 14, true);
    c.pill(432, 602, 92, 36, 'UK', '#FFFFFF', '#5B616E', 14, true);
    c.pill(536, 602, 118, 36, 'Canada', '#FFFFFF', '#5B616E', 14, true);
    c.pill(666, 602, 100, 36, 'China', '#FFFFFF', '#5B616E', 14, true);
    c.pill(778, 602, 92, 36, 'USA', '#FFFFFF', '#5B616E', 14, true);

    c.rect(112, 674, 840, 146, 18, '#F6F7F2', 'rgba(17,20,24,0.10)', 1.5);
    c.t('Q3.  What activities apply to you?', 140, 694, 17, '#111418', true);
    c.pill(140, 734, 206, 34, '✓ Salary / Income', '#111418', '#FFFFFF', 13, true);
    c.pill(360, 734, 174, 34, '✓ Rent Paid', '#111418', '#FFFFFF', 13, true);
    c.pill(548, 734, 206, 34, 'Taxable Goods / VAT', '#FFFFFF', '#5B616E', 13, true);
    c.pill(768, 734, 162, 34, 'Staff Payroll', '#FFFFFF', '#5B616E', 13, true);
    c.pill(112, 840, 306, 44, 'See My Tax Checklist  →', '#CCFF33', '#111418', 15, true);

    c.cardBox(1030, 266, 818, 642, 28, '#0D1326');
    c.pill(1070, 304, 240, 34, 'PERSONALIZED RESULT', '#CCFF33', '#111418', 12, true);
    c.t('Likely Applicable Obligations', 1070, 354, 28, '#FFFFFF', true);
    const obs = [
      ['PHASE 1 · LIVE', 'Personal Income Tax (PIT)', 'Claim Pension, NHF, NHIS & 20% Rent Relief (up to ₦500k).', '#CCFF33', '#111418'],
      ['PHASE 1 · LIVE', 'Small-Company CIT Check', 'Test ₦100M turnover & ₦250M fixed-assets thresholds.', '#CCFF33', '#111418'],
      ['PHASE 1 · LIVE', 'VAT 7.5% Calculator', 'Due on or before the 21st of the following month.', '#CCFF33', '#111418'],
      ['PHASE 2 · SOON', 'WHT / PAYE / Capital Gains', 'Marked "Coming soon" until rules are verified & live.', '#283560', '#AEB6D0'],
      ['PHASE 3 · SPEC.', 'Petroleum & Hydrocarbon Tax', 'Requires a dedicated petroleum tax specialist.', '#283560', '#AEB6D0'],
    ];
    obs.forEach(([badge, t, desc, bg, fg], i) => {
      const oy = 424 + i * 90;
      c.rect(1070, oy, 738, 76, 16, '#18213F', 'rgba(255,255,255,0.10)', 1);
      c.pill(1090, oy + 20, 158, 34, badge, bg, fg, 11, true);
      c.t(t, 1268, oy + 14, 17, '#FFFFFF', true);
      c.t(desc, 1268, oy + 42, 13, '#AEB6D0', false);
    });
    c.footerBar(10, TOTAL, 'Answer 3 questions inside Tax Centre to see which taxes and statutory deadlines apply.', 'Every live item links directly to its calculator, formula, legal source & worked example.');
    return c.save('10_what_do_i_owe.png');
  }
);

// 11: Nigeria PIT Formula & All 6 Bands
addChapter(
  '11_ng_pit_rules',
  'Nigeria PIT Formula, Reliefs & All 6 Bands',
  `Before running our worked examples, let's understand the exact Personal Income Tax formula Noryva uses under the Nigeria Tax Act twenty twenty-five, effective January first, twenty twenty-six. Step one: start with your annual gross income. Step two: subtract your statutory reliefs—that includes Pension, National Housing Fund, National Health Insurance Scheme contributions, and Rent Relief. Rent Relief is twenty percent of the annual rent you actually paid, strictly capped at five hundred thousand naira per year. That leaves your Chargeable, or Taxable, Income. Step three: apply Nigeria's six progressive tax bands slice by slice—not as a flat rate on your whole salary! The first eight hundred thousand naira is taxed at zero percent. The next two point two million is fifteen percent. The next nine million is eighteen percent. The next thirteen million is twenty-one percent. The next twenty-five million is twenty-three percent. And anything above fifty million naira is taxed at twenty-five percent. Every screen displays this formula, its legal source, and the date last checked—December thirtieth, twenty twenty-six.`,
  () => {
    const c = new Canvas(false);
    c.header(11, TOTAL, 'Part G · Nigeria Tax Act 2025 Rules', 'Personal Income Tax (PIT): Formula & All 6 Bands', 'Effective January 1, 2026  ·  Progressive taxation applies slice by slice, never flat on total pay.');

    // Left formula card
    c.cardBox(72, 266, 760, 642, 28, '#0D1326');
    c.pill(112, 304, 240, 34, 'OFFICIAL FORMULA', '#CCFF33', '#111418', 12, true);
    c.t('How Taxable Income Is Built', 112, 356, 28, '#FFFFFF', true);

    const steps = [
      ['1. Start', 'Annual Gross Income', 'Salary + bonuses + taxable side income', '#18213F', '#FFFFFF'],
      ['2. Less', 'Pension + NHF + NHIS', 'Statutory employee deductions', '#18213F', '#FB7185'],
      ['3. Less', 'Rent Relief (20% cap ₦500k)', 'min(20% × Annual Rent Paid, ₦500,000)', '#18213F', '#CCFF33'],
      ['= Base', 'Chargeable (Taxable) Income', 'Run through progressive bands 0% → 25%', '#CCFF33', '#111418'],
    ];
    steps.forEach(([tag, title, sub, bg, fg], i) => {
      const sy = 424 + i * 96;
      c.rect(112, sy, 680, 78, 16, bg, 'rgba(255,255,255,0.10)', 1);
      c.pill(130, sy + 22, 108, 32, tag, i === 3 ? '#111418' : '#CCFF33', i === 3 ? '#CCFF33' : '#111418', 12, true);
      c.t(title, 258, sy + 14, 18, i === 3 ? '#111418' : fg, true);
      c.t(sub, 258, sy + 44, 13, i === 3 ? '#111418' : '#AEB6D0', false);
    });
    c.t('Legal Source: Nigeria Tax Act 2025 (effective Jan 1, 2026)', 112, 828, 14, '#AEB6D0', false);
    c.t('Last Checked: 2026-12-30   ·   Results are estimates only', 112, 856, 14, '#CCFF33', true);

    // Right 6-band table
    c.cardBox(868, 266, 980, 642, 28);
    c.t('All 6 Progressive Annual Tax Bands', 908, 304, 26, '#111418', true);
    const allBands = [
      ['Band 1', 'First ₦800,000', '₦0 – ₦800,000', '0%', 40],
      ['Band 2', 'Next ₦2,200,000', '₦800,001 – ₦3,000,000', '15%', 100],
      ['Band 3', 'Next ₦9,000,000', '₦3,000,001 – ₦12,000,000', '18%', 190],
      ['Band 4', 'Next ₦13,000,000', '₦12,000,001 – ₦25,000,000', '21%', 270],
      ['Band 5', 'Next ₦25,000,000', '₦25,000,001 – ₦50,000,000', '23%', 360],
      ['Band 6', 'Above ₦50,000,000', 'Over ₦50,000,000', '25%', 450],
    ];
    allBands.forEach(([b, slice, rng, rate, barW], i) => {
      const by = 368 + i * 82;
      c.rect(908, by, 900, 68, 16, i === 0 ? '#F1F3EC' : '#F6F7F2');
      c.pill(926, by + 18, 92, 30, b, '#111418', '#FFFFFF', 12, true);
      c.t(slice, 1036, by + 12, 16, '#111418', true);
      c.t(rng, 1036, by + 36, 13, '#5B616E', false);
      c.rect(1330, by + 26, 360, 16, 8, '#E4E7DE');
      c.rect(1330, by + 26, Math.min(360, Math.round(barW * 0.78)), 16, 8, i === 0 ? '#AEB6D0' : '#111418');
      c.pill(1706, by + 18, 86, 32, rate, i === 0 ? '#FFFFFF' : '#CCFF33', '#111418', 15, true);
    });
    c.t('Tip: Marginal rate is the highest band touched — effective rate is always lower!', 908, 866, 14, '#5B616E', true);
    c.footerBar(11, TOTAL, 'Chargeable Income = Gross − (Pension + NHF + NHIS + min(20% × Rent, ₦500,000)).', 'Progressive bands mean the first ₦800,000 is always taxed at 0% for everyone.');
    return c.save('11_ng_pit_rules.png');
  }
);

// 12: Worked Example 1 — Lagos Salaried Designer (₦12M)
addChapter(
  '12_pit_ex1',
  'Worked Example 1: Lagos Salaried Designer (₦12M)',
  `Let's walk through Worked Example One right inside Noryva's PIT calculator: a salaried designer in Lagos earning twelve million naira a year, contributing eight percent—nine hundred and sixty thousand naira—to pension, and paying two point five million naira in annual rent. First, twenty percent of two point five million is exactly five hundred thousand naira, so the full five hundred thousand applies as Rent Relief. Add pension plus Rent Relief to get total reliefs of one million, four hundred and sixty thousand naira. Subtract that from twelve million, leaving chargeable income of ten million, five hundred and forty thousand naira. Now let's run the progressive bands: the first eight hundred thousand is taxed at zero percent—zero naira. The next two point two million is taxed at fifteen percent—three hundred and thirty thousand naira. That leaves seven million, five hundred and forty thousand inside the eighteen percent band—one million, three hundred and fifty-seven thousand, two hundred naira. Add those slices together: your estimated annual tax is one million, six hundred and eighty-seven thousand, two hundred naira—an effective rate of fourteen point zero six percent, or roughly one hundred and forty thousand, six hundred naira per month. Net annual take-home is ten million, three hundred and twelve thousand, eight hundred naira.`,
  () => {
    const c = new Canvas(false);
    c.header(12, TOTAL, 'Part G · Worked Example 1 (PIT)', 'Lagos Salaried Designer: ₦12,000,000 / year', 'Verified output from Noryva’s Nigeria Tax Act 2025 engine — full step-by-step relief & band math.');

    c.cardBox(72, 264, 790, 646, 26);
    c.pill(108, 298, 298, 32, 'WORKED EXAMPLE 1  ·  LAGOS', '#CCFF33', '#111418', 12, true);
    c.t('Step 1: Annual Income & Reliefs', 108, 346, 24, '#111418', true);
    const inputs = [
      ['Annual Gross Income', '₦12,000,000'],
      ['Pension Contribution (8%)', '− ₦960,000'],
      ['NHF / NHIS Contributions', '₦0'],
      ['Annual Rent Paid (input)', '₦2,500,000'],
      ['Rent Relief = min(20% × ₦2.5M, ₦500k)', '− ₦500,000'],
      ['Total Statutory Reliefs', '− ₦1,460,000'],
    ];
    inputs.forEach(([k, v], i) => {
      const iy = 402 + i * 54;
      c.rect(108, iy, 718, 44, 12, i >= 4 ? '#F1F3EC' : '#F6F7F2');
      c.t(k, 126, iy + 12, 15, '#111418', i >= 4);
      c.t(v, 646, iy + 12, 16, i === 1 || i >= 4 ? '#C4211D' : '#111418', true);
    });
    c.rect(108, 742, 718, 68, 16, '#0D1326');
    c.t('Chargeable (Taxable) Income', 132, 764, 17, '#AEB6D0', true);
    c.t('₦10,540,000', 586, 756, 28, '#CCFF33', true);
    c.t('Formula: ₦12,000,000 − ₦960,000 − ₦500,000 = ₦10,540,000', 108, 834, 14, '#5B616E', true);
    c.t('Source: Nigeria Tax Act 2025  ·  Last checked: 2026-12-30  ·  Estimate only', 108, 862, 13, '#5B616E', false);

    c.cardBox(898, 264, 950, 646, 26);
    c.t('Step 2: Apply Progressive Tax Bands', 936, 300, 24, '#111418', true);
    const bands = [
      ['First ₦800,000 (tax-free)', '0%', '₦800,000', '₦0', 60],
      ['Next ₦2,200,000 (₦800k – ₦3M)', '15%', '₦2,200,000', '₦330,000', 190],
      ['Next ₦9,000,000 (₦3M – ₦12M)', '18%', '₦7,540,000', '₦1,357,200', 560],
    ];
    bands.forEach(([label, rate, amt, tax, bw], i) => {
      const by = 364 + i * 102;
      c.t(label, 936, by, 16, '#111418', true);
      c.pill(1690, by - 4, 88, 28, rate, i === 0 ? '#F1F3EC' : '#CCFF33', '#111418', 13, true);
      c.rect(936, by + 34, 872, 22, 11, '#F1F3EC');
      c.rect(936, by + 34, bw, 22, 11, i === 0 ? '#AEB6D0' : '#111418');
      c.t(`Income in band: ${amt}`, 936, by + 64, 14, '#5B616E', false);
      c.t(`Band tax: ${tax}`, 1600, by + 64, 15, '#111418', true);
    });

    c.rect(936, 686, 276, 134, 20, '#111418');
    c.t('TOTAL ANNUAL PIT', 962, 710, 12, '#AEB6D0', true);
    c.t('₦1,687,200', 962, 740, 28, '#CCFF33', true);
    c.t('≈ ₦140,600 / mo', 962, 784, 13, '#FFFFFF', false);

    c.rect(1232, 686, 276, 134, 20, '#F6F7F2', 'rgba(17,20,24,0.10)', 1.5);
    c.t('EFFECTIVE RATE', 1258, 710, 12, '#5B616E', true);
    c.t('14.06%', 1258, 740, 30, '#111418', true);
    c.t('Marginal band: 18%', 1258, 784, 13, '#5B616E', false);

    c.rect(1528, 686, 280, 134, 20, '#CCFF33');
    c.t('NET ANNUAL INCOME', 1554, 710, 12, '#111418', true);
    c.t('₦10,312,800', 1554, 740, 28, '#111418', true);
    c.t('≈ ₦859,400 / mo', 1554, 784, 13, '#111418', false);

    c.t('Notice: Only the slice above ₦3M is taxed at 18% — NOT the entire ₦12M salary!', 936, 846, 14, '#5B616E', true);
    c.footerBar(12, TOTAL, '₦12M gross − ₦1.46M reliefs = ₦10.54M chargeable → ₦1,687,200 PIT (14.06% effective).', 'You can load this exact scenario in Tax Centre → Worked Examples with one click.');
    return c.save('12_pit_ex1.png');
  }
);

// 13: Worked Example 2 — High Earner Rent Relief Cap (₦18M)
addChapter(
  '13_pit_rent_cap',
  'Worked Example 2: Rent Relief Cap Check (₦18M)',
  `Now let's check a super common mistake using Worked Example Two: the Rent Relief cap. Suppose someone earns eighteen million naira a year, pays one million, four hundred and forty thousand in pension, and pays four million naira in annual rent. Twenty percent of four million would be eight hundred thousand naira—but under the Nigeria Tax Act twenty twenty-five, Rent Relief is strictly capped at five hundred thousand naira! Noryva catches that automatically and flags it clearly so you never overestimate your deduction. With total reliefs of one million, nine hundred and forty thousand naira, taxable income is sixteen million and sixty thousand naira. Running four bands gives zero on the first eight hundred thousand, three hundred and thirty thousand at fifteen percent, one million six hundred and twenty thousand at eighteen percent, and eight hundred and fifty-two thousand, six hundred on the four point zero six million sitting inside the twenty-one percent band. Total annual tax is two million, eight hundred and two thousand, six hundred naira—fifteen point five seven percent effective rate—leaving net annual pay of fifteen million, one hundred and ninety-seven thousand, four hundred naira.`,
  () => {
    const c = new Canvas(false);
    c.header(13, TOTAL, 'Part G · Worked Example 2 (Rent Cap)', 'High Earner Rent Relief Cap Check: ₦18,000,000 / year', 'Why paying ₦4,000,000 annual rent still caps Rent Relief strictly at ₦500,000.');

    c.cardBox(72, 264, 790, 646, 26);
    c.pill(108, 298, 316, 32, 'CAP CHECK  ·  ₦4M ANNUAL RENT', '#111418', '#CCFF33', 12, true);
    c.t('Step 1: Watch the ₦500,000 Cap', 108, 346, 24, '#111418', true);

    const inputs = [
      ['Annual Gross Income', '₦18,000,000', '#111418'],
      ['Pension Contribution (8%)', '− ₦1,440,000', '#C4211D'],
      ['20% of ₦4,000,000 rent (uncapped)', '₦800,000', '#5B616E'],
      ['Actual Rent Relief Applied (CAPPED)', '− ₦500,000', '#C4211D'],
      ['Total Statutory Reliefs', '− ₦1,940,000', '#C4211D'],
    ];
    inputs.forEach(([k, v, col], i) => {
      const iy = 406 + i * 56;
      c.rect(108, iy, 718, 46, 12, i === 3 ? '#E8F7C8' : '#F6F7F2');
      c.t(k, 126, iy + 13, 15, '#111418', i === 3 || i === 4);
      c.t(v, 646, iy + 13, 16, col, true);
    });
    // Warning callout
    c.rect(108, 696, 718, 56, 14, 'rgba(196,33,29,0.09)');
    c.t('⚠  Cap Triggered: Saves you from overstating relief by ₦300,000!', 128, 714, 15, '#C4211D', true);

    c.rect(108, 770, 718, 68, 16, '#0D1326');
    c.t('Chargeable (Taxable) Income', 132, 792, 17, '#AEB6D0', true);
    c.t('₦16,060,000', 586, 784, 28, '#CCFF33', true);
    c.t('Verify with NRS / State IRS before filing  ·  Last checked: 2026-12-30', 108, 860, 13, '#5B616E', false);

    c.cardBox(898, 264, 950, 646, 26);
    c.t('Step 2: 4-Band Progressive Breakdown', 936, 300, 24, '#111418', true);
    const bands = [
      ['First ₦800,000 (0%)', '₦800,000', '₦0', 50],
      ['Next ₦2,200,000 (15%)', '₦2,200,000', '₦330,000', 130],
      ['Next ₦9,000,000 (18%)', '₦9,000,000', '₦1,620,000', 460],
      ['Next ₦4,060,000 (21% marginal)', '₦4,060,000', '₦852,600', 220],
    ];
    bands.forEach(([label, amt, tax, bw], i) => {
      const by = 362 + i * 76;
      c.t(label, 936, by, 15, '#111418', true);
      c.t(`Band tax: ${tax}`, 1600, by, 15, '#111418', true);
      c.rect(936, by + 30, 872, 18, 9, '#F1F3EC');
      c.rect(936, by + 30, bw, 18, 9, i === 0 ? '#AEB6D0' : i === 3 ? '#CCFF33' : '#111418');
      c.t(`Taxable slice: ${amt}`, 936, by + 54, 12, '#5B616E', false);
    });

    c.rect(936, 690, 276, 134, 20, '#111418');
    c.t('TOTAL ANNUAL PIT', 962, 714, 12, '#AEB6D0', true);
    c.t('₦2,802,600', 962, 744, 28, '#CCFF33', true);
    c.t('≈ ₦233,550 / mo', 962, 788, 13, '#FFFFFF', false);

    c.rect(1232, 690, 276, 134, 20, '#F6F7F2', 'rgba(17,20,24,0.10)', 1.5);
    c.t('EFFECTIVE RATE', 1258, 714, 12, '#5B616E', true);
    c.t('15.57%', 1258, 744, 30, '#111418', true);
    c.t('Marginal band: 21%', 1258, 788, 13, '#5B616E', false);

    c.rect(1528, 690, 280, 134, 20, '#CCFF33');
    c.t('NET ANNUAL INCOME', 1554, 714, 12, '#111418', true);
    c.t('₦15,197,400', 1554, 744, 28, '#111418', true);
    c.t('≈ ₦1,266,450 / mo', 1554, 788, 13, '#111418', false);

    c.t('Takeaway: Always enter your actual annual rent — Noryva applies the ₦500k cap automatically.', 936, 850, 14, '#5B616E', true);
    c.footerBar(13, TOTAL, 'Even on ₦4M rent, Rent Relief caps at ₦500,000 → ₦2,802,600 PIT (15.57% effective).', 'Noryva explicitly warns when the cap applies so you avoid under-estimating tax.');
    return c.save('13_pit_rent_cap.png');
  }
);

// 14: CIT & 4% Development Levy
addChapter(
  '14_ng_cit',
  'Companies Income Tax (CIT) & 4% Development Levy',
  `If you run a Nigerian company, switch to Business mode or open the C I T and Development Levy calculator in the Tax Centre. Under the twenty twenty-five reforms, a company qualifies for the small-company exemption if its annual turnover is one hundred million naira or less, its total fixed assets are two hundred and fifty million naira or less, and it is not an excluded professional service firm. Let's compare both cases side by side. In Example A, a small trading business with sixty million turnover, ninety million in fixed assets, and fourteen million in assessable profit pays zero percent C I T and zero percent Development Levy—total tax is zero naira! In Example B, a medium company with one hundred and fifty million turnover and three hundred million in fixed assets exceeds those limits. On thirty million naira in assessable profit, thirty percent C I T equals nine million naira, plus the unified four percent Development Levy equals one point two million naira—bringing total tax to ten point two million naira, and profit after tax to nineteen point eight million naira. Remember: even exempt small companies must still file their annual return within six months of accounting year-end.`,
  () => {
    const c = new Canvas(false);
    c.header(14, TOTAL, 'Part G · Nigeria Phase 1 (CIT)', 'Companies Income Tax (CIT) & Unified 4% Development Levy', 'Automatic small-company threshold test comparing exempt vs standard Nigerian companies.');

    c.cardBox(72, 268, 868, 560, 28);
    c.pill(112, 304, 336, 36, 'EXAMPLE A  ·  SMALL COMPANY', '#CCFF33', '#111418', 13, true);
    c.t('0% CIT & 0% Dev Levy (Exempt)', 112, 358, 30, '#111418', true);
    [
      ['Annual Turnover (limit ≤ ₦100M)', '₦60,000,000  ✓'],
      ['Total Fixed Assets (limit ≤ ₦250M)', '₦90,000,000  ✓'],
      ['Excluded Professional Services?', 'No  ✓'],
      ['Assessable Profit', '₦14,000,000'],
      ['CIT Rate / Tax', '0%   →   ₦0'],
      ['Development Levy / Tax', '0%   →   ₦0'],
    ].forEach(([k, v], i) => {
      const ry = 424 + i * 50;
      c.rect(112, ry, 788, 40, 10, i < 3 ? '#F6F7F2' : '#F1F3EC');
      c.t(k, 130, ry + 11, 15, '#111418', i >= 4);
      c.t(v, 680, ry + 11, 15, '#111418', true);
    });
    c.rect(112, 740, 788, 66, 16, '#CCFF33');
    c.t('Total Tax Payable:  ₦0', 140, 758, 24, '#111418', true);
    c.t('Profit After Tax: ₦14,000,000', 588, 762, 18, '#111418', true);

    c.cardBox(980, 268, 868, 560, 28, '#0D1326');
    c.pill(1020, 304, 366, 36, 'EXAMPLE B  ·  STANDARD COMPANY', '#FFFFFF', '#111418', 13, true);
    c.t('30% CIT + 4% Development Levy', 1020, 358, 30, '#FFFFFF', true);
    [
      ['Annual Turnover (> ₦100M threshold)', '₦150,000,000'],
      ['Total Fixed Assets (> ₦250M threshold)', '₦300,000,000'],
      ['Small-Company Exemption Met?', 'No'],
      ['Assessable Profit', '₦30,000,000'],
      ['CIT (30% × ₦30,000,000)', '₦9,000,000'],
      ['Development Levy (4% × ₦30,000,000)', '₦1,200,000'],
    ].forEach(([k, v], i) => {
      const ry = 424 + i * 50;
      c.rect(1020, ry, 788, 40, 10, '#18213F');
      c.t(k, 1038, ry + 11, 15, i >= 4 ? '#FFFFFF' : '#AEB6D0', i >= 4);
      c.t(v, 1600, ry + 11, 15, i >= 4 ? '#CCFF33' : '#FFFFFF', true);
    });
    c.rect(1020, 740, 788, 66, 16, '#18213F', '#CCFF33', 2);
    c.t('Total Tax:  ₦10,200,000', 1048, 758, 24, '#CCFF33', true);
    c.t('Profit After Tax: ₦19,800,000', 1490, 762, 18, '#FFFFFF', true);

    c.cardBox(72, 850, 1776, 62, 18);
    c.t('Formula: Small non-excluded (Turnover ≤ ₦100M & Assets ≤ ₦250M) = ₦0. Otherwise (Profit × 30% CIT) + (Profit × 4% Dev Levy).   Source: NTA & NTAA 2025 (2026-12-30)', 106, 871, 14, '#111418', true);
    c.footerBar(14, TOTAL, 'Test your turnover, fixed assets & excluded-service status inside Tax Centre → CIT & Dev Levy.', 'Even 0% exempt small companies must file an annual CIT return within 6 months of year-end.');
    return c.save('14_ng_cit.png');
  }
);

// 15: VAT 7.5%
addChapter(
  '15_ng_vat',
  'Value Added Tax (VAT 7.5%) & Input Credit',
  `Next is Nigeria's Value Added Tax calculator, using the seven point five percent statutory rate. It takes just three numbers: your taxable supplies, any zero-rated or exempt supplies tracked separately, and your claimable input V A T from valid vendor invoices. Look at this monthly example: suppose a business invoices five million naira in taxable supplies. Multiply by seven point five percent—that gives three hundred and seventy-five thousand naira in Output V A T collected. Now subtract one hundred and fifty thousand naira in claimable Input V A T already paid on business purchases. Your net V A T payable to the Nigeria Revenue Service is two hundred and twenty-five thousand naira. If your claimable Input V A T is ever larger than your Output V A T, Noryva clearly shows the negative result as an Input V A T credit. Remember to file and remit on or before the twenty-first day of the following month.`,
  () => {
    const c = new Canvas(false);
    c.header(15, TOTAL, 'Part G · Nigeria Phase 1 (VAT)', 'Value Added Tax (VAT 7.5%) & Input Tax Credit', 'Output VAT minus claimable Input VAT — negative balance is clearly flagged as a VAT credit.');

    const boxY = 300, boxH = 228;
    c.cardBox(72, boxY, 410, boxH, 24);
    c.pill(104, boxY + 24, 152, 30, '1. INPUT', '#F1F3EC', '#111418', 12, true);
    c.t('Taxable Supplies', 104, boxY + 72, 22, '#5B616E', true);
    c.t('₦5,000,000', 104, boxY + 114, 42, '#111418', true);
    c.t('× 7.5% statutory rate', 104, boxY + 178, 15, '#5B616E', false);

    c.t('→', 500, boxY + 90, 42, '#111418', true);

    c.cardBox(554, boxY, 370, boxH, 24);
    c.pill(586, boxY + 24, 180, 30, '2. OUTPUT VAT', '#F1F3EC', '#111418', 12, true);
    c.t('VAT Collected', 586, boxY + 72, 22, '#5B616E', true);
    c.t('₦375,000', 586, boxY + 114, 42, '#111418', true);
    c.t('₦5,000,000 × 0.075', 586, boxY + 178, 15, '#5B616E', false);

    c.t('−', 944, boxY + 90, 42, '#C4211D', true);

    c.cardBox(996, boxY, 370, boxH, 24);
    c.pill(1028, boxY + 24, 180, 30, '3. INPUT VAT', 'rgba(196,33,29,0.1)', '#C4211D', 12, true);
    c.t('Claimable Input', 1028, boxY + 72, 22, '#5B616E', true);
    c.t('₦150,000', 1028, boxY + 114, 42, '#C4211D', true);
    c.t('From valid vendor invoices', 1028, boxY + 178, 15, '#5B616E', false);

    c.t('=', 1386, boxY + 90, 42, '#111418', true);

    c.cardBox(1438, boxY, 410, boxH, 24, '#0D1326');
    c.pill(1470, boxY + 24, 200, 30, '4. NET PAYABLE', '#CCFF33', '#111418', 12, true);
    c.t('Net VAT Due', 1470, boxY + 72, 22, '#AEB6D0', true);
    c.t('₦225,000', 1470, boxY + 114, 42, '#CCFF33', true);
    c.t('Negative = VAT credit', 1470, boxY + 178, 15, '#FFFFFF', false);

    c.cardBox(72, 572, 1776, 330, 26);
    c.t('Best Practices for Monthly VAT Tracking', 112, 612, 26, '#111418', true);
    c.bulletItem(112, 678, 1, 'Separate Exempt / Zero-Rated Sales', ['Track non-taxable supplies separately so Noryva never', 'multiplies them by the 7.5% rate.']);
    c.bulletItem(112, 780, 2, 'Watch for Input VAT Credits', ['If vendor Input VAT exceeds Output VAT collected,', 'the negative figure represents an input VAT credit.']);
    c.bulletItem(970, 678, 3, 'File by the 21st Monthly', ['Due on or before the 21st of the following month (NRS).', 'Pre-loaded inside Reports & Deadline Calendar.']);
    c.bulletItem(970, 780, 4, 'Save Every Tax Invoice', ['Store VAT invoices inside Receipt Vault to back up', 'every claimable deduction during audits.']);
    c.footerBar(15, TOTAL, 'Monthly VAT example: ₦375,000 Output VAT − ₦150,000 Input VAT = ₦225,000 Net Payable.', 'Source: Nigeria Tax Act 2025 (effective Jan 1, 2026)  ·  Last checked: 2026-12-30.');
    return c.save('15_ng_vat.png');
  }
);

// 16: Phase 2/3 & Global Country Profiles
addChapter(
  '16_global_phases',
  'Nigeria Phases 1–3 & Global Country Profiles',
  `Transparency about what is live versus what is coming next is core to Noryva. We never publish unverified tax rates. For Nigeria, Phase 1 is live right now: Personal Income Tax with Rent Relief, Company Income Tax with the four percent Development Levy, and seven point five percent V A T. Phase 2 modules—Withholding Tax, P A Y E payroll automation, and Capital Gains Tax—are clearly labeled Coming soon until fully verified. Phase 3 covers Petroleum Profits and Hydrocarbon Tax, which require a dedicated specialist. Because Noryva is built with isolated country rule modules, you can also switch between six supported calculator profiles without touching Nigeria's rules: Nigeria in naira, Ghana in cedis with the first five thousand eight hundred and eighty at zero percent, the United Kingdom in pounds with H M R C bands and National Insurance, Canada in Canadian dollars with provincial estimates, China in yuan, and the United States in dollars with filing statuses and optional state rates.`,
  () => {
    const c = new Canvas(false);
    c.header(16, TOTAL, 'Part H · Roadmap & Global Rules', 'Nigeria Phases 1–3 & Multi-Country Tax Profiles', 'Built Nigeria-first with isolated rules so six countries work independently — never unverified rates.');

    c.cardBox(72, 266, 860, 642, 28);
    c.t('Nigeria Tax Module Status', 112, 304, 26, '#111418', true);
    const phases = [
      ['PHASE 1', 'LIVE', 'Personal Income Tax (PIT) with Rent Relief', '#CCFF33', '#111418'],
      ['PHASE 1', 'LIVE', 'Companies Income Tax (CIT) & 4% Dev Levy', '#CCFF33', '#111418'],
      ['PHASE 1', 'LIVE', 'Value Added Tax (VAT 7.5%)', '#CCFF33', '#111418'],
      ['PHASE 2', 'COMING SOON', 'Withholding Tax (WHT)', '#F1F3EC', '#5B616E'],
      ['PHASE 2', 'COMING SOON', 'Pay-As-You-Earn (PAYE) Payroll', '#F1F3EC', '#5B616E'],
      ['PHASE 2', 'COMING SOON', 'Capital Gains Tax (CGT)', '#F1F3EC', '#5B616E'],
      ['PHASE 3', 'SPECIALIST', 'Petroleum Profits & Hydrocarbon Tax', '#111418', '#CCFF33'],
    ];
    phases.forEach(([ph, st, name, bg, fg], i) => {
      const py = 364 + i * 74;
      c.rect(112, py, 780, 60, 14, i < 3 ? '#F6F7F2' : '#FFFFFF', 'rgba(17,20,24,0.08)', 1);
      c.pill(128, py + 14, 168, 32, `${ph} · ${st}`, bg, fg, 10, true);
      c.t(name, 314, py + 20, 16, '#111418', i < 3);
    });

    c.cardBox(970, 266, 878, 642, 28);
    c.t('Supported Global Calculator Profiles', 1010, 304, 26, '#111418', true);
    c.t('Switch in Tax Centre or jump directly via /tax?country=XX', 1010, 342, 15, '#5B616E', false);
    const countries = [
      ['NG', 'Nigeria (Default)', 'NGN ₦ · NTA 2025 · 0%–25% · Rent Relief'],
      ['GH', 'Ghana', 'GHS ₵ · GRA PAYE · First ₵5,880 at 0%'],
      ['UK', 'United Kingdom', 'GBP £ · HMRC 2026/27 · rUK / Scotland + NI'],
      ['CA', 'Canada', 'CAD CA$ · CRA 2026 · BPA CA$16,129 + Prov.'],
      ['CN', 'China', 'CNY ¥ · STA 2026 · ¥60k deduction · 3%–45%'],
      ['US', 'United States', 'USD $ · IRS 2026 · 3 Filing Statuses + State'],
    ];
    countries.forEach(([code, name, info], i) => {
      const cy = 390 + i * 78;
      c.rect(1010, cy, 798, 64, 16, i === 0 ? '#0D1326' : '#F6F7F2');
      c.pill(1030, cy + 14, 58, 36, code, '#CCFF33', '#111418', 15, true);
      c.t(name, 1106, cy + 12, 17, i === 0 ? '#FFFFFF' : '#111418', true);
      c.t(info, 1106, cy + 36, 13, i === 0 ? '#AEB6D0' : '#5B616E', false);
    });
    c.t('Plan tier controls multi-country calculator exports (NG Trial/Weekly/Monthly · GH Quarterly · All Yearly).', 1010, 868, 12.5, '#5B616E', false);
    c.footerBar(16, TOTAL, 'Phase 1 is live today; Phase 2 tools show "Coming soon" and Phase 3 is Specialist only.', 'Unverified rates are never published — each country rule file stays cleanly isolated.');
    return c.save('16_global_phases.png');
  }
);

// 17: Deadline Calendar & .ics Export
addChapter(
  '17_calendar',
  'Deadline Calendar, Custom Reminders & .ics Export',
  `Open Reports and Calendar in the sidebar so you never miss a filing deadline. Noryva pre-loads Nigeria's statutory filing dates for your account mode: monthly P A Y E remittance due by the tenth of the following month, monthly V A T filing and remittance due by the twenty-first, monthly Withholding Tax return also due by the twenty-first, the annual employer P A Y E Form H 1 due January thirty-first, and Companies Income Tax returns due within six months after accounting year-end—June thirtieth for December year-ends. You can also add your own custom reminders right below the table, and just like transactions, unfinished reminder entries auto-save privately for your account. Best of all, click Download dot I C S File to import your entire deadline schedule into Google Calendar, Apple Calendar, or Outlook in one click.`,
  () => {
    const c = new Canvas(false);
    c.header(17, TOTAL, 'Part I · Stay Ahead of Due Dates', 'Deadline Calendar, Custom Reminders & .ics Export', 'Pre-loaded Nigeria statutory dates plus custom reminders — sync straight to your phone calendar.');

    const { mainX, mainY, mainW } = c.drawMiniWorkspace(72, 260, 1260, 654, 'reports');
    c.t('Reports & Deadline Calendar', mainX + 8, mainY + 4, 23, '#111418', true);
    c.pill(mainX + mainW - 210, mainY + 2, 200, 36, 'Download .ics File', '#CCFF33', '#111418', 13, true);

    c.rect(mainX, mainY + 56, mainW, 336, 20, '#FFFFFF', 'rgba(17,20,24,0.08)', 1.5);
    [
      ['Monthly PAYE Remittance', 'PAYE / Payroll', '2027-01-10', 'Due 10th monthly', '#CCFF33', '#111418'],
      ['Monthly VAT Filing (NRS)', 'VAT / Indirect', '2027-01-21', 'Due 21st monthly', '#CCFF33', '#111418'],
      ['Monthly WHT Return', 'Withholding Tax', '2027-01-21', 'Due 21st monthly', '#F1F3EC', '#111418'],
      ['Annual Employer PAYE (Form H1)', 'PAYE / Payroll', '2027-01-31', 'Annual schedule', '#F1F3EC', '#111418'],
      ['CIT Return (Dec 31 year-end)', 'Corporate Tax', '2027-06-30', '6 mo post year-end', '#111418', '#FFFFFF'],
    ].forEach(([title, cat, dt, note, bg, fg], i) => {
      const dy = mainY + 76 + i * 62;
      c.rect(mainX + 18, dy, mainW - 36, 50, 12, '#F6F7F2');
      c.pill(mainX + 30, dy + 11, 118, 28, dt, bg, fg, 12, true);
      c.t(title, mainX + 166, dy + 16, 14, '#111418', true);
      c.t(cat, mainX + 510, dy + 16, 12, '#5B616E', false);
      c.t(note, mainX + 686, dy + 16, 12, '#5B616E', true);
    });

    c.rect(mainX, mainY + 412, mainW, 110, 18, '#FFFFFF', '#111418', 1.5);
    c.t('Add Custom Reminder (Draft auto-saved per user)', mainX + 20, mainY + 428, 14, '#111418', true);
    c.rect(mainX + 20, mainY + 462, 540, 40, 10, '#F6F7F2', 'rgba(17,20,24,0.12)', 1);
    c.t('Gather Q1 rent & vendor VAT receipts', mainX + 36, mainY + 474, 13, '#111418', false);
    c.pill(mainX + mainW - 196, mainY + 462, 176, 40, '+ Add Reminder', '#111418', '#FFFFFF', 13, true);

    c.cardBox(1366, 260, 482, 654, 26);
    c.t('Sync to Any Calendar', 1400, 300, 24, '#111418', true);
    c.bulletItem(1400, 368, 1, 'One-Click .ics Export', ['Works with Google Calendar,', 'Apple Calendar & Outlook.']);
    c.bulletItem(1400, 474, 2, 'Urgency Highlights', ['Color-coded badges flag dates', 'approaching soonest first.']);
    c.bulletItem(1400, 580, 3, 'Mode-Aware Deadlines', ['Switches automatically between', 'Individual & Business schedules.']);
    c.rect(1400, 696, 414, 124, 18, '#0D1326');
    c.t('Also inside Reports & Calendar:', 1426, 720, 15, '#CCFF33', true);
    c.t('Download your Tax-Ready Report', 1426, 752, 15, '#FFFFFF', true);
    c.t('Pack (PDF summary + CSV export)', 1426, 780, 14, '#AEB6D0', false);
    c.footerBar(17, TOTAL, 'Track PAYE (10th), VAT & WHT (21st), Form H1 (Jan 31) and CIT (Jun 30), then export .ics.', 'Custom reminders keep unfinished drafts safely per user until added or logged out.');
    return c.save('17_calendar.png');
  }
);

// 18: Reports, Ask a Tax Expert, AI Assistant, Feedback & Plans
addChapter(
  '18_reports_plans',
  'Reports, Ask a Tax Expert, AI Assistant & Plans',
  `Inside Reports and Calendar, you can also download a clean Tax-Ready Report Pack. P D F exports are included on every plan including your Free Trial. Moving up to Monthly unlocks the spreadsheet workspace and C S V exports along with one hundred and fifty A I questions per month. Quarterly raises that to six hundred questions, adds advanced graphs, P N G chart snapshots, and Ghana rules. Yearly unlocks three thousand A I questions, annual tax reports, priority support, and all supported countries. Look in the sidebar for Ask a Tax Expert—marked Coming soon while we onboard verified partners—where you will preview choosing exactly which records to share. Anytime you need quick guidance, tap the floating A I assistant button, visit slash help for checklists and beginner guides, or open slash feedback to send a Suggestion, Problem, or Praise with a star rating. All feedback is protected privately so users can never read one another's submissions.`,
  () => {
    const c = new Canvas(false);
    c.header(18, TOTAL, 'Part J · Exports, Help & Pricing', 'Reports, Ask a Tax Expert, AI Assistant & Plans', 'Download tax-ready summaries, ask questions, share private feedback, or upgrade anytime.');

    const cw = 868, ch = 292;
    c.cardBox(72, 266, cw, ch, 26);
    c.pill(110, 300, 232, 32, 'TAX-READY EXPORTS', '#CCFF33', '#111418', 12, true);
    c.t('Export Your Numbers Anytime', 110, 350, 26, '#111418', true);
    c.t('✓  PDF Tax-Ready Summary  —  All plans & Free Trial', 110, 408, 17, '#111418', false);
    c.t('✓  CSV Spreadsheet Export   —  Monthly plan & above', 110, 444, 17, '#111418', false);
    c.t('✓  PNG Chart Snapshot       —  Quarterly plan & above', 110, 480, 17, '#111418', false);
    c.t('✓  Annual Report Pack       —  Yearly plan', 110, 516, 17, '#111418', false);

    c.cardBox(980, 266, cw, ch, 26);
    c.pill(1018, 300, 248, 32, 'COMING SOON  ·  PREVIEW', '#111418', '#CCFF33', 12, true);
    c.t('Ask a Tax Expert', 1018, 350, 26, '#111418', true);
    c.t('Request a review from a verified tax professional once', 1018, 408, 17, '#5B616E', false);
    c.t('verified partner onboarding launches.', 1018, 436, 17, '#5B616E', false);
    c.t('You stay in control: select exactly which records,', 1018, 478, 17, '#5B616E', false);
    c.t('receipts & summaries to share before submitting.', 1018, 506, 17, '#5B616E', false);

    c.cardBox(72, 590, cw, ch, 26, '#0D1326');
    c.pill(110, 624, 232, 32, 'PLANS & FREE TRIAL', '#CCFF33', '#111418', 12, true);
    c.t('Flexible Plan Cadences', 110, 674, 26, '#FFFFFF', true);
    [
      ['Free Trial', '3 free tries · NG'],
      ['Weekly', '20 AI Qs / wk · NG'],
      ['Monthly', '150 AI Qs · CSV + Sheet'],
      ['Quarterly', '600 AI Qs · NG + GH'],
      ['Yearly', '3,000 AI Qs · All countries'],
    ].forEach(([nm, info], i) => {
      const px = 110 + (i % 3) * 268;
      const py = 732 + Math.floor(i / 3) * 66;
      c.rect(px, py, 250, 54, 12, '#18213F', 'rgba(255,255,255,0.12)', 1);
      c.t(nm, px + 14, py + 8, 15, '#CCFF33', true);
      c.t(info, px + 14, py + 30, 12, '#AEB6D0', false);
    });

    c.cardBox(980, 590, cw, ch, 26);
    c.pill(1018, 624, 232, 32, 'SUPPORT & FEEDBACK', '#F1F3EC', '#111418', 12, true);
    c.t('AI Assistant, Help & Feedback', 1018, 674, 26, '#111418', true);
    c.t('•  Floating AI Assistant explains formulas & tax terms.', 1018, 730, 17, '#111418', false);
    c.t('•  Help (/help) includes checklists & beginner guides.', 1018, 768, 17, '#111418', false);
    c.t('•  Feedback (/feedback): Suggestion, Problem or Praise', 1018, 806, 17, '#111418', false);
    c.t('   with star rating — private via row-level security.', 1018, 834, 16, '#5B616E', false);
    c.footerBar(18, TOTAL, 'Start with 3 free tries on Nigeria, export PDF summaries anytime, and share private feedback.', 'Support email: ayomidelee11@gmail.com  ·  Feedback is never visible to other users.');
    return c.save('18_reports_plans.png');
  }
);

// 19: Auto-Logout, Resume & Outro
addChapter(
  '19_security_outro',
  '30-Minute Auto-Logout, Resume & Wrap-Up',
  `Finally, let's cover how Noryva keeps your session safe when you step away. After thirty minutes without activity, Noryva signs you out automatically and redirects you to login with the notice "You were signed out due to inactivity." One full minute beforehand, a friendly warning popup counts down the final sixty seconds—click Stay signed in to keep working right away, or Log out to end your session. Activity in any one open browser tab keeps all your other Noryva tabs signed in, and if you close your laptop and reopen it more than thirty minutes later, Noryva checks the clock immediately before showing the workspace. Notice the smart difference on drafts: an inactivity timeout keeps your last page, tab, and unfinished form entries so you can resume right where you stopped after signing back in—whereas clicking explicit Log out clears your unfinished drafts for privacy and returns you cleanly to the homepage. Thank you for watching this complete Noryva walkthrough! If you ever need help, email ayomidelee11 at gmail dot com, and always verify tax estimates with your tax authority or advisor before filing.`,
  () => {
    const c = new Canvas(true);
    c.header(19, TOTAL, 'Part K · Session Security & Logout', '30-Minute Inactivity Auto-Logout & Resume', 'Automatic protection for idle sessions — while letting you resume cleanly right where you stopped.');

    const cards = [
      ['1. AUTO-LOGOUT', '30 Min Idle Timeout', [
        'After 30 minutes without activity,',
        'Noryva signs you out and redirects',
        'to /login with:',
        '"You were signed out due to',
        'inactivity."',
        '',
        'Activity in one tab counts for all',
        'open tabs & checks on reopen.',
      ]],
      ['2. WARNING POPUP', '1-Minute Heads-Up', [
        'Before signing you out, a dialog',
        'counts down the final 60 seconds.',
        '',
        'Click "Stay signed in" to keep',
        'working right away — or click',
        '"Log out" to finish your session.',
      ]],
      ['3. RESUME & LOG OUT', 'Smart Draft Rules', [
        'Timeout or login (Email or Google)',
        'resumes your last safe internal',
        'page & active workspace tab.',
        '',
        'Explicit "Log out" clears your',
        'unfinished form drafts and sends',
        'you cleanly back to the homepage.',
      ]],
    ];
    cards.forEach(([badge, title, lines], i) => {
      const cx = 72 + i * 604;
      c.cardBox(cx, 272, 568, 434, 26, '#18213F');
      c.pill(cx + 36, 310, 224, 34, badge, '#CCFF33', '#111418', 12, true);
      c.t(title, cx + 36, 364, 28, '#FFFFFF', true);
      lines.forEach((ln, li) => {
        const isQuote = ln.startsWith('"') || ln.endsWith('."');
        c.t(ln, cx + 36, 422 + li * 30, 17, isQuote ? '#CCFF33' : '#AEB6D0', isQuote);
      });
    });

    c.rect(72, 738, 1776, 152, 24, '#18213F', '#CCFF33', 2);
    c.circle(136, 814, 28, '#CCFF33');
    c.t('!', 129, 792, 36, '#111418', true);
    c.t('Full Journey:  Login  →  Guided Setup  →  Income/Expenses  →  Receipt Vault  →  PIT / CIT / VAT  →  Calendar & .ics  →  Reports  →  Safe Logout', 188, 778, 18.5, '#FFFFFF', true);
    c.t('Support: ayomidelee11@gmail.com   ·   Live site: https://noryvawebsite.vercel.app   ·   Estimates only — verify before filing.', 188, 824, 16, '#AEB6D0', false);
    c.footerBar(19, TOTAL, 'Thank you for watching the complete narrated Noryva A–Z Guide!', 'Bookmark /videos/index.html or download the MP4 anytime for offline reference.');
    return c.save('19_security_outro.png');
  }
);

// ---------------------------------------------------------------------------
// TTS generator with caching & retry
// ---------------------------------------------------------------------------
async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function generateVoiceWav(slug, narration) {
  const wavPath = path.join(AUDIO_DIR, `${slug}.wav`);
  if (fs.existsSync(wavPath) && fs.statSync(wavPath).size > 10000) {
    return wavPath;
  }
  const MAX_TRIES = 3;
  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: narration,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Warm, articulate, calm, clear product tutorial narrator speaking at a comfortable, easy-to-follow pace',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ language: 'en-US', voice: 'Kore' }],
        },
        store: false,
      });
      const b64 = interaction.output_audio?.data;
      if (!b64) throw new Error('No audio data returned from TTS.');
      fs.writeFileSync(wavPath, Buffer.from(b64, 'base64'));
      return wavPath;
    } catch (err) {
      console.warn(`  ! TTS retry ${attempt}/${MAX_TRIES} for ${slug}:`, err.message);
      if (attempt === MAX_TRIES) throw err;
      await sleep(1500 * attempt);
    }
  }
}

function getDuration(filePath) {
  const out = execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    filePath,
  ]).toString().trim();
  return parseFloat(out);
}

// ---------------------------------------------------------------------------
// Pipeline execution: slides + TTS (small concurrency) + per-segment encode + concat
// ---------------------------------------------------------------------------
async function main() {
  console.log(`Step 1/4: Rendering ${chapters.length} Full HD 1080p slides...`);
  const items = chapters.map((ch) => {
    const png = ch.builder();
    console.log(`  ✓ slide ${ch.slug}.png`);
    return { ...ch, png };
  });

  console.log(`\nStep 2/4: Generating studio voiceover via gemini-3.8-flash-lite-tts (Kore)...`);
  const CONCURRENCY = 2;
  for (let i = 0; i < items.length; i += CONCURRENCY) {
    const batch = items.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (it) => {
        const wav = await generateVoiceWav(it.slug, it.narration);
        const dur = getDuration(wav);
        it.wav = wav;
        it.audioDur = dur;
        it.segDur = +(dur + PAD_END_SEC).toFixed(2);
        console.log(`  ✓ audio ${it.slug}.wav (${dur.toFixed(1)}s → seg ${it.segDur.toFixed(1)}s)`);
      })
    );
  }

  console.log(`\nStep 3/4: Encoding ${items.length} synchronized video+audio segments...`);
  const concatLines = [];
  const manifest = [];
  let cursor = 0;
  for (const it of items) {
    const segPath = path.join(SEG_DIR, `${it.slug}.mp4`);
    const fadeOutStart = Math.max(0, +(it.segDur - 0.35).toFixed(2));
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-loop', '1',
        '-framerate', String(FPS),
        '-i', it.png,
        '-i', it.wav,
        '-filter_complex',
        `[0:v]format=yuv420p,setsar=1,fade=t=in:st=0:d=0.35,fade=t=out:st=${fadeOutStart}:d=0.35[v];[1:a]aresample=48000,apad=pad_dur=${PAD_END_SEC},atrim=0:${it.segDur},afade=t=in:st=0:d=0.08,afade=t=out:st=${Math.max(0, +(it.segDur - 0.15).toFixed(2))}:d=0.15[a]`,
        '-map', '[v]',
        '-map', '[a]',
        '-t', String(it.segDur),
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
      ],
      { stdio: 'pipe' }
    );
    const startSec = Math.round(cursor);
    const mm = String(Math.floor(startSec / 60)).padStart(2, '0');
    const ss = String(startSec % 60).padStart(2, '0');
    manifest.push({ slug: it.slug, title: it.title, startSec, label: `${mm}:${ss}`, duration: it.segDur });
    console.log(`  ✓ segment ${it.slug}.mp4 (${mm}:${ss}, ${it.segDur.toFixed(1)}s)`);
    concatLines.push(`file '${segPath}'`);
    cursor += it.segDur;
  }

  console.log(`\nStep 4/4: Concatenating into final MP4 with +faststart...`);
  const listPath = path.join(WORK_DIR, 'concat_list.txt');
  fs.writeFileSync(listPath, concatLines.join('\n'));
  const finalMp4 = path.join(OUT_DIR, 'noryva-a-to-z-walkthrough.mp4');
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', listPath,
      '-c', 'copy',
      '-movflags', '+faststart',
      finalMp4,
    ],
    { stdio: 'pipe' }
  );

  // Update poster thumbnail from polished 00_welcome.png
  fs.copyFileSync(path.join(SLIDE_DIR, '00_welcome.png'), path.join(OUT_DIR, 'noryva-walkthrough-poster.png'));
  fs.writeFileSync(path.join(WORK_DIR, 'chapters.json'), JSON.stringify(manifest, null, 2));

  const sizeMb = (fs.statSync(finalMp4).size / (1024 * 1024)).toFixed(2);
  const totalDur = getDuration(finalMp4);
  const totalMin = Math.floor(totalDur / 60);
  const totalSec = Math.round(totalDur % 60);
  console.log(`\nDONE! ${finalMp4}`);
  console.log(`Size: ${sizeMb} MB | Total Duration: ${totalMin}m ${String(totalSec).padStart(2, '0')}s (${totalDur.toFixed(1)}s)`);
  console.log('CHAPTERS:');
  console.log(JSON.stringify(manifest, null, 2));
}

main().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
