'use strict';
/* أدوات مشتركة بين الشاشة والجوالات — لمّة */

const SH = {
  PREFIX: 'sahra-v1-',
  PUBLIC: 'https://abdulrahmanalhussinan.github.io/sahra/',

  AV: ['🦁', '🐪', '🦅', '🐱', '🐸', '🐼', '🦊', '🐵', '🐙', '🦄', '🐢', '🐝', '🐧', '🐨', '🦉', '🐬', '🐯', '🐰', '🦒', '🐳'],
  AVC: ['#FFD23F', '#FF9A2E', '#19C5A8', '#FF7AB6', '#B5E655', '#4D8DFF', '#FF5C47', '#C59BFF'],

  /* الألعاب: الاسم واللون والشرح */
  TYPES: {
    quiz:   { name: 'سؤال سريع',   short: 'أسئلة صعبة بأربع خيارات', color: '#B5E655', ink: '#17230A', rule: 'اختار الجواب الصح. كل ما كنت أسرع، أخذت نقاط أكثر.' },
    who:    { name: 'مين فينا؟',   short: 'صوّتوا على بعض',          color: '#FF7AB6', ink: '#3A0720', rule: 'صوّتوا على واحد منكم. اللي يصوّت مع الأغلبية ياخذ نقاط.' },
    bluff:  { name: 'الكذّاب',     short: 'اكتب كذبة تقنعهم',        color: '#FFD23F', ink: '#2E2300', rule: 'اكتب جواب كذب يقنع الباقين، بعدين دوّر الجواب الصح بين الكذبات.' },
    draw:   { name: 'ارسم وخمّن',  short: 'واحد يرسم والباقي يخمّن',  color: '#19C5A8', ink: '#032B24', rule: 'واحد منكم يرسم على جواله، والباقين يخمّنون من الشاشة.' },
    reflex: { name: 'أسرع إصبع',   short: 'مين أسرع واحد يضغط',      color: '#FF5C47', ink: '#3A0703', rule: 'اضغط أول ما يصير جوالك أخضر. لو ضغطت بدري تخسرها.' },
    guess:  { name: 'كم تتوقع؟',   short: 'الأقرب للرقم يفوز',        color: '#4D8DFF', ink: '#04173D', rule: 'اكتب رقم. الأقرب للجواب الصح يفوز.' },
    same:   { name: 'نفس التفكير', short: 'طابق تفكير الباقين',       color: '#FF9A2E', ink: '#3A1A00', rule: 'اكتب أول شي يجي في بالك. كل ما أحد طابقك، أخذتوا نقاط.' },
  },
  ORDER: ['quiz', 'who', 'bluff', 'draw', 'reflex', 'guess', 'same'],

  OPT: [
    { k: 'أ', c: '#FFD23F', ink: '#2E2300' },
    { k: 'ب', c: '#19C5A8', ink: '#032B24' },
    { k: 'ج', c: '#FF7AB6', ink: '#3A0720' },
    { k: 'د', c: '#4D8DFF', ink: '#04173D' },
  ],

  esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },
  uid(n = 8) {
    const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
    const r = crypto.getRandomValues(new Uint8Array(n));
    let s = '';
    for (const x of r) s += abc[x % abc.length];
    return s;
  },
  LS: {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { } },
  },

  /* توحيد الكتابة: "الشاهي" و"شاهي" و"شاهى" تنحسب نفس الشي */
  norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/[ً-ٰٟـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/).filter(Boolean)
      .map(w => (w.length > 4 && w.startsWith('وال')) ? w.slice(3) : w)
      .map(w => (w.length > 3 && w.startsWith('ال')) ? w.slice(2) : w)
      .join('');
  },
  /* فرق حرف واحد = "قريب" */
  near(a, b) {
    if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 3) return false;
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n] === 1;
  },
  /* رقم من كتابة الجوال: ١٢٣ أو 1,234 أو 32.5 */
  parseNum(s) {
    const t = String(s || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫]/g, '.').replace(/[,،٬\s]/g, '');
    if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
    return parseFloat(t);
  },
  num(n) { return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); },

  qrSvg(text, fg = '#121019', bg = '#ffffff') {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount(), m = 2, size = n + m * 2;
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + m},${y + m}h1v1h-1z`;
    return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="${bg}"/><path d="${d}" fill="${fg}"/></svg>`;
  },

  players(n) {
    if (n === 0) return 'ولا أحد';
    if (n === 1) return 'لاعب واحد';
    if (n === 2) return 'لاعبين';
    if (n <= 10) return n + ' لاعبين';
    return n + ' لاعب';
  },
  rounds(n) { return n === 1 ? 'جولة وحدة' : n === 2 ? 'جولتين' : n <= 10 ? n + ' جولات' : n + ' جولة'; },
};

