// Room-by-room admission, care plan and behavioral/SI checks. Stays in this browser; no network requests.
(function () {
  var STORE = 'daily_rooms_v1' + (window.DEMO || ''), HOURS = 12;
  var ONCE = [['adm', 'Admission documentation complete'], ['molst', 'MOLST / code status correct']];
  var DAILY = [['interv', 'Care plan has interventions'], ['review', 'Care plan reviewed today'], ['weight', 'Daily weight done']];
  var SPECIMENS = ['Urine', 'Stool', 'Sputum', 'Blood culture', 'Swab', 'Blood', 'Other'];
  var SI = [['cssr', 'CSSR'], ['order', '1:1 order'], ['log', 'Sitter log'], ['sight', 'Patient in sight, sitter not distracted'], ['belong', 'Belongings secured'],
    ['reassess', 'Re-assessments'], ['vitals', 'Vitals'], ['restraint', 'Restraints'], ['bert', 'BERT'], ['dc', "1:1 D/C'd"]];
  var BEDS = {
    '3B': '02-01 02-02 03-02 04-01 05-01 05-02 06-01 07-01 08-01 09-01 10-01 11-01 12-01 12-02 14-01 14-02 15-01 16-01 17-01 17-02 18-01 18-02 19-01'.split(' '),
    '3C': '03-01 03-02 04-01 04-02 05-01 06-02 07-01 07-02 08-01 09-01 10-01 10-02 11-01 12-01 14-01'.split(' ')
  };
  // "3-2" and "03-02" are the same bed.
  function norm(x) { return String(x).split('-').map(Number).join('-'); }
  var picked = '';
  var $ = function (id) { return document.getElementById(id); };
  function pad(n) { return String(n).padStart(2, '0'); }
  function day(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function local(d) { return day(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function nice(ms) { var d = new Date(ms); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + pad(d.getMinutes()); }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function save(s) { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) { alert('This browser could not save. Turn off private browsing.'); } }

  // Care plan: 'ontime', 'late', 'overdue' (not started, past due) or 'pending'.
  function plan(r, now) {
    if (!r.arrived) return 'none'; // already on the unit: no admission clock
    var due = r.arrived + HOURS * 3600000;
    if (r.started) return r.started <= due ? 'ontime' : 'late';
    return now > due ? 'overdue' : 'pending';
  }
  function checks(r, now) {
    var out = ONCE.map(function (c) { return [c[1], r.once[c[0]]]; });
    var p = plan(r, now);
    if (p !== 'pending' && p !== 'none') out.push(['Care plan started within ' + HOURS + ' h', p === 'ontime' ? 'y' : 'n']);
    DAILY.forEach(function (c) { out.push([c[1], r.daily[c[0]]]); });
    if (r.si) SI.forEach(function (c) { out.push(['SI: ' + c[1], r.daily['si_' + c[0]]]); });
    (r.specimens || []).forEach(function (x) { out.push([x.what + ' specimen collected (ordered ' + nice(x.ordered) + ')', x.collected ? 'y' : 'n']); });
    return out.filter(function (c) { return c[1] !== 'na'; });
  }
  function tally(list, now) {
    var t = { done: 0, total: 0 };
    list.forEach(function (r) { checks(r, now).forEach(function (c) { t.total++; if (c[1] === 'y') t.done++; }); });
    return t;
  }
  function totals(s, now) { var t = tally(s.rooms, now); return { done: t.done + s.gone.done, total: t.total + s.gone.total }; }
  function pct(t) { return t.total ? Math.round(100 * t.done / t.total) + '%' : '–'; }

  function load() {
    var s; try { s = JSON.parse(localStorage.getItem(STORE)); } catch (e) {}
    var today = day(new Date());
    s = s || { day: today, rooms: [], history: [], gone: { done: 0, total: 0 } };
    if (s.day !== today) {
      var end = new Date(s.day + 'T23:59:59').getTime(), t = totals(s, end);
      if (t.total) s.history.unshift({ day: s.day, done: t.done, total: t.total });
      s.history = s.history.slice(0, 90);
      s.rooms.forEach(function (r) { r.daily = {}; r.specimens = (r.specimens || []).filter(function (x) { return !x.collected; }); });
      s.gone = { done: 0, total: 0 }; s.day = today; save(s);
    }
    return s;
  }
  function change(id, fn) { var s = load(); s.rooms.forEach(function (r) { if (r.id === id) fn(r); }); save(s); render(); }
  function name(r) { return r.unit + ' ' + r.room; }

  function mark(box, r, group, key, label, allowNA) {
    var row = el('div', null, 'check'); row.appendChild(el('span', label));
    var opts = [['y', 'Yes'], ['n', 'No']]; if (allowNA) opts.push(['na', 'N/A']);
    opts.forEach(function (o) {
      var b = el('button', o[1], r[group][key] === o[0] ? 'on' : ''); b.dataset.s = o[0];
      b.onclick = function () { change(r.id, function (x) { x[group][key] = x[group][key] === o[0] ? '' : o[0]; }); };
      row.appendChild(b);
    });
    box.appendChild(row);
    if (r[group][key] === 'n') box.appendChild(window.coaching.control({ key: r.id + '|' + key + '|' + (group === 'daily' ? day(new Date()) : 'once'), unit: r.unit, tag: label, type: /^si_/.test(key) ? 'behavioral' : 'chart' }));
  }

  function specimens(box, r, now) {
    box.appendChild(el('h3', 'Specimens'));
    (r.specimens || []).forEach(function (x) {
      var row = el('div', null, 'check');
      row.appendChild(el('span', x.what + ' · ordered ' + nice(x.ordered) + (x.collected ? ' · collected ' + nice(x.collected) : ' · NOT collected, ' + Math.max(0, Math.floor((now - x.ordered) / 3600000)) + ' h'), x.collected ? 'good' : 'bad'));
      var got = el('button', x.collected ? 'Undo' : 'Collected');
      got.onclick = function () { change(r.id, function (y) { y.specimens.forEach(function (z) { if (z.id === x.id) z.collected = z.collected ? 0 : Date.now(); }); }); };
      var rm = el('button', 'Remove');
      rm.onclick = function () { change(r.id, function (y) { y.specimens = y.specimens.filter(function (z) { return z.id !== x.id; }); }); };
      row.appendChild(got); row.appendChild(rm); box.appendChild(row);
      if (!x.collected) box.appendChild(window.coaching.control({ key: r.id + '|spec|' + x.id, unit: r.unit, tag: x.what + ' specimen not collected', type: 'chart' }));
    });
    var bar = el('div', null, 'bar'), what = el('select'), when = el('input'), add = el('button', 'Add specimen');
    what.setAttribute('aria-label', 'Specimen type'); SPECIMENS.forEach(function (n) { what.appendChild(new Option(n, n)); });
    when.type = 'datetime-local'; when.value = local(new Date(now)); when.setAttribute('aria-label', 'Ordered date and time');
    add.onclick = function () {
      var ordered = new Date(when.value).getTime(); if (!ordered) return alert('Enter the ordered date and time.');
      change(r.id, function (y) { (y.specimens = y.specimens || []).push({ id: String(Date.now()), what: what.value, ordered: ordered, collected: 0 }); });
    };
    bar.appendChild(what); bar.appendChild(el('span', 'ordered', 'meta')); bar.appendChild(when); bar.appendChild(add); box.appendChild(bar);
  }

  function card(r, now) {
    var p = plan(r, now), list = checks(r, now), left = list.filter(function (c) { return c[1] !== 'y'; }).length;
    var box = el('div', null, 'item' + (p === 'overdue' || r.si ? ' urgent' : ''));
    var head = el('div'); head.appendChild(el('strong', name(r))); head.appendChild(el('span', (r.si ? ' · SI / Behavioral' : '') + (r.arrived ? ' · hit floor ' + nice(r.arrived) : ' · already on unit'), 'meta')); box.appendChild(head);
    if (p !== 'none') {
      var due = r.arrived + HOURS * 3600000;
      var text = { ontime: 'Care plan started on time (' + nice(r.started) + ')', late: 'Care plan started LATE (' + nice(r.started) + ', due ' + nice(due) + ')',
        overdue: 'Care plan OVERDUE since ' + nice(due), pending: 'Care plan due ' + nice(due) + ' (' + Math.ceil((due - now) / 3600000) + ' h left)' }[p];
      box.appendChild(el('div', text, p === 'ontime' ? 'good' : p === 'pending' ? 'meta' : 'bad'));
      if (p === 'late' || p === 'overdue') box.appendChild(window.coaching.control({ key: r.id + '|careplan', unit: r.unit, tag: 'Care plan not started within ' + HOURS + ' hours', type: 'chart' }));
      var bar = el('div', null, 'bar');
      if (!r.started) {
        var when = el('input'); when.type = 'datetime-local'; when.value = local(new Date(now)); when.setAttribute('aria-label', 'Care plan start time');
        var go = el('button', 'Care plan started');
        go.onclick = function () { var v = new Date(when.value).getTime(); if (v) change(r.id, function (x) { x.started = v; }); };
        bar.appendChild(when); bar.appendChild(go);
      } else {
        var undo = el('button', 'Undo start time'); undo.onclick = function () { change(r.id, function (x) { x.started = 0; }); }; bar.appendChild(undo);
      }
      box.appendChild(bar);
    }
    ONCE.forEach(function (c) { mark(box, r, 'once', c[0], c[1]); });
    DAILY.forEach(function (c) { mark(box, r, 'daily', c[0], c[1], c[0] === 'weight'); });
    specimens(box, r, now);
    if (r.si) { box.appendChild(el('h3', 'Behavioral / SI audit (today)')); SI.forEach(function (c) { mark(box, r, 'daily', 'si_' + c[0], c[1], true); }); }
    box.appendChild(el('div', left ? left + ' still open or No' : 'All checks complete', left ? 'meta' : 'good'));
    var foot = el('div', null, 'bar');
    var si = el('button', r.si ? 'Stop SI audit' : 'Add SI audit'); si.onclick = function () { change(r.id, function (x) { x.si = !x.si; }); };
    var out = el('button', 'Discharged / transferred');
    out.onclick = function () {
      if (!confirm('Remove ' + name(r) + '?')) return;
      var s = load(), gone = s.rooms.filter(function (x) { return x.id === r.id; }), t = tally(gone, Date.now());
      s.gone.done += t.done; s.gone.total += t.total; s.rooms = s.rooms.filter(function (x) { return x.id !== r.id; }); save(s); render();
    };
    var del = el('button', 'Entered in error'); del.onclick = function () { if (!confirm('Delete ' + name(r) + ' without scoring it?')) return; var s = load(); s.rooms = s.rooms.filter(function (x) { return x.id !== r.id; }); save(s); render(); };
    foot.appendChild(si); foot.appendChild(out); foot.appendChild(del); box.appendChild(foot);
    return box;
  }

  function render() {
    var s = load(), now = Date.now(), t = totals(s, now);
    beds(s);
    $('rscore').textContent = pct(t);
    $('rcounts').textContent = t.done + ' of ' + t.total + ' checks · ' + s.rooms.length + ' rooms · ' + s.rooms.filter(function (r) { return plan(r, now) === 'overdue'; }).length + ' care plans overdue';
    var list = $('rooms'); list.textContent = '';
    var rank = function (r) { return (plan(r, now) === 'overdue' ? 2 : 0) + (r.si ? 1 : 0); };
    s.rooms.slice().sort(function (a, b) { return rank(b) - rank(a) || name(a).localeCompare(name(b), undefined, { numeric: true }); }).forEach(function (r) { var c = card(r, now); c.id = 'room-' + r.id; list.appendChild(c); });
    if (!s.rooms.length) list.appendChild(el('p', 'No rooms yet. Tap a bed above.', 'meta'));
    var table = $('rhistory'); table.textContent = '';
    [['Day', 'Checks', 'Score']].concat(s.history.slice(0, 30).map(function (h) { return [h.day, h.done + ' of ' + h.total, pct(h)]; })).forEach(function (row, i) {
      var tr = el('tr'); row.forEach(function (c) { tr.appendChild(el(i ? 'td' : 'th', c)); }); table.appendChild(tr);
    });
  }

  function add(admission) {
    var arrived = admission ? new Date($('arrived').value).getTime() : 0;
    if (admission && !arrived) return alert('Enter when the patient hit the floor.');
    var s = load(), unit = $('unit').value;
    s.rooms.push({ id: String(Date.now()), unit: unit, room: picked, arrived: arrived, started: 0, si: $('si').checked, once: {}, daily: {} });
    save(s); picked = ''; $('si').checked = false; render();
  }
  function listed(s, bed) { return s.rooms.filter(function (r) { return r.unit === $('unit').value && norm(r.room) === norm(bed); })[0]; }
  function pick(bed) {
    var s = load(), have = listed(s, bed);
    if (have) { var card = document.getElementById('room-' + have.id); if (card) card.scrollIntoView(); return; }
    picked = bed; $('arrived').value = local(new Date()); beds(s);
  }
  function beds(s) {
    var grid = $('beds'), unit = $('unit').value; grid.textContent = '';
    BEDS[unit].forEach(function (bed) {
      var b = el('button', bed, listed(s, bed) ? 'added' : picked === bed ? 'sel' : ''); b.onclick = function () { pick(bed); }; grid.appendChild(b);
    });
    var other = el('button', 'Other');
    other.onclick = function () {
      var v = (prompt('Bed number, like 03-01') || '').trim();
      if (!v) return;
      if (!/^\d{1,2}(-0?[12])?$/.test(v)) return alert('Enter the bed number only, like 03-01.');
      pick(v);
    };
    grid.appendChild(other);
    $('newbed').hidden = !picked;
    $('picked').textContent = picked ? unit + ' ' + picked : '';
  }
  $('unit').onchange = function () { picked = ''; render(); };
  $('addAdmit').onclick = function () { add(true); };
  $('addHere').onclick = function () { add(false); };
  window.roomSummary = function () {
    var s = load(), now = Date.now(), t = totals(s, now);
    if (!t.total && !s.rooms.length) return '';
    return 'Room checks: ' + t.done + ' of ' + t.total + ' done (' + pct(t) + ')\n' + s.rooms.map(function (r) {
      var open = checks(r, now).filter(function (c) { return c[1] !== 'y'; }).map(function (c) { return c[0] + (c[1] === 'n' ? '' : ' (not checked)'); });
      return open.length ? '- ' + name(r) + ': ' + open.join('; ') : '';
    }).filter(Boolean).join('\n');
  };
  $('rcopy').onclick = function () {
    var out = window.roomSummary() || 'No rooms listed.';
    navigator.clipboard.writeText(out).then(function () { alert('Summary copied.'); }, function () { prompt('Copy this:', out); });
  };
  function tab(rooms) {
    $('tabRooms').hidden = !rooms; $('tabNote').hidden = rooms;
    $('btnRooms').className = rooms ? 'sel' : ''; $('btnNote').className = rooms ? '' : 'sel';
    if (rooms) render();
    try { localStorage.setItem('daily_tab', rooms ? 'rooms' : 'note'); } catch (e) {}
  }
  $('btnRooms').onclick = function () { tab(true); };
  $('btnNote').onclick = function () { tab(false); };
  document.addEventListener('visibilitychange', function () { if (!document.hidden) render(); });
  setInterval(function () { if (!$('tabRooms').hidden && !/INPUT|SELECT/.test(document.activeElement.tagName)) render(); }, 60000);
  render();
  var last; try { last = localStorage.getItem('daily_tab'); } catch (e) {}
  tab(last === 'rooms');
})();
