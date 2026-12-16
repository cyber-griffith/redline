/* core.js: shared helpers, saved progress (localStorage) and the page router. */
(function () {
  'use strict';
  const R = (window.R = {});
  R.Q = window.REDLINE_Q;
  R.byId = {};
  R.Q.questions.forEach((q) => (R.byId[q.id] = q));
  // Second bank (knowledge checks, exam tips, traps): reachable by id for practice and review,
  // but kept out of R.Q.questions so the 332-question stats, mocks and baseline are unchanged.
  R.BANK2 = Array.isArray(window.REDLINE_BANK2) ? window.REDLINE_BANK2 : [];
  R.BANK2.forEach((q) => (R.byId[q.id] = q));
  R.CATCHUP = window.REDLINE_CATCHUP || {};
  R.ARENA = window.REDLINE_ARENA = window.REDLINE_ARENA || {}; R.ARENA_INDEX = window.REDLINE_ARENA_INDEX || {};
  R.EXAM_DATE = new Date('2027-01-14T08:00:00');

  /* ---------- tiny DOM helper: h('div.class', {attrs}, children) ---------- */
  R.h = function (tag, attrs, ...kids) {
    const parts = tag.split('.');
    const node = document.createElement(parts[0] || 'div');
    if (parts.length > 1) node.className = parts.slice(1).join(' ');
    // Clickable cards are divs: make them reachable and usable from the keyboard too.
    if (parts.includes('card') && parts.includes('link')) { node.tabIndex = 0; node.setAttribute('role', 'link'); }
    if (attrs != null && attrs !== false && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (k === 'html') node.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else if (v === true) node.setAttribute(k, '');
      else if (v !== false && v != null) node.setAttribute(k, v);
    }
    kids.flat(Infinity).forEach((c) => { if (c != null && c !== false) node.append(c instanceof Node ? c : document.createTextNode(String(c))); });
    return node;
  };
  R.shuffle = function (arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  R.pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);
  R.domain = (n) => R.Q.domains.find((d) => d.n === n);
  R.chip = (n, text) => R.h('span.chip.d' + n, text || 'Domain ' + n);
  R.toast = function (msg) { const t = R.h('div.toast', msg); document.body.append(t); setTimeout(() => t.remove(), 2600); };
  R.calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  R.meter = function (p) { return R.h('div.meter' + (p < 60 ? '.low' : p < 75 ? '.mid' : ''), R.h('span', { style: 'width:' + p + '%' })); };

  /* ---------- saved progress ---------- */
  const KEY = 'redline.v1';
  const blank = () => ({ q: {}, lessons: {}, hands: {}, cards: {}, mocks: {}, settings: {}, sandbox: {}, baseline: {}, path: {}, fix: {}, arena: {} });
  // Keep only the known sections, and only when each one is a plain object, so a damaged or hand-edited file cannot break the app.
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  function clean(obj) {
    const out = blank();
    if (!isObj(obj)) return out;
    Object.keys(obj).forEach((k) => { if (!(k in out) || isObj(obj[k])) out[k] = obj[k]; });
    return out;
  }
  let S;
  try { S = clean(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = blank(); }
  R.state = S;
  let warned = false;
  R.save = function () {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {
      console.warn('save failed', e);
      if (!warned) { warned = true; R.toast('Progress could not be saved in this browser (storage full or blocked). Export it from the Progress page.'); }
    }
  };

  // Record one answer: keeps counts, the last result and a short history.
  R.recordAnswer = function (id, correct) {
    const r = (S.q[id] = S.q[id] || { a: 0, c: 0, last: null });
    r.a++; if (correct) r.c++; r.last = correct ? 1 : 0; r.t = Date.now();
    R.save();
  };
  R.missedIds = () => Object.keys(S.q).filter((id) => S.q[id].last === 0 && R.byId[id]);

  // Accuracy by domain and by subsection, from every scored answer.
  R.stats = function () {
    const dom = {}, sub = {};
    R.Q.questions.forEach((q) => {
      const r = S.q[q.id];
      const d = (dom[q.domain] = dom[q.domain] || { a: 0, c: 0, seen: 0, total: 0 });
      const s = (sub[q.sub] = sub[q.sub] || { a: 0, c: 0, seen: 0, total: 0, domain: q.domain });
      d.total++; s.total++;
      if (r) { d.a += r.a; d.c += r.c; d.seen++; s.a += r.a; s.c += r.c; s.seen++; }
    });
    return { dom, sub };
  };

  // Build a targeted set from the weakest subsections.
  // Score each subsection with a smoothed accuracy so one lucky answer does not hide a weak area.
  R.weakSet = function (size) {
    const { sub } = R.stats();
    const ranked = Object.keys(sub).map((k) => ({ k, score: (sub[k].c + 1) / (sub[k].a + 2), cover: sub[k].seen / sub[k].total }))
      .sort((x, y) => x.score - y.score || x.cover - y.cover);
    const picks = [];
    for (const { k } of ranked) {
      const pool = R.Q.questions.filter((q) => q.sub === k);
      // Missed first, then never seen, then the rest.
      const order = (q) => { const r = S.q[q.id]; return !r ? 1 : r.last === 0 ? 0 : 2; };
      R.shuffle(pool).sort((a, b) => order(a) - order(b)).slice(0, 4).forEach((q) => picks.push(q.id));
      if (picks.length >= size) break;
    }
    return { ids: picks.slice(0, size), subs: ranked.slice(0, 5) };
  };

  R.resetAll = function () {
    if (!confirm('Erase all saved progress on this device? This cannot be undone.')) return;
    try { localStorage.removeItem(KEY); } catch (e) {}
    location.hash = '#/'; location.reload();
  };
  R.exportProgress = function () {
    const blob = new Blob([JSON.stringify(S)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = R.h('a', { href: url, download: 'redline-progress.json' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  R.importProgress = function (file) {
    const fr = new FileReader();
    fr.onload = () => {
      let obj;
      try { obj = JSON.parse(fr.result); } catch (e) { obj = null; }
      if (!isObj(obj) || !Object.keys(blank()).some((k) => isObj(obj[k]))) { alert('That file is not a Redline progress file.'); return; }
      try { localStorage.setItem(KEY, JSON.stringify(clean(obj))); } catch (e) { alert('This browser would not store the progress (storage full or blocked).'); return; }
      location.reload();
    };
    fr.readAsText(file);
  };

  /* ---------- router: #/route/arg ---------- */
  R.routes = {};
  R.cleanup = null; // views can set this to stop timers or speech when you leave
  // Setting the same hash fires no hashchange, so draw the page directly in that case (for example "Retry missed" from a results page).
  R.go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };
  function render() {
    if (typeof R.cleanup === 'function') { try { R.cleanup(); } catch (e) {} }
    R.cleanup = null;
    const parts = (location.hash.replace(/^#\/?/, '') || 'home').split('/');
    const route = parts[0] || 'home';
    const view = R.routes[route] || R.routes.home;
    const main = document.getElementById('main');
    main.innerHTML = '';
    // Play the entrance animation once per page change, not on every in-page redraw (like the next quiz question).
    main.classList.remove('enter'); void main.offsetWidth; main.classList.add('enter');
    clearTimeout(render.t); render.t = setTimeout(() => main.classList.remove('enter'), 1700);
    document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.r === route));
    showActiveTab();
    view(main, parts.slice(1));
    window.scrollTo(0, 0);
  }
  // On phones the tab row scrolls sideways: keep the current tab in view and fade the side that has more tabs.
  function navFade() {
    const nav = document.querySelector('.nav'); if (!nav) return;
    const more = nav.scrollWidth - nav.clientWidth > 2;
    nav.classList.toggle('fade-l', more && nav.scrollLeft > 4);
    nav.classList.toggle('fade-r', more && nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4);
  }
  function showActiveTab() {
    const nav = document.querySelector('.nav'), a = nav && nav.querySelector('a.active');
    if (nav && a && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, a.offsetLeft - nav.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2);
    navFade();
  }
  { const nav = document.querySelector('.nav'); if (nav) nav.addEventListener('scroll', navFade, { passive: true }); }
  window.addEventListener('resize', showActiveTab);
  window.addEventListener('hashchange', render);
  // Enter or Space on a focused clickable card opens it, like a link.
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && t && t.classList && t.classList.contains('card') && t.classList.contains('link')) { e.preventDefault(); e.stopImmediatePropagation(); t.click(); }
  }, true);
  R.start = function () {
    const days = Math.ceil((R.EXAM_DATE - new Date()) / 86400000);
    const cd = document.getElementById('countdown');
    if (cd) cd.textContent = days > 0 ? days + ' days to exam' : 'Exam day has passed';
    render();
  };
})();
