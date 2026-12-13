// Room-by-room admission, care plan and behavioral/SI checks. Stays in this browser; no network requests.
(function () {
  var STORE = 'daily_rooms_v1' + (window.DEMO || ''), HOURS = 12;
  var ONCE = [['adm', 'Admission documentation complete'], ['molst', 'MOLST / code status correct']];
  var DAILY = [['interv', 'Care plan has interventions'], ['review', 'Care plan reviewed today'], ['weight', 'Daily weight done']];
  var SPECIMENS = ['Urine', 'Stool', 'Sputum', 'Blood culture', 'Swab', 'Blood', 'Other'];
  // Items and answer choices match the Smartsheet "Inpatient Behavior Health Audits" and "Inpatient Sitter Audits".
  // The third value is true where the sheet allows N/A.
  var SI = [['cssr', 'CSSR', true], ['order', '1:1 order', true], ['log', 'Sitter log', true], ['belong', 'Belongings'], ['reassess', 'Re-assessments'],
    ['dc', "1:1 D/C'd", true], ['vitals', 'Vitals'], ['restraint', 'Restraints'], ['bert', 'BERT']];
  var SIT = [['sight', 'Sight of patient'], ['distract', 'Free of distractions'], ['food', 'Free of food / uncovered drinks'], ['unsafe', 'Unsafe items removed'],
    ['scrubs', 'Paper scrubs'], ['tips', 'Sitter quick tips', true], ['log', 'Sitter log complete'], ['checklist', 'Patient safety checklist complete']];
  // Central line items follow the bundle points in Command Center's education sheet; Foley items its huddle topic.
  var FOLEY = [['order', 'Order in place'], ['ind', 'Still needed (reviewed today)'], ['peri', 'Peri-care done twice'], ['bag', 'Bag below bladder, off floor'], ['secure', 'Catheter secured']];
  // Reasons follow the CDC list of appropriate uses. The last two count as a miss.
  var REASONS = [['retention', 'Acute retention / blockage'], ['output', 'Strict output, critically ill'], ['periop', 'Surgery / procedure'],
    ['wound', 'Open sacral or perineal wound, incontinent'], ['immobile', 'Must stay immobile (spine or pelvic injury)'], ['comfort', 'Comfort / end of life'],
    ['irrigate', 'Bladder irrigation or medication'], ['urology', 'Chronic or urology-placed catheter'],
    ['other', 'Not an approved reason'], ['none', 'No reason documented']];
  function badReason(r) { return r.foley && (r.foleyReason === 'other' || r.foleyReason === 'none'); }
  var need = ['need', 'Still needed (reviewed today)'], dress = ['dress', 'Dressing intact, dated, within 7 days'], caps = ['caps', 'Caps changed within 96 h', true], chg = ['chg', 'CHG bath today'];
  var LINES = {
    picc: ['PICC line', [need, dress, caps, chg, ['arm', 'No BP or sticks in that arm']]],
    hd: ['HD catheter', [need, dress, ['hdonly', 'Capped, not used for meds or draws'], chg]],
    port: ['Mediport, accessed', [need, dress, ['needle', 'Access needle changed within 7 days'], caps, chg]],
    portoff: ['Port, not accessed', [['site', 'Site intact, no redness or swelling'], ['flush', 'Flush up to date', true]]],
    cvc: ['Other central line', [need, dress, caps, chg]]
  };
  function linesOf(r) { return r.lines || (r.line ? ['cvc'] : []); }
  // Reassessment windows from the Audit Tracker's pain standard: 60 minutes after oral, 30 after IV.
  var ROUTES = { po: ['PO', 60], iv: ['IV', 30] };
  function painDue(d) { return d.given + ROUTES[d.route][1] * 60000; }
  function painText(d) { return '(' + ROUTES[d.route][0] + ' given ' + nice(d.given) + ')'; }
  function painResult(d, now) { return d.done ? (d.done <= painDue(d) ? 'y' : 'n') : now > painDue(d) ? 'n' : ''; }
  function hasSitter(r) { return r.sitter === undefined ? !!r.si : r.sitter; }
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
  var MOLST_WHY = [['unsigned', 'Not signed'], ['sticker', 'Has a patient sticker (not allowed)'], ['page3', 'Page 3 needs updating'], ['week', 'Inpatient over 7 days, review due'], ['other', 'Other']];
  function withWhy(r, key, label) {
    if (key !== 'molst' || r.once.molst !== 'n' || !(r.molstWhy || []).length) return label;
    return label + ' - ' + MOLST_WHY.filter(function (w) { return r.molstWhy.indexOf(w[0]) >= 0; }).map(function (w) { return w[1].toLowerCase(); }).join(', ');
  }
  // Page 3 comes due again 7 days after it was last marked good, or 7 days after the patient hit the floor.
  function molstDue(r, now) {
    var on = (r.onceOn || {}).molst, last = r.once.molst === 'y' && on ? new Date(on + 'T12:00').getTime() : r.once.molst === 'n' ? 0 : r.arrived;
    return !!last && now - last >= 7 * 86400000;
  }
  // Each check is [label, answer, key]. A pass or a late care plan counts once, on the day it happened;
  // something still not done counts every day until it is.
  function checks(r, now) {
    var today = day(new Date(now));
    var out = ONCE.map(function (c) {
      var v = r.once[c[0]], on = (r.onceOn || {})[c[0]];
      return [c[1], v === 'y' && on && on !== today ? 'na' : v, c[0]];
    });
    var p = plan(r, now);
    if (p === 'overdue') out.push(['Care plan started within ' + HOURS + ' h', 'n', 'careplan']);
    else if ((p === 'ontime' || p === 'late') && day(new Date(r.started)) === today) out.push(['Care plan started within ' + HOURS + ' h', p === 'ontime' ? 'y' : 'n', 'careplan']);
    DAILY.forEach(function (c) { out.push([c[1], r.daily[c[0]], c[0]]); });
    if (r.si) SI.forEach(function (c) { out.push(['SI: ' + c[1], r.daily['si_' + c[0]], 'si_' + c[0]]); });
    if (hasSitter(r)) SIT.forEach(function (c) { out.push(['Sitter: ' + c[1], r.daily['sit_' + c[0]], 'sit_' + c[0]]); });
    if (r.foley) FOLEY.forEach(function (c) { out.push(['Foley: ' + c[1], r.daily['foley_' + c[0]], 'foley_' + c[0]]); });
    if (badReason(r)) out.push(['Foley: no approved reason documented', 'n', 'foley_reason']);
    linesOf(r).forEach(function (t) { LINES[t][1].forEach(function (c) { out.push([LINES[t][0] + ': ' + c[1], r.daily['line_' + t + '_' + c[0]], 'line_' + t + '_' + c[0]]); }); });
    (r.pains || []).forEach(function (d) { out.push(['Pain reassessment ' + painText(d), painResult(d, now), 'pain_' + d.id]); });
    (r.specimens || []).forEach(function (x) { out.push([x.what + ' specimen collection (ordered ' + nice(x.ordered) + ')', x.collected ? 'y' : x.missed ? 'n' : '', 'spec_' + x.id]); });
    return out.filter(function (c) { return c[1] !== 'na'; });
  }
  // A pain miss belongs to whoever gave the med, not to the nurse assigned to the room.
  function labelWho(r, c) {
    var d = (r.pains || []).filter(function (z) { return 'pain_' + z.id === c[2]; })[0];
    var cas = who(r, c[2]);
    if (cas.length) return c[0] + ' - CA: ' + cas.join('; ');
    if (!d || !d.by) return withWhy(r, c[2], c[0]);
    var unit = window.staff.unitOf(d.by);
    return c[0] + ' - given by ' + d.by + (unit ? ' (' + unit + ')' : '');
  }
  function missedList(r, now) { return checks(r, now).filter(function (c) { return c[1] === 'n'; }).map(function (c) { return name(r) + ': ' + labelWho(r, c); }); }

  // At the end of a day, remember what was not done. It stays until marked Yes or N/A.
  function carry(r, date, end) {
    var open = r.open || {};
    checks(r, end).forEach(function (c) {
      if (c[2] === 'careplan' && r.started) delete open.careplan;
      else if (c[1] === 'n' && !/^pain_/.test(c[2])) open[c[2]] = open[c[2]] || { since: date, label: c[0] };
      else if (c[1] === 'y') delete open[c[2]];
    });
    Object.keys(open).forEach(function (k) { if (answer(r, k) === 'na' || answer(r, k) === 'y' || gone(r, k)) delete open[k]; });
    r.open = open;
  }
  function answer(r, k) {
    if (k === 'careplan') return r.started ? 'y' : '';
    if (/^pain_/.test(k)) return (r.pains || []).some(function (d) { return 'pain_' + d.id === k && d.done; }) ? 'y' : '';
    if (k === 'foley_reason') return badReason(r) ? 'n' : r.foleyReason ? 'y' : '';
    if (/^spec_/.test(k)) { var x = (r.specimens || []).filter(function (z) { return 'spec_' + z.id === k; })[0]; return x && x.collected ? 'y' : ''; }
    return ONCE.some(function (c) { return c[0] === k; }) ? r.once[k] : r.daily[k];
  }
  // The check no longer applies (specimen removed, SI or sitter audit stopped).
  function gone(r, k) {
    if (/^pain_/.test(k)) return !(r.pains || []).some(function (d) { return 'pain_' + d.id === k; });
    if (/^spec_/.test(k)) return !(r.specimens || []).some(function (z) { return 'spec_' + z.id === k; });
    return (/^foley_/.test(k) && !r.foley) || (/^line_/.test(k) && linesOf(r).indexOf(k.split('_')[1]) < 0) || (/^si_/.test(k) && !r.si) || (/^sit_/.test(k) && !hasSitter(r));
  }
  function daysSince(date) { return Math.round((new Date(day(new Date()) + 'T12:00') - new Date(date + 'T12:00')) / 86400000); }
  function short(date) { return date.slice(5).replace('-', '/'); }
  // Misses from earlier days that are still not done.
  function earlier(r) {
    var today = day(new Date());
    return Object.keys(r.open || {}).filter(function (k) { var v = answer(r, k); return r.open[k].since < today && v !== 'y' && v !== 'na' && !gone(r, k); })
      .map(function (k) { var o = r.open[k]; return { key: k, label: withWhy(r, k, o.label), since: o.since, days: daysSince(o.since) }; });
  }
  function ageText(x) { return 'since ' + short(x.since) + ' (' + x.days + (x.days === 1 ? ' day)' : ' days)'); }
  function tally(list, now) {
    var t = { done: 0, total: 0 };
    list.forEach(function (r) { checks(r, now).forEach(function (c) { if (c[1] === 'y') { t.total++; t.done++; } else if (c[1] === 'n') t.total++; }); });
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
      var list = (s.gone.list || []).slice();
      s.rooms.forEach(function (r) { list = list.concat(missedList(r, end)); carry(r, s.day, end); });
      if (t.total) s.history.unshift({ day: s.day, done: t.done, total: t.total, list: list });
      s.history = s.history.slice(0, 90);
      s.rooms.forEach(function (r) { r.daily = {}; r.specimens = (r.specimens || []).filter(function (x) { return !x.collected; }); r.pains = (r.pains || []).filter(function (d) { return !d.done && painDue(d) > end; }); });
      s.gone = { done: 0, total: 0 }; s.day = today; save(s);
    }
    return s;
  }
  function change(id, fn) { var s = load(); s.rooms.forEach(function (r) { if (r.id === id) fn(r); }); save(s); render(); }
  function name(r) { return r.unit + ' ' + r.room; }

  // Weights and specimens can have more than one CA accountable.
  function who(r, k) { return (r.acct || {})[k] || []; }
  function accountable(box, r, k) {
    var have = who(r, k);
    function set(list) { change(r.id, function (x) { (x.acct = x.acct || {})[k] = list; }); }
    box.appendChild(el('div', 'CAs accountable (add all that apply)', 'meta'));
    var bar = el('div', null, 'bar');
    have.forEach(function (n) {
      var b = el('button', n + ' ✕'); b.onclick = function () { set(have.filter(function (z) { return z !== n; })); };
      bar.appendChild(b);
    });
    var cas = window.staff.list().filter(function (p) { return /^(CA|CNA|PCT)/i.test(p.job) && have.indexOf(p.name) < 0; });
    var mine = team(r).filter(function (n) { return cas.some(function (p) { return p.name === n; }); });
    var sel = window.staff.select('Add CA…', '', cas, mine, function (v) { if (v && have.indexOf(v) < 0) set(have.concat(v)); });
    var box2 = el('div', null, 'bar who'); box2.appendChild(sel);
    if (have.length) box.appendChild(bar);
    box.appendChild(box2);
  }
  function mark(box, r, group, key, label, allowNA) {
    var row = el('div', null, 'check'); row.appendChild(el('span', label));
    var opts = [['y', 'Yes'], ['n', 'No']]; if (allowNA) opts.push(['na', 'N/A']);
    opts.forEach(function (o) {
      var b = el('button', o[1], r[group][key] === o[0] ? 'on' : ''); b.dataset.s = o[0];
      b.onclick = function () { change(r.id, function (x) {
        x[group][key] = x[group][key] === o[0] ? '' : o[0];
        if (group === 'once') (x.onceOn = x.onceOn || {})[key] = day(new Date());
        if (key === 'molst' && x.once.molst !== 'n') x.molstWhy = [];
        if (key === 'weight' && x.daily.weight !== 'n' && x.daily.weight && x.acct) delete x.acct.weight;
      }); };
      row.appendChild(b);
    });
    box.appendChild(row);
    if (key === 'molst' && r.once.molst === 'n') {
      var why = el('div', null, 'bar');
      MOLST_WHY.forEach(function (w) {
        var on = (r.molstWhy || []).indexOf(w[0]) >= 0, b = el('button', w[1], on ? 'on' : ''); b.dataset.s = 'n';
        b.onclick = function () { change(r.id, function (x) { x.molstWhy = on ? x.molstWhy.filter(function (z) { return z !== w[0]; }) : (x.molstWhy || []).concat(w[0]); }); };
        why.appendChild(b);
      });
      box.appendChild(el('div', 'Why?', 'meta')); box.appendChild(why);
    }
    if (key === 'molst' && molstDue(r, Date.now())) {
      box.appendChild(el('div', 'MOLST page 3 review due (over 7 days)', 'bad'));
      var done = el('button', 'Page 3 updated');
      done.onclick = function () { change(r.id, function (x) { x.once.molst = 'y'; (x.onceOn = x.onceOn || {}).molst = day(new Date()); x.molstWhy = []; }); };
      var bar3 = el('div', null, 'bar'); bar3.appendChild(done); box.appendChild(bar3);
    }
    if (key === 'weight' && r.daily.weight === 'n') accountable(box, r, 'weight');
    if (r[group][key] === 'n') box.appendChild(window.coaching.control({ people: key === 'weight' ? who(r, 'weight') : null, first: team(r), key: r.id + '|' + key + '|' + (group === 'daily' ? day(new Date()) : 'once'), unit: r.unit, tag: key === 'weight' ? 'Daily weight not done' : (/^foley_/.test(key) ? 'Foley: ' : /^line_/.test(key) ? LINES[key.split('_')[1]][0] + ': ' : '') + withWhy(r, key, label), type: /^si_/.test(key) ? 'behavioral' : /^sit_/.test(key) ? 'sitter' : 'chart' }));
  }

  function pains(box, r, now) {
    box.appendChild(el('h3', 'Pain reassessment'));
    (r.pains || []).forEach(function (d) {
      var res = painResult(d, now), due = painDue(d);
      var text = ROUTES[d.route][0] + ' given ' + nice(d.given) + (d.done ? ' · reassessed ' + nice(d.done) + (res === 'y' ? ', on time' : ', LATE') : res === 'n' ? ' · OVERDUE since ' + nice(due) : ' · due ' + nice(due));
      box.appendChild(el('div', text, res === 'y' ? 'good' : res === 'n' ? 'bad' : 'meta'));
      var giver = el('div', null, 'bar who');
      var pick = window.staff.select('Nurse who gave it', d.by, window.staff.list().filter(function (p) { return /^(RN|LPN)/i.test(p.job); }), [], function (v) { edit(function (z) { z.by = v; }); });
      giver.appendChild(pick); box.appendChild(giver);
      var bar = el('div', null, 'bar');
      function edit(fn) { change(r.id, function (y) { (y.pains || []).forEach(function (z) { if (z.id === d.id) fn(z); }); }); }
      if (!d.done) {
        var at = el('input'); at.type = 'datetime-local'; at.value = local(new Date(now)); at.setAttribute('aria-label', 'Reassessed date and time');
        var ok = el('button', 'Reassessed');
        ok.onclick = function () { var v = new Date(at.value).getTime(); if (!(v >= d.given)) return alert('Enter a time after the medication was given.'); edit(function (z) { z.done = v; }); };
        bar.appendChild(at); bar.appendChild(ok);
      } else {
        var undo = el('button', 'Undo'); undo.onclick = function () { edit(function (z) { z.done = 0; }); }; bar.appendChild(undo);
      }
      var rm = el('button', 'Remove');
      rm.onclick = function () { change(r.id, function (y) { y.pains = y.pains.filter(function (z) { return z.id !== d.id; }); }); };
      bar.appendChild(rm); box.appendChild(bar);
      if (res === 'n') box.appendChild(window.coaching.control({ first: d.by ? [] : team(r), who: d.by, key: r.id + '|pain|' + d.id, unit: r.unit, tag: 'Pain reassessment not done in time', type: 'pain' }));
    });
    var add = el('div', null, 'bar'), route = el('select'), when = el('input'), go = el('button', 'Add pain med');
    route.setAttribute('aria-label', 'Route'); route.appendChild(new Option('PO (60 min)', 'po')); route.appendChild(new Option('IV (30 min)', 'iv'));
    when.type = 'datetime-local'; when.value = local(new Date(now)); when.setAttribute('aria-label', 'Medication given date and time');
    go.onclick = function () {
      var given = new Date(when.value).getTime(); if (!given) return alert('Enter when the medication was given.');
      change(r.id, function (y) { (y.pains = y.pains || []).push({ id: String(Date.now()), route: route.value, given: given, done: 0 }); });
    };
    add.appendChild(route); add.appendChild(el('span', 'given', 'meta')); add.appendChild(when); add.appendChild(go); box.appendChild(add);
  }

  function specimens(box, r, now) {
    box.appendChild(el('h3', 'Specimens'));
    (r.specimens || []).forEach(function (x) {
      var row = el('div', null, 'check');
      row.appendChild(el('span', x.what + ' · ordered ' + nice(x.ordered) + (x.collected ? ' · collected ' + nice(x.collected) : ' · NOT collected, ' + Math.max(0, Math.floor((now - x.ordered) / 3600000)) + ' h'), x.collected ? 'good' : 'bad'));
      var got = el('button', x.collected ? 'Undo' : 'Collected');
      got.onclick = function () { change(r.id, function (y) { y.specimens.forEach(function (z) { if (z.id === x.id) z.collected = z.collected ? 0 : Date.now(); z.missed = false; }); }); };
      var rm = el('button', 'Remove');
      rm.onclick = function () { change(r.id, function (y) { y.specimens = y.specimens.filter(function (z) { return z.id !== x.id; }); }); };
      row.appendChild(got);
      if (!x.collected) {
        var no = el('button', 'Not done', x.missed ? 'on' : ''); no.dataset.s = 'n';
        no.onclick = function () { change(r.id, function (y) { y.specimens.forEach(function (z) { if (z.id === x.id) z.missed = !z.missed; }); }); };
        row.appendChild(no);
      }
      row.appendChild(rm); box.appendChild(row);
      if (x.missed) accountable(box, r, 'spec_' + x.id);
      if (x.missed) box.appendChild(window.coaching.control({ people: who(r, 'spec_' + x.id), first: team(r), key: r.id + '|spec|' + x.id, unit: r.unit, tag: x.what + ' specimen not collected', type: 'chart' }));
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

  // Day names clear at midnight. Night names stay through the next day, so you can still see them at morning audit.
  var openNight = {};
  function night(r) {
    var yesterday = day(new Date(Date.now() - 86400000));
    return r.night && r.night.date >= yesterday && (r.night.nurse || r.night.ca) ? r.night : null;
  }
  function team(r) {
    var n = night(r) || {};
    return Array.from(new Set([r.daily.nurse, r.daily.ca, n.nurse, n.ca].filter(Boolean)));
  }
  function teamText(r) {
    var n = night(r), d = [r.daily.nurse, r.daily.ca].filter(Boolean), out = [];
    if (d.length) out.push('Day: ' + d.join(', '));
    if (n) out.push('Night ' + n.date.slice(5).replace('-', '/') + ': ' + [n.nurse, n.ca].filter(Boolean).join(', '));
    return out.join('; ');
  }
  function assigned(box, r) {
    var people = window.staff.list();
    if (!people.length) return;
    var roles = [['nurse', 'Nurse', /^(RN|LPN)/i], ['ca', 'CA', /^(CA|CNA|PCT)/i]];
    function row(title, current, set) {
      var bar = el('div', null, 'bar who'); bar.appendChild(el('span', title, 'shift'));
      roles.forEach(function (c) {
        var fit = people.filter(function (p) { return c[2].test(p.job); });
        var sel = window.staff.select(c[1], current[c[0]], fit.length ? fit : people, [], function (v) { change(r.id, function (x) { set(x, c[0], v); }); });
        sel.setAttribute('aria-label', title.split(' ')[0] + ' ' + c[1]);
        bar.appendChild(sel);
      });
      box.appendChild(bar);
    }
    row('Day', r.daily, function (x, k, v) { x.daily[k] = v; });
    var n = night(r);
    if (n || openNight[r.id]) {
      row(n ? 'Night ' + n.date.slice(5).replace('-', '/') : 'Night', n || {}, function (x, k, v) {
        var today = day(new Date());
        if (!x.night || x.night.date !== today) x.night = { date: today };  // a new night starts clean
        x.night[k] = v;
      });
    }
    if (!openNight[r.id] && (!n || n.date !== day(new Date()))) {
      var add = el('button', n ? 'New night shift' : 'Add night shift');
      add.onclick = function () {
        openNight[r.id] = true;
        if (n) change(r.id, function (x) { x.night = null; }); else render();
      };
      box.appendChild(add);
    }
  }
  function lineSelect(sel, first, have) {
    sel.textContent = ''; sel.setAttribute('aria-label', 'Central line type'); sel.appendChild(new Option(first, ''));
    Object.keys(LINES).forEach(function (t) { if (have.indexOf(t) < 0) sel.appendChild(new Option(LINES[t][0], t)); });
    return sel;
  }
  function card(r, now) {
    var p = plan(r, now), list = checks(r, now), left = list.filter(function (c) { return c[1] === 'n'; }).length;
    var box = el('div', null, 'item' + (p === 'overdue' || r.si ? ' urgent' : ''));
    var head = el('div'); head.appendChild(el('strong', name(r))); head.appendChild(el('span', (r.si ? ' · SI / Behavioral' : '') + (r.foley ? ' · Foley' : '') + linesOf(r).map(function (t) { return ' · ' + LINES[t][0]; }).join('') + (r.arrived ? ' · hit floor ' + nice(r.arrived) : ' · already on unit'), 'meta')); box.appendChild(head);
    var old = earlier(r);
    if (old.length) {
      var warn = el('div', null, 'carried');
      warn.appendChild(el('strong', 'Still not done from earlier days'));
      old.forEach(function (x) { warn.appendChild(el('div', x.label + ' · ' + ageText(x))); });
      box.appendChild(warn);
    }
    assigned(box, r);
    if (p !== 'none') {
      var due = r.arrived + HOURS * 3600000;
      var text = { ontime: 'Care plan started on time (' + nice(r.started) + ')', late: 'Care plan started LATE (' + nice(r.started) + ', due ' + nice(due) + ')',
        overdue: 'Care plan OVERDUE since ' + nice(due), pending: 'Care plan due ' + nice(due) + ' (' + Math.ceil((due - now) / 3600000) + ' h left)' }[p];
      box.appendChild(el('div', text, p === 'ontime' ? 'good' : p === 'pending' ? 'meta' : 'bad'));
      if (p === 'late' || p === 'overdue') box.appendChild(window.coaching.control({ first: team(r), key: r.id + '|careplan', unit: r.unit, tag: 'Care plan not started within ' + HOURS + ' hours', type: 'chart' }));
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
    if (r.foley) {
      box.appendChild(el('h3', 'Foley (today)'));
      var why = el('select'), bar1 = el('div', null, 'bar who'); why.setAttribute('aria-label', 'Reason for Foley');
      why.appendChild(new Option('Reason for Foley…', ''));
      REASONS.forEach(function (x) { why.appendChild(new Option(x[1], x[0])); });
      why.value = r.foleyReason || '';
      why.onchange = function () { change(r.id, function (x) { x.foleyReason = why.value; }); };
      bar1.appendChild(why); box.appendChild(bar1);
      if (badReason(r)) {
        box.appendChild(el('div', 'No approved reason: check with the provider about removal.', 'bad'));
        box.appendChild(window.coaching.control({ first: team(r), key: r.id + '|foley_reason|' + day(new Date()), unit: r.unit, tag: 'Foley: no approved reason documented', type: 'chart' }));
      }
      FOLEY.forEach(function (c) { mark(box, r, 'daily', 'foley_' + c[0], c[1], c[2]); });
    }
    linesOf(r).forEach(function (t) {
      var head = el('div', null, 'check'), rm = el('button', 'Line removed');
      head.appendChild(el('h3', LINES[t][0] + ' (today)')); head.firstChild.style.flex = '1';
      rm.onclick = function () { change(r.id, function (x) { x.lines = linesOf(x).filter(function (z) { return z !== t; }); delete x.line; }); };
      head.appendChild(rm); box.appendChild(head);
      LINES[t][1].forEach(function (c) { mark(box, r, 'daily', 'line_' + t + '_' + c[0], c[1], c[2]); });
    });
    pains(box, r, now);
    specimens(box, r, now);
    if (r.si) { box.appendChild(el('h3', 'Behavioral / SI audit (today)')); SI.forEach(function (c) { mark(box, r, 'daily', 'si_' + c[0], c[1], c[2]); }); }
    if (hasSitter(r)) { box.appendChild(el('h3', 'Sitter audit (today)')); SIT.forEach(function (c) { mark(box, r, 'daily', 'sit_' + c[0], c[1], c[2]); }); }
    box.appendChild(el('div', left ? left + ' room checks missed' : 'No misses marked', left ? 'bad' : 'meta'));
    var foot = el('div', null, 'bar');
    var si = el('button', r.si ? 'Stop SI audit' : 'Add SI audit'); si.onclick = function () { change(r.id, function (x) { x.si = !x.si; }); };
    var out = el('button', 'Discharged / transferred');
    out.onclick = function () {
      if (!confirm('Remove ' + name(r) + '?')) return;
      var s = load(), gone = s.rooms.filter(function (x) { return x.id === r.id; }), t = tally(gone, Date.now());
      s.gone.done += t.done; s.gone.total += t.total; s.gone.list = (s.gone.list || []).concat(gone.length ? missedList(gone[0], Date.now()) : []); s.rooms = s.rooms.filter(function (x) { return x.id !== r.id; }); save(s); render();
    };
    var del = el('button', 'Entered in error'); del.onclick = function () { if (!confirm('Delete ' + name(r) + ' without scoring it?')) return; var s = load(); s.rooms = s.rooms.filter(function (x) { return x.id !== r.id; }); save(s); render(); };
    var sit = el('button', hasSitter(r) ? 'Stop sitter audit' : 'Add sitter audit'); sit.onclick = function () { change(r.id, function (x) { x.sitter = !hasSitter(x); }); };
    var fo = el('button', r.foley ? 'Foley removed' : 'Add Foley'); fo.onclick = function () { change(r.id, function (x) { x.foley = !x.foley; }); };
    var ln = lineSelect(el('select'), 'Add central line…', linesOf(r));
    ln.onchange = function () { if (ln.value) change(r.id, function (x) { x.lines = linesOf(x).concat(ln.value); delete x.line; }); };
    foot.appendChild(fo); foot.appendChild(ln); foot.appendChild(si); foot.appendChild(sit); foot.appendChild(out); foot.appendChild(del); box.appendChild(foot);
    return box;
  }

  // Which bed a morning item belongs to: "2-2" is 02-02; "10" is 10-01 only if that room has one bed.
  function bedFor(i, rooms) {
    if (!i.unit || !i.room || !BEDS[i.unit]) return '';
    var known = rooms.filter(function (r) { return r.unit === i.unit; }).map(function (r) { return r.room; }).concat(BEDS[i.unit]);
    var exact = known.filter(function (b) { return norm(b) === norm(i.room); })[0];
    if (exact) return i.unit + ' ' + norm(exact);
    var near = Array.from(new Set(known.filter(function (b) { return norm(b).split('-')[0] === norm(i.room); }).map(norm)));
    return near.length === 1 ? i.unit + ' ' + near[0] : i.unit + ' ' + norm(i.room);
  }
  function findings(box, list) {
    if (!list.length) return;
    var wrap = el('div'); wrap.appendChild(el('h3', 'Morning findings'));
    list.forEach(function (i) { wrap.appendChild(window.notes.box(i, true)); });
    box.insertBefore(wrap, box.children[1] || null);
  }

  function render() {
    var s = load(), n = window.notes.load(), now = Date.now();
    beds(s);
    var byBed = {}, loose = [];
    n.items.forEach(function (i) { var k = bedFor(i, s.rooms); if (k) (byBed[k] = byBed[k] || []).push(i); else loose.push(i); });

    // One score across morning findings and room checks.
    var t = totals(s, now);
    var marked = function (x) { return n.items.filter(function (i) { return i.status === x; }).length; };
    t = { done: t.done + marked('fixed'), total: t.total + marked('fixed') + marked('missed') };
    $('score').textContent = pct(t);
    var overdue = s.rooms.filter(function (r) { return plan(r, now) === 'overdue'; }).length;
    $('counts').textContent = (t.total - t.done) + ' missed of ' + t.total + ' checked · ' + s.rooms.length + ' rooms · ' + overdue + ' care plans overdue';

    var cards = s.rooms.map(function (r) {
      var key = r.unit + ' ' + norm(r.room), mine = byBed[key] || [];
      delete byBed[key];
      var c = card(r, now); c.id = 'room-' + r.id; findings(c, mine);
      var rank = (earlier(r).length ? 8 : 0) + (plan(r, now) === 'overdue' ? 4 : 0) + (r.si ? 2 : 0) + (mine.some(window.notes.urgent) ? 1 : 0);
      return { rank: rank, name: name(r), el: c };
    });
    Object.keys(byBed).forEach(function (key) {
      var mine = byBed[key], unit = key.split(' ')[0];
      var bed = BEDS[unit].filter(function (b) { return unit + ' ' + norm(b) === key; })[0] || key.split(' ')[1];
      var c = el('div', null, 'item' + (mine.some(window.notes.urgent) ? ' urgent' : ''));
      c.appendChild(el('strong', unit + ' ' + bed));
      var bar = el('div', null, 'bar'), add = el('button', 'Add room checks');
      add.onclick = function () { $('unit').value = unit; picked = ''; pick(bed); $('newbed').scrollIntoView(); };
      bar.appendChild(add); c.appendChild(bar); findings(c, mine);
      cards.push({ rank: mine.some(window.notes.urgent) ? 1 : 0, name: unit + ' ' + bed, el: c });
    });
    cards.sort(function (a, b) { return b.rank - a.rank || a.name.localeCompare(b.name, undefined, { numeric: true }); });
    var list = $('rooms'); list.textContent = '';
    cards.forEach(function (c) { list.appendChild(c.el); });
    var waiting = [];
    s.rooms.forEach(function (r) { earlier(r).forEach(function (x) { waiting.push({ text: name(r) + ' · ' + x.label, since: x.since, days: x.days, go: 'room-' + r.id }); }); });
    n.items.forEach(function (i) { if (i.since && i.status !== 'fixed') waiting.push({ text: [i.unit, i.room].filter(Boolean).join(' ') + ' · ' + i.type + ' - ' + i.text, since: i.since, days: daysSince(i.since), go: '' }); });
    waiting.sort(function (a, b) { return b.days - a.days; });
    var top = $('waiting'); top.textContent = ''; top.hidden = !waiting.length;
    if (waiting.length) top.appendChild(el('strong', 'Not done from earlier days: ' + waiting.length));
    waiting.forEach(function (w) {
      var line = el('div', w.text + ' · ' + ageText(w));
      if (w.go) line.onclick = function () { $(w.go).scrollIntoView(); };
      top.appendChild(line);
    });
    window.waitingText = waiting.length ? ['Still not done from earlier days: ' + waiting.length].concat(waiting.map(function (w) { return '- ' + w.text + ' - ' + ageText(w); })).join('\n') : '';

    var other = $('list'); other.textContent = '';
    if (loose.length) other.appendChild(el('h2', 'Items with no room'));
    loose.forEach(function (i) { other.appendChild(window.notes.box(i, false)); });
    if (!cards.length && !loose.length) list.appendChild(el('p', 'Nothing yet. Paste your morning note or tap a bed.', 'meta'));

    var by = {};
    var count = function (k, ok) { var r = by[k] = by[k] || { done: 0, total: 0 }; r.total++; if (ok) r.done++; };
    n.items.forEach(function (i) { if (i.status === 'fixed' || i.status === 'missed') count(i.type, i.status === 'fixed'); });
    s.rooms.forEach(function (r) { checks(r, now).forEach(function (c) { if (c[1] === 'y' || c[1] === 'n') count(c[0].replace(/ \((ordered|PO given|IV given) .*\)$/, ''), c[1] === 'y'); }); });
    table($('types'), ['Audit', 'Missed', 'Score'], Object.keys(by).sort(function (a, b) { return (by[b].total - by[b].done) - (by[a].total - by[a].done) || a.localeCompare(b); }).map(function (k) { return [k, (by[k].total - by[k].done) + ' of ' + by[k].total, pct(by[k])]; }));

    var days = {};
    n.history.forEach(function (h) { days[h.day] = { done: h.fixed, total: h.fixed + h.missed, list: h.list || [] }; });
    s.history.forEach(function (h) { var d = days[h.day] = days[h.day] || { done: 0, total: 0, list: [] }; d.done += h.done; d.total += h.total; d.list = d.list.concat(h.list || []); });
    var past = $('history');
    var opened = Array.from(past.querySelectorAll('details[open]')).map(function (d) { return d.dataset.day; });
    past.textContent = '';
    Object.keys(days).filter(function (k) { return days[k].total; }).sort().reverse().slice(0, 30).forEach(function (k) {
      var d = days[k], box = el('details'); box.dataset.day = k; box.open = opened.indexOf(k) >= 0;
      box.appendChild(el('summary', k + ' · ' + (d.total - d.done) + ' missed of ' + d.total + ' · ' + pct(d)));
      (d.list.length ? d.list : [d.total > d.done ? 'Details were not saved for this day.' : 'Nothing missed.']).forEach(function (line) { box.appendChild(el('div', line, 'meta')); });
      past.appendChild(box);
    });
  }
  function table(node, head, data) {
    node.textContent = '';
    [head].concat(data).forEach(function (row, i) { var tr = el('tr'); row.forEach(function (c) { tr.appendChild(el(i ? 'td' : 'th', c)); }); node.appendChild(tr); });
  }

  function add(admission) {
    var arrived = admission ? new Date($('arrived').value).getTime() : 0;
    if (admission && !arrived) return alert('Enter when the patient hit the floor.');
    var s = load(), unit = $('unit').value;
    s.rooms.push({ id: String(Date.now()), unit: unit, room: picked, arrived: arrived, started: 0, si: $('si').checked, foley: $('foley').checked, lines: $('line').value ? [$('line').value] : [], once: {}, daily: {} });
    save(s); picked = ''; $('si').checked = $('foley').checked = false; $('line').value = ''; render();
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
  lineSelect($('line'), 'No central line', []);
  $('unit').onchange = function () { picked = ''; render(); };
  $('addAdmit').onclick = function () { add(true); };
  $('addHere').onclick = function () { add(false); };
  // Printed sheets for staff: room and item only. No staff names or scores.
  var PRINTED = 'daily_print_v1' + (window.DEMO || '');
  // Same spelling of the bed for morning findings and room checks ("4-2" prints as "04-02").
  function place(i, rooms) {
    var k = bedFor(i, rooms);
    if (!k) return [i.unit, i.room].filter(Boolean).join(' ') || 'No room';
    var have = rooms.filter(function (r) { return r.unit + ' ' + norm(r.room) === k; })[0];
    var bed = BEDS[i.unit].filter(function (b) { return i.unit + ' ' + norm(b) === k; })[0];
    return have ? name(have) : bed ? i.unit + ' ' + bed : k;
  }
  function issues() {
    var s = load(), now = Date.now(), out = [];
    s.rooms.forEach(function (r) {
      var mine = {};
      function put(k, text, since) { mine[k] = mine[k] || { key: r.id + '|' + k, place: name(r), text: withWhy(r, k, text) }; if (since) mine[k].since = since; }
      var p = plan(r, now);
      checks(r, now).forEach(function (c) {
        if (c[1] !== 'n') return;
        if (/^pain_/.test(c[2])) {
          var d = r.pains.filter(function (z) { return 'pain_' + z.id === c[2]; })[0];
          if (d.done) mine[c[2]] = { key: r.id + '|' + c[2], place: name(r), text: 'Pain reassessment was late ' + painText(d), late: true };
          else put(c[2], 'Pain reassessment OVERDUE ' + painText(d));
          return;
        }
        if (c[2] !== 'careplan') return put(c[2], c[0]);
        // A late start is worth knowing about but there is nothing left to do.
        if (p === 'late') mine.late = { key: r.id + '|late', place: name(r), text: 'Care plan was started late', late: true };
        else put(c[2], 'Care plan OVERDUE');
      });
      earlier(r).forEach(function (x) { put(x.key, x.label, x.since); });
      if (molstDue(r, now)) put('molst7', 'MOLST page 3 review due (over 7 days)');
      if (p === 'pending') put('careplan', 'Care plan due ' + nice(r.arrived + HOURS * 3600000));
      (r.pains || []).forEach(function (d) { if (!painResult(d, now)) put('pain_' + d.id, 'Reassess pain by ' + nice(painDue(d)) + ' ' + painText(d)); });
      (r.specimens || []).forEach(function (x) { if (!x.collected && !x.missed) put('spec_' + x.id, 'Collect ' + x.what + ' specimen (ordered ' + nice(x.ordered) + ')'); });
      Object.keys(mine).forEach(function (k) { out.push(mine[k]); });
    });
    window.notes.load().items.forEach(function (i) {
      if (i.status !== 'fixed') out.push({ key: 'note|' + i.id, place: place(i, s.rooms), text: i.type + ' - ' + i.text, since: i.since });
    });
    return out;
  }
  // Has something from the morning sheet been taken care of?
  function finished(key) {
    var part = key.split('|');
    if (part[0] === 'note') return window.notes.load().items.some(function (i) { return String(i.id) === part[1] && i.status === 'fixed'; });
    var r = load().rooms.filter(function (x) { return x.id === part[0]; })[0];
    if (!r) return false; // room discharged or deleted
    if (part[1] === 'molst7') return !molstDue(r, Date.now());
    var v = answer(r, part[1]);
    return v === 'y' || v === 'na';
  }
  function section(box, title, list, mark) {
    box.appendChild(el('h2', title + ' (' + list.length + ')'));
    if (!list.length) return box.appendChild(el('p', 'None.'));
    var places = {};
    list.forEach(function (x) { (places[x.place] = places[x.place] || []).push(x); });
    Object.keys(places).sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); }).forEach(function (p) {
      var room = el('div', null, 'proom'); room.appendChild(el('strong', p));
      places[p].forEach(function (x) { room.appendChild(el('div', mark + ' ' + x.text + (x.since ? ' (since ' + short(x.since) + ')' : ''))); });
      box.appendChild(room);
    });
  }
  function printSheet(end) {
    var list = issues(), today = day(new Date()), saved;
    try { saved = JSON.parse(localStorage.getItem(PRINTED)); } catch (e) {}
    if (!saved || saved.day !== today) saved = { day: today, items: [] };
    var box = $('printout'); box.textContent = '';
    box.appendChild(el('h1', (end ? 'End of shift' : 'Morning') + ' - items to fix'));
    box.appendChild(el('p', nice(Date.now()) + (window.DEMO ? ' · SAMPLE DATA' : '')));
    section(box, end ? 'Still not done' : 'To do', list.filter(function (x) { return !end || !x.late; }), '\u2610');
    if (end && list.some(function (x) { return x.late; })) section(box, 'Done late', list.filter(function (x) { return x.late; }), '\u2022');
    if (end) {
      if (saved.items.length) section(box, 'Done since the morning sheet', saved.items.filter(function (x) { return finished(x.key); }), '\u2611');
    } else {
      list.forEach(function (x) { if (!x.late && !saved.items.some(function (y) { return y.key === x.key; })) saved.items.push(x); });
      try { localStorage.setItem(PRINTED, JSON.stringify(saved)); } catch (e) {}
    }
    box.appendChild(el('p', 'Contains room numbers. Do not post. Shred after the shift.'));
    window.print();
  }
  $('printAM').onclick = function () { printSheet(false); };
  $('printPM').onclick = function () { printSheet(true); };
  window.roomSummary = function () {
    var s = load(), now = Date.now(), t = totals(s, now);
    if (!t.total) return '';
    return ['Room checks: ' + (t.total - t.done) + ' missed (' + pct(t) + ' compliance)'].concat(s.rooms.map(function (r) {
      var missed = checks(r, now).filter(function (c) { return c[1] === 'n'; }).map(function (c) { return labelWho(r, c); });
      return missed.length ? '- ' + name(r) + (teamText(r) ? ' [' + teamText(r) + ']' : '') + ': ' + missed.join('; ') : '';
    }).filter(Boolean)).join('\n');
  };
  function staffButton() {
    $('staffBtn').textContent = window.staff.list().length ? 'Refresh staff names' : 'Load staff names';
    $('staffBtn').hidden = !!window.DEMO;
  }
  function loadStaff(fresh) {
    $('staffBtn').textContent = 'Loading staff…';
    window.staff.load(fresh).then(function () {
      try { localStorage.removeItem('daily_want_staff'); } catch (e) {}
      staffButton(); render();
    }).catch(function (e) { staffButton(); alert('Staff names did not load: ' + e.message); });
  }
  // Signing in reloads the page, so remember that the names were asked for.
  $('staffBtn').onclick = function () { try { localStorage.setItem('daily_want_staff', '1'); } catch (e) {} loadStaff(true); };
  window.renderAll = render;
  document.addEventListener('visibilitychange', function () { if (!document.hidden) render(); });
  setInterval(function () { if (!/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) render(); }, 60000);
  render();
  staffButton();
  var wanted; try { wanted = localStorage.getItem('daily_want_staff') || (!window.staff.list().length && localStorage.getItem('ron_cc_session')); } catch (e) {}
  if (wanted && !window.DEMO) loadStaff(true);
})();
