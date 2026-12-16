/* sync.js: optional cloud sync through Firebase (Google sign-in + Firestore).
   Nothing here runs until you save your Firebase web config on the Progress page, so the site stays
   fully local and offline for anyone who never sets it up. The config lives in this browser only,
   never in the repo. Each signed-in person reads and writes one document: redline/<their user id>. */
(function () {
  'use strict';
  const { h } = R;
  const S = R.state;
  const CFG_KEY = 'redline.firebase';
  const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
  // Settings (like the narration voice) differ per device, so they stay local and are never synced.
  const SYNCED = ['q', 'lessons', 'hands', 'cards', 'mocks', 'sandbox', 'baseline', 'path', 'fix', 'arena'];

  /* ---------- merge: combine two copies of progress without losing either one ---------- */
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
  const keys = (a, b) => Array.from(new Set(Object.keys(a).concat(Object.keys(b))));
  function byKey(a, b, pick) { a = obj(a); b = obj(b); const out = {}; keys(a, b).forEach((k) => { out[k] = !(k in a) ? b[k] : !(k in b) ? a[k] : pick(a[k], b[k]); }); return out; }
  function unionAt(x, y) { const seen = {}; return [].concat(Array.isArray(x) ? x : [], Array.isArray(y) ? y : []).filter((e) => e && !seen[e.at] && (seen[e.at] = 1)).sort((p, q) => num(p.at) - num(q.at)); }
  const later = (x, y, f) => (num(f(y)) > num(f(x)) ? y : x);

  function merge(L, C) {
    L = obj(L); C = obj(C);
    const out = {};
    // Answers: keep the copy with more attempts, then the newer one.
    out.q = byKey(L.q, C.q, (x, y) => (num(y.a) > num(x.a) || (num(y.a) === num(x.a) && num(y.t) > num(x.t)) ? y : x));
    // Lessons store the time they were finished.
    out.lessons = byKey(L.lessons, C.lessons, (x, y) => Math.max(num(x), num(y)) || x || y);
    out.hands = byKey(L.hands, C.hands, (x, y) => ({ best: Math.max(num(obj(x).best), num(obj(y).best)), tries: Math.max(num(obj(x).tries), num(obj(y).tries)) }));
    out.sandbox = byKey(L.sandbox, C.sandbox, (x, y) => ({ wins: Math.max(num(obj(x).wins), num(obj(y).wins)), tries: Math.max(num(obj(x).tries), num(obj(y).tries)) }));
    // Catch-up modules: keep the newest finished retry on either device.
    out.fix = byKey(L.fix, C.fix, (x, y) => later(x, y, (f) => obj(f).at));
    // Scenario modes: keep the best score and the newest play.
    out.arena = byKey(L.arena, C.arena, (x, y) => Object.assign({}, later(x, y, (a) => obj(a).at), { best: Math.max(num(obj(x).best), num(obj(y).best)) }));
    // Flashcards: the most recent review wins (older saves have no time, so fall back to the later due date).
    out.cards = byKey(L.cards, C.cards, (x, y) => (num(obj(y).at) !== num(obj(x).at) ? later(x, y, (c) => obj(c).at) : later(x, y, (c) => obj(c).due)));
    // Mock exams: every finished attempt from both devices and the newest result.
    // An unfinished attempt belongs to the device it was started on, so only this device's one is kept.
    out.mocks = byKey(L.mocks, C.mocks, (x, y) => { x = obj(x); y = obj(y);
      const m = Object.assign({}, y, x, { history: unionAt(x.history, y.history) });
      const last = later(x.last, y.last, (l) => obj(l).at); if (last) m.last = last; else delete m.last;
      if (x.inProgress) m.inProgress = x.inProgress; else delete m.inProgress;
      return m; });
    Object.keys(out.mocks).forEach((k) => { if (!obj(L.mocks)[k] && out.mocks[k]) { out.mocks[k] = Object.assign({}, out.mocks[k]); delete out.mocks[k].inProgress; } });
    // Baseline: the copy with the newest finished baseline wins; histories are combined.
    { const x = obj(L.baseline), y = obj(C.baseline);
      const lx = num(obj(x.last).at), ly = num(obj(y.last).at);
      const win = ly > lx ? y : x;
      out.baseline = Object.assign({}, win, { history: unionAt(x.history, y.history) });
      if (x.inProgress) out.baseline.inProgress = x.inProgress; else delete out.baseline.inProgress;
      if (!out.baseline.history.length && !x.history && !y.history) delete out.baseline.history; }
    // Pathway: start from the newest baseline, keep every step you ticked on either device.
    { const x = obj(L.path), y = obj(C.path);
      out.path = Object.assign({}, y, x, { manual: Object.assign({}, obj(y.manual), obj(x.manual)) });
      const since = Math.max(num(x.since), num(y.since)); if (since) out.path.since = since; }
    return out;
  }

  // Unfinished attempts never go to the cloud (see above).
  function forCloud(m) {
    const c = Object.assign({}, m, { mocks: {}, baseline: Object.assign({}, m.baseline) });
    delete c.baseline.inProgress;
    Object.keys(obj(m.mocks)).forEach((k) => { c.mocks[k] = Object.assign({}, m.mocks[k]); delete c.mocks[k].inProgress; });
    return c;
  }

  /* ---------- config ---------- */
  // Accepts the snippet straight from the Firebase console (const firebaseConfig = {...}) or plain JSON.
  function parseConfig(text) {
    const cfg = {}; const re = /["']?(\w+)["']?\s*:\s*["']([^"'\s]+)["']/g; let m;
    while ((m = re.exec(String(text || '')))) cfg[m[1]] = m[2];
    return validConfig(cfg);
  }
  function validConfig(c) {
    c = obj(c);
    const ok = /^[\w-]{20,80}$/.test(c.apiKey || '') && /^[a-z0-9.-]{4,120}$/.test(c.authDomain || '') && /^[a-z0-9-]{4,60}$/.test(c.projectId || '') && /^[\w:.-]{8,120}$/.test(c.appId || '');
    if (!ok) return null;
    const out = { apiKey: c.apiKey, authDomain: c.authDomain, projectId: c.projectId, appId: c.appId };
    if (/^[\w.-]{4,120}$/.test(c.storageBucket || '')) out.storageBucket = c.storageBucket;
    if (/^\d{4,20}$/.test(c.messagingSenderId || '')) out.messagingSenderId = c.messagingSenderId;
    return out;
  }
  const getCfg = () => { try { return validConfig(JSON.parse(localStorage.getItem(CFG_KEY) || 'null')); } catch (e) { return null; } };
  const b64 = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

  /* ---------- the sync engine ---------- */
  const Y = (R.sync = { status: 'off', user: null, lastSync: 0, error: '', merge, parseConfig });
  let fb = null, timer = null, busy = false, again = false, listeners = [];
  const set = (st, err) => { Y.status = st; Y.error = err || ''; listeners.forEach((f) => { try { f(); } catch (e) {} }); drawPill(); };
  Y.onChange = (f) => { listeners.push(f); return () => (listeners = listeners.filter((g) => g !== f)); };

  async function start() {
    const cfg = getCfg();
    if (!cfg) return set('off');
    if (fb) return;
    set('loading');
    try {
      const [app, auth, fs] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
      const a = app.initializeApp(cfg);
      fb = { auth: auth.getAuth(a), db: fs.getFirestore(a), A: auth, F: fs };
    } catch (e) {
      fb = null; return set('offline', 'Could not load Firebase. Check your connection; progress keeps saving on this device.');
    }
    fb.A.getRedirectResult(fb.auth).catch((e) => set('signedout', friendly(e)));
    fb.A.onAuthStateChanged(fb.auth, (u) => { Y.user = u ? { email: u.email || '', name: u.displayName || '' } : null; if (u) { set('syncing'); syncNow(); } else set('signedout'); });
  }

  // Read the cloud copy, merge it with this device, write the result back and keep it here too.
  async function syncNow() {
    if (!fb || !fb.auth.currentUser) return;
    if (busy) { again = true; return; }
    busy = true; set('syncing');
    try {
      const uid = fb.auth.currentUser.uid, F = fb.F;
      const ref = F.doc(fb.db, 'redline', uid);
      const merged = await F.runTransaction(fb.db, async (tx) => {
        const snap = await tx.get(ref);
        let cloud = {};
        if (snap.exists()) { try { cloud = JSON.parse(snap.data().state || '{}'); } catch (e) { cloud = {}; } }
        const local = {}; SYNCED.forEach((k) => (local[k] = S[k]));
        const m = merge(local, cloud);
        const text = JSON.stringify(forCloud(m));
        if (!snap.exists() || snap.data().state !== text) tx.set(ref, { state: text, updated: F.serverTimestamp(), v: 1 });
        return m;
      });
      const before = JSON.stringify(SYNCED.map((k) => S[k]));
      SYNCED.forEach((k) => (S[k] = merged[k]));
      if (JSON.stringify(SYNCED.map((k) => S[k])) !== before) { saveLocal(); refreshView(); }
      Y.lastSync = Date.now(); set('synced');
    } catch (e) { set('error', friendly(e)); }
    busy = false;
    if (again) { again = false; schedule(1500); }
  }
  const schedule = (ms) => { if (!fb || !fb.auth.currentUser) return; clearTimeout(timer); timer = setTimeout(syncNow, ms == null ? 2500 : ms); };
  Y.syncNow = syncNow;

  // Every local save also queues a cloud sync a moment later (several quick answers become one write).
  const saveLocal = R.save;
  R.save = function () { saveLocal(); schedule(); };

  // Redraw only pages that show totals, so a sync never interrupts a quiz or a lesson in progress.
  function refreshView() {
    const route = (location.hash.replace(/^#\/?/, '') || 'home').split('/')[0] || 'home';
    if (['home', 'path', 'weak', 'settings', 'baselineresults', 'cards', 'handson'].includes(route)) window.dispatchEvent(new HashChangeEvent('hashchange'));
    else R.toast('Progress from your other device was merged in.');
  }

  function friendly(e) {
    const c = (e && e.code) || '';
    if (c === 'auth/unauthorized-domain') return 'Firebase does not allow this site yet. Add ' + location.hostname + ' under Authentication, Settings, Authorized domains.';
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return 'Sign-in was closed before it finished.';
    if (c === 'auth/operation-not-allowed') return 'Google sign-in is not turned on yet in Firebase Authentication.';
    if (c === 'permission-denied') return 'Firestore refused the write. Check that the security rules from the README are published.';
    if (c === 'unavailable' || c === 'auth/network-request-failed') return 'You are offline. Progress keeps saving here and syncs when you are back online.';
    return 'Sync problem: ' + (c || (e && e.message) || 'unknown error');
  }

  Y.signIn = async function () {
    if (!fb) return;
    const p = new fb.A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    try { await fb.A.signInWithPopup(fb.auth, p); }
    catch (e) {
      // Some browsers block the pop-up window; a full-page redirect is the fallback.
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(e.code)) { try { await fb.A.signInWithRedirect(fb.auth, p); } catch (e2) { set('signedout', friendly(e2)); } }
      else set('signedout', friendly(e));
    }
  };
  Y.signOut = async function () { if (fb) { await fb.A.signOut(fb.auth); R.toast('Signed out. Progress stays on this device.'); } };
  Y.saveConfig = function (text) {
    const cfg = parseConfig(text);
    if (!cfg) { alert('That does not look like a Firebase web config. Copy the firebaseConfig block from Project settings, Your apps.'); return false; }
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) { alert('This browser would not store the config.'); return false; }
    start(); return true;
  };
  Y.forget = function () {
    if (!confirm('Disconnect this browser from Firebase? Your progress stays on this device and in the cloud.')) return;
    const go = () => { try { localStorage.removeItem(CFG_KEY); } catch (e) {} location.reload(); };
    if (fb && fb.auth.currentUser) fb.A.signOut(fb.auth).then(go, go); else go();
  };
  Y.setupLink = () => { const c = getCfg(); return c ? location.origin + location.pathname + '#/sync/' + b64(JSON.stringify(c)) : ''; };
  Y.configured = () => !!getCfg();
  // Test hook: lets the offline test suite plug in a stand-in for Firebase.
  Y._attach = (x) => { fb = x; };

  /* ---------- small status pill in the top bar ---------- */
  function drawPill() {
    const pill = document.getElementById('syncpill'); if (!pill) return;
    const map = { loading: ['Connecting', ''], signedout: ['Sign in to sync', 'warn'], syncing: ['Syncing', ''], synced: ['Synced', 'good'], error: ['Sync issue', 'bad'], offline: ['Offline', 'warn'] };
    const v = map[Y.status];
    pill.hidden = !v; if (!v) return;
    pill.textContent = v[0]; pill.className = 'syncpill ' + v[1];
  }

  /* ---------- the Progress page panel ---------- */
  R.syncPanel = function () {
    const box = h('div.panel.stack.syncbox');
    const draw = () => {
      box.innerHTML = '';
      box.append(h('div.spread', h('h2', { style: 'margin:0' }, 'Sync across devices'), Y.status !== 'off' ? h('span.chip.' + (Y.status === 'synced' ? 'good' : Y.status === 'error' ? 'bad' : 'warn'), (document.getElementById('syncpill') || {}).textContent || Y.status) : null));
      if (!Y.configured()) {
        const ta = h('textarea', { placeholder: 'Paste the firebaseConfig block from the Firebase console here', 'aria-label': 'Firebase web config', spellcheck: 'false' });
        box.append(h('p.small.muted', 'Progress saves in this browser. To share it between your phone and your computer, connect your own Firebase project once (the README has the short setup list), then sign in with Google on each device. The config stays in this browser and is never added to the site code.'),
          ta, h('div.row', h('button.btn.primary', { onclick: () => { if (Y.saveConfig(ta.value)) draw(); } }, 'Save and connect')));
        return;
      }
      if (Y.error) box.append(h('p.small', { style: 'color:var(--amber)' }, Y.error));
      if (Y.status === 'loading') box.append(h('p.small.muted', 'Connecting to Firebase...'));
      if (Y.user) {
        box.append(h('p.small', 'Signed in as ', h('strong', Y.user.email || Y.user.name), Y.lastSync ? '. Last synced ' + new Date(Y.lastSync).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.' : '.'),
          h('div.row', h('button.btn.primary', { onclick: syncNow }, 'Sync now'), h('button.btn', { onclick: copyLink }, 'Copy setup link for another device'), h('button.btn.ghost', { onclick: Y.signOut }, 'Sign out')));
      } else if (Y.status !== 'loading') {
        box.append(h('p.small.muted', 'Sign in with the same Google account on each device. Your first sign-in uploads what this device already has, and anything already in the cloud is merged in, so nothing is lost.'),
          h('div.row', Y.status === 'offline' ? h('button.btn.primary', { onclick: () => { fb = null; start(); } }, 'Try again') : h('button.btn.primary', { onclick: Y.signIn }, 'Sign in with Google'), h('button.btn', { onclick: copyLink }, 'Copy setup link for another device')));
      }
      box.append(h('button.btn.sm.ghost', { onclick: Y.forget }, 'Disconnect Firebase on this browser'));
    };
    function copyLink() {
      const link = Y.setupLink();
      const done = () => R.toast('Setup link copied. Open it on your other device, then sign in.');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, () => prompt('Copy this link:', link));
      else prompt('Copy this link:', link);
    }
    draw();
    const off = Y.onChange(draw);
    const prev = R.cleanup; R.cleanup = () => { off(); if (typeof prev === 'function') prev(); };
    return box;
  };

  // Setup link: #/sync/<config>. It asks first, so a link from someone else cannot quietly point this browser at their project.
  R.routes.sync = function (main, args) {
    let cfg = null; try { cfg = validConfig(JSON.parse(unb64(args[0] || ''))); } catch (e) { cfg = null; }
    if (cfg && confirm('Connect this browser to Firebase project "' + cfg.projectId + '" to sync your Redline progress?')) {
      try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {}
      start();
    } else if (!cfg) R.toast('That setup link is not valid.');
    location.replace(location.pathname + '#/settings');
  };

  // Pick up the other device's progress when you come back to this tab or get back online.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(300); });
  window.addEventListener('online', () => { if (!fb) start(); else schedule(300); });
  window.addEventListener('DOMContentLoaded', drawPill);
  start();
})();
