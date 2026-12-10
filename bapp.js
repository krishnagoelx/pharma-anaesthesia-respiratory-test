(function () {
// TEMPORARY BRIDGE until the database storage path serves audio. Remove with the bridge commit.
var __DB = null;
function __idb() { return new Promise(function (res, rej) { if (__DB) return res(__DB); var r = indexedDB.open('pt_audio', 1); r.onupgradeneeded = function () { try { r.result.createObjectStore('rec'); } catch (e) {} }; r.onsuccess = function () { __DB = r.result; res(__DB); }; r.onerror = function () { rej(r.error); }; }); }
function idbPut(k, v) { return __idb().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction('rec', 'readwrite'); t.objectStore('rec').put(v, k); t.oncomplete = res; t.onerror = function () { rej(t.error); }; }); }).catch(function () {}); }
function idbGet(k) { return __idb().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction('rec', 'readonly'), q = t.objectStore('rec').get(k); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { rej(q.error); }; }); }).catch(function () { return null; }); }

var RECEIVER = 'https://script.google.com/macros/s/AKfycbyQYA1efSxQEuoLW81J7blYCU6RHRnlnGDs9UKIErHOnGSs-YLfQSJbhTV4JzRhyJYe/exec';
var LS = 'ptB_state_v1';
var MAX_REC = 240; // seconds per spoken answer
var P = [2,0,3,1,1,3,0,2,0,1,2,3,3,2,1,0];
var ORDER_SEED = 'preview';
function hash32(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function posFor(qid) { var h = hash32(String(ORDER_SEED) + '|' + String(qid)); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 7) % 4; }
function buildMcqs() {
  return window.MCQ.map(function (r, i) {
    var rest = r[5].slice(1), pos = posFor(r[0]);
    var arr = rest.slice(); arr.splice(pos, 0, r[5][0]);
    return { id: r[0], topic: r[1], level: r[2], q: r[4], o: arr, ci: pos, x: r[6], why: r[6], img: r[7] || '', pages: r[3] };
  });
}
var mcqs = buildMcqs();
var short = window.SHORTQ || [], long_ = window.LONGQ || [];
function written(topic) {
  return short.filter(function (q) { return q.topic === topic; }).concat(long_.filter(function (q) { return q.topic === topic; }));
}
function syncOrder() { var s0 = st || load(); var seed = (s0 && s0.sid) || 'preview'; if (seed !== ORDER_SEED) { ORDER_SEED = seed; mcqs = buildMcqs(); } }
var SECTIONS = [
  { id: 'S1', title: 'Section 1: MCQs (Anaesthesia and Respiratory)', mins: 60, kind: 'mcq', desc: mcqs.length + ' multiple choice questions, marked automatically.' },
  { id: 'S2', title: 'Section 2: Anaesthesia, spoken answers', mins: 60, kind: 'w', topic: 'A', desc: 'Speak each answer aloud (about 2 to 4 minutes each). Typed backup is optional.' },
  { id: 'S3', title: 'Section 3: Respiratory, spoken answers', mins: 60, kind: 'w', topic: 'R', desc: 'Speak each answer aloud (about 2 to 4 minutes each). Typed backup is optional.' }
];
SECTIONS.forEach(function (s) { if (s.kind === 'w') s.qs = written(s.topic); });

// ---------- state ----------
var st = null, view = 'home', cur = null, tick = null;
var blobs = {}; // qid -> {blob, mime, ext, n}
var rec = null; // active recorder {qid, mr, chunks, stream, t0, timer}
function load() { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; } }
function save() { try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) {} }
function newSid() {
  var a = new Uint8Array(6); (window.crypto || window.msCrypto).getRandomValues(a);
  var h = ''; for (var i = 0; i < a.length; i++) h += ('0' + a[i].toString(16)).slice(-2);
  var d = new Date(); var pad = function (n) { return ('0' + n).slice(-2); };
  return 'TB-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '-' + h;
}
function freshState(name) {
  return { sid: newSid(), name: name || '', created: Date.now(), sec: {}, mcq: {}, typed: {}, audio: {}, log: [] };
}

