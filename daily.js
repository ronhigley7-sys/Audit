// Daily audit checklist. Everything stays in this browser's storage; this file makes no network requests.
(function () {
  var STORE = 'daily_audit_v1' + (typeof window !== 'undefined' && window.DEMO || '');
  var TYPES = [
    ['Code status / MOLST', /molst|full code|code status|\bdnr\b|\bdni\b/i],
    ['Foley', /foley/i],
    ['Daily weight', /daily weights?|weight not (done|charted) today/i],
    ['Specimen', /specimen|urine (sample|culture|not)|\bua\b|stool|sputum|blood culture|swab/i],
    ['Central line', /central line|\bhd\b|medi.?port|picc/i],
    ['Pain goal', /pain goal/i],
    ['Pain reassessment', /reassess|oxycodone|morphine|hydromorphone|tramadol|fentanyl|pain/i],
    ['Care plan', /care plan/i],
    ['Belongings', /belonging|electronics|glasses|teeth|dentures|clothing/i],
    ['Admission documentation', /admi|head to toe|vital|height|weight/i]
  ];

  function parse(text) {
    var unit = '', room = '', section = '', lead = [], used = false, out = [];
    function flush() { if (lead.length && !used) push(lead.join(' ')); lead = []; used = false; }
    function push(t) {
      var type = '';
      if (section) type = section;
      else for (var i = 0; i < TYPES.length; i++) if (TYPES[i][1].test(t)) { type = TYPES[i][0]; break; }
      out.push({ unit: unit, room: room, type: type || 'Other', text: t });
    }
    String(text).split(/\r?\n/).forEach(function (raw) {
      var line = raw.replace(/^[\s•◦▪○●*·\-–]+/, '').trim();
      if (!line) return;
      if (/^3\s*[bc]$/i.test(line)) { flush(); unit = line.replace(/\s/g, '').toUpperCase(); room = ''; return; }
      var head = line.match(/^(central lines?|foleys?)\s*:?$/i);
      if (head) { flush(); section = /foley/i.test(head[1]) ? 'Foley' : 'Central line'; room = ''; return; }
      // Room: "3b 6 - 1 ...", "3c - 4-2 - ...", "3b11 - ...", "2-2", "10 - HD"
      var m = line.match(/^(?:(3\s*[bc])\s*-?\s*)?(\d{1,2})(?:\s*-\s*([12])(?!\d))?(?=\s*(?:-|:|$)|\s+\D|\s+\d{4})\s*[-:]?\s*(.*)$/i);
      if (m && +m[2] >= 1 && +m[2] <= 40) {
        flush();
        if (m[1]) unit = m[1].replace(/\s/g, '').toUpperCase();
        room = m[2] + (m[3] ? '-' + m[3] : '');
        if (m[4]) push(m[4]);
        return;
      }
      // A line that is only a name or a drug belongs with the line that follows it.
      if (/^([A-Z][a-z'\-]+ [A-Z][a-z'\-]+|oxycodone|morphine|hydromorphone|tramadol|fentanyl)$/i.test(line) && !/belonging|electronics|glasses|teeth|dentures|clothing/i.test(line) && !/vital|head to|care plan/i.test(line)) { if (used) flush(); lead.push(line); return; }
      if (lead.length && /^\d{3,4}\b/.test(line)) { push(lead.join(' ') + ': ' + line); used = true; return; }
      flush();
      push(line);
    });
    flush();
    return out;
  }

  function urgent(it) {
    return it.type === 'Code status / MOLST' || (it.type === 'Foley' && /no order/i.test(it.text));
  }

  if (typeof module !== 'undefined') { module.exports = { parse: parse, urgent: urgent }; return; }

  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function load() {
    var s; try { s = JSON.parse(localStorage.getItem(STORE)); } catch (e) {}
    s = s || { day: today(), items: [], history: [] };
    if (s.day !== today()) {
      if (s.items.length) s.history.unshift(totals(s));
      s.history = s.history.slice(0, 90);
      // Anything not fixed carries into the new day.
      s.items = s.items.filter(function (i) { return i.status !== 'fixed'; }).map(function (i) { i.status = ''; i.carried = i.carried || s.day; return i; });
      s.day = today();
      save(s);
    }
    return s;
  }
  function save(s) { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) { alert('This browser could not save. Turn off private browsing.'); } }
  function totals(s) {
    var n = function (x) { return s.items.filter(function (i) { return i.status === x; }).length; };
    return { day: s.day, total: s.items.length, fixed: n('fixed'), missed: n('missed') };
  }
  function pct(t) { return t.total ? Math.round(100 * t.fixed / t.total) + '%' : '–'; }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function rows(table, head, data) {
    table.textContent = '';
    [head].concat(data).forEach(function (r, i) { var tr = el('tr'); r.forEach(function (c) { tr.appendChild(el(i ? 'td' : 'th', c)); }); table.appendChild(tr); });
  }
  function where(i) { return [i.unit, i.room].filter(Boolean).join(' ') || 'No room'; }

  var $ = function (id) { return document.getElementById(id); };
  function render() {
    var s = load(), t = totals(s), f = $('filter').value;
    $('score').textContent = pct(t);
    $('counts').textContent = t.fixed + ' done · ' + t.missed + ' not done · ' + (t.total - t.fixed - t.missed) + ' not checked';
    var list = $('list'); list.textContent = '';
    s.items.slice().sort(function (a, b) { return urgent(b) - urgent(a) || where(a).localeCompare(where(b), undefined, { numeric: true }); })
      .filter(function (i) { return f === 'all' || (f === 'open' ? i.status !== 'fixed' : i.status === f); })
      .forEach(function (i) {
        var box = el('div', null, 'item' + (urgent(i) ? ' urgent' : '') + (i.status === 'fixed' ? ' fixed' : ''));
        box.appendChild(el('div', where(i) + ' · ' + i.type + (i.carried ? ' · carried from ' + i.carried : ''), 'meta'));
        box.appendChild(el('div', i.text));
        var bar = el('div', null, 'bar');
        [['fixed', 'Done'], ['missed', 'Not done'], ['remove', 'Remove']].forEach(function (a) {
          var b = el('button', a[1], i.status === a[0] ? 'on' : '');
          b.dataset.s = a[0];
          b.onclick = function () {
            var cur = load();
            if (a[0] === 'remove') cur.items = cur.items.filter(function (x) { return x.id !== i.id; });
            else cur.items.forEach(function (x) { if (x.id === i.id) x.status = x.status === a[0] ? '' : a[0]; });
            save(cur); render();
          };
          bar.appendChild(b);
        });
        box.appendChild(bar);
        if (i.status === 'missed') box.appendChild(window.coaching.control({ key: 'note|' + i.id, unit: i.unit, tag: i.type === 'Other' ? 'Documentation' : i.type, type: /^Pain/.test(i.type) ? 'pain' : 'chart' }));
        list.appendChild(box);
      });
    if (!list.firstChild) list.appendChild(el('p', s.items.length ? 'Nothing in this view.' : 'No items yet today.', 'meta'));
    var by = {};
    s.items.forEach(function (i) { var r = by[i.type] = by[i.type] || { total: 0, fixed: 0 }; r.total++; if (i.status === 'fixed') r.fixed++; });
    rows($('types'), ['Type', 'Done', 'Score'], Object.keys(by).sort().map(function (k) { return [k, by[k].fixed + ' of ' + by[k].total, pct(by[k])]; }));
    rows($('history'), ['Day', 'Done', 'Score'], s.history.slice(0, 30).map(function (h) { return [h.day, h.fixed + ' of ' + h.total, pct(h)]; }));
  }

  $('add').onclick = function () {
    var found = parse($('paste').value);
    if (!found.length) return alert('Paste a note first.');
    var s = load();
    var seen = s.items.map(function (i) { return where(i) + '|' + i.text; });
    found.forEach(function (i, n) {
      if (seen.indexOf(where(i) + '|' + i.text) >= 0) return;
      i.id = Date.now() + '-' + n; i.status = ''; s.items.push(i);
    });
    save(s); $('paste').value = ''; render();
  };
  $('filter').onchange = render;
  function noteSummary() {
    var s = load(), t = totals(s);
    if (!t.total) return '';
    var left = s.items.filter(function (i) { return i.status !== 'fixed'; });
    return 'Morning audit items: ' + t.fixed + ' of ' + t.total + ' done (' + pct(t) + ')\n' +
      left.map(function (i) { return '- ' + where(i) + ' - ' + i.type + ' - ' + i.text + (i.status ? '' : ' (not checked)'); }).join('\n');
  }
  function copy(out) { navigator.clipboard.writeText(out).then(function () { alert('Summary copied.'); }, function () { prompt('Copy this:', out); }); }
  $('copy').onclick = function () { copy(noteSummary() || 'No items today.'); };
  // Opens the phone's mail app with the follow-up filled in; you choose who gets it and press send.
  function email() {
    var parts = [noteSummary(), window.roomSummary ? window.roomSummary() : ''].filter(Boolean);
    if (!parts.length) return alert('Nothing to send yet.');
    var day = today(), body = 'End-of-day follow-up ' + day + '\n\n' + parts.join('\n\n');
    if (navigator.clipboard) navigator.clipboard.writeText(body).catch(function () {});
    var a = el('a'); a.href = 'mailto:?subject=' + encodeURIComponent('End-of-day audit follow-up ' + day) + '&body=' + encodeURIComponent(body.replace(/\n/g, '\r\n'));
    window.lastMail = a.href; a.click();
  }
  $('email').onclick = email; $('remail').onclick = email;
  $('clear').onclick = function () { if (confirm('Erase all audit items and history on this device?')) { localStorage.removeItem(STORE); localStorage.removeItem('daily_rooms_v1' + (typeof window !== 'undefined' && window.DEMO || '')); localStorage.removeItem('daily_sent_v1' + (typeof window !== 'undefined' && window.DEMO || '')); location.reload(); } };
  document.addEventListener('visibilitychange', function () { if (!document.hidden) render(); });
  render();
})();
