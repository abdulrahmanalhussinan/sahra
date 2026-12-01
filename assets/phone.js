'use strict';
/* جوال اللاعب في لمّة */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = SH.esc, T = SH.TYPES;
  const app = $('#app'), HD = $('#hd'), MN = $('#mn'), HB = $('#hb'), TBW = $('#tbar'), TB = $('#tbar i'), NET = $('#net'), PZ = $('#pz'), TOAST = $('#toast');
  const PAL = ['#121019', '#FF5C47', '#4D8DFF', '#19C5A8', '#FFD23F', '#8B5A2B', '#FFFFFF'];
  const SZ = [0.006, 0.014, 0.032];
  const WORD = `<div class="word">لمّة <span class="dots4"><i style="background:#FFD23F"></i><i style="background:#FF7AB6"></i><i style="background:#19C5A8"></i><i style="background:#4D8DFF"></i></span></div>`;

  const qs = new URLSearchParams(location.search);
  const digits = s => String(s || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
  let room = digits(qs.get('r')).slice(0, 4);
  const htok = (qs.get('h') || '').slice(0, 40);
  let pid = SH.LS.get('sh_pid', null);
  if (!pid || typeof pid !== 'string') { pid = SH.uid(12); SH.LS.set('sh_pid', pid); }

  let peer = null, conn = null, V = null, off = 0, lastPong = 0, gotView = false, missT = 0, miss = 0;
  let cur = { k: null, upd: null, off: null };
  const rnd = n => Math.floor(Math.random() * n);
  const col = ci => SH.AVC[(ci || 0) % SH.AVC.length];
  const avH = (av, ci, cls = '') => `<span class="av ${cls}" style="--ac:${col(ci)}"><span>${SH.AV[av] || SH.AV[0]}</span></span>`;
  const vib = ms => { try { if (navigator.vibrate) navigator.vibrate(ms || 25); } catch (e) { } };
  const ORD = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];

  function send(m) {
    try { if (conn && conn.open) { conn.send(m); return true; } } catch (e) { }
    toast('مو متصل بالشاشة، لحظة');
    return false;
  }
  let toastT = 0;
  function toast(t) { TOAST.textContent = t; TOAST.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { TOAST.hidden = true; }, 2600); }

  /* ───── الاتصال ───── */
  let rT = 0;
  function retry(ms) {
    clearTimeout(rT);
    rT = setTimeout(() => { if (conn && conn.open) return; makePeer(); }, ms);
  }
  function makePeer() {
    if (!room) return;
    if (peer && !peer.destroyed) {
      if (peer.disconnected) { try { peer.reconnect(); } catch (e) { peer = null; return makePeer(); } retry(3000); return; }
      if (peer.open) { connectRoom(); return; }
      retry(1500); return;
    }
    const P = new Peer({ debug: 0 });
    peer = P;
    P.on('open', () => { if (peer === P) connectRoom(); });
    P.on('error', e => {
      if (peer !== P) return;
      if (e.type === 'peer-unavailable') {
        /* كان داخل وبعدين الغرفة اختفت (الشاشة انقفلت أو انفتحت من جديد برمز ثاني) */
        if (gotView && ++miss >= 6) return leave('اللعبة انقفلت أو تغيّر الرمز. اكتب الرمز الجديد اللي على الشاشة');
        if (!gotView) { clearTimeout(missT); missT = setTimeout(() => { if (!gotView) showCode(`ما لقيت الغرفة ${room}. تأكد من الرمز، أو إن شاشة اللعبة مفتوحة.`); }, 400); }
        retry(3000);
      } else retry(2500);
    });
    P.on('disconnected', () => { if (peer === P) retry(1500); });
  }
  function connectRoom() {
    if (conn) { const o = conn; conn = null; try { o.close(); } catch (e) { } }
    const c = peer.connect(SH.PREFIX + room, { reliable: true });
    conn = c;
    const to = setTimeout(() => { if (conn === c && !c.open) { conn = null; try { c.close(); } catch (e) { } retry(400); } }, 9000);
    c.on('open', () => { clearTimeout(to); lastPong = Date.now(); c.send({ t: 'hello', pid, h: htok }); });
    c.on('data', onData);
    c.on('close', () => { if (conn === c) { conn = null; if (gotView) NET.hidden = false; retry(1200); } });
    c.on('error', () => { if (conn === c) retry(1500); });
  }
  setInterval(() => {
    if (!conn || !conn.open) return;
    try { conn.send({ t: 'ping' }); } catch (e) { }
    if (Date.now() - lastPong > 12000) { const c = conn; conn = null; try { c.close(); } catch (e) { } NET.hidden = !gotView; retry(300); }
  }, 4000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (!(conn && conn.open)) retry(100);
    wake();
  });

  function onData(m) {
    if (!m || typeof m !== 'object') return;
    lastPong = Date.now();
    if (m.t === 'pong') return;
    if (m.t === 'gone') return leave('بدأت لعبة جديدة برمز جديد. اكتب الرمز اللي على الشاشة');
    if (m.t === 'err') {
      toast(m.m || 'صار خطأ');
      $$('button[data-t]').forEach(b => { b.disabled = false; b.textContent = b.dataset.t; });
      vib(80);
      return;
    }
    if (m.t === 'view' && m.v) {
      off = Date.now() - (+m.now || Date.now());
      gotView = true; NET.hidden = true; miss = 0;
      show(m.v);
    }
  }

  /* ───── عرض الشاشات ───── */
  function local(k, f) {
    if (cur.off) { try { cur.off(); } catch (e) { } }
    cur = { k, upd: null, off: null };
    const r = f() || {};
    cur.upd = r.upd || null; cur.off = r.off || null;
  }
  function show(v) {
    V = v;
    const t = v.type && T[v.type];
    app.style.setProperty('--c', t ? t.color : '#FFD23F');
    app.style.setProperty('--ink', t ? t.ink : '#2E2300');
    header(v); hostbar(v);
    PZ.hidden = !v.paused;
    if (v.k === cur.k) { if (cur.upd) cur.upd(v); return; }
    const f = SCR[v.s];
    if (!f) return;
    local(v.k, () => f(v));
    scrollTo(0, 0);
  }
  function header(v) {
    HD.innerHTML = v.me ? `<div class="me">${avH(v.me.av, v.me.ci)}<b>${esc(v.me.name)}</b></div><span class="sc">${SH.num(v.me.score)}</span>` : WORD;
  }
  function hostbar(v) {
    const inGame = v.me && !['lobby', 'fin', 'join'].includes(v.s);
    if (!v.host || !inGame) { HB.hidden = true; HB.dataset.k = ''; return; }
    HB.hidden = false;
    const key = 'p' + v.paused;
    if (HB.dataset.k === key) return;
    HB.dataset.k = key;
    HB.innerHTML = `<span class="lb">الريموت</span><button data-h="pause">${v.paused ? 'كمّل' : 'وقّف'}</button><button data-h="next" class="pri">التالي</button><button data-h="end">إنهاء</button>`;
  }
  HB.addEventListener('click', e => {
    const b = e.target.closest('[data-h]');
    if (!b) return;
    const c = b.dataset.h;
    if (c === 'end' && !b.dataset.arm) {
      b.dataset.arm = '1'; b.textContent = 'متأكد؟';
      setTimeout(() => { b.dataset.arm = ''; b.textContent = 'إنهاء'; }, 3000);
      return;
    }
    send({ t: 'host', cmd: c }); vib();
  });

  function frame() {
    if (V && V.dl && V.dur && V.s !== 'rx') {
      const left = V.dl + off - Date.now();
      TBW.classList.add('on');
      TB.style.transform = `scaleX(${Math.max(0, Math.min(1, left / V.dur))})`;
    } else { TBW.classList.remove('on'); TB.style.transform = 'scaleX(0)'; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  let wl = null;
  async function wake() {
    try { if ('wakeLock' in navigator && !document.hidden && (!wl || wl.released)) wl = await navigator.wakeLock.request('screen'); } catch (e) { }
  }
  addEventListener('pointerdown', wake, { once: true });

  const waitH = (title, sub, icon) => `<div class="pg center wt"><div class="ic">${icon || '✓'}</div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}<p class="mut">عينك على الشاشة</p></div>`;
  const qb = q => esc(q).replace('___', '‏<span class="bl"></span>‏');
  /* زر إرسال لنص: يقفل لين يرد التلفزيون */
  function textForm(input, btn, build) {
    const go = () => {
      const val = input.value.replace(/\s+/g, ' ').trim();
      if (!val) { input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); input.focus(); return; }
      const m = build(val);
      if (!m) return;
      if (send(m)) { btn.disabled = true; btn.textContent = 'لحظة…'; vib(); }
    };
    btn.onclick = go;
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
  }

  const SCR = {};

  SCR.join = v => {
    let av = SH.LS.get('sh_av', null);
    if (!(av >= 0 && av < SH.AV.length)) av = rnd(SH.AV.length);
    const name0 = SH.LS.get('sh_name', '');
    MN.innerHTML = `<div class="pg"><h1>وش اسمك؟</h1>
      <input class="in" id="nm" maxlength="14" autocomplete="off" enterkeyhint="done" placeholder="اسمك أو لقبك" value="${esc(name0)}">
      <h2>اختار شخصيتك</h2>
      <div class="avg">${SH.AV.map((a, i) => `<button class="avb ${i === av ? 'on' : ''}" data-i="${i}">${a}</button>`).join('')}</div>
      <button class="big" id="go" data-t="يلا ادخل">يلا ادخل</button></div>`;
    $('.avg').onclick = e => {
      const b = e.target.closest('.avb');
      if (!b) return;
      av = +b.dataset.i;
      $$('.avb').forEach(x => x.classList.toggle('on', x === b)); vib(15);
    };
    textForm($('#nm'), $('#go'), name => { SH.LS.set('sh_name', name); SH.LS.set('sh_av', av); return { t: 'join', name, av }; });
  };

  SCR.lobby = v => {
    MN.innerHTML = `<div class="pg center lob">${avH(v.me.av, v.me.ci, 'xl')}<h1>أنت داخل!</h1>
      <p>عينك على الشاشة. السهرة تبدأ أول ما يضغطون «ابدأ».</p>
      <p class="cnt"><b id="cnt">${v.cnt}</b> متصلين</p>
      ${v.host ? '<button class="big" id="st" data-t="ابدأ السهرة">ابدأ السهرة</button>' : ''}
      <button class="link" id="ed">غيّر اسمك أو شخصيتك</button></div>`;
    if (v.host) $('#st').onclick = () => { send({ t: 'host', cmd: 'start' }); vib(); };
    $('#ed').onclick = () => local('join-edit', () => SCR.join(v));
    return { upd: v2 => { const c = $('#cnt'); if (c) c.textContent = v2.cnt; } };
  };

  SCR.intro = v => {
    const t = T[v.type];
    let tag = '';
    if (v.type === 'draw') tag = v.dr ? '<span class="tag">أنت الرسّام! 🎨 بتطلع لك كلمة</span>' : `<span class="tag">يرسم: ${esc(v.dname)}</span>`;
    MN.innerHTML = `<div class="pg intro"><span class="no">الجولة ${v.no} من ${v.of}</span><h1>${t.name}</h1><p>${t.rule}</p>${tag}</div>`;
    vib(40);
  };

  SCR.quiz = v => {
    if (v.picked != null) { MN.innerHTML = waitH('تم!', 'اخترت: ' + esc(v.opts[v.picked])); return; }
    MN.innerHTML = `<div class="pg"><p class="q sm">${esc(v.q)}</p><div class="ops">${v.opts.map((o, i) => `<button class="op" data-i="${i}" style="--oc:${SH.OPT[i].c};--oi:${SH.OPT[i].ink}"><span class="k">${SH.OPT[i].k}</span><span class="tx">${esc(o)}</span></button>`).join('')}</div></div>`;
    $('.ops').onclick = e => {
      const b = e.target.closest('.op');
      if (!b) return;
      const i = +b.dataset.i;
      if (send({ t: 'answer', i })) { vib(); local(v.k + 'd', () => { MN.innerHTML = waitH('تم!', 'اخترت: ' + esc(v.opts[i])); }); }
    };
  };

  SCR.who = v => {
    if (v.picked != null) { MN.innerHTML = waitH('صوّتت!', 'اخترت: ' + esc(v.picked), '🗳️'); return; }
    MN.innerHTML = `<div class="pg"><p class="q sm">${esc(v.q)}</p><div class="plg">${v.list.map(p => `<button class="plb" data-id="${esc(p.id)}">${avH(p.av, p.ci)}<b>${esc(p.name)}</b></button>`).join('')}</div></div>`;
    $('.plg').onclick = e => {
      const b = e.target.closest('.plb');
      if (!b) return;
      const p = v.list.find(x => x.id === b.dataset.id);
      if (p && send({ t: 'answer', pid: p.id })) { vib(); local(v.k + 'd', () => { MN.innerHTML = waitH('صوّتت!', 'اخترت: ' + esc(p.name), '🗳️'); }); }
    };
  };

  SCR.bw = v => {
    if (v.mine) { MN.innerHTML = waitH('وصلت كذبتك', '«' + esc(v.mine) + '»', '🤥'); return; }
    MN.innerHTML = `<div class="pg"><p class="q">${qb(v.q)}</p>
      <input class="in" id="tx" maxlength="40" autocomplete="off" enterkeyhint="send" placeholder="اكتب جواب كذب مقنع">
      <button class="big" id="sd" data-t="أرسل الكذبة">أرسل الكذبة</button>
      <p class="tip">لا تكتب الجواب الصح. الهدف إنك تضحك عليهم 😄</p></div>`;
    textForm($('#tx'), $('#sd'), text => ({ t: 'answer', text }));
  };

  SCR.bp = v => {
    if (v.picked != null) { MN.innerHTML = waitH('تم!', 'اخترت: «' + esc(v.picked) + '»'); return; }
    MN.innerHTML = `<div class="pg"><p class="q sm">${qb(v.q)}</p><h2>وش الجواب الصح؟ (كذبتك مخفية عنك)</h2>
      <div class="lst">${v.opts.map(o => `<button class="li" data-i="${o.i}"><span class="n">${o.i + 1}</span><span>${esc(o.t)}</span></button>`).join('')}</div></div>`;
    $('.lst').onclick = e => {
      const b = e.target.closest('.li');
      if (!b) return;
      const i = +b.dataset.i, o = v.opts.find(x => x.i === i);
      if (o && send({ t: 'answer', i })) { vib(); local(v.k + 'd', () => { MN.innerHTML = waitH('تم!', 'اخترت: «' + esc(o.t) + '»'); }); }
    };
  };

  /* الرسّام */
  const dnTxt = v => `عرفها ${v.n} من ${v.tot}`;
  SCR.dd = v => {
    let color = PAL[0], size = 1, wi = v.wi, nOk = v.n;
    const strokes = [];
    MN.innerHTML = `<div class="pg drw"><div class="wordbox"><small>ارسم:</small><b id="wd">${esc(v.word)}</b><span class="dn" id="dn">${dnTxt(v)}</span></div>
      <div class="cvw"><canvas id="cv" width="900" height="600"></canvas></div>
      <div class="tools"><div class="cols">${PAL.map((c, i) => `<button class="cl ${i === 0 ? 'on' : ''}" data-c="${c}" style="background:${c}" aria-label="${c === '#FFFFFF' ? 'ممحاة' : 'لون'}"></button>`).join('')}</div>
      <div class="row">${['رفيع', 'وسط', 'عريض'].map((t, i) => `<button class="tb sz ${i === 1 ? 'on' : ''}" data-s="${i}">${t}</button>`).join('')}</div>
      <div class="row"><button class="tb" id="un">تراجع</button><button class="tb" id="clr">امسح الكل</button><button class="tb" id="sk" ${v.canSkip ? '' : 'disabled'}>كلمة ثانية</button></div></div>
      <p class="tip">ارسم بس، لا تكتب حروف ولا أرقام 😉</p></div>`;
    const cv = $('#cv'), ctx = cv.getContext('2d');
    const W = 900, H = 600;
    const clr = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); };
    const st = s => { ctx.strokeStyle = s.c; ctx.fillStyle = s.c; ctx.lineWidth = s.w * W; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; };
    const dot = s => { st(s); ctx.beginPath(); ctx.arc(s.p[0] * W, s.p[1] * H, s.w * W / 2, 0, Math.PI * 2); ctx.fill(); };
    const seg = (s, from) => {
      if (s.p.length < from + 4) return;
      st(s); ctx.beginPath(); ctx.moveTo(s.p[from] * W, s.p[from + 1] * H);
      for (let i = from + 2; i + 1 < s.p.length; i += 2) ctx.lineTo(s.p[i] * W, s.p[i + 1] * H);
      ctx.stroke();
    };
    const redraw = () => { clr(); for (const s of strokes) { dot(s); seg(s, 0); } };
    clr();
    let drawing = null, buf = [], flushT = 0;
    const r4 = x => Math.round(x * 10000) / 10000;
    const pos = e => { const r = cv.getBoundingClientRect(); return [r4(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))), r4(Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)))]; };
    const flush = () => { if (buf.length) { send({ t: 'draw', op: 'm', p: buf }); buf = []; } };
    cv.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (er) { }
      const [x, y] = pos(e);
      drawing = { c: color, w: SZ[size], p: [x, y] };
      strokes.push(drawing); dot(drawing);
      send({ t: 'draw', op: 's', x, y, c: color, w: SZ[size] });
      clearInterval(flushT); flushT = setInterval(flush, 50);
    });
    cv.addEventListener('pointermove', e => {
      if (!drawing) return;
      e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of (evs.length ? evs : [e])) {
        const [x, y] = pos(ev), n = drawing.p.length;
        if (Math.abs(x - drawing.p[n - 2]) + Math.abs(y - drawing.p[n - 1]) < 0.002) continue;
        drawing.p.push(x, y); buf.push(x, y);
        seg(drawing, n - 2);
      }
    });
    const up = () => { if (!drawing) return; drawing = null; clearInterval(flushT); flush(); };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => cv.addEventListener(ev, up));
    $('.cols').onclick = e => { const b = e.target.closest('.cl'); if (!b) return; color = b.dataset.c; $$('.cl').forEach(x => x.classList.toggle('on', x === b)); vib(10); };
    $$('.sz').forEach(b => b.onclick = () => { size = +b.dataset.s; $$('.sz').forEach(x => x.classList.toggle('on', x === b)); vib(10); });
    $('#un').onclick = () => { if (!strokes.length) return; strokes.pop(); redraw(); send({ t: 'draw', op: 'undo' }); };
    $('#clr').onclick = () => { strokes.length = 0; redraw(); send({ t: 'draw', op: 'clear' }); };
    $('#sk').onclick = () => { send({ t: 'draw', op: 'skip' }); $('#sk').disabled = true; };
    return {
      upd: v2 => {
        $('#wd').textContent = v2.word; $('#dn').textContent = dnTxt(v2); $('#sk').disabled = !v2.canSkip;
        if (v2.wi !== wi) { wi = v2.wi; strokes.length = 0; redraw(); vib(40); }
        if (v2.n > nOk) vib(30);
        nOk = v2.n;
      },
      off: () => { clearInterval(flushT); },
    };
  };

  /* اللي يخمّن */
  const slotsH = v => v.pat.map((n, wi) => `<span class="w">${Array.from({ length: n }, (_, i) => (wi === 0 && i === 0 && v.h1) ? `<b>${esc(v.h1)}</b>` : '<i></i>').join('')}</span>`).join('');
  const glH = v => v.gl.slice().reverse().map(g => g.r === 'near'
    ? `<div class="gi near"><span>${esc(g.t)}</span><b>قريبة مرة! 🔥</b></div>`
    : `<div class="gi"><span>${esc(g.t)}</span><b>✗</b></div>`).join('');
  SCR.dg = v => {
    if (/d$/.test(v.k)) { MN.innerHTML = waitH('عرفتها! 🎉', 'انتظر الباقين يعرفونها', '✓'); vib(60); return; }
    MN.innerHTML = `<div class="pg"><div class="drwr">${avH(v.dav, v.dci)}<span><b>${esc(v.dname)}</b> يرسم. شوف الشاشة وخمّن</span></div>
      <div class="slots" id="sl">${slotsH(v)}</div>
      <input class="in" id="tx" maxlength="30" autocomplete="off" enterkeyhint="send" placeholder="وش يرسم؟">
      <button class="big" id="sd">خمّن</button>
      <div class="gl" id="gl">${glH(v)}</div></div>`;
    const inp = $('#tx');
    const go = () => {
      const t = inp.value.replace(/\s+/g, ' ').trim();
      if (!t) return;
      if (send({ t: 'answer', text: t })) { inp.value = ''; inp.focus(); }
    };
    $('#sd').onclick = go;
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
    let n = v.gl.length;
    return {
      upd: v2 => {
        $('#sl').innerHTML = slotsH(v2); $('#gl').innerHTML = glH(v2);
        if (v2.gl.length > n) { const last = v2.gl[v2.gl.length - 1]; vib(last && last.r === 'near' ? [30, 40, 30] : 20); }
        n = v2.gl.length;
      },
    };
  };

  /* أسرع إصبع */
  SCR.rx = v => {
    const resH = m => !m ? '<b>…</b><span>ما ضغطت</span>' : m.e ? '<b>بدري! 😅</b><span>خسرت هالسباق</span>' : `<b>${(m.ms / 1000).toFixed(3)}</b><span>ثانية${m.pts ? ' · +' + m.pts : ''}</span>`;
    if (v.sub === 'arm') { MN.innerHTML = `<div class="rx ready"><b>سباق ${v.heat} من 3</b><span>حط إصبعك جاهز…</span></div>`; return; }
    if (v.sub === 'res') { MN.innerHTML = `<div class="rx ${v.mine && !v.mine.e ? 'done' : 'early'}">${resH(v.mine)}<span>${v.heat < 3 ? 'السباق الجاي بعد شوي' : 'خلصت السباقات'}</span></div>`; return; }
    if (v.mine) { MN.innerHTML = `<div class="rx ${v.mine.e ? 'early' : 'done'}">${resH(v.mine)}</div>`; return; }
    MN.innerHTML = `<div class="rx red" id="rx"><b id="rxb">استعد…</b><span id="rxs">لا تضغط لين يصير أخضر</span></div>`;
    const el = $('#rx'), b = $('#rxb'), s = $('#rxs');
    let state = 'red', t0 = 0, sent = false;
    const tm = [];
    tm.push(setTimeout(() => {
      if (sent) return;
      state = 'go'; el.className = 'rx go'; b.textContent = 'اضغط!'; s.textContent = 'الحين!';
      t0 = performance.now();
    }, Math.max(0, v.goIn)));
    if (v.decoy) tm.push(setTimeout(() => {
      if (sent || state !== 'red') return;
      state = 'decoy'; el.className = 'rx decoy'; b.textContent = 'مو الحين!'; s.textContent = 'اصبر…';
      tm.push(setTimeout(() => { if (state === 'decoy') { state = 'red'; el.className = 'rx red'; b.textContent = 'استعد…'; s.textContent = 'لا تضغط لين يصير أخضر'; } }, 700));
    }, v.decoy));
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (sent) return;
      sent = true;
      if (state === 'go') {
        const ms = Math.round(performance.now() - t0);
        send({ t: 'answer', seq: v.seq, ms });
        el.className = 'rx done'; b.textContent = (ms / 1000).toFixed(3); s.textContent = 'ثانية'; vib(20);
      } else {
        send({ t: 'answer', seq: v.seq, early: 1 });
        tm.forEach(clearTimeout);
        el.className = 'rx early'; b.textContent = 'بدري! 😅'; s.textContent = 'خسرت هالسباق'; vib([60, 40, 60]);
      }
    });
    return { upd: () => { }, off: () => tm.forEach(clearTimeout) };
  };

  SCR.gs = v => {
    if (v.mine != null) { MN.innerHTML = waitH('وصل رقمك', `<bdi>${esc(v.mine)}</bdi>${v.u ? ' ' + esc(v.u) : ''}`, '#'); return; }
    MN.innerHTML = `<div class="pg"><p class="q">${esc(v.q)}</p>
      <div class="numrow"><input class="in" id="tx" inputmode="decimal" autocomplete="off" enterkeyhint="send" placeholder="رقمك">${v.u ? `<span class="unit">${esc(v.u)}</span>` : ''}</div>
      <button class="big" id="sd" data-t="أرسل">أرسل</button><p class="tip">الأقرب ياخذ 1000، واللي يجيبه بالضبط ياخذ زيادة</p></div>`;
    textForm($('#tx'), $('#sd'), text => { if (SH.parseNum(text) == null) { toast('اكتب رقم بس'); return null; } return { t: 'answer', text }; });
  };

  SCR.sm = v => {
    if (v.mine) { MN.innerHTML = waitH('وصل جوابك', '«' + esc(v.mine) + '»'); return; }
    MN.innerHTML = `<div class="pg"><p class="q">${esc(v.q)}</p>
      <input class="in" id="tx" maxlength="30" autocomplete="off" enterkeyhint="send" placeholder="أول شي يجي في بالك">
      <button class="big" id="sd" data-t="أرسل">أرسل</button><p class="tip">فكّر وش بيكتبون الباقين، مو وش تحب أنت</p></div>`;
    textForm($('#tx'), $('#sd'), text => ({ t: 'answer', text }));
  };

  SCR.rev = v => {
    MN.innerHTML = `<div class="pg center rev ${v.gain > 0 ? 'win' : 'zero'}"><span class="gain">+${SH.num(v.gain)}</span><h1>${esc(v.line || '')}</h1>${v.sub ? `<p>${esc(v.sub)}</p>` : ''}<p class="tot">مجموعك <b>${SH.num(v.score)}</b></p></div>`;
    vib(v.gain > 0 ? [30, 50, 30] : 15);
  };

  SCR.board = v => {
    MN.innerHTML = `<div class="pg center"><span class="rk">${v.rank}</span><h1>ترتيبك ${ORD[v.rank] || v.rank}</h1><p>من ${SH.players(v.of)} · مجموعك <b>${SH.num(v.score)}</b></p>${v.gain ? `<p class="mut">هالجولة +${SH.num(v.gain)}</p>` : ''}</div>`;
  };

  SCR.fin = v => {
    const top = v.rank === 1;
    MN.innerHTML = `<div class="pg center fin"><span class="rk">${top ? '🏆' : v.rank}</span><h1>${top ? 'أنت بطل السهرة!' : 'طلعت ' + (ORD[v.rank] || 'رقم ' + v.rank)}</h1>
      <p>مجموعك <b>${SH.num(v.score)}</b></p>
      ${v.aw.length ? `<div class="aw">${v.aw.map(a => `<span>🏅 ${esc(a)}</span>`).join('')}</div>` : ''}
      ${v.host ? '<button class="big" id="ag" data-t="سهرة ثانية">سهرة ثانية</button>' : '<p class="mut">انتظر، يمكن يبدؤون سهرة ثانية</p>'}</div>`;
    if (v.host) $('#ag').onclick = () => { send({ t: 'host', cmd: 'again' }); vib(); };
    if (top) vib([40, 60, 40, 60, 80]);
  };

  /* ───── البداية ───── */
  function showCode(msg) {
    HD.innerHTML = WORD; HB.hidden = true;
    local('code', () => {
      MN.innerHTML = `<div class="pg center"><h1 class="logo">لمّة</h1><p>${esc(msg || 'اكتب الرمز اللي يطلع على الشاشة')}</p>
        <input class="in code-in" id="cd" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0000" value="${esc(room)}">
        <button class="big" id="go">ادخل</button></div>`;
      const go = () => {
        const r = digits($('#cd').value);
        if (r.length !== 4) { toast('الرمز 4 أرقام'); return; }
        room = r;
        try { history.replaceState(null, '', '?r=' + r); } catch (e) { }
        connecting();
        makePeer();
        if (peer && peer.open) connectRoom();
      };
      $('#go').onclick = go;
      $('#cd').onkeydown = e => { if (e.key === 'Enter') go(); };
    });
  }
  function leave(msg) {
    clearTimeout(rT); clearTimeout(missT);
    room = ''; gotView = false; miss = 0; V = null;
    if (conn) { const o = conn; conn = null; try { o.close(); } catch (e) { } }
    NET.hidden = true; PZ.hidden = true;
    try { history.replaceState(null, '', location.pathname); } catch (e) { }
    vib(60);
    showCode(msg);
  }
  function connecting() {
    HD.innerHTML = WORD;
    local('conn', () => { MN.innerHTML = `<div class="pg center"><div class="spin"></div><h1>قاعد أدخل…</h1><p>الغرفة <bdi>${esc(room)}</bdi></p></div>`; });
  }

  HD.innerHTML = WORD;
  if (!room) showCode();
  else { connecting(); makePeer(); }
})();
