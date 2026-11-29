/* OLI TYPING ARENA - script.js
   Practice. Play. Improve.
   Vanilla JavaScript - no libraries, works offline. */
(function () {
'use strict';

/* =========================================================
   1. HELPERS
   ========================================================= */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function fmtTime(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
function fmtDuration(sec) {
  sec = Math.round(sec || 0);
  if (sec < 60) return sec + 's';
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h > 0 ? h + 'h ' + m + 'm' : m + 'm ' + (sec % 60) + 's';
}
function dateKey(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function setText(id, v) { const e = document.getElementById(id); if (e) e.textContent = v; }

/* =========================================================
   2. LOCAL STORAGE DATABASE
   ========================================================= */
const STORE_KEY = 'oliTypingArena.v1';
function defaultDB() {
  return { player: null, settings: { sound: true, keySound: true, theme: 'dark', fontSize: 24 }, sessions: [], highScores: {}, customText: '' };
}
function loadDB() {
  const d = defaultDB();
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        d.player = o.player || null;
        Object.assign(d.settings, o.settings || {});
        d.sessions = Array.isArray(o.sessions) ? o.sessions : [];
        d.highScores = o.highScores || {};
        d.customText = typeof o.customText === 'string' ? o.customText : '';
      }
    }
  } catch (e) { /* ignore broken data */ }
  return d;
}
let db = loadDB();
function saveDB() { try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); } catch (e) { /* storage full/blocked */ } }
function addSession(s) {
  s.ts = Date.now(); s.date = dateKey();
  db.sessions.push(s);
  if (db.sessions.length > 1000) db.sessions.splice(0, db.sessions.length - 1000);
  saveDB();
}
function getStats() {
  let secs = 0, score = 0, games = 0, wSum = 0, wN = 0, best = 0, aSum = 0, aN = 0;
  db.sessions.forEach(x => {
    secs += x.duration || 0; score += x.score || 0;
    if (x.type === 'game') games++;
    if (x.wpm > 0) { wSum += x.wpm; wN++; best = Math.max(best, x.wpm); }
    if (typeof x.accuracy === 'number') { aSum += x.accuracy; aN++; }
  });
  return { secs, score, games, count: db.sessions.length, bestWpm: best,
    avgWpm: wN ? Math.round(wSum / wN) : 0, avgAcc: aN ? Math.round(aSum / aN * 10) / 10 : 0 };
}
function dayTotals(n) {
  const out = [], map = {}, now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const o = { key: dateKey(d), label: d.toLocaleDateString(undefined, { weekday: 'short' }), secs: 0, sessions: 0, bestWpm: 0 };
    out.push(o); map[o.key] = o;
  }
  db.sessions.forEach(x => { const o = map[x.date]; if (o) { o.secs += x.duration || 0; o.sessions++; o.bestWpm = Math.max(o.bestWpm, x.wpm || 0); } });
  return out;
}
function dayStreak() {
  const days = new Set(db.sessions.map(x => x.date));
  const d = new Date(); let n = 0;
  if (!days.has(dateKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(dateKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* =========================================================
   3. SOUND (Web Audio - no files needed)
   ========================================================= */
let actx = null;
function getCtx() {
  if (actx === null) { try { const C = window.AudioContext || window.webkitAudioContext; actx = C ? new C() : false; } catch (e) { actx = false; } }
  if (actx && actx.state === 'suspended') { actx.resume().catch(() => {}); }
  return actx;
}
function tone(f, d, type, vol, delay, endF) {
  const c = getCtx(); if (!c) return;
  try {
    const t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (endF) o.frequency.exponentialRampToValueAtTime(endF, t + d);
    g.gain.setValueAtTime(vol || 0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.02);
  } catch (e) { /* ignore audio errors */ }
}
const Sound = {
  key() { if (db.settings.keySound) tone(700 + Math.random() * 140, 0.035, 'square', 0.02); },
  good() { if (db.settings.sound) { tone(660, 0.09, 'triangle', 0.07); tone(990, 0.1, 'triangle', 0.06, 0.07); } },
  bad() { if (db.settings.sound) tone(180, 0.16, 'sawtooth', 0.05, 0, 90); },
  blast() { if (db.settings.sound) { tone(300, 0.25, 'sawtooth', 0.07, 0, 60); tone(900, 0.12, 'square', 0.04); } },
  win() { if (db.settings.sound) [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.08, i * 0.12)); },
  over() { if (db.settings.sound) [440, 349, 262].forEach((f, i) => tone(f, 0.22, 'triangle', 0.07, i * 0.15)); },
  tick() { if (db.settings.sound) tone(880, 0.08, 'sine', 0.06); }
};

/* =========================================================
   4. UI HELPERS: toast, confirm, theme
   ========================================================= */
let toastTimer = 0;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
function askConfirm(msg, onYes) {
  $('#modalMsg').textContent = msg; $('#modal').hidden = false;
  const close = () => { $('#modal').hidden = true; $('#modalYes').onclick = null; $('#modalNo').onclick = null; };
  $('#modalYes').onclick = () => { close(); onYes(); };
  $('#modalNo').onclick = close;
}
function applySettings() {
  document.body.dataset.theme = db.settings.theme === 'light' ? 'light' : 'dark';
  document.documentElement.style.setProperty('--type-size', db.settings.fontSize + 'px');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', db.settings.theme === 'light' ? '#eef1ff' : '#05060d');
}
function animateNumber(id, to, fmt) {
  const el = document.getElementById(id); if (!el) return;
  fmt = fmt || (v => String(Math.round(v)));
  const start = performance.now(), dur = 600;
  function step(now) {
    const p = clamp((now - start) / dur, 0, 1);
    el.textContent = fmt(to * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(step); else el.textContent = fmt(to);
  }
  requestAnimationFrame(step);
}

/* =========================================================
   5. SVG CHARTS
   ========================================================= */
function lineChart(values, color, fixedMax, unit) {
  if (values.length < 2) return '<div class="empty">Complete at least 2 sessions to see this chart.</div>';
  const W = 640, H = 240, L = 44, R = 14, T = 16, B = 28, n = values.length;
  const maxV = fixedMax || Math.max(10, Math.ceil(Math.max.apply(null, values) * 1.15 / 10) * 10);
  const x = i => L + i * (W - L - R) / (n - 1), y = v => T + (H - T - B) * (1 - v / maxV);
  let grid = '';
  for (let k = 0; k <= 4; k++) {
    const v = maxV * k / 4, yy = y(v);
    grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" stroke="rgba(150,160,200,.18)"/><text x="' + (L - 8) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="11" fill="#8b93b8">' + Math.round(v) + '</text>';
  }
  const pts = values.map((v, i) => [x(i), y(v)]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const area = line + ' L' + x(n - 1) + ' ' + y(0) + ' L' + x(0) + ' ' + y(0) + ' Z';
  const gid = 'g' + color.replace('#', '');
  const dots = pts.map((p, i) => '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="4" fill="' + color + '"><title>#' + (i + 1) + ': ' + values[i] + unit + '</title></circle>').join('');
  const xl = '<text x="' + L + '" y="' + (H - 8) + '" font-size="11" fill="#8b93b8">oldest</text><text x="' + (W - R) + '" y="' + (H - 8) + '" text-anchor="end" font-size="11" fill="#8b93b8">latest</text>';
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img"><defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + color + '" stop-opacity=".45"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' +
    grid + '<path d="' + area + '" fill="url(#' + gid + ')"/><path d="' + line + '" fill="none" stroke="' + color + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>' + dots + xl + '</svg>';
}
function barChart(items, color, unit) {
  const W = 640, H = 220, L = 10, R = 10, T = 24, B = 28, n = items.length;
  const maxV = Math.max(5, Math.max.apply(null, items.map(i => i.value)) * 1.2);
  const bw = (W - L - R) / n;
  let out = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img"><defs><linearGradient id="bgrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00d4ff"/><stop offset="1" stop-color="' + color + '"/></linearGradient></defs>';
  items.forEach((it, i) => {
    const h = (H - T - B) * (it.value / maxV), xx = L + i * bw + bw * 0.2, ww = bw * 0.6, yy = H - B - h;
    out += '<rect x="' + xx + '" y="' + yy + '" width="' + ww + '" height="' + Math.max(h, 2) + '" rx="6" fill="url(#bgrad)" opacity="' + (it.value ? 1 : 0.25) + '"><title>' + it.label + ': ' + it.value + unit + '</title></rect>' +
      '<text x="' + (xx + ww / 2) + '" y="' + (H - 9) + '" text-anchor="middle" font-size="12" fill="#8b93b8">' + esc(it.label) + '</text>' +
      (it.value ? '<text x="' + (xx + ww / 2) + '" y="' + (yy - 6) + '" text-anchor="middle" font-size="12" fill="#e8ecff" font-weight="700">' + it.value + '</text>' : '');
  });
  return out + '</svg>';
}

/* =========================================================
   6. TEXT CONTENT
   ========================================================= */
const PARAS = {
  beginner: [
    `The sun is up and the sky is blue. I sit at my desk and open my book. I like to learn new things every day. Practice makes me better, so I type a little each day.`,
    `My dog runs in the park. He likes to jump and play with a red ball. When the sun goes down, we walk home. Then we eat dinner and rest.`,
    `A cat sat on the mat. It was a warm day and the cat was happy. The cat looked at the bird in the tree. The bird sang a sweet song.`,
    `I go to class three days a week. My teacher shows me how to use the computer. I type the lines on the page. Each day I get a little faster.`,
    `We have a small garden at home. We plant seeds in the spring. The rain helps them grow. Soon we pick fresh fruit and share it with friends.`,
    `Good typing is easy to learn. Sit up straight and keep your hands on the keys. Look at the screen and not at your fingers. Go slow and be calm.`
  ],
  intermediate: [
    `Learning to type well takes patience and regular practice. Place your fingers on the home row, keep your wrists relaxed, and let each finger reach for its own keys. Accuracy always comes first, because speed will follow naturally once your hands remember the layout.`,
    `A word processor like Microsoft Word helps people write letters, reports, and certificates. You can change the font, adjust the margins, add a heading, and save the file with a single click. Knowing the keyboard shortcuts saves a lot of time every day.`,
    `Every morning the market opens early, and the streets fill with the smell of fresh bread and ripe mangoes. Vendors call out their prices while customers compare the fruit, pay with coins, and carry their bags home before the heat of the afternoon arrives.`,
    `Computers are used almost everywhere today: in schools, hospitals, banks, and shops. A person who can type quickly and correctly can finish office work faster, send clear messages, and prepare neat documents without feeling tired or rushed.`,
    `Rivers have shaped human history for thousands of years. Early cities grew along their banks, farmers used the water for their crops, and traders carried goods by boat from one town to the next. Even today, many people depend on rivers for food and travel.`,
    `To improve your skills, set a small goal each day. Type for ten minutes, check your mistakes, and try again. After a few weeks you will notice that your speed has increased, your errors have dropped, and typing feels much more comfortable.`
  ],
  advanced: [
    `On 15 March 2024, the committee approved a budget of $48,750 for the new library; however, only 62% of the funds (about $30,225) were released in the first quarter. "We must plan carefully," said Dr. Patel, "because every rupee counts."`,
    `To format a document in Microsoft Word, select the text, press Ctrl+B for bold, Ctrl+I for italics, or Ctrl+U to underline. Use the Layout tab to set margins (1" on all sides), choose Portrait or Landscape orientation, and insert page numbers in the footer.`,
    `Photosynthesis is the process by which green plants convert sunlight, carbon dioxide, and water into glucose and oxygen: 6CO2 + 6H2O = C6H12O6 + 6O2. Without it, nearly all life on Earth - including humans - could not survive.`,
    `Certificate of Achievement: This is to certify that Ms. Anita Sharma successfully completed the Basic Computer Course (Batch #27) with Grade A+ on 30 June 2025. Issued by the Computer Education Centre, 14/B Park Street, Kolkata - 700016.`,
    `Effective communication isn't only about speaking well; it's also about listening carefully, choosing precise words, and writing clearly. A well-structured e-mail should include a subject line, a polite greeting, a concise message, and a courteous closing (e.g., "Best regards").`,
    `Cybersecurity experts recommend using unique, complex passwords containing at least 12 characters, including upper-case letters, lower-case letters, numbers (0-9), and symbols such as @, #, $, and !. Never share your password; enable two-factor authentication whenever possible.`
  ]
};
const RACE_SENTENCES = [
  `The quick brown fox jumps over the lazy dog while the sun sets behind the hills.`,
  `Practice every day and your fingers will fly across the keyboard like a champion.`,
  `A good typist keeps calm, looks at the screen, and lets the fingers do the work.`,
  `Speed is nice, but accuracy wins the race when every letter counts.`,
  `Computers help us write letters, make reports, and print beautiful certificates.`,
  `Under the bright lights, the drivers started their engines and roared down the track.`,
  `Keep your eyes on the road and your hands on the home row to reach the finish line.`,
  `Microsoft Word lets you change fonts, set margins, and save your work in seconds.`,
  `Brave racers never give up, even when the road is long and the turns are sharp.`,
  `Every great typist started with a single key, a little patience, and lots of practice.`,
  `The checkered flag waves for those who type with focus, rhythm, and confidence.`,
  `Smooth and steady strokes beat fast and sloppy ones every single time.`
];
const ACC_SENTENCES = [
  `Please save the file before closing.`, `The meeting starts at 10:30 sharp.`, `Select the text, then press Ctrl+B.`,
  `Our teacher said, "Practice makes perfect."`, `Invoice No. 4821 was paid on 5 May.`, `Open the Insert tab and choose Table.`,
  `She bought apples, oranges, and bananas.`, `Always check your spelling twice.`, `The total cost is $245.80 including tax.`,
  `Press Enter to start a new paragraph.`, `Don't forget to print two copies.`, `Align the heading to the center of the page.`,
  `Mr. Khan arrived at 9 a.m. on Monday.`, `Use a clear font like Arial or Calibri.`, `The certificate was signed by the Principal.`,
  `Typing is a skill that grows with time.`, `Set the margins to 1 inch on every side.`, `A balanced diet keeps the mind sharp.`,
  `Please reply to this e-mail by Friday.`, `Underline the title and make it bold.`, `Slow, careful typing beats fast, messy typing.`,
  `Page 7 of 12 is missing from the report.`, `Copy the file to the folder named "Work".`, `Great results come from daily effort.`
];
const WORDS = {
  easy: 'cat dog sun run map pen cup box fish book tree road star moon rain cake milk ball door lamp ship hand desk time word type game play fast jump home blue gold wind fire king bird farm leaf rock sand snow'.split(' '),
  mid: 'window garden pencil laptop mouse screen letter school teacher paper table button folder format margin header footer cursor shortcut keyboard monitor printer picture mobile orange yellow bridge market sunrise rocket planet thunder silver'.split(' '),
  hard: 'certificate document alignment paragraph formatting underline copyright orientation spreadsheet presentation application download password calculate introduction development information keyboard microscope. temperature adventure beautiful engineering'.replace('.', '').split(' ')
};

/* =========================================================
   7. TYPING ENGINE (used by Practice and Custom Text)
   ========================================================= */
function appendChars(container, text, spans) {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], s = document.createElement('span');
    s.className = 'ch';
    if (ch === '\n') { s.textContent = '↵'; s.classList.add('nl'); } else s.textContent = ch;
    frag.appendChild(s); spans.push(s);
    if (ch === '\n') frag.appendChild(document.createElement('br'));
  }
  container.appendChild(frag);
}

class TypingEngine {
  constructor(o) {
    this.box = o.box; this.textEl = o.textEl; this.input = o.input;
    this.onFirstKey = o.onFirstKey || function () {}; this.onUpdate = o.onUpdate || function () {}; this.onComplete = o.onComplete || function () {};
    this.text = ''; this.typed = ''; this.spans = []; this.keysOK = 0; this.keysBad = 0;
    this.started = false; this.active = false; this.cur = -1;
    const inp = this.input;
    inp.addEventListener('input', e => this.handleInput(e));
    inp.addEventListener('keydown', e => this.handleKey(e));
    ['paste', 'cut', 'drop'].forEach(ev => inp.addEventListener(ev, e => e.preventDefault()));
    ['mouseup', 'click', 'select', 'focus'].forEach(ev => inp.addEventListener(ev, () => this.caretToEnd()));
    inp.addEventListener('focus', () => this.box.classList.remove('blur'));
    inp.addEventListener('blur', () => { if (this.active) this.box.classList.add('blur'); });
  }
  caretToEnd() { try { const n = this.input.value.length; this.input.setSelectionRange(n, n); } catch (e) { /* ignore */ } }
  load(text) {
    this.text = text; this.typed = ''; this.keysOK = 0; this.keysBad = 0; this.started = false; this.cur = -1;
    this.input.value = ''; this.textEl.textContent = ''; this.spans = [];
    appendChars(this.textEl, text, this.spans);
    this.box.scrollTop = 0; this.markCursor();
  }
  append(more) { this.text += more; appendChars(this.textEl, more, this.spans); }
  activate() { this.active = true; this.input.disabled = false; this.box.classList.add('blur'); try { this.input.focus({ preventScroll: true }); } catch (e) { this.input.focus(); } }
  deactivate() { this.active = false; this.input.disabled = true; this.box.classList.remove('blur'); }
  handleKey(e) {
    if (!this.active) { e.preventDefault(); return; }
    const block = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown', 'Tab', 'Delete'];
    if (block.indexOf(e.key) !== -1) { e.preventDefault(); return; }
    if (e.key === 'Enter' && this.text[this.typed.length] !== '\n') { e.preventDefault(); return; }
    if (this.typed.length >= this.text.length && e.key !== 'Backspace') { e.preventDefault(); return; }
    if (e.key.length === 1 || e.key === 'Enter' || e.key === 'Backspace') Sound.key();
  }
  handleInput(e) {
    if (!this.active || (e && e.isComposing)) return;
    const v = this.input.value.replace(/\r/g, ''), prev = this.typed;
    if (v === prev) return;
    if (v.length > prev.length && v.indexOf(prev) === 0) {
      let add = v.slice(prev.length);
      if (prev.length + add.length > this.text.length) add = add.slice(0, this.text.length - prev.length);
      if (!add) { this.input.value = prev; return; }
      if (!this.started) { this.started = true; this.onFirstKey(); }
      for (let i = 0; i < add.length; i++) { if (add[i] === this.text[prev.length + i]) this.keysOK++; else this.keysBad++; }
      this.typed = prev + add; this.input.value = this.typed;
    } else if (v.length < prev.length && prev.indexOf(v) === 0) {
      this.typed = v;
    } else { this.input.value = prev; return; }
    this.paint(Math.min(prev.length, this.typed.length), Math.max(prev.length, this.typed.length));
    this.onUpdate();
    if (this.typed.length >= this.text.length) this.onComplete();
  }
  paint(from, to) {
    for (let i = from; i <= to && i < this.spans.length; i++) {
      const s = this.spans[i]; s.classList.remove('ok', 'bad');
      if (i < this.typed.length) s.classList.add(this.typed[i] === this.text[i] ? 'ok' : 'bad');
    }
    this.markCursor();
  }
  markCursor() {
    if (this.cur >= 0 && this.spans[this.cur]) this.spans[this.cur].classList.remove('cur');
    this.cur = this.typed.length;
    const s = this.spans[this.cur];
    if (s) {
      s.classList.add('cur');
      const top = s.offsetTop, box = this.box;
      if (top - box.scrollTop > box.clientHeight * 0.55 || top < box.scrollTop) box.scrollTop = Math.max(0, top - box.clientHeight * 0.3);
    }
  }
  counts() {
    let c = 0; const n = this.typed.length;
    for (let i = 0; i < n; i++) if (this.typed[i] === this.text[i]) c++;
    return { correct: c, incorrect: n - c };
  }
  metrics(elapsedMs) {
    const k = this.counts(), min = Math.max(elapsedMs, 1000) / 60000, total = this.keysOK + this.keysBad;
    return { correct: k.correct, incorrect: k.incorrect, missing: Math.max(0, this.text.length - this.typed.length),
      wpm: this.started ? Math.round((k.correct / 5) / min) : 0,
      accuracy: total ? Math.round(this.keysOK / total * 1000) / 10 : 100, mistakes: this.keysBad, keys: total };
  }
}

/* =========================================================
   8. NAVIGATION
   ========================================================= */
const VIEW_TITLES = { dashboard: 'Dashboard', practice: 'Typing Practice', games: 'Typing Games', game: 'Typing Games', custom: 'Custom Text', results: 'My Results', settings: 'Settings' };
let currentView = null;
function showView(name) {
  if (!VIEW_TITLES[name]) name = 'dashboard';
  if (currentView === 'practice') Practice.cancel();
  if (currentView === 'custom') Custom.cancel();
  if (currentView === 'game') Games.stop();
  $$('.view').forEach(v => { v.hidden = v.id !== 'view-' + name; });
  const navKey = name === 'game' ? 'games' : name;
  $$('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.go === navKey));
  currentView = name;
  setText('topTitle', VIEW_TITLES[name]);
  if (name === 'dashboard') renderDashboard();
  else if (name === 'practice') Practice.showSetup();
  else if (name === 'games') renderGamesMenu();
  else if (name === 'custom') Custom.showEditor();
  else if (name === 'results') renderResults();
  else if (name === 'settings') renderSettings();
  window.scrollTo(0, 0);
}

/* =========================================================
   9. DASHBOARD
   ========================================================= */
function renderDashboard() {
  const st = getStats(), h = new Date().getHours();
  const greet = h < 12 ? 'GOOD MORNING' : h < 17 ? 'GOOD AFTERNOON' : 'GOOD EVENING';
  setText('greetLine', greet);
  setText('welcomeName', 'Welcome, ' + (db.player ? db.player.name : 'Player') + '!');
  setText('welcomeSub', st.count ? 'Keep going - every session makes you faster.' : "Ready for your first practice? Let's go!");
  animateNumber('stAvg', st.avgWpm); animateNumber('stBest', st.bestWpm);
  animateNumber('stAcc', st.avgAcc, v => (Math.round(v * 10) / 10) + '%');
  animateNumber('stGames', st.games); animateNumber('stScore', st.score);
  setText('stTime', fmtDuration(st.secs));
  const days = dayTotals(7), today = days[days.length - 1];
  setText('dayToday', fmtDuration(today.secs)); setText('daySessions', today.sessions);
  setText('dayBest', today.bestWpm); setText('dayStreak', dayStreak() + (dayStreak() === 1 ? ' day' : ' days'));
  $('#weekChart').innerHTML = barChart(days.map(d => ({ label: d.label, value: Math.round(d.secs / 60 * 10) / 10 })), '#a855f7', ' min');
}

/* =========================================================
   10. TYPING PRACTICE
   ========================================================= */
const Practice = {
  level: 'beginner', mins: 1, engine: null, timer: 0, startAt: 0, running: false, total: 60, queue: [], level0: '',
  init() {
    this.engine = new TypingEngine({ box: $('#pBox'), textEl: $('#pText'), input: $('#pInput'),
      onFirstKey: () => this.onFirst(), onUpdate: () => this.refresh(), onComplete: () => this.finish('complete') });
    $$('#levelSeg button').forEach(b => b.addEventListener('click', () => {
      this.level = b.dataset.level; $$('#levelSeg button').forEach(x => x.classList.toggle('active', x === b));
    }));
    $$('#minChips button').forEach(b => b.addEventListener('click', () => {
      this.mins = parseInt(b.dataset.mins, 10); $$('#minChips button').forEach(x => x.classList.toggle('active', x === b));
    }));
    $('#startPractice').addEventListener('click', () => this.begin());
    $('#pStop').addEventListener('click', () => this.finish('stopped'));
    $('#pRestart').addEventListener('click', () => this.begin());
    $('#prAgain').addEventListener('click', () => this.begin());
    $('#prChange').addEventListener('click', () => this.showSetup());
    $('#pBox').addEventListener('click', () => { if (this.engine.active) this.engine.input.focus(); });
  },
  nextPara() {
    if (!this.queue.length) this.queue = shuffle(PARAS[this.level]);
    return this.queue.pop();
  },
  showSetup() {
    this.cancel();
    $('#practiceSetup').hidden = false; $('#practiceRun').hidden = true; $('#practiceResult').hidden = true;
  },
  begin() {
    this.cancel();
    this.queue = []; this.total = this.mins * 60;
    this.engine.load(this.nextPara() + ' ' + this.nextPara() + ' ');
    $('#practiceSetup').hidden = true; $('#practiceResult').hidden = true; $('#practiceRun').hidden = false;
    this.running = true; this.startAt = 0;
    this.engine.activate();
    this.hud({ wpm: 0, accuracy: 100, correct: 0, incorrect: 0 }, 0);
  },
  onFirst() {
    this.startAt = performance.now();
    this.timer = setInterval(() => this.tick(), 100);
  },
  elapsed() { return this.startAt ? performance.now() - this.startAt : 0; },
  tick() {
    const el = this.elapsed();
    if (el >= this.total * 1000) { this.finish('time'); return; }
    this.hud(this.engine.metrics(el), el);
  },
  refresh() {
    const e = this.engine;
    if (e.text.length - e.typed.length < 150) e.append(this.nextPara() + ' ');
    this.hud(e.metrics(this.elapsed()), this.elapsed());
  },
  hud(m, el) {
    setText('pWpm', m.wpm); setText('pAcc', m.accuracy + '%'); setText('pCorrect', m.correct); setText('pWrong', m.incorrect);
    setText('pTime', fmtTime(Math.max(0, this.total - el / 1000)));
    $('#pBar').style.width = clamp(el / (this.total * 1000) * 100, 0, 100) + '%';
  },
  finish(reason) {
    if (!this.running) return;
    this.running = false; clearInterval(this.timer); this.timer = 0;
    const el = reason === 'time' ? this.total * 1000 : Math.min(this.elapsed(), this.total * 1000);
    const m = this.engine.metrics(el);
    this.engine.deactivate();
    const prevBest = getStats().bestWpm;
    const saved = m.keys >= 5 && el >= 3000;
    const score = Math.round(m.correct * m.accuracy / 100);
    if (saved) addSession({ type: 'practice', mode: this.level, label: 'Practice - ' + this.level, duration: Math.round(el / 1000), wpm: m.wpm, accuracy: m.accuracy, correct: m.correct, wrong: m.incorrect, score: score });
    setText('prWpm', m.wpm); setText('prAcc', m.accuracy + '%'); setText('prCorrect', m.correct);
    setText('prWrong', m.incorrect); setText('prMist', m.mistakes); setText('prTime', fmtTime(el / 1000));
    let title = m.wpm < 15 ? 'Good start!' : m.wpm < 30 ? 'Nice progress!' : m.wpm < 45 ? 'Great job!' : m.wpm < 60 ? 'Excellent!' : 'Outstanding!';
    let msg = m.accuracy < 90 ? 'Tip: slow down a little. Aim for 95%+ accuracy first - speed follows.' : 'Keep practicing every day to get even faster.';
    if (!saved) msg = 'This session was too short to be saved. Type for a few seconds more next time.';
    const isBest = saved && m.wpm > prevBest && m.wpm > 0;
    setText('prBadge', isBest ? 'NEW PERSONAL BEST!' : 'SESSION COMPLETE');
    setText('prTitle', title); setText('prMsg', msg);
    $('#practiceRun').hidden = true; $('#practiceResult').hidden = false;
    if (isBest || m.wpm >= 20) Sound.win();
    window.scrollTo(0, 0);
  },
  cancel() {
    clearInterval(this.timer); this.timer = 0; this.running = false;
    if (this.engine) this.engine.deactivate();
  }
};

/* =========================================================
   11. CUSTOM TEXT PRACTICE
   ========================================================= */
function normalizeText(raw, lineBreaksAsSpace, simplify) {
  let t = raw.replace(/\r\n?/g, '\n').replace(/[\u2028\u2029]/g, '\n').replace(/ /g, ' ')
    .replace(/\t/g, '    ').replace(/[​‌‍﻿]/g, '').replace(/[\u{10000}-\u{10FFFF}]/gu, '');
  if (simplify) {
    t = t.replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"')
      .replace(/[–—−]/g, '-').replace(/…/g, '...').replace(/[•●]/g, '*');
  }
  t = t.split('\n').map(l => l.replace(/ +$/, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (lineBreaksAsSpace) t = t.replace(/ *\n+ */g, ' ');
  return t;
}
const Custom = {
  engine: null, timer: 0, startAt: 0, running: false, text: '',
  init() {
    this.engine = new TypingEngine({ box: $('#cBox'), textEl: $('#cText'), input: $('#cInput'),
      onFirstKey: () => this.onFirst(), onUpdate: () => this.refresh(), onComplete: () => this.finish('complete') });
    const area = $('#customText');
    area.addEventListener('input', () => { this.updateCount(); db.customText = area.value; saveDB(); });
    $('#customClear').addEventListener('click', () => { area.value = ''; db.customText = ''; saveDB(); this.updateCount(); area.focus(); });
    $('#customPaste').addEventListener('click', () => {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(t => { area.value = t; area.dispatchEvent(new Event('input')); toast('Text pasted'); })
          .catch(() => toast('Please press Ctrl+V inside the box to paste.'));
      } else toast('Please press Ctrl+V inside the box to paste.');
      area.focus();
    });
    $('#customStart').addEventListener('click', () => this.begin());
    $('#cFinish').addEventListener('click', () => this.finish('stopped'));
    $('#cRestart').addEventListener('click', () => this.begin(true));
    $('#cEdit').addEventListener('click', () => this.showEditor());
    $('#crAgain').addEventListener('click', () => this.begin(true));
    $('#crEdit').addEventListener('click', () => this.showEditor());
    $('#cBox').addEventListener('click', () => { if (this.engine.active) this.engine.input.focus(); });
  },
  updateCount() {
    const v = $('#customText').value, w = (v.trim().match(/\S+/g) || []).length;
    setText('customCount', v.length + ' characters · ' + w + ' words');
    $('#customError').hidden = true;
  },
  showEditor() {
    this.cancel();
    const area = $('#customText'); if (!area.value && db.customText) area.value = db.customText;
    this.updateCount();
    $('#customEditor').hidden = false; $('#customRun').hidden = true; $('#customResult').hidden = true;
  },
  begin(reuse) {
    this.cancel();
    if (!reuse || !this.text) {
      const t = normalizeText($('#customText').value, $('#optSpace').checked, $('#optQuotes').checked);
      if (t.length < 5) { $('#customError').hidden = false; return; }
      this.text = t;
    }
    this.engine.load(this.text); this.running = true; this.startAt = 0;
    $('#customEditor').hidden = true; $('#customResult').hidden = true; $('#customRun').hidden = false;
    this.engine.activate(); this.refresh();
  },
  onFirst() { this.startAt = performance.now(); this.timer = setInterval(() => this.refresh(), 250); },
  elapsed() { return this.startAt ? performance.now() - this.startAt : 0; },
  refresh() {
    const e = this.engine, el = this.elapsed(), m = e.metrics(el);
    setText('cWpm', m.wpm); setText('cAcc', m.accuracy + '%'); setText('cCorrect', m.correct);
    setText('cWrong', m.incorrect); setText('cMissing', m.missing); setText('cTime', fmtTime(el / 1000));
    $('#cBar').style.width = clamp(e.typed.length / Math.max(1, e.text.length) * 100, 0, 100) + '%';
  },
  finish() {
    if (!this.running) return;
    this.running = false; clearInterval(this.timer); this.timer = 0;
    const e = this.engine, el = this.elapsed(), m = e.metrics(el);
    e.deactivate();
    const saved = m.keys >= 5 && el >= 3000;
    if (saved) addSession({ type: 'custom', mode: 'custom', label: 'Custom text', duration: Math.round(el / 1000), wpm: m.wpm, accuracy: m.accuracy, correct: m.correct, wrong: m.incorrect, score: Math.round(m.correct * m.accuracy / 100) });
    setText('crWpm', m.wpm); setText('crAcc', m.accuracy + '%'); setText('crCorrect', m.correct);
    setText('crWrong', m.incorrect); setText('crMissing', m.missing); setText('crTime', fmtTime(el / 1000));
    // comparison view
    const cmp = $('#crCompare'); cmp.textContent = '';
    const spans = []; appendChars(cmp, e.text, spans);
    spans.forEach((s, i) => {
      if (i < e.typed.length) {
        if (e.typed[i] === e.text[i]) s.classList.add('ok');
        else { s.classList.add('bad'); s.title = 'You typed: ' + (e.typed[i] === ' ' ? '(space)' : e.typed[i]); }
      } else s.classList.add('miss');
    });
    // words to practise (position-based)
    const list = [], re = /\S+/g; let mt;
    while ((mt = re.exec(e.text)) !== null) {
      const seg = e.typed.slice(mt.index, mt.index + mt[0].length);
      if (seg !== mt[0]) list.push('<span class="wchip"><b>' + esc(mt[0]) + '</b> ' + (seg ? '<s>' + esc(seg) + '</s>' : '<s>(missing)</s>') + '</span>');
      if (list.length >= 40) break;
    }
    $('#crWords').innerHTML = list.length ? list.join('') : '<span class="muted">Perfect! No mistakes.</span>';
    $('#customRun').hidden = true; $('#customResult').hidden = false;
    if (m.accuracy >= 95 && m.wpm > 0) Sound.win();
    window.scrollTo(0, 0);
  },
  cancel() {
    clearInterval(this.timer); this.timer = 0; this.running = false;
    if (this.engine) this.engine.deactivate();
  }
};

/* =========================================================
   12. GAME SHELL (shared by all 4 games)
   ========================================================= */
function carSVG(c1, c2) {
  return '<svg viewBox="0 0 120 50"><path d="M6 36 L12 25 Q16 19 26 19 L48 19 L60 8 Q64 5 72 5 L92 5 Q101 5 105 14 L109 23 L114 27 Q118 31 117 37 L117 39 L6 39 Z" fill="' + c1 + '"/>' +
    '<path d="M54 19 L64 10 Q66 9 70 9 L82 9 L82 19 Z M88 9 L93 9 Q97 9 99 14 L101 19 L88 19 Z" fill="#bfefff" opacity=".85"/>' +
    '<rect x="6" y="33" width="111" height="4" fill="' + c2 + '"/>' +
    '<circle cx="30" cy="40" r="9" fill="#0b0d1a" stroke="' + c2 + '" stroke-width="3"/><circle cx="92" cy="40" r="9" fill="#0b0d1a" stroke="' + c2 + '" stroke-width="3"/></svg>';
}

const Games = {
  defs: {}, order: [], cur: null, status: 'idle', stats: null, duration: 60, elapsed: 0, raf: 0, last: 0, cd: 0, optionValue: null,
  register(def) { this.defs[def.id] = def; this.order.push(def.id); },
  init() {
    const inp = $('#gInput');
    inp.addEventListener('input', e => { if (this.status !== 'running') { inp.value = ''; return; } this.cur.onInput(this, inp, e); });
    inp.addEventListener('keydown', e => {
      if (this.status !== 'running') return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'].indexOf(e.key) !== -1) { e.preventDefault(); return; }
      if (e.key.length === 1 || e.key === 'Backspace') Sound.key();
      if (this.cur.onKey) this.cur.onKey(this, e);
    });
    ['paste', 'cut', 'drop'].forEach(ev => inp.addEventListener(ev, e => e.preventDefault()));
    $('#gBack').addEventListener('click', () => showView('games'));
    $('#gPause').addEventListener('click', () => this.togglePause());
    $('#gRestart').addEventListener('click', () => { if (this.cur) this.start(); });
    $('#gSound').addEventListener('click', () => { db.settings.sound = !db.settings.sound; saveDB(); this.updateSoundBtn(); });
    $('#gOverlay').addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'start') this.start(); else if (a === 'resume') this.togglePause(); else if (a === 'menu') showView('games');
    });
    $('#gStage').addEventListener('click', () => { if (this.status === 'running') $('#gInput').focus(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && currentView === 'game' && (this.status === 'running' || this.status === 'paused')) this.togglePause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.status === 'running') this.togglePause(); });
  },
  updateSoundBtn() { $('#gSound').textContent = (db.settings.sound ? '🔊 Sound: ON' : '🔇 Sound: OFF'); },
  open(id) {
    const def = this.defs[id]; if (!def) return;
    showView('game');
    this.cur = def; this.duration = def.duration;
    setText('gTitle', def.title); setText('gExtraLabel', def.extraLabel);
    this.updateSoundBtn(); this.resetStats(); this.cleanupArena();
    $('#gBest').textContent = db.highScores[id] || 0;
    this.status = 'ready'; this.showOverlay('ready'); this.updateHud(); this.updateButtons();
  },
  resetStats() {
    this.stats = { score: 0, correct: 0, keysOK: 0, keysBad: 0, extra: this.cur ? this.cur.extraStart : 0 };
    this.elapsed = 0;
    const i = $('#gInput'); i.value = ''; i.disabled = true;
  },
  cleanupArena() { $('#gArena').innerHTML = ''; $('#gStage').classList.remove('hit-bad'); },
  /* helpers for games */
  addScore(n) { this.stats.score += n; },
  setCorrect(n) { this.stats.correct = n; },
  setExtra(v) { this.stats.extra = v; },
  keyOK() { this.stats.keysOK++; },
  keyBad() { this.stats.keysBad++; Sound.bad(); const s = $('#gStage'); s.classList.remove('hit-bad'); void s.offsetWidth; s.classList.add('hit-bad'); },
  get arena() { return $('#gArena'); },
  get input() { return $('#gInput'); },
  /* flow */
  start() {
    if (!this.cur) return;
    cancelAnimationFrame(this.raf);
    this.resetStats(); this.cleanupArena();
    this.optionValue = this.cur.readOptions ? this.cur.readOptions() : null;
    this.cur.init(this);
    this.status = 'countdown'; this.cd = 3; this.lastCd = 4;
    this.showOverlay('countdown'); this.updateHud(); this.updateButtons();
    this.last = performance.now(); this.raf = requestAnimationFrame(t => this.frame(t));
  },
  frame(t) {
    if (this.status !== 'countdown' && this.status !== 'running') return;
    this.raf = requestAnimationFrame(tt => this.frame(tt));
    const dt = clamp((t - this.last) / 1000, 0, 0.1); this.last = t;
    if (this.status === 'countdown') {
      this.cd -= dt;
      const n = Math.ceil(this.cd);
      if (n !== this.lastCd && n > 0) { this.lastCd = n; const c = $('#gOverlay .ov-count'); if (c) c.textContent = n; Sound.tick(); }
      if (this.cd <= 0) {
        this.status = 'running'; this.showOverlay('none');
        const i = $('#gInput'); i.disabled = false; i.value = ''; i.focus(); this.updateButtons();
      }
      return;
    }
    this.elapsed += dt;
    this.cur.update(dt, this);
    if (this.status !== 'running') return;
    if (this.elapsed >= this.duration) { this.elapsed = this.duration; this.updateHud(); this.end('time'); return; }
    this.updateHud();
  },
  togglePause() {
    if (this.status === 'running') {
      this.status = 'paused'; cancelAnimationFrame(this.raf); $('#gInput').disabled = true;
      this.showOverlay('paused');
    } else if (this.status === 'paused') {
      this.status = 'running'; this.showOverlay('none'); const i = $('#gInput'); i.disabled = false; i.focus();
      this.last = performance.now(); this.raf = requestAnimationFrame(t => this.frame(t));
    }
    this.updateButtons();
  },
  stop() {  // leaving the game screen
    cancelAnimationFrame(this.raf);
    if (this.status === 'running' || this.status === 'paused' || this.status === 'countdown') this.status = 'ready';
    if (this.cur && this.cur.stop) this.cur.stop(this);
    $('#gInput').disabled = true;
  },
  end(reason) {
    if (this.status === 'over') return;
    cancelAnimationFrame(this.raf);
    const info = this.cur.onEnd(this, reason) || {};
    this.status = 'over'; $('#gInput').disabled = true; $('#gInput').blur();
    const s = this.stats, total = s.keysOK + s.keysBad, acc = total ? Math.round(s.keysOK / total * 1000) / 10 : 0;
    const wpm = this.elapsed > 3 ? Math.round((s.keysOK / 5) / (this.elapsed / 60)) : 0;
    const prevBest = db.highScores[this.cur.id] || 0;
    const newBest = s.score > prevBest;
    if (this.elapsed >= 5 || s.score > 0) {
      addSession({ type: 'game', mode: this.cur.id, label: this.cur.title, duration: Math.round(this.elapsed), wpm: wpm, accuracy: acc, correct: s.correct, wrong: s.keysBad, score: s.score });
      if (newBest) { db.highScores[this.cur.id] = s.score; saveDB(); }
    }
    $('#gBest').textContent = db.highScores[this.cur.id] || 0;
    this.updateHud(); this.updateButtons();
    if (info.good) Sound.win(); else Sound.over();
    this.showOverlay('over', { info: info, acc: acc, wpm: wpm, newBest: newBest && s.score > 0 });
  },
  showOverlay(kind, d) {
    const o = $('#gOverlay'), def = this.cur, s = this.stats;
    if (kind === 'none') { o.classList.add('clear'); o.innerHTML = ''; return; }
    o.classList.remove('clear');
    if (kind === 'ready') {
      o.innerHTML = '<div class="ov-card"><h3>' + esc(def.title) + '</h3><p>' + def.howTo + '</p>' + (def.optionsHTML || '') +
        '<button class="btn btn-primary btn-lg" data-act="start">▶ START GAME</button><p style="margin-top:14px;font-size:.8rem;letter-spacing:2px;color:var(--amber)">BEST SCORE: ' + (db.highScores[def.id] || 0) + '</p></div>';
    } else if (kind === 'countdown') {
      o.innerHTML = '<div class="ov-count">3</div>';
    } else if (kind === 'paused') {
      o.innerHTML = '<div class="ov-card"><h3>PAUSED</h3><p>Take a breath. Your game is waiting.</p><button class="btn btn-primary btn-lg" data-act="resume">▶ RESUME</button></div>';
    } else if (kind === 'over') {
      const info = d.info;
      o.innerHTML = '<div class="ov-card">' + (d.newBest ? '<div class="newbest">★ NEW HIGH SCORE ★</div>' : '') +
        '<h3 class="' + (info.good ? 'win' : 'lose') + '">' + esc(info.title || 'GAME OVER') + '</h3><p>' + (info.sub || '') + '</p>' +
        '<div class="res-grid"><div><span>SCORE</span><b>' + s.score + '</b></div><div class="good"><span>CORRECT</span><b>' + s.correct + '</b></div>' +
        '<div class="bad"><span>WRONG</span><b>' + s.keysBad + '</b></div><div><span>ACCURACY</span><b>' + d.acc + '%</b></div><div><span>WPM</span><b>' + d.wpm + '</b></div>' +
        '<div class="gold"><span>BEST</span><b>' + (db.highScores[def.id] || 0) + '</b></div></div>' +
        '<div style="margin-top:16px"><button class="btn btn-primary btn-lg" data-act="start">↻ PLAY AGAIN</button><button class="btn btn-ghost btn-lg" data-act="menu">Game Menu</button></div></div>';
    }
  },
  updateHud() {
    const s = this.stats; if (!s) return;
    const left = Math.max(0, this.duration - this.elapsed);
    setText('gTime', fmtTime(Math.ceil(left))); setText('gScore', s.score); setText('gCorrect', s.correct);
    setText('gWrong', s.keysBad); setText('gExtra', s.extra);
    $('#gBar').style.width = clamp(this.elapsed / this.duration * 100, 0, 100) + '%';
  },
  updateButtons() {
    const b = $('#gPause');
    b.disabled = !(this.status === 'running' || this.status === 'paused');
    b.textContent = this.status === 'paused' ? '▶ Resume' : '❚❚ Pause';
  }
};

/* =========================================================
   13. THE FOUR GAMES
   ========================================================= */

/* ---------- GAME 1: WORD RUSH ---------- */
Games.register({
  id: 'wordrush', title: 'WORD RUSH', icon: '⚡', color: '#00d4ff', duration: 60, extraLabel: 'LEVEL', extraStart: 1,
  desc: 'Words appear one by one. Type each word fast - they get harder as you score!',
  howTo: 'Type each word exactly as shown. Wrong keys count as errors. Words get longer as you level up. You have 60 seconds!',
  init(sh) {
    this.word = ''; this.typed = ''; this.streak = 0; this.err = false; this.level = 1; this.recent = [];
    sh.arena.innerHTML = '<div class="rush"><div class="rush-word" id="rushWord"></div><div class="rush-streak" id="rushStreak"></div></div>';
    this.el = $('#rushWord'); this.stEl = $('#rushStreak'); this.words = 0;
    this.next();
  },
  pool() {
    const L = this.level;
    if (L <= 1) return WORDS.easy;
    if (L === 2) return WORDS.easy.concat(WORDS.mid);
    if (L === 3) return WORDS.mid;
    if (L === 4) return WORDS.mid.concat(WORDS.hard);
    return WORDS.hard;
  },
  next() {
    let w, tries = 0;
    do { w = pick(this.pool()); tries++; } while (this.recent.indexOf(w) !== -1 && tries < 20);
    this.recent.push(w); if (this.recent.length > 6) this.recent.shift();
    this.word = w; this.typed = ''; this.err = false; this.paint();
  },
  paint() {
    this.el.innerHTML = this.word.split('').map((c, i) => '<span class="' + (i < this.typed.length ? 'on' : '') + '">' + c + '</span>').join('');
  },
  update() {},
  onInput(sh, inp) {
    const v = inp.value.replace(/\s/g, ''), prev = this.typed;
    if (v.length > prev.length) {
      let t = prev;
      for (let i = prev.length; i < v.length; i++) {
        if (this.word[t.length] === v[i]) { t += v[i]; sh.keyOK(); }
        else { sh.keyBad(); this.err = true; this.streak = 0; this.stEl.textContent = ''; }
      }
      this.typed = t;
    } else this.typed = v.length <= prev.length && prev.indexOf(v) === 0 ? v : prev;
    inp.value = this.typed; this.paint();
    if (this.typed === this.word) this.complete(sh, inp);
  },
  complete(sh, inp) {
    this.words++;
    if (!this.err) this.streak++;
    sh.addScore(this.word.length * 10 + Math.min(this.streak, 10) * 5);
    sh.setCorrect(this.words);
    this.level = 1 + Math.floor(this.words / 6);
    sh.setExtra(this.level);
    this.stEl.textContent = this.streak >= 2 ? '🔥 STREAK x' + this.streak : '';
    Sound.good(); this.el.classList.remove('pop'); void this.el.offsetWidth; this.el.classList.add('pop');
    inp.value = ''; this.next();
  },
  onEnd(sh) { return { good: true, title: "TIME'S UP!", sub: 'You typed ' + this.words + ' words and reached level ' + this.level + '.' }; }
});

/* ---------- GAME 2: WORD BLAST ---------- */
Games.register({
  id: 'wordblast', title: 'WORD BLAST', icon: '💥', color: '#a855f7', duration: 90, extraLabel: 'MISSED', extraStart: 0,
  desc: 'Words float on the screen with a countdown. Type them before time runs out and BLAST them!',
  howTo: 'Start typing a word to lock onto it. Finish it before its bar runs out to blast it. You have 5 lives - missed words cost a life!',
  init(sh) {
    sh.arena.innerHTML = '<div class="blast"><div class="blast-lives" id="blLives"></div><div class="blast-field" id="blField"></div></div>';
    this.field = $('#blField'); this.livesEl = $('#blLives');
    this.words = []; this.slots = {}; this.spawnT = 0.4; this.t = 0; this.target = null; this.lives = 5; this.missed = 0; this.blasted = 0;
    this.drawLives();
  },
  drawLives() { this.livesEl.textContent = '❤'.repeat(this.lives) + '♡'.repeat(5 - this.lives); },
  pool() {
    if (this.t < 20) return WORDS.easy;
    if (this.t < 45) return WORDS.easy.concat(WORDS.mid);
    return WORDS.mid.concat(WORDS.hard);
  },
  spawn() {
    const f = this.field, W = f.clientWidth; if (!W) return;
    const cols = W < 560 ? 2 : 4, rows = 5, free = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!this.slots[r + '-' + c]) free.push([r, c]);
    const maxActive = Math.min(6, 3 + Math.floor(this.t / 25));
    if (this.words.length >= maxActive || !free.length) return;
    const used = this.words.map(w => w.text[0]);
    const pool = this.pool().filter(w => used.indexOf(w[0]) === -1);
    if (!pool.length) return;
    const text = pick(pool), slot = pick(free), key = slot[0] + '-' + slot[1];
    const life = Math.max(4.2, 9 - this.t / 18);
    const el = document.createElement('div'); el.className = 'bword';
    el.style.left = (slot[1] * (100 / cols) + 1) + '%'; el.style.top = (slot[0] * (100 / rows) + rand(1, 5)) + '%';
    el.innerHTML = '<span class="bw-typed"></span><span class="bw-rest">' + text + '</span><i class="bw-bar"></i>';
    f.appendChild(el);
    this.slots[key] = true;
    this.words.push({ text: text, el: el, life: life, left: life, key: key, typed: '', bar: el.querySelector('.bw-bar'), a: el.querySelector('.bw-typed'), b: el.querySelector('.bw-rest') });
  },
  update(dt, sh) {
    this.t += dt; this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawn(); this.spawnT = Math.max(0.9, 2.4 - this.t / 60 * 1.2); }
    for (let i = this.words.length - 1; i >= 0; i--) {
      const w = this.words[i]; w.left -= dt;
      const p = Math.max(0, w.left / w.life);
      w.bar.style.transform = 'scaleX(' + p + ')';
      if (p < 0.3) w.el.classList.add('danger');
      if (w.left <= 0) { this.miss(w, sh); if (sh.status !== 'running') return; }
    }
  },
  remove(w) {
    const i = this.words.indexOf(w); if (i !== -1) this.words.splice(i, 1);
    delete this.slots[w.key];
  },
  miss(w, sh) {
    this.remove(w); this.missed++; this.lives--; sh.setExtra(this.missed); this.drawLives(); Sound.bad();
    if (this.target === w) { this.target = null; sh.input.value = ''; }
    w.el.classList.add('miss'); setTimeout(() => w.el.remove(), 500);
    if (this.lives <= 0) sh.end('lives');
  },
  boom(w, sh) {
    this.remove(w); this.blasted++;
    sh.addScore(w.text.length * 10 + Math.round(w.left / w.life * 30));
    sh.setCorrect(this.blasted); Sound.blast();
    w.el.classList.remove('target'); w.el.classList.add('boom');
    const r = w.el.getBoundingClientRect(), fr = this.field.getBoundingClientRect();
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('i'), a = Math.PI * 2 * i / 10, d = 50 + Math.random() * 40;
      s.className = 'spark'; s.style.left = (r.left - fr.left + r.width / 2) + 'px'; s.style.top = (r.top - fr.top + r.height / 2) + 'px';
      s.style.setProperty('--dx', Math.cos(a) * d + 'px'); s.style.setProperty('--dy', Math.sin(a) * d + 'px');
      this.field.appendChild(s); setTimeout(() => s.remove(), 650);
    }
    setTimeout(() => w.el.remove(), 480);
    this.target = null; sh.input.value = '';
  },
  onInput(sh, inp) {
    const v = inp.value.replace(/\s/g, '');
    if (!v) { if (this.target) { this.target.el.classList.remove('target'); this.target = null; } inp.value = ''; return; }
    if (!this.target) {
      const w = this.words.filter(x => x.text[0] === v[0])[0];
      if (!w) { sh.keyBad(); inp.value = ''; return; }
      this.target = w; w.el.classList.add('target');
    }
    const w = this.target;
    if (w.text.indexOf(v) === 0) {
      if (v.length > w.typed.length) sh.keyOK();
      w.typed = v; w.a.textContent = v; w.b.textContent = w.text.slice(v.length); inp.value = v;
      if (v === w.text) this.boom(w, sh);
    } else { sh.keyBad(); inp.value = w.typed; }
  },
  onEnd(sh, reason) {
    return reason === 'lives'
      ? { good: false, title: 'GAME OVER', sub: 'You ran out of lives. You blasted ' + this.blasted + ' words.' }
      : { good: true, title: "TIME'S UP!", sub: 'You blasted ' + this.blasted + ' words and missed ' + this.missed + '.' };
  }
});

