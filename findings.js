// "Add to coaching": saves a missed item against a staff member so it shows on their Command Center coaching form.
// Sends only staff name, audit kind, item label, unit and date. Never room numbers or note text.
(function () {
  var API = 'https://xnsdvdfceflmagfhpycw.supabase.co/rest/v1/';
  var SENT = 'daily_sent_v1' + (window.DEMO || '');
  var loading = null;
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function sent() { try { return JSON.parse(localStorage.getItem(SENT)) || {}; } catch (e) { return {}; } }
  function keep(s) { try { localStorage.setItem(SENT, JSON.stringify(s)); } catch (e) {} }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  // The sign-in (shared with Command Center) is loaded only when something is actually sent.
  function signIn() {
    if (window.ccSignOut) return Promise.resolve();
    return new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = 'owner-auth.js'; s.onload = ok; s.onerror = function () { s.remove(); no(new Error('Could not load sign-in')); };
      document.head.appendChild(s);
    });
  }
  function ok(r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r; }

  // Same roster Command Center shows: base list + added staff - removed staff.
  // A copy is kept on this phone so the dropdowns work without loading it again.
  var CACHE = 'daily_roster_v1';
  function cached() {
    if (window.DEMO) return ['Nurse A|RN', 'Nurse B|LPN', 'Nurse D|RN', 'Nurse E|RN', 'CA C|CA', 'CA F|CA', 'CA G|CA'].map(function (x) { var p = x.split('|'); return { name: 'Sample, ' + p[0], job: p[1] }; });
    try { return JSON.parse(localStorage.getItem(CACHE)) || []; } catch (e) { return []; }
  }
  function roster(fresh) {
    if (window.DEMO || (!fresh && cached().length)) return Promise.resolve(cached());
    loading = loading || signIn().then(function () {
      return Promise.all([
        fetch('../CC/index.html').then(ok).then(function (r) { return r.text(); }),
        fetch(API + 'tracker_state?key=eq.app_state&select=value').then(ok).then(function (r) { return r.json(); })
      ]);
    }).then(function (res) {
      var block = res[0].match(/const BASE_STAFF = \[([\s\S]*?)\n\];/);
      if (!block) throw new Error('Could not read the Command Center roster');
      var jobs = {}, m, re = /name:\s*"([^"]+)"\s*,\s*job:\s*"([^"]+)"/g;
      while ((m = re.exec(block[1]))) jobs[m[1]] = m[2];
      var state = res[1][0] ? JSON.parse(res[1][0].value) : {};
      (state.customStaff || []).forEach(function (s) { if (s.name) jobs[s.name] = s.job || ''; });
      (state.removedStaff || []).forEach(function (n) { delete jobs[n]; });
      var list = Object.keys(jobs).sort().map(function (n) { return { name: n, job: jobs[n] }; });
      try { localStorage.setItem(CACHE, JSON.stringify(list)); } catch (e) {}
      return list;
    }).finally(function () { loading = null; });
    return loading;
  }
  // Nurses floating in from other units are typed in once and kept on this device.
  var OTHERS = 'daily_others_v1' + (window.DEMO || '');
  function others() { try { return JSON.parse(localStorage.getItem(OTHERS)) || []; } catch (e) { return []; } }
  function unitOf(name) { var p = others().filter(function (x) { return x.name === name; })[0]; return p ? p.job : ''; }
  function addOther() {
    var name = (prompt('Name (Last, First)') || '').trim();
    if (!name) return '';
    var unit = (prompt('Home unit they floated from, like 4B or ED') || '').trim();
    var list = others().filter(function (x) { return x.name !== name; }).concat({ name: name, job: unit ? 'float from ' + unit : 'float' });
    try { localStorage.setItem(OTHERS, JSON.stringify(list)); } catch (e) {}
    return name;
  }
  // A staff dropdown. "first" names are offered at the top; nothing is chosen unless "value" says so.
  function select(label, value, list, first, onchange) {
    var sel = el('select'); sel.setAttribute('aria-label', label);
    sel.appendChild(new Option(label, ''));
    var top = (first || []).filter(Boolean);
    list = list.concat(others().filter(function (o) { return !list.some(function (p) { return p.name === o.name; }); }));
    function opt(p) { return new Option(p.job ? p.name + ' (' + p.job + ')' : p.name, p.name); }
    if (top.length) {
      var g = el('optgroup'); g.label = 'Assigned to this room';
      top.forEach(function (n) { g.appendChild(new Option(n, n)); }); sel.appendChild(g);
    }
    list.forEach(function (p) { if (top.indexOf(p.name) < 0) sel.appendChild(opt(p)); });
    if (value && !list.some(function (p) { return p.name === value; }) && top.indexOf(value) < 0) sel.appendChild(new Option(value, value));
    var more = new Option('Float nurse / CA not listed…', '__other'); sel.appendChild(more);
    sel.value = value || '';
    var prev = sel.value;
    sel.onchange = function () {
      if (sel.value === '__other') {
        var name = addOther();
        if (!name) { sel.value = prev; return; }  // cancelled: keep what was there
        if (!Array.from(sel.options).some(function (o) { return o.value === name; })) sel.insertBefore(new Option(name + ' (' + unitOf(name) + ')', name), more);
        sel.value = name;
      }
      prev = sel.value;
      if (onchange) onchange(sel.value);
    };
    return sel;
  }
  window.staff = { list: cached, load: roster, select: select, unitOf: unitOf };

  function control(info) {
    var box = el('div', null, 'coach');
    function draw() {
      box.textContent = '';
      (sent()[info.key] || []).forEach(function (f) {
        var line = el('div', null, 'check');
        line.appendChild(el('span', 'On coaching: ' + f.name));
        var undo = el('button', 'Undo');
        undo.onclick = function () {
          var done = function () { var s = sent(); s[info.key] = (s[info.key] || []).filter(function (x) { return x.id !== f.id; }); keep(s); draw(); };
          if (window.DEMO) return done();
          undo.disabled = true;
          signIn().then(function () { return fetch(API + 'audit_findings?id=eq.' + encodeURIComponent(f.id), { method: 'DELETE' }); }).then(ok).then(done)
            .catch(function (e) { undo.disabled = false; alert('Not removed: ' + e.message); });
        };
        line.appendChild(undo); box.appendChild(line);
      });
      var waiting = (info.people || []).filter(function (n) { return !(sent()[info.key] || []).some(function (x) { return x.name === n; }); });
      if (waiting.length) {
        var all = el('button', 'Add ' + waiting.length + ' to coaching');
        all.onclick = function () {
          all.disabled = true;
          waiting.reduce(function (p, n) { return p.then(function () { return send(n); }); }, Promise.resolve()).then(draw)
            .catch(function (e) { alert('Not all were saved: ' + e.message); draw(); });
        };
        box.appendChild(all);
        return;
      }
      var add = el('button', (sent()[info.key] || []).length ? 'Add another person' : 'Add to coaching');
      add.onclick = function () {
        add.disabled = true; add.textContent = 'Loading staff…';
        roster().then(pick).catch(function (e) { alert(e.message); draw(); });
      };
      box.appendChild(add);
    }
    function send(name) {
      var id = 'daily-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
      var done = function () { var s = sent(); (s[info.key] = s[info.key] || []).push({ id: id, name: name }); keep(s); };
      if (window.DEMO) { done(); return Promise.resolve(); }
      return signIn().then(function () { return fetch(API + 'audit_findings', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ id: id, audit_type: info.type, finding_date: today(), status: 'open', unit: info.unit || null, staff_names: [name], tags: [info.tag] }) }); })
        .then(ok).then(done);
    }
    function pick(list) {
      box.lastChild.remove();
      var row = el('div', null, 'bar'), sel = select('Who?', info.who, list, info.first), save = el('button', 'Save');
      save.onclick = function () {
        var name = sel.value;
        if (!name) return alert('Pick a staff member.');
        if ((sent()[info.key] || []).some(function (x) { return x.name === name; })) return draw();
        save.disabled = true;
        send(name).then(draw).catch(function (e) { save.disabled = false; alert('Not saved: ' + e.message); });
      };
      row.appendChild(sel); row.appendChild(save); box.appendChild(row);
    }
    draw();
    return box;
  }
  window.coaching = { control: control };
})();
