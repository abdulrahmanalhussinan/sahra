'use strict';
/* شاشة لمّة: هي اللي تدير اللعب وترسل لكل جوال شاشته */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const T = SH.TYPES, esc = SH.esc;
  const stage = $('#stage'), V = $('#view'), TOP = $('#top'), CTRL = $('#ctrl'), SHEET = $('#sheet'), TOAST = $('#toast');

  const INTRO_MS = 5000, BOARD_MS = 6500;
  const DUR = { quiz: 20000, who: 20000, bw: 50000, bp: 25000, draw: 80000, guess: 25000, same: 25000 };
  const REV = { quiz: 8000, who: 9000, bluff: 13000, draw: 8500, reflex: 7000, guess: 9000, same: 9000 };
  const PAL = ['#121019', '#FF5C47', '#4D8DFF', '#19C5A8', '#FFD23F', '#8B5A2B', '#FFFFFF'];
  const IC = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 18.5h3"/></svg>',
  };

  /* ───── المقاس ───── */
  function fit() {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px,${(innerHeight - 1080 * s) / 2}px) scale(${s})`;
  }
  addEventListener('resize', fit); fit();

  /* ───── أدوات ───── */
  const now = () => Date.now();
  const rnd = n => Math.floor(Math.random() * n);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const clean = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
  const col = p => SH.AVC[(p.ci || 0) % SH.AVC.length];
  const avH = (p, cls = '') => p ? `<span class="av ${cls}" style="--ac:${col(p)}"><span>${SH.AV[p.av] || SH.AV[0]}</span></span>` : '';
  const nm = p => p ? `<bdi>${esc(p.name)}</bdi>` : '';
  const plain = s => String(s).replace(/<[^>]+>/g, '');
  const qfs = (s, f = 1) => { const n = plain(s).length; return Math.round(f * (n < 34 ? 80 : n < 56 ? 68 : n < 80 ? 58 : 50)); };
  const ofs = (s, many) => { const n = String(s).length; const b = n < 10 ? 54 : n < 18 ? 46 : n < 28 ? 38 : 32; return many ? Math.round(b * 0.8) : b; };
  const sec3 = ms => (ms / 1000).toFixed(3);
  const times = n => n === 1 ? 'مرة وحدة' : n === 2 ? 'مرتين' : n <= 10 ? n + ' مرات' : n + ' مرة';

  /* ───── الحالة ───── */
  /* الغرفة واللاعبين ينحفظون في هالتبويب بس (sessionStorage): تحديث الصفحة يكمّل نفس اللعبة،
     وفتح اللعبة من جديد يبدأ فاضي برمز جديد. اختيار الألعاب والطول يبقى محفوظ. */
  const KEY = 'sh_tv_v2', CKEY = 'sh_cfg_v1', UKEY = 'sh_used_v1';
  const SS = {
    get(k, d) { try { const v = sessionStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
  };
  SH.LS.del('sh_tv_v1');
  const newSt = () => ({ quiz: 0, fooled: 0, drawn: 0, same: 0, guess: 0, star: 0, rx: [] });
  function loadCfg() {
    const d = { types: Object.fromEntries(SH.ORDER.map(t => [t, true])), len: 12 };
    const c = SH.LS.get(CKEY, null);
    if (!c || typeof c !== 'object' || !c.types || !c.len) return d;
    const types = { ...d.types, ...c.types };
    if (!SH.ORDER.some(t => types[t])) return d;
    return { types, len: +c.len || 12 };
  }
  function fresh(k) {
    return {
      room: k ? k.room : null, token: k ? k.token : SH.uid(12),
      players: k ? k.players : {}, order: k ? k.order : [],
      cfg: k ? k.cfg : loadCfg(),
      phase: 'lobby', plan: [], ri: -1, R: null, until: 0, paused: false, left: 0, drawn: {},
    };
  }
  let S = SS.get(KEY, null);
  if (!S || typeof S !== 'object' || !S.players || !S.cfg || !S.token) S = fresh();
  Object.values(S.players).forEach(p => { p.online = false; p.st = p.st || newSt(); });
  if (S.R && S.R.type === 'draw') S.R.strokes = [];
  if (S.paused == null) S.paused = false;
  let USED = SH.LS.get(UKEY, {});

  let saveT = 0;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const c = { ...S };
      if (c.R && c.R.strokes) c.R = { ...c.R, strokes: [] };
      SS.set(KEY, c);
      SH.LS.set(CKEY, S.cfg);
    }, 250);
  }

  const plist = () => S.order.map(id => S.players[id]).filter(Boolean);
  const online = () => plist().filter(p => p.online);
  const ranked = () => plist().slice().sort((a, b) => b.score - a.score || S.order.indexOf(a.id) - S.order.indexOf(b.id));
  const rankOf = p => 1 + plist().filter(x => x.score > p.score).length;
  const rankMap = () => Object.fromEntries(plist().map(p => [p.id, rankOf(p)]));

  function pick(type) {
    const bank = BANK[type];
    let u = Array.isArray(USED[type]) ? USED[type].filter(i => i < bank.length) : [];
    if (u.length >= bank.length) u = [];
    const free = bank.map((_, i) => i).filter(i => !u.includes(i));
    const i = free[rnd(free.length)];
    u.push(i); USED[type] = u; SH.LS.set(UKEY, USED);
    return bank[i];
  }

  /* ───── الشبكة ───── */
  const CONN = new Map();
  let peer = null, tries = 0, netOk = false;
  const randRoom = () => String(1000 + rnd(9000));

  function openPeer(room) {
    if (peer) { try { peer.destroy(); } catch (e) { } }
    netOk = false;
    const P = new Peer(SH.PREFIX + room, { debug: 0 });
    peer = P;
    P.on('open', () => { if (peer !== P) return; tries = 0; S.room = room; netOk = true; save(); render(); });
    P.on('connection', c => setupConn(c));
    P.on('disconnected', () => {
      if (peer !== P || P.destroyed) return;
      netOk = false; renderTop();
      setTimeout(() => { if (peer === P && P.disconnected && !P.destroyed) { try { P.reconnect(); } catch (e) { } } }, 1500);
    });
    P.on('error', e => {
      if (peer !== P) return;
      if (e.type === 'unavailable-id') {
        tries++;
        if (tries < 5) setTimeout(() => { if (peer === P) openPeer(room); }, 2000);
        else { tries = 0; openPeer(randRoom()); }
        return;
      }
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
        netOk = false; renderTop();
        setTimeout(() => { if (peer === P && (P.disconnected || P.destroyed) && !P.open) openPeer(room); }, 3000);
      }
    });
    P.on('close', () => { if (peer === P) { netOk = false; renderTop(); } });
  }
  setInterval(() => { if (peer && peer.open) { netOk = true; } }, 3000);

  function setupConn(c) {
    c.on('data', m => onMsg(c, m));
    c.on('close', () => dropConn(c));
    c.on('error', () => dropConn(c));
  }
  function dropConn(c) {
    const pid = c._pid;
    if (!pid) return;
    c._pid = null;
    if (CONN.get(pid) === c) {
      CONN.delete(pid);
      const p = S.players[pid];
      if (p && p.online) { p.online = false; onRoster(); }
    }
  }
  function send(c, m) { try { if (c && c.open) c.send(m); } catch (e) { } }

  function onMsg(c, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') return send(c, { t: 'pong' });
    if (m.t === 'hello') {
      const pid = clean(m.pid, 24);
      if (!pid) return;
      const old = CONN.get(pid);
      if (old && old !== c) { old._pid = null; try { old.close(); } catch (e) { } }
      c._pid = pid; c._last = ''; c._host = !!(m.h && m.h === S.token);
      CONN.set(pid, c);
      const p = S.players[pid];
      if (p) { p.online = true; onRoster(); }
      pushOne(pid, true);
      return;
    }
    const pid = c._pid;
    if (!pid) return;
    if (m.t === 'join') return join(pid, m);
    if (m.t === 'host') { if (c._host) hostCmd(m.cmd, c); return; }
    if (!S.players[pid]) return;
    if (m.t === 'answer') return answer(pid, m);
    if (m.t === 'draw') return drawMsg(pid, m);
  }

  function join(pid, m) {
    let name = clean(m.name, 14);
    if (!name) return;
    const av = Math.max(0, Math.min(SH.AV.length - 1, m.av | 0));
    let p = S.players[pid];
    if (!p) {
      if (plist().length >= 16) return send(CONN.get(pid), { t: 'err', m: 'الغرفة مليانة (16 لاعب)' });
      const names = new Set(plist().map(x => x.name));
      const base = name; let n = 2;
      while (names.has(name)) name = base + ' ' + n++;
      p = { id: pid, name, av, ci: S.order.length, score: 0, prev: 0, gain: 0, prank: 0, online: true, st: newSt() };
      S.players[pid] = p; S.order.push(pid);
      SFX.play('join');
    } else {
      const others = new Set(plist().filter(x => x.id !== pid).map(x => x.name));
      const base = name; let n = 2;
      while (others.has(name)) name = base + ' ' + n++;
      p.name = name; p.av = av; p.online = true;
    }
    save(); onRoster();
  }

  function kick(id) {
    const p = S.players[id];
    if (!p || S.phase !== 'lobby') return;
    delete S.players[id];
    S.order = S.order.filter(x => x !== id);
    save(); toast(`شلت ${p.name}`);
    onRoster(); pushOne(id, true);
  }

  function onRoster() {
    if (S.phase === 'lobby') renderLobbyPlayers();
    else if (S.phase === 'play') updStatus();
    renderTop(); pushAll(); checkDone();
  }

  /* ───── شاشات الجوالات ───── */
  function pushOne(pid, force) {
    const c = CONN.get(pid);
    if (!c || !c.open) return;
    const v = phoneView(pid);
    v.host = c._host ? 1 : 0;
    const s = JSON.stringify(v);
    if (!force && s === c._last) return;
    c._last = s;
    send(c, { t: 'view', v, now: now() });
  }
  function pushAll() { for (const pid of CONN.keys()) pushOne(pid); }

  function phoneView(pid) {
    const p = S.players[pid];
    const base = { room: S.room, paused: S.paused ? 1 : 0 };
    if (!p) return { ...base, s: 'join', k: 'join' };
    const v = { ...base, me: { name: p.name, av: p.av, ci: p.ci, score: p.score } };
    const R = S.R;
    if (S.phase === 'lobby' || !R && S.phase !== 'final') return { ...v, s: 'lobby', k: 'lobby', cnt: online().length };
    if (S.phase === 'final') {
      const aw = awards().filter(a => a.p.id === pid).map(a => a.title);
      return { ...v, s: 'fin', k: 'fin', rank: rankOf(p), of: plist().length, score: p.score, aw };
    }
    if (S.phase === 'board') return { ...v, s: 'board', k: 'b' + S.ri, rank: rankOf(p), of: plist().length, score: p.score, gain: p.gain };
    if (S.phase === 'intro') {
      const d = R.type === 'draw' ? S.players[R.drawer] : null;
      return { ...v, s: 'intro', k: 'i' + S.ri, type: R.type, no: S.ri + 1, of: S.plan.length, dr: d && d.id === pid ? 1 : 0, dname: d ? d.name : '' };
    }
    if (S.phase === 'reveal') return { ...v, s: 'rev', k: 'r' + S.ri, type: R.type, gain: p.gain, score: p.score, ...G[R.type].mine(R, pid) };
    return { ...v, type: R.type, dl: S.paused ? 0 : S.until, dur: R.dur || 0, ...G[R.type].view(R, pid) };
  }

  /* ───── الألعاب ───── */
  const mk = o => Object.assign({
    label: 'جاوبوا',
    isIn(R, pid) { return !!R.ans && R.ans[pid] != null; },
    done(R) { const ps = online(); return ps.length > 0 && ps.every(p => this.isIn(R, p.id)); },
  }, o);

  function setPlay(ms) { S.R.dur = ms; setPhase('play', ms); }

  const G = {};

  /* سؤال سريع */
  G.quiz = mk({
    setup(R) {
      const it = pick('quiz');
      const o = shuffle(it.slice(1).map((t, i) => ({ t, ok: i === 0 })));
      R.q = it[0]; R.opts = o.map(x => x.t); R.ok = o.findIndex(x => x.ok); R.ans = {};
    },
    start(R) { R.t0 = now(); setPlay(DUR.quiz); },
    answer(R, pid, m) {
      if (R.ans[pid] != null) return;
      const i = m.i | 0;
      if (i < 0 || i > 3) return;
      R.ans[pid] = { i, ms: now() - R.t0 };
    },
    score(R) {
      const g = {};
      for (const [pid, a] of Object.entries(R.ans)) if (a.i === R.ok) {
        g[pid] = Math.round((400 + 600 * Math.max(0, 1 - a.ms / R.dur)) / 10) * 10;
        if (S.players[pid]) S.players[pid].st.quiz++;
      }
      return g;
    },
    view(R, pid) { const a = R.ans[pid]; return { s: 'quiz', k: 'q' + S.ri + (a ? 'd' : ''), q: R.q, opts: R.opts, picked: a ? a.i : null }; },
    mine(R, pid) {
      const a = R.ans[pid];
      return { line: !a ? 'ما جاوبت' : a.i === R.ok ? 'صح!' : 'غلط', ok: a && a.i === R.ok ? 1 : 0, sub: 'الجواب: ' + R.opts[R.ok] };
    },
    tv(R) {
      return `<div class="play in">${qboxH(R, esc(R.q))}
        <div class="opts">${R.opts.map((o, i) => optH(i, o)).join('')}</div>
        <div class="status" id="status">${statusH(R)}</div></div>`;
    },
    rev(R) {
      const by = i => plist().filter(p => R.ans[p.id] && R.ans[p.id].i === i);
      return `<div class="play in">${qboxH(R, esc(R.q), { noTimer: 1, f: .85 })}
        <div class="opts">${R.opts.map((o, i) => optH(i, o, { cls: i === R.ok ? 'yes' : 'no', extra: `<span class="cnt">${by(i).map(p => avH(p)).join('')}</span>` })).join('')}</div>
        <div class="status">${gainsH(R)}</div></div>`;
    },
  });

  /* مين فينا؟ */
  G.who = mk({
    label: 'صوّتوا',
    setup(R) { R.q = pick('who'); R.ans = {}; },
    start(R) { setPlay(DUR.who); },
    answer(R, pid, m) {
      if (R.ans[pid] != null) return;
      const t = clean(m.pid, 24);
      if (!S.players[t] || t === pid) return;
      R.ans[pid] = t;
    },
    score(R) {
      const c = {};
      for (const t of Object.values(R.ans)) if (S.players[t]) c[t] = (c[t] || 0) + 1;
      const max = Math.max(0, ...Object.values(c));
      R.c = c; R.tops = [];
      const g = {};
      if (!max) return g;
      R.tops = Object.keys(c).filter(t => c[t] === max);
      for (const [v, t] of Object.entries(R.ans)) if (R.tops.includes(t)) g[v] = (g[v] || 0) + 400;
      for (const t of R.tops) { g[t] = (g[t] || 0) + 200; S.players[t].st.star++; }
      return g;
    },
    view(R, pid) {
      const a = R.ans[pid];
      return {
        s: 'who', k: 'w' + S.ri + (a ? 'd' : ''), q: R.q, picked: a ? (S.players[a] || {}).name || '' : null,
        list: plist().filter(p => p.id !== pid).map(p => ({ id: p.id, name: p.name, av: p.av, ci: p.ci })),
      };
    },
    mine(R, pid) {
      const tops = (R.tops || []).map(t => S.players[t]).filter(Boolean);
      const names = tops.map(p => p.name).join(' و ');
      if ((R.tops || []).includes(pid)) return { line: 'الأغلبية اختارتك! 😂', ok: 1, sub: R.q };
      if (!R.ans[pid]) return { line: 'ما صوّتت', sub: names ? 'الأغلبية اختارت: ' + names : '' };
      if ((R.tops || []).includes(R.ans[pid])) return { line: 'صوّتت مع الأغلبية', ok: 1, sub: 'الأغلبية اختارت: ' + names };
      return { line: 'ما وافقت الأغلبية', sub: names ? 'الأغلبية اختارت: ' + names : '' };
    },
    tv(R) {
      const ps = plist();
      return `<div class="play in">${qboxH(R, esc(R.q))}
        <div class="hintbig"><div class="plgrid ${ps.length > 8 ? 'sm' : ''}">${ps.map(p => `<div class="pc">${avH(p)}<b>${nm(p)}</b></div>`).join('')}</div>
        <span>صوّت من جوالك، وما تقدر تصوّت لنفسك</span></div>
        <div class="status" id="status">${statusH(R)}</div></div>`;
    },
    rev(R) {
      const c = R.c || {};
      const rows = Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 5);
      const max = Math.max(1, ...Object.values(c));
      const body = rows.length ? rows.map((t, i) => {
        const p = S.players[t], top = (R.tops || []).includes(t);
        const voters = Object.entries(R.ans).filter(([, x]) => x === t).map(([v]) => S.players[v]).filter(Boolean);
        return `<div class="bar-r ${top ? 'top' : ''}" style="animation-delay:${i * .12}s"><div class="fill" style="width:${Math.round(100 * c[t] / max)}%"></div>
          ${avH(p)}<b>${nm(p)}</b><span class="n">${c[t]}</span><div class="voters">${voters.map(x => avH(x)).join('')}</div>${top ? '<span class="crown">اختيار الأغلبية</span>' : ''}</div>`;
      }).join('') : '<div class="hintbig"><b>ما صوّت أحد!</b></div>';
      return `<div class="play in">${qboxH(R, esc(R.q), { noTimer: 1, f: .8 })}<div class="bars">${body}</div><div class="status">${gainsH(R)}</div></div>`;
    },
  });

  /* الكذّاب */
  G.bluff = mk({
    setup(R) { const it = pick('bluff'); R.q = it.q; R.t = it.t; R.alt = it.alt || []; R.d = it.d || []; R.fk = {}; R.pk = {}; R.sub = 'w'; },
    start(R) { R.sub = 'w'; setPlay(DUR.bw); },
    lab(R) { return R.sub === 'p' ? 'اختاروا' : 'كتبوا'; },
    isTruth(R, text) {
      const n = SH.norm(text);
      if (!n) return false;
      return [R.t, ...R.alt].some(a => {
        const b = SH.norm(a);
        return n === b || (b.length >= 4 && (SH.near(n, b) || n.includes(b)));
      });
    },
    answer(R, pid, m) {
      if (R.sub === 'w') {
        const text = clean(m.text, 40);
        if (!text) return;
        if (this.isTruth(R, text)) return 'كتبت الجواب الصح! 😄 اكتب جواب كذب';
        R.fk[pid] = text;
        return;
      }
      if (R.pk[pid] != null || !R.opts) return;
      const i = m.i | 0, o = R.opts[i];
      if (!o || o.by.includes(pid)) return;
      R.pk[pid] = i;
    },
    isIn(R, pid) { return R.sub === 'w' ? !!R.fk[pid] : R.pk[pid] != null; },
    timeout(R) { if (R.sub === 'w') return this.toPick(R); endPlay(); },
    toPick(R) {
      const opts = [];
      for (const pid of S.order) {
        const t = R.fk[pid];
        if (!t) continue;
        const n = SH.norm(t), ex = opts.find(o => o.n === n);
        if (ex) ex.by.push(pid); else opts.push({ t, n, by: [pid] });
      }
      const target = Math.min(9, Math.max(5, opts.length + 2));
      for (const d of shuffle(R.d.slice())) {
        if (opts.length + 1 >= target) break;
        const n = SH.norm(d);
        if (!opts.some(o => o.n === n)) opts.push({ t: d, n, by: [], dec: 1 });
      }
      opts.push({ t: R.t, n: SH.norm(R.t), by: [], truth: 1 });
      R.opts = shuffle(opts); R.pk = {}; R.sub = 'p';
      SFX.play('go');
      setPlay(DUR.bp);
    },
    score(R) {
      const g = {}, add = (id, v) => { g[id] = (g[id] || 0) + v; };
      for (const [pid, i] of Object.entries(R.pk || {})) {
        const o = (R.opts || [])[i];
        if (!o) continue;
        if (o.truth) add(pid, 1000);
        else for (const a of o.by) { add(a, 500); if (S.players[a]) S.players[a].st.fooled++; }
      }
      return g;
    },
    view(R, pid) {
      if (R.sub === 'w') return { s: 'bw', k: 'bw' + S.ri + (R.fk[pid] ? 'd' : ''), q: R.q, mine: R.fk[pid] || '' };
      const pk = R.pk[pid];
      return {
        s: 'bp', k: 'bp' + S.ri + (pk != null ? 'd' : ''), q: R.q, picked: pk != null ? R.opts[pk].t : null,
        opts: R.opts.map((o, i) => ({ i, t: o.t, own: o.by.includes(pid) ? 1 : 0 })).filter(o => !o.own),
      };
    },
    mine(R, pid) {
      const o = (R.opts || [])[R.pk ? R.pk[pid] : -1];
      const fooled = Object.values(R.pk || {}).filter(i => R.opts[i] && R.opts[i].by.includes(pid)).length;
      let line = 'ما اخترت';
      if (o && o.truth) line = 'لقيت الصح!';
      else if (o && o.dec) line = 'انخدعت بكذبة اللعبة 😅';
      else if (o) line = 'انخدعت بكذبة ' + o.by.map(a => (S.players[a] || {}).name).join(' و ');
      const sub = (fooled ? `كذبتك ضحكت على ${fooled}` + ' · ' : '') + 'الصح: ' + R.t;
      return { line, ok: o && o.truth ? 1 : 0, sub };
    },
    qhtml(R) { return esc(R.q).replace('___', '‏<span class="blank"></span>‏'); },
    tv(R) {
      if (R.sub === 'w') return `<div class="play in">${qboxH(R, this.qhtml(R))}
        <div class="hintbig"><div class="phone-ic">${IC.phone}</div><b>اكتب جواب كذب يصدّقونه</b><span>كل ما انخدع فيه واحد، أخذت 500</span></div>
        <div class="status" id="status">${statusH(R)}</div></div>`;
      const many = R.opts.length > 4;
      return `<div class="play in">${qboxH(R, this.qhtml(R), { f: .75 })}
        <div class="opts ${many ? 'many' : ''}">${R.opts.map((o, i) => optH(i, o.t, { plain: 1, key: i + 1, many })).join('')}</div>
        <div class="status" id="status">${statusH(R)}</div></div>`;
    },
    rev(R) {
      const opts = R.opts || [];
      const many = opts.length > 4;
      const body = opts.map((o, i) => {
        const pickers = Object.entries(R.pk || {}).filter(([, x]) => x === i).map(([v]) => S.players[v]).filter(Boolean);
        const by = o.truth ? 'الصح ✓' : o.dec ? 'كذبة اللعبة' : 'كذبة ' + o.by.map(a => esc((S.players[a] || {}).name || '')).join(' و ');
        return optH(i, o.t, {
          plain: !o.truth, key: i + 1, many, cls: (o.truth ? 'truth yes' : pickers.length ? '' : 'no'),
          extra: `<span class="by">${by}</span><span class="cnt">${pickers.map(p => avH(p)).join('')}</span>`,
        });
      }).join('');
      return `<div class="play in">${qboxH(R, esc(R.q).replace('___', `<u>${esc(R.t)}</u>`), { noTimer: 1, f: .7 })}
        <div class="opts ${many ? 'many' : ''}">${body}</div><div class="status">${gainsH(R)}</div></div>`;
    },
  });

  /* ارسم وخمّن */
  let bctx = null;
  G.draw = mk({
    label: 'عرفوها',
    setup(R) {
      const ps = shuffle(online().slice());
      ps.sort((a, b) => (S.drawn[a.id] || 0) - (S.drawn[b.id] || 0));
      R.drawer = ps[0].id;
      S.drawn[R.drawer] = (S.drawn[R.drawer] || 0) + 1;
      this.newWord(R);
      R.gs = {}; R.ok = {}; R.feed = []; R.strokes = []; R.skips = 0; R.hint = 0;
    },
    newWord(R) { const w = pick('draw'); R.w = w[0]; R.alt = w.slice(1); R.wi = (R.wi || 0) + 1; },
    start(R) { R.t0 = now(); setPlay(DUR.draw); },
    check(R, text) {
      const n = SH.norm(text);
      if (!n) return 'no';
      const ans = [R.w, ...R.alt].map(SH.norm);
      if (ans.some(a => a === n || (a.length >= 4 && n.includes(a)))) return 'ok';
      if (ans.some(a => SH.near(n, a))) return 'near';
      return 'no';
    },
    answer(R, pid, m) {
      if (pid === R.drawer || R.ok[pid] != null) return;
      const text = clean(m.text, 30);
      if (!text) return;
      const gl = R.gs[pid] || (R.gs[pid] = []);
      if (gl.length >= 40) return;
      const r = this.check(R, text);
      gl.push({ t: r === 'ok' ? '' : text, r });
      if (r === 'ok') { R.ok[pid] = Math.max(1, now() - R.t0); SFX.play('good'); }
      R.feed.push({ pid, r, t: r === 'no' ? text : '' });
      if (R.feed.length > 30) R.feed.splice(0, R.feed.length - 30);
    },
    isIn(R, pid) { return R.ok[pid] != null; },
    done(R) {
      const gs = online().filter(p => p.id !== R.drawer);
      return gs.length > 0 && gs.every(p => R.ok[p.id] != null);
    },
    score(R) {
      const g = {};
      let n = 0;
      for (const [pid, ms] of Object.entries(R.ok)) { g[pid] = Math.round((300 + 700 * Math.max(0, 1 - ms / R.dur)) / 10) * 10; n++; }
      if (n && S.players[R.drawer]) { g[R.drawer] = 250 * n; S.players[R.drawer].st.drawn += n; }
      return g;
    },
    pat(R) { return R.w.split(' ').map(w => [...w].length); },
    view(R, pid) {
      if (pid === R.drawer) {
        const guessers = plist().filter(p => p.id !== R.drawer && (p.online || R.ok[p.id] != null)).length;
        return { s: 'dd', k: 'dd' + S.ri, word: R.w, wi: R.wi, n: Object.keys(R.ok).length, tot: guessers, canSkip: R.skips < 1 && !Object.keys(R.ok).length ? 1 : 0 };
      }
      const d = S.players[R.drawer] || {};
      const ok = R.ok[pid] != null;
      return { s: 'dg', k: 'dg' + S.ri + (ok ? 'd' : ''), dname: d.name || '', dav: d.av || 0, dci: d.ci || 0, pat: this.pat(R), h1: R.hint ? [...R.w][0] : '', gl: (R.gs[pid] || []).slice(-6) };
    },
    mine(R, pid) {
      if (pid === R.drawer) { const n = Object.keys(R.ok).length; return { line: n ? `عرف رسمتك ${n}` : 'محد عرف رسمتك 😅', ok: n ? 1 : 0, sub: 'الكلمة: ' + R.w }; }
      return { line: R.ok[pid] != null ? 'عرفتها!' : 'ما عرفتها', ok: R.ok[pid] != null ? 1 : 0, sub: 'الكلمة: ' + R.w };
    },
    letters(R) {
      let k = 0;
      return [...R.w].map(ch => {
        if (ch === ' ') return '<i class="sp"></i>';
        const show = R.hint && k === 0; k++;
        return show ? `<span class="lt">${esc(ch)}</span>` : '<i></i>';
      }).join('');
    },
    feed(R) {
      return R.feed.slice(-7).map(f => {
        const p = S.players[f.pid];
        if (!p) return '';
        if (f.r === 'ok') return `<div class="fi ok">${avH(p)}<b>${nm(p)}</b> عرفها!</div>`;
        if (f.r === 'near') return `<div class="fi">${avH(p)}<span class="g">قريبة مرة! 🔥</span></div>`;
        return `<div class="fi">${avH(p)}<span class="g">${esc(f.t)}</span></div>`;
      }).join('');
    },
    upd(R) {
      const f = $('#feed'), l = $('#letters'), s = $('#status');
      if (f) f.innerHTML = this.feed(R);
      if (l) l.innerHTML = this.letters(R);
      if (s) s.innerHTML = statusH(R, p => p.id !== R.drawer);
    },
    tv(R) {
      const d = S.players[R.drawer];
      return `<div class="draw in"><div class="board-w"><canvas id="board" width="1500" height="1000"></canvas></div>
        <div class="dpanel"><div class="drawer">${avH(d)}<div><small>يرسم الحين</small><b>${nm(d)}</b></div></div>
        <div class="letters" id="letters">${this.letters(R)}</div>
        <div class="dtime"><span data-tnum></span><div class="tb"><i data-tbar></i></div></div>
        <div class="feed" id="feed">${this.feed(R)}</div>
        <div class="status" id="status">${statusH(R, p => p.id !== R.drawer)}</div></div></div>`;
    },
    rev(R) {
      const d = S.players[R.drawer];
      const rows = Object.entries(R.ok).sort((a, b) => a[1] - b[1]).map(([pid], i) => {
        const p = S.players[pid];
        return p ? `<div class="grow ${i === 0 ? 'first' : ''}" style="animation-delay:${.3 + i * .1}s">${avH(p)}<b>${nm(p)}</b><span class="p">+${SH.num(R.gains[pid] || 0)}</span></div>` : '';
      }).join('') || '<div class="grow"><b>محد عرفها!</b></div>';
      const n = [...R.w].length, fs = n <= 5 ? 110 : n <= 8 ? 84 : 64;
      return `<div class="draw in"><div class="board-w"><canvas id="board" width="1500" height="1000"></canvas></div>
        <div class="dpanel"><div class="word-rv" style="font-size:${fs}px">${esc(R.w)}</div>
        <div class="drawer">${avH(d)}<div><small>الرسّام</small><b>${nm(d)}</b></div><span class="pts">+${SH.num(R.gains[R.drawer] || 0)}</span></div>
        <div class="glist one">${rows}</div></div></div>`;
    },
  });

  function mountBoard() {
    const c = $('#board');
    bctx = c ? c.getContext('2d') : null;
    redrawBoard();
  }
  function clearBoard() { if (!bctx) return; bctx.fillStyle = '#fff'; bctx.fillRect(0, 0, 1500, 1000); }
  function strokeStyle(s) { bctx.strokeStyle = s.c; bctx.fillStyle = s.c; bctx.lineWidth = s.w * 1500; bctx.lineCap = 'round'; bctx.lineJoin = 'round'; }
  function drawDot(s) { if (!bctx) return; strokeStyle(s); bctx.beginPath(); bctx.arc(s.p[0] * 1500, s.p[1] * 1000, s.w * 750, 0, Math.PI * 2); bctx.fill(); }
  function drawSeg(s, from) {
    if (!bctx || s.p.length < 4) return;
    strokeStyle(s); bctx.beginPath();
    bctx.moveTo(s.p[from] * 1500, s.p[from + 1] * 1000);
    for (let i = from + 2; i + 1 < s.p.length; i += 2) bctx.lineTo(s.p[i] * 1500, s.p[i + 1] * 1000);
    bctx.stroke();
  }
  function redrawBoard() {
    if (!bctx) return;
    clearBoard();
    const R = S.R;
    if (!R || !R.strokes) return;
    for (const s of R.strokes) { drawDot(s); drawSeg(s, 0); }
  }
  const c01 = v => Math.max(0, Math.min(1, +v || 0));
  function drawMsg(pid, m) {
    const R = S.R;
    if (!R || R.type !== 'draw' || S.phase !== 'play' || pid !== R.drawer) return;
    if (m.op === 'skip') {
      if (R.skips >= 1 || Object.keys(R.ok).length) return;
      R.skips++; G.draw.newWord(R); R.strokes = []; R.hint = 0;
      clearBoard(); G.draw.upd(R); pushAll(); save();
      return;
    }
    if (m.op === 'clear') { R.strokes = []; clearBoard(); return; }
    if (m.op === 'undo') { R.strokes.pop(); redrawBoard(); return; }
    if (m.op === 's') {
      const s = { c: PAL.includes(m.c) ? m.c : PAL[0], w: Math.max(0.003, Math.min(0.06, +m.w || 0.01)), p: [c01(m.x), c01(m.y)] };
      R.strokes.push(s);
      if (R.strokes.length > 800) R.strokes.shift();
      drawDot(s);
      return;
    }
    if (m.op === 'm' && Array.isArray(m.p)) {
      const s = R.strokes[R.strokes.length - 1];
      if (!s || s.p.length > 6000) return;
      const from = s.p.length - 2;
      for (let i = 0; i + 1 < m.p.length && i < 400; i += 2) s.p.push(c01(m.p[i]), c01(m.p[i + 1]));
      drawSeg(s, from);
    }
  }

  /* أسرع إصبع */
  let rxT = [];
  const clearRx = () => { rxT.forEach(clearTimeout); rxT = []; };
  G.reflex = mk({
    label: 'ضغطوا',
    setup(R) { R.heat = 0; R.sub = 'arm'; R.H = [{}, {}, {}]; R.seq = 0; R.tot = {}; },
    start(R) { this.arm(R); },
    arm(R) { R.sub = 'arm'; setPlay(2400); },
    wait(R) {
      R.sub = 'wait'; R.seq++;
      R.goIn = 1800 + rnd(3400);
      R.decoy = (R.heat === 1 || Math.random() < .35) ? 600 + rnd(Math.max(300, R.goIn - 1300)) : 0;
      R.H[R.heat] = {};
      setPlay(R.goIn + 4000);
      clearRx();
      if (R.decoy) rxT.push(setTimeout(() => {
        const d = $('#disc'); if (!d || S.R !== R || R.sub !== 'wait') return;
        d.className = 'disc decoy'; d.textContent = 'مو الحين!';
        rxT.push(setTimeout(() => { const e = $('#disc'); if (e && R.sub === 'wait' && e.classList.contains('decoy')) { e.className = 'disc'; e.textContent = 'استعد…'; } }, 700));
      }, R.decoy + 120));
      rxT.push(setTimeout(() => {
        const d = $('#disc'); if (S.R !== R || R.sub !== 'wait') return;
        if (d) { d.className = 'disc go'; d.textContent = 'اضغط!'; }
        SFX.play('go');
      }, R.goIn + 120));
    },
    answer(R, pid, m) {
      if (R.sub !== 'wait' || m.seq !== R.seq) return;
      const h = R.H[R.heat];
      if (h[pid]) return;
      if (m.early) h[pid] = { e: 1 };
      else { const ms = Math.round(+m.ms); h[pid] = ms >= 60 && ms < 6000 ? { ms } : { e: 1 }; }
    },
    isIn(R, pid) { return R.sub === 'wait' && !!R.H[R.heat][pid]; },
    timeout(R) {
      if (R.sub === 'arm') return this.wait(R);
      if (R.sub === 'wait') return this.res(R);
      R.heat++;
      if (R.heat < 3) return this.arm(R);
      endPlay();
    },
    res(R) {
      clearRx();
      R.sub = 'res';
      const h = R.H[R.heat];
      const ok = Object.entries(h).filter(([, x]) => !x.e).sort((a, b) => a[1].ms - b[1].ms);
      const P = [400, 250, 150, 80];
      ok.forEach(([pid, x], i) => {
        x.pts = i < P.length ? P[i] : 40;
        R.tot[pid] = (R.tot[pid] || 0) + x.pts;
        if (S.players[pid]) S.players[pid].st.rx.push(x.ms);
      });
      SFX.play(ok.length ? 'reveal' : 'bad');
      setPlay(3600);
    },
    score(R) { return { ...R.tot }; },
    view(R, pid) {
      return { s: 'rx', k: `rx${S.ri}:${R.seq}:${R.sub}`, heat: R.heat + 1, sub: R.sub, seq: R.seq, goIn: R.goIn || 0, decoy: R.decoy || 0, mine: (R.H[R.heat] || {})[pid] || null };
    },
    mine(R, pid) {
      const all = R.H.map(h => h[pid]).filter(x => x && !x.e).map(x => x.ms);
      return all.length ? { line: 'أسرع وقت لك: ' + sec3(Math.min(...all)) + ' ث', ok: 1, sub: '' } : { line: 'ما سجّلت وقت', sub: 'لا تضغط بدري 😅' };
    },
    rows(R) {
      const h = R.H[R.heat] || {};
      const ok = Object.entries(h).filter(([, x]) => !x.e).sort((a, b) => a[1].ms - b[1].ms);
      const early = Object.entries(h).filter(([, x]) => x.e);
      return ok.map(([pid, x], i) => { const p = S.players[pid]; return p ? `<div class="rrow ${i === 0 ? 'first' : ''}" style="animation-delay:${i * .08}s">${avH(p)}<b>${nm(p)}</b><span class="t"><bdi>${sec3(x.ms)}</bdi> ث</span></div>` : ''; }).join('') +
        early.map(([pid]) => { const p = S.players[pid]; return p ? `<div class="rrow early">${avH(p)}<b>${nm(p)}</b><span class="t">ضغط بدري</span></div>` : ''; }).join('');
    },
    tv(R) {
      let disc;
      if (R.sub === 'arm') disc = `<div class="disc ready" id="disc">سباق ${R.heat + 1}<br>من 3</div>`;
      else if (R.sub === 'wait') disc = `<div class="disc" id="disc">استعد…</div>`;
      else {
        const h = R.H[R.heat] || {};
        const best = Object.entries(h).filter(([, x]) => !x.e).sort((a, b) => a[1].ms - b[1].ms)[0];
        const p = best && S.players[best[0]];
        disc = p ? `<div class="disc go" id="disc"><div class="dw"><small>الأسرع</small>${avH(p)}<b>${nm(p)}</b></div></div>` : `<div class="disc ready" id="disc">ولا أحد!</div>`;
      }
      const side = R.sub === 'res' ? this.rows(R) : `<div class="status col" id="status">${statusH(R)}</div><p class="rx-tip">لا تضغط على الأحمر ولا الأصفر. استنى الأخضر.</p>`;
      return `<div class="rx in">${disc}<div class="side2"><span class="hn">سباق ${R.heat + 1} من 3</span>${side}</div></div>`;
    },
    rev(R) {
      const ids = Object.keys(R.tot).sort((a, b) => R.tot[b] - R.tot[a]);
      const best = pid => { const a = R.H.map(h => h[pid]).filter(x => x && !x.e).map(x => x.ms); return a.length ? Math.min(...a) : null; };
      const rows = ids.map((pid, i) => {
        const p = S.players[pid], b = best(pid);
        return p ? `<div class="grow ${i === 0 ? 'first' : ''}" style="animation-delay:${i * .08}s">${avH(p)}<b>${nm(p)}</b><span class="d">${b != null ? `<bdi>${sec3(b)}</bdi> ث` : ''}</span><span class="p">+${SH.num(R.gains[pid] || 0)}</span></div>` : '';
      }).join('') || '<div class="grow"><b>محد سجّل وقت!</b></div>';
      return `<div class="play in"><div class="qbox"><span class="tag">${T.reflex.name}</span><h2 style="font-size:84px">النتيجة بعد 3 سباقات</h2></div><div class="glist">${rows}</div></div>`;
    },
  });

  /* كم تتوقع؟ */
  G.guess = mk({
    setup(R) { const it = pick('guess'); R.q = it.q; R.a = it.a; R.u = it.u || ''; R.ans = {}; },
    start(R) { setPlay(DUR.guess); },
    answer(R, pid, m) {
      if (R.ans[pid] != null) return;
      const v = SH.parseNum(m.text);
      if (v == null || !isFinite(v)) return 'اكتب رقم بس';
      R.ans[pid] = v;
    },
    score(R) {
      const es = Object.entries(R.ans).map(([pid, v]) => ({ pid, v, d: Math.abs(v - R.a) })).sort((a, b) => a.d - b.d);
      const P = [1000, 600, 350], g = {};
      let rank = -1, last = null;
      es.forEach((e, i) => {
        if (e.d !== last) { rank = i; last = e.d; }
        e.rank = rank;
        if (rank < 3) g[e.pid] = P[rank];
        if (e.d === 0) g[e.pid] = (g[e.pid] || 0) + 500;
        if (rank === 0 && S.players[e.pid]) S.players[e.pid].st.guess++;
      });
      R.es = es;
      return g;
    },
    view(R, pid) { const a = R.ans[pid]; return { s: 'gs', k: 'gs' + S.ri + (a != null ? 'd' : ''), q: R.q, u: R.u, mine: a != null ? SH.num(a) : null }; },
    mine(R, pid) {
      const e = (R.es || []).find(x => x.pid === pid);
      return { line: e ? (e.d === 0 ? 'بالضبط! 🎯' : e.rank === 0 ? 'أنت الأقرب!' : 'جوابك: ' + SH.num(e.v)) : 'ما جاوبت', ok: e && e.rank === 0 ? 1 : 0, sub: 'الصح: ' + SH.num(R.a) + (R.u ? ' ' + R.u : '') };
    },
    tv(R) {
      return `<div class="play in">${qboxH(R, esc(R.q))}
        <div class="hintbig"><div class="phone-ic">${IC.phone}</div><b>اكتب رقمك في الجوال</b><span>${R.u ? 'الجواب بـ' + esc(R.u) : 'الأقرب ياخذ 1000'}</span></div>
        <div class="status" id="status">${statusH(R)}</div></div>`;
    },
    rev(R) {
      const es = R.es || [];
      const rows = es.slice(0, 10).map((e, i) => {
        const p = S.players[e.pid];
        return p ? `<div class="grow ${e.rank === 0 ? 'first' : ''}" style="animation-delay:${.5 + i * .08}s">${avH(p)}<b>${nm(p)}</b><span class="v">${SH.num(e.v)}</span><span class="d">${e.d === 0 ? 'بالضبط' : `<bdi>± ${SH.num(e.d)}</bdi>`}</span><span class="p">${R.gains[e.pid] ? '+' + SH.num(R.gains[e.pid]) : ''}</span></div>` : '';
      }).join('') || '<div class="grow"><b>محد جاوب!</b></div>';
      return `<div class="play in">${qboxH(R, esc(R.q), { noTimer: 1, f: .7 })}
        <div class="ans-big"><span>الجواب</span><b>${SH.num(R.a)}</b><span>${esc(R.u)}</span></div>
        <div class="glist">${rows}</div></div>`;
    },
  });

  /* نفس التفكير */
  G.same = mk({
    setup(R) { R.q = pick('same'); R.ans = {}; },
    start(R) { setPlay(DUR.same); },
    answer(R, pid, m) { if (R.ans[pid] != null) return; const t = clean(m.text, 30); if (!t || !SH.norm(t)) return; R.ans[pid] = t; },
    score(R) {
      const gs = [];
      for (const pid of S.order) {
        const t = R.ans[pid];
        if (!t) continue;
        const n = SH.norm(t);
        const g = gs.find(x => x.n === n || (n.length >= 4 && x.n.length >= 4 && SH.near(x.n, n)));
        if (g) g.ids.push(pid); else gs.push({ n, t, ids: [pid] });
      }
      gs.sort((a, b) => b.ids.length - a.ids.length);
      const g = {}, max = gs.length ? gs[0].ids.length : 0;
      for (const x of gs) {
        if (x.ids.length < 2) continue;
        for (const id of x.ids) { g[id] = 250 * (x.ids.length - 1) + (x.ids.length === max ? 150 : 0); if (S.players[id]) S.players[id].st.same += x.ids.length - 1; }
      }
      R.gs = gs; R.max = max;
      return g;
    },
    view(R, pid) { const a = R.ans[pid]; return { s: 'sm', k: 'sm' + S.ri + (a ? 'd' : ''), q: R.q, mine: a || null }; },
    mine(R, pid) {
      const g = (R.gs || []).find(x => x.ids.includes(pid));
      if (!g) return { line: 'ما كتبت شي', sub: '' };
      const n = g.ids.length - 1;
      return { line: n ? `طابقك ${n}!` : 'محد طابقك 😅', ok: n ? 1 : 0, sub: 'كتبت: ' + R.ans[pid] };
    },
    tv(R) {
      return `<div class="play in">${qboxH(R, esc(R.q))}
        <div class="hintbig"><div class="phone-ic">${IC.phone}</div><b>اكتب أول شي يجي في بالك</b><span>كل ما أحد كتب مثلك، أخذتوا نقاط</span></div>
        <div class="status" id="status">${statusH(R, null, 'كتبوا')}</div></div>`;
    },
    rev(R) {
      const gs = R.gs || [];
      const body = gs.map((x, i) => {
        const ps = x.ids.map(id => S.players[id]).filter(Boolean);
        const big = x.ids.length >= 2 && x.ids.length === R.max;
        const fs = x.ids.length >= 3 ? 56 : x.ids.length === 2 ? 46 : 34;
        return `<div class="grp ${big ? 'big' : ''}" style="animation-delay:${i * .1}s"><b style="font-size:${fs}px">${esc(x.t)}</b><div class="avs">${ps.map(p => avH(p)).join('')}</div>${x.ids.length >= 2 ? `<span class="pts">+${SH.num(R.gains[x.ids[0]] || 0)} لكل واحد</span>` : ''}</div>`;
      }).join('') || '<div class="hintbig"><b>محد كتب شي!</b></div>';
      return `<div class="play in">${qboxH(R, esc(R.q), { noTimer: 1, f: .75 })}<div class="groups">${body}</div></div>`;
    },
  });

  function eligible(t, n) {
    if (t === 'who') return n >= 3;
    if (['bluff', 'draw', 'same'].includes(t)) return n >= 2;
    return n >= 1;
  }
  function buildPlan(len, types, n) {
    let el = types.filter(t => eligible(t, n));
    if (!el.length) el = ['quiz'];
    const plan = [];
    while (plan.length < len) {
      const blk = shuffle(el.slice());
      if (plan.length && blk.length > 1 && blk[0] === plan[plan.length - 1]) [blk[0], blk[1]] = [blk[1], blk[0]];
      plan.push(...blk);
    }
    return plan.slice(0, len);
  }

  /* ───── سير اللعبة ───── */
  function setPhase(p, ms) {
    S.phase = p; S.until = ms ? now() + ms : 0; S.paused = false;
    save(); render(); pushAll();
  }
  function startGame() {
    if (!['lobby', 'final'].includes(S.phase)) return '';
    if (online().length < 2) { toast('يبي لها لاعبين على الأقل'); return 'يبي لها لاعبين على الأقل'; }
    SFX.init();
    const types = SH.ORDER.filter(t => S.cfg.types[t]);
    S.plan = Array.isArray(window.__shForce) ? window.__shForce.slice() : buildPlan(S.cfg.len, types, online().length);
    plist().forEach(p => { p.score = 0; p.prev = 0; p.gain = 0; p.prank = 0; p.st = newSt(); });
    S.ri = -1; S.drawn = {};
    nextRound();
    return '';
  }
  function nextRound() {
    clearRx();
    S.ri++;
    if (S.ri >= S.plan.length) return toFinal();
    let type = S.plan[S.ri];
    const n = online().length;
    if (!eligible(type, n)) { type = ['quiz', 'guess', 'reflex'].find(t => S.cfg.types[t]) || 'quiz'; S.plan[S.ri] = type; }
    const R = { type, ri: S.ri, gains: {} };
    S.R = R;
    G[type].setup(R);
    setPhase('intro', INTRO_MS);
    SFX.play('intro');
  }
  function endPlay() {
    clearRx();
    const R = S.R;
    const gains = G[R.type].score(R) || {};
    const rk = rankMap();
    plist().forEach(p => { p.prank = rk[p.id]; p.prev = p.score; p.gain = gains[p.id] || 0; p.score += p.gain; });
    R.gains = gains;
    setPhase('reveal', REV[R.type]);
    SFX.play(Object.keys(gains).length ? 'good' : 'reveal');
  }
  function toBoard() { setPhase('board', BOARD_MS); SFX.play('board'); }
  function toFinal() { clearRx(); setPhase('final', 0); SFX.play('win'); }
  function onTimeout() {
    const R = S.R;
    if (!R) return;
    if (S.phase === 'intro') return G[R.type].start(R);
    if (S.phase === 'play') return G[R.type].timeout ? G[R.type].timeout(R) : endPlay();
    if (S.phase === 'reveal') return S.ri >= S.plan.length - 1 ? toFinal() : toBoard();
    if (S.phase === 'board') return nextRound();
  }
  function next() {
    if (S.phase === 'lobby') return startGame();
    if (S.phase === 'final') return;
    S.paused = false; S.until = 0;
    onTimeout();
  }
  function togglePause() {
    if (!['intro', 'play', 'reveal', 'board'].includes(S.phase)) return;
    if (S.paused) { S.until = now() + Math.max(1500, S.left); S.paused = false; }
    else { S.left = Math.max(0, S.until - now()); S.until = 0; S.paused = true; }
    stage.classList.toggle('paused', S.paused);
    save(); renderTop(); renderCtrl(); pushAll();
  }
  function endGame() {
    clearRx();
    S.phase = 'lobby'; S.R = null; S.plan = []; S.ri = -1; S.until = 0; S.paused = false;
    plist().forEach(p => { p.score = 0; p.gain = 0; });
    stage.classList.remove('paused');
    save(); render(); pushAll();
  }
  /* يشيل كل اللاعبين ويطلّع رمز جديد: الجوالات القديمة ترجع لشاشة الرمز */
  function newRoom() {
    clearRx();
    const old = [...CONN.values()];
    old.forEach(c => send(c, { t: 'gone' }));
    CONN.clear();
    const cfg = S.cfg;
    S = fresh(); S.cfg = cfg;
    stage.classList.remove('paused');
    netOk = false; save(); render();
    setTimeout(() => {
      old.forEach(c => { c._pid = null; try { c.close(); } catch (e) { } });
      tries = 0; openPeer(randRoom());
    }, 600);
    toast('رمز جديد. اللي يبي يلعب يدخل من جديد');
  }
  function hostCmd(cmd, c) {
    if (cmd === 'start' || cmd === 'again') { const e = startGame(); if (e) send(c, { t: 'err', m: e }); }
    else if (cmd === 'next') next();
    else if (cmd === 'pause') togglePause();
    else if (cmd === 'end') endGame();
  }

  function answer(pid, m) {
    if (S.phase !== 'play' || S.paused) return;
    const R = S.R;
    const err = G[R.type].answer(R, pid, m);
    if (err) return send(CONN.get(pid), { t: 'err', m: err });
    if (R.type !== 'draw') SFX.play('tap');
    updStatus(); pushAll(); save(); checkDone();
  }

  let doneT = 0;
  const stepKey = R => `${S.ri}:${R.sub || ''}:${R.seq || 0}`;
  function checkDone() {
    if (S.phase !== 'play' || S.paused || doneT || !S.R) return;
    const R = S.R, g = G[R.type];
    if (!g.done(R)) return;
    const key = stepKey(R);
    doneT = setTimeout(() => {
      doneT = 0;
      if (S.phase === 'play' && !S.paused && S.R === R && stepKey(R) === key && g.done(R)) { S.until = 0; onTimeout(); }
    }, R.type === 'reflex' ? 500 : 900);
  }

  /* ───── الساعة ───── */
  let lastSec = -1;
  function tick() {
    const R = S.R;
    if (S.phase === 'play' && R && R.type === 'draw' && !S.paused) {
      if (!R.hint && R.t0 && now() - R.t0 > R.dur * 0.5) { R.hint = 1; G.draw.upd(R); pushAll(); }
      const d = S.players[R.drawer];
      if (!d || !d.online) { R.dOff = R.dOff || now(); if (now() - R.dOff > 10000) { R.dOff = 0; toast('الرسّام طلع، نكمّل'); endPlay(); return; } }
      else R.dOff = 0;
    }
    if (!S.until || S.paused) return;
    const left = S.until - now();
    if (left <= 0) { S.until = 0; onTimeout(); return; }
    const dur = S.phase === 'play' && R ? R.dur : 0;
    if (dur) $$('[data-tbar]').forEach(el => { el.style.transform = `scaleX(${Math.max(0, Math.min(1, left / dur))})`; });
    const sec = Math.ceil(left / 1000);
    $$('[data-tnum]').forEach(el => { el.textContent = sec; el.classList.toggle('low', sec <= 5); });
    if (S.phase === 'play' && R && R.type !== 'reflex' && sec !== lastSec && sec <= 5) SFX.play('tock');
    lastSec = sec;
  }
  setInterval(tick, 100);

  /* ───── رسم الشاشة ───── */
  function theme(type) {
    const t = type ? T[type] : null;
    stage.style.setProperty('--c', t ? t.color : '#FFD23F');
    stage.style.setProperty('--ink', t ? t.ink : '#2E2300');
  }
  function qboxH(R, html, o = {}) {
    return `<div class="qbox"><span class="tag">${T[R.type].name}</span><h2 style="font-size:${qfs(html, o.f || 1)}px">${html}</h2>${o.noTimer ? '' : '<span class="tnum" data-tnum></span><div class="tbar"><i data-tbar></i></div>'}</div>`;
  }
  function optH(i, text, o = {}) {
    const c = o.plain ? { c: 'var(--card2)', ink: 'var(--text)', k: o.key } : { ...SH.OPT[i % 4], k: o.key || SH.OPT[i % 4].k };
    return `<div class="op ${o.cls || ''}" style="--oc:${c.c};--oi:${c.ink}"><span class="k">${c.k}</span><span class="tx" style="font-size:${ofs(text, o.many)}px">${esc(text)}</span>${o.extra || ''}</div>`;
  }
  function statusH(R, filter, label) {
    const g = G[R.type];
    const ps = plist().filter(p => (filter ? filter(p) : true) && (p.online || g.isIn(R, p.id)));
    const n = ps.filter(p => g.isIn(R, p.id)).length;
    return `<span class="lbl2">${label || (g.lab ? g.lab(R) : g.label)} <b>${n}</b> من ${ps.length}</span><div class="avs">${ps.map(p => avH(p, g.isIn(R, p.id) ? 'yes' : 'no')).join('')}</div>`;
  }
  function updStatus() {
    const R = S.R;
    if (!R || S.phase !== 'play') return;
    if (R.type === 'draw') return G.draw.upd(R);
    const s = $('#status');
    if (s) s.innerHTML = statusH(R, null, R.type === 'same' ? 'كتبوا' : null);
  }
  function gainsH(R) {
    const ps = plist().filter(p => (R.gains || {})[p.id] > 0).sort((a, b) => R.gains[b.id] - R.gains[a.id]);
    if (!ps.length) return '<span class="lbl2">محد أخذ نقاط هالجولة</span>';
    return `<div class="gns">${ps.map((p, i) => `<span class="gn" style="animation-delay:${.6 + i * .06}s">${avH(p)}<b>+${SH.num(R.gains[p.id])}</b></span>`).join('')}</div>`;
  }

  function base() { return location.protocol.startsWith('http') ? location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '') : SH.PUBLIC; }
  const joinUrl = () => base() + 'play.html?r=' + S.room;
  const hostUrl = () => base() + 'play.html?r=' + S.room + '&h=' + S.token;
  const shortUrl = () => base().replace(/^https?:\/\//, '').replace(/\/$/, '');

  function renderTop() {
    const inGame = !['lobby', 'final'].includes(S.phase) && S.plan.length;
    const steps = inGame ? `<span class="rno">الجولة <bdi>${S.ri + 1}</bdi> <span class="of">من <bdi>${S.plan.length}</bdi></span></span>
      <span class="steps">${S.plan.map((t, i) => `<i class="${i < S.ri ? 'done' : i === S.ri ? 'now' : ''}"></i>`).join('')}</span>` : '';
    const room = S.room && netOk ? `<span class="chip">الرمز <b><bdi>${S.room}</bdi></b></span>` : `<span class="chip warn"><i class="dot"></i> قاعد أجهّز الغرفة…</span>`;
    TOP.innerHTML = `<div class="word">لمّة <span class="dots4"><i style="background:#FFD23F"></i><i style="background:#FF7AB6"></i><i style="background:#19C5A8"></i><i style="background:#4D8DFF"></i></span></div>
      <div class="mid">${steps}</div>
      <div class="end">${S.paused ? '<span class="chip solid">موقّفة · اضغط P</span>' : ''}${S.phase !== 'lobby' ? `<span class="chip"><b>${online().length}</b> متصلين</span>` : ''}${room}</div>`;
  }

  let endArm = 0;
  function renderCtrl() {
    const inGame = !['lobby', 'final'].includes(S.phase);
    const b = (a, t, k, pri) => `<button data-c="${a}" class="${pri ? 'pri' : ''}">${t}${k ? ` <kbd>${k}</kbd>` : ''}</button>`;
    CTRL.innerHTML = [
      inGame ? b('next', 'التالي', 'Space', 1) : '',
      inGame ? b('pause', S.paused ? 'كمّل' : 'وقّف', 'P') : '',
      b('remote', 'ريموت الجوال'),
      b('mute', SFX.muted ? 'الصوت مقفل' : 'الصوت', 'M'),
      b('fs', 'ملء الشاشة', 'F'),
      S.phase !== 'lobby' ? b('end', endArm ? 'متأكد؟ اضغط مرة ثانية' : 'إنهاء') : '',
    ].join('');
  }
  CTRL.addEventListener('click', e => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    SFX.init();
    const a = b.dataset.c;
    if (a === 'next') next();
    else if (a === 'pause') togglePause();
    else if (a === 'remote') showRemote();
    else if (a === 'mute') { SFX.setMuted(!SFX.muted); renderCtrl(); }
    else if (a === 'fs') fullscreen();
    else if (a === 'end') {
      if (!endArm) { endArm = setTimeout(() => { endArm = 0; renderCtrl(); }, 3000); renderCtrl(); return; }
      clearTimeout(endArm); endArm = 0; endGame();
    }
  });
  function fullscreen() {
    try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (e) { }
  }

  function render() {
    renderTop(); renderCtrl();
    const R = S.R, ph = S.phase;
    theme(R && ['intro', 'play', 'reveal'].includes(ph) ? R.type : null);
    stage.dataset.ph = ph;
    stage.classList.toggle('paused', !!S.paused);
    let h = '';
    if (ph === 'lobby') h = lobbyH();
    else if (ph === 'final') h = finalH();
    else if (!R) h = lobbyH();
    else if (ph === 'intro') h = introH(R);
    else if (ph === 'play') h = G[R.type].tv(R);
    else if (ph === 'reveal') h = G[R.type].rev(R);
    else if (ph === 'board') h = boardH();
    V.innerHTML = h;
    bctx = null;
    if (R && R.type === 'draw' && (ph === 'play' || ph === 'reveal')) mountBoard();
    lastSec = -1;
    tick();
  }

  function lobbyH() {
    const types = SH.ORDER.map(k => `<button class="ty ${S.cfg.types[k] ? '' : 'off'}" data-act="ty" data-k="${k}" style="--tc:${T[k].color};--ti:${T[k].ink}"><b>${T[k].name}</b><span>${T[k].short}</span></button>`).join('');
    const lens = [[8, 'قصيرة'], [12, 'متوسطة'], [16, 'طويلة'], [24, 'طويلة جدًا'], [32, 'للصبح']].map(([n, t]) => `<button data-act="len" data-n="${n}" class="${S.cfg.len === n ? 'on' : ''}">${t}<small>${n} جولة</small></button>`).join('');
    const ready = S.room && netOk;
    return `<div class="lobby in"><div class="main">
      <h1 class="hero-t">لمّة<span class="blk">${['#FFD23F', '#FF7AB6', '#19C5A8', '#4D8DFF', '#FF9A2E', '#B5E655', '#FF5C47', '#C59BFF'].map(c => `<i style="background:${c}"></i>`).join('')}</span></h1>
      <p class="lead">سبع ألعاب في سهرة وحدة. كل جولة لعبة مختلفة، والكل يلعب من جواله.</p>
      <p class="lbl">الألعاب · اضغط على لعبة عشان تقفلها</p>
      <div class="types">${types}<div class="ty more"><b>بالترتيب العشوائي</b><span>ما تتكرر لعبة ورا بعض</span></div></div>
      <div class="row-opts"><div><p class="lbl">طول السهرة</p><div class="seg">${lens}</div></div></div>
      <div class="go"><button class="btn-go" data-act="start">${IC.play} ابدأ السهرة</button><span class="hint"><kbd>Space</kbd> عشان تبدأ · اضغط على لاعب عشان تشيله</span></div>
    </div><div class="side">
      <div class="join"><div class="qr">${ready ? SH.qrSvg(joinUrl()) : ''}</div>
        <div class="t"><b>امسح وادخل</b><span>بكاميرا الجوال</span><div class="code"><small>أو ادخل الموقع واكتب الرمز</small>${ready ? S.room : '····'}</div></div>
        <div class="url"><bdi>${esc(shortUrl())}</bdi></div></div>
      <div class="who"><div class="h"><h3>اللاعبين</h3><span class="cnt" id="pcnt">${plist().length}</span></div><div class="plist" id="plist">${playersH()}</div><button class="btn-new" data-act="reset" data-t="شيل الكل ورمز جديد">شيل الكل ورمز جديد</button></div>
    </div></div>`;
  }
  function playersH() {
    const ps = plist();
    if (!ps.length) return '<div class="empty"><b>ما دخل أحد للحين</b>امسحوا الباركود من جوالاتكم</div>';
    return ps.map(p => `<button class="pp ${p.online ? '' : 'off'}" data-act="kick" data-id="${esc(p.id)}" title="اضغط عشان تشيله">${avH(p)}${nm(p)}</button>`).join('');
  }
  function renderLobbyPlayers() {
    const l = $('#plist'), c = $('#pcnt');
    if (l) l.innerHTML = playersH();
    if (c) c.textContent = plist().length;
  }

  function introH(R) {
    const t = T[R.type];
    const d = R.type === 'draw' ? S.players[R.drawer] : null;
    return `<div class="intro"><span class="big">${S.ri + 1}</span><span class="no">الجولة ${S.ri + 1} من ${S.plan.length}</span>
      <h1>${t.name}</h1><p>${t.rule}</p>${d ? `<span class="who-dr">${avH(d)} يرسم: ${nm(d)}</span>` : ''}
      <div class="bar"><i style="animation:introbar ${INTRO_MS}ms linear forwards"></i></div></div>`;
  }

  function boardH() {
    const rs = ranked().slice(0, 8);
    const ri = rankMap();
    const rows = rs.map((p, i) => {
      const r = ri[p.id], mv = p.prank && S.ri > 0 ? p.prank - r : 0;
      return `<div class="brow ${r === 1 ? 'first' : ''}" style="animation-delay:${i * .07}s"><span class="r">${r}</span>${avH(p)}<b>${nm(p)}</b>
        <span class="mv ${mv > 0 ? 'up' : mv < 0 ? 'dn' : ''}">${mv > 0 ? '▲' + mv : mv < 0 ? '▼' + (-mv) : ''}</span>
        <span class="dl ${p.gain ? '' : 'z'}">${p.gain ? '+' + SH.num(p.gain) : '·'}</span><span class="pt">${SH.num(p.score)}</span></div>`;
    }).join('');
    const left = S.plan.length - S.ri - 1;
    return `<div class="board in"><h3>الترتيب <small>باقي ${left === 1 ? 'جولة وحدة' : SH.rounds(left)}</small></h3>${rows}</div>
      ${S.room ? `<div class="mini-join"><div class="qr">${SH.qrSvg(joinUrl())}</div><span>تبي تدخل؟<b>${S.room}</b></span></div>` : ''}`;
  }

  function awards() {
    const ps = plist(), out = [];
    const best = (f, title, sub, color) => {
      let b = null, bv = 0;
      for (const p of ps) { const v = f(p); if (v > bv) { bv = v; b = p; } }
      if (b) out.push({ p: b, title, sub: sub(bv), color });
    };
    const avg = p => p.st.rx.length ? p.st.rx.reduce((a, b) => a + b, 0) / p.st.rx.length : 0;
    const fast = ps.filter(p => p.st.rx.length).sort((a, b) => avg(a) - avg(b))[0];
    if (fast) out.push({ p: fast, title: 'أسرع إصبع', sub: 'متوسط ' + sec3(avg(fast)) + ' ثانية', color: T.reflex.color });
    best(p => p.st.quiz, 'العبقري', v => `جاوب صح ${times(v)} في «سؤال سريع»`, T.quiz.color);
    best(p => p.st.fooled, 'الكذّاب الأول', v => `كذبه انصدّق ${times(v)}`, T.bluff.color);
    best(p => p.st.drawn, 'الرسّام', v => `عرفوا رسمه ${times(v)}`, T.draw.color);
    best(p => p.st.same, 'عقل الجماعة', v => `طابق الباقين ${times(v)}`, T.same.color);
    best(p => p.st.guess, 'المخمّن', v => `كان الأقرب ${times(v)}`, T.guess.color);
    best(p => p.st.star, 'نجم السهرة', v => `الأغلبية اختارته ${times(v)}`, T.who.color);
    return out.slice(0, 6);
  }

  function finalH() {
    const rs = ranked();
    const pd = (p, cls, r) => p ? `<div class="pd ${cls}"><span class="pr">${r}</span>${avH(p)}<span class="pn">${nm(p)}</span><span class="ps">${SH.num(p.score)}</span></div>` : `<div class="pd ${cls} ghost"></div>`;
    const ri = rankMap();
    const aw = awards().map((a, i) => `<div class="aw" style="--ac2:${a.color};animation-delay:${1.2 + i * .15}s">${avH(a.p)}<div><small>${a.title}</small><b>${nm(a.p)}</b><span>${esc(a.sub)}</span></div></div>`).join('');
    return `<div class="final in"><div class="podium">${pd(rs[1], 'p2', rs[1] ? ri[rs[1].id] : 2)}${pd(rs[0], 'p1', 1)}${pd(rs[2], 'p3', rs[2] ? ri[rs[2].id] : 3)}</div>
      <div class="awards"><h3>جوايز السهرة</h3><div class="awg">${aw || '<div class="aw"><div><b>العبوا أكثر</b></div></div>'}</div>
      <div class="fin-acts"><button class="btn-go" data-act="again">${IC.play} سهرة ثانية</button><button class="btn-sec" data-act="lobby">غيّر الألعاب</button></div></div></div>`;
  }

  V.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    SFX.init();
    const a = b.dataset.act;
    if (a === 'ty') {
      const k = b.dataset.k;
      const on = SH.ORDER.filter(t => S.cfg.types[t]);
      if (S.cfg.types[k] && on.length <= 1) return toast('خلّ لعبة وحدة على الأقل');
      S.cfg.types[k] = !S.cfg.types[k];
      b.classList.toggle('off', !S.cfg.types[k]);
      save();
    } else if (a === 'len') {
      S.cfg.len = +b.dataset.n; save();
      $$('[data-act=len]').forEach(x => x.classList.toggle('on', +x.dataset.n === S.cfg.len));
    } else if (a === 'start' || a === 'again') startGame();
    else if (a === 'lobby') endGame();
    else if (a === 'kick') kick(b.dataset.id);
    else if (a === 'reset') {
      if (S.phase !== 'lobby') return;
      if (!plist().length) return newRoom();
      if (b.dataset.sure) return newRoom();
      b.dataset.sure = '1'; b.classList.add('sure'); b.textContent = 'متأكد؟ اضغط مرة ثانية';
      setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.classList.remove('sure'); b.textContent = b.dataset.t; } }, 3500);
    }
  });

  /* ───── نوافذ ───── */
  function showRemote() {
    if (!S.room) return toast('لحظة، الغرفة تتجهز');
    SHEET.innerHTML = `<div class="box"><button class="x" data-x>×</button><div class="qr">${SH.qrSvg(hostUrl())}</div>
      <div><h3>ريموت من جوالك</h3><p>امسح هذا الباركود من جوال واحد بس. يقدر يبدأ ويوقّف ويقدّم الجولات، ويلعب مع الباقين بنفس الوقت.</p><p>لا تعطيه الكل: باركود اللعب العادي في الصفحة الأولى.</p></div></div>`;
    SHEET.hidden = false;
  }
  SHEET.addEventListener('click', e => { if (e.target === SHEET || e.target.closest('[data-x]')) SHEET.hidden = true; });
  let toastT = 0;
  function toast(t) { TOAST.textContent = t; TOAST.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { TOAST.hidden = true; }, 2600); }

  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input,textarea')) return;
    SFX.init();
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); next(); }
    else if (e.code === 'KeyP') togglePause();
    else if (e.code === 'KeyF') fullscreen();
    else if (e.code === 'KeyM') { SFX.setMuted(!SFX.muted); renderCtrl(); toast(SFX.muted ? 'الصوت مقفل' : 'الصوت شغّال'); }
    else if (e.code === 'Escape') SHEET.hidden = true;
  });
  let idleT = 0;
  addEventListener('mousemove', () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 3000); });
  addEventListener('pointerdown', () => SFX.init(), { once: true });

  /* لو أحد فتح الشاشة من جواله */
  if (matchMedia('(pointer:coarse)').matches && Math.min(innerWidth, innerHeight) < 700) {
    SHEET.innerHTML = `<div class="box mob"><div><h3>هذي شاشة اللعبة</h3><p>افتحها على التلفزيون أو اللابتوب، وكل واحد يدخل من جواله.</p><a class="btn-go" href="play.html">ادخل كلاعب</a></div></div>`;
    SHEET.hidden = false;
  }

  /* للاختبار فقط */
  window.SAHRA = { state: () => S, plan(p) { S.plan = p.slice(); }, next };

  render();
  openPeer(S.room || randRoom());
})();