/* ---------- GAME 3: TYPING RACE ---------- */
Games.register({
  id: 'typingrace', title: 'TYPING RACE', icon: '🏁', color: '#22ff9a', duration: 90, extraLabel: 'WPM', extraStart: 0,
  desc: 'Type the sentence to drive your car to the finish line. Beat the computer racers!',
  howTo: 'Type the sentence correctly. Your car moves with every correct letter. Wrong keys do NOT move your car. Reach the finish line first to WIN!',
  optionsHTML: '<div class="opt">Opponent speed: <select id="raceOpp"><option value="easy">Easy</option><option value="normal" selected>Normal</option><option value="hard">Hard</option></select></div>',
  readOptions() { const s = $('#raceOpp'); return s ? s.value : 'normal'; },
  init(sh) {
    const speeds = { easy: [14, 20], normal: [24, 34], hard: [40, 55] }[sh.optionValue || 'normal'];
    this.text = pick(RACE_SENTENCES); this.pos = 0; this.done = false; this.t = 0; this.finished = 0; this.won = false;
    this.bots = [
      { name: 'TURBO', wpm: speeds[0], p: 0, fin: false, c1: '#ff3b6b', c2: '#ffb020', ph: Math.random() * 6 },
      { name: 'NITRO', wpm: speeds[1], p: 0, fin: false, c1: '#a855f7', c2: '#ff2bd6', ph: Math.random() * 6 }
    ];
    const lane = (cls, name, c1, c2, id) => '<div class="lane ' + cls + '"><span class="lane-name">' + name + '</span><div class="car" id="' + id + '" style="--cc:' + c1 + '">' + carSVG(c1, c2) + '</div><div class="finish"></div></div>';
    sh.arena.innerHTML = '<div class="race"><div class="track">' + lane('you', 'YOU', '#00d4ff', '#ffffff', 'carYou') +
      lane('', this.bots[0].name, this.bots[0].c1, this.bots[0].c2, 'carB0') + lane('', this.bots[1].name, this.bots[1].c1, this.bots[1].c2, 'carB1') +
      '</div><div class="race-text" id="raceText"></div></div>';
    this.spans = []; appendChars($('#raceText'), this.text, this.spans); this.mark();
    sh.setExtra(0);
  },
  mark() {
    this.spans.forEach((s, i) => { s.className = 'ch' + (i < this.pos ? ' ok' : i === this.pos ? ' cur' : ''); });
  },
  update(dt, sh) {
    this.t += dt;
    this.bots.forEach((b, i) => {
      if (b.fin) return;
      const cps = b.wpm * 5 / 60 * (1 + 0.15 * Math.sin(this.t * 0.9 + b.ph));
      b.p = Math.min(1, b.p + cps * dt / this.text.length);
      $('#carB' + i).style.setProperty('--p', b.p);
      if (b.p >= 1) { b.fin = true; this.finished++; }
    });
    if (this.t > 2) sh.setExtra(Math.round((this.pos / 5) / (this.t / 60)));
  },
  onInput(sh, inp) {
    const v = inp.value;
    for (let i = this.pos; i < v.length; i++) {
      if (v[i] === this.text[this.pos]) { this.pos++; sh.keyOK(); }
      else {
        sh.keyBad();
        const s = this.spans[this.pos]; if (s) { s.classList.add('bad'); setTimeout(() => s.classList.remove('bad'), 220); }
        break;
      }
    }
    inp.value = this.text.slice(0, this.pos);
    sh.setCorrect(this.pos); this.mark();
    $('#carYou').style.setProperty('--p', this.pos / this.text.length);
    if (this.pos >= this.text.length && !this.done) { this.done = true; this.place = this.finished + 1; sh.end('finish'); }
  },
  onEnd(sh, reason) {
    if (reason === 'time') return { good: false, title: "TIME'S UP!", sub: "You didn't reach the finish line in time. Try again!" };
    const total = sh.stats.keysOK + sh.stats.keysBad, acc = total ? sh.stats.keysOK / total : 1;
    const bonus = [500, 250, 100][this.place - 1] + Math.round(acc * 200) + Math.round((sh.duration - sh.elapsed) * 5);
    sh.addScore(sh.stats.correct * 10 + bonus);
    const ord = ['1st', '2nd', '3rd'][this.place - 1];
    return this.place === 1 ? { good: true, title: 'YOU WIN! 🏆', sub: 'You crossed the finish line in 1st place in ' + sh.elapsed.toFixed(1) + ' seconds!' }
      : { good: false, title: 'RACE FINISHED', sub: 'You finished in ' + ord + ' place. Type faster to win!' };
  }
});

