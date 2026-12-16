/* lessonplus.js: the extras woven into each narrated lesson. Hands-on checks (sort items into the right box),
   explain-it-back prompts, worked exam questions, short scenarios, spaced review of questions you missed,
   recall from earlier sections, and a one-screen cheat sheet per lesson. The content for each section is a
   separate file in data/plus/, fetched the first time that lesson or cheat sheet opens. */
(function () {
  'use strict';
  const { h } = R;
  const S = R.state;
  R.PLUS = window.REDLINE_PLUS = window.REDLINE_PLUS || {};
  R.PLUS_INDEX = window.REDLINE_PLUS_INDEX || {};
  const LESSONS = () => window.REDLINE_LESSONS || [];
  const titleOf = (sub) => { const l = LESSONS().find((x) => x.id === sub); return l ? l.title : ''; };

  const loading = {};
  R.loadPlus = (sub) => loading[sub] || (loading[sub] = new Promise((ok, fail) => {
    if (R.PLUS[sub] || !R.PLUS_INDEX[sub]) return ok();
    const s = document.createElement('script'); s.src = 'data/plus/' + sub + '.js';
    s.onload = () => ok(); s.onerror = () => { delete loading[sub]; fail(); }; document.head.append(s);
  }));

  // Spaced review: questions from other sections that you got wrong last time, at least 20 hours ago, oldest first.
  R.dueReview = function (sub, n) {
    const cut = Date.now() - 20 * 3600e3;
    return Object.keys(S.q).map((id) => R.byId[id]).filter((q) => q && q.sub !== sub && S.q[q.id].last === 0 && (S.q[q.id].t || 0) < cut)
      .sort((a, b) => (S.q[a.id].t || 0) - (S.q[b.id].t || 0)).slice(0, n);
  };
  // Interleaving: one question from the lesson just before this one, one from any earlier lesson. Missed or unseen first.
  R.interleave = function (sub, n) {
    const order = LESSONS().map((l) => l.id), i = order.indexOf(sub);
    if (i < 1) return [];
    const rank = (q) => { const r = S.q[q.id]; return !r ? 1 : r.last === 0 ? 0 : 2; };
    const pick = (k, avoid) => { const qs = R.shuffle(R.Q.questions.filter((q) => q.sub === k && !avoid.includes(q.id))); qs.sort((a, b) => rank(a) - rank(b)); return qs[0]; };
    const out = [], seen = R.dueReview(sub, 2).map((q) => q.id);
    const a = pick(order[i - 1], seen); if (a) out.push(a);
    if (i > 1 && n > 1) { const b = pick(order[Math.floor(Math.random() * (i - 1))], seen.concat(out.map((q) => q.id))); if (b) out.push(b); }
    return out;
  };

  const kick = (t, c) => h('div.kicker', { style: 'color:' + (c || 'var(--amber)') }, t);
  const go = (cont, label) => h('button.btn.primary', { style: 'margin-top:12px', onclick: cont }, label || 'Continue lesson');

  function questionBox(q, label, cont) {
    const box = h('div.check-overlay'); const perm = R.shuffle([0, 1, 2, 3]);
    (function draw(pick) {
      box.replaceChildren(kick(label, 'var(--teal)'), h('div.small.muted', q.sub + ' ' + titleOf(q.sub)), h('div.stem', q.stem),
        h('div.opts', perm.map((o, i) => h('button.opt' + (pick != null ? (o === q.answer ? '.right' : o === pick ? '.wrong' : '') : ''),
          { disabled: pick != null, onclick: () => { R.recordAnswer(q.id, o === q.answer); draw(o); } }, h('span.key', 'ABCD'[i]), h('span', q.options[o])))),
        pick != null ? h('div.explain' + (pick === q.answer ? '' : '.bad'), h('strong', pick === q.answer ? 'Correct. ' : 'Not quite. '), q.why) : null,
        pick != null ? go(cont) : h('button.btn.ghost.sm', { style: 'margin-top:10px', onclick: cont }, 'Skip'));
    })(null);
    return box;
  }

  const V = (R.lessonViews = {});
  V.label = { tap: 'Hands-on', explain: 'Explain it back', worked: 'Worked example', scenario: 'Your call', recall: 'Recall', cheat: 'Cheat sheet' };

  V.recall = (it, cont) => questionBox(it.q, it.label, cont);

  // Hands-on: put each item in the right box. Feedback comes right away, one item at a time.
  V.tap = function (it, cont) {
    const t = it.t, picks = {}; const box = h('div.check-overlay');
    (function draw() {
      const answered = Object.keys(picks).length, right = t.items.filter((x, i) => picks[i] === x.bucket).length;
      box.replaceChildren(kick('Hands-on'), h('div.stem', t.title), h('p.small.muted', t.prompt),
        h('div.taps', t.items.map((x, i) => {
          const p = picks[i];
          return h('div.taprow' + (p == null ? '' : p === x.bucket ? '.ok' : '.no'),
            h('div', x.text),
            h('div.row', t.buckets.map((b, bi) => h('button.btn.sm' + (p === bi ? '.on' : '') + (p != null && bi === x.bucket ? '.good' : ''), { disabled: p != null, onclick: () => { picks[i] = bi; draw(); } }, b))),
            p != null ? h('div.small' + (p === x.bucket ? '' : '.bad'), (p === x.bucket ? 'Yes. ' : 'It goes in ' + t.buckets[x.bucket] + '. ') + (x.why || '')) : null);
        })),
        answered === t.items.length ? h('div.explain' + (right === answered ? '' : '.bad'), h('strong', right + ' of ' + answered + ' right. '), right === answered ? 'Clean sort.' : 'Look at the ones in red once more before you move on.') : null,
        answered === t.items.length ? go(cont) : h('button.btn.ghost.sm', { style: 'margin-top:10px', onclick: cont }, 'Skip'));
    })();
    return box;
  };

  // Explain it back: type it in your own words, then compare with a model answer and its key ideas.
  V.explain = function (it, cont) {
    const e = it.e; const box = h('div.check-overlay');
    const ta = h('textarea.explain-in', { rows: 4, placeholder: 'Type it the way you would say it to a coworker.' });
    box.append(kick('Explain it back', 'var(--teal)'), h('div.stem', e.prompt), ta,
      h('div.row', { style: 'margin-top:10px' }, h('button.btn.primary', { onclick: () => {
        const txt = ta.value.toLowerCase(), hit = e.keys.filter((k) => txt.includes(k.toLowerCase()));
        ta.disabled = true; box.querySelector('.row').remove();
        box.append(h('div.explain', h('strong', 'Model answer. '), e.model),
          h('div.row', { style: 'margin-top:8px' }, h('span.small.muted', ta.value.trim() ? 'Key ideas you used: ' + hit.length + ' of ' + e.keys.length : 'Key ideas to include:'), ...e.keys.map((k) => h('span.chip' + (hit.includes(k) ? '.good' : ''), k))),
          go(cont));
      } }, 'Compare with the model answer'), h('button.btn.ghost.sm', { onclick: cont }, 'Skip')));
    return box;
  };

  // Worked example: pick an answer, then walk through how to eliminate the distractors, one step at a time.
  V.worked = function (it, cont) {
    const w = it.w; const box = h('div.check-overlay'); let pick = null, shown = 0;
    (function draw() {
      box.replaceChildren(kick('Worked example: how to take this question apart'), h('div.stem', w.stem),
        h('div.opts', w.options.map((o, i) => h('button.opt' + (pick != null && shown >= w.steps.length ? (i === w.answer ? '.right' : i === pick ? '.wrong' : '') : pick === i ? '.picked' : ''),
          { disabled: pick != null, onclick: () => { pick = i; shown = 1; draw(); } }, h('span.key', 'ABCD'[i]), h('span', o)))),
        pick == null ? h('p.small.muted', 'Pick your answer first. Then I will walk you through it.') : h('ol.worksteps', w.steps.slice(0, shown).map((s) => h('li', s))),
        pick != null && shown < w.steps.length ? h('button.btn', { style: 'margin-top:8px', onclick: () => { shown++; draw(); } }, 'Next step') : null,
        pick != null && shown >= w.steps.length ? h('div.explain' + (pick === w.answer ? '' : '.bad'), h('strong', pick === w.answer ? 'You had it. ' : 'The answer is ' + 'ABCD'[w.answer] + '. '), h('b', 'Exam move: '), w.tip) : null,
        pick != null && shown >= w.steps.length ? go(cont) : null);
    })();
    return box;
  };

  // Your call: a short scenario where you own the risk decision and see how it plays out.
  V.scenario = function (it, cont) {
    const sc = it.sc; const box = h('div.check-overlay'); const order = R.shuffle(sc.choices.map((c, i) => i));
    (function draw(pick) {
      const c = pick != null ? sc.choices[pick] : null;
      box.replaceChildren(kick('Your call'), h('div.stem', sc.title), h('p', sc.setup),
        h('div.opts', order.map((i, n) => h('button.opt' + (pick == null ? '' : i === pick ? (c.score === 2 ? '.right' : c.score === 1 ? '.meh' : '.wrong') : sc.choices[i].score === 2 ? '.right' : ''),
          { disabled: pick != null, onclick: () => draw(i) }, h('span.key', 'ABC'[n]), h('span', sc.choices[i].label)))),
        c ? h('div.explain' + (c.score === 2 ? '' : '.bad'), h('strong', c.score === 2 ? 'Good call. ' : c.score === 1 ? 'Partly. ' : 'That backfires. '), c.outcome) : null,
        c ? h('div.takeaway', sc.lesson) : null, c ? go(cont) : null);
    })(null);
    return box;
  };

  function cheatCard(sub, X) {
    const segs = X.segments || [], hooks = segs.filter((s) => s.hook).map((s) => s.hook), notes = segs.filter((s) => s.note).map((s) => s.note);
    return h('div.cheat',
      h('div.spread', h('h2', sub + '  ' + titleOf(sub)), R.chip(+sub[0], 'Domain ' + sub[0])),
      h('div.cheat-grid',
        h('div', h('h4', 'Must know'), h('ul', X.cheat.lines.map((t) => h('li', t)))),
        h('div', h('h4', 'Write these down'), h('ul', notes.map((t) => h('li', t))),
          hooks.length ? [h('h4', 'Memory hooks'), h('ul', hooks.map((k) => h('li', h('b', k.name + ': '), k.expand)))] : null),
        h('div', X.pairs && X.pairs.length ? [h('h4', "Don't mix up"), h('ul', X.pairs.map((p) => h('li', h('b', p.a + ' vs ' + p.b + ': '), p.tell)))] : null,
          h('h4', 'Traps'), h('ul.traps', X.cheat.traps.map((t) => h('li', t))))));
  }
  V.cheat = function (it, cont, speak, L) {
    const box = h('div.check-overlay');
    box.append(kick('Cheat sheet', 'var(--teal)'), cheatCard(L.id, R.PLUS[L.id]), h('div.row', go(cont, 'Finish lesson'), h('a.btn', { href: '#/cheat/' + L.id }, 'Open to print or save')));
    return box;
  };

  R.routes.cheat = function (main, args) {
    const sub = args[0];
    if (!R.PLUS_INDEX[sub]) return R.go('#/cheats');
    if (!R.PLUS[sub]) { const here = location.hash; main.append(h('p.muted', 'Loading...')); R.loadPlus(sub).then(() => { if (location.hash === here) { main.replaceChildren(); R.routes.cheat(main, args); } }); return; }
    const order = LESSONS().map((l) => l.id), i = order.indexOf(sub);
    main.append(h('div.row.noprint', h('a.small', { href: '#/cheats' }, 'All cheat sheets')), h('div.panel', cheatCard(sub, R.PLUS[sub])),
      h('div.row.noprint', { style: 'margin-top:12px' }, h('button.btn', { onclick: () => window.print() }, 'Print or save as PDF'), h('a.btn', { href: '#/lesson/' + sub }, 'Lesson ' + sub),
        h('a.btn', { href: 'https://www.youtube.com/results?search_query=' + encodeURIComponent('ISC2 AI security ' + titleOf(sub)), target: '_blank', rel: 'noopener' }, 'Search YouTube for ' + sub),
        order[i + 1] && R.PLUS_INDEX[order[i + 1]] ? h('a.btn.primary', { href: '#/cheat/' + order[i + 1] }, 'Next: ' + order[i + 1]) : null));
  };
  R.routes.cheats = function (main) {
    main.append(h('h1', 'Cheat sheets'), h('p.muted', 'One screen per section: the must-know facts, the lines to write down, memory hooks, look-alikes and traps. Each one prints on a single page.'),
      ...R.Q.domains.map((d) => h('div', { style: 'margin:18px 0' }, h('h2', R.chip(d.n, 'Domain ' + d.n), ' ', d.name),
        h('div.grid.g3', LESSONS().filter((l) => l.domain === d.n && R.PLUS_INDEX[l.id]).map((l) =>
          h('a.card.link', { href: '#/cheat/' + l.id }, h('div.stripe', { style: 'background:var(--d' + d.n + ')' }), h('strong', l.id), h('div.small', l.title)))))));
  };
})();
