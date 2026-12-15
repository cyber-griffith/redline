/* app.js: the home dashboard and the settings page, then starts the router. */
(function () {
  'use strict';
  const { h } = R;
  const S = R.state;

  R.routes.home = function (main) {
    const { dom } = R.stats();
    const answered = Object.keys(S.q).length, total = R.Q.questions.length;
    const lessonsDone = Object.keys(S.lessons).length;
    const correct = Object.values(S.q).reduce((a, r) => a + r.c, 0), attempts = Object.values(S.q).reduce((a, r) => a + r.a, 0);
    const due = window.REDLINE_CARDS.filter((c) => !S.cards[c.id] || S.cards[c.id].due <= Date.now()).length;
    const weakest = R.Q.domains.map((d) => ({ d, p: dom[d.n].a ? dom[d.n].c / dom[d.n].a : 2 })).sort((a, b) => a.p - b.p)[0];
    const gauge = (p) => {
      const ang = -120 + (240 * Math.min(100, p)) / 100;
      return h('div', { html: '<svg viewBox="0 0 200 130" width="100%" style="max-width:300px"><path d="M20 110 A80 80 0 1 1 180 110" fill="none" stroke="#2a3854" stroke-width="14" stroke-linecap="round"/><path d="M146 38 A80 80 0 0 1 180 110" fill="none" stroke="#ff5a5f" stroke-width="14" stroke-linecap="round"/><g transform="rotate(' + ang + ' 100 100)"><line x1="100" y1="100" x2="100" y2="34" stroke="#e8edf6" stroke-width="4" stroke-linecap="round"/></g><circle cx="100" cy="100" r="8" fill="#2dd4bf"/><text x="100" y="128" text-anchor="middle" fill="#9aa8c0" font-size="12">overall accuracy ' + Math.round(p) + '%</text></svg>' });
    };
    // Pathway call-to-action: take the baseline, or the next step of the plan with each domain's level.
    function pathPanel() {
      if (!(S.baseline && S.baseline.last)) {
        return h('div.panel.pathcta', { style: 'margin-top:18px' }, h('div', h('h3', 'Start with a baseline'),
          h('p.small.muted', 'A short diagnostic across all six domains: 18 or 30 questions. It finds your weak spots and builds a study pathway, so domains you already know drop to light review.')),
          h('button.btn.primary', { onclick: () => R.go('#/baseline') }, 'Take the baseline'));
      }
      const nx = R.nextStep();
      return h('div.panel.pathcta', { style: 'margin-top:18px' },
        h('div', { style: 'flex:1;min-width:0' }, h('div.muted.small', 'Your pathway: up next'), h('h3', nx ? nx.step.label : 'All steps done. Keep up weak-spot sets and flashcards.'),
          h('div.row', R.Q.domains.map((d) => { const lv = R.pathLevel(d.n).level; return h('span.chip.' + (lv === 'focus' ? 'bad' : lv === 'steady' ? 'warn' : 'good'), 'D' + d.n + ' ' + (lv === 'focus' ? 'Focus' : lv === 'steady' ? 'Build' : 'Light')); }))),
        h('div.row', nx ? h('button.btn.primary', { onclick: nx.step.go }, 'Start') : null, h('button.btn', { onclick: () => R.go('#/path') }, 'Open pathway')));
    }
    const tile = (num, label, route, sub) => h('div.card.link', { onclick: () => R.go(route) }, h('div.tile-num', num), h('div', label), sub ? h('div.small.muted', sub) : null);
    main.append(
      h('div.hero.panel',
        h('div', h('div.chip', 'ISC2 AI Security pilot  |  Jan 14, 2027'), h('h1', 'Push it to the ', h('span.accent', 'redline'), '.'),
          h('p.muted', 'Harder-than-the-exam scenario drills in the ISC2 "best, first, most" style, narrated slide lessons for all 41 subsections, hands-on labs, spaced-repetition flashcards and two full mock exams. Everything saves on this device.'),
          h('div.row', S.baseline && S.baseline.last
            ? h('button.btn.primary', { onclick: () => R.go('#/path') }, 'Continue my pathway')
            : h('button.btn.primary', { onclick: () => R.go('#/baseline') }, S.baseline && S.baseline.inProgress ? 'Resume the baseline exam' : 'Take the baseline exam'),
            h('button.btn', { onclick: () => R.go('#/lessons') }, 'Start a lesson'), h('button.btn', { onclick: () => R.go('#/practice') }, 'Practice questions'), h('button.btn', { onclick: () => R.go('#/mock') }, 'Mock exam'))),
        gauge(attempts ? (100 * correct) / attempts : 0)),
      pathPanel(),
      h('div.grid.g4', { style: 'margin-top:18px' },
        tile(answered + '/' + total, 'Questions seen', '#/practice', attempts ? R.pct(correct, attempts) + '% correct across ' + attempts + ' answers' : 'Not started'),
        tile(lessonsDone + '/41', 'Lessons finished', '#/lessons', 'About ' + Math.round(window.REDLINE_LESSONS.reduce((a, l) => a + (l.minutes || 0), 0) / 6) / 10 + ' hours of narration'),
        tile(due, 'Flashcards due', '#/cards', '129 verified cards, 5 decks'),
        tile(R.missedIds().length, 'To review', '#/weak', weakest && weakest.p <= 1 ? 'Weakest: Domain ' + weakest.d.n : 'Weak-spot tracker')),
      h('h2', { style: 'margin-top:28px' }, 'Exam blueprint'),
      h('div.grid.g3', R.Q.domains.map((d) => { const s = dom[d.n]; const p = R.pct(s.c, s.a);
        return h('div.card.link', { onclick: () => R.go('#/practice') }, h('div.stripe', { style: 'background:var(--d' + d.n + ')' }),
          h('div.spread', R.chip(d.n, 'Domain ' + d.n), h('strong', d.weight + '%')), h('div', { style: 'margin:8px 0' }, d.name),
          R.meter(s.a ? p : 0), h('div.tiny.muted', s.a ? p + '% on ' + s.seen + ' of ' + s.total + ' questions' : s.total + ' questions waiting')); })),
      h('h2', { style: 'margin-top:28px' }, 'A good daily loop'),
      h('div.grid.g4',
        h('div.card', h('h3', '1. Watch'), h('p.small.muted', 'One or two narrated lessons. Answer the knowledge checks out loud before you click.')),
        h('div.card', h('h3', '2. Drill'), h('p.small.muted', 'A 15-question set on the same subsection. Read why each wrong option loses.')),
        h('div.card', h('h3', '3. Get hands-on'), h('p.small.muted', 'One drill or a round in the prompt injection lab.')),
        h('div.card', h('h3', '4. Lock it in'), h('p.small.muted', 'Clear your due flashcards, then run a weak-spot set.'))),
      h('p.tiny.muted', { style: 'margin-top:24px' }, 'Independent study material. Not affiliated with or endorsed by ISC2. Questions are original and written to be harder than typical recall quizzes; they are not real exam items.'));
  };

  R.routes.settings = function (main) {
    const file = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none', onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) R.importProgress(f); } });
    main.append(h('h1', 'Progress and settings'),
      h('div.panel.stack', h('p', 'Progress is stored in this browser only (localStorage). Your phone and laptop keep separate progress. To move it, export here and import on the other device.'),
        h('div.row', h('button.btn.primary', { onclick: R.exportProgress }, 'Export progress file'), h('button.btn', { onclick: () => file.click() }, 'Import progress file'), file),
        h('button.btn.warn', { onclick: R.resetAll }, 'Reset all progress')));
  };

  R.start();
})();
