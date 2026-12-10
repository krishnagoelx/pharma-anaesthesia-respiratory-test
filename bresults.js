(function () {
// TEMPORARY BRIDGE until the database storage path serves audio. Remove with the bridge commit.
var __DB = null;
function __idb() { return new Promise(function (res, rej) { if (__DB) return res(__DB); var r = indexedDB.open('pt_audio', 1); r.onupgradeneeded = function () { try { r.result.createObjectStore('rec'); } catch (e) {} }; r.onsuccess = function () { __DB = r.result; res(__DB); }; r.onerror = function () { rej(r.error); }; }); }
function idbPut(k, v) { return __idb().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction('rec', 'readwrite'); t.objectStore('rec').put(v, k); t.oncomplete = res; t.onerror = function () { rej(t.error); }; }); }).catch(function () {}); }
function idbGet(k) { return __idb().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction('rec', 'readonly'), q = t.objectStore('rec').get(k); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { rej(q.error); }; }); }).catch(function () { return null; }); }
var RECEIVER = 'https://script.google.com/macros/s/AKfycbyQYA1efSxQEuoLW81J7blYCU6RHRnlnGDs9UKIErHOnGSs-YLfQSJbhTV4JzRhyJYe/exec';
var LS = 'ptB_state_v1';
var BM = window.BOOKMAP || {};
function $(s, r) { return (r || document).querySelector(s); }
function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function fxobj(e) {
  if (e == null) return '';
  if (typeof e === 'string') return fxhtml(e);
  var h = '';
  if (e.answer) h += '<p class="ans"><b>Answer.</b> ' + esc(e.answer) + '</p>';
  if (e.explanation) h += fxhtml(e.explanation);
  return h;
}
function fxhtml(t) {
  var s = esc(t).replace(/^Model answer\.\s*/i, '').replace(/^Full explanation\.?\s*/i, '');
  s = s.replace(/\*\*(.+?)\*/g, '<b>$1</b>');
  var out = [];
  s.split(/\n\s*\n/).forEach(function (blk) {
    blk = blk.trim(); if (!blk) return;
    var sent = blk.split(/(?<=\.)\s+(?=[A-Z(])/);
    for (var i = 0; i < sent.length; i += 2) out.push(sent.slice(i, i + 2).join(' '));
  });
  return out.map(function (p) { return '<p>' + p + '</p>'; }).join('');
}
function state() { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; } }
function allSubmitted(st) { return st && st.sid && st.sec && st.sec.S1 && st.sec.S1.submitted; }
function secDone(st, q) { var k = q.topic === 'A' ? 'S2' : 'S3'; return !!(st.sec && st.sec[k] && st.sec[k].submitted); }
var css = document.createElement('style');
css.textContent = '#resbar{position:fixed;left:0;right:0;bottom:0;background:#1f6feb;color:#fff;padding:12px 16px;z-index:20;text-align:center;font-size:16px}#resbar button{background:#fff;color:#1f6feb;border:0;border-radius:8px;padding:10px 16px;font-size:16px;font-weight:bold}#res{position:fixed;inset:0;background:#f4f6f8;z-index:30;overflow:auto;padding:0 0 60px}#res .rt{position:sticky;top:0;background:#fff;border-bottom:1px solid #d0d7de;padding:8px 12px;display:flex;gap:8px;align-items:center;z-index:5}#res .rt button{padding:6px 10px;min-height:38px;font-size:14px}#res .rb{max-width:760px;margin:0 auto;padding:10px 12px}#res .rc{background:#fff;border:1px solid #d0d7de;border-radius:10px;padding:12px;margin:12px 0;scroll-margin-top:58px}#res .bd{display:inline-block;font-size:12px;border-radius:10px;padding:2px 8px;margin-right:4px;background:#e8ebef}#res .b-bonus{background:#fff3cd}#res .v-ok{color:#1a7f37;font-weight:bold}#res .v-bad{color:#cf222e;font-weight:bold}#res .v-mid{color:#9a6700;font-weight:bold}#res .cr{min-height:30px}#res img{max-width:100%;border:1px solid #d0d7de;border-radius:6px;margin:6px 0}#res .ng{display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:6px;margin:8px 0}#res .ng button{min-height:40px;padding:0;border-radius:8px;border:2px solid transparent;color:#fff;font-size:14px}#res .g-ok{background:#1a7f37}#res .g-bad{background:#cf222e}#res .g-mid{background:#9a6700}#res .g-wait{background:#8c959f}#res .g-bon{background:#6e7781}#res .fx{background:#eef6ff;border-radius:10px;padding:2px 12px;margin:8px 0;line-height:1.5}#res table{border-collapse:collapse;width:100%}#res td,#res th{border-bottom:1px solid #e1e4e8;padding:6px;text-align:left;font-size:14px}';
css.textContent += '#res .fx p{margin:8px 0}#res .fx b{font-weight:600}' + '#res{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",Arial,sans-serif;-webkit-text-size-adjust:100%}#res .rc{border-radius:14px;border-color:#e3e6ea;box-shadow:0 1px 2px #0000000d}#res .rt{backdrop-filter:saturate(180%) blur(20px);background:#ffffffd9;border-bottom-color:#e3e6ea}#res img{border-radius:12px;border-color:#e3e6ea;display:block;width:100%;height:auto}#res .cr{margin:8px 0}#res .zoomhint{font-size:13px;color:#6b7280;margin:2px 0 0}#zv{position:fixed;inset:0;background:#000;z-index:99;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-x pan-y pinch-zoom}#zv img{width:220%;max-width:none;border:0;border-radius:0;margin:0}#zv .zbar{position:sticky;top:0;display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:#000000b3;color:#fff;font-size:15px;backdrop-filter:blur(10px)}#zv .zbar button{background:#ffffff26;color:#fff;border:0;border-radius:10px;padding:8px 14px;font-size:15px}#res .fb{background:#f2f7ff;border-radius:12px;padding:10px 12px;margin:8px 0;line-height:1.5}';
css.textContent += '#res .cstrip{display:flex;gap:10px;overflow-x:auto;-webkit-overflow-scrolling:touch;scroll-snap-type:x mandatory;padding:2px 2px 8px;margin:6px 0}#res .cstrip .cr{flex:0 0 auto;width:168px;scroll-snap-align:start;margin:0}#res .cstrip .cr img{width:168px;height:auto;margin:0;border-radius:10px;border:1px solid #e3e6ea}#res .cstrip::-webkit-scrollbar{height:0}';
css.textContent += '#res .myrec{margin:8px 0}#res .myrec audio{width:100%}#res .myrec .tr{background:#f6f8fa;border-radius:10px;padding:8px 10px;margin-top:6px;font-size:15px;line-height:1.5}';
css.textContent += '#res .fx .ans{background:#fff;border-left:3px solid #1f6feb;border-radius:8px;padding:8px 10px;margin:6px 0}';
document.head.appendChild(css);
var G = null, grading = 'pending', open = false, timer = null;
function mcqList() { return (window.__pt && window.__pt.mcqs) || []; }
function spoken() { return (window.SHORTQ || []).concat(window.LONGQ || []); }
function bm(id) { return BM[id] || { lv: '', st: 'E', crops: [], src: '', note: '', scope: 'core' }; }
function stLabel(s) { return { E: 'Explained in the book', L: 'Names only in the book', I: 'Partly inferred', N: 'Not (fully) in the book' }[s] || ''; }
function answeredW(st, q) {
  var t = st && st.typed && st.typed[q.id];
  if (t && String(t).trim().length > 0) return true;
  var a = st && st.audio && st.audio[q.id];
  if (a && Number(a.secs) > 0) return true;
  return false;
}
function compute(st) {
  var items = [];
  mcqList().forEach(function (q) {
    var ch = st.mcq && st.mcq[q.id], b = bm(q.id);
    items.push({ id: q.id, kind: 'mcq', q: q, b: b, score: ch === q.ci ? 1 : 0, max: 1, ans: ch, n: items.length + 1, att: ch != null });
  });
  spoken().forEach(function (q) {
    var b = bm(q.id), g = G && G.q && G.q[q.id];
    items.push({ id: q.id, kind: 'w', q: q, b: b, g: g, score: g ? g.score : null, max: g ? g.max : null, n: items.length + 1, att: answeredW(st, q) });
  });
  return items;
}
function summary(items) {
  function calc(filter) {
    var m = items.filter(function (i) { return i.kind === 'mcq' && filter(i); }), mc = m.filter(function (i) { return i.score; }).length;
    var w = items.filter(function (i) { return i.kind === 'w' && filter(i); }), done = w.filter(function (i) { return i.score != null; });
    var pcts = done.map(function (i) { return 100 * i.score / i.max; });
    var avg = pcts.length ? pcts.reduce(function (a, b) { return a + b; }, 0) / pcts.length : null;
    var minp = pcts.length ? Math.min.apply(null, pcts) : null;
    var mp = m.length ? 100 * mc / m.length : 0;
    return { mn: m.length, mc: mc, mp: mp, wn: w.length, wd: done.length, avg: avg, minp: minp, complete: done.length === w.length, pass: mp >= 75 && done.length === w.length && avg >= 70 && minp >= 40, mpass: mp >= 75, wpass: done.length === w.length && avg >= 70 && minp >= 40 };
  }
  return { all: calc(function () { return true; }), core: calc(function (i) { return i.b.scope !== 'bonus'; }) };
}
function sumHtml(s) {
  function row(t, x) { return '<tr><td><b>' + t + '</b></td><td>' + x.mc + ' / ' + x.mn + ' = ' + x.mp.toFixed(0) + '% (need 75%) ' + (x.mpass ? '<span class="v-ok">pass</span>' : '<span class="v-bad">below</span>') + '</td><td>' + (x.wd ? x.avg.toFixed(0) + '% avg, lowest ' + x.minp.toFixed(0) + '% (need 70% avg, none under 40%) ' + (x.complete ? (x.wpass ? '<span class="v-ok">pass</span>' : '<span class="v-bad">below</span>') : '<i>so far (' + x.wd + ' of ' + x.wn + ' graded)</i>') : '<i>being graded</i>') + '</td></tr>'; }
  var h = '<div class="rc"><h2>Summary</h2><table><tr><th></th><th>MCQ</th><th>Spoken</th></tr>' + row('Counting every question', s.all) + row('Without questions the book only lists or does not cover', s.core) + '</table>';
  if (G && G.status === 'graded') h += '<p><b>Overall (without those questions): ' + (s.core.pass ? '<span class="v-ok">PASS</span>' : '<span class="v-bad">NOT YET</span>') + '</b></p>' + (G.summary_note ? '<p>' + esc(G.summary_note) + '</p>' : '');
  else h += '<p class="muted">Spoken answers are being graded. This page updates by itself.</p>';
  return h + '<p class="muted">Questions marked "bonus" were built from names in a chart, a single line, or something the book does not say. They are shown, but kept out of the second row.</p></div>';
}
function cls(i) {
  if (i.score == null) return 'g-wait';
  if (i.b.scope === 'bonus') return 'g-bon';
  var p = i.score / i.max; return p >= 0.7 ? 'g-ok' : p >= 0.4 ? 'g-mid' : 'g-bad';
}
function card(i, st) {
  var q = i.q, b = i.b, h = '<div class="rc" id="rq-' + i.id + '"><div><span class="bd">Q' + (i.n || '') + '</span><span class="bd">' + (i.kind === 'mcq' ? 'MCQ' : 'Spoken') + '</span><span class="bd">' + esc(b.lv) + '</span><span class="bd ' + (b.scope === 'bonus' ? 'b-bonus' : '') + '">' + esc(stLabel(b.st)) + (b.scope === 'bonus' ? ', bonus' : '') + '</span></div><p><b>' + esc(q.q) + '</b></p>' + (q.img ? '<img loading="lazy" decoding="async" src="' + (window.BIMG && BIMG[String(q.img).replace(/^bc\/|\.jpg$/g, '')] || q.img) + '" alt="Figure">' : '');
  var fb = '<div class="fb">';
  if (i.kind === 'mcq') {
    q.o.forEach(function (o, j) { var c = j === q.ci ? 'v-ok' : (j === i.ans ? 'v-bad' : ''); h += '<div class="' + c + '">' + 'ABCD'[j] + '. ' + esc(o) + (j === q.ci ? '  (correct)' : '') + (j === i.ans ? '  (your answer)' : '') + '</div>'; });
    var cor = 'ABCD'[q.ci] + '. ' + q.o[q.ci];
    if (i.ans == null) fb += '<b>Your feedback.</b> You left this question blank. The book\'s answer is <b>' + esc(cor) + '</b>. ' + esc(q.why);
    else if (i.score) fb += '<b>Your feedback.</b> You chose <b>' + esc('ABCD'[i.ans] + '. ' + q.o[i.ans]) + '</b>. That is right. ' + esc(q.why) + ' Remember it as: ' + esc(cor) + '.';
    else {
      var g2 = G && G.q && G.q[i.id];
      fb += '<b>Your feedback.</b> You chose <b>' + esc('ABCD'[i.ans] + '. ' + q.o[i.ans]) + '</b>, which is not the answer here. The book\'s answer is <b>' + esc(cor) + '</b>. ' + esc(q.why);
      if (g2 && g2.tempting) fb += ' Your choice was the tempting one because ' + esc(g2.tempting);
    }
    fb += '</div>';
  } else {
    var g = i.g;
    if (!g) fb += '<b>Your feedback.</b> ' + (secDone(st, q) ? 'Grading is running. Your recording and typed answer are stored on your own device. This page updates by itself, and the score, your transcription and a playable recording appear here. It appears here as soon as the grading is done.' : 'Not submitted yet, so there is nothing to grade here. Finish this section and press Send, and the feedback appears on this page.') + '</div>';
    else {
      var p = g.score / g.max;
      fb += '<b>Your feedback.</b> You scored <span class="' + (p >= 0.7 ? 'v-ok' : p >= 0.4 ? 'v-mid' : 'v-bad') + '">' + g.score + ' / ' + g.max + ' (' + (100 * p).toFixed(0) + '%)</span>. ' + esc(g.verdict || '');
      if (g.answer) fb += '<br><b>What you said:</b> ' + esc(g.answer);
      if (g.flags && g.flags.length) fb += '<br><span class="v-mid">Unclear in the recording, not held against you: ' + esc(g.flags.join('; ')) + '</span>';
      if (g.hits && g.hits.length) fb += '<br><b>You covered:</b> ' + esc(g.hits.join('; '));
      if (g.missed && g.missed.length) fb += '<br><b>You missed:</b> ' + esc(g.missed.join('; '));
      if (g.note) fb += '<br>' + esc(g.note);
      if (g.audio) fb += '<br><audio controls preload="none" style="width:100%;margin-top:8px" src="' + esc(g.audio) + '"></audio>';
      fb += '</div>';
    }
  }
  var recHtml = '';
  if (i.kind === 'w') {
    var ga = (G && G.q && G.q[i.id] && G.q[i.id].audio) || '';
    recHtml = '<div class="myrec"><div class="loc" data-rec="' + i.id + '"></div>' + (ga ? '<audio controls preload="metadata" src="' + esc(ga) + '"></audio>' : '<p class="muted">Your recording appears here once the attempt store is live. It is not kept on this phone.</p>') + '</div>';
    var tr = G && G.q && G.q[i.id] && (G.q[i.id].transcript || G.q[i.id].answer);
    recHtml += '<div class="tr">' + (tr ? '<b>What you said:</b> ' + esc(tr) : '<span class="muted">Transcription appears here with the grading.</span>') + '</div>';
  }
  h += recHtml;
  h += fb;
  if (i.kind === 'w') {
  h += '<div class="myrec" data-rec="' + i.id + '"><span class="muted">Loading your recording...</span></div>';  }
  if (window.EXPL && window.EXPL[i.id]) h += '<div class="fx"><b>Answer and explanation</b>' + fxobj(window.EXPL[i.id]) + '</div>';
  h += '<p class="muted"><b>Book:</b> ' + esc(String(b.src || '').replace(/^Book\s+/i, '')) + '</p>';
  if (b.note) h += '<p class="muted">' + esc(String(b.note).replace(/\bp\d{3}[a-z]?\s*:\s*/gi, '').replace(/^[\s;,.\-]+/, '')) + '</p>';
  if (b.crops && b.crops.length) { h += '<div class="cstrip">'; b.crops.forEach(function (c) { h += '<div class="cr" data-crop="' + c + '"><span class="muted">Book page</span></div>'; }); h += '</div><p class="zoomhint">' + (b.crops.length > 1 ? 'Swipe the pages sideways. ' : '') + 'Tap a page to open it full screen, pinch or double tap to zoom.</p>'; }
  else h += '<p class="muted">Not found in the book.</p>';
  return h + '</div>';
}
function recWire() {
  // TEMPORARY BRIDGE: plays the copy kept on this phone until the database serves audio.
  var el = $('#res'); if (!el) return;
  var st = state(); if (!st) return;
  [].slice.call(el.querySelectorAll('.loc')).forEach(function (box) {
    idbGet(st.sid + '|' + box.dataset.rec).then(function (blob) {
      if (blob) box.innerHTML = '<audio controls preload="metadata" src="' + URL.createObjectURL(blob) + '"></audio>';
    });
  });
}
function draw() {
  var st = state(), el = $('#res'); if (!el || !st) return;
  var scrollY = el.scrollTop, items = compute(st), s = summary(items);
  function grid(list) { return '<div class="ng">' + list.map(function (i) { return '<button class="' + cls(i) + '" data-g="' + i.id + '">' + i.n + '</button>'; }).join('') + '</div>'; }
  var att = items.filter(function (i) { return i.att; }), no = items.filter(function (i) { return !i.att; });
  var head = '<div class="rc"><h2>Answered</h2><p class="muted">' + att.length + ' answered, ' + no.length + ' not answered. Numbers match the paper. Green good, amber partial, red low, grey waiting or bonus.</p>' + grid(att) + '</div>';
  if (no.length) head += '<div class="rc"><h2>Not answered</h2><p class="muted">' + no.length + ' left blank.</p>' + grid(no) + '</div>';
  el.innerHTML = '<div class="rt"><button id="rclose">← Back</button><b>Results</b></div><div class="rb">' + sumHtml(s) + head + att.map(function (i) { return card(i, st); }).join('') + (no.length ? '<div class="rc"><h2>Questions you did not answer</h2><p class="muted">Shown with the answer and the explanation, so you can learn them.</p></div>' + no.map(function (i) { return card(i, st); }).join('') : '') + '</div>';
  $('#rclose').onclick = close;
  el.querySelectorAll('[data-g]').forEach(function (b) { b.onclick = function () { var t = $('#rq-' + b.dataset.g); if (t) t.scrollIntoView(); }; });
  el.scrollTop = scrollY; cropWire(); recWire();
}
function rpost(o) { return fetch(RECEIVER, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(o), redirect: 'follow' }); }

