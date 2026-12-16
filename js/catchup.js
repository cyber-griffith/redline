/* catchup.js: the catch-up module for a subsection you struggled with, and the Deep bank page.
   Catch-up = what you missed, memory hooks, look-alike pairs, the traps the exam sets, a hands-on sort,
   then a fresh retry set from the second question bank (never the same 332 questions again). */
(function () {
  'use strict';
  const { h } = R;
  const S = R.state;
  const KINDS = { knowledge: 'Knowledge check', tip: 'Exam tip', trap: 'Trap' };

  /* ---------- second bank helpers ---------- */
  R.bank2For = (sub, kind) => R.BANK2.filter((q) => (!sub || q.sub === sub) && (!kind || q.kind === kind));
  // Pick a set: missed first, then never seen, then the rest; spread across the three kinds when mixed.
  R.bank2Set = function (sub, n, kind) {
    const order = (q) => { const r = S.q[q.id]; return !r ? 1 : r.last === 0 ? 0 : 2; };
    const pool = R.shuffle(R.bank2For(sub, kind)).sort((a, b) => order(a) - order(b));
    if (kind) return pool.slice(0, n).map((q) => q.id);
    const by = {}; pool.forEach((q) => (by[q.kind] = by[q.kind] || []).push(q));
    const out = []; let i = 0;
    while (out.length < n && Object.values(by).some((l) => l.length > i)) { Object.keys(KINDS).forEach((k) => { if (by[k] && by[k][i] && out.length < n) out.push(by[k][i].id); }); i++; }
    return out;
  };
  R.hasCatchup = (sub) => !!R.CATCHUP[sub];
  R.kindLabel = (k) => KINDS[k] || '';

  // Start the retry set; finishing it marks the catch-up as done (quiz.js calls ss.onDone).
  R.startRetry = function (sub, n, kind) {
    const ids = R.bank2Set(sub, n || 12, kind);
    if (!ids.length) { R.toast('No extra questions for ' + sub + ' yet.'); return; }
    R.runPractice(sub + (kind ? ' ' + KINDS[kind].toLowerCase() + ' set' : ' retry set'), ids);
    R.session.onDone = (right, total) => { if (!kind || total >= 8) { S.fix = S.fix || {}; S.fix[sub] = { at: Date.now(), right, total }; R.save(); } };
    R.session.fixSub = sub;
  };

  // Speak a block of text with the narration voice you picked in the lesson player.
  function speak(text) {
    const synth = window.speechSynthesis; if (!synth) return R.toast('This browser has no speech engine.');
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const vs = (S.settings.voice || {}); const v = synth.getVoices().find((x) => x.name === vs.name);
    if (v) u.voice = v; u.rate = vs.rate || 1.05;
    synth.speak(u);
  }
  R.speak = speak;
  const say = (label, text) => h('button.btn.sm.ghost', { onclick: () => speak(text), title: 'Read it to me' }, '▶ ' + label);

  /* ---------- the catch-up page: #/fix/<sub> ---------- */
  R.routes.fix = function (main, args) {
    const sub = args[0]; const C = R.CATCHUP[sub];
    const lesson = window.REDLINE_LESSONS.find((l) => l.id === sub);
    if (!C) { main.append(h('h1', 'Catch-up'), h('p.muted', 'There is no catch-up module for ' + sub + ' yet. A fresh set from the deep bank is the next best step.'), R.bank2For(sub).length ? h('button.btn.primary', { onclick: () => R.startRetry(sub, 12) }, 'Start a fresh set') : null); return; }
    const missed = R.Q.questions.filter((q) => q.sub === sub && S.q[q.id] && S.q[q.id].last === 0)
      .concat(R.BANK2.filter((q) => q.sub === sub && S.q[q.id] && S.q[q.id].last === 0));
    const done = (S.fix || {})[sub];
    const step = (n, title, sub2, ...body) => h('section.fixstep', h('div.fixhead', h('span.fixn', n), h('div', h('h2', title), sub2 ? h('p.small.muted', sub2) : null)), ...body);

    // 1. What tripped you
    const tripped = missed.length
      ? h('div.stack', ...missed.slice(0, 8).map((q) => h('div.card.missrow', h('div.row', R.chip(q.domain, q.sub), h('strong', q.topic || 'Question')), h('p.small', ((q.why || '').split(/\.\s/)[0] + '.').replace(/\.\.$/, '.')))))
      : h('p.small.muted', 'No misses recorded on this device for ' + sub + '. The hooks below still cover what this section tests.');

    // 2. Memory hooks: tap a letter to reveal it, or reveal all
    const hooks = (C.hooks || []).map((k) => {
      const rows = k.letters.map(([L, text]) => { const r = h('div.hookrow', h('span.hookL', L), h('span.hookT', text)); r.onclick = () => r.classList.add('open'); return r; });
      return h('div.card.hook', h('div.spread', h('div', h('div.hookname', k.name), h('div.small.muted', k.what)), h('div.row', say('Hear it', k.name + '. ' + k.letters.map((x) => x[0] + ', ' + x[1]).join('. ') + '. ' + (k.use || '')),
        h('button.btn.sm.ghost', { onclick: (e) => e.target.closest('.hook').querySelectorAll('.hookrow').forEach((r) => r.classList.add('open')) }, 'Reveal all'))),
        h('div.hookrows', ...rows), k.use ? h('p.small', h('strong', 'Use it when: '), k.use) : null);
    });

    // 3. Look-alikes
    const pairs = (C.pairs || []).map((p) => h('div.card.pair',
      h('div.paircols', h('div', h('div.pairname', p.a), h('p.small', p.aIs)), h('div.vs', 'vs'), h('div', h('div.pairname', p.b), h('p.small', p.bIs))),
      h('p.small.tell', h('strong', 'Tell them apart: '), p.tell)));

    // 4. Traps
    const traps = (C.traps || []).map((t) => h('div.card.trap',
      h('div.small', h('span.chip.bad', 'Bait'), ' ', t.bait), h('div.small', { style: 'margin-top:6px' }, h('span.chip.warn', 'Why it loses'), ' ', t.why), h('div.small', { style: 'margin-top:6px' }, h('span.chip.good', 'What wins'), ' ', t.win)));

    // 5. Hands-on sort: read a scenario, tap the bucket it belongs in
    const sortBox = h('div');
    function drawSort() {
      const Sx = C.sort; if (!Sx) return;
      const items = R.shuffle(Sx.items); let i = 0, right = 0;
      const next = () => {
        sortBox.innerHTML = '';
        if (i >= items.length) {
          sortBox.append(h('div.panel', h('div.tile-num', right + ' / ' + items.length), h('p.small', right === items.length ? 'Clean sweep. These distinctions are locked in.' : 'Run it again until it is automatic. The misses are the ones the exam will use.'),
            h('button.btn', { onclick: drawSort }, 'Shuffle and go again')));
          return;
        }
        const it = items[i]; let picked = null;
        const fb = h('div');
        const btns = Sx.buckets.map((b, bi) => h('button.btn.bucket', { onclick: () => {
          if (picked !== null) return; picked = bi; const ok = bi === it.answer; if (ok) right++;
          btns.forEach((x, xi) => { x.disabled = true; if (xi === it.answer) x.classList.add('right'); else if (xi === bi) x.classList.add('wrong'); });
          fb.append(h('div.explain' + (ok ? '' : '.bad'), h('strong', ok ? 'Yes. ' : 'Not this one. '), it.why), h('button.btn.primary', { style: 'margin-top:10px', onclick: () => { i++; next(); } }, i + 1 < items.length ? 'Next' : 'See score'));
        } }, b));
        sortBox.append(h('div.panel', h('div.small.muted', (i + 1) + ' of ' + items.length + '  |  ' + right + ' right'), h('p.stem', it.text), h('div.buckets', ...btns), fb));
      };
      next();
    }
    drawSort();

    // 6. Retry
    const n = (k) => R.bank2For(sub, k).length;
    const retry = h('div.panel.stack',
      done ? h('p.small', h('span.chip.good', 'Last retry'), ' ', done.right + ' / ' + done.total + ' on ' + new Date(done.at).toLocaleDateString()) : null,
      h('p.small.muted', 'These come from the second bank, so you will not see the same 332 questions again. Missed ones come back first next time.'),
      h('div.row', h('button.btn.primary', { onclick: () => R.startRetry(sub, 12) }, 'Start the 12-question retry set'),
        ...Object.keys(KINDS).map((k) => h('button.btn', { disabled: !n(k), onclick: () => R.startRetry(sub, 10, k) }, KINDS[k] + 's (' + n(k) + ')'))));

    main.append(
      h('div.spread', h('div', h('a.small', { href: '#/path' }, 'My path'), h('h1', 'Catch-up: ' + sub + (lesson ? ' ' + lesson.title : ''))), R.chip(+sub[0], 'Domain ' + sub[0])),
      h('p.muted', C.focus),
      h('div.fixsteps',
        step(1, 'What tripped you', missed.length ? 'The point of each question you missed, in one line.' : null, tripped),
        step(2, 'Hooks to remember', 'Tap a row to reveal it. Say it out loud before you tap.', h('div.grid.g2', ...hooks)),
        step(3, 'Look-alikes', 'The exam puts these side by side and asks for the one that fits.', h('div.grid.g2', ...pairs)),
        step(4, 'Traps the exam sets', 'Answers that sound right and lose. Learn the pattern, not the question.', h('div.grid.g2', ...traps)),
        C.sort ? step(5, 'Hands-on: sort it', C.sort.prompt, sortBox) : null,
        step(C.sort ? 6 : 5, 'Prove it', 'A fresh set on ' + sub + ': knowledge checks, exam-tip questions and traps.', retry),
        R.hasArena && R.hasArena(sub) ? step(C.sort ? 7 : 6, 'Play it', 'Use ' + sub + ' the way the job does: own the risk call, attack and defend, investigate, and argue your case.', h('button.btn.primary', { onclick: () => R.go('#/play/' + sub) }, 'Open the ' + sub + ' arena')) : null));
    R.cleanup = () => { if (window.speechSynthesis) window.speechSynthesis.cancel(); };
  };

  /* ---------- Deep bank page: #/deep ---------- */
  R.routes.deep = function (main) {
    const subs = [...new Set(R.BANK2.map((q) => q.sub))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const seen = R.BANK2.filter((q) => S.q[q.id]).length;
    main.append(h('h1', 'Deep bank'),
      h('p.muted', R.BANK2.length + ' extra questions, separate from the 332 main questions and the mocks. Each subsection has knowledge checks (do you know it), exam-tip questions (how ISC2 wants you to think) and trap questions (written to stump you). You have answered ' + seen + ' so far.'),
      subs.length ? null : h('p', 'No deep-bank questions yet.'),
      h('div.grid.g3', ...subs.map((k) => {
        const all = R.bank2For(k); const ans = all.filter((q) => S.q[q.id]); const c = ans.filter((q) => S.q[q.id].last === 1).length;
        const lesson = window.REDLINE_LESSONS.find((l) => l.id === k);
        return h('div.card', { style: '--acc:var(--d' + k[0] + ')' }, h('div.stripe', { style: 'background:var(--d' + k[0] + ')' }),
          h('div.spread', R.chip(+k[0], k), h('span.small.muted', ans.length + ' / ' + all.length)), h('div', { style: 'margin:6px 0' }, lesson ? lesson.title : ''),
          ans.length ? R.meter(R.pct(c, ans.length)) : null,
          h('div.row', { style: 'margin-top:10px' }, h('button.btn.sm.primary', { onclick: () => R.startRetry(k, 12) }, 'Mixed 12'),
            ...Object.keys(KINDS).map((kd) => h('button.btn.sm.ghost', { disabled: !R.bank2For(k, kd).length, onclick: () => R.startRetry(k, 10, kd) }, KINDS[kd] + 's')),
            R.hasCatchup(k) ? h('button.btn.sm', { onclick: () => R.go('#/fix/' + k) }, 'Catch-up') : null));
      })));
  };
})();