// ---------- helpers ----------
function $(s, r) { return (r || document).querySelector(s); }
function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function fmt(s) { s = Math.max(0, Math.floor(s)); var m = Math.floor(s / 60); return m + ':' + ('0' + (s % 60)).slice(-2); }
function toB64(blob) {
  return new Promise(function (res, rej) {
    var fr = new FileReader();
    fr.onload = function () { var s = String(fr.result); res(s.slice(s.indexOf(',') + 1)); };
    fr.onerror = rej; fr.readAsDataURL(blob);
  });
}
function post(obj) {
  return fetch(RECEIVER, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(obj), redirect: 'follow' })
    .then(function (r) { return r.json(); })
    .then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || 'not ok'); return j; });
}
function postRetry(obj, tries) {
  tries = tries || 3;
  return post(obj).catch(function (e) {
    if (tries <= 1) throw e;
    return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return postRetry(obj, tries - 1); });
  });
}
function tfmt(s) { var n = s < 0; s = Math.floor(Math.abs(s)); return (n ? '-' : '') + Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
function totLeft() { return st.gstart ? 3600 - (Date.now() - st.gstart) / 1000 : 3600; }
function secLeft(s) {
  return totLeft();
}

// ---------- marking ----------
function norm(t) {
  var s = ' ' + String(t || '').toLowerCase() + ' ';
  // British to American spelling, so a correctly said answer is never scored as missing
  s = s.replace(/anaesthe/g, 'anesthe').replace(/aemia/g, 'emia').replace(/haem/g, 'hem')
       .replace(/oedema/g, 'edema').replace(/depolaris/g, 'depolariz').replace(/neutralis/g, 'neutraliz')
       .replace(/paralys/g, 'paralyz').replace(/ischaem/g, 'ischem').replace(/oesophag/g, 'esophag')
       .replace(/intra arterial/g, 'intraarterial').replace(/intra venous/g, 'intravenous')
       .replace(/sulph/g, 'sulf').replace(/oesoph/g, 'esoph').replace(/oestr/g, 'estr');
  // synonyms the book and the recogniser disagree on
  s = s.replace(/thiopentone/g, 'thiopental').replace(/suxamethonium/g, 'succinylcholine')
       .replace(/lignocaine/g, 'lidocaine').replace(/adrenaline/g, 'epinephrine')
       .replace(/noradrenaline/g, 'norepinephrine').replace(/post dural puncture headache/g, 'pdph')
       .replace(/salbutamol/g, 'albuterol');
  // spoken numbers as digits
  var w = {zero:'0', one:'1', two:'2', three:'3', four:'4', five:'5', six:'6', seven:'7', eight:'8', nine:'9', ten:'10', half:'0.5'};
  s = s.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten)\s+point\s+(zero|one|two|three|four|five|six|seven|eight|nine)\b/g, function (m, a, b) { return w[a] + '.' + w[b]; });
  s = s.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten)\b/g, function (m, a) { return w[a]; });
  s = s.replace(/percent|per cent/g, '%');
  // hyphens and slashes inside terms
  s = s.replace(/\b([a-z])\s*-\s*([a-z0-9])/g, '$1$2').replace(/\s*\/\s*/g, '/');
  s = s.replace(/[^a-z0-9.+%\/ ]+/g, ' ').replace(/\s+/g, ' ');
  return ' ' + s.trim() + ' ';
}
function markTyped(q, text) {
  var t = norm(text), hit = 0, rows = [];
  q.keys.forEach(function (k) {
    var found = {};
    k.a.forEach(function (w) { if (t.indexOf(norm(w).trim()) > -1) found[w] = 1; });
    var n = Object.keys(found).length, need = k.n || 1;
    var ok = n >= need; if (ok) hit++;
    rows.push({ l: k.l, ok: ok });
  });
  return { hit: hit, need: q.need, total: q.keys.length, rows: rows, pct: Math.min(1, hit / q.need) };
}