/* ---------- GAME 4: ACCURACY MASTER ---------- */
Games.register({
  id: 'accuracy', title: 'ACCURACY MASTER', icon: '🎯', color: '#ffb020', duration: 180, extraLabel: 'ACCURACY', extraStart: '100%',
  desc: 'Short sentences, no rush. Type with perfect accuracy to earn the highest score!',
  howTo: 'Type each of the 10 sentences as accurately as you can. Press Enter to submit early. Mistakes lower your score - accuracy matters more than speed!',
  init(sh) {
    this.list = shuffle(ACC_SENTENCES).slice(0, 10); this.idx = 0; this.sentBad = 0; this.mist = []; this.missMap = {}; this.perfect = 0; this.totalMist = 0; this.feed = '';
    sh.arena.innerHTML = '<div class="acc"><div class="acc-top"><span id="amNum">SENTENCE 1 / 10</span><span>ACCURACY FIRST</span></div><div class="acc-text" id="amText"></div><div class="acc-feed" id="amFeed"></div><div class="acc-mist" id="amMist"></div></div>';
    this.load();
  },
  load() {
    this.text = this.list[this.idx]; this.typed = ''; this.sentBad = 0; this.mist = [];
    this.spans = []; const el = $('#amText'); el.textContent = ''; appendChars(el, this.text, this.spans);
    this.mark(); $('#amMist').innerHTML = ''; setText('amNum', 'SENTENCE ' + (this.idx + 1) + ' / ' + this.list.length);
    const i = $('#gInput'); if (i) i.value = '';
  },
  mark() {
    this.spans.forEach((s, i) => {
      s.className = 'ch' + (i < this.typed.length ? (this.typed[i] === this.text[i] ? ' ok' : ' bad') : i === this.typed.length ? ' cur' : '');
    });
  },
  update() {},
  onKey(sh, e) { if (e.key === 'Enter') { e.preventDefault(); if (this.typed.length > 0) this.submit(sh); } },
  onInput(sh, inp) {
    let v = inp.value.slice(0, this.text.length); const prev = this.typed;
    if (v.length > prev.length && v.indexOf(prev) === 0) {
      for (let i = prev.length; i < v.length; i++) {
        if (v[i] === this.text[i]) sh.keyOK();
        else {
          sh.keyBad(); this.sentBad++; this.totalMist++;
          const c = this.text[i]; this.missMap[c] = (this.missMap[c] || 0) + 1;
          this.mist.push('<span>' + esc(c === ' ' ? '␣' : c) + ' → ' + esc(v[i] === ' ' ? '␣' : v[i]) + '</span>');
        }
      }
    }
    this.typed = v; inp.value = v; this.mark();
    $('#amMist').innerHTML = this.mist.join('');
    sh.setCorrect(sh.stats.keysOK);
    const t = sh.stats.keysOK + sh.stats.keysBad; sh.setExtra(t ? Math.round(sh.stats.keysOK / t * 100) + '%' : '100%');
    if (v.length >= this.text.length) this.submit(sh);
  },
  submit(sh) {
    const len = this.text.length, missing = len - this.typed.length, bad = this.sentBad + missing;
    const acc = clamp(Math.round(100 * (len - bad) / len), 0, 100);
    const pts = Math.round(len * 10 * Math.pow(acc / 100, 3)) + (bad === 0 ? 100 : 0);
    if (bad === 0) { this.perfect++; Sound.good(); }
    sh.addScore(pts);
    $('#amFeed').textContent = 'Sentence ' + (this.idx + 1) + ': ' + acc + '% accurate · +' + pts + ' points' + (bad === 0 ? ' · PERFECT!' : '');
    this.feed = $('#amFeed').textContent;
    this.idx++;
    if (this.idx >= this.list.length) { sh.end('done'); return; }
    const keep = this.feed; this.load(); $('#amFeed').textContent = keep;
  },
  onEnd(sh, reason) {
    const t = sh.stats.keysOK + sh.stats.keysBad, acc = t ? sh.stats.keysOK / t * 100 : 0;
    const bonus = Math.round(Math.max(0, acc - 80) * 15);
    if (reason === 'done') sh.addScore(bonus);
    const top = Object.keys(this.missMap).sort((a, b) => this.missMap[b] - this.missMap[a]).slice(0, 3).map(c => '"' + (c === ' ' ? 'space' : c) + '"').join(', ');
    return { good: acc >= 90, title: reason === 'done' ? 'ROUND COMPLETE!' : "TIME'S UP!",
      sub: this.perfect + ' perfect sentences · ' + this.totalMist + ' mistakes' + (top ? '<br>Keys to practise: ' + esc(top) : '') + (reason === 'done' ? '<br>Accuracy bonus: +' + bonus : '') };
  }
});

