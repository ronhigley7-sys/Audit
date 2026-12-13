// Sample data for review (daily.html?demo). Uses separate storage keys, so real entries are never touched.
(function () {
  if (!/[?&]demo/.test(location.search)) return;
  window.DEMO = '_demo';
  function pad(n) { return String(n).padStart(2, '0'); }
  function day(back) { var d = new Date(Date.now() - (back || 0) * 86400000); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  var now = Date.now(), h = 3600000;
  function item(n, unit, room, type, text, status) { return { id: 'd' + n, unit: unit, room: room, type: type, text: text, status: status }; }
  localStorage.setItem('daily_audit_v1_demo', JSON.stringify({ day: day(), history: [], items: [
    item(1, '3B', '2-2', 'Code status / MOLST', 'MOLST form needs the DNI box checked', ''),
    Object.assign(item(2, '3C', '10', 'Foley', 'Foley placed, no order', 'missed'), { since: day(1) }),
    item(3, '3B', '6-1', 'Pain reassessment', '0817 oxycodone, no reassessment at 0917', 'fixed'),
    item(4, '3B', '3-2', 'Belongings', 'Belongings not documented', 'fixed'),
    item(5, '3C', '4-2', 'Pain goal', 'No pain goal on admission', ''),
    item(6, '3B', '12-1', 'Admission documentation', 'Height and weight missing', 'fixed'),
    item(7, '3B', '5-1', 'Central line', 'PICC dressing not dated', 'missed'),
    item(8, '3C', '7-2', 'Daily weight', 'No weight charted for CHF patient', ''),
    item(9, '3B', '16-1', 'Specimen', 'Stool sample not sent', 'fixed')
  ] }));
  var S = 'Sample, ';
  function room(n, unit, num, ago, startAfter, si, once, daily, more) {
    var arrived = ago ? now - ago * h : 0;
    return Object.assign({ id: 'r' + n, open: {}, unit: unit, room: num, arrived: arrived, started: startAfter ? arrived + startAfter * h : 0, si: si, once: once, daily: daily }, more);
  }
  function who(nurse, ca, more) { return Object.assign({ nurse: S + nurse, ca: S + ca }, more); }
  function night(nurse, ca) { return { date: day(1), nurse: S + nurse, ca: S + ca }; }
  var allSi = { si_cssr: 'y', si_order: 'y', si_log: 'y', si_belong: 'y', si_reassess: 'y', si_vitals: 'y', si_restraint: 'na', si_bert: 'na', si_dc: 'na' };
  var allSit = { sit_sight: 'y', sit_distract: 'y', sit_food: 'y', sit_unsafe: 'y', sit_scrubs: 'y', sit_tips: 'na', sit_log: 'y', sit_checklist: 'y' };
  var rooms = [
    room(1, '3B', '06-01', 15, 0, false, { adm: 'n', molst: 'y' }, who('Nurse A', 'CA C', { foley_order: 'n', foley_ind: 'y', foley_peri: 'y', foley_bag: 'y', foley_secure: 'n' }), { night: night('Nurse D', 'CA F'), foley: true, foleyReason: 'retention',
      specimens: [{ id: 's1', what: 'Urine', ordered: now - 9 * h, collected: 0, missed: true }] }),
    room(2, '3C', '04-02', 20, 6, true, { adm: 'y', molst: 'y' }, who('Nurse B', 'CA G', { interv: 'y', review: 'y', si_cssr: 'y', si_order: 'y', si_log: 'n', sit_sight: 'y', sit_distract: 'y', sit_food: 'n', si_belong: 'y', si_reassess: 'n', si_vitals: 'y', si_restraint: 'na', si_bert: 'na', si_dc: 'na' }),
      { night: night('Nurse E', 'CA F'), open: { si_reassess: { since: day(3), label: 'SI: Re-assessments' } } }),
    room(3, '3C', '08-01', 30, 14, false, { adm: 'y', molst: 'n' }, who('Nurse D', 'CA C', { interv: 'n', review: 'y', weight: 'n' }),
      { open: { molst: { since: day(2), label: 'MOLST / code status correct' }, weight: { since: day(1), label: 'Daily weight done' } } }),
    room(4, '3B', '11-01', 3, 0, false, { adm: 'y' }, who('Nurse E', 'CA F'), { specimens: [{ id: 's4', what: 'Blood culture', ordered: now - 2 * h, collected: 0 }] }),
    room(5, '3B', '02-01', 26, 5, false, { adm: 'y', molst: 'y' }, who('Nurse A', 'CA G', { interv: 'y', review: 'y', weight: 'y' })),
    room(6, '3B', '14-01', 0, 0, false, { molst: 'y' }, who('Nurse B', 'CA C', { interv: 'y', review: 'y', weight: 'y' }),
      { specimens: [{ id: 's6', what: 'Sputum', ordered: now - 8 * h, collected: now - 6 * h }] }),
    room(7, '3B', '17-02', 40, 9, false, { adm: 'y', molst: 'y' }, who('Nurse D', 'CA F', { interv: 'y', review: 'n', weight: 'na', line_picc_need: 'y', line_picc_dress: 'n', line_picc_caps: 'y', line_picc_chg: 'y', line_picc_arm: 'y' }), { night: night('Nurse A', 'CA G'), lines: ['picc'] }),
    room(8, '3C', '12-01', 10, 7, true, { adm: 'y', molst: 'y' }, who('Nurse E', 'CA G', Object.assign({ interv: 'y', review: 'y' }, allSi, allSit))),
    room(9, '3C', '10-01', 0, 0, false, {}, who('Nurse B', 'CA C', { review: 'y', weight: 'y', line_hd_need: 'y', line_hd_dress: 'y', line_hd_hdonly: 'n', line_hd_chg: 'y', line_portoff_site: 'y' }), { lines: ['hd', 'portoff'], foley: true, foleyReason: 'other' })
  ];
  function dose(id, route, ago, after) { var g = now - ago * 60000; return { id: id, route: route, given: g, done: after ? g + after * 60000 : 0 }; }
  rooms[0].pains = [dose('p1', 'po', 190, 0)];
  rooms[1].pains = [dose('p2', 'iv', 130, 22)];
  rooms[4].pains = [dose('p3', 'po', 300, 95)];
  rooms[7].pains = [dose('p4', 'iv', 10, 0)];
  localStorage.setItem('daily_others_v1_demo', JSON.stringify([{ name: 'Sample, Nurse H', job: 'float from 4B' }, { name: 'Sample, Nurse J', job: 'float from ED' }]));
  rooms[0].pains[0].by = S + 'Nurse H'; rooms[1].pains[0].by = S + 'Nurse B'; rooms[4].pains[0].by = S + 'Nurse J'; rooms[7].pains[0].by = S + 'Nurse E';
  rooms[2].molstWhy = ['unsigned', 'sticker'];
  rooms[6].arrived = now - 200 * h; rooms[6].started = rooms[6].arrived + 9 * h; rooms[6].onceOn = { adm: day(8), molst: day(8) };
  rooms[2].acct = { weight: [S + 'CA C', S + 'CA F'] };
  localStorage.setItem('daily_feedback_v1_demo', JSON.stringify([
    { ids: ['demo_k'], kind: 'kudos', from: 'Family', date: day(), staff: [S + 'Nurse A', S + 'CA C'], text: 'Family said the team explained everything and checked in often.' },
    { ids: ['demo_c'], kind: 'complaint', from: 'Patient', date: day(1), staff: [S + 'CA F', S + 'CA G'], text: 'Call light took too long overnight.' }
  ]));
  // Two weeks of made-up past days; each one opens to show what was missed.
  var carried = ['3C 04-02: SI: Re-assessments', '3C 08-01: MOLST / code status correct', '3C 08-01: Daily weight done', '3C 10: Foley - Foley placed, no order'];
  var pool = ['3B 02-02: Daily weight done', '3B 05-01: Central line - dressing not dated', '3B 07-01: Care plan reviewed today', '3B 09-01: Pain reassessment - no follow up after oxycodone',
    '3B 12-01: Admission documentation complete', '3B 15-01: Urine specimen collection', '3B 18-02: MOLST / code status correct', '3C 03-01: Care plan started within 12 h',
    '3C 05-01: SI: Sitter log', '3C 07-02: Pain goal - none charted', '3C 09-01: Belongings - not documented', '3C 11-01: Sitter: Patient safety checklist complete',
    '3C 14-01: Care plan has interventions', '3B 19-01: Daily weight done'];
  var counts = [3, 5, 4, 8, 6, 11, 5, 3, 9, 7, 4, 2, 10, 6], past = [], at = 0;
  counts.forEach(function (count, k) {
    var list = k === 0 ? carried.slice(0, 4) : k === 1 ? carried.slice(0, 2) : k === 2 ? carried.slice(0, 1) : [];
    while (list.length < count) list.push(pool[at++ % pool.length]);
    var total = 112 + (k * 7) % 23;
    past.push({ day: day(k + 1), done: total - list.length, total: total, list: list });
  });
  localStorage.setItem('daily_rooms_v1_demo', JSON.stringify({ day: day(), gone: { done: 0, total: 0 }, rooms: rooms, history: past }));
  localStorage.setItem('daily_sent_v1_demo', JSON.stringify({ 'r3|molst|once': [{ id: 'demo1', name: S + 'Nurse D' }] }));
  // A morning sheet already printed, so the end-of-shift sheet can show what got done since.
  localStorage.setItem('daily_print_v1_demo', JSON.stringify({ day: day(), items: [
    { key: 'r5|weight', place: '3B 02-01', text: 'Daily weight done' },
    { key: 'r6|spec_s6', place: '3B 14-01', text: 'Collect Sputum specimen' },
    { key: 'note|d3', place: '3B 06-01', text: 'Pain reassessment - 0817 oxycodone, no reassessment at 0917' },
    { key: 'note|d4', place: '3B 03-02', text: 'Belongings - Belongings not documented' }
  ] }));
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.createElement('p');
    b.textContent = 'SAMPLE DATA – made up. '; b.style.cssText = 'background:#b3541e;color:#fff;padding:8px;border-radius:8px;font-weight:700';
    var a = document.createElement('a'); a.href = location.pathname; a.textContent = 'Open my real page'; a.style.color = '#fff';
    b.appendChild(a); document.body.insertBefore(b, document.body.firstChild);
  });
})();