// ---------- recording ----------
function pickMime() {
  if (!window.MediaRecorder) return null;
  var c = [['audio/webm;codecs=opus', 'webm'], ['audio/webm', 'webm'], ['audio/mp4;codecs=mp4a.40.2', 'm4a'], ['audio/mp4', 'm4a'], ['audio/aac', 'aac'], ['audio/ogg;codecs=opus', 'ogg']];
  for (var i = 0; i < c.length; i++) { try { if (MediaRecorder.isTypeSupported(c[i][0])) return { mime: c[i][0], ext: c[i][1] }; } catch (e) {} }
  return { mime: '', ext: 'webm' };
}
function micProblem() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'This browser cannot record audio here. Open the link in Safari (iPhone) or Chrome (Android) and use https. You can type your answer instead.';
  if (!window.MediaRecorder) return 'This browser has no audio recording support (needs iPhone iOS 14.3 or newer, or a current Chrome). You can type your answer instead.';
  return '';
}
function setStatus(qid, html) { var e = $('#st-' + qid); if (e) e.innerHTML = html; }
function startRec(s, q) {
  var pr = micProblem(); if (pr) { setStatus(q.id, '<span class="bad-t">' + esc(pr) + '</span>'); return; }
  if (rec) { setStatus(q.id, '<span class="bad-t">Stop the other recording first.</span>'); return; }
  navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }).then(function (stream) {
    var pm = pickMime(), opt = { audioBitsPerSecond: 32000 };
    if (pm.mime) opt.mimeType = pm.mime;
    var mr; try { mr = new MediaRecorder(stream, opt); } catch (e) { mr = new MediaRecorder(stream); }
    var chunks = [];
    mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = function () {
      var stopAt = new Date().toISOString();
      stream.getTracks().forEach(function (t) { t.stop(); });
      clearInterval(rec.timer);
      var secs = Math.round(recElapsed());
      var type = (mr.mimeType || pm.mime || 'audio/webm').split(';')[0];
      var ext = /mp4|m4a|aac/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : /wav/.test(type) ? 'wav' : 'webm';
      var blob = new Blob(chunks, { type: type });
      if (!blob.size) { rec = null; renderRecBox(s, q); setStatus(q.id, '<span class="bad-t">Nothing was recorded. Check the microphone and try again.</span>'); return; }
      var a = st.audio[q.id] || { n: 0 }; a.n = (a.n || 0) + 1; a.secs = secs; a.mime = type; a.up = false; a.size = blob.size;
      st.audio[q.id] = a; save();
      var name = a.n === 1 ? q.id : q.id + '_r' + a.n;
      blobs[q.id] = { blob: blob, type: type, ext: ext, name: name, stopAt: stopAt };
      idbPut(st.sid + '|' + q.id, blob); // TEMPORARY BRIDGE
      audioCheck(blob).then(function (c) {
        if (!c) return;
        if (c.rms < 60) setStatus(q.id, '<span class="bad-t">That recording is almost silent (level ' + c.rms + '). Check the microphone is not covered, then record again.</span>');
        else if (c.rms > 2500 && c.peak > 0.98) setStatus(q.id, '<span class="bad-t">That recording is too loud and clipped at the top (level ' + c.rms + '). Hold the phone further away and record again.</span>');
        else setStatus(q.id, '<span class="ok-t">Recording sounds good (level ' + c.rms + '). Play it back, then tap Send this answer.</span>');
      });
      rec = null; renderRecBox(s, q);
    };
    rec = { qid: q.id, mr: mr, t0: Date.now(), acc: 0, seg: Date.now(), paused: false };
    mr.start(1000);
    rec.timer = setInterval(function () {
      var e = $('#rt-' + q.id); var sec = recElapsed();
      if (e) e.textContent = fmt(sec);
      if (sec >= MAX_REC) stopRec();
    }, 500);
    renderRecBox(s, q);
  }).catch(function (e) {
    var m = (e && e.name === 'NotAllowedError') ? 'Microphone is blocked. Tap Allow when the browser asks, or enable the microphone for this site in the browser settings, then try again.' :
      (e && e.name === 'NotFoundError') ? 'No microphone found on this device.' : 'Could not start the microphone: ' + (e && e.name || e);
    setStatus(q.id, '<span class="bad-t">' + esc(m) + '</span>');
  });
}
function audioCheck(blob) {
  return new Promise(function (res) {
    try {
      var fr = new FileReader();
      fr.onload = function () {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return res(null);
        var ctx = new AC();
        ctx.decodeAudioData(fr.result, function (buf) {
          var d = buf.getChannelData(0), sum = 0, peak = 0;
          for (var i = 0; i < d.length; i++) { var v = d[i]; sum += v * v; if (Math.abs(v) > peak) peak = Math.abs(v); }
          var rms = Math.sqrt(sum / Math.max(1, d.length)) * 32768;
          try { ctx.close(); } catch (e) {}
          res({ rms: Math.round(rms), peak: Number(peak.toFixed(3)) });
        }, function () { try { ctx.close(); } catch (e) {} res(null); });
      };
      fr.onerror = function () { res(null); };
      fr.readAsArrayBuffer(blob);
    } catch (e) { res(null); }
  });
}
function recElapsed() { return rec ? rec.acc + (rec.paused ? 0 : (Date.now() - rec.seg) / 1000) : 0; }
function pauseRec(s, q) { if (rec && rec.mr.state === 'recording') { rec.mr.pause(); rec.acc += (Date.now() - rec.seg) / 1000; rec.paused = true; renderRecBox(s, q); } }
function resumeRec(s, q) { if (rec && rec.mr.state === 'paused') { rec.mr.resume(); rec.seg = Date.now(); rec.paused = false; renderRecBox(s, q); } }
function stopRec() { if (rec && rec.mr.state !== 'inactive') rec.mr.stop(); }
function uploadAudio(qid) {
  var b = blobs[qid]; if (!b) return Promise.resolve();
  setStatus(qid, 'Sending your recording...');
  return toB64(b.blob).then(function (d) {
    return postRetry({ sid: st.sid, qid: b.name, kind: 'audio', mime: b.type, ext: b.ext, data: d, name: st.name });
  }).then(function () {
    st.audio[qid].up = true; save(); setStatus(qid, '<span class="ok-t">Recording sent (' + fmt(st.audio[qid].secs) + ').</span>');
    renderRecBtns(qid);
  }).catch(function () {
    setStatus(qid, '<span class="bad-t">Not sent yet. Check your internet, then tap Send again.</span> <button class="sec" data-act="resend" data-q="' + qid + '">Send again</button>');
  });
}
function renderRecBtns() {}
function renderRecBox(s, q) {
  var box = $('#rb-' + q.id); if (!box) return;
  var a = st.audio[q.id], recording = rec && rec.qid === q.id, h = '';
  if (recording) {
    h = '<div class="rec">' + (rec.paused ? '<b>Paused</b> ' : '<span class="dot"></span> Recording ') + '<b id="rt-' + q.id + '">' + fmt(recElapsed()) + '</b> ' + (rec.paused ? '<button data-act="resume" data-q="' + q.id + '">Resume</button>' : '<button class="sec" data-act="pause" data-q="' + q.id + '">Pause</button>') + ' <button class="red" data-act="stop">Finish recording</button></div>';
  } else {
    h = '<div class="rec"><button data-act="rec" data-q="' + q.id + '">' + (a ? 'Re-record' : 'Start recording') + '</button></div>';
    if (blobs[q.id] && !(a && a.up)) h += '<div class="rec"><button class="green" data-act="send" data-q="' + q.id + '">Send this answer</button></div><div class="muted">Play it back below. Tap Send to submit this recording, or Re-record.</div>';
    if (blobs[q.id]) h += '<audio controls src="' + URL.createObjectURL(blobs[q.id].blob) + '"></audio>';
  }
  h += '<div id="st-' + q.id + '" class="muted">' + (a && a.up ? '<span class="ok-t">Recording sent (' + fmt(a.secs) + ').</span>' : '') + '</div>';
  box.innerHTML = h;
}

