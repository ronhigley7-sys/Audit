// Your sign-in is required to see the page. On a computer it also locks after 15 minutes without use.
// This hides the screen; entries stay in this browser, so keep Windows locked when you step away.
(function () {
  if (window.DEMO) return;
  var SESSION = 'ron_cc_session', ACTIVE = 'daily_active', IDLE = 15 * 60000;
  var computer = window.matchMedia('(pointer: fine)').matches;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function idle() { var last = +get(ACTIVE); return computer && last && Date.now() - last > IDLE; }
  function signOut() { try { localStorage.removeItem(SESSION); localStorage.removeItem(ACTIVE); } catch (e) {} location.reload(); }

  // Hide everything before the sign-in box is drawn.
  var hide = document.createElement('style');
  hide.textContent = 'body>*:not(#ownerLogin){visibility:hidden}';
  if (idle()) { try { localStorage.removeItem(SESSION); } catch (e) {} }
  if (!get(SESSION)) document.head.appendChild(hide);

  var s = document.createElement('script');
  s.src = 'owner-auth.js'; // shows the sign-in box when signed out
  s.onerror = function () { if (!get(SESSION)) alert('Sign-in did not load. Check the connection and reload.'); };
  document.head.appendChild(s);

  // Signed out here or in Command Center: cover the page again.
  window.addEventListener('storage', function (e) { if (e.key === SESSION && !e.newValue) location.reload(); });
  if (!get(SESSION)) {
    window.addEventListener('storage', function (e) { if (e.key === SESSION && e.newValue) location.reload(); });
    return;
  }
  set(ACTIVE, Date.now());
  ['pointerdown', 'keydown', 'scroll'].forEach(function (n) {
    window.addEventListener(n, function () { if (idle()) return signOut(); set(ACTIVE, Date.now()); }, { capture: true, passive: true });
  });
  setInterval(function () { if (idle()) signOut(); }, 30000);
  if (computer) {
    var b = document.getElementById('lock');
    b.hidden = false; b.onclick = signOut;
  }
})();