var CC = {}, io = null, pre = [];
function zoom(src, cap) {
  var v = document.createElement('div'); v.id = 'zv';
  v.innerHTML = '<div class="zbar"><span>' + esc(cap || 'Book page') + '</span><button id="zclose">Done</button></div><img src="' + src + '" alt="Book page crop">';
  document.body.appendChild(v);
  v.querySelector('#zclose').onclick = function () { v.remove(); };
  var im = v.querySelector('img'), z = 2.2;
  im.style.width = (z * 100) + '%';
  im.ondblclick = function () { z = z > 1.5 ? 1 : 2.2; im.style.width = (z * 100) + '%'; };
  var sx = 0, sy = 0;
  v.addEventListener('touchstart', function (e) { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } }, { passive: true });
  v.addEventListener('touchend', function (e) {
    var t = e.changedTouches[0], dy = t.clientY - sy, dx = Math.abs(t.clientX - sx);
    if (dy > 110 && dx < 60 && v.scrollTop <= 2) v.remove();
  }, { passive: true });
}
function cropUri(name) { return 'bc-' + name + '.jpg'; }
function cropFill(el, name) {
  var uri = cropUri(name);
  el.innerHTML = '<img src="' + uri + '" loading="eager" decoding="async" alt="Book page crop">';
  var im = el.querySelector('img');
  im.onclick = function () { zoom(uri, 'Book page'); };
}
function preload(names) {
  names.forEach(function (n) { var u = cropUri(n); if (pre.indexOf(u) < 0) { pre.push(u); var i = new Image(); i.src = u; } });
}
function cropWire() {
  var el = $('#res'); if (!el) return;
  var all = [].slice.call(el.querySelectorAll('.cr'));
  all.forEach(function (c) { if (!c.querySelector('img')) cropFill(c, c.dataset.crop); });
}
function poll() {
  var st = state(); if (!st) return;
  rpost({ kind: 'fetch', sid: st.sid }).then(function (r) { return r.json(); }).then(function (j) {
    if (j && j.ok && j.grading && j.grading.q) { G = j.grading; if (open) draw(); updBar(); if (G.status === 'graded') { clearInterval(timer); timer = null; } }
  }).catch(function () {});
}
function openRes() { open = true; var el = document.createElement('div'); el.id = 'res'; document.body.appendChild(el); draw(); poll(); }
function close() { open = false; var el = $('#res'); if (el) el.remove(); }
function updBar() {
  var st = state(), b = $('#resbar');
  if (!allSubmitted(st)) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'resbar'; document.body.appendChild(b); }
  b.innerHTML = (G && G.status === 'graded' ? 'Your results are ready. ' : 'MCQs are marked. Spoken answers show here once submitted and graded. ') + '<button id="resbtn">View results</button>';
  $('#resbtn').onclick = function () { if (!open) openRes(); };
}
setInterval(function () { updBar(); if (!timer && allSubmitted(state()) && !(G && G.status === 'graded')) { poll(); timer = setInterval(poll, 2000); } }, 3000);
updBar();
})();
