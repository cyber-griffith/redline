/* quiz.js: domain practice with instant feedback, review missed, weak-spot sets, and the two timed mocks. */
(function () {
  'use strict';
  const { h } = R;
  const S = R.state;
  const LETTERS = ['A', 'B', 'C', 'D'];
  // Shortcut keys stay out of the way of browser shortcuts (Ctrl+1 switches tabs) and of focused controls,
  // so Enter on a focused button clicks only that button.
  const skipKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return true;
    const tag = (e.target && e.target.tagName) || '';
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(tag)) return true;
    return (e.key === 'Enter' || e.key === ' ') && /^(BUTTON|A|SUMMARY)$/.test(tag);
  };

  /* Draw one question. opts.perm is the shuffled display order of the original option indexes.
     When feedback is on, every option shows why it wins or loses. */
  function questionCard(q, perm, chosen, showFeedback, onPick, extraHead) {
    const opts = perm.map((orig, i) => {
      const cls = ['opt'];
      if (chosen === orig) cls.push('sel');
      if (showFeedback) { if (orig === q.answer) cls.push('right'); else if (orig === chosen) cls.push('wrong'); }
      const why = showFeedback ? h('span.why', orig === q.answer ? 'Best answer. ' + q.why : q.whyNot[orig]) : null;
      return h('button.' + cls.join('.'), { disabled: showFeedback, onclick: () => onPick(orig) }, h('span.key', LETTERS[i]), h('span', q.options[orig], why));
    });
    const d = R.domain(q.domain);
    return h('div.panel',
      h('div.qhead', h('div.row', R.chip(q.domain, 'D' + q.domain + ' ' + q.sub), h('span.chip', q.topic || ''),
        q.confidence === 'medium' ? h('span.chip.warn', 'Medium confidence') : null), extraHead || h('span.tiny.muted', d.name)),
      h('div.stem', q.stem),
      h('div.opts', opts));
  }
  R.questionCard = questionCard;

  /* ---------- practice session (instant feedback) ---------- */
  R.runPractice = function (title, ids) {
    R.session = { title, ids: R.shuffle(ids), i: 0, results: {}, perms: {} };
    R.go('#/session');
  };

  R.routes.session = function (main) {
    const ss = R.session;
    if (!ss) return R.go('#/practice');
    function draw() {
      main.innerHTML = '';
      if (ss.i >= ss.ids.length) return summary();
      const q = R.byId[ss.ids[ss.i]];
      const perm = (ss.perms[q.id] = ss.perms[q.id] || R.shuffle([0, 1, 2, 3]));
      const res = ss.results[q.id];
      const answered = res !== undefined;
      const right = Object.values(ss.results).filter((r) => r.ok).length;
      main.append(
        h('div.spread', h('h2', ss.title), h('div.row', h('span.muted.small', 'Question ' + (ss.i + 1) + ' of ' + ss.ids.length + '  |  ' + right + ' correct'),
          h('button.btn.sm.ghost', { onclick: () => { ss.i = ss.ids.length; draw(); } }, 'End and see results'))),
        R.meter(R.pct(ss.i, ss.ids.length)), h('div', { style: 'height:14px' }),
        questionCard(q, perm, answered ? res.pick : null, answered, (pick) => {
          const ok = pick === q.answer;
          ss.results[q.id] = { pick, ok };
          R.recordAnswer(q.id, ok);
          draw();
        }),
        answered ? h('div.explain' + (res.ok ? '' : '.bad'), h('strong', res.ok ? 'Correct. ' : 'Not quite. '), q.why) : null,
        // Deep-bank questions carry a takeaway: the exam habit (tip) or how the trap works (trap).
        answered && q.note ? h('div.explain.note', h('strong', q.kind === 'trap' ? 'The trap: ' : q.kind === 'tip' ? 'Exam tip: ' : 'Remember: '), q.note) : null,
        h('div.row', { style: 'margin-top:16px' },
          ss.i > 0 ? h('button.btn', { onclick: () => { ss.i--; draw(); } }, 'Back') : null,
          answered ? h('button.btn.primary', { onclick: () => { ss.i++; draw(); } }, ss.i + 1 < ss.ids.length ? 'Next question' : 'See results') : h('span.muted.small', 'Pick the BEST answer. Every option gets an explanation once you answer.'))
      );
      document.onkeydown = (e) => {
        if (skipKey(e)) return;
        if (answered && (e.key === 'Enter' || e.key === 'ArrowRight')) { ss.i++; draw(); }
        const k = '1234'.indexOf(e.key); if (!answered && k >= 0) main.querySelectorAll('.opt')[k].click();
      };
    }
    function summary() {
      document.onkeydown = null;
      const done = Object.keys(ss.results);
      const right = done.filter((id) => ss.results[id].ok).length;
      if (ss.onDone && !ss.doneCalled && done.length) { ss.doneCalled = true; try { ss.onDone(right, done.length); } catch (e) {} }
      const bySub = {};
      done.forEach((id) => { const q = R.byId[id]; const b = (bySub[q.sub] = bySub[q.sub] || { a: 0, c: 0 }); b.a++; if (ss.results[id].ok) b.c++; });
      const missed = done.filter((id) => !ss.results[id].ok);
      main.append(h('div.panel.stack', h('h2', ss.title + ': results'),
        h('div.tile-num', right + ' / ' + done.length + '  (' + R.pct(right, done.length) + '%)'),
        h('table', h('tr', h('th', 'Subsection'), h('th', 'Score')), Object.keys(bySub).sort().map((k) => h('tr', h('td', k), h('td', bySub[k].c + ' / ' + bySub[k].a)))),
        catchupPanel(bySub),
        h('div.row', missed.length ? h('button.btn' + (weakSubs(bySub).length ? '' : '.primary'), { onclick: () => R.runPractice('Retry the ones you missed', missed) }, 'Retry the ' + missed.length + ' you missed') : null,
          h('button.btn', { onclick: () => R.go('#/practice') }, 'Back to practice'), h('button.btn', { onclick: () => R.go('#/weak') }, 'See weak spots'))));
    }
    draw();
    R.cleanup = () => { document.onkeydown = null; };
  };

  // After a set, any subsection under 70% (3 or more answers) gets a way forward: the catch-up module and a fresh set.
  function weakSubs(bySub) { return Object.keys(bySub).filter((k) => bySub[k].a >= 3 && bySub[k].c / bySub[k].a < 0.7 && (R.hasCatchup(k) || R.bank2For(k).length)); }
  function catchupPanel(bySub) {
    const subs = weakSubs(bySub); if (!subs.length) return null;
    return h('div.panel.pathcta', h('div', h('h3', 'Turn this around'), h('p.small.muted', 'Under 70% on ' + subs.join(', ') + '. Next: memory hooks, the traps, a quick hands-on sort, then a fresh set of questions you have not seen.')),
      h('div.row', ...subs.slice(0, 3).map((k, i) => R.hasCatchup(k)
        ? h('button.btn' + (i ? '' : '.primary'), { onclick: () => R.go('#/fix/' + k) }, 'Catch-up ' + k)
        : h('button.btn' + (i ? '' : '.primary'), { onclick: () => R.startRetry(k, 12) }, 'Fresh set ' + k))));
  }

  /* ---------- practice picker ---------- */
  R.routes.practice = function (main) {
    const { dom, sub } = R.stats();
    let count = 15;
    const sizeSel = h('select', { onchange: (e) => (count = +e.target.value) }, [10, 15, 25, 40, 999].map((n) => h('option', { value: n, selected: n === 15 }, n === 999 ? 'All' : n + ' questions')));
    const unseenOnly = h('input', { type: 'checkbox' });
    function start(filter, title) {
      let pool = R.Q.questions.filter(filter);
      if (unseenOnly.checked) { const u = pool.filter((q) => !S.q[q.id]); if (u.length) pool = u; }
      R.runPractice(title, R.shuffle(pool).slice(0, count).map((q) => q.id));
    }
    const missed = R.missedIds();
    main.append(
      h('h1', 'Domain quizzes'),
      h('p.muted', 'Hard, ISC2-style scenarios. Instant feedback, with a reason for every option. Answers count toward your weak-spot tracker.'),
      h('div.row.panel', { style: 'margin-bottom:18px' }, h('span', 'Set size'), sizeSel, h('label.inline', unseenOnly, 'Only questions I have not seen yet'),
        h('span', { style: 'flex:1' }),
        h('button.btn', { disabled: !missed.length, onclick: () => R.runPractice('Review missed', missed) }, 'Review missed (' + missed.length + ')'),
        h('button.btn.primary', { onclick: () => R.go('#/weak') }, 'Weak-spot set')),
      h('div.grid.g2', R.Q.domains.map((d) => {
        const st = dom[d.n]; const acc = R.pct(st.c, st.a);
        const subs = Object.keys(sub).filter((k) => sub[k].domain === d.n).sort();
        return h('div.card', h('div.stripe', { style: 'background:var(--d' + d.n + ')' }),
          h('div.spread', R.chip(d.n, 'Domain ' + d.n + '  |  ' + d.weight + '% of exam'), h('span.small.muted', st.seen + ' / ' + st.total + ' seen')),
          h('h3', d.name),
          h('div.row.small', h('span', st.a ? 'Accuracy ' + acc + '%' : 'Not started'), h('div', { style: 'flex:1' }, R.meter(st.a ? acc : 0))),
          h('div.row', { style: 'margin-top:10px' }, h('button.btn.primary.sm', { onclick: () => start((q) => q.domain === d.n, 'Domain ' + d.n + ' quiz') }, 'Start domain quiz')),
          h('div.row', { style: 'margin-top:10px' }, subs.map((k) => h('button.btn.sm.ghost', { title: 'Practice subsection ' + k, onclick: () => start((q) => q.sub === k, 'Subsection ' + k) }, k + (sub[k].a ? ' ' + R.pct(sub[k].c, sub[k].a) + '%' : '')))));
      })),
      R.BANK2.length ? h('div.panel.pathcta', { style: 'margin-top:18px' }, h('div', h('h3', 'Deep bank: ' + R.BANK2.length + ' more questions'), h('p.small.muted', 'A second bank kept apart from these 332: knowledge checks, exam-tip questions and traps written to stump you, by subsection.')),
        h('button.btn.primary', { onclick: () => R.go('#/deep') }, 'Open the deep bank')) : null,
      h('div.panel', { style: 'margin-top:18px' }, h('h3', 'Mixed set'), h('p.muted.small', 'Questions from all six domains, weighted like the real exam.'),
        h('button.btn.primary', { onclick: () => start(() => true, 'Mixed practice') }, 'Start mixed set'))
    );
  };

  /* ---------- weak spots ---------- */
  R.routes.weak = function (main) {
    const { dom, sub } = R.stats();
    const answered = Object.keys(S.q).length;
    const w = R.weakSet(20);
    main.append(h('h1', 'Weak-spot tracker'),
      h('p.muted', answered ? 'Built from your ' + answered + ' answered questions on this device. Weakest areas first.' : 'Answer some practice questions first. Until then, the targeted set covers subsections you have not tried.'),
      h('div.grid.g2',
        h('div.panel', h('h3', 'By domain'), h('table', h('tr', h('th', 'Domain'), h('th', 'Accuracy'), h('th', 'Seen')),
          R.Q.domains.map((d) => { const s = dom[d.n]; const p = R.pct(s.c, s.a); return h('tr', h('td', R.chip(d.n, 'D' + d.n), ' ', d.name), h('td', s.a ? h('div', p + '%', R.meter(p)) : '-'), h('td', s.seen + '/' + s.total)); }))),
        h('div.panel.stack', h('h3', 'Targeted practice'),
          h('p.small.muted', 'Next set focuses on: ' + w.subs.map((s) => s.k).join(', ') + '. Missed questions come first, then ones you have not seen.'),
          h('button.btn.primary', { onclick: () => R.runPractice('Weak-spot set', w.ids) }, 'Start 20-question weak-spot set'),
          h('button.btn', { disabled: !R.missedIds().length, onclick: () => R.runPractice('Review missed', R.missedIds()) }, 'Review all missed (' + R.missedIds().length + ')'))),
      h('div.panel', { style: 'margin-top:16px' }, h('h3', 'By subsection'),
        h('table', h('tr', h('th', 'Sub'), h('th', 'Accuracy'), h('th', 'Seen'), h('th', '')),
          Object.keys(sub).sort().map((k) => { const s = sub[k]; const p = R.pct(s.c, s.a);
            return h('tr', h('td', R.chip(s.domain, k)), h('td', s.a ? h('div', p + '%  (' + s.c + '/' + s.a + ')', R.meter(p)) : h('span.muted', 'Not tried')), h('td', s.seen + '/' + s.total),
              h('td', h('div.row', h('button.btn.sm', { onclick: () => R.runPractice('Subsection ' + k, R.Q.questions.filter((q) => q.sub === k).map((q) => q.id)) }, 'Drill'),
                R.hasCatchup(k) ? h('button.btn.sm' + (s.a && p < 70 ? '.primary' : '.ghost'), { onclick: () => R.go('#/fix/' + k) }, 'Catch-up') : null)));
          }))));
  };

  /* ---------- timed mock exams ---------- */
  const MOCK_SECONDS = 3 * 3600;
  R.routes.mock = function (main) {
    main.append(h('h1', 'Full mock exams'),
      h('p.muted', 'Two separate 160-question exams with no shared questions, weighted like the official outline (16 / 27 / 30 / 29 / 31 / 27). Three hours on the clock, answers revealed only at the end, like the real thing. Progress saves if you close the tab.'),
      h('div.grid.g2', ['A', 'B'].map((k) => {
        const m = S.mocks[k] || {};
        const best = m.history && m.history.length ? Math.max(...m.history.map((x) => x.pct)) : null;
        return h('div.card', h('div.stripe', { style: 'background:var(--red)' }), h('h3', 'Mock exam ' + k),
          h('p.small.muted', '160 questions, 3 hours, all six domains mixed.'),
          m.inProgress ? h('p.small', h('span.chip.warn', 'In progress'), ' ', Object.keys(m.inProgress.answers).length + ' answered, ' + Math.round(m.inProgress.left / 60) + ' minutes left') : null,
          best !== null ? h('p.small', 'Best score: ' + best + '%  |  Attempts: ' + m.history.length) : null,
          h('div.row', h('button.btn.primary', { onclick: () => R.go('#/exam/' + k) }, m.inProgress ? 'Resume' : 'Start mock ' + k),
            m.inProgress ? h('button.btn.sm.ghost', { onclick: () => { if (confirm('Discard this attempt?')) { delete m.inProgress; R.save(); R.go('#/mock'); location.reload(); } } }, 'Discard attempt') : null,
            m.last ? h('button.btn.sm', { onclick: () => R.go('#/examreview/' + k) }, 'Review last attempt') : null));
      })),
      h('div.panel', { style: 'margin-top:16px' }, h('h3', 'How to read your score'),
        h('p.small.muted', 'ISC2 reports a scaled score, and the pilot exam reports only pass or fail, so no percentage maps exactly to a pass. A common rule of thumb for ISC2 exams is to aim for 70% or higher on hard practice sets. This bank is written to be harder than the easy recall quizzes, so treat 70% here as a strong sign.')));
  };

  R.routes.exam = function (main, args) {
    const k = args[0] === 'B' ? 'B' : 'A';
    const m = (S.mocks[k] = S.mocks[k] || { history: [] });
    if (!Array.isArray(m.history)) m.history = [];
    if (!m.inProgress) {
      m.inProgress = { ids: R.Q.mocks[k].slice(), answers: {}, flags: {}, perms: {}, i: 0, left: MOCK_SECONDS };
      m.inProgress.ids.forEach((id) => (m.inProgress.perms[id] = R.shuffle([0, 1, 2, 3])));
      R.save();
    }
    const ex = m.inProgress;
    let timerEl;
    // The clock runs on wall time, so a hidden or throttled tab still counts down correctly.
    // Closing the page or leaving the exam pauses it: elapsed time is saved on the way out.
    let last = Date.now(), lastSave = last, stopped = false;
    function sync() {
      const now = Date.now(), el = Math.floor((now - last) / 1000);
      if (el > 0) { last += el * 1000; ex.left = Math.max(0, ex.left - el); }
      if (now - lastSave >= 15000) { lastSave = now; R.save(); }
    }
    const onHide = () => { if (stopped) return; sync(); R.save(); };
    const onVis = () => { if (document.visibilityState === 'hidden') onHide(); else tickNow(); };
    function tickNow() {
      if (stopped) return;
      sync();
      if (timerEl) { timerEl.textContent = fmt(ex.left); timerEl.classList.toggle('low', ex.left < 900); }
      if (ex.left <= 0) { R.toast('Time is up. Submitting.'); submit(); }
    }
    const tick = setInterval(tickNow, 250);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVis);
    function stop() {
      if (stopped) return;
      sync(); stopped = true; clearInterval(tick);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVis);
      document.onkeydown = null;
    }
    R.cleanup = () => { stop(); R.save(); };
    function fmt(s) { s = Math.max(0, s); return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((x, i) => (i ? String(x).padStart(2, '0') : x)).join(':'); }
    function draw() {
      main.innerHTML = '';
      const q = R.byId[ex.ids[ex.i]];
      timerEl = h('span.timer', fmt(ex.left));
      const nav = h('div.navgrid', ex.ids.map((id, n) => h('button' + (ex.answers[id] !== undefined ? '.ans' : '') + (ex.flags[id] ? '.flag' : '') + (n === ex.i ? '.cur' : ''), { onclick: () => { ex.i = n; draw(); } }, n + 1)));
      const flagBtn = h('button.btn.sm.flagbtn' + (ex.flags[q.id] ? '.on' : ''), { onclick: () => { ex.flags[q.id] = !ex.flags[q.id]; R.save(); draw(); } }, ex.flags[q.id] ? 'Flagged' : 'Flag for review');
      const answeredN = Object.keys(ex.answers).length;
      main.append(h('div.spread', h('h2', 'Mock exam ' + k), h('div.row', h('span.small.muted', 'Time left'), timerEl)),
        h('div.examgrid',
          h('div', questionCard(q, ex.perms[q.id], ex.answers[q.id], false, (pick) => { ex.answers[q.id] = pick; R.save(); draw(); }, h('span.small.muted', 'Question ' + (ex.i + 1) + ' of 160')),
            h('div.row', { style: 'margin-top:14px' },
              h('button.btn', { disabled: ex.i === 0, onclick: () => { ex.i--; draw(); } }, 'Previous'),
              h('button.btn.primary', { disabled: ex.i === 159, onclick: () => { ex.i++; draw(); } }, 'Next'), flagBtn)),
          h('div.panel.stack', h('div.small', answeredN + ' of 160 answered, ' + Object.values(ex.flags).filter(Boolean).length + ' flagged'), nav,
            h('button.btn.warn', { onclick: () => { const left = 160 - answeredN; if (confirm(left ? left + ' questions are unanswered and will count as wrong. Submit anyway?' : 'Submit the exam?')) submit(); } }, 'Submit exam'),
            h('button.btn.sm.ghost', { onclick: () => R.go('#/mock') }, 'Save and leave (clock pauses)'),
            h('p.tiny.muted', 'The real pilot exam is linear: you cannot go back to earlier questions. For realism, answer in order and avoid revisiting.'))));
      document.onkeydown = (e) => {
        if (skipKey(e)) return;
        const n = '1234'.indexOf(e.key); if (n >= 0) { main.querySelectorAll('.opt')[n].click(); }
        if (e.key === 'ArrowRight' && ex.i < 159) { ex.i++; draw(); } if (e.key === 'ArrowLeft' && ex.i > 0) { ex.i--; draw(); }
      };
    }
    function submit() {
      stop();
      const byDom = {}; let right = 0;
      ex.ids.forEach((id) => { const q = R.byId[id]; const ok = ex.answers[id] === q.answer; if (ok) right++;
        const b = (byDom[q.domain] = byDom[q.domain] || { a: 0, c: 0 }); b.a++; if (ok) b.c++;
        if (ex.answers[id] !== undefined) R.recordAnswer(id, ok); });
      const pct = R.pct(right, 160);
      m.last = { answers: ex.answers, perms: ex.perms, ids: ex.ids, right, pct, byDom, used: MOCK_SECONDS - ex.left, at: Date.now() };
      m.history.push({ pct, at: Date.now() });
      delete m.inProgress; R.save();
      R.cleanup = null; R.go('#/examreview/' + k);
    }
    draw();
  };

  R.routes.examreview = function (main, args) {
    const k = args[0] === 'B' ? 'B' : 'A';
    const L = (S.mocks[k] || {}).last;
    if (!L) return R.go('#/mock');
    let filter = 'wrong';
    function draw() {
      main.innerHTML = '';
      const list = L.ids.filter((id) => filter === 'all' || L.answers[id] !== R.byId[id].answer);
      main.append(h('h1', 'Mock ' + k + ' results'),
        h('div.grid.g3',
          h('div.panel', h('div.muted.small', 'Score'), h('div.tile-num', L.pct + '%'), h('div.small', L.right + ' of 160 correct'), R.meter(L.pct)),
          h('div.panel', h('div.muted.small', 'Time used'), h('div.tile-num', Math.round(L.used / 60) + ' min'), h('div.small', 'of 180 minutes')),
          h('div.panel', h('div.muted.small', 'Read it as'), h('div', { style: 'font-weight:700;margin-top:6px' }, L.pct >= 75 ? 'Strong. Keep sharpening weak domains.' : L.pct >= 65 ? 'Close. Drill the weakest two domains.' : 'Not yet. Use the weak-spot sets daily.'))),
        h('div.panel', { style: 'margin:16px 0' }, h('h3', 'By domain'), h('table', R.Q.domains.map((d) => { const b = L.byDom[d.n] || { a: 0, c: 0 }; const p = R.pct(b.c, b.a);
          return h('tr', h('td', R.chip(d.n, 'D' + d.n), ' ', d.name), h('td', b.c + '/' + b.a), h('td', { style: 'width:30%' }, R.meter(p)), h('td', p + '%')); }))),
        h('div.row', { style: 'margin-bottom:14px' }, h('button.btn' + (filter === 'wrong' ? '.primary' : ''), { onclick: () => { filter = 'wrong'; draw(); } }, 'Missed only'),
          h('button.btn' + (filter === 'all' ? '.primary' : ''), { onclick: () => { filter = 'all'; draw(); } }, 'All 160'),
          h('button.btn', { onclick: () => R.runPractice('Mock ' + k + ' misses', L.ids.filter((id) => L.answers[id] !== R.byId[id].answer)) }, 'Retry misses as practice')),
        h('div.stack', list.map((id) => { const q = R.byId[id]; return questionCard(q, L.perms[id], L.answers[id], true, () => {}, h('span.small.muted', 'Question ' + (L.ids.indexOf(id) + 1) + (L.answers[id] === undefined ? '  |  not answered' : ''))); })));
    }
    draw();
  };
})();
