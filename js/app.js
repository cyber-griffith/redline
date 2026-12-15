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
    // Accuracy ring: a 240 degree arc that sweeps up to your score, the number counts up in the middle,
    // and the top fifth of the arc is the red "redline" zone to aim for.
    const gauge = (p, n) => {
      p = Math.max(0, Math.min(100, p));
      const L = 335.1; // length of the 240 degree arc at radius 80
      const wrap = h('div.gauge', { html:
        '<svg viewBox="-8 0 216 168" role="img" aria-label="Overall accuracy ' + Math.round(p) + ' percent">' +
        '<defs><linearGradient id="gg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ff5a5f"/><stop offset=".5" stop-color="#f5a524"/><stop offset="1" stop-color="#2dd4bf"/></linearGradient>' +
        '<filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>' +
        '<g transform="rotate(150 100 100)">' +
        '<circle cx="100" cy="100" r="80" fill="none" stroke="#1d2940" stroke-width="14" stroke-linecap="round" stroke-dasharray="' + L + ' 502.7"/>' +
        '<circle cx="100" cy="100" r="94" fill="none" stroke="#ff5a5f" stroke-opacity=".8" stroke-width="3" stroke-linecap="round" stroke-dasharray="78.7 999" stroke-dashoffset="-315"/>' +
        '<circle class="gauge-arc" cx="100" cy="100" r="80" fill="none" stroke="url(#gg)" stroke-width="14" stroke-linecap="round" filter="url(#glow)" stroke-dasharray="' + L + ' 502.7" stroke-dashoffset="' + L + '"' + (p > 0 ? '' : ' visibility="hidden"') + '/>' +
        '</g>' +
        [0, 25, 50, 75, 100].map((t) => { const r = (150 + 2.4 * t) * Math.PI / 180, c = Math.cos(r), s2 = Math.sin(r);
          return '<line x1="' + (100 + 64 * c).toFixed(1) + '" y1="' + (100 + 64 * s2).toFixed(1) + '" x2="' + (100 + 58 * c).toFixed(1) + '" y2="' + (100 + 58 * s2).toFixed(1) + '" stroke="#3a4d73" stroke-width="2" stroke-linecap="round"/>'; }).join('') +
        '<path id="rlpath" d="M196.1 72.4 A100 100 0 0 1 188.3 146.9" fill="none"/><text fill="#ff5a5f" font-size="8" font-weight="700" letter-spacing="1.5"><textPath href="#rlpath" startOffset="50%" text-anchor="middle">REDLINE</textPath></text>' +
        '<text class="gauge-num" x="100" y="104" text-anchor="middle" fill="#e8edf6" font-size="40" font-weight="800">' + (n ? '0%' : '--') + '</text>' +
        '<text x="100" y="124" text-anchor="middle" fill="#9aa8c0" font-size="11" letter-spacing=".5">overall accuracy</text>' +
        '<text x="100" y="160" text-anchor="middle" fill="#7d8ba3" font-size="10">' + (n ? 'across ' + n + ' answer' + (n === 1 ? '' : 's') : 'Answer a few questions to wake it up') + '</text>' +
        '</svg>' });
      // Sweep the arc and count the number up once the gauge is on screen.
      const later = window.requestAnimationFrame || ((f) => setTimeout(f, 16));
      later(() => later(() => {
        const arc = wrap.querySelector('.gauge-arc'), num = wrap.querySelector('.gauge-num');
        if (arc) arc.setAttribute('stroke-dashoffset', (L * (1 - p / 100)).toFixed(1));
        if (!n || !num) return;
        if (R.calm()) { num.textContent = Math.round(p) + '%'; return; }
        const t0 = Date.now();
        (function tick() { const k = Math.min(1, (Date.now() - t0) / 1100); num.textContent = Math.round(p * (1 - Math.pow(1 - k, 3))) + '%'; if (k < 1) later(tick); })();
      }));
      return wrap;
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
    // Stat tile: an icon badge, a small progress ring and the number, in its own accent color.
    const ICONS = {
      q: '<path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><circle cx="12" cy="12" r="10"/><path d="M12 17h.01"/>',
      play: '<circle cx="12" cy="12" r="10"/><path d="M10 8l6 4-6 4z"/>',
      cards: '<rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 2h12a2 2 0 0 1 2 2v12"/>',
      target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>'
    };
    const icon = (k) => h('span.ico', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONS[k] + '</svg>' });
    const ring = (f) => { const c = 113.1, v = Math.max(0, Math.min(1, f || 0));
      return h('span.mini-ring', { html: '<svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" fill="none" stroke="#1d2940" stroke-width="5"/><circle class="mini-arc" cx="22" cy="22" r="18" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" transform="rotate(-90 22 22)" stroke-dasharray="' + (c * v).toFixed(1) + ' ' + c + '"' + (v > 0 ? '' : ' visibility="hidden"') + '/></svg>' }); };
    const tile = (o) => h('div.card.link.tile' + (o.empty ? '.empty' : ''), { style: '--acc:' + o.color, onclick: () => R.go(o.route) },
      h('div.spread', icon(o.icon), o.frac != null ? ring(o.frac) : null),
      h('div.tile-num', o.num), h('div', o.label), o.sub ? h('div.small.muted', o.sub) : null);
    main.append(
      h('div.hero.panel.glowpanel',
        h('div', h('div.chip', 'ISC2 AI Security pilot  |  Jan 14, 2027'), h('h1', 'Push it to the ', h('span.accent', 'redline'), '.'),
          h('p.muted', 'Harder-than-the-exam scenario drills in the ISC2 "best, first, most" style, narrated slide lessons for all 41 subsections, hands-on labs, spaced-repetition flashcards and two full mock exams. Everything saves on this device.'),
          h('div.row', S.baseline && S.baseline.last
            ? h('button.btn.primary', { onclick: () => R.go('#/path') }, 'Continue my pathway')
            : h('button.btn.primary', { onclick: () => R.go('#/baseline') }, S.baseline && S.baseline.inProgress ? 'Resume the baseline exam' : 'Take the baseline exam'),
            h('button.btn', { onclick: () => R.go('#/lessons') }, 'Start a lesson'), h('button.btn', { onclick: () => R.go('#/practice') }, 'Practice questions'), h('button.btn', { onclick: () => R.go('#/mock') }, 'Mock exam'))),
        gauge(attempts ? (100 * correct) / attempts : 0, attempts)),
      pathPanel(),
      h('div.grid.g4', { style: 'margin-top:18px' },
        tile({ icon: 'q', color: 'var(--teal)', num: answered + '/' + total, frac: answered / total, empty: !answered, label: 'Questions seen', route: '#/practice', sub: attempts ? R.pct(correct, attempts) + '% correct across ' + attempts + ' answers' : 'Start with a 15-question set' }),
        tile({ icon: 'play', color: 'var(--blue)', num: lessonsDone + '/41', frac: lessonsDone / 41, empty: !lessonsDone, label: 'Lessons finished', route: '#/lessons', sub: 'About ' + Math.round(window.REDLINE_LESSONS.reduce((a, l) => a + (l.minutes || 0), 0) / 6) / 10 + ' hours of narration' }),
        tile({ icon: 'cards', color: 'var(--violet)', num: due, frac: null, label: 'Flashcards due', route: '#/cards', sub: '129 verified cards, 5 decks' }),
        tile({ icon: 'target', color: 'var(--red)', num: R.missedIds().length, frac: null, empty: !R.missedIds().length, label: 'To review', route: '#/weak', sub: weakest && weakest.p <= 1 ? 'Weakest: Domain ' + weakest.d.n : 'Misses land here for review' })),
      h('h2', { style: 'margin-top:28px' }, 'Exam blueprint'),
      h('div.grid.g3', R.Q.domains.map((d) => { const s = dom[d.n]; const p = R.pct(s.c, s.a);
        return h('div.card.link.dom', { style: '--acc:var(--d' + d.n + ')', onclick: () => R.go('#/practice') }, h('div.stripe', { style: 'background:var(--d' + d.n + ')' }),
          h('div.spread', R.chip(d.n, 'Domain ' + d.n), h('strong', d.weight + '%')), h('div', { style: 'margin:8px 0' }, d.name),
          R.meter(s.a ? p : 0), h('div.tiny.muted', s.a ? p + '% on ' + s.seen + ' of ' + s.total + ' questions' : s.total + ' questions waiting')); })),
      h('h2', { style: 'margin-top:28px' }, 'A good daily loop'),
      h('div.grid.g4',
        h('div.card.loop', { style: '--acc:var(--blue)' }, h('span.step-n', '1'), h('h3', 'Watch'), h('p.small.muted', 'One or two narrated lessons. Answer the knowledge checks out loud before you click.')),
        h('div.card.loop', { style: '--acc:var(--teal)' }, h('span.step-n', '2'), h('h3', 'Drill'), h('p.small.muted', 'A 15-question set on the same subsection. Read why each wrong option loses.')),
        h('div.card.loop', { style: '--acc:var(--amber)' }, h('span.step-n', '3'), h('h3', 'Get hands-on'), h('p.small.muted', 'One drill or a round in the prompt injection lab.')),
        h('div.card.loop', { style: '--acc:var(--violet)' }, h('span.step-n', '4'), h('h3', 'Lock it in'), h('p.small.muted', 'Clear your due flashcards, then run a weak-spot set.'))),
      h('p.tiny.muted', { style: 'margin-top:24px' }, 'Independent study material. Not affiliated with or endorsed by ISC2. Questions are original and written to be harder than typical recall quizzes; they are not real exam items.'));
  };

  R.routes.settings = function (main) {
    const file = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none', onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) R.importProgress(f); } });
    main.append(h('h1', 'Progress and settings'),
      R.syncPanel ? R.syncPanel() : null,
      h('div.panel.stack', { style: 'margin-top:18px' }, h('h2', { style: 'margin:0' }, 'Backup'), h('p.small.muted', 'Progress is always saved in this browser. You can also export a file as a backup, or import one on another device.'),
        h('div.row', h('button.btn.primary', { onclick: R.exportProgress }, 'Export progress file'), h('button.btn', { onclick: () => file.click() }, 'Import progress file'), file),
        h('button.btn.warn', { onclick: R.resetAll }, 'Reset all progress')));
  };

  R.start();
})();
