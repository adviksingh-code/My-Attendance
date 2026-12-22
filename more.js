/* =========================================================================
   more.js: second batch of features, loaded by extras.js after the page starts.
   Analytics, timetable and calendar export, streaks and badges, parent link,
   guided tour, Hindi / English, offline QR code.
   ========================================================================= */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var E = function (s) { return esc(String(s == null ? '' : s)); };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var fmtD = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var S = window.xtStore, log = window.xtLog || function () { };
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  /* ---------- tiny offline QR code generator (byte mode, error correction L, versions 1 to 6) ---------- */
  var QR = (function () {
    var VERS = [null, { e: 7, b: [[1, 19]] }, { e: 10, b: [[1, 34]] }, { e: 15, b: [[1, 55]] }, { e: 20, b: [[1, 80]] }, { e: 26, b: [[1, 108]] }, { e: 18, b: [[2, 68]] }];
    var EXP = [], LOG = [];
    (function () { var x = 1; for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
    function mul(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }
    function gen(n) { var g = [1]; for (var i = 0; i < n; i++) { var ng = new Array(g.length + 1).fill(0); for (var j = 0; j < g.length; j++) { ng[j] ^= g[j]; ng[j + 1] ^= mul(g[j], EXP[i]); } g = ng; } return g; }
    function rs(data, n) { var g = gen(n), r = new Array(n).fill(0); data.forEach(function (d) { var f = d ^ r.shift(); r.push(0); for (var i = 0; i < n; i++) r[i] ^= mul(g[i + 1], f); }); return r; }
    function utf8(s) { return Array.prototype.slice.call(new TextEncoder().encode(s)); }
    function build(text) {
      var bytes = utf8(text), v = 0, cap = 0;
      for (var k = 1; k <= 6; k++) { cap = VERS[k].b.reduce(function (a, x) { return a + x[0] * x[1]; }, 0); if (12 + 8 * bytes.length <= cap * 8) { v = k; break; } }
      if (!v) throw new Error('QR text too long');
      var bits = []; function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
      put(4, 4); put(bytes.length, 8); bytes.forEach(function (b) { put(b, 8); });
      for (var t = 0; t < 4 && bits.length < cap * 8; t++) bits.push(0);
      while (bits.length % 8) bits.push(0);
      var cw = []; for (var i = 0; i < bits.length; i += 8) { var by = 0; for (var j = 0; j < 8; j++) by = (by << 1) | bits[i + j]; cw.push(by); }
      for (var pad = 0xEC; cw.length < cap; pad ^= 0xEC ^ 0x11) cw.push(pad);
      var blocks = [], pos = 0, e = VERS[v].e;
      VERS[v].b.forEach(function (bb) { for (var q = 0; q < bb[0]; q++) { var d = cw.slice(pos, pos + bb[1]); pos += bb[1]; blocks.push({ d: d, e: rs(d, e) }); } });
      var out = [], maxd = Math.max.apply(null, blocks.map(function (b) { return b.d.length; }));
      for (i = 0; i < maxd; i++) blocks.forEach(function (b) { if (i < b.d.length) out.push(b.d[i]); });
      for (i = 0; i < e; i++) blocks.forEach(function (b) { out.push(b.e[i]); });
      var size = 17 + 4 * v, M = [], F = [];
      for (i = 0; i < size; i++) { M.push(new Array(size).fill(false)); F.push(new Array(size).fill(false)); }
      function fn(x, y, d) { if (x >= 0 && y >= 0 && x < size && y < size) { M[y][x] = d; F[y][x] = true; } }
      function finder(cx, cy) { for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) { var dist = Math.max(Math.abs(dx), Math.abs(dy)); fn(cx + dx, cy + dy, dist !== 2 && dist !== 4); } }
      for (i = 0; i < size; i++) { fn(6, i, i % 2 === 0); fn(i, 6, i % 2 === 0); }
      finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
      if (v >= 2) { var c = size - 7; for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) fn(c + dx, c + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }
      function format(mask) {
        var data = (1 << 3) | mask, rem = data; for (var q = 0; q < 10; q++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        var b = ((data << 10) | rem) ^ 0x5412; function gb(n) { return ((b >>> n) & 1) !== 0; }
        for (var q2 = 0; q2 <= 5; q2++) fn(8, q2, gb(q2)); fn(8, 7, gb(6)); fn(8, 8, gb(7)); fn(7, 8, gb(8)); for (q2 = 9; q2 < 15; q2++) fn(14 - q2, 8, gb(q2));
        for (q2 = 0; q2 < 8; q2++) fn(size - 1 - q2, 8, gb(q2)); for (q2 = 8; q2 < 15; q2++) fn(8, size - 15 + q2, gb(q2)); fn(8, size - 8, true);
      }
      format(0);
      var idx = 0;
      for (var right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (var vert = 0; vert < size; vert++) for (j = 0; j < 2; j++) {
          var x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
          if (!F[y][x] && idx < out.length * 8) { M[y][x] = ((out[idx >>> 3] >>> (7 - (idx & 7))) & 1) !== 0; idx++; }
        }
      }
      var MASKS = [function (x, y) { return (x + y) % 2 === 0; }, function (x, y) { return y % 2 === 0; }, function (x) { return x % 3 === 0; }, function (x, y) { return (x + y) % 3 === 0; },
        function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; }, function (x, y) { return x * y % 2 + x * y % 3 === 0; },
        function (x, y) { return (x * y % 2 + x * y % 3) % 2 === 0; }, function (x, y) { return ((x + y) % 2 + x * y % 3) % 2 === 0; }];
      function applyMask(m) { for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) if (!F[y][x] && MASKS[m](x, y)) M[y][x] = !M[y][x]; }
      function penalty() {
        var p = 0, x, y, run, i2;
        for (var pass = 0; pass < 2; pass++) for (y = 0; y < size; y++) {
          run = 1; var s = ''; for (x = 0; x < size; x++) { var cur = pass ? M[x][y] : M[y][x]; s += cur ? '1' : '0'; if (x > 0) { var prev = pass ? M[x - 1][y] : M[y][x - 1]; if (cur === prev) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } }
          var re = /00001011101|10111010000/g; while (re.exec(s)) { p += 40; re.lastIndex -= 10; }
        }
        for (y = 0; y < size - 1; y++) for (x = 0; x < size - 1; x++) { var c0 = M[y][x]; if (c0 === M[y][x + 1] && c0 === M[y + 1][x] && c0 === M[y + 1][x + 1]) p += 3; }
        var dark = 0; for (y = 0; y < size; y++) for (x = 0; x < size; x++) if (M[y][x]) dark++;
        p += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10; return p;
      }
      var best = 0, bestP = Infinity;
      for (var m = 0; m < 8; m++) { applyMask(m); format(m); var pp = penalty(); if (pp < bestP) { bestP = pp; best = m; } applyMask(m); }
      applyMask(best); format(best);
      return M;
    }
    function svg(text, px) {
      var M = build(text), n = M.length, d = '';
      for (var y = 0; y < n; y++) { var x = 0; while (x < n) { if (M[y][x]) { var s = x; while (x < n && M[y][x]) x++; d += 'M' + (s + 4) + ' ' + (y + 4) + 'h' + (x - s) + 'v1h-' + (x - s) + 'z'; } else x++; } }
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (n + 8) + ' ' + (n + 8) + '" width="' + px + '" height="' + px + '" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
    }
    return { svg: svg };
  })();
  window.xtQrSvg = QR.svg;


  /* ---------- analytics: subject-wise, weekly trend, weekly summary ---------- */
  function ws(dstr) { var d = new Date(dstr + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return fmtD(d); }
  function shortD(dstr) { return dstr.slice(8) + '/' + dstr.slice(5, 7); }
  function pick(codes, reg) { return db.records.filter(function (r) { return (!codes || codes.indexOf(r.course) > -1) && (!reg || r.reg === reg); }); }
  function subjectRows(codes) {
    return COURSES.filter(function (c) { return !codes || codes.indexOf(c.code) > -1; }).map(function (c) {
      var rs = db.records.filter(function (r) { return r.course === c.code; }), att = rs.filter(function (r) { return r.p; }).length;
      return { c: c, held: rs.length, att: att, pct: rs.length ? att / rs.length * 100 : null };
    }).filter(function (x) { return x.held > 0; }).sort(function (a, b) { return a.pct - b.pct; });
  }
  function weekSeries(codes, reg) {
    var m = {}; pick(codes, reg).forEach(function (r) { var w = ws(r.date); m[w] = m[w] || { att: 0, held: 0 }; m[w].held++; if (r.p) m[w].att++; });
    return Object.keys(m).sort().map(function (k) { return { w: k, att: m[k].att, held: m[k].held, pct: m[k].att / m[k].held * 100 }; });
  }
  function weekChart(ser) {
    ser = ser.slice(-8); if (!ser.length) return '<p class="small">No attendance recorded yet.</p>';
    var W = 320, H = 150, L = 8, B = 28, T = 16, bw = (W - L - 8) / ser.length, ch = H - B - T, thr = H - B - ch * db.thr / 100;
    var bars = ser.map(function (s, i) {
      var h = ch * s.pct / 100, x = L + i * bw + bw * 0.14, w = bw * 0.72, lv = level(s.pct);
      return '<rect x="' + x.toFixed(1) + '" y="' + (H - B - h).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3" style="fill:var(--' + lv + ')"/>' +
        '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (H - B - h - 4).toFixed(1) + '" text-anchor="middle" font-size="9" style="fill:var(--ink)">' + s.pct.toFixed(0) + '</text>' +
        '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="9" style="fill:var(--mute)">' + shortD(s.w) + '</text>';
    }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Weekly attendance chart"><line x1="0" x2="' + W + '" y1="' + thr.toFixed(1) + '" y2="' + thr.toFixed(1) + '" stroke-dasharray="4 3" style="stroke:var(--high)"/><text x="' + (W - 2) + '" y="' + (thr - 3).toFixed(1) + '" text-anchor="end" font-size="9" style="fill:var(--high)">limit ' + db.thr + '%</text>' + bars + '</svg>';
  }
  function weekSummary(codes, reg, who) {
    var ser = weekSeries(codes, reg); if (!ser.length) return '<p class="small">Nothing to summarise yet.</p>';
    var cur = ser[ser.length - 1], prev = ser.length > 1 ? ser[ser.length - 2] : null, d = prev ? cur.pct - prev.pct : null;
    var inWeek = pick(codes, reg).filter(function (r) { return ws(r.date) === cur.w; }), bySub = {};
    inWeek.forEach(function (r) { bySub[r.course] = bySub[r.course] || { a: 0, h: 0 }; bySub[r.course].h++; if (r.p) bySub[r.course].a++; });
    var arr = Object.keys(bySub).map(function (k) { return { k: k, p: bySub[k].a / bySub[k].h * 100 }; }).sort(function (a, b) { return a.p - b.p; });
    var abs = cur.held - cur.att;
    var chips = '<span class="xchip">' + cur.held + (cur.held === 1 ? ' class held' : ' classes held') + '</span><span class="xchip">' + abs + (abs === 1 ? ' absence' : ' absences') + '</span>' + (arr.length > 1 ? '<span class="xchip">Lowest: ' + E(arr[0].k) + ' ' + arr[0].p.toFixed(0) + '%</span><span class="xchip">Best: ' + E(arr[arr.length - 1].k) + ' ' + arr[arr.length - 1].p.toFixed(0) + '%</span>' : '');
    return '<p>' + (who || 'Attendance') + ' for the week of ' + shortD(cur.w) + ' was ' + cur.pct.toFixed(0) + '%' + (d === null ? '.' : ', ' + (d >= 0 ? 'up ' : 'down ') + Math.abs(d).toFixed(0) + ' points from the week before.') + '</p><div class="xchips">' + chips + '</div>';
  }
  window.xtSubAll = function (b) { var card = b.closest('.card'), items = card.querySelectorAll('.xmore'), hide = !items[0].hidden; items.forEach(function (li) { li.hidden = hide; }); b.textContent = hide ? 'Show all subjects' : 'Show fewer'; };
  var anProg = '';
  function progCodes(p) { return p ? COURSES.filter(function (c) { return c.prog === p; }).map(function (c) { return c.code; }) : null; }
  function overallLine(codes) {
    var rs = pick(codes), att = rs.filter(function (r) { return r.p; }).length; if (!rs.length) return '';
    return '<p class="xov">' + (att / rs.length * 100).toFixed(1) + '% overall attendance (' + att + ' of ' + rs.length + ' classes)</p>';
  }
  function barList(rows, id) {
    return rows.length ? '<ul class="xsub" id="' + id + '">' + rows.map(function (x, i) { var lv = level(x.pct); return '<li' + (i > 7 ? ' class="xmore" hidden' : '') + '><div class="xsubh"><span>' + E(x.c.code) + ' <span class="small">' + E(x.c.name) + '</span></span><b>' + x.pct.toFixed(0) + '%</b></div><div class="pbar"><i class="bg-' + lv + '" style="width:' + Math.min(100, x.pct) + '%"></i></div></li>'; }).join('') + '</ul>' + (rows.length > 8 ? '<button class="btn ghost sm" onclick="xtSubAll(this)">Show all subjects</button>' : '') : '<p class="small">No attendance recorded yet.</p>';
  }
  window.xtAnProg = function (v) { anProg = v; render(); };
  function analyticsHtml(codes, title, withProgram) {
    var sel = withProgram ? '<div class="filters" style="margin-bottom:.7rem"><select aria-label="Program" onchange="xtAnProg(this.value)"><option value="">All programs</option>' + Object.keys(db.programs).map(function (p) { return '<option' + (p === anProg ? ' selected' : '') + '>' + E(p) + '</option>'; }).join('') + '</select></div>' : '';
    return '<div class="xgrid xt" style="margin-top:1rem"><div class="card" id="xSubj"><h3>Subject-wise attendance</h3>' + sel + overallLine(codes) + barList(subjectRows(codes), 'xSubList') + '</div>' +
      '<div class="card"><h3>Weekly trend</h3>' + weekChart(weekSeries(codes)) + '</div>' +
      '<div class="card" style="grid-column:1/-1"><h3>Weekly summary</h3>' + weekSummary(codes, null, title || 'Class attendance') + '</div></div>';
  }

  /* ---------- streaks and badges ---------- */
  function myRecs(reg) { return db.records.filter(function (r) { return r.reg === reg; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }); }
  function streaks(reg) {
    var r = myRecs(reg), run = 0, best = 0, cur = 0, i;
    r.forEach(function (x) { if (x.p) { run++; if (run > best) best = run; } else run = 0; });
    for (i = r.length - 1; i >= 0 && r[i].p; i--) cur++;
    return { cur: cur, best: best, n: r.length };
  }
  function perfectWeeks(reg) {
    var m = {}; myRecs(reg).forEach(function (r) { var w = ws(r.date); m[w] = m[w] || { a: 0, h: 0 }; m[w].h++; if (r.p) m[w].a++; });
    return Object.keys(m).filter(function (k) { return m[k].h >= 3 && m[k].a === m[k].h; }).length;
  }
  function badgesFor(st) {
    var s = stats(st.reg), k = streaks(st.reg), pw = perfectWeeks(st.reg), goal = +(localStorage.getItem('abp_hn_goal_' + st.reg) || 80);
    return [
      { n: 'On a roll', d: '5 classes in a row', ok: k.best >= 5 }, { n: 'Hot streak', d: '10 classes in a row', ok: k.best >= 10 }, { n: 'Unstoppable', d: '20 classes in a row', ok: k.best >= 20 },
      { n: 'Perfect week', d: 'Attend every class in a week (3 or more)', ok: pw > 0 }, { n: 'Safe zone', d: 'Attendance at or above ' + db.thr + '%', ok: s.held > 0 && s.pct >= db.thr },
      { n: 'Goal reached', d: 'Reach your own goal of ' + goal + '%', ok: s.held > 0 && s.pct >= goal }, { n: 'Full house', d: '100% with 10 or more classes', ok: s.held >= 10 && s.pct >= 100 },
      { n: 'Improving', d: 'Attendance trending up', ok: !!(s.tr && s.tr > 5) }
    ];
  }
  function streakCard(st) {
    var k = streaks(st.reg), b = badgesFor(st), got = b.filter(function (x) { return x.ok; }).length;
    return '<div class="card" id="xStreak"><h3>Streaks and badges</h3><div class="xstreak"><div><b class="xflame">' + k.cur + '</b><span class="small">classes in a row now</span></div><div><b>' + k.best + '</b><span class="small">best streak</span></div><div><b>' + got + '/' + b.length + '</b><span class="small">badges</span></div></div>' +
      '<div class="xbadges">' + b.map(function (x) { return '<span class="xbadge ' + (x.ok ? 'on' : 'off') + '" title="' + E(x.d) + '">' + (x.ok ? '★ ' : '') + E(x.n) + '</span>'; }).join('') + '</div><p class="small">Hover or tap a badge to see how to earn it.</p></div>';
  }
  function myWeekCard(st) {
    return '<div class="card"><h3>My week</h3>' + weekChart(weekSeries(null, st.reg)) + weekSummary(null, st.reg, 'Your attendance') + '</div>';
  }

  /* ---------- timetable, today's classes and calendar export ---------- */
  var TT = [];
  function mins(t) { var a = String(t).split(':'); return (+a[0]) * 60 + (+a[1]); }
  function courseName(code) { var c = COURSES.find(function (x) { return x.code === code; }); return c ? c.name : ''; }
  function ttDoc(code) { return TT.find(function (x) { return x.code === code; }); }
  function slotList(code) {
    var d = ttDoc(code); if (!d || !d.slots.length) return '<p class="small">No slots yet for this subject.</p>';
    return '<ul class="xlist">' + d.slots.map(function (s, i) { return { s: s, i: i }; }).sort(function (a, b) { return a.s.d - b.s.d || mins(a.s.s) - mins(b.s.s); }).map(function (o) {
      return '<li><span><b>' + DAYS[o.s.d] + '</b> ' + E(o.s.s) + ' to ' + E(o.s.e) + (o.s.room ? ' <span class="small">Room ' + E(o.s.room) + '</span>' : '') + '</span><button class="link" onclick="xtSlotDel(\'' + E(code) + '\',' + o.i + ')">Remove</button></li>';
    }).join('') + '</ul>';
  }
  window.xtTTShow = function () { var s = $('#xtSub'), h = $('#xtSlots'); if (s && h) h.innerHTML = slotList(s.value); };
  function normRoom(r) { return String(r || '').toLowerCase().replace(/\s+/g, ''); }
  function overlap(s1, e1, s2, e2) { return mins(s1) < mins(e2) && mins(s2) < mins(e1); }
  function when(d, s, e) { return DAYS[d] + ' ' + s + ' to ' + e; }
  function slotClash(code, d, s, e, room) {          // returns a message, or '' when there is no clash
    var nr = normRoom(room), mineF = (window.xtFacOf ? window.xtFacOf(code) : []).map(function (f) { return f.id; }), msg = '';
    TT.forEach(function (doc) {
      doc.slots.forEach(function (x) {
        if (msg || x.d !== d || !overlap(s, e, x.s, x.e)) return;
        if (nr && normRoom(x.room) === nr) { msg = 'Room ' + room.trim() + ' is occupied by ' + doc.code + ' (' + when(x.d, x.s, x.e) + ').'; return; }
        if (doc.code === code) { msg = code + ' already has a class at this time (' + when(x.d, x.s, x.e) + ').'; return; }
        var other = window.xtFacOf ? window.xtFacOf(doc.code) : [], same = other.filter(function (f) { return mineF.indexOf(f.id) > -1; })[0];
        if (same) msg = same.name + ' already teaches ' + doc.code + ' at this time (' + when(x.d, x.s, x.e) + ').';
      });
    });
    return msg;
  }
  window.xtCheck = function () {
    var m = $('#xtMsg'), sub = $('#xtSub'); if (!m || !sub) return;
    var code = sub.value, d = +$('#xtDay').value, f = $('#xtFrom').value, t = $('#xtTo').value, room = $('#xtRoom').value;
    if (!code || !f || !t || mins(t) <= mins(f)) { m.textContent = ''; m.className = 'small xmsg'; return; }
    var c = slotClash(code, d, f, t, room);
    if (c) { m.textContent = c; m.className = 'small xmsg bad'; }
    else { m.textContent = room.trim() ? 'Room ' + room.trim() + ' is free at this time.' : 'No clash at this time.'; m.className = 'small xmsg ok'; }
  };
  window.xtSlotAdd = async function () {
    var code = $('#xtSub').value; if (!code) { toast('Choose a subject first.'); return; }
    var d = +$('#xtDay').value, f = $('#xtFrom').value, t = $('#xtTo').value;
    if (!f || !t || mins(t) <= mins(f)) { toast('Check the times: the end must be after the start.'); return; }
    try { var fresh = await S.list('/tt'); if (fresh) TT = fresh; } catch (e) { }
    var clash = slotClash(code, d, f, t, $('#xtRoom').value);
    if (clash) { var mm = $('#xtMsg'); if (mm) { mm.textContent = clash; mm.className = 'small xmsg bad'; } toast(clash); log('Blocked a clashing timetable slot for ' + code); return; }
    var doc = ttDoc(code); if (!doc) { doc = { code: code, slots: [] }; TT.push(doc); }
    doc.slots.push({ d: d, s: f, e: t, room: $('#xtRoom').value.trim() });
    await S.put('/tt/' + code, doc); log('Added a timetable slot for ' + code); window.xtTTShow(); toast('Slot added.');
  };
  window.xtSlotDel = async function (code, i) {
    var doc = ttDoc(code); if (!doc) return; doc.slots.splice(i, 1);
    if (doc.slots.length) await S.put('/tt/' + code, doc); else { await S.put('/tt/' + code, null); TT = TT.filter(function (x) { return x.code !== code; }); }
    log('Removed a timetable slot for ' + code); window.xtTTShow();
  };
  async function loadTT() { try { TT = (await S.list('/tt')) || []; } catch (e) { } window.xtTTShow(); if (window.xtCheck) window.xtCheck(); var t = $('#xToday'); if (t && user && user.reg) t.innerHTML = todayInner(db.students.find(function (x) { return x.reg === user.reg; })); }
  function staffTimetable() {
    var v = $('#view .stack') || $('#view'); if (!v || $('#xTT')) return;
    var opts = myCourses().map(function (c) { return '<option value="' + E(c.code) + '">' + E(c.prog) + ' · Sem ' + E(c.sem) + ' · ' + E(c.code) + ' ' + E(c.name) + '</option>'; }).join('');
    v.insertAdjacentHTML('beforeend', '<div class="card" id="xTT"><h3>Class timetable</h3><p class="small">Add the weekly slots for each subject. Students then see their classes for today and can add them to their phone calendar.</p>' +
      '<div class="filters"><select id="xtSub" onchange="xtTTShow()" aria-label="Subject">' + opts + '</select></div><div id="xtSlots"></div>' +
      '<div class="xform"><label>Day <select id="xtDay"><option value="1">Mon</option><option value="2">Tue</option><option value="3">Wed</option><option value="4">Thu</option><option value="5">Fri</option><option value="6">Sat</option></select></label>' +
      '<label>From <input type="time" id="xtFrom" value="09:00"></label><label>To <input type="time" id="xtTo" value="09:50"></label><label>Room <input id="xtRoom" maxlength="12" placeholder="e.g. 34-201"></label><button class="btn sm" onclick="xtSlotAdd()">Add slot</button></div><p id="xtMsg" class="small xmsg" role="status"></p></div>');
    ['xtSub', 'xtDay', 'xtFrom', 'xtTo', 'xtRoom'].forEach(function (i) { var e = $('#' + i); if (e) { e.addEventListener('change', window.xtCheck); e.addEventListener('input', window.xtCheck); } });
    window.xtTTShow(); loadTT();
  }
  function mySlots(st) {
    var codes = subjFor(st).map(function (c) { return c.code; }), out = [];
    TT.forEach(function (doc) { if (codes.indexOf(doc.code) > -1) doc.slots.forEach(function (s) { out.push({ code: doc.code, name: courseName(doc.code), d: s.d, s: s.s, e: s.e, room: s.room }); }); });
    return out;
  }
  function todayInner(st) {
    if (!st) return '';
    var now = new Date(), wd = now.getDay(), nm = now.getHours() * 60 + now.getMinutes(), iso = new Date().toISOString().slice(0, 10);
    var slots = mySlots(st).filter(function (x) { return x.d === wd; }).sort(function (a, b) { return mins(a.s) - mins(b.s); });
    var all = mySlots(st).length;
    if (!all) return '<p class="small">Your teachers have not added a timetable yet.</p>';
    if (!slots.length) return '<p class="small">No classes today (' + DAYS[wd] + ').</p><button class="btn ghost sm" onclick="xtIcs()">Add timetable to my calendar</button>';
    return '<ul class="xlist">' + slots.map(function (x) {
      var state = nm >= mins(x.e) ? 'Done' : nm >= mins(x.s) ? 'Now' : 'Later', rec = db.records.find(function (r) { return r.reg === st.reg && r.course === x.code && r.date === iso; });
      return '<li><span><b>' + E(x.s) + ' to ' + E(x.e) + '</b> ' + E(x.code) + ' <span class="small">' + E(x.name) + (x.room ? ' · Room ' + E(x.room) : '') + '</span></span><span class="xbtns">' + (rec ? '<span class="badge ' + (rec.p ? 'safe' : 'high') + '">' + (rec.p ? 'Present' : 'Absent') + '</span>' : '') + '<span class="badge ' + (state === 'Now' ? 'watch' : 'safe') + '">' + state + '</span></span></li>';
    }).join('') + '</ul><button class="btn ghost sm" onclick="xtIcs()">Add timetable to my calendar</button>';
  }
  function todayCard(st) { return '<div class="card"><h3>Today\'s classes</h3><div id="xToday">' + todayInner(st) + '</div></div>'; }
  window.xtIcs = function () {
    var st = db.students.find(function (x) { return x.reg === user.reg; }); if (!st) return;
    var slots = mySlots(st); if (!slots.length) { toast('No timetable to export yet.'); return; }
    var now = new Date(), Z = now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) + 'T' + pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + 'Z', BY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LPU Attendance Risk Predictor//EN', 'CALSCALE:GREGORIAN'];
    slots.forEach(function (x, i) {
      var d = new Date(); d.setDate(d.getDate() + ((x.d - d.getDay() + 7) % 7)); var day = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
      lines.push('BEGIN:VEVENT', 'UID:' + x.code + '-' + x.d + '-' + x.s.replace(':', '') + '-' + i + '@lpu-attendance', 'DTSTAMP:' + Z, 'DTSTART:' + day + 'T' + x.s.replace(':', '') + '00', 'DTEND:' + day + 'T' + x.e.replace(':', '') + '00', 'RRULE:FREQ=WEEKLY;BYDAY=' + BY[x.d],
        'SUMMARY:' + (x.code + ' ' + x.name).replace(/[,;]/g, ' '), 'LOCATION:' + (x.room ? 'Room ' + x.room : 'LPU'), 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    var blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'lpu-timetable.ics'; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); log('Exported timetable to calendar'); toast('Calendar file downloaded. Open it to add your classes.');
  };

  /* ---------- guided tour ---------- */
  var tour = { i: 0, steps: [], root: null };
  function elOf(sel) { return function () { var e = $(sel); return e ? (e.closest('.card') || e) : null; }; }
  function raw(sel) { return function () { return $(sel); }; }
  function L() { return (window.xtLangNow && window.xtLangNow()) === 'hi'; }
  function tourSteps() {
    var r = user.role, end = { en: ['That is the tour', 'Every screen can be explored on your own now. You can restart this tour any time from the Guided tour button.'], hi: ['टूर पूरा हुआ', 'अब आप हर स्क्रीन खुद देख सकते हैं। Guided tour बटन से इसे कभी भी दोबारा शुरू कर सकते हैं।'] };
    if (r === 'student') return [
      { tab: 'me', el: raw('#view .hero'), en: ['Your status', 'Your attendance, risk level and what to do next, at the top of the page.'], hi: ['आपकी स्थिति', 'आपकी उपस्थिति, जोखिम का स्तर और आगे क्या करना है, पेज के सबसे ऊपर।'] },
      { tab: 'me', el: elOf('#view .xbar'), en: ['Forecast', 'Where your attendance is heading by the end of the semester, and how many classes you need.'], hi: ['पूर्वानुमान', 'सेमेस्टर के अंत तक आपकी उपस्थिति कहाँ पहुँचेगी और कितनी क्लास चाहिए।'] },
      { tab: 'me', el: elOf('#xCode'), en: ['Join a live class', 'Tap Scan QR and point the camera at your teacher\'s screen. The code changes every 30 seconds.'], hi: ['लाइव क्लास में जुड़ें', 'Scan QR दबाएँ और कैमरा शिक्षक की स्क्रीन की ओर रखें। कोड हर 30 सेकंड में बदलता है।'] },
      { tab: 'me', el: elOf('#xToday'), en: ['Today\'s classes', 'Your classes for today, with room numbers, and a button to add the whole timetable to your calendar.'], hi: ['आज की क्लास', 'आज की आपकी क्लास, कमरे के नंबर के साथ, और पूरा टाइमटेबल कैलेंडर में जोड़ने का बटन।'] },
      { tab: 'me', el: elOf('#xStreak'), en: ['Streaks and badges', 'Attend classes in a row and earn badges.'], hi: ['स्ट्रीक और बैज', 'लगातार क्लास में आएँ और बैज कमाएँ।'] },
      { tab: 'me', el: elOf('#xAsk'), en: ['Ask the assistant', 'Ask, for example, how many classes you can miss.'], hi: ['सहायक से पूछें', 'जैसे पूछें कि आप कितनी क्लास छोड़ सकते हैं।'] }, end];
    var staff = [
      { tab: 'students', el: raw('#view .tw'), en: ['Risk for every student', 'Attendance %, status, trend and exactly how many classes are needed to recover.'], hi: ['हर विद्यार्थी का जोखिम', 'उपस्थिति %, स्थिति, रुझान और वापसी के लिए कितनी क्लास चाहिए।'] },
      { tab: 'students', el: raw('#view .filters'), en: ['Search, filter and print', 'Filter the list, export CSV, or print a clean report with names and numbers.'], hi: ['खोजें, फ़िल्टर करें और प्रिंट करें', 'सूची फ़िल्टर करें, CSV निकालें, या नाम और आँकड़ों वाली साफ़ रिपोर्ट प्रिंट करें।'] },
      { tab: 'entry', el: elOf('#xlCourse'), en: ['Live class code', 'A code that changes every 30 seconds. Students scan the QR on their phones, and a location check keeps proxies out.'], hi: ['लाइव क्लास कोड', 'हर 30 सेकंड में बदलने वाला कोड। विद्यार्थी फ़ोन से QR स्कैन करते हैं और लोकेशन जाँच प्रॉक्सी रोकती है।'] },
      { tab: 'entry', el: elOf('#xtSub'), en: ['Timetable', 'Add weekly slots. Students see today\'s classes and can add them to their calendar.'], hi: ['टाइमटेबल', 'साप्ताहिक स्लॉट जोड़ें। विद्यार्थी आज की क्लास देखते हैं और कैलेंडर में जोड़ सकते हैं।'] },
      { tab: 'perf', el: raw('#view .card'), en: ['Performance', 'Attendance, test marks and assignments combined into one simple score.'], hi: ['प्रदर्शन', 'उपस्थिति, टेस्ट के अंक और असाइनमेंट मिलाकर एक आसान स्कोर।'] }];
    if (r === 'faculty') return staff.concat([end]);
    var adminStaff = staff.filter(function (s) { return s.en[0] !== 'Live class code'; });
    return [
      { tab: 'dash', el: raw('#view .hero'), en: ['Early warning, first', 'The portal checks every student and puts the ones who need help right at the top.'], hi: ['सबसे पहले चेतावनी', 'पोर्टल हर विद्यार्थी को जाँचता है और जिन्हें मदद चाहिए उन्हें सबसे ऊपर दिखाता है।'] },
      { tab: 'dash', el: raw('#view .kpi'), en: ['Quick counts', 'Safe, On watch and High risk students at a glance.'], hi: ['एक नज़र में गिनती', 'सुरक्षित, निगरानी में और हाई रिस्क विद्यार्थी एक नज़र में।'] },
      { tab: 'dash', el: raw('#view .xgrid.xt'), en: ['Forecast and sudden drops', 'Who is likely to end the semester short, and who missed 3 classes in a row.'], hi: ['पूर्वानुमान और अचानक गिरावट', 'सेमेस्टर के अंत में किसकी उपस्थिति कम रह सकती है और किसने लगातार 3 क्लास छोड़ीं।'] },
      { tab: 'dash', el: raw('#xSubj'), en: ['Subject-wise and weekly view', 'See which subject is weakest and how attendance moves week by week.'], hi: ['विषय और साप्ताहिक रुझान', 'कौन सा विषय सबसे कमज़ोर है और हर हफ़्ते उपस्थिति कैसे बदल रही है।'] }
    ].concat(adminStaff, [
      { tab: 'faculty', el: raw('#xFacSub'), en: ['Faculty for each subject', 'Choose who teaches every subject. Faculty then mark and see attendance only for their own subjects.'], hi: ['हर विषय के लिए शिक्षक', 'चुनें कि हर विषय कौन पढ़ाता है। फिर शिक्षक सिर्फ़ अपने विषयों की उपस्थिति लगाते और देखते हैं।'] },
      { tab: 'alerts', el: raw('#view .xgrid.xt'), en: ['Alerts and notices', 'Send reminders, and print a shortage notice for a student.'], hi: ['अलर्ट और नोटिस', 'रिमाइंडर भेजें और विद्यार्थी के लिए कम उपस्थिति का नोटिस प्रिंट करें।'] },
      { tab: 'settings', el: elOf('#xAudit'), en: ['Activity log', 'Every important action is recorded, so changes can be traced.'], hi: ['गतिविधि लॉग', 'हर ज़रूरी काम दर्ज होता है, इसलिए बदलाव का पता लगाया जा सकता है।'] }, end]);
  }
  function tourClose() { if (tour.root) { tour.root.remove(); tour.root = null; } removeEventListener('keydown', tourKey); removeEventListener('resize', tourPlace); removeEventListener('scroll', tourPlace, true); }
  function tourKey(e) { if (e.key === 'Escape') tourClose(); else if (e.key === 'ArrowRight') tourGo(1); else if (e.key === 'ArrowLeft') tourGo(-1); }
  function tourGo(dir) { var n = tour.i + dir; if (n < 0) return; if (n >= tour.steps.length) { tourClose(); return; } tourShow(n); }
  function tourShow(i) {
    tour.i = i; var st = tour.steps[i], hi = L(), n = tour.steps.length;
    if (st.tab && tab !== st.tab) go(st.tab);
    var tip = tour.root.querySelector('.xt-tip');
    tip.querySelector('.xt-count').textContent = (hi ? 'चरण ' : 'Step ') + (i + 1) + (hi ? ' / ' : ' of ') + n;
    tip.querySelector('.xt-h').textContent = (hi ? st.hi : st.en)[0]; tip.querySelector('.xt-p').textContent = (hi ? st.hi : st.en)[1];
    tip.querySelector('[data-a=back]').textContent = hi ? 'पीछे' : 'Back'; tip.querySelector('[data-a=back]').disabled = i === 0;
    tip.querySelector('[data-a=next]').textContent = i === n - 1 ? (hi ? 'समाप्त' : 'Finish') : (hi ? 'आगे' : 'Next'); tip.querySelector('[data-a=end]').textContent = hi ? 'बाहर निकलें' : 'Exit';
    tour.root.classList.add('moving');
    setTimeout(function () { var e = st.el ? st.el() : null; tour.target = e; if (e && e.scrollIntoView) e.scrollIntoView({ block: 'center' }); setTimeout(function () { tourPlace(); tour.root && tour.root.classList.remove('moving'); }, 260); }, 700);
  }
  function tourPlace() {
    if (!tour.root) return;
    var sp = tour.root.querySelector('.xt-spot'), tip = tour.root.querySelector('.xt-tip'), e = tour.target, vw = innerWidth, vh = innerHeight, tw = Math.min(vw - 24, 340);
    tip.style.width = tw + 'px';
    if (!e || !e.isConnected) { sp.style.display = 'none'; tip.style.left = Math.max(12, (vw - tw) / 2) + 'px'; tip.style.top = Math.max(12, (vh - tip.offsetHeight) / 2) + 'px'; return; }
    var r = e.getBoundingClientRect(), pd = 8; sp.style.display = 'block';
    sp.style.left = (r.left - pd) + 'px'; sp.style.top = (r.top - pd) + 'px'; sp.style.width = (r.width + 2 * pd) + 'px'; sp.style.height = (r.height + 2 * pd) + 'px';
    var th = tip.offsetHeight, below = r.bottom + pd + 12 + th <= vh, top = below ? r.bottom + pd + 12 : (r.top - pd - 12 - th >= 8 ? r.top - pd - 12 - th : Math.max(8, vh - th - 12));
    var left = Math.min(Math.max(12, r.left), vw - tw - 12); tip.style.left = left + 'px'; tip.style.top = top + 'px';
  }
  window.xtTour = function () {
    if (!user) return; tourClose(); tour.steps = tourSteps();
    var root = document.createElement('div'); root.id = 'xtTour'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Guided tour');
    root.innerHTML = '<div class="xt-spot"></div><div class="xt-tip"><div class="xt-count"></div><b class="xt-h"></b><p class="xt-p"></p><div class="xt-btns"><button type="button" class="btn ghost sm" data-a="back">Back</button><button type="button" class="btn sm" data-a="next">Next</button><button type="button" class="link" data-a="end">Exit</button></div></div>';
    root.addEventListener('click', function (ev) { var a = ev.target.getAttribute && ev.target.getAttribute('data-a'); if (a === 'next') tourGo(1); else if (a === 'back') tourGo(-1); else if (a === 'end') tourClose(); });
    document.body.appendChild(root); tour.root = root; addEventListener('keydown', tourKey); addEventListener('resize', tourPlace); addEventListener('scroll', tourPlace, true);
    log('Started the guided tour'); tourShow(0); if (window.xtLangApply) window.xtLangApply();
  };

  /* ---------- wiring ---------- */
  function ensureFabs() {
    if ($('#xFabs')) return;
    var d = document.createElement('div'); d.id = 'xFabs'; d.className = 'xfabs';
    d.innerHTML = '<button type="button" class="xfab" onclick="xtLang()" id="xLangFab">हिन्दी / English</button><button type="button" class="xfab main" onclick="xtTour()" id="xtTourBtn">Guided tour</button>';
    document.body.appendChild(d);
  }
  function studentMore() {
    var st = db.students.find(function (x) { return x.reg === user.reg; }); if (!st) return;
    $('#view').insertAdjacentHTML('beforeend', '<h3 class="xhead">More for you</h3><div class="xgrid xt">' + todayCard(st) + streakCard(st) + myWeekCard(st) + '</div>');
    loadTT();
  }
  function decorate2() {
    if (!user) return; ensureFabs(); adminEntryTrim();
    if (user.role === 'student' && tab === 'me') studentMore();
    if (user.role === 'admin' && tab === 'dash') $('#view').insertAdjacentHTML('beforeend', analyticsHtml(progCodes(anProg), 'Class attendance', true));
    if (user.role === 'faculty' && tab === 'students') $('#view').insertAdjacentHTML('beforeend', analyticsHtml(myCourses().map(function (c) { return c.code; }), 'Your classes'));
    if (user.role !== 'student' && tab === 'entry') staffTimetable();
    if (user.role === 'admin' && tab === 'faculty') { facAddProgram(); facByProgCard(); facSubjectCard(); }
    if (user.role !== 'student' && tab === 'students') progOverview();
    if (user.role !== 'student' && tab === 'students') subsDecorate();
    if (user.role === 'student' && tab === 'me') facLines();
  }
  var _render2 = window.render;
  window.render = function () { _render2.apply(this, arguments); try { decorate2(); } catch (e) { console.error('more:', e); } if (window.xtLangApply) window.xtLangApply(); };
  ensureFabs();


  /* ---------- faculty for each subject, and subject-wise attendance under the overall % ---------- */
  var fsPrg = '', showSubs = false; window.xtShowSubs = false;
  function facOf(code) { return db.faculty.filter(function (f) { return (f.courses || []).indexOf(code) > -1; }); }
  window.xtFacOf = facOf;
  function facSubjectCard() {
    var progs = Object.keys(db.programs), list = COURSES.filter(function (c) { return !fsPrg || c.prog === fsPrg; });
    var facs = db.faculty.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
    var rows = list.map(function (c) {
      var cur = facOf(c.code), first = cur[0] ? cur[0].id : '', pool = facs.filter(function (f) { return facInProg(f, c.prog) || f.id === first; });
      return '<tr><td><b>' + E(c.code) + '</b> <span class="small">' + E(c.name) + '</span></td><td>' + E(c.prog) + ' · Sem ' + E(c.sem) + '</td><td><select aria-label="Faculty for ' + E(c.code) + '" onchange="xtAssign(\'' + E(c.code) + '\',this.value)"><option value="">Not assigned</option>' +
        pool.map(function (f) { return '<option value="' + E(f.id) + '"' + (f.id === first ? ' selected' : '') + '>' + E(f.name) + ' (' + E(f.id) + ')</option>'; }).join('') + '</select>' + (!pool.length ? '<div class="small">No faculty in this program yet. Add some in "Faculty by program".</div>' : '') + (cur.length > 1 ? '<div class="small">Also: ' + E(cur.slice(1).map(function (f) { return f.name; }).join(', ')) + '</div>' : '') + '</td></tr>';
    }).join('');
    $('#view').insertAdjacentHTML('beforeend', '<div class="card" id="xFacSub" style="margin-top:1rem"><h3>Faculty for each subject</h3><p class="small">Choose who teaches every subject. Only faculty of the same program are listed. Each subject has one faculty, and faculty can mark attendance only for their own subjects.</p>' +
      '<div class="filters"><select aria-label="Program" onchange="xtFsPrg(this.value)"><option value="">All programs</option>' + progs.map(function (p) { return '<option' + (p === fsPrg ? ' selected' : '') + '>' + E(p) + '</option>'; }).join('') + '</select></div>' +
      (facs.length ? '<div class="tw"><table><thead><tr><th>Subject</th><th>Program</th><th>Faculty</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<p class="small">Add a faculty account first, then choose their subjects here.</p>') + '</div>');
  }
  window.xtFsPrg = function (v) { fsPrg = v; render(); };
  window.xtAssign = function (code, id) {
    if (!user || user.role !== 'admin') return;
    db.faculty.forEach(function (f) { f.courses = (f.courses || []).filter(function (c) { return c !== code; }); });
    var f = id && fac(id); if (f) f.courses.push(code);
    save(); log('Assigned ' + code + ' to ' + (f ? f.name : 'nobody')); render(); toast(code + (f ? ' is now taught by ' + f.name + '.' : ' has no faculty now.'));
  };
  function facLines() {
    document.querySelectorAll('#view .subj').forEach(function (card) {
      if (card.querySelector('.xfaci')) return;
      var m = /[A-Z]{2,4}\d{3}/.exec(card.textContent), h = card.querySelector('h3'); if (!m || !h) return;
      var names = facOf(m[0]).map(function (f) { return f.name; }); if (!names.length) return;
      h.insertAdjacentHTML('afterend', '<div class="small xfaci">Faculty: ' + E(names.join(', ')) + '</div>');
    });
  }
  function subsDecorate() {
    var bar = $('#view .filters');
    if (bar && !$('#xSubsBtn')) bar.insertAdjacentHTML('beforeend', '<button class="btn ghost" id="xSubsBtn" type="button" onclick="xtSubsToggle()">' + (showSubs ? 'Hide subject-wise' : 'Show subject-wise') + '</button>');
    if (!showSubs) return;
    var tb = $('#view .tw tbody'); if (!tb) return;
    var cols = document.querySelectorAll('#view .tw thead th').length || 8, mine = user.role === 'faculty' ? myCourses().map(function (c) { return c.code; }) : [];
    Array.prototype.slice.call(tb.querySelectorAll('tr')).forEach(function (tr) {
      var m = /(\d{8})/.exec(tr.textContent), st = m && db.students.find(function (s) { return s.reg === m[1]; }); if (!st) return;
      var chips = subjFor(st).map(function (c) {
        var s = stats(st.reg, c.code); if (!s.held) return '';
        return '<span class="xsc ' + level(s.pct) + (mine.indexOf(c.code) > -1 ? ' mine' : '') + '" title="' + E(c.name) + '">' + E(c.code) + ' <b>' + s.pct.toFixed(0) + '%</b> <i>' + s.att + '/' + s.held + '</i></span>';
      }).join('');
      tr.insertAdjacentHTML('afterend', '<tr class="xsubrow"><td colspan="' + cols + '"><span class="small">Subject-wise:</span> ' + (chips || '<span class="small">No classes recorded yet.</span>') + '</td></tr>');
    });
  }
  window.xtSubsToggle = function () { showSubs = !showSubs; window.xtShowSubs = showSubs; render(); };


  /* ---------- faculty by program ---------- */
  var fpProg = '';
  function facProgsOf(f) {
    var set = {}; (f.progs || []).forEach(function (p) { set[p] = 1; });
    (f.courses || []).forEach(function (code) { var c = COURSES.find(function (x) { return x.code === code; }); if (c) set[c.prog] = 1; });
    return Object.keys(set);
  }
  function facInProg(f, p) { return facProgsOf(f).indexOf(p) > -1; }
  function facByProgCard() {
    var progs = Object.keys(db.programs); if (!progs.length) return;
    if (!fpProg || progs.indexOf(fpProg) < 0) fpProg = progs[0];
    var members = db.faculty.filter(function (f) { return facInProg(f, fpProg); }), others = db.faculty.filter(function (f) { return !facInProg(f, fpProg); });
    var rows = members.map(function (f) {
      var subs = (f.courses || []).filter(function (code) { var c = COURSES.find(function (x) { return x.code === code; }); return c && c.prog === fpProg; });
      var removable = (f.progs || []).indexOf(fpProg) > -1 && !subs.length;
      return '<tr><td><b>' + E(f.name) + '</b> <span class="small">(' + E(f.id) + ')</span></td><td>' + (subs.length ? E(subs.join(', ')) : '<span class="small">No subject yet</span>') + '</td><td>' + (removable ? '<button class="link" onclick="xtFpRemove(\'' + E(f.id) + '\')">Remove from program</button>' : '') + '</td></tr>';
    }).join('');
    $('#view').insertAdjacentHTML('beforeend', '<div class="card" id="xFacProg" style="margin-top:1rem"><h3>Faculty by program</h3><p class="small">Choose a program to see its faculty. A faculty is in a program when you add them here, or when they teach one of its subjects.</p>' +
      '<div class="filters"><select aria-label="Program" onchange="xtFpProg(this.value)">' + progs.map(function (p) { return '<option' + (p === fpProg ? ' selected' : '') + '>' + E(p) + '</option>'; }).join('') + '</select></div>' +
      '<div class="tw"><table><thead><tr><th>Faculty</th><th>Subjects in this program</th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="3"><span class="small">No faculty in this program yet.</span></td></tr>') + '</tbody></table></div>' +
      (others.length ? '<div class="xrow" style="margin-top:.8rem"><label>Add a faculty to this program<select id="xfpAdd"><option value="">Choose faculty</option>' + others.map(function (f) { return '<option value="' + E(f.id) + '">' + E(f.name) + ' (' + E(f.id) + ')</option>'; }).join('') + '</select></label><button class="btn sm" onclick="xtFpAdd()">Add to program</button></div>' : '') + '</div>');
  }
  window.xtFpProg = function (v) { fpProg = v; render(); };
  window.xtFpAdd = function () {
    var id = $('#xfpAdd') && $('#xfpAdd').value, f = id && fac(id); if (!f) { toast('Choose a faculty first.'); return; }
    f.progs = f.progs || []; if (f.progs.indexOf(fpProg) < 0) f.progs.push(fpProg); save(); log('Added ' + f.name + ' to ' + fpProg); render(); toast(f.name + ' added to ' + fpProg + '.');
  };
  window.xtFpRemove = function (id) {
    var f = fac(id); if (!f) return; f.progs = (f.progs || []).filter(function (p) { return p !== fpProg; }); save(); log('Removed ' + f.name + ' from ' + fpProg); render();
  };
  function facAddProgram() {   // the Add faculty form also asks for the program
    var sub = $('#fcSub'), lab = sub && sub.closest('label'); if (!lab || $('#xfcProg')) return;
    lab.insertAdjacentHTML('beforebegin', '<label>Program<select id="xfcProg"><option value="">Choose program</option>' + Object.keys(db.programs).map(function (p) { return '<option>' + E(p) + '</option>'; }).join('') + '</select></label>');
  }
  var _addFac = window.addFaculty;
  if (typeof _addFac === 'function') window.addFaculty = function () {
    var id = (($('#fcId') || {}).value || '').trim().toLowerCase(), pr = ($('#xfcProg') || {}).value, r = _addFac.apply(this, arguments), f = id && fac(id);
    if (f && pr && (f.progs || []).indexOf(pr) < 0) { f.progs = (f.progs || []).concat(pr); save(); render(); }
    return r;
  };

  /* ---------- Students tab: overall attendance of the chosen program, then subject-wise ---------- */
  function scopeStudents() {
    return db.students.filter(function (s) {
      return (user.role !== 'faculty' || myCourses().some(function (c) { return inCourse(c, s); })) && (!f.prog || s.prog === f.prog) && (!f.sem || s.sem == f.sem);
    });
  }
  function progOverview() {
    var bar = $('#view .filters'); if (!bar) return;
    var st = scopeStudents(), title = (f.prog || 'All programs') + (f.sem ? ' · Semester ' + f.sem : '');
    if (!st.length) { bar.insertAdjacentHTML('afterend', '<div class="card" id="xProgView" style="margin:1rem 0"><h3>' + E(title) + '</h3><p class="small">No students here yet.</p></div>'); return; }
    var att = 0, held = 0, cnt = { safe: 0, watch: 0, high: 0 }, regs = {};
    st.forEach(function (s) { var t = stats(s.reg); att += t.att; held += t.held; cnt[level(t.pct)]++; regs[s.reg] = 1; });
    var pct = held ? att / held * 100 : 100, lv = level(pct), body, head;
    if (f.prog) {
      var rows = COURSES.filter(function (c) { return c.prog === f.prog && (!f.sem || c.sem == f.sem); }).map(function (c) {
        var rs = db.records.filter(function (r) { return r.course === c.code && regs[r.reg]; }), a = rs.filter(function (r) { return r.p; }).length;
        return { c: c, held: rs.length, att: a, pct: rs.length ? a / rs.length * 100 : 0 };
      }).filter(function (x) { return x.held > 0; }).sort(function (a, b) { return a.pct - b.pct; });
      head = 'By subject'; body = barList(rows, 'xPvList');
    } else {
      var per = Object.keys(db.programs).map(function (p) {
        var ss = st.filter(function (s) { return s.prog === p; }); if (!ss.length) return null;
        var a = 0, h = 0; ss.forEach(function (s) { var t = stats(s.reg); a += t.att; h += t.held; });
        return { c: { code: p, name: ss.length + (ss.length === 1 ? ' student' : ' students') }, pct: h ? a / h * 100 : 100 };
      }).filter(Boolean).sort(function (a, b) { return a.pct - b.pct; });
      head = 'By program'; body = barList(per, 'xPvList');
    }
    bar.insertAdjacentHTML('afterend', '<div class="card" id="xProgView" style="margin:1rem 0"><div class="xpv-head"><div><span class="lbl">Overall attendance</span><h3>' + E(title) + '</h3></div><div class="xpv-big"><b class="c-' + lv + '">' + pct.toFixed(1) + '%</b><span class="badge ' + lv + '">' + E(LABEL[lv]) + '</span></div></div>' +
      '<p class="small">' + st.length + (st.length === 1 ? ' student' : ' students') + ' · Safe ' + cnt.safe + ' · Watch ' + cnt.watch + ' · High risk ' + cnt.high + '</p><h4 class="xpv-h">' + head + '</h4>' + body + '</div>');
  }

  /* ---------- the admin does not mark attendance, faculty do: this tab keeps only timetable and leave for the admin ---------- */
  function adminEntryTrim() {
    if (!user || user.role !== 'admin') return;
    document.querySelectorAll('#nav button').forEach(function (b) {
      if (!/go\('entry'\)/.test(b.getAttribute('onclick') || '')) return;
      var tn = Array.prototype.find.call(b.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); });
      if (tn && tn.nodeValue.trim() === 'Add attendance') tn.nodeValue = 'Timetable and leave';
    });
    if (tab !== 'entry') return;
    ['#xlCourse', '#eCourse', 'input[type=file]'].forEach(function (s) { var e = $('#view ' + s), c = e && e.closest('.card'); if (c) c.remove(); });
    var h = $('#view .ph h2'), p = $('#view .ph p');
    if (h) h.textContent = 'Timetable and leave'; if (p) p.textContent = 'Approve leave requests and set the class timetable. Faculty mark the attendance.';
  }

  /* ---------- show / hide password ---------- */
  var EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  function addEyes() {
    document.querySelectorAll('input[type=password]:not([data-xeye])').forEach(function (inp) {
      var p = inp.parentElement; if (!p) return;
      inp.setAttribute('data-xeye', '1');
      if (p.tagName === 'LABEL') p.classList.add('xpwp');
      else { var w = document.createElement('span'); w.className = 'xpwwrap'; p.insertBefore(w, inp); w.appendChild(inp); p = w; }
      var b = document.createElement('button'); b.type = 'button'; b.className = 'xeye'; b.setAttribute('aria-label', 'Show password'); b.setAttribute('aria-pressed', 'false'); b.innerHTML = EYE;
      b.addEventListener('click', function (e) {
        e.preventDefault(); var show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.innerHTML = show ? EYE_OFF : EYE;
        b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); b.setAttribute('aria-pressed', show ? 'true' : 'false'); inp.focus();
      });
      inp.insertAdjacentElement('afterend', b);
    });
  }
  function hideAllPasswords() { document.querySelectorAll('input[data-xeye]').forEach(function (i) { if (i.type === 'text') { i.type = 'password'; var b = i.nextElementSibling; if (b && b.classList.contains('xeye')) { b.innerHTML = EYE; b.setAttribute('aria-label', 'Show password'); b.setAttribute('aria-pressed', 'false'); } } }); }
  var _logoutA = window.logout; if (typeof _logoutA === 'function') window.logout = function () { hideAllPasswords(); return _logoutA.apply(this, arguments); };
  var eyeTimer = 0; new MutationObserver(function () { clearTimeout(eyeTimer); eyeTimer = setTimeout(addEyes, 40); }).observe(document.body, { childList: true, subtree: true });
  addEyes();

  /* ---------- Hindi / English ---------- */
  var HI = {"Change theme": "थीम बदलें", "Switch light / dark": "लाइट / डार्क बदलें", "Student Attendance Portal": "विद्यार्थी उपस्थिति पोर्टल", "Attendance Risk Predictor reads class records, works out each student's percentage, and shows exactly how many classes they must attend to get back above the limit.": "अटेंडेंस रिस्क प्रेडिक्टर क्लास के रिकॉर्ड पढ़ता है, हर विद्यार्थी का प्रतिशत निकालता है और ठीक-ठीक बताता है कि सीमा से ऊपर लौटने के लिए कितनी क्लास करनी होंगी।", "Early risk alerts": "जोखिम की जल्द चेतावनी", "Safe, Watch or High risk for every student": "हर विद्यार्थी के लिए सुरक्षित, निगरानी या हाई रिस्क", "Bunk calculator": "बंक कैलकुलेटर", "How many classes can still be missed": "अभी कितनी क्लास छोड़ी जा सकती हैं", "Live on every phone": "हर फ़ोन पर लाइव", "Admin, faculty and students share one database": "एडमिन, शिक्षक और विद्यार्थी एक ही डेटाबेस साझा करते हैं", "Local mode: data stays on this device only.": "लोकल मोड: डेटा सिर्फ़ इसी डिवाइस पर रहता है।", "Sign in": "साइन इन", "Admin": "एडमिन", "Student": "विद्यार्थी", "Faculty": "शिक्षक", "ID": "आईडी", "Password": "पासवर्ड", "New here? Create an account": "नए हैं? खाता बनाएँ", "Forgot your password? Ask the admin to clear it, then create a new one.": "पासवर्ड भूल गए? एडमिन से इसे साफ़ करवाएँ, फिर नया बनाएँ।", "Create account": "खाता बनाएँ", "Full name": "पूरा नाम", "Registration number": "पंजीकरण संख्या", "Program": "कार्यक्रम", "Semester": "सेमेस्टर", "Email (optional)": "ईमेल (वैकल्पिक)", "WhatsApp number (optional)": "व्हाट्सऐप नंबर (वैकल्पिक)", "Email": "ईमेल", "WhatsApp number": "व्हाट्सऐप नंबर", "WhatsApp": "व्हाट्सऐप", "Email and WhatsApp are only used to send you attendance alerts. If you are already on the class list, your program and semester are taken from it.": "ईमेल और व्हाट्सऐप सिर्फ़ उपस्थिति के अलर्ट भेजने में काम आते हैं। अगर आप पहले से क्लास सूची में हैं, तो आपका कार्यक्रम और सेमेस्टर वहीं से लिया जाएगा।", "Email and WhatsApp are required. They are only used to send you attendance alerts. If you are already on the class list, your program and semester are taken from it.": "ईमेल और व्हाट्सऐप ज़रूरी हैं। ये सिर्फ़ उपस्थिति के अलर्ट भेजने में काम आते हैं। अगर आप पहले से क्लास सूची में हैं, तो आपका कार्यक्रम और सेमेस्टर वहीं से लिया जाएगा।", "Email is required.": "ईमेल ज़रूरी है।", "Enter a valid email address.": "सही ईमेल पता लिखें।", "WhatsApp number is required.": "व्हाट्सऐप नंबर ज़रूरी है।", "Enter a valid 10-digit WhatsApp number.": "सही 10 अंकों का व्हाट्सऐप नंबर लिखें।", "Login ID": "लॉगिन आईडी", "Subject codes, separated by commas": "विषय कोड, कॉमा से अलग करके", "The admin has to approve a faculty account before you can sign in.": "साइन इन से पहले एडमिन को शिक्षक खाते को मंज़ूरी देनी होगी।", "Password (at least 6 characters)": "पासवर्ड (कम से कम 6 अक्षर)", "Confirm password": "पासवर्ड दोबारा लिखें", "Back to sign in": "साइन इन पर वापस", "Set up your portal": "अपना पोर्टल सेट करें", "First time here. Create the administrator account. The admin manages students, faculty, programs and subjects.": "पहली बार आए हैं। एडमिन खाता बनाएँ। एडमिन विद्यार्थी, शिक्षक, कार्यक्रम और विषय संभालता है।", "Your name": "आपका नाम", "Add sample students and attendance (for a demo)": "नमूने के विद्यार्थी और उपस्थिति जोड़ें (डेमो के लिए)", "Create admin account": "एडमिन खाता बनाएँ", "Connecting...": "जुड़ रहे हैं...", "Loading the latest data from the server.": "सर्वर से ताज़ा डेटा लोड हो रहा है।", "Sign out": "साइन आउट", "Close": "बंद करें", "Guided tour": "गाइडेड टूर", "@Login ID or registration no.": "लॉगिन आईडी या पंजीकरण संख्या", "@8 digits": "8 अंक", "@10 digits": "10 अंक", "@e.g. CSE326, MTH101": "जैसे CSE326, MTH101", "@Main menu": "मुख्य मेनू", "@Change theme": "थीम बदलें", "@Switch light / dark": "लाइट / डार्क बदलें", "@Role": "भूमिका", "@Account type": "खाते का प्रकार", "@Search name or reg. no.": "नाम या पंजीकरण संख्या खोजें", "@Search": "खोजें", "@Program": "कार्यक्रम", "@Subject": "विषय", "@Semester": "सेमेस्टर", "@Type": "प्रकार", "@e.g. Mid-term 1": "जैसे मिड-टर्म 1", "@Name of the test": "टेस्ट का नाम", "@Maximum marks": "अधिकतम अंक", "@Date": "तारीख", "@marks": "अंक", "@e.g. B.Tech Data Science": "जैसे B.Tech Data Science", "@e.g. CSE401": "जैसे CSE401", "@Allowed distance": "अनुमत दूरी", "@CSV file": "CSV फ़ाइल", "@e.g. 34-201": "जैसे 34-201", "@Student": "विद्यार्थी", "@Students CSV": "विद्यार्थी CSV", "@Backup file": "बैकअप फ़ाइल", "@Or paste backup text here": "या बैकअप टेक्स्ट यहाँ चिपकाएँ", "@or type 1234": "या 1234 लिखें", "@4-digit class code": "4 अंकों का क्लास कोड", "@Short reason": "छोटा कारण", "@e.g. How many classes can I miss?": "जैसे: मैं कितनी क्लास छोड़ सकता हूँ?", "@Question": "सवाल", "@Parent link": "अभिभावक लिंक", "Dashboard": "डैशबोर्ड", "Students": "विद्यार्थी", "Performance": "प्रदर्शन", "Programs": "कार्यक्रम", "Add attendance": "उपस्थिति जोड़ें", "Alerts": "अलर्ट", "Settings": "सेटिंग्स", "Account": "खाता", "My attendance": "मेरी उपस्थिति", "My performance": "मेरा प्रदर्शन", "Attendance overview for every program": "हर कार्यक्रम की उपस्थिति का सार", "Needs attention": "ध्यान चाहिए", "Review high risk students": "हाई रिस्क विद्यार्थियों को देखें", "Average attendance": "औसत उपस्थिति", "Safe": "सुरक्षित", "On watch": "निगरानी में", "High risk": "हाई रिस्क", "Watch": "निगरानी", "Daily attendance trend": "दैनिक उपस्थिति का रुझान", "Risk split": "जोखिम का बँटवारा", "Open": "खोलें", "Average attendance by program": "कार्यक्रम के अनुसार औसत उपस्थिति", "Forecast: likely short by semester end": "पूर्वानुमान: सेमेस्टर के अंत तक कम रह सकती है", "Sudden drop": "अचानक गिरावट", "3 missed in a row": "लगातार 3 छोड़ीं", "Subject-wise attendance": "विषय के अनुसार उपस्थिति", "Weekly trend": "साप्ताहिक रुझान", "Weekly summary": "साप्ताहिक सार", "Show all subjects": "सभी विषय दिखाएँ", "Show fewer": "कम दिखाएँ", "No attendance recorded yet.": "अभी कोई उपस्थिति दर्ज नहीं है।", "Nothing to summarise yet.": "अभी सार बनाने लायक कुछ नहीं।", "Search, sort and filter. Open a student to see history and a what-if forecast. Admins can add, edit and remove students here.": "खोजें, क्रम बदलें और फ़िल्टर करें। इतिहास और 'अगर ऐसा हुआ तो' पूर्वानुमान देखने के लिए किसी विद्यार्थी को खोलें। एडमिन यहाँ विद्यार्थी जोड़, बदल और हटा सकते हैं।", "All": "सभी", "All programs": "सभी कार्यक्रम", "All courses": "सभी विषय", "All semesters": "सभी सेमेस्टर", "Semester 1": "सेमेस्टर 1", "Semester 2": "सेमेस्टर 2", "+ Add student": "+ विद्यार्थी जोड़ें", "Export CSV": "CSV निकालें", "Print report": "रिपोर्ट प्रिंट करें", "Attended": "उपस्थित", "Trend": "रुझान", "Risk": "जोखिम", "Improving": "सुधर रही", "Declining": "गिर रही", "Steady": "स्थिर", "History": "इतिहास", "Edit": "बदलें", "Remove": "हटाएँ", "Marks, assignments and attendance together. These are estimates to help with support, not guaranteed results.": "अंक, असाइनमेंट और उपस्थिति एक साथ। ये मदद के लिए अनुमान हैं, पक्का नतीजा नहीं।", "Enter marks": "अंक भरें", "Test or exam": "टेस्ट या परीक्षा", "Assignment": "असाइनमेंट", "Save marks": "अंक सहेजें", "Class performance": "कक्षा का प्रदर्शन", "Students who need attention come first.": "जिन्हें ध्यान चाहिए वे सबसे पहले।", "Download CSV report": "CSV रिपोर्ट डाउनलोड करें", "Attendance": "उपस्थिति", "Tests": "टेस्ट", "Assignments": "असाइनमेंट", "Score": "स्कोर", "Status": "स्थिति", "Details": "विवरण", "On track": "ठीक चल रहा", "At risk": "जोखिम में", "How the score is worked out": "स्कोर कैसे निकलता है", "Score = 40% attendance + 40% tests + 20% assignments. A part with no data yet is left out and the rest is scaled up. On track is 65 or more, needs attention is 50 to 64, at risk is below 50. It is an estimate from the data entered, not a guarantee of results. All data here is sample data.": "स्कोर = 40% उपस्थिति + 40% टेस्ट + 20% असाइनमेंट। जिस हिस्से का डेटा अभी नहीं है उसे छोड़कर बाकी को बढ़ा लिया जाता है। 65 या अधिक: ठीक चल रहा, 50 से 64: ध्यान चाहिए, 50 से कम: जोखिम में। यह भरे गए डेटा से अनुमान है, नतीजे की गारंटी नहीं। यहाँ का सारा डेटा नमूने का है।", "Programs and subjects": "कार्यक्रम और विषय", "Every program with its semester-wise subjects.": "हर कार्यक्रम और उसके सेमेस्टर के अनुसार विषय।", "remove": "हटाएँ", "Add a program": "कार्यक्रम जोड़ें", "Program name": "कार्यक्रम का नाम", "Add program": "कार्यक्रम जोड़ें", "Add a subject": "विषय जोड़ें", "Subject code": "विषय कोड", "Subject name": "विषय का नाम", "Add subject": "विषय जोड़ें", "Approve requests and manage faculty accounts.": "अनुरोध मंज़ूर करें और शिक्षक खाते संभालें।", "Name": "नाम", "Subjects": "विषय", "No faculty yet.": "अभी कोई शिक्षक नहीं।", "Add faculty": "शिक्षक जोड़ें", "Faculty sign in with the Faculty option. They can only mark attendance and see students for their own subjects.": "शिक्षक \"शिक्षक\" विकल्प से साइन इन करते हैं। वे सिर्फ़ अपने विषयों की उपस्थिति लगा सकते हैं और विद्यार्थी देख सकते हैं।", "Mark one class at a time, or import many rows from a CSV file.": "एक-एक क्लास की उपस्थिति लगाएँ, या CSV फ़ाइल से कई पंक्तियाँ इम्पोर्ट करें।", "Live class code": "लाइव क्लास कोड", "Start a code for one subject while you are in the class and keep this screen open. The code changes every 30 seconds, so a copied code stops working almost at once. With the location check on, only students inside the class area can mark themselves present. You see who joined, when and how far away, and can mark extra names absent. Then close the class to mark everyone else absent.": "क्लास में रहते हुए एक विषय का कोड शुरू करें और यह स्क्रीन खुली रखें। कोड हर 30 सेकंड में बदलता है, इसलिए कॉपी किया हुआ कोड लगभग तुरंत बेकार हो जाता है। लोकेशन जाँच चालू हो तो सिर्फ़ क्लास के इलाके में मौजूद विद्यार्थी खुद को उपस्थित कर सकते हैं। आप देखते हैं कि कौन, कब और कितनी दूर से जुड़ा, और ज़्यादा नाम होने पर उन्हें अनुपस्थित कर सकते हैं। फिर बाकी सबको अनुपस्थित करने के लिए क्लास बंद करें।", "Start code (open 10 minutes)": "कोड शुरू करें (10 मिनट खुला)", "Only students inside the class area": "सिर्फ़ क्लास के इलाके के अंदर के विद्यार्थी", "Radius": "दायरा", "50 m": "50 मी", "100 m": "100 मी", "200 m": "200 मी", "No code running. Pick a subject and start one. Students enter it (or scan the QR) on their own phone.": "कोई कोड नहीं चल रहा। विषय चुनकर शुरू करें। विद्यार्थी अपने फ़ोन पर इसे डालते हैं (या QR स्कैन करते हैं)।", "Close and mark the rest absent": "बंद करें और बाकी को अनुपस्थित करें", "Stop code": "कोड रोकें", "Mark absent": "अनुपस्थित करें", "Joined at": "कब जुड़े", "Distance": "दूरी", "same phone": "वही फ़ोन", "Count the people in the room. If this list is longer, mark the extra names absent.": "कमरे में लोग गिनें। अगर यह सूची लंबी है तो ज़्यादा नाम अनुपस्थित कर दें।", "Nobody has joined yet.": "अभी कोई नहीं जुड़ा।", "Leave requests": "छुट्टी के अनुरोध", "No pending leave requests.": "कोई अनुरोध बाकी नहीं।", "Approve": "मंज़ूर करें", "Reject": "अस्वीकार करें", "Mark a class": "क्लास की उपस्थिति लगाएँ", "Present": "उपस्थित", "Absent": "अनुपस्थित", "Medical leave": "मेडिकल छुट्टी", "Duty leave": "ड्यूटी छुट्टी", "Medical and duty leave count as present.": "मेडिकल और ड्यूटी छुट्टी उपस्थिति गिनी जाती है।", "Save attendance": "उपस्थिति सहेजें", "Import from CSV": "CSV से इम्पोर्ट करें", "One row per student per class:": "हर विद्यार्थी की हर क्लास के लिए एक पंक्ति:", ". Example:": "। उदाहरण:", ". Status is P, A, ML or DL.": "। स्थिति P, A, ML या DL होती है।", "Class timetable": "क्लास टाइमटेबल", "Add the weekly slots for each subject. Students then see their classes for today and can add them to their phone calendar.": "हर विषय के साप्ताहिक स्लॉट जोड़ें। फिर विद्यार्थी आज की क्लास देखते हैं और उन्हें फ़ोन के कैलेंडर में जोड़ सकते हैं।", "No slots yet for this subject.": "इस विषय के लिए अभी कोई स्लॉट नहीं।", "Day": "दिन", "Mon": "सोम", "Tue": "मंगल", "Wed": "बुध", "Thu": "गुरु", "Fri": "शुक्र", "Sat": "शनि", "Sun": "रवि", "From": "से", "To": "तक", "Room": "कमरा", "Add slot": "स्लॉट जोड़ें", "Sudden drop (3 missed in a row)": "अचानक गिरावट (लगातार 3 छोड़ीं)", "Printable shortage notice": "प्रिंट करने लायक कमी का नोटिस", "Print notice": "नोटिस प्रिंट करें", "Students below the limit, with a ready message to send.": "सीमा से नीचे के विद्यार्थी, भेजने के लिए तैयार संदेश के साथ।", "Copy message": "संदेश कॉपी करें", "Mark as notified": "सूचित किया, चिह्नित करें", "Attendance limit, bulk import, backup and server. Add, edit or remove students in the Students tab.": "उपस्थिति सीमा, थोक इम्पोर्ट, बैकअप और सर्वर। विद्यार्थी जोड़ने, बदलने या हटाने के लिए विद्यार्थी टैब खोलें।", "Attendance limit": "उपस्थिति सीमा", "Minimum attendance (%)": "न्यूनतम उपस्थिति (%)", "Clear a student's password": "विद्यार्थी का पासवर्ड साफ़ करें", "Clear password": "पासवर्ड साफ़ करें", "Server": "सर्वर", "No server is set up, so data stays in this browser only. To share data between phones, paste your Firebase Realtime Database URL into the server-url line at the top of index.html.": "कोई सर्वर सेट नहीं है, इसलिए डेटा सिर्फ़ इसी ब्राउज़र में रहता है। फ़ोनों के बीच डेटा साझा करने के लिए index.html के ऊपर server-url वाली लाइन में अपना Firebase Realtime Database URL चिपकाएँ।", "Semester length": "सेमेस्टर की लंबाई", "Planned classes per subject this semester": "इस सेमेस्टर में हर विषय की तय क्लास", "Import students from CSV": "CSV से विद्यार्थी इम्पोर्ट करें", "Columns: name,reg,program,semester,email,whatsapp (the last two are optional). Example: Asha Roy,12615999,BCA,1,asha@example.com,9876543210. Registration numbers have 8 digits.": "कॉलम: name,reg,program,semester,email,whatsapp (आख़िरी दो वैकल्पिक हैं)। उदाहरण: Asha Roy,12615999,BCA,1,asha@example.com,9876543210। पंजीकरण संख्या 8 अंकों की होती है।", "Add sample students and attendance": "नमूने के विद्यार्थी और उपस्थिति जोड़ें", "Backup and restore": "बैकअप और रिस्टोर", "Download backup": "बैकअप डाउनलोड करें", "Copy backup text": "बैकअप टेक्स्ट कॉपी करें", "Restore from pasted text": "चिपकाए टेक्स्ट से रिस्टोर करें", "Danger zone": "ख़तरे का क्षेत्र", "Reset deletes all students, faculty, attendance and accounts, for every phone. It cannot be undone.": "रीसेट हर फ़ोन के लिए सभी विद्यार्थी, शिक्षक, उपस्थिति और खाते मिटा देता है। इसे वापस नहीं किया जा सकता।", "Reset portal (delete everything)": "पोर्टल रीसेट करें (सब कुछ मिटाएँ)", "Activity log": "गतिविधि लॉग", "Nothing recorded yet.": "अभी कुछ दर्ज नहीं हुआ।", "When": "कब", "Who": "किसने", "Action": "क्रिया", "Your sign-in details.": "आपके साइन-इन की जानकारी।", "Profile": "प्रोफ़ाइल", "Your name (shown in the sidebar)": "आपका नाम (साइडबार में दिखता है)", "Login ID (what you type on the sign-in page)": "लॉगिन आईडी (जो आप साइन-इन पेज पर लिखते हैं)", "Login ID: 3 to 20 letters, numbers, dot, dash or underscore. Remember it, because you need it to sign in.": "लॉगिन आईडी: 3 से 20 अक्षर, अंक, बिंदु, डैश या अंडरस्कोर। इसे याद रखें, साइन इन के लिए चाहिए।", "Save profile": "प्रोफ़ाइल सहेजें", "Change password": "पासवर्ड बदलें", "Current password": "मौजूदा पासवर्ड", "New password (at least 6 characters)": "नया पासवर्ड (कम से कम 6 अक्षर)", "Confirm new password": "नया पासवर्ड दोबारा लिखें", "Update password": "पासवर्ड अपडेट करें", "Overall attendance": "कुल उपस्थिति", "Day by day": "दिन-ब-दिन", "Each square is one day. Green: all classes attended. Amber: some missed. Red: all missed. Hover for details.": "हर चौकोर एक दिन है। हरा: सारी क्लास कीं। पीला: कुछ छूटीं। लाल: सब छूटीं। ब्योरे के लिए ऊपर माउस ले जाएँ।", "Recent classes": "हाल की क्लास", "Date": "तारीख", "Course": "विषय", "More tools": "और टूल", "Forecast to semester end": "सेमेस्टर के अंत तक पूर्वानुमान", "My goal": "मेरा लक्ष्य", "Target %": "लक्ष्य %", "Calculate": "निकालें", "Join a live class": "लाइव क्लास में जुड़ें", "Scan QR": "QR स्कैन करें", "Mark me present": "मुझे उपस्थित करें", "Apply for leave": "छुट्टी के लिए आवेदन", "Type": "प्रकार", "Reason": "कारण", "Send request": "अनुरोध भेजें", "No requests yet. Approved leave is filled in automatically when the teacher marks that day.": "अभी कोई अनुरोध नहीं। मंज़ूर छुट्टी उस दिन अपने आप भर जाती है जब शिक्षक उपस्थिति लगाते हैं।", "Ask about my attendance": "अपनी उपस्थिति के बारे में पूछें", "Hi! Ask me how many classes you can miss, or what you need to attend.": "नमस्ते! पूछें कि आप कितनी क्लास छोड़ सकते हैं, या कितनी करनी ज़रूरी हैं।", "Ask": "पूछें", "Answers come from your own numbers using fixed rules, not from an AI model.": "जवाब आपके अपने आँकड़ों से तय नियमों के अनुसार आते हैं, किसी AI मॉडल से नहीं।", "More for you": "आपके लिए और", "Today's classes": "आज की क्लास", "Your teachers have not added a timetable yet.": "आपके शिक्षकों ने अभी टाइमटेबल नहीं जोड़ा है।", "Add timetable to my calendar": "टाइमटेबल मेरे कैलेंडर में जोड़ें", "Now": "अभी", "Later": "बाद में", "Done": "हो गई", "Streaks and badges": "स्ट्रीक और बैज", "classes in a row now": "क्लास लगातार, अभी", "best streak": "सबसे अच्छी स्ट्रीक", "badges": "बैज", "Hover or tap a badge to see how to earn it.": "बैज कैसे मिलता है, देखने के लिए उस पर माउस ले जाएँ या टैप करें।", "My week": "मेरा हफ़्ता", "Parent link": "अभिभावक लिंक", "Give your parents a private link where they can see your attendance, but cannot change anything. Anyone with the link can see it, and you can switch it off at any time.": "अपने अभिभावकों को एक निजी लिंक दें जहाँ वे आपकी उपस्थिति देख सकें, पर कुछ बदल नहीं सकें। लिंक वाला कोई भी इसे देख सकता है, और आप इसे कभी भी बंद कर सकते हैं।", "Create parent link": "अभिभावक लिंक बनाएँ", "Share this link with your parents. It is read only.": "यह लिंक अपने अभिभावकों को भेजें। इसमें सिर्फ़ देखा जा सकता है।", "Copy": "कॉपी करें", "Share on WhatsApp": "व्हाट्सऐप पर भेजें", "Stop sharing": "साझा करना बंद करें", "Attendance, tests and assignments together. An estimate to help you plan, not a guaranteed result.": "उपस्थिति, टेस्ट और असाइनमेंट एक साथ। योजना बनाने में मदद के लिए अनुमान, पक्का नतीजा नहीं।", "Performance score": "प्रदर्शन स्कोर", "Subjects to focus on": "जिन विषयों पर ध्यान दें", "No subject needs urgent attention right now.": "अभी किसी विषय पर तुरंत ध्यान देने की ज़रूरत नहीं।", "Test trend:": "टेस्ट का रुझान:", "The latest test is lower than your earlier ones. Go through its mistakes.": "सबसे ताज़ा टेस्ट पिछले टेस्टों से कम है। उसकी गलतियाँ देख लें।", "Doing well here. Keep the same routine.": "यहाँ अच्छा चल रहा है। यही दिनचर्या रखें।", "On a roll": "लय में", "Hot streak": "जोरदार स्ट्रीक", "Unstoppable": "अजेय", "Perfect week": "परफ़ेक्ट हफ़्ता", "Safe zone": "सुरक्षित क्षेत्र", "Goal reached": "लक्ष्य पूरा", "Full house": "फुल हाउस", "5 classes in a row": "लगातार 5 क्लास", "10 classes in a row": "लगातार 10 क्लास", "20 classes in a row": "लगातार 20 क्लास", "Attend every class in a week (3 or more)": "हफ़्ते की हर क्लास करें (3 या अधिक)", "Attendance trending up": "उपस्थिति बढ़ रही है", "100% with 10 or more classes": "10 या अधिक क्लास में 100%", "WhatsApp: not saved": "व्हाट्सऐप: सहेजा नहीं", "Email: not saved": "ईमेल: सहेजा नहीं"};

  HI['Timetable and leave'] = 'टाइमटेबल और छुट्टी'; HI['Approve leave requests and set the class timetable. Faculty mark the attendance.'] = 'छुट्टी के अनुरोध मंज़ूर करें और क्लास टाइमटेबल सेट करें। उपस्थिति शिक्षक लगाते हैं।';
  HI['Faculty for each subject'] = 'हर विषय के लिए शिक्षक'; HI['Choose who teaches every subject. Each subject has one faculty, and faculty can mark attendance only for their own subjects.'] = 'चुनें कि हर विषय कौन पढ़ाता है। हर विषय का एक शिक्षक होता है, और शिक्षक सिर्फ़ अपने विषयों की उपस्थिति लगा सकते हैं।';
  HI['Not assigned'] = 'तय नहीं'; HI['Subject'] = 'विषय'; HI['Add a faculty account first, then choose their subjects here.'] = 'पहले शिक्षक खाता जोड़ें, फिर यहाँ उनके विषय चुनें।';
  HI['Show subject-wise'] = 'विषय-वार दिखाएँ'; HI['Hide subject-wise'] = 'विषय-वार छिपाएँ'; HI['Subject-wise:'] = 'विषय-वार:'; HI['No classes recorded yet.'] = 'अभी कोई क्लास दर्ज नहीं।';
  HI['Faculty by program'] = 'कार्यक्रम के अनुसार शिक्षक'; HI['Choose a program to see its faculty. A faculty is in a program when you add them here, or when they teach one of its subjects.'] = 'किसी कार्यक्रम के शिक्षक देखने के लिए उसे चुनें। शिक्षक तब कार्यक्रम में माना जाता है जब आप उसे यहाँ जोड़ें, या वह उसका कोई विषय पढ़ाता हो।';
  HI['Faculty'] = 'शिक्षक'; HI['Subjects in this program'] = 'इस कार्यक्रम के विषय'; HI['No subject yet'] = 'अभी कोई विषय नहीं'; HI['Remove from program'] = 'कार्यक्रम से हटाएँ'; HI['No faculty in this program yet.'] = 'इस कार्यक्रम में अभी कोई शिक्षक नहीं।';
  HI['Add a faculty to this program'] = 'इस कार्यक्रम में शिक्षक जोड़ें'; HI['Choose faculty'] = 'शिक्षक चुनें'; HI['Add to program'] = 'कार्यक्रम में जोड़ें'; HI['Choose program'] = 'कार्यक्रम चुनें';
  HI["Choose who teaches every subject. Only faculty of the same program are listed. Each subject has one faculty, and faculty can mark attendance only for their own subjects."] = 'चुनें कि हर विषय कौन पढ़ाता है। सिर्फ़ उसी विषय के कार्यक्रम के शिक्षक दिखते हैं। हर विषय का एक शिक्षक होता है, और शिक्षक सिर्फ़ अपने विषयों की उपस्थिति लगा सकते हैं।';
  HI['By subject'] = 'विषय के अनुसार'; HI['By program'] = 'कार्यक्रम के अनुसार'; HI['No students here yet.'] = 'यहाँ अभी कोई विद्यार्थी नहीं।'; HI['All programs'] = 'सभी कार्यक्रम';
  HI['No clash at this time.'] = 'इस समय कोई टकराव नहीं।';
  HI['@Show password'] = 'पासवर्ड दिखाएँ'; HI['@Hide password'] = 'पासवर्ड छिपाएँ';
  var RX = [
    [/^Room (.+) is occupied by (\S+) \((\w+) (\d\d:\d\d) to (\d\d:\d\d)\)\.$/, function (m) { return 'कमरा ' + m[1] + ' पहले से ' + m[2] + ' के पास है (' + (HI[m[3]] || m[3]) + ' ' + m[4] + ' से ' + m[5] + ')।'; }],
    [/^Room (.+) is free at this time\.$/, function (m) { return 'कमरा ' + m[1] + ' इस समय खाली है।'; }],
    [/^(\S+) already has a class at this time \((\w+) (\d\d:\d\d) to (\d\d:\d\d)\)\.$/, function (m) { return m[1] + ' की इस समय पहले से क्लास है (' + (HI[m[2]] || m[2]) + ' ' + m[3] + ' से ' + m[4] + ')।'; }],
    [/^(.+) already teaches (\S+) at this time \((\w+) (\d\d:\d\d) to (\d\d:\d\d)\)\.$/, function (m) { return m[1] + ' इस समय पहले से ' + m[2] + ' पढ़ा रहे हैं (' + (HI[m[3]] || m[3]) + ' ' + m[4] + ' से ' + m[5] + ')।'; }],
    [/^(.+) · Semester (\d+)$/, function (m) { return (HI[m[1]] || m[1]) + ' · सेमेस्टर ' + m[2]; }],
    [/^([\d.]+)% overall attendance \((\d+) of (\d+) classes\)$/, function (m) { return 'कुल उपस्थिति ' + m[1] + '% (' + m[3] + ' में से ' + m[2] + ' क्लास)'; }],
    [/^(\d+) students? · Safe (\d+) · Watch (\d+) · High risk (\d+)$/, function (m) { return m[1] + ' विद्यार्थी · सुरक्षित ' + m[2] + ' · निगरानी ' + m[3] + ' · हाई रिस्क ' + m[4]; }],
    [/^(\d+) students?$/, function (m) { return m[1] + ' विद्यार्थी'; }],
    [/^Faculty: (.+)$/, function (m) { return 'शिक्षक: ' + m[1]; }],
    [/^Also: (.+)$/, function (m) { return 'साथ में: ' + m[1]; }],
    [/^WhatsApp: (.+)$/, function (m) { return 'व्हाट्सऐप: ' + (m[1] === 'not saved' ? 'सहेजा नहीं' : m[1]); }],
    [/^Email: (.+)$/, function (m) { return 'ईमेल: ' + (m[1] === 'not saved' ? 'सहेजा नहीं' : m[1]); }],
    [/^(\d+) students are at high risk$/, function (m) { return m[1] + ' विद्यार्थी हाई रिस्क पर हैं'; }],
    [/^(\d+) more on watch\. Review them first and send a reminder\.$/, function (m) { return m[1] + ' और निगरानी में हैं। पहले इन्हें देखें और रिमाइंडर भेजें।'; }],
    [/^limit (\d+)%$/, function (m) { return 'सीमा ' + m[1] + '%'; }],
    [/^Safe is (\d+)% or more\. Watch is within (\d+) points below\. High risk is lower than that\.$/, function (m) { return 'सुरक्षित: ' + m[1] + '% या अधिक। निगरानी: उससे ' + m[2] + ' अंक तक नीचे। हाई रिस्क: उससे भी कम।'; }],
    [/^To reach (\d+)%$/, function (m) { return m[1] + '% तक पहुँचने के लिए'; }],
    [/^(\d+) classes?$/, function (m) { return m[1] + ' क्लास'; }],
    [/^Needs (\d+) more classes in a row to reach (\d+)%\.$/, function (m) { return 'लगातार ' + m[1] + ' और क्लास चाहिए, तब ' + m[2] + '% होगा।'; }],
    [/^\((\d+)\) is at ([\d.]+)%$/, function (m) { return '(' + m[1] + ') की उपस्थिति ' + m[2] + '% है'; }],
    [/^now (\d+)%$/, function (m) { return 'अभी ' + m[1] + '%'; }],
    [/^(\d+) students? projected below (\d+)% if the recent pace continues\.$/, function (m) { return m[1] + ' विद्यार्थी के ' + m[2] + '% से नीचे रहने का अनुमान है, अगर हाल की रफ़्तार रही।'; }],
    [/^Nobody is projected below (\d+)%\.$/, function (m) { return 'किसी के ' + m[1] + '% से नीचे रहने का अनुमान नहीं है।'; }],
    [/^Hello, (.+)$/, function (m) { return 'नमस्ते, ' + m[1]; }],
    [/^(\d+) subjects?, (\d+) students?$/, function (m) { return m[1] + ' विषय, ' + m[2] + ' विद्यार्थी'; }],
    [/^(\d+) classes? held$/, function (m) { return m[1] + ' क्लास हुईं'; }],
    [/^(\d+) absences?$/, function (m) { return m[1] + ' अनुपस्थिति'; }],
    [/^Lowest: (.+)$/, function (m) { return 'सबसे कम: ' + m[1]; }],
    [/^Best: (.+)$/, function (m) { return 'सबसे अच्छा: ' + m[1]; }],
    [/^★ (.+)$/, function (m) { return '★ ' + (HI[m[1]] || m[1]); }],
    [/^Sem (\d+) · (.+)$/, function (m) { return 'सेमे. ' + m[1] + ' · ' + m[2]; }],
    [/^(\d+) of (\d+) classes attended\. Right now you can miss (\d+) more classes and stay at (\d+)% or more\. Classes left this semester: (\d+)\. Best case at the end: ([\d.]+)%\.$/, function (m) { return m[2] + ' में से ' + m[1] + ' क्लास में उपस्थित। अभी आप ' + m[3] + ' और क्लास छोड़कर भी ' + m[4] + '% या उससे ऊपर रह सकते हैं। इस सेमेस्टर में बची क्लास: ' + m[5] + '। अंत में सबसे अच्छा नतीजा: ' + m[6] + '%।'; }],
    [/^You are above the (\d+)% limit\. Keep it up\.$/, function (m) { return 'आप ' + m[1] + '% की सीमा से ऊपर हैं। ऐसे ही बने रहें।'; }],
    [/^(\d+)% attendance, (\d+)% tests, (\d+)% assignments\.$/, function (m) { return m[1] + '% उपस्थिति, ' + m[2] + '% टेस्ट, ' + m[3] + '% असाइनमेंट।'; }],
    [/^(Class attendance|Your classes|Your attendance) for the week of (\d\d\/\d\d) was (\d+)%(?:, (up|down) (\d+) points from the week before\.|\.)$/, function (m) { var who = { 'Class attendance': 'कक्षा की उपस्थिति', 'Your classes': 'आपकी कक्षाओं की उपस्थिति', 'Your attendance': 'आपकी उपस्थिति' }[m[1]]; return who + ' हफ़्ते (' + m[2] + ' से शुरू) में ' + m[3] + '% रही' + (m[4] ? ', पिछले हफ़्ते से ' + m[5] + ' अंक ' + (m[4] === 'up' ? 'ऊपर।' : 'नीचे।') : '।'); }],
    [/^At your recent pace \((\d+)% of your last classes\) you are heading for about ([\d.]+)% by the end of the semester, (above|below) the (\d+)% limit\. (.*)$/, function (m) {
      var r = m[5], t = r.match(/^To finish at (\d+)% you need to attend at least (\d+) of the next (\d+) classes\.$/), u = r.match(/^Even if you attend all (\d+) remaining classes, the best you can reach is ([\d.]+)%\.$/);
      var tail = /^You are already safe/.test(r) ? 'आप पूरे सेमेस्टर के लिए पहले ही सुरक्षित हैं, चाहे आगे क्लास न भी करें।' : t ? t[1] + '% पर पहुँचने के लिए अगली ' + t[3] + ' में से कम से कम ' + t[2] + ' क्लास करनी होंगी।' : u ? 'बची हुई सारी ' + u[1] + ' क्लास करने पर भी ज़्यादा से ज़्यादा ' + u[2] + '% तक पहुँचेंगे।' : r;
      return 'आपकी हाल की रफ़्तार (पिछली क्लास का ' + m[1] + '%) से सेमेस्टर के अंत तक लगभग ' + m[2] + '% रहेगी, जो ' + m[4] + '% की सीमा से ' + (m[3] === 'above' ? 'ऊपर' : 'नीचे') + ' है। ' + tail; }],
    [/^You are above (\d+)%\. You can still miss (\d+) classes and stay there\.$/, function (m) { return 'आप ' + m[1] + '% से ऊपर हैं। आप अभी ' + m[2] + ' क्लास और छोड़ सकते हैं और वहीं बने रहेंगे।'; }],
    [/^To reach (\d+)% you must attend the next (\d+) classes in a row\.(?: Only (\d+) classes are left, so (\d+)% is not reachable this semester \(best possible ([\d.]+)%\)\.)?$/, function (m) { return m[1] + '% तक पहुँचने के लिए लगातार अगली ' + m[2] + ' क्लास करनी होंगी।' + (m[3] ? ' सिर्फ़ ' + m[3] + ' क्लास बची हैं, इसलिए इस सेमेस्टर में ' + m[4] + '% संभव नहीं (सबसे अच्छा ' + m[5] + '%)।' : ''); }],
    [/^Tap Scan QR and point your camera at the QR on the teacher's screen, or type the 4-digit code\. The code changes every 30 seconds, so sign in before class and keep this page open\. Your phone may ask for camera and location access\. Location is checked once and not saved\.( Code from the QR link is filled in\.)?$/, function (m) { return 'QR स्कैन करें दबाएँ और कैमरा शिक्षक की स्क्रीन के QR की ओर रखें, या 4 अंकों का कोड लिखें। कोड हर 30 सेकंड में बदलता है, इसलिए क्लास से पहले साइन इन करके यह पेज खुला रखें। फ़ोन कैमरा और लोकेशन की अनुमति माँग सकता है। लोकेशन एक बार जाँची जाती है और सहेजी नहीं जाती।' + (m[1] ? ' QR लिंक का कोड भर दिया गया है।' : ''); }]
  ];
  var LANG = (function () { try { return localStorage.getItem('abp_hn_lang') === 'hi' ? 'hi' : 'en'; } catch (e) { return 'en'; } })();
  window.xtLangNow = function () { return LANG; };
  var HERO_EN = 'Catch low attendance while there is still time to fix it.', HERO_HI = 'कम उपस्थिति तब पकड़ें, जब उसे सुधारने का समय अभी बाकी है।';
  var savedTxt = new Map(), savedEl = new Map(), savedAttr = [], h1Saved = null, mo = null, timer = 0;
  function trText(s) {
    var t = String(s).replace(/\s+/g, ' ').trim(); if (!t) return null;
    if (HI[t] !== undefined) return HI[t];
    for (var i = 0; i < RX.length; i++) { var m = RX[i][0].exec(t); if (m) return RX[i][1](m); }
    return null;
  }
  function skipNode(n) { var p = n.parentElement; return !p || /^(SCRIPT|STYLE|TEXTAREA|NOSCRIPT)$/.test(p.tagName) || !!p.closest('#printReport,#bgfx'); }
  function applyAll() {
    if (LANG !== 'hi') return;
    if (mo) mo.disconnect();
    try {
      var h1 = $('.pitch h1');
      if (h1 && h1.getAttribute('data-xhi') !== '1') { h1Saved = h1.innerHTML; h1.setAttribute('data-xhi', '1'); h1.innerHTML = HERO_HI.split(' ').map(function (w, i) { return '<span class="w" aria-hidden="true" style="--i:' + i + '">' + w + '</span>'; }).join(' '); h1.setAttribute('aria-label', HERO_HI); }
      document.querySelectorAll('p,.small').forEach(function (el) {
        if (!el.children.length || savedEl.has(el) || el.closest('#printReport,#bgfx')) return;
        var h = trText(el.textContent); if (h) { savedEl.set(el, el.innerHTML); el.textContent = h; }
      });
      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n, nodes = [];
      while ((n = w.nextNode())) nodes.push(n);
      nodes.forEach(function (n) {
        if (skipNode(n)) return;
        var rec = savedTxt.get(n); if (rec && rec.t === n.nodeValue) return;
        var v = n.nodeValue, t = trText(v); if (t === null) return;
        var nv = v.match(/^\s*/)[0] + t + v.match(/\s*$/)[0]; savedTxt.set(n, { o: v, t: nv }); n.nodeValue = nv;
      });
      document.querySelectorAll('[placeholder],[aria-label],[title]').forEach(function (el) {
        ['placeholder', 'aria-label', 'title'].forEach(function (a) {
          var v = el.getAttribute(a); if (!v) return; var h = HI['@' + v]; if (h === undefined) h = HI[v];
          if (h !== undefined) { savedAttr.push({ el: el, a: a, o: v }); el.setAttribute(a, h); }
        });
      });
    } finally { if (mo) mo.observe(document.body, { childList: true, subtree: true, characterData: true }); }
  }
  function restoreAll() {
    if (mo) mo.disconnect();
    try {
      var h1 = $('.pitch h1'); if (h1 && h1.getAttribute('data-xhi') === '1') { h1.innerHTML = h1Saved; h1.removeAttribute('data-xhi'); h1.setAttribute('aria-label', HERO_EN); }
      savedEl.forEach(function (h, el) { if (el.isConnected) el.innerHTML = h; }); savedEl.clear();
      savedTxt.forEach(function (r, n) { if (n.isConnected && n.nodeValue === r.t) n.nodeValue = r.o; }); savedTxt.clear();
      savedAttr.forEach(function (x) { if (x.el.isConnected) x.el.setAttribute(x.a, x.o); }); savedAttr = [];
    } finally { if (mo) mo.observe(document.body, { childList: true, subtree: true, characterData: true }); }
  }
  window.xtLangApply = function () { if (LANG === 'hi') applyAll(); };
  window.xtLang = function () {
    LANG = LANG === 'hi' ? 'en' : 'hi'; try { localStorage.setItem('abp_hn_lang', LANG); } catch (e) { }
    document.documentElement.lang = LANG === 'hi' ? 'hi' : 'en';
    if (LANG === 'hi') applyAll(); else restoreAll();
    if (window.xtParentRedraw) { window.xtParentRedraw(); if (LANG === 'hi') applyAll(); }
  };
  mo = new MutationObserver(function () { if (LANG !== 'hi') return; clearTimeout(timer); timer = setTimeout(applyAll, 70); });
  mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  (function () {
    var bar = $('.tbar');
    if (bar && !$('#xLangTop')) { var b = document.createElement('button'); b.className = 'link'; b.id = 'xLangTop'; b.type = 'button'; b.textContent = 'हिन्दी / English'; b.onclick = window.xtLang; bar.appendChild(b); }
    document.documentElement.lang = LANG === 'hi' ? 'hi' : 'en'; if (LANG === 'hi') applyAll();
  })();
})();