/* ---------- Games menu ---------- */
function renderGamesMenu() {
  const grid = $('#gamesGrid');
  grid.innerHTML = Games.order.map(id => {
    const d = Games.defs[id];
    return '<div class="gcard glass" style="--c:' + d.color + '"><div class="gi">' + d.icon + '</div><h4>' + d.title + '</h4><p>' + d.desc + '</p>' +
      '<div class="gbest">BEST: ' + (db.highScores[id] || 0) + '</div><button class="btn btn-primary" data-game="' + id + '">▶ PLAY</button></div>';
  }).join('');
}

/* =========================================================
   14. MY RESULTS
   ========================================================= */
let resultFilter = 'all';
function renderResults() {
  const st = getStats();
  setText('rsSessions', st.count); setText('rsTime', fmtDuration(st.secs)); setText('rsGames', st.games); setText('rsBest', st.bestWpm);
  const last = db.sessions.filter(x => x.wpm > 0).slice(-20);
  $('#chartWpm').innerHTML = lineChart(last.map(x => x.wpm), '#00d4ff', 0, ' WPM');
  const lastA = db.sessions.filter(x => typeof x.accuracy === 'number').slice(-20);
  $('#chartAcc').innerHTML = lineChart(lastA.map(x => x.accuracy), '#22ff9a', 100, '%');
  $('#chartDaily').innerHTML = barChart(dayTotals(7).map(d => ({ label: d.label, value: Math.round(d.secs / 60 * 10) / 10 })), '#a855f7', ' min');
  $('#bestScores').innerHTML = Games.order.map(id => '<div class="best-row"><span>' + Games.defs[id].icon + ' ' + Games.defs[id].title + '</span><b>' + (db.highScores[id] || 0) + '</b></div>').join('');
  renderSessionTable();
}
function renderSessionTable() {
  const rows = db.sessions.filter(x => resultFilter === 'all' || x.type === resultFilter).slice().reverse().slice(0, 100);
  $('#sessionBody').innerHTML = rows.length ? rows.map(x => {
    const d = new Date(x.ts);
    return '<tr><td>' + d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '</td><td>' + esc(x.label || x.type) + '</td><td>' + (x.wpm || '-') + '</td><td>' +
      (typeof x.accuracy === 'number' ? x.accuracy + '%' : '-') + '</td><td>' + fmtDuration(x.duration) + '</td><td>' + (x.score || 0) + '</td></tr>';
  }).join('') : '<tr><td colspan="6" class="empty">No sessions yet. Go practice!</td></tr>';
}

