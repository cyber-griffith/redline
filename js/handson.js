/* handson.js: interactive drills. Four kinds:
   order (drag steps into sequence), match (pair each item with its best answer),
   flaw (click the bad lines in a config or prompt), sim (branching decision scenario). */
(function () {
  'use strict';
  const { h } = R;
  const S = R.state;
  const HANDS = window.REDLINE_HANDS;
  const TYPE = { order: 'Put in order', match: 'Match up', flaw: 'Spot the flaw', sim: 'Scenario simulation' };

  R.routes.handson = function (main) {
    let type = 'all';
    function draw() {
      main.innerHTML = '';
      const list = HANDS.filter((x) => type === 'all' || x.type === type);
      main.append(h('h1', 'Hands-on drills'),
        h('p.muted', 'Drag steps into order, match threats to controls, find the bad lines in real-looking configs, and play through incidents where each decision changes what happens next.'),
        h('div.row', { style: 'margin-bottom:16px' }, ['all', 'order', 'match', 'flaw', 'sim'].map((t) => h('button.btn.sm' + (type === t ? '.primary' : ''), { onclick: () => { type = t; draw(); } }, t === 'all' ? 'All (' + HANDS.length + ')' : TYPE[t]))),
        h('div.grid.g3', list.map((x) => {
          const r = S.hands[x.id];
          return h('div.card.link', { onclick: () => R.go('#/drill/' + x.id) }, h('div.stripe', { style: 'background:var(--d' + x.domain + ')' }),
            h('div.spread', R.chip(x.domain, x.sub), h('span.chip', TYPE[x.type])), h('h3', { style: 'margin-top:10px' }, x.title),
            r ? h('div.small', h('span.chip.' + (r.best >= 100 ? 'good' : 'warn'), 'Best ' + r.best + '%')) : h('div.small.muted', 'Not tried'));
        })));
    }
    draw();
  };

  function saveScore(id, pct) { const r = (S.hands[id] = S.hands[id] || { best: 0, tries: 0 }); r.tries++; r.best = Math.max(r.best, pct); R.save(); }

  R.routes.drill = function (main, args) {
    const x = HANDS.find((d) => d.id === args[0]);
    if (!x) return R.go('#/handson');
    const i = HANDS.indexOf(x), next = HANDS[i + 1];
    const head = h('div', h('a.small', { href: '#/handson' }, 'All drills'), h('div.spread', h('h1', x.title), h('div.row', R.chip(x.domain, 'D' + x.domain + ' ' + x.sub), h('span.chip', TYPE[x.type]))));
    const body = h('div.panel.stack');
    const foot = h('div.row', { style: 'margin-top:14px' }, h('button.btn', { onclick: () => { R.routes.drill(clear(), args); } }, 'Reset'), next ? h('button.btn', { onclick: () => R.go('#/drill/' + next.id) }, 'Next drill') : null);
    function clear() { main.innerHTML = ''; return main; }
    main.append(head, body, foot);
    ({ order: drawOrder, match: drawMatch, flaw: drawFlaw, sim: drawSim })[x.type](x, body);
  };

  /* ----- order: drag and drop on desktop, arrow buttons on a phone ----- */
  function drawOrder(x, box) {
    let cur = R.shuffle(x.items.map((t, i) => i));
    if (cur.every((v, i) => v === i)) cur.reverse();
    let checked = false, dragFrom = null;
    const ol = h('ol.order-list');
    function paint() {
      ol.innerHTML = '';
      cur.forEach((orig, pos) => {
        const li = h('li' + (checked ? (orig === pos ? '.right' : '.wrong') : ''), { draggable: !checked },
          h('span.num', pos + 1), h('span.grow', x.items[orig]),
          checked ? (orig === pos ? h('span.chip.good', 'OK') : h('span.chip.bad', 'Step ' + (orig + 1))) :
            h('span.row', h('button.btn.sm', { 'aria-label': 'Move up', onclick: () => move(pos, pos - 1) }, 'Up'), h('button.btn.sm', { 'aria-label': 'Move down', onclick: () => move(pos, pos + 1) }, 'Down')));
        li.addEventListener('dragstart', (e) => { dragFrom = pos; li.classList.add('drag'); try { e.dataTransfer.setData('text/plain', String(pos)); } catch (err) {} });
        li.addEventListener('dragend', () => li.classList.remove('drag'));
        li.addEventListener('dragover', (e) => { e.preventDefault(); li.classList.add('over'); });
        li.addEventListener('dragleave', () => li.classList.remove('over'));
        li.addEventListener('drop', (e) => { e.preventDefault(); if (dragFrom !== null) move(dragFrom, pos); dragFrom = null; });
        ol.append(li);
      });
    }
    function move(a, b) { if (checked || b < 0 || b >= cur.length || a === b) return; const [v] = cur.splice(a, 1); cur.splice(b, 0, v); paint(); }
    const result = h('div');
    box.append(h('p', x.prompt), ol, h('button.btn.primary', { onclick: (e) => {
      checked = true; e.target.disabled = true; paint();
      const n = cur.filter((v, i) => v === i).length, pct = R.pct(n, cur.length); saveScore(x.id, pct);
      result.append(h('div.explain' + (pct === 100 ? '' : '.bad'), h('strong', n + ' of ' + cur.length + ' in the right place. '), x.explain),
        pct < 100 ? h('div', { style: 'margin-top:10px' }, h('strong', 'Correct order: '), h('ol', x.items.map((t) => h('li', t)))) : null);
    } }, 'Check order'), result);
    paint();
  }

  /* ----- match: a dropdown per row works the same with a mouse or a thumb ----- */
  function drawMatch(x, box) {
    const rights = R.shuffle(x.pairs.map((p) => p.right));
    const picks = {};
    const rows = x.pairs.map((p, i) => {
      const sel = h('select', { onchange: (e) => (picks[i] = e.target.value) }, h('option', { value: '' }, 'Choose...'), rights.map((r) => h('option', { value: r }, r)));
      return { row: h('div.match-row', h('div', p.left), sel), sel };
    });
    const result = h('div');
    box.append(h('p', x.prompt), ...rows.map((r) => r.row), h('button.btn.primary', { onclick: (e) => {
      let n = 0;
      rows.forEach((r, i) => { const ok = picks[i] === x.pairs[i].right; if (ok) n++; r.row.classList.add(ok ? 'right' : 'wrong'); r.sel.disabled = true;
        if (!ok) r.row.append(h('div.small', { style: 'grid-column:1/-1;color:var(--green)' }, 'Best match: ' + x.pairs[i].right)); });
      e.target.disabled = true; const pct = R.pct(n, rows.length); saveScore(x.id, pct);
      result.append(h('div.explain' + (pct === 100 ? '' : '.bad'), h('strong', n + ' of ' + rows.length + ' matched. '), x.explain));
    } }, 'Check matches'), result);
  }

  /* ----- flaw: click lines to flag them, then check ----- */
  function drawFlaw(x, box) {
    const flagged = new Set();
    let checked = false;
    const code = h('div.code');
    function paint() {
      code.innerHTML = '';
      x.lines.forEach((line, i) => {
        const isFlaw = x.flaws.includes(i);
        let cls = '';
        if (!checked && flagged.has(i)) cls = '.flagged';
        if (checked) cls = isFlaw ? (flagged.has(i) ? '.hit' : '.miss') : flagged.has(i) ? '.fp' : '';
        code.append(h('div.ln' + cls, { onclick: () => { if (checked) return; flagged.has(i) ? flagged.delete(i) : flagged.add(i); paint(); } }, h('span.no', i + 1), line || ' '));
        if (checked && isFlaw && x.notes[String(i)]) code.append(h('div.note', (flagged.has(i) ? 'Found: ' : 'Missed: ') + x.notes[String(i)]));
      });
    }
    const result = h('div');
    box.append(h('p', x.prompt), h('p.small.muted', 'Click or tap each line you think is a problem. ' + x.flaws.length + ' line' + (x.flaws.length > 1 ? 's are' : ' is') + ' flawed.'), code,
      h('button.btn.primary', { onclick: (e) => {
        checked = true; e.target.disabled = true; paint();
        const hits = x.flaws.filter((i) => flagged.has(i)).length, fps = [...flagged].filter((i) => !x.flaws.includes(i)).length;
        const pct = Math.max(0, R.pct(hits - fps * 0.5, x.flaws.length)); saveScore(x.id, pct);
        result.append(h('div.explain' + (pct === 100 ? '' : '.bad'), h('strong', 'Found ' + hits + ' of ' + x.flaws.length + (fps ? ', with ' + fps + ' false alarm' + (fps > 1 ? 's' : '') : '') + '. '), x.explain));
      } }, 'Check my flags'), result);
    paint();
  }

  /* ----- sim: walk the decision tree, score each choice ----- */
  function drawSim(x, box) {
    let node = x.start, score = 0, max = 0;
    const log = [];
    function paint() {
      box.innerHTML = '';
      box.append(h('p', x.intro), h('div.scorebar', 'Score: ' + score + ' / ' + max));
      log.forEach((l) => box.append(h('div.explain' + (l.score >= 10 ? '' : '.bad'), h('div.small.muted', l.q), h('strong', l.label), h('div.small', (l.score >= 10 ? 'Best move. ' : l.score >= 5 ? 'Partly right. ' : 'Poor move. ') + l.feedback))));
      const n = x.nodes[node];
      if (!n) return;
      if (n.end || !n.choices) {
        const pct = R.pct(score, max); saveScore(x.id, pct);
        box.append(h('div.panel', h('h3', 'Debrief: ' + pct + '%'), h('p', n.text)));
        return;
      }
      box.append(h('div.panel', h('h3', 'Decision ' + (log.length + 1)), h('p', n.text),
        R.shuffle(n.choices).map((c) => h('button.btn.sim-choice', { onclick: () => {
          score += c.score; max += Math.max(...n.choices.map((z) => z.score));
          log.push({ q: n.text, label: c.label, score: c.score, feedback: c.feedback }); node = c.next; paint();
        } }, c.label))));
    }
    paint();
  }
})();