// ---------- views ----------
function render() { syncOrder();
  clearInterval(tick);
  var app = $('#app');
  if (view === 'home') return renderHome(app);
  if (view === 'hub') return renderHub(app);
  if (view === 'sec') return renderSection(app);
  if (view === 'done') return renderDone(app);
}
function renderHome(app) {
  var old = load();
  var h = '<h1>Pharmacology Test B</h1><div class="muted">Anaesthesia (book pp. 206-220) and Respiratory system (pp. 278-290)</div>';
  h += '<div class="card"><h2>Before you start</h2><ul><li>One test in one sitting. The 60 minute countdown starts only when you press Start test, and runs across all three parts. If it passes zero it keeps counting in red (negative time) and nothing is stopped.</li><li>When you finish all three parts, press Submit entire test on the parts page.</li><li>Section 1 is MCQs. Sections 2 and 3 are answered by speaking. Tap Start recording and speak. You can Pause and Resume. Tap Finish recording, listen if you like, then tap Send this answer.</li><li>Use a quiet room and allow the microphone when asked. Typing is a backup.</li><li>Nothing here is shared with anyone else. Your attempt has its own private code.</li></ul></div>';
  h += '<div class="card"><label>Your name<br><input type="text" id="nm" placeholder="Name" autocomplete="off"></label><p><button id="begin">Begin a new attempt</button></p></div>';
  if (old && old.sid) h += '<div class="card"><div class="muted">An earlier attempt on this device: ' + esc(old.name || 'no name') + ', started ' + new Date(old.created).toLocaleString() + '.</div><p><button class="sec" id="resume">Continue that attempt</button></p></div>';
  app.innerHTML = h;
  $('#begin').onclick = function () { st = freshState(($('#nm').value || '').trim()); save(); view = 'hub'; render(); };
  var r = $('#resume'); if (r) r.onclick = function () { st = old; view = 'hub'; render(); };
}
function secStatus(s) {
  var r = st.sec[s.id];
  if (!r || !r.start) return 'Not started';
  if (r.submitted) return 'Submitted';
  return 'In progress, ' + fmt(secLeft(s)) + ' left';
}
function renderHub(app) {
  var h = '<h1>Pharmacology Test B</h1><div class="muted">Attempt code <b>' + esc(st.sid) + '</b>' + (st.name ? ' for ' + esc(st.name) : '') + '</div>';
  var pr = micProblem();
  h += '<div class="card"><h2>Microphone check</h2><div class="muted">' + (pr ? esc(pr) : 'Tap to test that your microphone works before the spoken parts.') + '</div>' + (pr ? '' : '<p><button class="sec" id="mic">Test microphone</button> <span id="micres" class="muted"></span></p>') + '</div>';
  if (!st.gstart) h += '<div class="card"><h2>Ready?</h2><div class="muted">60 minutes total: ' + mcqs.length + ' MCQs and ' + (SECTIONS[1].qs.length + SECTIONS[2].qs.length) + ' spoken answers. Do the mic check first.</div><p><button class="green" id="gstart">Start test</button></p></div>';
  else { var tl = totLeft(); h += '<div class="card"><b class="timer' + (tl < 300 ? ' low' : '') + '">Time left: ' + tfmt(tl) + '</b></div>'; }
  SECTIONS.forEach(function (s) {
    var r = st.sec[s.id] || {}; r = { submitted: r.submitted, start: st.gstart };
    h += '<div class="card"><h2>' + s.title + '</h2><div class="muted">' + s.desc + ' Time: ' + s.mins + ' minutes. ' + (s.kind === 'w' ? s.qs.length + ' questions.' : '') + '</div><p><b>' + secStatus(s) + '</b></p>';
    if (!st.gstart) h += ''; else if (r.submitted) h += '<button class="sec" data-open="' + s.id + '">View</button>';
    else if (r.start) h += '<button data-open="' + s.id + '">Continue</button>';
    else h += '<div class="muted">Opens when you press Start test.</div>';
    h += '</div>';
  });
  if (st.gstart && SECTIONS.some(function (x) { return !(st.sec[x.id] || {}).submitted; })) h += '<div class="card"><button class="green" id="suball">Submit entire test</button> <div id="subst" class="muted"></div></div>';
  h += '<div class="muted">New attempt on a shared device? <a href="#" id="reset">Start over</a></div>';
  app.innerHTML = h;
  var m = $('#mic'); if (m) m.onclick = micTest;
  var gs = $('#gstart'); if (gs) gs.onclick = function () {
    if (!confirm('Start the test? The 60 minute countdown starts now and cannot be paused.')) return;
    st.gstart = Date.now(); SECTIONS.forEach(function (x) { st.sec[x.id] = { start: st.gstart }; }); save(); renderHub(app); };
  var sa = $('#suball'); if (sa) sa.onclick = function () {
    if (!confirm('Submit the entire test? You cannot change answers afterwards.')) return;
    sa.disabled = true; var chain = Promise.resolve();
    SECTIONS.forEach(function (x) { chain = chain.then(function () { return (st.sec[x.id] || {}).submitted ? 0 : submitSection(x, 'quiet'); }); });
    chain.then(function () { var all = SECTIONS.every(function (x) { return (st.sec[x.id] || {}).submitted; }); if (all) alert('Whole test submitted and received.'); else { sa.disabled = false; var e = $('#subst'); if (e) e.innerHTML = '<span class="bad-t">Some parts did not send. Check your internet and tap Submit entire test again.</span>'; } view = 'hub'; render(); }); };
  app.querySelectorAll('[data-start]').forEach(function (b) { b.onclick = function () {
    var s = SECTIONS.filter(function (x) { return x.id === b.dataset.start; })[0];
    if (!confirm('Start ' + s.title + '? The ' + s.mins + ' minute timer starts now.')) return;
    st.sec[s.id] = { start: Date.now() }; save(); cur = s; view = 'sec'; render(); }; });
  app.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () {
    cur = SECTIONS.filter(function (x) { return x.id === b.dataset.open; })[0]; view = 'sec'; render(); }; });
  $('#reset').onclick = function (e) { e.preventDefault(); if (confirm('Leave this attempt and start a new one?')) { localStorage.removeItem(LS); st = null; view = 'home'; render(); } };
  tick = setInterval(function () { if (view === 'hub') renderHub(app); }, 30000);
}
function micTest() {
  var o = $('#micres'); o.textContent = 'Asking for the microphone...';
  navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) { s.getTracks().forEach(function (t) { t.stop(); }); var pm = pickMime(); o.innerHTML = '<span class="ok-t">Microphone works.</span> Format: ' + esc(pm ? (pm.mime || 'default') : 'n/a'); })
    .catch(function (e) { o.innerHTML = '<span class="bad-t">Blocked or missing (' + esc(e && e.name || e) + '). Allow the microphone in the browser settings for this site.</span>'; });
}
function topBar(s) {
  return '<div class="top"><button class="sec" id="backtop">&larr; Sections</button><span class="timer" id="tm"></span><button class="sec" id="prog">Questions</button></div><div id="navp" class="navp" hidden></div><div class="qnav"><button id="qprev" aria-label="Previous question">&uarr;</button><button id="qnext" aria-label="Next question">&darr;</button></div>';
}
function qList(s) { return s.kind === 'mcq' ? mcqs : s.qs; }
function qState(s, q) {
  if (s.kind === 'mcq') return st.mcq[q.id] != null ? 'done' : 'todo';
  var a = st.audio[q.id];
  if (a && a.up) return 'done';
  if (blobs[q.id] || (st.typed[q.id] || '').trim().length > 10) return 'part';
  return 'todo';
}
function curIndex(s) {
  var l = qList(s);
  for (var i = 0; i < l.length; i++) { var e = document.getElementById('c-' + l[i].id); if (e && e.getBoundingClientRect().bottom > 90) return i; }
  return l.length - 1;
}
function renderNav(s) {
  var p = $('#navp'); if (!p || p.hidden) return;
  var l = qList(s), cur = curIndex(s), n = 0, h = '';
  l.forEach(function (q, i) { var t = qState(s, q); if (t === 'done') n++; h += '<button class="qt ' + t + (i === cur ? ' cur' : '') + '" data-go="' + q.id + '">' + (i + 1) + '</button>'; });
  p.innerHTML = '<div class="navh"><b>' + n + ' of ' + l.length + ' ' + (s.kind === 'mcq' ? 'answered' : 'sent') + '</b><button class="sec" id="navx">Close</button></div><div class="navl"><span class="qt done">&nbsp;</span> ' + (s.kind === 'mcq' ? 'answered' : 'sent') + ' <span class="qt part">&nbsp;</span> ' + (s.kind === 'mcq' ? '' : 'recorded or typed, not sent ') + '<span class="qt todo">&nbsp;</span> not yet <span class="qt cur">&nbsp;</span> where you are</div><div class="navg">' + h + '</div>';
  $('#navx').onclick = function () { p.hidden = true; };
  p.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () {
    var e = document.getElementById('c-' + b.dataset.go); p.hidden = true; if (e) e.scrollIntoView({ block: 'start' }); }; });
}
function updTimer(s) {
  var e = $('#tm'); if (!e) return;
  var left = secLeft(s); e.textContent = tfmt(left); e.className = 'timer' + (left < 300 ? ' low' : '');
  
}
function renderSection(app) {
  var s = cur, r = st.sec[s.id] || {}, locked = !!r.submitted;
  var h = topBar(s) + '<h1>' + s.title + '</h1>';
  if (s.kind === 'mcq') h += mcqHtml(s, locked); else h += writtenHtml(s, locked);
  if (!locked) h += '<div class="muted">Submit everything together from the parts page.</div>';
  h += '<p><button class="sec" id="back">Back to sections</button></p>';
  app.innerHTML = h;
  $('#back').onclick = function () { view = 'hub'; render(); };
  var bt = $('#backtop'); if (bt) bt.onclick = function () { view = 'hub'; render(); };
  var pb = $('#prog'); if (pb) pb.onclick = function () { var p = $('#navp'); p.hidden = !p.hidden; renderNav(s); };
  var qp = $('#qprev'), qn = $('#qnext');
  function cardTops() {
    return [].slice.call(document.querySelectorAll('#app .card')).map(function (c) { return c.getBoundingClientRect().top + window.pageYOffset; });
  }
  function jumpCard(dir) {
    var tops = cardTops();
    if (!tops.length) return;
    var y = window.pageYOffset + 84, best = -1;
    for (var i = 0; i < tops.length; i++) {
      if (dir > 0) { if (tops[i] > y + 8) { best = i; break; } }
      else { if (tops[i] < y - 8) { best = i; } }
    }
    if (best < 0) best = dir > 0 ? tops.length - 1 : 0;
    var el = document.querySelectorAll('#app .card')[best];
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (qp) qp.onclick = function () { jumpCard(-1); };
  if (qn) qn.onclick = function () { jumpCard(1); };

  if (s.kind === 'mcq') wireMcq(s, locked); else wireWritten(s, locked);
  updTimer(s); if (!locked) tick = setInterval(function () { updTimer(s); progress(s); }, 1000);
  progress(s);
}
function progress(s) {
  var e = $('#prog'); if (!e) return;
  var l = qList(s), n = 0; l.forEach(function (q) { if (qState(s, q) === 'done') n++; });
  var txt = '\u2630 ' + n + '/' + l.length;
  if (e.textContent !== txt) {
    e.textContent = txt;
    e.classList.add('bump');
    setTimeout(function () { e.classList.remove('bump'); }, 320);
  }
  renderNav(s);
}
function mcqHtml(s, locked) {
  var h = '';
  mcqs.forEach(function (q, i) {
    h += '<div class="card" id="c-' + q.id + '"><p><b>' + esc(q.q) + '</b></p>';
    if (q.img) h += '<img class="qimg" src="' + (window.BIMG && BIMG[String(q.img).replace(/^bc\/|\.jpg$/g, '')] || q.img) + '" alt="Diagram for the question">';
    q.o.forEach(function (o, j) {
      var sel = st.mcq[q.id] === j, cls = 'opt' + (sel ? ' sel' : '');
      if (locked) { if (j === q.ci) cls = 'opt ok'; else if (sel) cls = 'opt bad'; }
      h += '<label class="' + cls + '"><input type="radio" name="' + q.id + '" value="' + j + '"' + (sel ? ' checked' : '') + (locked ? ' disabled' : '') + '><span>' + 'ABCD'[j] + '. ' + esc(o) + '</span></label>';
    });
    if (locked) h += '<div class="muted"><b>' + (st.mcq[q.id] === q.ci ? '<span class="ok-t">Correct.</span>' : '<span class="bad-t">' + (st.mcq[q.id] == null ? 'Not answered.' : 'Wrong.') + '</span>') + '</b> ' + esc(q.x) + ' <i>(book p. ' + q.pages.join(', ') + ')</i></div>';
    h += '</div>';
  });
  return h;
}
function wireMcq(s, locked) {
  if (locked) return;
  document.querySelectorAll('.opt input').forEach(function (inp) {
    inp.onchange = function () {
      st.mcq[inp.name] = +inp.value; save(); progress(s);
      var card = inp.closest('.card'); card.querySelectorAll('.opt').forEach(function (l) { l.classList.remove('sel'); });
      inp.closest('.opt').classList.add('sel');
    };
  });
}
function writtenHtml(s, locked) {
  var h = '<div class="warn">Speak your answer in full, like in an exam: name the drugs, mechanisms, uses, adverse effects and contraindications. Max ' + (MAX_REC / 60) + ' minutes per recording; you can record again, the last recording counts.</div>';
  s.qs.forEach(function (q, i) {
    h += '<div class="card" id="c-' + q.id + '"><p><b>' + esc(q.q) + '</b></p>';
    (q.imgs || []).forEach(function (src) { h += '<img class="qimg" src="' + src + '" alt="Diagram for the question">'; });
    if (q.tip) h += '<div class="muted">' + esc(q.tip) + '</div>';
    if (locked) {
      var a = st.audio[q.id]; h += '<div class="muted">' + (a && a.up ? '<span class="ok-t">Recording sent (' + fmt(a.secs) + ').</span>' : 'No recording sent.') + '</div>';
      var t = st.typed[q.id]; if (t) { var m = markTyped(q, t); h += '<p class="muted">Typed answer: ' + esc(t) + '</p><div class="muted">Keyword check on the typed text: ' + m.hit + ' of ' + m.need + ' needed points.</div>'; }
      h += '<details><summary>Marking points</summary><ul class="keys">' + q.keys.map(function (k) { return '<li>' + esc(k.l) + '</li>'; }).join('') + '</ul></details>';
    } else {
      h += '<div id="rb-' + q.id + '"></div><details><summary class="muted">Typed backup (optional)</summary><textarea data-t="' + q.id + '" placeholder="Type your answer here if you cannot record">' + esc(st.typed[q.id] || '') + '</textarea></details>';
    }
    h += '</div>';
  });
  return h;
}
function wireWritten(s, locked) {
  if (locked) return;
  s.qs.forEach(function (q) { renderRecBox(s, q); });
  document.querySelectorAll('textarea[data-t]').forEach(function (t) { t.oninput = function () { st.typed[t.dataset.t] = t.value; save(); progress(s); }; });
  $('#app').onclick = function (e) {
    var b = e.target.closest('button[data-act]'); if (!b) return;
    var act = b.dataset.act, q = s.qs.filter(function (x) { return x.id === b.dataset.q; })[0];
    if (act === 'rec') startRec(s, q);
    else if (act === 'stop') stopRec();
    else if (act === 'pause') pauseRec(s, q);
    else if (act === 'resume') resumeRec(s, q);
    else if (act === 'send') uploadAudio(q.id);
    else if (act === 'resend') uploadAudio(b.dataset.q);
  };
}
function buildResults(s) {
  var out = { sid: st.sid, name: st.name, section: s.id, submitted_at: new Date().toISOString(), started_at: new Date((st.sec[s.id] || {}).start || 0).toISOString(), ua: navigator.userAgent };
  if (s.kind === 'mcq') {
    var score = 0, rows = {};
    mcqs.forEach(function (q) {
      var sel = st.mcq[q.id], ok = sel === q.ci; if (ok) score++;
      rows[q.id] = { chosen: sel == null ? null : 'ABCD'[sel] + '. ' + q.o[sel], correct: 'ABCD'[q.ci] + '. ' + q.o[q.ci], ok: ok };
    });
    out.score = score; out.total = mcqs.length; out.pct = Math.round(100 * score / mcqs.length); out.answers = rows;
  } else {
    out.answers = {};
    s.qs.forEach(function (q) {
      var a = st.audio[q.id], t = st.typed[q.id] || '';
      out.answers[q.id] = { audio_files: a ? a.n : 0, audio_last_file: a ? (a.n === 1 ? q.id : q.id + '_r' + a.n) : null, audio_secs: a ? a.secs : 0, audio_sent: !!(a && a.up), mime: a ? a.mime : null, typed: t, typed_check: t ? markTyped(q, t) : null };
    });
  }
  return out;
}
function submitSection(s, auto) {
  var st_ = $('#subst'); if (st_) st_.textContent = 'Sending...';
  if (rec) stopRec();
  var quiet = auto === 'quiet';
  return (function () {
  var pend = Object.keys(st.audio).filter(function (k) { return !st.audio[k].up && blobs[k]; });
  return Promise.all(pend.map(uploadAudio)).then(function () {
    var res = buildResults(s);
    return postRetry({ sid: st.sid, qid: 'results-' + s.id, kind: 'answer', payload: res, name: st.name }).then(function () { return res; });
  }).then(function (res) {
    st.sec[s.id].submitted = true; st.sec[s.id].end = Date.now(); save();
    var left = s.kind === 'w' ? s.qs.filter(function (q) { return !(st.audio[q.id] && st.audio[q.id].up); }).length : 0;
    var msg = s.id + ' submitted and received.' + (res.score != null ? ' Score: ' + res.score + '/' + res.total + ' (' + res.pct + '%).' : '') + (left ? ' ' + left + ' question(s) had no recording.' : '');
    if (!quiet) { alert(msg); view = 'sec'; cur = s; render(); window.scrollTo(0, 0); }
  }).catch(function () {
    var e = $('#subst'); if (e) e.innerHTML = '<span class="bad-t">Could not send. Check your internet and tap Submit again. Your answers are still on this page.</span>';
    if (auto && !quiet) alert('Could not send. Check your internet and tap Submit.');
  });
  })();
}

window.addEventListener('beforeunload', function (e) { if (rec) { e.preventDefault(); e.returnValue = ''; } });
render();
window.__pt = { mcqs: mcqs, SECTIONS: SECTIONS };
})();

document.addEventListener('click', function (e) {
  var t = e.target;
  if (t && t.tagName === 'IMG' && (t.className === 'qimg' || (t.alt || '').indexOf('Figure') === 0)) {
    var o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:99999;overflow:auto;-webkit-overflow-scrolling:touch';
    o.innerHTML = '<div style="color:#fff;font:600 15px -apple-system,system-ui;padding:12px">Tap to close. Pinch or scroll to look closer.</div><img src="' + t.src + '" style="width:900px;max-width:none;display:block;background:#fff">';
    o.onclick = function () { o.remove(); };
    document.body.appendChild(o);
  }
});