/* =========================================================
   15. SETTINGS
   ========================================================= */
function renderSettings() {
  $('#setName').value = db.player ? db.player.name : '';
  $('#setSound').checked = !!db.settings.sound; $('#setKeySound').checked = !!db.settings.keySound;
  $('#setTheme').checked = db.settings.theme !== 'light';
  $('#setFont').value = db.settings.fontSize; setText('fontVal', db.settings.fontSize);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  setText('installNote', standalone ? 'You are using the installed app. ✔' : (deferredPrompt ? '' : 'The install option appears after the app is opened from a web address (https).'));
}
function initSettings() {
  $('#saveName').addEventListener('click', () => {
    const n = $('#setName').value.trim().slice(0, 20);
    if (!n) { toast('Please enter a name'); return; }
    db.player.name = n; saveDB(); updatePlayerUI(); toast('Name saved');
  });
  $('#setSound').addEventListener('change', e => { db.settings.sound = e.target.checked; saveDB(); Sound.good(); });
  $('#setKeySound').addEventListener('change', e => { db.settings.keySound = e.target.checked; saveDB(); Sound.key(); });
  $('#setTheme').addEventListener('change', e => { db.settings.theme = e.target.checked ? 'dark' : 'light'; saveDB(); applySettings(); });
  $('#setFont').addEventListener('input', e => { db.settings.fontSize = parseInt(e.target.value, 10); setText('fontVal', db.settings.fontSize); applySettings(); saveDB(); });
  $('#resetStats').addEventListener('click', () => askConfirm('Delete ALL sessions, scores and high scores? This cannot be undone.', () => {
    db.sessions = []; db.highScores = {}; saveDB(); toast('Statistics reset'); renderSettings();
  }));
}

