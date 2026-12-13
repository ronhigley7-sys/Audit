// Complaints and kudos, saved to Command Center: complaints to its Incident Log, kudos to its Recognition tab.
// Sends the staff names, who it came from, the date and what you type. No patient name or room number fields.
(function () {
  var URL_ = 'https://xnsdvdfceflmagfhpycw.supabase.co/rest/v1/tracker_state';
  var STORE = 'daily_feedback_v1' + (window.DEMO || '');
  var $ = function (id) { return document.getElementById(id); };
  var picked = [];
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function pad(n) { return String(n).padStart(2, '0'); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function saved() { try { return JSON.parse(localStorage.getItem(STORE)) || []; } catch (e) { return []; } }
  function keep(list) { try { localStorage.setItem(STORE, JSON.stringify(list.slice(0, 50))); } catch (e) {} }

  // Same version check Command Center uses, so a save from another screen is never overwritten.
  function change(edit, tries) {
    if (window.DEMO) return Promise.resolve();
    if (!window.ccSignOut) return Promise.reject(new Error('Sign-in has not loaded. Reload the page.'));
    tries = tries || 0;
    function ok(r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
    return fetch(URL_ + '?key=eq.app_state&select=value,updated_at', { cache: 'no-store' }).then(ok).then(function (rows) {
      if (!rows.length || !rows[0].value) throw new Error('Command Center data could not be read');
      var state = JSON.parse(rows[0].value);
      edit(state);
      return fetch(URL_ + '?key=eq.app_state&updated_at=eq.' + encodeURIComponent(rows[0].updated_at), {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ value: JSON.stringify(state), updated_at: new Date().toISOString(), updated_by: 'daily-page' })
      }).then(ok).then(function (done) {
        if (done.length) return;
        if (tries >= 4) throw new Error('Command Center is busy, try again');
        return change(edit, tries + 1);
      });
    });
  }

  function chips() {
    var box = $('fbWho'); box.textContent = '';
    picked.forEach(function (n) {
      var b = el('button', n + ' ✕'); b.onclick = function () { picked = picked.filter(function (z) { return z !== n; }); chips(); };
      box.appendChild(b);
    });
    var sel = window.staff.select('Add staff…', '', window.staff.list().filter(function (p) { return picked.indexOf(p.name) < 0; }), [], function (v) {
      if (v && picked.indexOf(v) < 0) picked.push(v);
      chips();
    });
    box.appendChild(sel);
  }

  function draw() {
    var box = $('fbList'); box.textContent = '';
    saved().slice(0, 10).forEach(function (f) {
      var card = el('div', null, 'item');
      card.appendChild(el('strong', (f.kind === 'kudos' ? 'Kudos' : 'Complaint') + ' · ' + f.date + ' · from ' + f.from.toLowerCase()));
      card.appendChild(el('div', f.staff.join('; '), 'meta'));
      card.appendChild(el('div', f.text));
      var rm = el('button', 'Delete');
      rm.onclick = function () {
        if (!confirm('Delete this from here and from Command Center?')) return;
        rm.disabled = true;
        change(function (s) {
          function drop(x) { return f.ids.indexOf(x.id) < 0; }
          if (f.kind === 'kudos') s.recognition = (s.recognition || []).filter(drop);
          else s.incidentReports = (s.incidentReports || []).filter(drop);
        }).then(function () { keep(saved().filter(function (z) { return z.ids[0] !== f.ids[0]; })); draw(); })
          .catch(function (e) { rm.disabled = false; alert('Not deleted: ' + e.message); });
      };
      card.appendChild(rm); box.appendChild(card);
    });
  }

  $('fbOpen').onclick = function () {
    var form = $('fbForm'); form.hidden = false; chips(); form.scrollIntoView();
    if (!window.DEMO && !window.staff.list().length) window.staff.load().then(chips).catch(function (e) { alert('Staff names did not load: ' + e.message); });
  };
  $('fbCancel').onclick = function () { $('fbForm').hidden = true; };
  $('fbSave').onclick = function () {
    var kind = $('fbKind').value, from = $('fbFrom').value, date = $('fbDate').value || today(), text = $('fbText').value.trim(), who = picked.slice();
    if (!who.length) return alert('Add at least one staff member.');
    if (!text) return alert('Type what was said.');
    var now = Date.now(), time = new Date().toTimeString().slice(0, 5), ids, edit;
    if (kind === 'kudos') {
      // One entry each, so it shows on every person's profile.
      var type = from === 'Staff' || from === 'Provider' ? 'Peer' : from === 'Leader' ? 'Director' : 'Compliment';
      var rows = who.map(function (n, i) { return { id: 'rec_' + now + '_' + i, name: n, type: type, date: date, submittedBy: from, description: text, ts: now }; });
      ids = rows.map(function (r) { return r.id; });
      edit = function (s) { s.recognition = rows.filter(function (r) { return !(s.recognition || []).some(function (x) { return x.id === r.id; }); }).concat(s.recognition || []); };
    } else {
      var entry = { id: 'inc_' + now, date: date, time: time, room: '', patient: '', type: 'Complaint', severity: '', rlNumber: '', status: 'Open', followUp: '', staff: who.join('; '), notes: 'From ' + from.toLowerCase() + ': ' + text, ts: now };
      ids = [entry.id];
      edit = function (s) { if (!(s.incidentReports || []).some(function (x) { return x.id === entry.id; })) s.incidentReports = [entry].concat(s.incidentReports || []); };
    }
    $('fbSave').disabled = true;
    change(edit).then(function () {
      keep([{ ids: ids, kind: kind, from: from, date: date, staff: who, text: text }].concat(saved()));
      picked = []; $('fbText').value = ''; $('fbForm').hidden = true; draw();
    }).catch(function (e) { alert('Not saved: ' + e.message); }).then(function () { $('fbSave').disabled = false; });
  };
  $('fbDate').value = today();
  draw();
})();