/* أصوات ناعمة مولّدة (بدون ملفات) */
const SFX = (() => {
  let ctx = null, master = null, muted = SH.LS.get('sh_mute', false);
  function init() {
    try {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      ctx = new A();
      master = ctx.createGain(); master.gain.value = 0.6;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600; lp.Q.value = 0.5;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
      master.connect(lp); lp.connect(comp); comp.connect(ctx.destination);
    } catch (e) { ctx = null; }
  }
  function tone(f, t0, dur, o = {}) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur);
    const vol = o.vol || 0.25, att = o.att || 0.012;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  const P = {
    join(t) { tone(784, t, 0.18, { vol: 0.12 }); tone(1047, t + 0.07, 0.3, { vol: 0.1 }); },
    intro(t) { [392, 494, 587, 784].forEach((f, i) => tone(f, t + i * 0.09, 0.5, { type: 'triangle', vol: 0.15 })); tone(196, t, 0.8, { vol: 0.12 }); },
    tock(t) { tone(620, t, 0.12, { vol: 0.13, f2: 430 }); },
    tap(t) { tone(523, t, 0.14, { type: 'triangle', vol: 0.1 }); },
    reveal(t) { tone(659, t, 0.45, { type: 'triangle', vol: 0.22 }); tone(988, t + 0.09, 0.9, { vol: 0.16 }); },
    good(t) { [523, 659, 784].forEach((f, i) => tone(f, t + i * 0.07, 0.4, { type: 'triangle', vol: 0.18 })); },
    bad(t) { tone(220, t, 0.35, { type: 'triangle', vol: 0.2, f2: 170 }); tone(110, t, 0.35, { vol: 0.14 }); },
    go(t) { tone(880, t, 0.25, { type: 'triangle', vol: 0.2 }); },
    laugh(t) { [700, 620, 760, 640, 820].forEach((f, i) => tone(f, t + i * 0.08, 0.12, { type: 'triangle', vol: 0.1 })); },
    board(t) { tone(392, t, 0.25, { type: 'triangle', vol: 0.16 }); tone(523, t + 0.13, 0.25, { type: 'triangle', vol: 0.16 }); tone(659, t + 0.26, 0.7, { type: 'triangle', vol: 0.18 }); },
    win(t) {
      const ch = [[523, 659, 784], [587, 740, 880], [659, 831, 988], [784, 988, 1175]];
      ch.forEach((c, i) => c.forEach(f => tone(f, t + i * 0.22, i === 3 ? 1.6 : 0.4, { type: 'triangle', vol: 0.11 })));
      tone(262, t + 0.66, 1.6, { vol: 0.15 });
    },
  };
  return {
    init,
    get muted() { return muted; },
    setMuted(m) { muted = !!m; SH.LS.set('sh_mute', muted); },
    play(name) {
      try {
        if (muted) return;
        if (!ctx) init();
        if (!ctx || !P[name]) return;
        if (ctx.state === 'suspended') ctx.resume();
        P[name](ctx.currentTime + 0.01);
      } catch (e) { }
    },
  };
})();
