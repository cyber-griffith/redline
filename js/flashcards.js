/* flashcards.js: spaced repetition with a Leitner box system.
   Every card starts in box 1. "Got it" moves it up one box, "Missed" sends it back to box 1.
   Higher boxes wait longer before the card is due again: 0, 1, 3, 7 and 16 days. */
(function () {
  'use strict';
  const { h } = R;
  const S = R.state;
  const CARDS = window.REDLINE_CARDS;
  const WAIT_DAYS = [0, 0, 1, 3, 7, 16];
  const DAY = 86400000;
  const decks = [...new Set(CARDS.map((c) => c.deck))];
  const st = (id) => S.cards[id] || { box: 1, due: 0 };
  const isDue = (c) => st(c.id).due <= Date.now();

  R.routes.cards = function (main, args) {
    const deck = args[0] ? decodeURIComponent(args[0]) : null;
    if (!deck) {
      main.append(h('h1', 'Flashcards'),
        h('p.muted', 'Spaced repetition for the frameworks the exam leans on. Cards you know come back less often; cards you miss come back tomorrow. Each card names the official source it was checked against.'),
        h('div.grid.g3', ['All decks', ...decks].map((d) => {
          const list = d === 'All decks' ? CARDS : CARDS.filter((c) => c.deck === d);
          const due = list.filter(isDue).length, mastered = list.filter((c) => st(c.id).box >= 4).length;
          return h('div.card.link', { onclick: () => R.go('#/cards/' + encodeURIComponent(d)) }, h('h3', d),
            h('div.small', due + ' due now  |  ' + list.length + ' cards'), h('div.small.muted', mastered + ' in box 4 or 5'), R.meter(R.pct(mastered, list.length)));
        })));
      return;
    }
    const all = deck === 'All decks' ? CARDS : CARDS.filter((c) => c.deck === deck);
    let queue = R.shuffle(all.filter(isDue));
    let cram = false;
    function draw() {
      main.innerHTML = '';
      main.append(h('a.small', { href: '#/cards' }, 'All decks'), h('div.spread', h('h1', deck), h('span.muted.small', queue.length + ' left in this round')));
      const boxes = [1, 2, 3, 4, 5].map((b) => all.filter((c) => st(c.id).box === b).length);
      main.append(h('div.boxes', { style: 'margin-bottom:16px' }, boxes.map((n, i) => h('span', 'Box ' + (i + 1) + ': ' + n))));
      if (!queue.length) {
        document.onkeydown = null; // the last card's keys must not grade it again
        main.append(h('div.panel.stack', h('h3', cram ? 'Round done.' : 'Nothing due right now.'), h('p.muted', 'Come back later, or run a cram round through every card in this deck (does not change the schedule).'),
          h('button.btn.primary', { onclick: () => { cram = true; queue = R.shuffle(all); draw(); } }, 'Cram all ' + all.length + ' cards')));
        return;
      }
      const c = queue[0];
      const card = h('div.flash', h('div.flash-inner', { onclick: () => card.classList.toggle('flipped') },
        h('div.flash-face.flash-front', h('div.tiny.muted', c.deck + '  |  tap to flip'), h('div.q', c.front)),
        h('div.flash-face.flash-back', h('div', c.back), h('div.tiny.muted', { style: 'margin-top:14px' }, c.verified ? 'Checked against: ' : 'Not fully confirmed: ', h('a', { href: c.source, target: '_blank', rel: 'noopener' }, (c.source || '').replace(/^https?:\/\//, '').slice(0, 60))))));
      const grade = (ok) => {
        if (!cram) { const s = st(c.id); const box = ok ? Math.min(5, s.box + 1) : 1; S.cards[c.id] = { box, due: Date.now() + WAIT_DAYS[box] * DAY, at: Date.now() }; R.save(); }
        queue.shift(); if (!ok) queue.push(c); draw();
      };
      main.append(card, h('div.row', { style: 'justify-content:center;margin-top:18px' },
        h('button.btn', { onclick: () => card.classList.toggle('flipped') }, 'Flip'),
        h('button.btn.warn', { onclick: () => grade(false) }, 'Missed it'),
        h('button.btn.primary', { onclick: () => grade(true) }, 'Got it')),
        h('p.tiny.muted', { style: 'text-align:center' }, 'Keys: Space to flip, 1 for missed, 2 for got it.'));
      document.onkeydown = (e) => {
        const tag = (e.target && e.target.tagName) || '';
        if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || /^(INPUT|SELECT|TEXTAREA)$/.test(tag)) return;
        if (e.code === 'Space' && /^(BUTTON|A|SUMMARY)$/.test(tag)) return; // let Space press the focused button
        if (e.code === 'Space') { e.preventDefault(); card.classList.toggle('flipped'); } if (e.key === '1') grade(false); if (e.key === '2') grade(true); };
    }
    draw();
    R.cleanup = () => { document.onkeydown = null; };
  };
})();
