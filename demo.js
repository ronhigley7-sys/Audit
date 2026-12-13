// Sample data for review (daily.html?demo). Uses separate storage keys, so real entries are never touched.
(function () {
  if (!/[?&]demo/.test(location.search)) return;
  window.DEMO = '_demo';
  function pad(n) { return String(n).padStart(2, '0'); }
  function day(back) { var d = new Date(Date.now() - (back || 0) * 86400000); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  var now = Date.now(), h = 3600000;
  localStorage.removeItem('daily_sent_v1_demo');
  function item(n, unit, room, type, text, status) { return { id: 'd' + n, unit: unit, room: room, type: type, text: text, status: status }; }
  localStorage.setItem('daily_audit_v1_demo', JSON.stringify({ day: day(), items: [
    item(1, '3B', '2-2', 'Code status / MOLST', 'MOLST form needs the DNI box checked', ''),
    Object.assign(item(2, '3C', '10', 'Foley', 'Foley placed, no order', 'missed'), { since: day(1) }),
    item(3, '3B', '6-1', 'Pain reassessment', 'Nurse A: 0817 oxycodone, no reassessment at 0917', 'fixed'),
    item(4, '3B', '3-2', 'Belongings', 'Belongings not documented', 'fixed'),
    item(5, '3C', '4-2', 'Pain goal', 'No pain goal on admission', ''),
    item(6, '3B', '12-1', 'Admission documentation', 'Height and weight missing', 'fixed')
  ], history: [{ day: day(1), total: 14, fixed: 12, missed: 2 }, { day: day(2), total: 11, fixed: 8, missed: 3 }, { day: day(3), total: 9, fixed: 9, missed: 0 }] }));
  function room(n, unit, num, ago, startAfter, si, once, daily) {
    var arrived = now - ago * h;
    return { id: 'r' + n, open: {}, unit: unit, room: num, arrived: arrived, started: startAfter ? arrived + startAfter * h : 0, si: si, once: once, daily: daily };
  }
  localStorage.setItem('daily_rooms_v1_demo', JSON.stringify({ day: day(), gone: { done: 0, total: 0 }, rooms: [
    room(1, '3B', '06-01', 15, 0, false, { adm: 'n', molst: 'y' }, {}),
    room(2, '3C', '04-02', 20, 6, true, { adm: 'y', molst: 'y' }, { interv: 'y', review: 'y', si_cssr: 'y', si_order: 'y', si_log: 'n', sit_sight: 'y', sit_distract: 'y', sit_food: 'n', si_belong: 'y', si_reassess: 'n', si_vitals: 'y', si_restraint: 'na', si_bert: 'na', si_dc: 'na' }),
    room(3, '3C', '08-01', 30, 14, false, { adm: 'y', molst: 'n' }, { interv: 'n', review: 'y', weight: 'n' }),
    room(4, '3B', '11-01', 3, 0, false, { adm: 'y' }, {}),
    room(5, '3B', '02-01', 26, 5, false, { adm: 'y', molst: 'y' }, { interv: 'y', review: 'y' })
  ].map(function (r) {
    if (r.id === 'r3') r.open = { molst: { since: day(2), label: 'MOLST / code status correct' }, weight: { since: day(1), label: 'Daily weight done' } };
    if (r.id === 'r2') r.open = { si_reassess: { since: day(3), label: 'SI: Re-assessments' } };
    return r; }).map(function (r) { if (r.id === 'r1') r.specimens = [{ id: 's1', what: 'Urine', ordered: now - 9 * h, collected: 0, missed: true }]; return r; }), history: [{ day: day(1), done: 118, total: 131, list: ['3C 08-01: Daily weight done', '3C 08-01: MOLST / code status correct', '3C 04-02: SI: Re-assessments'] }, { day: day(2), done: 102, total: 126 }, { day: day(3), done: 121, total: 128 }] }));
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.createElement('p');
    b.textContent = 'SAMPLE DATA – made up. '; b.style.cssText = 'background:#b3541e;color:#fff;padding:8px;border-radius:8px;font-weight:700';
    var a = document.createElement('a'); a.href = location.pathname; a.textContent = 'Open my real page'; a.style.color = '#fff';
    b.appendChild(a); document.body.insertBefore(b, document.body.firstChild);
  });
})();
