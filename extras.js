/* =========================================================================
   extras.js: advanced features added on top of app.js (app.js stays almost untouched)
   1 Class-code / QR attendance      2 Trend forecast to semester end
   3 Goal setting                    4 Attendance assistant (rule-based)
   5 Leave requests with approval    6 Sudden-drop detection
   7 Printable shortage notice       8 Activity (audit) log
   9 Installable app + offline shell (PWA)
   Loaded after app.js and lpu.js. It reads the app's globals (db, user, tab, stats ...).
   ========================================================================= */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var today = function () { return new Date().toISOString().slice(0, 10); };   // same day format the app uses
  var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  var E = function (s) { return esc(String(s == null ? '' : s)); };

  /* ---------- small store: server path /abp/x when connected, this device otherwise ---------- */
  var LKEY = 'abp_hn_ext';
  var X = {
    leaves: [], chat: [], live: null,
    loc: function () { try { return JSON.parse(localStorage.getItem(LKEY)) || {}; } catch (e) { return {}; } },
    saveLoc: function (o) { try { localStorage.setItem(LKEY, JSON.stringify(o)); } catch (e) { } },
    online: function () { return !!BASE && net.ready; },
    get: async function (p) {
      if (X.online()) { try { return await rq('GET', '/x' + p); } catch (e) { } }
      var o = X.loc(); return o[p] === undefined ? null : o[p];
    },
    put: async function (p, v) {
      var o = X.loc(); if (v === null) delete o[p]; else o[p] = v;
      if (p.indexOf('/audit/') === 0) { var k = Object.keys(o).filter(function (a) { return a.indexOf('/audit/') === 0; }).sort(); k.slice(0, Math.max(0, k.length - 200)).forEach(function (a) { delete o[a]; }); }
      X.saveLoc(o);
      if (X.online()) { try { await rq('PUT', '/x' + p, v); } catch (e) { } }
    },
    list: async function (pre) {
      if (X.online()) { try { var r = await rq('GET', '/x' + pre); return r ? Object.keys(r).map(function (k) { return r[k]; }) : []; } catch (e) { } }
      var o = X.loc(); return Object.keys(o).filter(function (a) { return a.indexOf(pre + '/') === 0; }).map(function (a) { return o[a]; });
    }
  };
  function persistRecs() {          // save records without pushing a possibly stale copy of the core data
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { }
    if (BASE) { clearTimeout(syncTimer); syncTimer = setTimeout(push, 400); }
  }
  function log(a) {
    if (!user) return;
    var t = Date.now();
    X.put('/audit/' + t + '_' + uid(), { ts: t, u: user.id || user.reg || 'admin', role: user.role, a: a });
  }

  window.xtStore = X; window.xtLog = log;
  var DEV = (function () { try { var d = localStorage.getItem('abp_hn_dev'); if (!d) { d = uid() + uid(); localStorage.setItem('abp_hn_dev', d); } return d; } catch (e) { return 'x' + uid(); } })();

  /* ---------- maths: forecast, drops ---------- */
  function recentRate(reg) {
    var r = db.records.filter(function (x) { return x.reg === reg; }).sort(function (a, b) { return a.date.localeCompare(b.date); }).slice(-9);
    return r.length ? r.filter(function (x) { return x.p; }).length / r.length * 100 : null;
  }
  function project(reg) {
    var s = stats(reg), p = plan(s), rr = recentRate(reg), rate = (rr === null ? s.pct : rr);
    var tot = Math.max(db.total, s.held), end = (s.att + rate / 100 * p.left) / tot * 100;
    var needAtt = Math.max(0, Math.ceil(db.thr / 100 * tot - s.att));
    return { s: s, p: p, rate: rate, end: end, needAtt: needAtt, feasible: needAtt <= p.left, left: p.left };
  }
  function drops() {   // last 3 recorded classes all missed (leave does not count as missed)
    return db.students.filter(function (st) {
      var r = db.records.filter(function (x) { return x.reg === st.reg; }).sort(function (a, b) { return a.date.localeCompare(b.date); }).slice(-3);
      return r.length === 3 && r.every(function (x) { return !x.p; });
    });
  }

  /* ---------- location helpers (class-area check) ---------- */
  function getPos() {
    return new Promise(function (res, rej) {
      if (!navigator.geolocation) return rej({ code: 0 });
      navigator.geolocation.getCurrentPosition(function (p) { res(p.coords); }, function (e) { rej(e); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    });
  }
  function meters(a, b, c, d) {   // haversine distance between two coordinates, in metres
    var R = 6371000, r = Math.PI / 180, dLat = (c - a) * r, dLon = (d - b) * r;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  /* ---------- 1 class code / QR: rotating code + location check + live join list ---------- */
  var ROT = 30000, VALID = 45000, SESSION = 10 * 60 * 1000;   // new code every 30 s, each valid for 45 s, class open 10 min
  function liveLoad() { try { var l = JSON.parse(localStorage.getItem('abp_hn_live')); if (l && l.end > Date.now()) { l.old = l.old || []; return l; } } catch (e) { } return null; }
  function liveSave() { try { if (X.live) localStorage.setItem('abp_hn_live', JSON.stringify(X.live)); else localStorage.removeItem('abp_hn_live'); } catch (e) { } }
  X.live = liveLoad();
  function joinUrl(code) { return location.origin + location.pathname + '#join=' + code; }
  function jKey(l) { return l.date + '_' + l.course; }
  function mmss(ms) { var s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function fmtT(ts) { return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
  function qrHtml(code) {
    var u = joinUrl(code);
    if (window.xtQrSvg) { try { return window.xtQrSvg(u, 170) + '<span class="small">Scan inside the portal or with a camera</span>'; } catch (e) { } }
    return '<img alt="QR code to join this class" width="170" height="170" src="https://api.qrserver.com/v1/create-qr-code/?size=170x170&margin=6&data=' + encodeURIComponent(u) + '"><span class="small">QR needs internet</span>';
  }
  function liveBox() {
    var l = X.live;
    if (!l) return '';
    return '<div class="xlive"><div class="xcode" id="xlCode">' + E(l.code) + '</div><div class="xqr">' + qrHtml(l.code) + '</div>' +
      '<div class="xinfo"><p><b>' + E(l.course) + '</b> on ' + E(l.date) + '</p><p>Code changes in <b id="xlNext">30s</b></p><p>Class open for <b id="xlLeft">--:--</b></p>' +
      '<p class="small">' + (l.geo ? 'Location check on: within about ' + l.geo.r + ' m of you (your accuracy ' + Math.round(l.geo.acc) + ' m)' : 'Location check off') + '</p><p>Present so far <b id="xlCount">0</b></p>' +
      '<div class="xbtns"><button class="btn sm" onclick="xtClose()">Close and mark the rest absent</button><button class="btn ghost sm" onclick="xtStop()">Stop code</button></div></div></div><div id="xlJoined" class="xjoined"></div>';
  }
  async function publish(l) {      // make a fresh code and write it to the shared store
    var code = '', tries = 0, used = [l.code].concat(l.old.map(function (o) { return o.code; }));
    do { code = String(Math.floor(1000 + Math.random() * 9000)); var ex = await X.get('/sessions/' + code); if (used.indexOf(code) < 0 && (!ex || ex.exp < Date.now())) break; } while (++tries < 8);
    if (l.code) l.old.push({ code: l.code, exp: l.codeExp });
    l.code = code; l.codeExp = Date.now() + VALID; l.nextAt = Date.now() + ROT;
    await X.put('/sessions/' + code, { course: l.course, date: l.date, exp: l.codeExp, geo: l.geo || null });
  }
  async function wipe(l) {
    var all = [l.code].concat((l.old || []).map(function (o) { return o.code; }));
    for (var i = 0; i < all.length; i++) if (all[i]) await X.put('/sessions/' + all[i], null);
  }
  window.xtStart = async function () {
    var c = $('#xlCourse') && $('#xlCourse').value; if (!c) { toast('Choose a subject first.'); return; }
    var geo = null;
    if ($('#xlGeo') && $('#xlGeo').checked) {
      toast('Reading your location...');
      try {
        var pos = await getPos();
        geo = { lat: +pos.latitude.toFixed(6), lon: +pos.longitude.toFixed(6), acc: pos.accuracy || 0, r: +$('#xlRad').value || 100 };
        if (geo.acc > 100) toast('Your location is only accurate to about ' + Math.round(geo.acc) + ' m. Move near a window or use your phone for a better check.');
      } catch (e) {
        toast(e && e.code === 1 ? 'Location permission is blocked. Allow location for this site, or untick "Only students inside the class area".' : 'Could not read your location. Turn on GPS or Wi-Fi and try again, or untick the location check.');
        return;
      }
    }
    var l = { course: c, date: today(), end: Date.now() + SESSION, by: user.id || 'admin', geo: geo, old: [], code: '' };
    await publish(l); X.live = l; liveSave();
    log('Started class code for ' + c + ' on ' + l.date + (geo ? ' with a ' + geo.r + ' m location check' : ' without a location check'));
    paintLive(); tick(); pollJoins();
  };
  window.xtStop = async function () {
    var l = X.live; if (!l) return; X.live = null; liveSave(); await wipe(l); log('Stopped class code for ' + l.course); paintLive();
  };
  window.xtClose = async function () {
    var l = X.live; if (!l) return;
    var c = COURSES.find(function (x) { return x.code === l.course; }), n = 0;
    if (c) db.students.filter(function (s) { return inCourse(c, s); }).forEach(function (s) {
      if (!db.records.some(function (r) { return r.reg === s.reg && r.course === l.course && r.date === l.date; })) { setRecord(s.reg, l.course, l.date, false, ''); n++; }
    });
    save(); X.live = null; liveSave(); await wipe(l); log('Closed class code for ' + l.course + ', ' + n + ' marked absent');
    toast('Class closed. ' + n + ' student' + (n === 1 ? '' : 's') + ' who did not join were marked absent.'); paintLive();
  };
  window.xtRemove = async function (reg) {
    var l = X.live; if (!l) return;
    setRecord(reg, l.course, l.date, false, ''); save();
    var j = await X.get('/joins/' + jKey(l) + '/' + reg); if (j) { j.removed = true; await X.put('/joins/' + jKey(l) + '/' + reg, j); }
    log('Marked absent after joining: ' + reg + ' (' + l.course + ')'); toast('Marked absent.'); pollJoins();
  };
  function paintLive() { var h = $('#xlHolder'); if (h) h.innerHTML = liveBox() || '<p class="small">No code running. Pick a subject and start one. Students enter it (or scan the QR) on their own phone.</p>'; }
  var polling = false;
  async function pollJoins() {
    var l = X.live, box = $('#xlJoined'); if (!l || !box || polling) return;
    polling = true;
    try {
      var rows = (await X.list('/joins/' + jKey(l))).sort(function (a, b) { return a.ts - b.ts; });
      box.innerHTML = rows.length ? '<div class="tw"><table style="min-width:0"><thead><tr><th>Student</th><th>Joined at</th><th>Distance</th><th></th></tr></thead><tbody>' + rows.map(function (r) {
        return '<tr><td>' + E(r.name) + ' <span class="small">' + E(r.reg) + '</span></td><td>' + E(fmtT(r.ts)) + '</td><td>' + (r.d == null ? '-' : E(r.d) + ' m') + (r.dev && rows.some(function (o) { return o.dev === r.dev && o.reg !== r.reg; }) ? ' <span class="badge watch">same phone</span>' : '') + '</td><td>' + (r.removed ? '<span class="badge high">absent</span>' : '<button class="link" onclick="xtRemove(\'' + E(r.reg) + '\')">Mark absent</button>') + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="small">Count the people in the room. If this list is longer, mark the extra names absent.</p>' : '<p class="small">Nobody has joined yet.</p>';
    } catch (e) { }
    polling = false;
  }
  setInterval(tick, 1000);
  async function tick() {
    var l = X.live; if (!l) return;
    var now = Date.now();
    if (now >= l.end) { X.live = null; liveSave(); await wipe(l); paintLive(); toast('The class code closed after 10 minutes. Press Close to mark absentees next time.'); return; }
    if (now >= l.nextAt && !l.busy) { l.busy = true; try { await publish(l); liveSave(); paintLive(); pollJoins(); } finally { l.busy = false; } }
    var keep = l.old.filter(function (o) { if (o.exp < now) { X.put('/sessions/' + o.code, null); return false; } return true; });
    if (keep.length !== l.old.length) { l.old = keep; liveSave(); }
    var a = $('#xlLeft'); if (a) a.textContent = mmss(l.end - now);
    var nx = $('#xlNext'); if (nx) nx.textContent = Math.max(0, Math.ceil((l.nextAt - now) / 1000)) + 's';
    var n = db.records.filter(function (r) { return r.course === l.course && r.date === l.date && r.p; }).length, c = $('#xlCount'); if (c) c.textContent = n;
    if (Math.round(now / 1000) % 5 === 0) pollJoins();
  }
  window.xtJoin = async function () {
    var code = ($('#xCode').value || '').trim(), m = $('#xJoinMsg');
    var say = function (t, ok) { m.textContent = t; m.className = 'small xmsg ' + (ok ? 'ok' : 'bad'); };
    if (!/^\d{4}$/.test(code)) { say('Enter the 4-digit code your teacher is showing.'); return; }
    var s = await X.get('/sessions/' + code);
    if (!s) { say('Code not found. The code changes every 30 seconds, so type the one on the teacher\'s screen right now.'); return; }
    if (Date.now() > s.exp) { say('This code has expired. The code changes every 30 seconds, so enter the one the teacher is showing right now.'); return; }
    var st = db.students.find(function (x) { return x.reg === user.reg; }), c = COURSES.find(function (x) { return x.code === s.course; });
    if (!st || !c || !inCourse(c, st)) { say('This class is not in your program and semester.'); return; }
    var where = '', dist = null;
    if (s.geo) {
      say('Checking your location...');
      var c2;
      try { c2 = await getPos(); } catch (e) {
        say(e && e.code === 1 ? 'This class needs your location. Allow location access for this site and try again.' : 'Could not read your location. Turn on GPS or Wi-Fi, stand near a window, and try again.'); return;
      }
      var d = meters(c2.latitude, c2.longitude, s.geo.lat, s.geo.lon), allow = s.geo.r + Math.min(c2.accuracy || 0, 40);
      if (d > allow) {
        say('You are about ' + Math.round(d) + ' m from the class (allowed about ' + Math.round(allow) + ' m). Attendance can only be marked from inside the class.');
        log('Blocked join for ' + s.course + ': ' + Math.round(d) + ' m away'); return;
      }
      dist = Math.round(d); where = ', location ' + dist + ' m';
    }
    var others = (await X.list('/joins/' + s.date + '_' + s.course)).filter(function (o) { return o.dev === DEV && o.reg !== st.reg && !o.removed; });
    if (others.length) { say('This phone has already been used to mark ' + others[0].name + ' present for this class. Each student must use their own phone.'); log('Blocked join: same phone as ' + others[0].reg + ' for ' + s.course); return; }
    setRecord(st.reg, s.course, s.date, true, ''); persistRecs();
    await X.put('/joins/' + s.date + '_' + s.course + '/' + st.reg, { reg: st.reg, name: st.name, ts: Date.now(), d: dist, dev: DEV });
    log('Joined class code for ' + s.course + where);
    try { sessionStorage.removeItem('abp_join'); } catch (e) { }
    say('Done. You are marked present for ' + s.course + ' on ' + s.date + '. Your teacher can see when and how far from the class you joined.', true); toast('Marked present for ' + s.course + '.');
  };

  /* ---------- in-app QR scanner (camera) ---------- */
  var scan = { stream: null, timer: 0, dlg: null, busy: false };
  function codeFrom(txt) { var m = /join=(\d{4})/.exec(txt || '') || /^\s*(\d{4})\s*$/.exec(txt || ''); return m ? m[1] : null; }
  function loadJsQR() {      // fallback decoder for browsers without BarcodeDetector (for example iPhone Safari)
    return new Promise(function (res, rej) {
      if (window.jsQR) return res(window.jsQR);
      var sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jsQR/1.4.0/jsQR.min.js';
      sc.onload = function () { window.jsQR ? res(window.jsQR) : rej(); }; sc.onerror = rej; document.head.appendChild(sc);
    });
  }
  function stopScan() {
    clearInterval(scan.timer); scan.timer = 0; scan.busy = false;
    if (scan.stream) { scan.stream.getTracks().forEach(function (t) { t.stop(); }); scan.stream = null; }
    if (scan.dlg && scan.dlg.open) scan.dlg.close();
  }
  window.xtScanStop = stopScan;
  window.xtScan = async function () {
    var msg = $('#xJoinMsg'), say = function (t) { if (msg) { msg.textContent = t; msg.className = 'small xmsg bad'; } };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say('Camera scanning is not available here. Scan the QR with your phone camera app, or type the code.'); return; }
    if (!scan.dlg) {
      scan.dlg = document.createElement('dialog'); scan.dlg.id = 'xScanDlg'; scan.dlg.className = 'xscan';
      scan.dlg.innerHTML = '<p><b>Point the camera at the QR on the teacher\'s screen</b></p><video id="xVid" playsinline muted autoplay></video><p class="small" id="xScanMsg" role="status">Starting the camera...</p><button class="btn ghost" onclick="xtScanStop()">Cancel</button>';
      scan.dlg.addEventListener('close', stopScan); document.body.appendChild(scan.dlg);
    }
    scan.dlg.showModal(); $('#xScanMsg').textContent = 'Starting the camera...';
    try { scan.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); }
    catch (e) { stopScan(); say('Could not open the camera. Allow camera access for this site, or type the code.'); return; }
    var v = $('#xVid'); v.srcObject = scan.stream; try { await v.play(); } catch (e) { }
    var det = null, jq = null, cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    if ('BarcodeDetector' in window) { try { det = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { det = null; } }
    if (!det) { try { jq = await loadJsQR(); } catch (e) { stopScan(); say('The scanner could not load (it needs internet). Type the code instead.'); return; } }
    $('#xScanMsg').textContent = 'Looking for the QR...';
    scan.timer = setInterval(async function () {
      if (scan.busy || !v.videoWidth) return;
      scan.busy = true;
      try {
        var raw = null;
        if (det) { var r = await det.detect(v); if (r && r[0]) raw = r[0].rawValue; }
        else { cv.width = v.videoWidth; cv.height = v.videoHeight; cx.drawImage(v, 0, 0); var im = cx.getImageData(0, 0, cv.width, cv.height), q = jq(im.data, im.width, im.height); if (q) raw = q.data; }
        if (raw) {
          var code = codeFrom(raw);
          if (code) { stopScan(); var inp = $('#xCode'); if (inp) { inp.value = code; xtJoin(); } return; }
          var sm = $('#xScanMsg'); if (sm) sm.textContent = 'That QR is not a class code. Keep looking...';
        }
      } catch (e) { }
      scan.busy = false;
    }, 250);
  };

  /* ---------- student cards ---------- */
  function forecastCard(st) {
    var P = project(st.reg), ok = P.end >= db.thr, txt;
    txt = 'At your recent pace (' + P.rate.toFixed(0) + '% of your last classes) you are heading for about <b>' + P.end.toFixed(1) + '%</b> by the end of the semester, ' + (ok ? 'above' : 'below') + ' the ' + db.thr + '% limit. ';
    if (P.needAtt === 0) txt += 'You are already safe for the whole semester even if you stop attending.';
    else if (!P.feasible) txt += 'Even if you attend all ' + P.left + ' remaining classes, the best you can reach is ' + P.p.best.toFixed(1) + '%.';
    else txt += 'To finish at ' + db.thr + '% you need to attend at least <b>' + P.needAtt + ' of the next ' + P.left + '</b> classes.';
    return '<div class="card"><h3>Forecast to semester end</h3><div class="xbar"><i class="bg-' + level(P.end) + '" style="width:' + Math.min(100, P.end) + '%"></i><u style="left:' + db.thr + '%"></u></div><p class="small">' + txt + '</p></div>';
  }
  function goalCard(st) {
    var g = +(localStorage.getItem('abp_hn_goal_' + st.reg) || 80);
    return '<div class="card"><h3>My goal</h3><div class="xrow"><label>Target % <input id="xGoal" type="number" min="50" max="99" value="' + g + '"></label><button class="btn sm" onclick="xtGoal()">Calculate</button></div><p class="small" id="xGoalOut">' + goalText(st, g) + '</p></div>';
  }
  function goalText(st, g) {
    var s = stats(st.reg), p = plan(s);
    if (s.pct >= g) return 'You are above ' + g + '%. You can still miss <b>' + Math.max(0, Math.floor(100 * s.att / g - s.held)) + '</b> classes and stay there.';
    var n = Math.ceil((g * s.held - 100 * s.att) / (100 - g)), best = p.best;
    return 'To reach ' + g + '% you must attend the next <b>' + n + '</b> classes in a row.' + (best < g ? ' Only ' + p.left + ' classes are left, so ' + g + '% is not reachable this semester (best possible ' + best.toFixed(1) + '%).' : '');
  }
  window.xtGoal = function () {
    var g = Math.min(99, Math.max(50, +$('#xGoal').value || 80)), st = db.students.find(function (x) { return x.reg === user.reg; });
    try { localStorage.setItem('abp_hn_goal_' + st.reg, g); } catch (e) { }
    $('#xGoalOut').innerHTML = goalText(st, g);
  };
  function joinCard() {
    var pre = ''; try { pre = sessionStorage.getItem('abp_join') || ''; } catch (e) { }
    return '<div class="card"><h3>Join a live class</h3><p class="small">Tap <b>Scan QR</b> and point your camera at the QR on the teacher\'s screen, or type the 4-digit code. The code changes every 30 seconds, so sign in before class and keep this page open. Your phone may ask for camera and location access. Location is checked once and not saved.' + (pre ? ' <b>Code from the QR link is filled in.</b>' : '') + '</p>' +
      '<div class="xrow"><button class="btn sm" onclick="xtScan()">Scan QR</button><input id="xCode" inputmode="numeric" maxlength="4" placeholder="or type 1234" value="' + E(pre) + '" aria-label="4-digit class code"><button class="btn sm" onclick="xtJoin()">Mark me present</button></div><p id="xJoinMsg" class="small xmsg" role="status"></p></div>';
  }
  function leaveCard(st) {
    var mine = X.leaves.filter(function (l) { return l.reg === st.reg; }).sort(function (a, b) { return b.ts - a.ts; });
    return '<div class="card"><h3>Apply for leave</h3><div class="xform"><label>Type <select id="xlType"><option value="ML">Medical leave</option><option value="DL">Duty leave</option></select></label>' +
      '<label>From <input type="date" id="xlFrom" value="' + today() + '"></label><label>To <input type="date" id="xlTo" value="' + today() + '"></label><label>Reason <input id="xlWhy" placeholder="Short reason" maxlength="80"></label>' +
      '<button class="btn sm" onclick="xtLeave()">Send request</button></div><div id="xMyLeaves">' + myLeaves(mine) + '</div></div>';
  }
  function myLeaves(mine) {
    return mine.length ? '<ul class="xlist">' + mine.slice(0, 5).map(function (l) { return '<li><span>' + E(l.type) + ' ' + E(l.from) + (l.to !== l.from ? ' to ' + E(l.to) : '') + '</span><span class="badge ' + (l.status === 'approved' ? 'safe' : l.status === 'rejected' ? 'high' : 'watch') + '">' + E(l.status) + '</span></li>'; }).join('') + '</ul>' : '<p class="small">No requests yet. Approved leave is filled in automatically when the teacher marks that day.</p>';
  }
  window.xtLeave = async function () {
    var st = db.students.find(function (x) { return x.reg === user.reg; });
    var from = $('#xlFrom').value, to = $('#xlTo').value, why = $('#xlWhy').value.trim();
    if (!from || !to || to < from) { toast('Check the dates: "To" cannot be before "From".'); return; }
    if ((new Date(to) - new Date(from)) / 864e5 > 13) { toast('Leave requests can cover at most 14 days.'); return; }
    var l = { id: 'L' + uid(), reg: st.reg, name: st.name, type: $('#xlType').value, from: from, to: to, why: why, status: 'pending', ts: Date.now() };
    X.leaves.push(l); await X.put('/leaves/' + l.id, l); log('Leave request ' + from + ' to ' + to); toast('Leave request sent.'); paintLeaves();
  };
  /* assistant (plain rules, no AI service) */
  function answer(q) {
    var t = q.toLowerCase(), st = db.students.find(function (x) { return x.reg === user.reg; }), all = stats(st.reg), P = project(st.reg);
    var sub = subjFor(st).find(function (c) { return t.indexOf(c.code.toLowerCase()) > -1 || t.indexOf(c.name.toLowerCase()) > -1; });
    var s = sub ? stats(st.reg, sub.code) : all, where = sub ? sub.code + ' (' + sub.name + ')' : 'all subjects together';
    if (/\b(forecast|predict|final|aakhir)\b|end of (the )?semester|semester end/.test(t)) return 'At your recent pace you will finish near ' + P.end.toFixed(1) + '%. ' + (P.needAtt === 0 ? 'You are already safe for the semester.' : P.feasible ? 'You need at least ' + P.needAtt + ' of the next ' + P.left + ' classes.' : 'The best possible is ' + P.p.best.toFixed(1) + '%.');
    if (/miss|bunk|skip|chutti|chhutti|mar sakta|maar sakta|absent kar/.test(t)) return s.pct >= db.thr ? 'For ' + where + ' you can miss ' + Math.max(0, Math.floor(100 * s.att / db.thr - s.held)) + ' more class(es) and stay at ' + db.thr + '% or more.' : 'For ' + where + ' you are below ' + db.thr + '%, so skipping is risky. Attend the next ' + need(s) + ' classes in a row first.';
    if (/need|attend|kitni class|kitne class|recover|reach|badha/.test(t)) return s.pct >= db.thr ? 'For ' + where + ' you are already at ' + s.pct.toFixed(1) + '%, above the limit. Nothing more is needed.' : 'For ' + where + ' attend the next ' + need(s) + ' classes in a row to get back to ' + db.thr + '%.';
    if (/risk|safe|danger|watch|status/.test(t)) return 'Your ' + where + ' attendance is ' + s.pct.toFixed(1) + '%. Level: ' + LABEL[level(s.pct)] + '.';
    if (/percent|%|attendance|kitna|how much/.test(t)) return 'Your ' + where + ' attendance is ' + s.pct.toFixed(1) + '% (' + s.att + ' of ' + s.held + ' classes).';
    return 'I can answer things like: "How many classes can I miss?", "How many do I need to attend in ' + (subjFor(st)[0] ? subjFor(st)[0].code : 'a subject') + '?", "What is my attendance?", "What is my forecast?".';
  }
  function chatCard() {
    return '<div class="card" style="grid-column:1/-1"><h3>Ask about my attendance</h3><div class="xchat" id="xChat">' + chatHtml() + '</div>' +
      '<div class="xrow"><input id="xAsk" placeholder="e.g. How many classes can I miss?" aria-label="Question" onkeydown="if(event.key===\'Enter\')xtAsk()"><button class="btn sm" onclick="xtAsk()">Ask</button></div><p class="small">Answers come from your own numbers using fixed rules, not from an AI model.</p></div>';
  }
  function chatHtml() { return X.chat.map(function (m) { return '<div class="bub ' + m.w + '">' + E(m.t) + '</div>'; }).join('') || '<div class="bub bot">Hi! Ask me how many classes you can miss, or what you need to attend.</div>'; }
  window.xtAsk = function () {
    var i = $('#xAsk'), q = i.value.trim(); if (!q) return;
    X.chat.push({ w: 'me', t: q }, { w: 'bot', t: answer(q) }); X.chat = X.chat.slice(-12); i.value = '';
    var c = $('#xChat'); c.innerHTML = chatHtml(); c.scrollTop = c.scrollHeight;
  };
  function studentExtras() {
    var st = db.students.find(function (x) { return x.reg === user.reg; }); if (!st) return;
    $('#view').insertAdjacentHTML('beforeend', '<h3 class="xhead">More tools</h3><div class="xgrid xt">' + forecastCard(st) + goalCard(st) + joinCard() + leaveCard(st) + chatCard() + '</div>');
    var pre = ''; try { pre = sessionStorage.getItem('abp_join') || ''; } catch (e) { }
    if (pre && !autoTried) { autoTried = true; setTimeout(function () { if ($('#xCode')) xtJoin(); }, 400); }
  }
  var autoTried = false;

  /* ---------- staff: live code + leave approvals ---------- */
  function visibleLeaves() {
    return X.leaves.filter(function (l) {
      if (user.role === 'admin') return true;
      var st = db.students.find(function (s) { return s.reg === l.reg; }); if (!st) return false;
      var mine = myCourses().map(function (c) { return c.code; });
      return subjFor(st).some(function (c) { return mine.indexOf(c.code) > -1; });
    });
  }
  function staffLeaves() {
    var pend = visibleLeaves().filter(function (l) { return l.status === 'pending'; }).sort(function (a, b) { return a.ts - b.ts; });
    return pend.length ? '<ul class="xlist">' + pend.map(function (l) { return '<li><span><b>' + E(l.name) + '</b> (' + E(l.reg) + ') ' + E(l.type) + ' ' + E(l.from) + (l.to !== l.from ? ' to ' + E(l.to) : '') + (l.why ? '<br><span class="small">' + E(l.why) + '</span>' : '') + '</span><span class="xbtns"><button class="btn sm" onclick="xtDecide(\'' + l.id + '\',\'approved\')">Approve</button><button class="btn ghost sm" onclick="xtDecide(\'' + l.id + '\',\'rejected\')">Reject</button></span></li>'; }).join('') + '</ul>' : '<p class="small">No pending leave requests.</p>';
  }
  window.xtDecide = async function (id, status) {
    var l = X.leaves.find(function (x) { return x.id === id; }); if (!l) return;
    l.status = status; l.by = user.id || 'admin'; await X.put('/leaves/' + id, l); log('Leave ' + status + ': ' + l.name + ' ' + l.from + ' to ' + l.to);
    paintLeaves(); toast('Leave ' + status + '.');
  };
  function staffEntryExtras() {
    var opts = myCourses().map(function (c) { return '<option value="' + c.code + '">' + E(c.prog) + ' · Sem ' + c.sem + ' · ' + E(c.code) + ' ' + E(c.name) + '</option>'; }).join('');
    $('#view').firstElementChild && $('#view .stack') && $('#view .stack').insertAdjacentHTML('afterbegin',
      '<div class="card"><h3>Live class code</h3><p class="small">Start a code for one subject while you are in the class and keep this screen open. The code changes every 30 seconds, so a copied code stops working almost at once. With the location check on, only students inside the class area can mark themselves present. You see who joined, when and how far away, and can mark extra names absent. Then close the class to mark everyone else absent.</p>' +
      '<div class="filters"><select id="xlCourse" aria-label="Subject">' + opts + '</select><button class="btn" onclick="xtStart()">Start code (open 10 minutes)</button></div>' +
      '<div class="xopt"><label class="xchk"><input type="checkbox" id="xlGeo" checked> Only students inside the class area</label><label class="xchk">Radius <select id="xlRad" aria-label="Allowed distance"><option value="50">50 m</option><option value="100" selected>100 m</option><option value="200">200 m</option></select></label></div><div id="xlHolder"></div></div>' +
      '<div class="card"><h3>Leave requests</h3><div id="xStaffLeaves">' + staffLeaves() + '</div></div>');
    paintLive(); tick(); pollJoins();
    var d = $('#eDate'); if (d) d.onchange = function () { fillList(); };
  }
  function paintLeaves() {
    var a = $('#xStaffLeaves'); if (a) a.innerHTML = staffLeaves();
    var b = $('#xMyLeaves'); if (b && user && user.reg) b.innerHTML = myLeaves(X.leaves.filter(function (l) { return l.reg === user.reg; }).sort(function (x, y) { return y.ts - x.ts; }));
    applyLeaves();
  }
  async function refreshLeaves() { try { X.leaves = await X.list('/leaves'); } catch (e) { } paintLeaves(); }
  function applyLeaves() {      // approved leave becomes the default choice when marking that day
    var d = $('#eDate'); if (!d) return;
    document.querySelectorAll('#eList select[data-reg]').forEach(function (sel) {
      if (sel.value !== 'P') return;
      var lv = X.leaves.find(function (l) { return l.status === 'approved' && l.reg === sel.dataset.reg && l.from <= d.value && d.value <= l.to; });
      if (lv) { sel.value = lv.type; sel.title = 'Approved leave'; sel.classList.add('xleave'); }
    });
  }
  var _fill = window.fillList;
  if (typeof _fill === 'function') window.fillList = function () { _fill.apply(this, arguments); try { applyLeaves(); } catch (e) { } };

  /* ---------- admin: dashboard, alerts, audit ---------- */
  function dashExtras() {
    var risky = db.students.map(function (s) { return { s: s, P: project(s.reg) }; }).filter(function (x) { return x.P.end < db.thr; }).sort(function (a, b) { return a.P.end - b.P.end; });
    var dr = drops();
    $('#view').insertAdjacentHTML('beforeend', '<div class="xgrid xt" style="margin-top:1rem"><div class="card"><h3>Forecast: likely short by semester end</h3>' +
      (risky.length ? '<ul class="xlist">' + risky.slice(0, 6).map(function (x) { return '<li><span>' + E(x.s.name) + '</span><span><b>' + x.P.end.toFixed(0) + '%</b> <span class="small">now ' + x.P.s.pct.toFixed(0) + '%</span></span></li>'; }).join('') + '</ul><p class="small">' + risky.length + ' student' + (risky.length === 1 ? '' : 's') + ' projected below ' + db.thr + '% if the recent pace continues.</p>' : '<p class="small">Nobody is projected below ' + db.thr + '%.</p>') + '</div>' +
      '<div class="card"><h3>Sudden drop</h3>' + (dr.length ? '<ul class="xlist">' + dr.slice(0, 6).map(function (s) { return '<li><span>' + E(s.name) + '</span><span class="badge high">3 missed in a row</span></li>'; }).join('') + '</ul>' : '<p class="small">Nobody has missed their last 3 classes in a row.</p>') + '</div></div>');
  }
  window.xtNotice = function (reg) {
    var s = Object.assign({}, db.students.find(function (x) { return x.reg === reg; }), stats(reg)); if (!s.name) return;
    var w = window.open('', '_blank'); if (!w) { toast('Allow pop-ups to print the notice.'); return; }
    w.document.write('<!doctype html><title>Attendance notice</title><style>body{font:16px/1.6 Georgia,serif;max-width:680px;margin:48px auto;padding:0 24px;color:#111}h1{font-size:22px;border-bottom:3px solid #d9480f;padding-bottom:8px}.s{margin-top:64px}</style>' +
      '<h1>Lovely Professional University<br><small>Notice of attendance shortage</small></h1><p>Date: ' + today() + '</p><p>To: <b>' + E(s.name) + '</b> (Reg. no. ' + E(s.reg) + '), ' + E(s.prog) + ', Semester ' + E(s.sem) + '</p>' +
      '<p>Your attendance is <b>' + s.pct.toFixed(1) + '%</b> (' + s.att + ' of ' + s.held + ' classes), which is below the required <b>' + db.thr + '%</b>.</p><p>To get back to ' + db.thr + '% you must attend the next <b>' + need(s) + '</b> classes in a row. Please meet your class coordinator at the earliest.</p><div class="s">Class coordinator ______________________</div><script>onload=function(){print()}<\/script>');
    w.document.close(); log('Printed notice for ' + s.name);
  };
  function alertExtras() {
    var dr = drops(), low = db.students.map(function (s) { return Object.assign({}, s, stats(s.reg)); }).filter(function (s) { return level(s.pct) !== 'safe'; }).sort(function (a, b) { return a.pct - b.pct; });
    $('#view').insertAdjacentHTML('afterbegin', '<div class="xgrid xt" style="margin-bottom:1rem"><div class="card"><h3>Sudden drop (3 missed in a row)</h3>' +
      (dr.length ? '<ul class="xlist">' + dr.map(function (s) { return '<li><span>' + E(s.name) + ' (' + E(s.reg) + ')</span></li>'; }).join('') + '</ul>' : '<p class="small">No one right now.</p>') + '</div>' +
      '<div class="card"><h3>Printable shortage notice</h3>' + (low.length ? '<ul class="xlist">' + low.slice(0, 8).map(function (s) { return '<li><span>' + E(s.name) + ' <span class="small">' + s.pct.toFixed(0) + '%</span></span><button class="link" onclick="xtNotice(\'' + s.reg + '\')">Print notice</button></li>'; }).join('') + '</ul>' : '<p class="small">No student is below the limit.</p>') + '</div></div>');
  }
  async function auditExtras() {
    $('#view').insertAdjacentHTML('beforeend', '<div class="card" style="margin-top:1rem"><h3>Activity log</h3><div id="xAudit"><p class="small">Loading...</p></div></div>');
    var rows = (await X.list('/audit')).sort(function (a, b) { return b.ts - a.ts; }).slice(0, 25), h = $('#xAudit'); if (!h) return;
    h.innerHTML = rows.length ? '<div class="tw"><table style="min-width:0"><thead><tr><th>When</th><th>Who</th><th>Action</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td>' + E(new Date(r.ts).toLocaleString()) + '</td><td>' + E(r.u) + ' <span class="small">' + E(r.role) + '</span></td><td>' + E(r.a) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="small">Nothing recorded yet.</p>';
  }

  /* ---------- wiring ---------- */
  function decorate() {
    if (!user) return;
    if (user.role === 'student' && tab === 'me') studentExtras();
    if (user.role !== 'student' && tab === 'entry') staffEntryExtras();
    if (user.role === 'admin' && tab === 'dash') dashExtras();
    if (user.role === 'admin' && tab === 'alerts') alertExtras();
    if (user.role === 'admin' && tab === 'settings') auditExtras();
    if ((user.role === 'student' && tab === 'me') || (user.role !== 'student' && tab === 'entry')) refreshLeaves();
  }
  var _render = window.render;
  window.render = function () { _render.apply(this, arguments); try { decorate(); } catch (e) { console.error('extras:', e); } };
  function wrap(name, label) {
    var f = window[name]; if (typeof f !== 'function') return;
    window[name] = function () { var a = arguments, r = f.apply(this, a); try { log(label(a)); } catch (e) { } return r; };
  }
  wrap('saveEntry', function () { return 'Saved attendance: ' + (($('#eCourse') || {}).value || '') + ' on ' + (($('#eDate') || {}).value || ''); });
  wrap('setThr', function (a) { return 'Changed the attendance limit to ' + a[0] + '%'; });
  wrap('importCSV', function () { return 'Imported attendance from CSV'; });
  wrap('restoreText', function () { return 'Restored a backup'; });
  wrap('resetAll', function () { return 'Reset all data'; });

  /* QR link: #join=1234 is remembered until the student signs in */
  (function () {
    var m = /join=(\d{4})/.exec(location.hash);
    if (m) { try { sessionStorage.setItem('abp_join', m[1]); } catch (e) { } history.replaceState(null, '', location.pathname + location.search); }
  })();

  /* ---------- clean print reports (Students and Performance), like an Excel printout ---------- */
  function plain(html) { var t = document.createElement('div'); t.innerHTML = html; return t.textContent.replace(/\s+/g, ' ').trim(); }
  function prHead(title, subtitle) {
    var who = (user && user.name ? user.name : '') + (user && user.role ? ' (' + user.role + ')' : '');
    return '<div class="pr-head"><div><div class="pr-uni">Lovely Professional University</div><div class="pr-title">' + E(title) + '</div></div>' +
      '<div class="pr-meta">Printed on ' + E(new Date().toLocaleString()) + '<br>By ' + E(who) + '</div></div>' + (subtitle ? '<div class="pr-sub">' + subtitle + '</div>' : '');
  }
  function prFoot() { return '<div class="pr-foot">Generated by the LPU Attendance Risk Predictor. Percentages and scores are estimates to help with support, not guaranteed results.</div>'; }
  function buildStudentsReport() {
    var r = rows(), c = { safe: 0, watch: 0, high: 0 };
    r.forEach(function (x) { c[level(x.pct)]++; });
    var courseName = ''; if (f.course) { var cc = COURSES.find(function (x) { return x.code === f.course; }); courseName = cc ? cc.code + ' ' + cc.name : f.course; }
    var filt = 'Program: <b>' + E(f.prog || 'All') + '</b> &nbsp; Subject: <b>' + E(courseName || 'All') + '</b> &nbsp; Semester: <b>' + E(f.sem || 'All') + '</b> &nbsp; Risk: <b>' + E(f.risk ? LABEL[f.risk] : 'All') + '</b>' + (f.q ? ' &nbsp; Search: <b>' + E(f.q) + '</b>' : '');
    var sum = 'Students: <b>' + r.length + '</b> &nbsp; Safe: <b>' + c.safe + '</b> &nbsp; Watch: <b>' + c.watch + '</b> &nbsp; High risk: <b>' + c.high + '</b> &nbsp; Required attendance: <b>' + db.thr + '%</b>';
    var body = r.map(function (s, i) {
      var lv = level(s.pct), n = need(s);
      return '<tr><td class="c">' + (i + 1) + '</td><td>' + E(s.reg) + '</td><td class="nm">' + E(s.name) + '</td><td>' + E(s.prog) + '</td><td class="c">' + E(s.sem) + '</td><td class="c">' + s.att + ' / ' + s.held + '</td><td class="c"><b>' + s.pct.toFixed(1) + '%</b></td><td class="c st-' + lv + '">' + E(LABEL[lv]) + '</td><td class="c">' + E(plain(arrow(s.tr))) + '</td><td class="c">' + (n ? n + ' classes' : '-') + '</td></tr>';
    }).join('') || '<tr><td colspan="10" class="c">No students match these filters.</td></tr>';
    return prHead('Student attendance report', '<div>' + filt + '</div><div>' + sum + '</div>') +
      '<table class="pr-t"><thead><tr><th>#</th><th>Reg. no.</th><th>Student name</th><th>Program</th><th>Sem</th><th>Attended</th><th>Attendance %</th><th>Status</th><th>Trend</th><th>To reach ' + db.thr + '%</th></tr></thead><tbody>' + body + '</tbody></table>' + prFoot();
  }
  function buildPerfReport() {
    var sc = perfScope(), list = sc.list.map(function (st) { return { s: st, p: perf(st.reg, sc.codes) }; })
      .sort(function (a, b) { return (a.p.score === null) - (b.p.score === null) || a.p.score - b.p.score; });
    var body = list.map(function (x, i) {
      return '<tr><td class="c">' + (i + 1) + '</td><td>' + E(x.s.reg) + '</td><td class="nm">' + E(x.s.name) + '</td><td>' + E(x.s.prog) + '</td><td class="c">' + E(x.s.sem) + '</td><td class="c">' + E(fmt(x.p.att)) + '</td><td class="c">' + E(fmt(x.p.test)) + '</td><td class="c">' + E(fmt(x.p.asg)) + '</td><td class="c"><b>' + (x.p.score === null ? '-' : x.p.score.toFixed(0)) + '</b></td><td class="c">' + E(plain(pbadge(x.p.score))) + '</td></tr>';
    }).join('') || '<tr><td colspan="10" class="c">No students yet.</td></tr>';
    return prHead('Class performance report', '<div>Score = 40% attendance + 40% tests + 20% assignments. Students who need attention are listed first.</div><div>Students: <b>' + list.length + '</b></div>') +
      '<table class="pr-t"><thead><tr><th>#</th><th>Reg. no.</th><th>Student name</th><th>Program</th><th>Sem</th><th>Attendance</th><th>Tests</th><th>Assignments</th><th>Score</th><th>Status</th></tr></thead><tbody>' + body + '</tbody></table>' + prFoot();
  }
  function prepPrint() {
    if (!user || user.role === 'student') return false;
    var html = '';
    try { if (tab === 'students') html = buildStudentsReport(); else if (tab === 'perf') html = buildPerfReport(); } catch (e) { console.error('print report:', e); }
    if (!html) return false;
    var d = $('#printReport'); if (!d) { d = document.createElement('div'); d.id = 'printReport'; document.body.appendChild(d); }
    d.innerHTML = html; document.body.classList.add('printing'); return true;
  }
  window.xtPrep = prepPrint;
  var _print = window.print;
  window.print = function () { var ok = prepPrint(); if (ok) log('Printed ' + (tab === 'perf' ? 'performance' : 'student') + ' report'); return _print.apply(window, arguments); };
  addEventListener('beforeprint', function () { prepPrint(); });
  addEventListener('afterprint', function () { document.body.classList.remove('printing'); var d = $('#printReport'); if (d) d.innerHTML = ''; });

  /* ---------- 9 installable app + offline shell ---------- */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () { });
  var deferred = null;
  addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferred = e;
    var bar = $('.tbar'); if (!bar || $('#xInstall')) return;
    var a = document.createElement('a'); a.id = 'xInstall'; a.href = '#'; a.className = 'link'; a.textContent = 'Install app';
    a.onclick = function (ev) { ev.preventDefault(); deferred.prompt(); deferred = null; a.remove(); };
    bar.appendChild(a);
  });

  /* ---------- second batch of features: more.js and more.css ---------- */
  (function () {
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'more.css?v=1'; document.head.appendChild(l);
    var sc = document.createElement('script'); sc.src = 'more.js?v=1'; sc.async = false; document.head.appendChild(sc);
  })();
})();
