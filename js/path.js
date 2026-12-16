/* path.js: the baseline exam and the personal study pathway built from it.
   Baseline: a short diagnostic with a few questions per domain, no feedback until the end.
   Pathway: an ordered study plan, weakest domains first, strong domains on light review.
   It re-scores itself from every answer you give afterwards, so it keeps adapting. */
(function () {
  'use strict';
  const { h } = R;
  const S = R.state;
  const LETTERS = ['A', 'B', 'C', 'D'];
  const SIZES = { quick: 3, standard: 5 }; // questions per domain
  const SELF = [['shaky', 'Shaky'], ['ok', 'OK'], ['strong', 'Strong']];
  const LEVEL = {
    focus: { label: 'Focus', cls: 'bad', note: 'Full treatment: lessons, subsection sets and drills.' },
    steady: { label: 'Build', cls: 'warn', note: 'Lessons and sets only where you slipped.' },
    light: { label: 'Light review', cls: 'good', note: 'A quick check now and then to keep it sharp.' }
  };

  const B = () => (S.baseline = S.baseline || {});
  const P = () => (S.path = S.path || {});
  const smooth = (c, a) => (c + 1) / (a + 2); // one lucky answer cannot hide a weak area

  /* ---------- choose the baseline questions ---------- */
  // Spread each domain's picks over different subsections, and prefer questions not seen yet.
  function pickBaseline(per) {
    const ids = [];
    R.Q.domains.forEach((d) => {
      const pool = R.Q.questions.filter((q) => q.domain === d.n);
      const subs = R.shuffle([...new Set(pool.map((q) => q.sub))]);
      const chosen = [];
      for (let i = 0; chosen.length < per && i < per * 3; i++) {
        const sub = subs[i % subs.length];
        const cands = R.shuffle(pool.filter((q) => q.sub === sub && !chosen.includes(q.id)));
        cands.sort((a, b) => (S.q[a.id] ? 1 : 0) - (S.q[b.id] ? 1 : 0));
        if (cands.length) chosen.push(cands[0].id);
      }
      ids.push(...chosen);
    });
    return R.shuffle(ids);
  }

  /* ---------- baseline exam ---------- */
  R.routes.baseline = function (main) {
    const b = B();
    if (b.inProgress) return run();
    const self = Object.assign({}, b.self || {});
    let size = 'standard';
    const selfRow = (d) => h('div.selfrow',
      h('div', R.chip(d.n, 'D' + d.n), ' ', h('span.small', d.name)),
      h('div.seg', SELF.map(([v, label]) => h('button.btn.sm' + (self[d.n] === v ? '.primary' : ''), {
        'aria-pressed': self[d.n] === v ? 'true' : 'false',
        onclick: (e) => { self[d.n] = self[d.n] === v ? undefined : v; e.target.parentNode.querySelectorAll('button').forEach((x, i) => { const on = self[d.n] === SELF[i][0]; x.classList.toggle('primary', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
      }, label))));
    const sizeBtns = h('div.seg', Object.keys(SIZES).map((k) => h('button.btn' + (k === size ? '.primary' : ''), {
      onclick: (e) => { size = k; e.target.parentNode.querySelectorAll('button').forEach((x) => x.classList.toggle('primary', x === e.target)); }
    }, k === 'quick' ? 'Quick: 18 questions (about 20 min)' : 'Standard: 30 questions (about 35 min)')));
    main.append(
      h('h1', 'Baseline exam'),
      h('p.muted', 'A short diagnostic across all six domains. No feedback while you take it, so you see where you really stand. At the end you get a score per domain and a study pathway built around your weakest areas. Every answer also feeds the weak-spot tracker.'),
      b.last ? h('p.small', h('span.chip.warn', 'Retake'), ' Your last baseline was on ' + new Date(b.last.at).toLocaleDateString() + '. A retake picks questions you have not seen where it can.') : null,
      h('div.panel.stack', h('h3', '1. Pick a length'), sizeBtns,
        h('p.tiny.muted', 'Standard gives a steadier read. With only a few questions per domain, treat any single domain score as a first estimate.')),
      h('div.panel.stack', { style: 'margin-top:14px' }, h('h3', '2. How do you feel about each domain? (optional)'),
        h('p.small.muted', 'Your rating only nudges the plan. If you rate a domain Strong and score well on it, it drops to light review sooner. Your score always wins.'),
        R.Q.domains.map(selfRow)),
      h('div.row', { style: 'margin-top:16px' },
        h('button.btn.primary', { onclick: () => {
          b.self = self;
          const ids = pickBaseline(SIZES[size]);
          b.inProgress = { ids, answers: {}, perms: {}, i: 0, started: Date.now() };
          ids.forEach((id) => (b.inProgress.perms[id] = R.shuffle([0, 1, 2, 3])));
          R.save(); R.go('#/baseline');
        } }, 'Start baseline'),
        b.last ? h('button.btn', { onclick: () => R.go('#/path') }, 'Back to my pathway') : null));

    function run() {
      const ex = b.inProgress;
      function draw() {
        main.innerHTML = '';
        const id = ex.ids[ex.i], q = R.byId[id];
        if (!q) { delete b.inProgress; R.save(); return R.go('#/baseline'); }
        const chosen = ex.answers[id];
        const answeredN = Object.keys(ex.answers).length;
        const opts = ex.perms[id].map((orig, i) => h('button.opt' + (chosen === orig ? '.sel' : ''), { onclick: () => { ex.answers[id] = orig; R.save(); draw(); } },
          h('span.key', LETTERS[i]), h('span', q.options[orig])));
        main.append(
          h('div.spread', h('h2', 'Baseline exam'), h('span.small.muted', 'Question ' + (ex.i + 1) + ' of ' + ex.ids.length + '  |  ' + answeredN + ' answered')),
          R.meter(R.pct(ex.i, ex.ids.length)), h('div', { style: 'height:14px' }),
          h('div.panel', h('div.qhead', h('div.row', R.chip(q.domain, 'Domain ' + q.domain)), h('span.tiny.muted', 'Pick the BEST answer')),
            h('div.stem', q.stem), h('div.opts', opts),
            h('button.btn.sm.ghost' + (chosen === -1 ? '.on' : ''), { style: 'margin-top:10px', onclick: () => { ex.answers[id] = -1; R.save(); draw(); } }, chosen === -1 ? 'Marked: not sure' : 'Not sure, skip it')),
          h('p.tiny.muted', 'Guessing hides weak spots. "Not sure" counts as a miss, which is what you want from a diagnostic.'),
          h('div.row', { style: 'margin-top:12px' },
            h('button.btn', { disabled: ex.i === 0, onclick: () => { ex.i--; draw(); } }, 'Back'),
            ex.i + 1 < ex.ids.length
              ? h('button.btn.primary', { disabled: chosen === undefined, onclick: () => { ex.i++; R.save(); draw(); } }, 'Next')
              : h('button.btn.primary', { onclick: finish }, 'Finish and see my results'),
            h('span', { style: 'flex:1' }),
            h('button.btn.sm.ghost', { onclick: () => { if (confirm('Quit this baseline? Your answers so far will be discarded.')) { delete b.inProgress; R.save(); R.go('#/baseline'); } } }, 'Quit')));
        document.onkeydown = (e) => {
          if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test((e.target && e.target.tagName) || '')) return;
          const n = '1234'.indexOf(e.key); if (n >= 0) main.querySelectorAll('.opt')[n].click();
          if ((e.key === 'Enter' || e.key === 'ArrowRight') && ex.answers[id] !== undefined && ex.i + 1 < ex.ids.length) { ex.i++; draw(); }
        };
      }
      function finish() {
        const left = ex.ids.filter((id) => ex.answers[id] === undefined).length;
        if (left && !confirm(left + ' questions are unanswered and will count as not sure. Finish anyway?')) return;
        document.onkeydown = null;
        const byDom = {}, bySub = {};
        ex.ids.forEach((id) => {
          const q = R.byId[id]; const pick = ex.answers[id]; const ok = pick === q.answer;
          const d = (byDom[q.domain] = byDom[q.domain] || { a: 0, c: 0 }); d.a++; if (ok) d.c++;
          const s = (bySub[q.sub] = bySub[q.sub] || { a: 0, c: 0 }); s.a++; if (ok) s.c++;
          R.recordAnswer(id, ok);
        });
        const right = Object.values(byDom).reduce((a, x) => a + x.c, 0);
        b.last = { at: Date.now(), ids: ex.ids, answers: ex.answers, perms: ex.perms, byDom, bySub, right, total: ex.ids.length };
        b.history = Array.isArray(b.history) ? b.history : [];
        b.history.push({ at: b.last.at, byDom, right, total: ex.ids.length });
        delete b.inProgress;
        P().since = b.last.at;
        R.save();
        R.go('#/baselineresults');
      }
      draw();
      R.cleanup = () => { document.onkeydown = null; };
    }
  };

  /* ---------- baseline results ---------- */
  R.routes.baselineresults = function (main) {
    const L = B().last;
    if (!L) return R.go('#/baseline');
    let showAll = false;
    function draw() {
      main.innerHTML = '';
      const list = L.ids.filter((id) => showAll || L.answers[id] !== R.byId[id].answer);
      main.append(h('h1', 'Your baseline'),
        h('div.grid.g3',
          h('div.panel', h('div.muted.small', 'Overall'), h('div.tile-num', R.pct(L.right, L.total) + '%'), h('div.small', L.right + ' of ' + L.total + ' correct'), R.meter(R.pct(L.right, L.total))),
          h('div.panel.stack', h('div.muted.small', 'What happens next'),
            h('div', 'Your pathway is ready. It starts with the domains that cost you the most points, weighted by how much each one counts on the exam.'),
            h('button.btn.primary', { onclick: () => R.go('#/path') }, 'Open my pathway'))),
        h('div.panel', { style: 'margin:16px 0' }, h('h3', 'By domain'),
          h('table', R.Q.domains.map((d) => { const x = L.byDom[d.n] || { a: 0, c: 0 }; const p = R.pct(x.c, x.a); const lv = levelFor(d.n);
            return h('tr', h('td', R.chip(d.n, 'D' + d.n), ' ', d.name), h('td', x.c + '/' + x.a), h('td', { style: 'width:28%' }, R.meter(p)), h('td', h('span.chip.' + LEVEL[lv.level].cls, LEVEL[lv.level].label)));
          }))),
        h('div.row', { style: 'margin-bottom:14px' },
          h('button.btn' + (!showAll ? '.primary' : ''), { onclick: () => { showAll = false; draw(); } }, 'Review misses'),
          h('button.btn' + (showAll ? '.primary' : ''), { onclick: () => { showAll = true; draw(); } }, 'Review all ' + L.total)),
        list.length ? h('div.stack', list.map((id) => R.questionCard(R.byId[id], L.perms[id], L.answers[id], true, () => {},
          h('span.small.muted', L.answers[id] === -1 ? 'You marked this not sure' : L.answers[id] === undefined ? 'Not answered' : '')))) : h('p.muted', 'No misses to review. Nice work.'));
    }
    draw();
  };

  /* ---------- scoring and the plan ---------- */
  // Level per domain from every answer so far (the baseline included), nudged by the self-rating.
  function levelFor(n) {
    const { dom } = R.stats();
    const st = dom[n] || { a: 0, c: 0 };
    const acc = st.a ? st.c / st.a : null;
    const self = (B().self || {})[n];
    let level;
    if (acc === null) level = self === 'strong' ? 'steady' : 'focus';
    else if (acc >= 0.8) level = self === 'shaky' ? 'steady' : 'light';
    else if (acc >= 0.6) level = self === 'strong' && acc >= 0.7 ? 'light' : 'steady';
    else level = 'focus';
    return { level, acc, a: st.a, self };
  }
  R.pathLevel = levelFor;

  // How many answers in a subsection or domain since the pathway started.
  function answeredSince(filter) {
    const since = P().since || 0;
    return R.Q.questions.filter((q) => filter(q) && S.q[q.id] && (S.q[q.id].t || 0) >= since).length;
  }
  function subAcc(sub) {
    let a = 0, c = 0;
    R.Q.questions.forEach((q) => { if (q.sub === sub && S.q[q.id]) { a += S.q[q.id].a; c += S.q[q.id].c; } });
    return { a, c, score: smooth(c, a) };
  }
  // Practice set for a subsection or domain: missed first, then unseen, then the rest.
  function setFor(filter, n) {
    const order = (q) => { const r = S.q[q.id]; return !r ? 1 : r.last === 0 ? 0 : 2; };
    return R.shuffle(R.Q.questions.filter(filter)).sort((a, b) => order(a) - order(b)).slice(0, n).map((q) => q.id);
  }

  function buildPlan() {
    const manual = (P().manual = P().manual || {});
    const since0 = P().since || 0;
    const doms = R.Q.domains.map((d) => {
      const lv = levelFor(d.n);
      const gap = 1 - (lv.acc === null ? 0.5 : smooth(Math.round(lv.acc * lv.a), lv.a));
      const mult = { focus: 1, steady: 0.6, light: 0.2 }[lv.level];
      return { d, lv, priority: d.weight * gap * mult };
    }).sort((x, y) => y.priority - x.priority);

    const stages = doms.map(({ d, lv }) => {
      const subs = [...new Set(R.Q.questions.filter((q) => q.domain === d.n).map((q) => q.sub))]
        .map((k) => ({ k, s: subAcc(k) })).sort((x, y) => x.s.score - y.s.score);
      const steps = [];
      const add = (key, kind, label, mins, go, auto) => steps.push({ key, kind, label, mins, go, done: !!manual[key] || !!auto });
      const baseMiss = (k) => { const L = B().last; return L && L.bySub[k] && L.bySub[k].c < L.bySub[k].a; };
      if (lv.level === 'light') {
        add('check-' + d.n, 'Quiz', 'Quick check: 10 mixed Domain ' + d.n + ' questions', 12,
          () => R.runPractice('Domain ' + d.n + ' quick check', setFor((q) => q.domain === d.n, 10)), answeredSince((q) => q.domain === d.n) >= 10);
        const weakest = subs[0];
        if (weakest && weakest.s.a && weakest.s.c / weakest.s.a < 0.7) {
          add('lesson-' + weakest.k, 'Lesson', 'Refresh your one soft spot: lesson ' + weakest.k, 7, () => R.go('#/lesson/' + weakest.k), S.lessons[weakest.k]);
        }
      } else {
        subs.forEach(({ k, s }) => {
          const weakHere = !s.a || s.c / s.a < 0.7 || baseMiss(k);
          if (lv.level === 'steady' && !weakHere) return;
          const lesson = window.REDLINE_LESSONS.find((l) => l.id === k);
          if (lesson) add('lesson-' + k, 'Lesson', 'Lesson ' + k + ': ' + lesson.title, lesson.minutes || 6, () => R.go('#/lesson/' + k), S.lessons[k]);
          add('set-' + k, 'Practice', 'Subsection ' + k + ' set: 8 questions', 10,
            () => R.runPractice('Subsection ' + k, setFor((q) => q.sub === k, 8)), answeredSince((q) => q.sub === k) >= 8);
          // Struggled here (under 70% on 4 or more answers)? Add the catch-up module with its fresh retry set.
          if (R.hasCatchup(k) && s.a >= 4 && s.c / s.a < 0.7) add('fix-' + k, 'Catch-up', 'Catch-up ' + k + ': memory hooks, traps, a hands-on sort and a fresh retry set', 20, () => R.go('#/fix/' + k), (S.fix || {})[k] && S.fix[k].at >= since0);
          if (lv.level === 'focus') {
            const drill = window.REDLINE_HANDS.find((x) => x.sub === k);
            if (drill) add('drill-' + drill.id, 'Hands-on', 'Drill: ' + drill.title, 8, () => R.go('#/drill/' + drill.id), S.hands[drill.id]);
          }
        });
        add('quiz-' + d.n, 'Quiz', 'Domain ' + d.n + ' quiz: 15 questions', 18,
          () => R.runPractice('Domain ' + d.n + ' quiz', setFor((q) => q.domain === d.n, 15)), answeredSince((q) => q.domain === d.n) >= 15 + (lv.level === 'focus' ? 8 : 0));
      }
      return { d, lv, steps };
    });

    // Final stretch: both mocks, with a weak-spot set between them.
    const since = P().since || 0;
    const mockDone = (k) => ((S.mocks[k] || {}).history || []).some((x) => x.at >= since);
    const finale = { final: true, steps: [] };
    const fadd = (key, kind, label, mins, go, auto) => finale.steps.push({ key, kind, label, mins, go, done: !!manual[key] || !!auto });
    fadd('mockA', 'Mock', 'Mock exam A: 160 questions, 3 hours', 180, () => R.go('#/mock'), mockDone('A'));
    fadd('weakset', 'Practice', 'Weak-spot set: 20 questions from your lowest subsections', 25, () => { const w = R.weakSet(20); R.runPractice('Weak-spot set', w.ids); }, manual.weakset);
    fadd('mockB', 'Mock', 'Mock exam B: 160 questions, 3 hours', 180, () => R.go('#/mock'), mockDone('B'));
    return { stages, finale };
  }
  R.buildPlan = buildPlan;
  R.nextStep = function () {
    if (!B().last) return null;
    const plan = buildPlan();
    for (const st of plan.stages.concat([plan.finale])) { const s = st.steps.find((x) => !x.done); if (s) return { step: s, stage: st }; }
    return null;
  };

  /* ---------- pathway page ---------- */
  R.routes.path = function (main) {
    if (!B().last) {
      main.append(h('h1', 'My pathway'),
        h('div.panel.stack', h('p', 'Take the baseline first. It takes about 20 to 35 minutes and tells the pathway where to start.'),
          h('div.row', h('button.btn.primary', { onclick: () => R.go('#/baseline') }, 'Take the baseline'))));
      return;
    }
    const plan = buildPlan();
    const all = plan.stages.flatMap((s) => s.steps).concat(plan.finale.steps);
    const open = all.filter((s) => !s.done);
    const days = Math.max(1, Math.ceil((R.EXAM_DATE - new Date()) / 86400000) - 2);
    const mins = open.reduce((a, s) => a + s.mins, 0);
    const perDay = Math.ceil(mins / days);
    const nxt = R.nextStep();
    const manual = P().manual;
    const stepRow = (s) => h('div.step' + (s.done ? '.done' : ''),
      h('button.tick', { title: s.done ? 'Mark as not done' : 'Mark as done', 'aria-label': (s.done ? 'Mark not done: ' : 'Mark done: ') + s.label,
        onclick: () => { manual[s.key] = !s.done; R.save(); R.go('#/path'); } }, s.done ? 'Done' : ''),
      h('div', { style: 'flex:1;min-width:0' }, h('div', s.label), h('div.tiny.muted', s.kind + '  |  about ' + s.mins + ' min')),
      s.done ? null : h('button.btn.sm' + (nxt && nxt.step.key === s.key ? '.primary' : ''), { onclick: s.go }, nxt && nxt.step.key === s.key ? 'Start' : 'Go'));

    main.append(
      h('div.spread', h('h1', 'My pathway'), h('div.row', h('button.btn.sm', { onclick: () => R.go('#/baselineresults') }, 'Baseline results'), h('button.btn.sm.ghost', { onclick: () => R.go('#/baseline') }, 'Retake baseline'))),
      h('p.muted', 'Built from your baseline and updated from every answer since. Domains that cost you the most points come first, weighted by exam share. Steps tick themselves off as you work, and you can tick any step by hand.'),
      h('div.grid.g3',
        h('div.panel', h('div.muted.small', 'Progress'), h('div.tile-num', (all.length - open.length) + ' / ' + all.length), h('div.small', 'steps done'), R.meter(R.pct(all.length - open.length, all.length))),
        h('div.panel', h('div.muted.small', 'Pace to finish before exam day'), h('div.tile-num', perDay + ' min'), h('div.small', 'a day for ' + days + ' days')),
        h('div.panel.stack', h('div.muted.small', 'Up next'), nxt ? h('div', nxt.step.label) : h('div', 'All steps done. Keep running weak-spot sets and flashcards.'),
          nxt ? h('button.btn.primary', { onclick: nxt.step.go }, 'Start next step') : null)),
      ...plan.stages.map((st, i) => h('div.panel.pstage', { style: 'margin-top:16px' },
        h('div.stripe', { style: 'background:var(--d' + st.d.n + ')' }),
        h('div.spread', h('div.row', h('strong', 'Stage ' + (i + 1)), R.chip(st.d.n, 'Domain ' + st.d.n + '  |  ' + st.d.weight + '% of exam'), h('span.chip.' + LEVEL[st.lv.level].cls, LEVEL[st.lv.level].label)),
          h('span.small.muted', st.lv.acc === null ? 'No answers yet' : Math.round(st.lv.acc * 100) + '% on ' + st.lv.a + ' answers' + (st.lv.self ? '  |  you rated it ' + st.lv.self : ''))),
        h('h3', st.d.name),
        h('p.small.muted', LEVEL[st.lv.level].note),
        h('div.steps', st.steps.map(stepRow)))),
      h('div.panel.pstage', { style: 'margin-top:16px' }, h('div.stripe', { style: 'background:var(--red)' }),
        h('div.row', h('strong', 'Final stretch'), h('span.chip', 'Exam conditions')),
        h('p.small.muted', 'Run the mocks once the stages above are mostly done. Leave the last few days for light review and flashcards.'),
        h('div.steps', plan.finale.steps.map(stepRow))),
      h('p.tiny.muted', { style: 'margin-top:14px' }, 'A domain moves to light review at 80% or better (70% if you rated it Strong). It moves back to Focus if your accuracy drops under 60%.'));
  };
})();
