(function () {
'use strict';
var NAMES = { m: 'مجدي', n: 'صاحبة النصيب' };
var $app = document.getElementById('app');
var S = { who: null, pass: null, cards: [], seen: {}, busy: false, ensuring: false, err: '', draft: '', timer: null, loaded: false };
var BADGES = [
  { id: 'c1',  i: '✦', t: 'أول كارت',      d: 'خلّصتوا أول كارت',          f: function (s) { return s.done >= 1; } },
  { id: 'c5',  i: '❖', t: '5 كروت',        d: '5 كروت اتجاوبت',            f: function (s) { return s.done >= 5; } },
  { id: 'c10', i: '❀', t: '10 كروت',       d: '10 كروت اتجاوبت',           f: function (s) { return s.done >= 10; } },
  { id: 'c25', i: '☀', t: '25 كارت',       d: 'ربع مية كارت',              f: function (s) { return s.done >= 25; } },
  { id: 'c50', i: '☽', t: '50 كارت',       d: '50 كارت اتجاوبت',           f: function (s) { return s.done >= 50; } },
  { id: 'c100',i: '♛', t: '100 كارت',      d: 'مية كارت بينكم',            f: function (s) { return s.done >= 100; } },
  { id: 's3',  i: '❥', t: '3 أيام ورا بعض', d: 'سلسلة 3 أيام',              f: function (s) { return s.best >= 3; } },
  { id: 's7',  i: '❤', t: 'أسبوع كامل',    d: 'سلسلة 7 أيام',              f: function (s) { return s.best >= 7; } },
  { id: 's30', i: '✺', t: 'شهر كامل',      d: 'سلسلة 30 يوم',              f: function (s) { return s.best >= 30; } },
  { id: 'l5',  i: '♥', t: 'قلب كبير',      d: '5 رسائل حب',                f: function (s) { return (s.types.love || 0) >= 5; } },
  { id: 'g5',  i: '☺', t: 'ضحكة حلوة',     d: '5 تحديات ضحك',              f: function (s) { return (s.types.laugh || 0) >= 5; } },
  { id: 'd10', i: '◆', t: 'عمق',           d: '10 أسئلة عميقة',            f: function (s) { return (s.types.deep || 0) >= 10; } }
];

function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function other() { return S.who === 'm' ? 'n' : 'm'; }
function toast(msg) {
  var t = document.getElementById('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('on'); }, 2600);
}

/* ---------- storage ---------- */
function loadCreds() { try { var c = JSON.parse(localStorage.getItem('creds') || 'null'); if (c && c.who && c.pass) { S.who = c.who; S.pass = c.pass; return true; } } catch (e) {} return false; }
function saveCreds() { localStorage.setItem('creds', JSON.stringify({ who: S.who, pass: S.pass })); }
function seenKey() { return 'seen_' + S.who; }
function loadSeen() { try { var v = JSON.parse(localStorage.getItem(seenKey()) || 'null'); S.seen = v ? v : null; } catch (e) { S.seen = null; } }
function saveSeen() { localStorage.setItem(seenKey(), JSON.stringify(S.seen || {})); }

/* ---------- api ---------- */
function call(act, extra) {
  var body = Object.assign({ act: act, who: S.who, pass: S.pass }, extra || {});
  return fetch(window.API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
    .then(function (r) { return r.json(); })
    .catch(function () { return { ok: false, err: 'net' }; });
}
function errText(e) {
  return { wrong: 'الرقم السري غلط', locked: 'محاولات كتير غلط، جرّب بعد ربع ساعة', bad: 'الرقم السري لازم يكون 6 حروف أو أرقام على الأقل', net: 'مفيش اتصال، جرّب تاني', server: 'الخدمة مشغولة، جرّب تاني بعد ثواني', notempty: 'الاسترجاع بيشتغل بس لو الأرشيف فاضي' }[e] || 'حصل خطأ، جرّب تاني';
}
function adopt(res) { if (res && res.ok && res.cards) { S.cards = res.cards; return true; } return false; }

/* ---------- deck ---------- */
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function shuffled(n, seed) { var a = []; for (var i = 0; i < n; i++) a.push(i); var r = mulberry(seed); for (i = n - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
var ORDER = {}; Object.keys(BANK).forEach(function (t, k) { ORDER[t] = shuffled(BANK[t].length, 1234 + k * 77); });
function usedSet() { var u = {}; S.cards.forEach(function (c) { u[c.qid] = 1; }); return u; }
function seenQ() { try { var v = JSON.parse(localStorage.getItem('seenq_' + S.who) || 'null'); return v || {}; } catch (e) { return {}; } }
function markQ(id) { try { var m = seenQ(); m[id] = 1; localStorage.setItem('seenq_' + S.who, JSON.stringify(m)); } catch (e) {} }
function pick(type, u) {
  var arr = BANK[type] || [], o = ORDER[type] || [], sq = seenQ(), cand = [], i, id;
  for (i = 0; i < o.length; i++) { id = type + ':' + o[i]; if (!u[id] && !sq[id]) cand.push(o[i]); }
  if (!cand.length) { for (i = 0; i < o.length; i++) { id = type + ':' + o[i]; if (!u[id]) cand.push(o[i]); } }
  if (!cand.length) return null;
  var k = cand[Math.floor(Math.random() * cand.length)];
  return { qid: type + ':' + k, type: type, q: arr[k] };
}
function pickAny(u, skip) {
  var ts = Object.keys(BANK), sq = seenQ(), pool = [], pass, t, ty, o, i, id;
  for (pass = 0; pass < 2; pass++) {
    pool = [];
    for (t = 0; t < ts.length; t++) {
      ty = ts[t]; o = ORDER[ty] || [];
      for (i = 0; i < o.length; i++) {
        id = ty + ':' + o[i];
        if (id === skip) continue;
        if (pass === 0 ? (u[id] || sq[id]) : u[id]) continue;
        pool.push([ty, o[i], id]);
      }
    }
    if (pool.length) break;
  }
  if (!pool.length) return null;
  var c = pool[Math.floor(Math.random() * pool.length)];
  return { qid: c[2], type: c[0], q: BANK[c[0]][c[1]] };
}
function nextCard() { return pickAny(usedSet()); }
function easyCard() {
  var u = usedSet(), sq = seenQ(), cand = [], i;
  for (i = 0; i < EASY.length; i++) { if (!u['easy:' + i] && !sq['easy:' + i]) cand.push(i); }
  if (!cand.length) { for (i = 0; i < EASY.length; i++) { if (!u['easy:' + i]) cand.push(i); } }
  if (!cand.length) return nextCard();
  var k = cand[Math.floor(Math.random() * cand.length)];
  return { qid: 'easy:' + k, type: EASY[k].t, q: EASY[k].q };
}
function pickerHtml() {
  var h = '<div class="pick-h"><b>اختاروا نوع الكارت</b><span>اللي على مزاجكم دلوقتي، وتقدروا تغيروه قبل ما تجاوبوا.</span></div><div class="pick-grid">';
  Object.keys(TYPES).forEach(function (t) {
    var T = TYPES[t];
    h += '<button class="pick" data-t="' + t + '"><i>' + T.icon + '</i><b>' + esc(T.label) + '</b><small>' + esc(T.hint || '') + '</small></button>';
  });
  return h + '</div>';
}
function setMode(n, any) { try { localStorage.setItem('mode_' + S.who, JSON.stringify({ n: n, any: !!any })); } catch (e) {} }
function isAny(n) { try { var v = JSON.parse(localStorage.getItem('mode_' + S.who) || 'null'); return !!(v && v.n === n && v.any); } catch (e) { return false; } }
function deal(n, p) {
  if (!p) return toast('الأسئلة خلصت، جرّب نوع تاني');
  markQ(p.qid);
  S.busy = true; S.draft = ''; render();
  call('ease', { n: n, qid: p.qid, type: p.type, q: p.q }).then(function (r) { S.busy = false; if (!adopt(r)) toast(errText(r.err)); render(); });
}
function changeType(n, type) { setMode(n, false); deal(n, pick(type, usedSet())); }
function dealRandom(n, type, skip) { deal(n, isAny(n) ? pickAny(usedSet(), skip) : pick(type, usedSet())); }

/* ---------- stats ---------- */
function dayKey(iso) { return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }); }
function doneAt(c) { var a = new Date(c.mine_at).getTime(), b = new Date(c.theirs_at).getTime(); return new Date(Math.max(a, b)).toISOString(); }
function stats() {
  var done = S.cards.filter(function (c) { return c.mine && c.theirs; });
  var days = {}; var types = {};
  done.forEach(function (c) { days[dayKey(doneAt(c))] = 1; types[c.type] = (types[c.type] || 0) + 1; });
  var keys = Object.keys(days).sort(), best = 0, run = 0, prev = null;
  keys.forEach(function (k) { var d = new Date(k + 'T00:00:00Z').getTime(); run = (prev !== null && d - prev === 86400000) ? run + 1 : 1; prev = d; if (run > best) best = run; });
  var today = dayKey(new Date().toISOString()), streak = 0;
  var d0 = new Date(today + 'T00:00:00Z').getTime();
  if (!days[today]) d0 -= 86400000;
  while (days[new Date(d0).toISOString().slice(0, 10)]) { streak++; d0 -= 86400000; }
  return { done: done.length, points: done.length * 10, streak: streak, best: Math.max(best, streak), types: types };
}
function checkBadges() {
  var s = stats(), key = 'badges_' + S.who, have = [];
  try { have = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) {}
  var now = BADGES.filter(function (b) { return b.f(s); }).map(function (b) { return b.id; });
  var fresh = now.filter(function (id) { return have.indexOf(id) < 0; });
  if (have.length && fresh.length) { var b = BADGES.filter(function (x) { return x.id === fresh[0]; })[0]; toast('شارة جديدة: ' + b.t + ' ' + b.i); }
  localStorage.setItem(key, JSON.stringify(now));
}

/* ---------- views ---------- */
function currentView() {
  var complete = S.cards.filter(function (c) { return c.mine && c.theirs; });
  var unseen = complete.filter(function (c) { return !S.seen[c.n]; });
  if (unseen.length) return { k: 'reveal', c: unseen[0] };
  var cur = S.cards.filter(function (c) { return !(c.mine && c.theirs); })[0];
  if (!cur) return { k: 'need' };
  return { k: cur.mine ? 'wait' : 'ask', c: cur };
}
function typeBadge(c) { var T = TYPES[c.type] || TYPES.deep; return '<span class="badge">' + T.icon + ' ' + T.label + '</span>'; }

function normPass(v) {
  var a = '٠١٢٣٤٥٦٧٨٩', b = '۰۱۲۳۴۵۶۷۸۹';
  return String(v || '').replace(/[٠-٩۰-۹]/g, function (c) { var i = a.indexOf(c); return i < 0 ? b.indexOf(c) : i; }).replace(/\s+/g, '');
}
function loginView() {
  var w = S.who;
  $app.innerHTML = '<div class="login"><h1 class="brand">بيننا</h1><p>مكان صغير بينكم الاتنين بس</p>' +
    '<div class="who"><button class="m' + (w === 'm' ? ' on m' : '') + '" data-w="m">' + NAMES.m + '</button><button class="n' + (w === 'n' ? ' on n' : '') + '" data-w="n">' + NAMES.n + '</button></div>' +
    '<input id="pw" type="password" autocomplete="current-password" placeholder="اختار رقم سري (أول مرة) أو اكتبه" inputmode="text">' +
    '<button class="btn primary" id="go">' + (S.busy ? '<span class="spin"></span>' : 'دخول') + '</button>' +
    '<div class="err">' + esc(S.err) + '</div>' +
    '<p class="note">أول مرة؟ اختار اسمك واكتب رقم سري من اختيارك (6 حروف أو أرقام على الأقل)، وده هيبقى رقمك. المرات الجاية اكتب نفس الرقم.</p></div>';
  $app.querySelectorAll('[data-w]').forEach(function (b) { b.onclick = function () { S.who = b.dataset.w; S.err = ''; loginView(); }; });
  var go = document.getElementById('go'), pw = document.getElementById('pw');
  function submit() {
    if (!S.who) { S.err = 'اختار اسمك الأول'; return loginView(); }
    var p = normPass(pw.value); if (p.length < 6) { S.err = errText('bad'); return loginView(); }
    S.pass = p; S.busy = true; S.err = ''; loginView();
    call('state').then(function (r) {
      S.busy = false;
      if (adopt(r)) { saveCreds(); startApp(); } else { S.err = errText(r.err); S.pass = null; loginView(); }
    });
  }
  go.onclick = submit; pw.onkeydown = function (e) { if (e.key === 'Enter') submit(); };
}

function mainView() {
  var st = stats(), v = currentView(), you = NAMES[other()], me = NAMES[S.who];
  var h = '<div class="hdr"><div><div class="brand">بيننا</div><div class="hello">أهلًا يا ' + me + '</div></div><div><button class="icon-btn" id="bd" aria-label="الشارات">★</button> <button class="icon-btn" id="mn" aria-label="القائمة">☰</button></div></div>';
  h += '<div class="stats"><div class="stat s1"><b>' + st.streak + '</b><span>أيام ورا بعض</span></div><div class="stat s2"><b>' + st.points + '</b><span>نقطة</span></div><div class="stat s3"><b>' + st.done + '</b><span>كارت اتجاوب</span></div></div>';
  if (S.cards.length) {
    h += '<div class="idx-title">الأرشيف: دوس على أي كارت</div><div class="idx" id="idx">';
    S.cards.forEach(function (c) {
      var both = c.mine && c.theirs, isCur = v.c && v.c.n === c.n && v.k !== 'reveal';
      h += '<button class="chip ' + (both ? 'done' : (c.mine || c.other_done ? 'half' : '')) + (isCur ? ' cur' : '') + '" data-n="' + c.n + '">' + c.n + '<small>' + (TYPES[c.type] ? TYPES[c.type].icon : '') + '</small></button>';
    });
    h += '</div>';
  }
  h += '<div class="card" id="main">';
  if (v.k === 'need') {
    h += pickerHtml() + '<button class="btn ghost" id="any">سيبها عليّا، هات أي نوع</button>';
  } else if (v.k === 'ask' && !v.c) {
    h += '<div class="center"><span class="spin"></span><p>بجهّزلكم كارت جديد...</p></div>';
  } else if (v.k === 'ask') {
    var c = v.c, T = TYPES[c.type] || TYPES.deep;
    h += '<span class="num">كارت ' + c.n + '</span>' + typeBadge(c) + '<div class="q">' + esc(c.q) + '</div>' +
      (c.other_done ? '<p class="note">' + you + ' جاوب خلاص. جاوب وهتشوفوا إجابات بعض سوا.</p>' : '') +
      '<textarea id="ans" maxlength="3000" placeholder="' + esc(T.ph) + '">' + esc(S.draft) + '</textarea>' +
      '<button class="btn primary" id="send"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? '<span class="spin"></span>' : 'ابعت إجابتي') + '</button>' +
      (!c.other_done ? '<button class="btn ghost" id="rnd"' + (S.busy ? ' disabled' : '') + '>مش عاجبني، هات سؤال تاني</button>' +
        '<button class="btn ghost" id="ease"' + (S.busy ? ' disabled' : '') + '>أنا مش فايق، هات أسهل</button>' +
        '<button class="btn ghost" id="chg"' + (S.busy ? ' disabled' : '') + '>غيّر نوع الكارت</button>' : '');
  } else if (v.k === 'wait') {
    var c2 = v.c;
    h += '<span class="num">كارت ' + c2.n + '</span>' + typeBadge(c2) + '<div class="q">' + esc(c2.q) + '</div>' +
      '<div class="ans me"><h4>إجابتك</h4>' + esc(c2.mine) + '</div>' +
      '<div class="wait"><span class="pulse"></span> مستنيين ' + you + ' يجاوب. لما يخلص هتظهر الإجابتين وكارت جديد.</div>';
  } else if (v.k === 'reveal') {
    h += revealHtml(v.c) + '<button class="btn primary" id="next">' + (S.busy ? '<span class="spin"></span>' : 'الكارت الجاي') + '</button>';
  }
  h += '</div><div class="foot">كل إجاباتكم محفوظة وبتتفتح من الأرشيف في أي وقت</div>';
  $app.innerHTML = h;
  bindMain(v);
  var cur = document.querySelector('.chip.cur'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ inline: 'center', block: 'nearest' });
}
function revealHtml(c) {
  return '<span class="num">كارت ' + c.n + '</span>' + typeBadge(c) + '<div class="reveal-title">الإجابتين مع بعض</div><div class="q">' + esc(c.q) + '</div>' +
    '<div class="ans me"><h4>إجابة ' + NAMES[S.who] + '</h4>' + esc(c.mine) + '</div>' +
    '<div class="ans you"><h4>إجابة ' + NAMES[other()] + '</h4>' + esc(c.theirs) + '</div>';
}
function bindMain(v) {
  var $ = function (id) { return document.getElementById(id); };
  $('mn').onclick = menu; $('bd').onclick = badges;
  document.querySelectorAll('.chip').forEach(function (b) { b.onclick = function () { openCard(+b.dataset.n); }; });
  if (v.k === 'need') {
    document.querySelectorAll('.pick').forEach(function (b) { b.onclick = function () { ensureNext(b.dataset.t); }; });
    $('any').onclick = function () { ensureNext(); };
  }
  if (v.k === 'ask') {
    var ta = $('ans'); ta.oninput = function () { S.draft = ta.value; };
    $('send').onclick = function () {
      var body = ta.value.trim(); if (!body) return toast('اكتب إجابتك الأول');
      S.busy = true; render();
      call('answer', { n: v.c.n, body: body }).then(function (r) {
        S.busy = false;
        if (adopt(r)) { S.draft = ''; toast('اتحفظت إجابتك'); } else toast(errText(r.err));
        render(); checkBadges();
      });
    };
    var ez = $('ease'); if (ez) ez.onclick = function () { deal(v.c.n, easyCard()); };
    var rnd = $('rnd'); if (rnd) rnd.onclick = function () { dealRandom(v.c.n, v.c.type, v.c.qid); };
    var chg = $('chg'); if (chg) chg.onclick = function () {
      var m = modal('<h3>غيّر نوع الكارت</h3>' + pickerHtml());
      m.querySelectorAll('.pick').forEach(function (b) { b.onclick = function () { m.remove(); changeType(v.c.n, b.dataset.t); }; });
    };
  }
  if (v.k === 'reveal') $('next').onclick = function () {
    S.seen[v.c.n] = 1; saveSeen(); checkBadges(); render();
  };
}
function ensureNext(type) {
  if (S.ensuring) return; S.ensuring = true;
  var n = S.cards.length + 1, p = type ? pick(type, usedSet()) : nextCard();
  if (!p && type) { toast('النوع ده أسئلته خلصت، جبنا من نوع تاني'); p = nextCard(); }
  if (p) { markQ(p.qid); setMode(n, !type); }
  if (!p) { S.ensuring = false; $app.querySelector('#main').innerHTML = '<div class="center">خلّصتوا كل الأسئلة الحالية! هنضيف دفعة جديدة قريب.</div>'; return; }
  call('ensure', { n: n, qid: p.qid, type: p.type, q: p.q }).then(function (r) { S.ensuring = false; if (adopt(r)) render(); else { toast(errText(r.err)); setTimeout(function () { ensureNext(type); }, 4000); } });
}
function render() { if (!S.who || !S.pass) return loginView(); mainView(); }

function modal(html) {
  var m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = '<div class="sheet"><button class="close" aria-label="إغلاق">✕</button>' + html + '</div>';
  m.onclick = function (e) { if (e.target === m || e.target.className === 'close') m.remove(); };
  document.body.appendChild(m); return m;
}
function openCard(n) {
  var c = S.cards.filter(function (x) { return x.n === n; })[0]; if (!c) return;
  var h;
  if (c.mine && c.theirs) h = revealHtml(c);
  else h = '<span class="num">كارت ' + c.n + '</span>' + typeBadge(c) + '<div class="q">' + esc(c.q) + '</div>' + (c.mine ? '<div class="ans me"><h4>إجابتك</h4>' + esc(c.mine) + '</div><p class="note">مستنيين ' + NAMES[other()] + '. الإجابتين هتظهر لما يجاوب.</p>' : '<p class="note">لسه ما جاوبتش على الكارت ده.</p>');
  modal(h);
}
function badges() {
  var s = stats(), h = '<h3>الشارات</h3><div class="note">أطول سلسلة: ' + s.best + ' يوم</div><div class="bgrid">';
  BADGES.forEach(function (b) { var on = b.f(s); h += '<div class="b' + (on ? '' : ' off') + '"><i>' + b.i + '</i><b>' + b.t + '</b><div>' + b.d + '</div></div>'; });
  modal(h + '</div>');
}

/* ---------- export / restore ---------- */
function download(name, mime, text) {
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function stamp() { return new Date().toISOString().slice(0, 10); }
function exportJson() {
  toast('بجهّز النسخة...');
  call('export').then(function (r) {
    if (!r.ok) return toast(errText(r.err));
    download('our-cards-' + stamp() + '.json', 'application/json', JSON.stringify({ v: 1, exported: new Date().toISOString(), cards: r.data }, null, 1));
    toast('النسخة اتحمّلت');
  });
}
function exportCsv() {
  call('export').then(function (r) {
    if (!r.ok) return toast(errText(r.err));
    var q = function (t) { return '"' + String(t == null ? '' : t).replace(/"/g, '""') + '"'; };
    var rows = [['رقم', 'النوع', 'السؤال', 'إجابة مجدي', 'إجابة صاحبة النصيب']];
    r.data.forEach(function (c) { rows.push([c.n, (TYPES[c.type] || {}).label || c.type, c.q, c.m ? c.m.body : '', c.n_ ? c.n_.body : '']); });
    download('our-cards-' + stamp() + '.csv', 'text/csv;charset=utf-8', '\ufeff' + rows.map(function (x) { return x.map(q).join(','); }).join('\r\n'));
    toast('الملف اتحمّل');
  });
}
function restoreFile(file) {
  var rd = new FileReader();
  rd.onload = function () {
    try { var j = JSON.parse(rd.result); if (!j.cards || !j.cards.length) throw 0; } catch (e) { return toast('الملف مش نسخة صحيحة'); }
    if (!confirm('هيتم استرجاع ' + j.cards.length + ' كارت. ده بيشتغل بس لو الأرشيف فاضي. متأكدين؟')) return;
    call('restore', { data: j.cards }).then(function (r) { if (adopt(r)) { toast('اتسترجع الأرشيف'); render(); } else toast(errText(r.err)); });
  };
  rd.readAsText(file);
}
function menu() {
  var m = modal('<h3>القائمة</h3>' +
    '<button class="btn soft" id="x1">حمّل نسخة احتياطية (JSON)</button>' +
    '<button class="btn soft" id="x2">حمّل ملف للقراءة (CSV)</button>' +
    '<label class="btn pink" style="text-align:center;cursor:pointer">استرجاع من نسخة<input id="x3" type="file" accept=".json,application/json" hidden></label>' +
    '<p class="note">كل الإجابات متخزنة كمان في جدول Google Sheets خاص بحساب مجدي، وتقدر تفتحه وتعدّل أو تحفظ منه في أي وقت.</p>' +
    '<button class="btn ghost" id="x4">تسجيل خروج من الجهاز ده</button>');
  m.querySelector('#x1').onclick = exportJson; m.querySelector('#x2').onclick = exportCsv;
  m.querySelector('#x3').onchange = function (e) { if (e.target.files[0]) { m.remove(); restoreFile(e.target.files[0]); } };
  m.querySelector('#x4').onclick = function () { localStorage.removeItem('creds'); S.pass = null; S.cards = []; m.remove(); stopPoll(); loginView(); };
}

/* ---------- polling ---------- */
function stopPoll() { clearInterval(S.timer); S.timer = null; }
function poll() {
  if (document.hidden || S.busy || !S.pass) return;
  if (document.activeElement && document.activeElement.id === 'ans') { /* don't redraw while typing; just sync data */ }
  call('state').then(function (r) {
    if (!r.ok) { if (r.err === 'wrong') { localStorage.removeItem('creds'); S.pass = null; stopPoll(); S.err = 'الرقم السري اتغير، ادخل تاني'; loginView(); } return; }
    var before = JSON.stringify(S.cards); S.cards = r.cards;
    if (JSON.stringify(S.cards) !== before) {
      var typing = document.activeElement && document.activeElement.id === 'ans';
      if (!typing) render(); checkBadges();
    }
  });
}
function startApp() {
  loadSeen();
  var complete = S.cards.filter(function (c) { return c.mine && c.theirs; });
  if (!S.seen) { S.seen = {}; complete.forEach(function (c) { S.seen[c.n] = 1; }); saveSeen(); }
  S.loaded = true; render(); checkBadges();
  stopPoll(); S.timer = setInterval(poll, 9000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(); });
}

/* ---------- boot ---------- */
if (loadCreds()) {
  $app.innerHTML = '<div class="center"><span class="spin"></span><p>لحظة...</p></div>';
  call('state').then(function (r) {
    if (adopt(r)) startApp(); else { S.err = r.err === 'net' || r.err === 'server' ? errText(r.err) : errText(r.err); if (r.err === 'wrong') { localStorage.removeItem('creds'); S.pass = null; } loginView(); }
  });
} else loginView();
})();
