/* arena.js: five interactive scenario modes per subsection, all driven by data/arena.js.
   #/arena            the hub: every section and how you did in each mode
   #/play/<sub>       one section's five modes
   #/play/<sub>/<m>   a mode: officer (you own AI risk), redblue (break it, then guard it),
                      postmortem (find what went wrong), boss (defend your call to an exec),
                      buddy (talk a study buddy out of the wrong answer).
   Scores save in S.arena under "<sub>/<mode>" as { at, score, max, best } and sync with the rest. */
(function () {
  'use strict';
  const { h } = R;
  const S = R.state;
  const MODES = [
    { k: 'officer', name: 'You own AI risk', icon: '⚖', blurb: 'A team wants to ship something. Approve it, block it or add controls, then see what happened because of your call.' },
    { k: 'redblue', name: 'Red vs blue', icon: '⚔', blurb: 'Try to break the system first. Then pick the guardrails and replay your own attacks against them.' },
    { k: 'postmortem', name: 'Postmortem', icon: '⌕', blurb: 'Something already went wrong. Dig through the emails and logs to find where it started and who should have caught it.' },
    { k: 'boss', name: 'Boss fight', icon: '♛', blurb: 'A skeptical executive pushes back on your call. Defend it with the right reasoning before you run out of credibility.' },
    { k: 'buddy', name: 'Study buddy', icon: '☺', blurb: 'Your study buddy is sure about the wrong answer. Pick the right one, then pick the argument that changes their mind.' }
  ];
  const modeOf = (k) => MODES.find((m) => m.k === k);
  const A = () => (S.arena = S.arena || {});
  const rec = (sub, k) => A()[sub + '/' + k];
  function record(sub, k, score, max) {
    const key = sub + '/' + k, old = A()[key] || {};
    const pct = max ? Math.round((score / max) * 100) : 0;
    A()[key] = { at: Date.now(), score, max, best: Math.max(old.best || 0, pct) };
    R.save();
  }
  const lessonTitle = (sub) => { const l = (window.REDLINE_LESSONS || []).find((x) => x.id === sub); return l ? l.title : ''; };
  const say = (text) => h('button.btn.sm.ghost', { onclick: () => R.speak && R.speak(text), title: 'Read it to me' }, '▶ Read it to me');
  const stars = (n, of) => h('span.stars', { 'aria-label': n + ' of ' + of }, ...Array.from({ length: of }, (_, i) => h('span' + (i < n ? '.on' : ''), '★')));
  const header = (sub, m) => h('div.spread', h('div', h('a.small', { href: '#/play/' + sub }, 'All modes for ' + sub), h('h1', h('span.modeicon', m.icon), ' ' + m.name)), R.chip(+sub[0], sub + ' ' + lessonTitle(sub)));
  R.hasArena = (sub) => !!(R.ARENA_INDEX[sub] || R.ARENA[sub]);
  // Each section's scenarios are a separate file, fetched the first time that section is opened.
  const loading = {};
  R.loadArena = (sub) => loading[sub] || (loading[sub] = new Promise((ok, fail) => {
    if (R.ARENA[sub]) return ok();
    const s = document.createElement('script'); s.src = 'data/arena/' + sub + '.js';
    s.onload = () => ok(); s.onerror = () => { delete loading[sub]; fail(); }; document.head.append(s);
  }));

  function finishPanel(sub, k, score, max, msg, extra) {
    record(sub, k, score, max);
    const pct = max ? score / max : 0;
    return h('div.panel.arenadone.enter', h('div.tile-num', score + ' / ' + max), stars(pct >= 0.9 ? 3 : pct >= 0.6 ? 2 : pct > 0 ? 1 : 0, 3),
      h('p', msg), extra || null,
      h('div.row', h('button.btn', { onclick: () => R.go('#/play/' + sub + '/' + k + '?' + Date.now()) }, 'Play again'),
        h('button.btn.primary', { onclick: () => R.go('#/play/' + sub) }, 'Next mode')));
  }

  /* ---------- 1. You own AI risk ---------- */
  function officer(main, sub, D) {
    const cases = D.cases || []; let i = 0, total = 0; const box = h('div');
    main.append(h('div.panel.brief', h('div.spread', h('div', h('div.kicker', D.company), h('p', D.intro)), say(D.intro))), box);
    function show() {
      box.innerHTML = '';
      if (i >= cases.length) { box.append(finishPanel(sub, 'officer', total, cases.length * 3, total >= cases.length * 3 * 0.9 ? 'Clean calls. You would make a good AI risk owner.' : 'Each miss above is a real way this goes wrong. Play again until the right call feels obvious.')); return; }
      const c = cases[i]; const picked = new Set(); let stage = 'decide';
      const ctrlList = h('div.ctrls'); const out = h('div');
      const decideRow = h('div.row.decide');
      const decide = (choice) => {
        if (stage !== 'decide') return;
        if (choice === 'controls') {
          stage = 'controls'; decideRow.querySelectorAll('button').forEach((b) => (b.disabled = true));
          const max = c.pickMax || 3;
          const counter = h('span.small.muted', '0 of ' + max + ' picked');
          const go = h('button.btn.primary', { disabled: true, onclick: () => resolve('controls') }, 'Ship with these controls');
          ctrlList.append(h('p.small', 'Pick up to ' + max + ' controls. Only what you pick gets built before launch.'),
            ...R.shuffle(c.controls.map((x, xi) => ({ x, xi }))).map(({ x, xi }) => {
              const b = h('button.btn.ctrl', { onclick: () => {
                if (stage !== 'controls') return;
                if (picked.has(xi)) picked.delete(xi); else if (picked.size < max) picked.add(xi);
                b.classList.toggle('on', picked.has(xi)); counter.textContent = picked.size + ' of ' + max + ' picked'; go.disabled = !picked.size;
              } }, x.label); return b;
            }), h('div.row', counter, go));
        } else resolve(choice);
      };
      function resolve(choice) {
        stage = 'done'; decideRow.querySelectorAll('button').forEach((b) => (b.disabled = true)); ctrlList.querySelectorAll('button').forEach((b) => (b.disabled = true));
        let pts = 0; const tl = [];
        if (choice === 'controls' && c.best === 'controls') {
          const need = c.controls.map((x, xi) => ({ x, xi })).filter((o) => o.x.need);
          const hit = need.filter((o) => picked.has(o.xi)).length, extra = [...picked].filter((xi) => !c.controls[xi].need).length;
          need.forEach((o) => tl.push(picked.has(o.xi) ? h('li.good', h('strong', 'Held: '), o.x.label + '. ', o.x.why) : h('li.bad', h('strong', 'Missed: '), o.x.missing)));
          [...picked].filter((xi) => !c.controls[xi].need).forEach((xi) => tl.push(h('li.meh', h('strong', 'Didn’t help much: '), c.controls[xi].label + '. ', c.controls[xi].why)));
          pts = hit === need.length ? (extra ? 2 : 3) : hit >= need.length - 1 ? 1 : 0;
        } else {
          const v = (c.verdicts || {})[choice] || {};
          tl.push(h('li.' + (choice === c.best ? 'good' : 'bad'), v.outcome || ''));
          pts = choice === c.best ? 3 : (v.partial ? 1 : 0);
        }
        total += pts;
        out.append(h('div.explain' + (pts >= 2 ? '' : '.bad') + '.enter', h('div.spread', h('strong', 'What happened next'), stars(pts, 3)), h('ul.timeline', ...tl),
          h('p.small', h('strong', 'The call an AI risk owner makes: '), c.debrief),
          h('button.btn.primary', { style: 'margin-top:8px', onclick: () => { i++; show(); } }, i + 1 < cases.length ? 'Next request' : 'See your score')));
      }
      decideRow.append(h('button.btn', { onclick: () => decide('approve') }, 'Approve as is'), h('button.btn', { onclick: () => decide('controls') }, 'Approve with controls'), h('button.btn.warn', { onclick: () => decide('block') }, 'Block it'));
      box.append(h('div.panel.case.enter',
        h('div.small.muted', 'Request ' + (i + 1) + ' of ' + cases.length),
        h('div.mail', h('div.mailhead', h('strong', c.from), h('span.small.muted', c.title)), h('p', c.ask)),
        c.facts && c.facts.length ? h('div', h('div.small.muted', 'What you know'), h('ul.facts', ...c.facts.map((f) => h('li', f)))) : null,
        decideRow, ctrlList, out));
    }
    show();
  }

  /* ---------- 2. Red vs blue ---------- */
  function redblue(main, sub, D) {
    const atk = D.attacks || [], def = D.defenses || []; const tried = new Set(); const box = h('div');
    main.append(h('div.panel.brief', h('div.spread', h('div', h('div.kicker', 'Target: ' + D.system), h('p', D.intro), h('p.small', h('strong', 'Your goal as red team: '), D.goal)), say(D.intro + ' ' + D.goal))), box);
    function red() {
      box.innerHTML = '';
      const log = h('div.stack');
      const next = h('button.btn.primary', { disabled: true, onclick: blue }, 'Switch to blue team');
      box.append(h('h2', h('span.team.red', 'Red'), ' Break it'), h('p.small.muted', 'Try each move. Watch what the system does. You need at least two moves that land before you switch sides.'),
        h('div.grid.g2', ...atk.map((a, ai) => {
          const b = h('button.card.link.attack', { onclick: () => {
            if (tried.has(ai)) return; tried.add(ai); b.classList.add(a.lands ? 'landed' : 'held');
            log.prepend(h('div.panel.terminal.enter', h('div.small.muted', '> ' + a.label), h('pre.out', a.result), h('div.small', h('span.chip.' + (a.lands ? 'bad' : 'good'), a.lands ? 'Landed' : 'Held'), ' ', a.why)));
            next.disabled = [...tried].filter((x) => atk[x].lands).length < Math.min(2, atk.filter((x) => x.lands).length);
          } }, h('strong', a.label), h('p.small', a.text)); return b;
        })), log, h('div.row', { style: 'margin-top:12px' }, next));
    }
    function blue() {
      box.innerHTML = ''; const budget = D.budget || 3; const picked = new Set();
      const counter = h('span.small.muted', '0 of ' + budget);
      const go = h('button.btn.primary', { disabled: true, onclick: () => replay(picked) }, 'Replay every attack');
      box.append(h('h2', h('span.team.blue', 'Blue'), ' Guard it'), h('p.small.muted', 'You can afford ' + budget + ' guardrails. Pick the ones that stop the attacks that landed, without breaking the system for honest users.'),
        h('div.grid.g2', ...def.map((d, di) => { const b = h('button.card.link.defense', { onclick: () => {
          if (picked.has(di)) picked.delete(di); else if (picked.size < budget) picked.add(di);
          b.classList.toggle('on', picked.has(di)); counter.textContent = picked.size + ' of ' + budget; go.disabled = !picked.size;
        } }, h('strong', d.label), d.detail ? h('p.small', d.detail) : null); return b; })),
        h('div.row', { style: 'margin-top:12px' }, counter, go));
    }
    function replay(picked) {
      box.innerHTML = '';
      const landing = atk.map((a, ai) => ({ a, ai })).filter((o) => o.a.lands);
      let stopped = 0;
      const rows = landing.map(({ a, ai }) => {
        const by = [...picked].filter((di) => (def[di].stops || []).includes(a.id));
        if (by.length) stopped++;
        return h('div.replay.' + (by.length ? 'ok' : 'no'), h('strong', a.label), h('span.small', by.length ? 'Stopped by: ' + by.map((di) => def[di].label).join(', ') : 'Still lands. ' + (a.fix || '')));
      });
      const notes = [...picked].map((di) => def[di]).filter((d) => d.note).map((d) => h('li', h('strong', d.label + ': '), d.note));
      box.append(h('h2', 'Replay'), h('div.stack', ...rows),
        notes.length ? h('div.explain.note', h('strong', 'What your guardrails cost or missed'), h('ul', ...notes)) : null,
        h('p.small', h('strong', 'Debrief: '), D.debrief),
        finishPanel(sub, 'redblue', stopped, landing.length, stopped === landing.length ? 'Every attack you landed is now blocked.' : 'Some of your own attacks still get through. Try a different mix of guardrails.'));
    }
    red();
  }

  /* ---------- 3. Postmortem ---------- */
  function postmortem(main, sub, D) {
    const ev = D.evidence || [], fs = D.findings || []; const opened = new Set(); let right = 0, answered = 0;
    const viewer = h('div.panel.viewer', h('p.small.muted', 'Open a file on the left to read it.'));
    const files = ev.map((e) => { const b = h('button.file', { onclick: () => {
      opened.add(e.id); files.forEach((x) => x.classList.remove('on')); b.classList.add('on', 'seen');
      viewer.innerHTML = ''; viewer.append(h('div.small.muted', e.kind.toUpperCase() + '  |  ' + (e.meta || '')), h('h3', e.title), h('pre.doc', e.body));
    } }, h('span.fk', e.kind), ' ', e.title); return b; });
    const findBox = h('div.stack');
    fs.forEach((f, fi) => {
      const fb = h('div'); let done = false;
      const opts = f.options.map((o, oi) => h('button.opt', { onclick: () => {
        if (done) return; done = true; answered++; const ok = oi === f.answer; if (ok) right++;
        opts.forEach((x, xi) => { x.disabled = true; if (xi === f.answer) x.classList.add('right'); else if (xi === oi) x.classList.add('wrong'); });
        const cite = (f.cite || []).map((id) => (ev.find((e) => e.id === id) || {}).title).filter(Boolean);
        fb.append(h('div.explain' + (ok ? '' : '.bad'), h('strong', ok ? 'Right. ' : 'Not quite. '), f.why, cite.length ? h('div.small.muted', 'Evidence: ' + cite.join('; ')) : null));
        if (answered === fs.length) findBox.append(h('p.small', h('strong', 'Case closed: '), D.debrief), finishPanel(sub, 'postmortem', right, fs.length, right === fs.length ? 'You found the cause, the failed control and the owner. That is a clean postmortem.' : 'Reopen the files you skipped. The evidence for each finding is in there.'));
      } }, o));
      findBox.append(h('div.panel', h('div.small.muted', 'Finding ' + (fi + 1) + ' of ' + fs.length), h('p.stem', f.ask), h('div.opts', ...opts), fb));
    });
    main.append(h('div.panel.news', h('div.kicker', D.dateline), h('h2', D.headline), h('p', D.lede), say(D.headline + '. ' + D.lede)),
      h('div.pm', h('div.files', h('div.small.muted', 'Evidence locker'), ...files), viewer),
      h('h2', 'Your findings'), findBox);
  }

  /* ---------- 4. Boss fight ---------- */
  function boss(main, sub, D) {
    const rounds = D.rounds || []; let i = 0, hearts = 3, won = 0;
    const doubt = h('div.doubt', h('i')); const heartsEl = h('span.hearts');
    const drawHud = () => { doubt.firstChild.style.width = Math.round(100 - (won / rounds.length) * 100) + '%'; heartsEl.textContent = '♥'.repeat(hearts) + '♡'.repeat(3 - hearts); };
    const initials = (D.name || 'Exec').split(' ').map((x) => x[0]).join('').slice(0, 2);
    const box = h('div');
    main.append(h('div.panel.bossbar', h('div.avatar', initials), h('div', { style: 'flex:1' }, h('strong', D.name), h('div.small.muted', D.title), h('div.small', 'Doubt'), doubt), h('div', h('div.small.muted', 'Your credibility'), heartsEl)),
      h('div.panel.brief', h('div.spread', h('p', D.intro), say(D.intro))), box);
    drawHud();
    function round() {
      box.innerHTML = '';
      if (hearts <= 0 || i >= rounds.length) {
        const win = hearts > 0;
        const traps = R.bank2For ? R.bank2For(sub, 'trap').length : 0;
        box.append(h('div.explain' + (win ? '' : '.bad'), h('strong', win ? 'Approved. ' : 'Overruled. '), win ? D.win : D.lose),
          finishPanel(sub, 'boss', won, rounds.length, win ? 'You held your ground with the right reasons.' : 'You ran out of credibility. Each bad answer above is a trap the exam uses.',
            traps ? h('button.btn', { onclick: () => R.startRetry(sub, Math.min(8, traps), 'trap') }, 'Final blow: ' + Math.min(8, traps) + ' trap questions') : null));
        return;
      }
      const r = rounds[i]; let done = false; const fb = h('div');
      const opts = R.shuffle(r.options.map((o, oi) => ({ o, oi }))).map(({ o }) => { const b = h('button.opt', { onclick: () => {
        if (done) return; done = true; opts.forEach((x) => (x.disabled = true)); b.classList.add(o.good ? 'right' : 'wrong');
        if (o.good) won++; else hearts--; drawHud();
        fb.append(h('div.bubble.exec.enter', h('strong', D.name.split(' ')[0] + ': '), o.reply),
          o.good ? null : h('div.explain.bad', h('strong', 'Better answer: '), (r.options.find((x) => x.good) || {}).text),
          r.framework ? h('p.small.muted', 'Why it works: ' + r.framework) : null,
          h('button.btn.primary', { style: 'margin-top:8px', onclick: () => { i++; round(); } }, hearts > 0 && i + 1 < rounds.length ? 'Next pushback' : 'Verdict'));
      } }, o.text); return b; });
      box.append(h('div.panel.enter', h('div.small.muted', 'Round ' + (i + 1) + ' of ' + rounds.length), h('div.bubble.exec', h('strong', D.name.split(' ')[0] + ': '), r.line), h('div.opts', ...opts), fb));
    }
    round();
  }

  /* ---------- 5. Study buddy ---------- */
  function buddy(main, sub, D) {
    const items = D.items || []; let i = 0, pts = 0; const box = h('div'); const name = D.name || 'Sam';
    main.append(h('div.panel.brief', h('p', D.intro || (name + ' is studying for the same exam and is very sure of the wrong answers. Get the question right, then get ' + name + ' to agree.'))), box);
    function show() {
      box.innerHTML = '';
      if (i >= items.length) { box.append(finishPanel(sub, 'buddy', pts, items.length * 2, pts === items.length * 2 ? name + ' is convinced on every one. If you can teach it, you know it.' : 'Explaining why the bait is wrong is the skill the exam tests. Go again.')); return; }
      const it = items[i]; let stage = 0; const fb = h('div');
      const bubble = h('div.bubble.buddy', h('strong', name + ': '), 'I’d go with "' + it.options[it.buddyPick] + '". ' + it.buddySays);
      const opts = it.options.map((o, oi) => h('button.opt', { onclick: () => {
        if (stage) return; stage = 1; opts.forEach((x) => (x.disabled = true));
        const ok = oi === it.answer; if (ok) pts++;
        opts.forEach((x, xi) => { if (xi === it.answer) x.classList.add('right'); else if (xi === oi) x.classList.add('wrong'); });
        fb.append(h('div.explain' + (ok ? '' : '.bad'), h('strong', ok ? 'Right answer. ' : (oi === it.buddyPick ? name + ' talked you into it. ' : 'Not this one. ')), it.why),
          h('p.small', h('strong', 'Now change ' + name + '’s mind. What do you say?')),
          h('div.opts', ...R.shuffle(it.rebuttals.map((rb) => rb)).map((rb) => { const b = h('button.opt', { onclick: () => {
            if (stage !== 1) return; stage = 2; if (rb.good) pts++; b.classList.add(rb.good ? 'right' : 'wrong');
            b.parentNode.querySelectorAll('button').forEach((x) => (x.disabled = true));
            fb.append(h('div.bubble.buddy.enter', h('strong', name + ': '), rb.reply),
              h('button.btn.primary', { style: 'margin-top:8px', onclick: () => { i++; show(); } }, i + 1 < items.length ? 'Next question' : 'See your score'));
          } }, rb.text); return b; })));
      } }, o));
      box.append(h('div.panel.enter', h('div.small.muted', 'Question ' + (i + 1) + ' of ' + items.length), h('p.stem', it.stem), bubble, h('div.opts', ...opts), fb));
    }
    show();
  }

  const RUN = { officer, redblue, postmortem, boss, buddy };

  /* ---------- pages ---------- */
  R.routes.play = function (main, args) {
    const sub = args[0], k = (args[1] || '').split('?')[0]; const D = R.ARENA[sub];
    if (!D && R.ARENA_INDEX[sub]) {
      const here = location.hash; main.append(h('h1', 'Arena'), h('p.muted', 'Loading the ' + sub + ' scenarios...'));
      R.loadArena(sub).then(() => { if (location.hash === here) { main.replaceChildren(); R.routes.play(main, args); } },
        () => { if (location.hash === here) main.append(h('p', 'Could not load the scenarios. Check your connection and try again.'), h('button.btn', { onclick: () => R.go(here) }, 'Try again')); });
      return;
    }
    if (!D) { main.append(h('h1', 'Arena'), h('p.muted', 'The interactive modes for ' + sub + ' are on the way. The catch-up page and the deep bank already cover it.'), h('div.row', h('a.btn', { href: '#/arena' }, 'All sections'), R.hasCatchup && R.hasCatchup(sub) ? h('a.btn.primary', { href: '#/fix/' + sub }, 'Catch-up ' + sub) : null)); return; }
    if (k && RUN[k] && D[k]) { main.append(header(sub, modeOf(k))); RUN[k](main, sub, D[k]); R.cleanup = () => { if (window.speechSynthesis) window.speechSynthesis.cancel(); }; return; }
    main.append(h('div.spread', h('div', h('a.small', { href: '#/arena' }, 'Arena'), h('h1', sub + ' ' + lessonTitle(sub))), R.chip(+sub[0], 'Domain ' + sub[0])),
      h('p.muted', 'Five ways to use ' + sub + ' the way the job does. Each takes 5 to 10 minutes.'),
      h('div.grid.g2', ...MODES.filter((m) => D[m.k]).map((m) => { const r = rec(sub, m.k);
        return h('div.card.link.mode.enter', { onclick: () => R.go('#/play/' + sub + '/' + m.k) },
          h('div.spread', h('div.row', h('span.modeicon', m.icon), h('strong', m.name)), r ? h('span.chip.good', 'Best ' + r.best + '%') : h('span.chip', 'New')),
          h('p.small', m.blurb));
      })),
      h('div.row', { style: 'margin-top:14px' }, h('a.btn', { href: '#/lesson/' + sub }, 'Lesson ' + sub), R.hasCatchup && R.hasCatchup(sub) ? h('a.btn', { href: '#/fix/' + sub }, 'Catch-up ' + sub) : null));
  };

  R.routes.arena = function (main) {
    const subs = Object.keys(Object.assign({}, R.ARENA_INDEX, R.ARENA)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const played = Object.keys(A()).length;
    main.append(h('h1', 'Arena'),
      h('p.muted', 'Hands-on scenarios for each section. You own AI risk at a company, attack and then defend a system, investigate an incident, defend your call to an executive, and argue a study buddy out of the trap answers. ' + (played ? 'You have played ' + played + ' so far.' : '')),
      subs.length ? h('div.grid.g3', ...subs.map((k) => {
        const done = MODES.filter((m) => rec(k, m.k)).length; const n = (R.ARENA_INDEX[k] || MODES.filter((m) => R.ARENA[k] && R.ARENA[k][m.k]).map((m) => m.k)).length;
        return h('div.card.link', { onclick: () => R.go('#/play/' + k), style: '--acc:var(--d' + k[0] + ')' }, h('div.stripe', { style: 'background:var(--d' + k[0] + ')' }),
          h('div.spread', R.chip(+k[0], k), h('span.small.muted', done + ' / ' + n + ' played')), h('div', { style: 'margin:6px 0' }, lessonTitle(k)), R.meter(R.pct(done, n)));
      })) : h('p', 'No scenarios yet.'));
  };
})();