/* =========================================================
   16. LOGIN, INSTALL (PWA), STARTUP
   ========================================================= */
function updatePlayerUI() {
  const n = db.player ? db.player.name : 'Player';
  setText('sbPlayerName', n); setText('sbAvatar', n.charAt(0).toUpperCase());
}
function enterApp(startView) {
  $('#loginScreen').hidden = true; $('#app').hidden = false;
  updatePlayerUI(); currentView = null; showView(startView || 'dashboard');
}
let deferredPrompt = null;
function updateInstallButtons() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  $$('.install-btn').forEach(b => { b.hidden = !deferredPrompt || standalone; });
}
function initInstall() {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; updateInstallButtons(); });
  window.addEventListener('appinstalled', () => { deferredPrompt = null; updateInstallButtons(); toast('App installed! 🎉'); });
  $$('.install-btn').forEach(b => b.addEventListener('click', () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(() => { deferredPrompt = null; updateInstallButtons(); });
  }));
  function net() { const o = $('#onlineBadge'); o.textContent = navigator.onLine ? 'ONLINE' : 'OFFLINE'; o.classList.toggle('off', !navigator.onLine); }
  window.addEventListener('online', net); window.addEventListener('offline', net); net();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('service-worker.js').then(() => navigator.serviceWorker.ready).then(() => {
      let seen = false; try { seen = localStorage.getItem('oliTypingArena.offlineReady') === '1'; localStorage.setItem('oliTypingArena.offlineReady', '1'); } catch (e) { /* ignore */ }
      if (!seen) toast('Ready to work offline ✔');
    }).catch(() => {});
  }
}
function init() {
  applySettings();
  Practice.init(); Custom.init(); Games.init(); initSettings(); initInstall();

  // global navigation clicks
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-go]');
    if (g && !$('#app').hidden) { showView(g.dataset.go); return; }
    const gm = e.target.closest('[data-game]');
    if (gm) Games.open(gm.dataset.game);
  });
  $$('#filterChips button').forEach(b => b.addEventListener('click', () => {
    resultFilter = b.dataset.filter; $$('#filterChips button').forEach(x => x.classList.toggle('active', x === b)); renderSessionTable();
  }));

  // login
  $('#loginForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#playerName').value.trim().slice(0, 20);
    if (!name) {
      $('#loginError').hidden = false; const c = $('.login-card'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); $('#playerName').focus(); return;
    }
    $('#loginError').hidden = true;
    db.player = { name: name, created: db.player && db.player.created ? db.player.created : Date.now() };
    saveDB(); getCtx(); enterApp('dashboard');
  });
  $('#playerName').addEventListener('input', () => { $('#loginError').hidden = true; });
  $('#logoutBtn').addEventListener('click', () => {
    if (currentView === 'game') Games.stop();
    Practice.cancel(); Custom.cancel(); currentView = null;
    $('#app').hidden = true; $('#loginScreen').hidden = false;
    $('#playerName').value = db.player ? db.player.name : ''; $('#playerName').focus();
  });

  if (db.player && db.player.name) enterApp('dashboard');
  else { $('#loginScreen').hidden = false; $('#playerName').focus(); }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
