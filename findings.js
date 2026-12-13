// "Add to coaching": saves a missed item against a staff member so it shows on their Command Center coaching form.
// Sends only staff name, audit kind, item label, unit and date. Never room numbers or note text.
(function () {
  var API = 'https://xnsdvdfceflmagfhpycw.supabase.co/rest/v1/';
  var SENT = 'daily_sent_v1' + (window.DEMO || '');
  var names = null, loading = null;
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
  function roster() {
    if (window.DEMO) return Promise.resolve(['Sample, Nurse A', 'Sample, Nurse B', 'Sample, CA C']);
    if (names) return Promise.resolve(names);
    loading = loading || signIn().then(function () {
      return Promise.all([
        fetch('../CC/index.html').then(ok).then(function (r) { return r.text(); }),
        fetch(API + 'tracker_state?key=eq.app_state&select=value').then(ok).then(function (r) { return r.json(); })
      ]);
    }).then(function (res) {
      var block = res[0].match(/const BASE_STAFF = \[([\s\S]*?)\n\];/);
      if (!block) throw new Error('Could not read the Command Center roster');
      var list = [], m, re = /name:\s*"([^"]+)"/g;
      while ((m = re.exec(block[1]))) list.push(m[1]);
      var state = res[1][0] ? JSON.parse(res[1][0].value) : {};
      (state.customStaff || []).forEach(function (s) { list.push(s.name); });
      var gone = new Set(state.removedStaff || []);
      names = Array.from(new Set(list)).filter(function (n) { return n && !gone.has(n); }).sort();
      return names;
    }).finally(function () { loading = null; });
    return loading;
  }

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
      var add = el('button', (sent()[info.key] || []).length ? 'Add another person' : 'Add to coaching');
      add.onclick = function () {
        add.disabled = true; add.textContent = 'Loading staff…';
        roster().then(pick).catch(function (e) { alert(e.message); draw(); });
      };
      box.appendChild(add);
    }
    function pick(list) {
      box.lastChild.remove();
      var row = el('div', null, 'bar'), sel = el('select'), save = el('button', 'Save');
      sel.setAttribute('aria-label', 'Staff member');
      sel.appendChild(new Option('Who?', ''));
      list.forEach(function (n) { sel.appendChild(new Option(n, n)); });
      save.onclick = function () {
        var name = sel.value;
        if (!name) return alert('Pick a staff member.');
        if ((sent()[info.key] || []).some(function (x) { return x.name === name; })) return draw();
        var id = 'daily-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
        var done = function () { var s = sent(); (s[info.key] = s[info.key] || []).push({ id: id, name: name }); keep(s); draw(); };
        if (window.DEMO) return done();
        save.disabled = true;
        fetch(API + 'audit_findings', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ id: id, audit_type: info.type, finding_date: today(), status: 'open', unit: info.unit || null, staff_names: [name], tags: [info.tag] }) })
          .then(ok).then(done).catch(function (e) { save.disabled = false; alert('Not saved: ' + e.message); });
      };
      row.appendChild(sel); row.appendChild(save); box.appendChild(row);
    }
    draw();
    return box;
  }
  window.coaching = { control: control };
})();
