/* lessons.js: narrated slide lessons that play like a video.
   The browser's built-in speech engine (Web Speech API) reads each slide, one sentence at a time,
   so captions stay in sync and pause or resume never loses your place. When a slide's narration ends,
   the next slide starts by itself. A knowledge check pops up after each segment. */
(function () {
  'use strict';
  const { h } = R;
  const S = R.state;
  const LESSONS = window.REDLINE_LESSONS;
  const synth = window.speechSynthesis;
  const okVoice = (v) => v && typeof v === 'object' && typeof v.rate === 'number' && v.rate > 0;
  const settings = (S.settings.voice = okVoice(S.settings.voice) ? S.settings.voice : { name: '', rate: 1.05, pitch: 1, captions: true });

  // Long sentences are cut at the comma or semicolon nearest the middle. Shorter pieces keep captions readable on a phone
  // and stay under the roughly 15 second limit where Chrome silently stops some voices.
  const MAX_WORDS = 26;
  function chunk(t) {
    const words = t.split(/\s+/);
    if (words.length <= MAX_WORDS) return [t];
    const mid = t.length / 2;
    let best = -1;
    t.replace(/[,;:]\s/g, (m, i) => { if (best < 0 || Math.abs(i - mid) < Math.abs(best - mid)) best = i; return m; });
    if (best < 0) return [t];
    const a = t.slice(0, best + 1).trim(), b = t.slice(best + 1).trim();
    if (!a || !b) return [t];
    return chunk(a).concat(chunk(b));
  }
  const splitSentences = (t) => (t.match(/[^.!?]+[.!?]+["']?\s*|[^.!?]+$/g) || [t]).map((s) => s.trim()).filter(Boolean).reduce((a, s) => a.concat(chunk(s)), []);

  R.routes.lessons = function (main) {
    const done = S.lessons;
    const total = LESSONS.length, finished = LESSONS.filter((l) => done[l.id]).length;
    const mins = LESSONS.reduce((a, l) => a + (l.minutes || 0), 0);
    main.append(h('h1', 'Narrated lessons'),
      h('p.muted', total + ' lessons, one per official subsection, about ' + Math.round(mins / 60 * 10) / 10 + ' hours of narration. Slides advance on their own while the voice reads, with captions and a knowledge check after each segment. You have finished ' + finished + '.'),
      ...R.Q.domains.map((d) => h('div', { style: 'margin:22px 0' },
        h('h2', R.chip(d.n, 'Domain ' + d.n), ' ', d.name),
        h('div.grid.g2.lesson-list', LESSONS.filter((l) => l.domain === d.n).map((l) =>
          h('div.card.link', { onclick: () => R.go('#/lesson/' + l.id) }, h('div.stripe', { style: 'background:var(--d' + d.n + ')' }),
            h('span.done-dot' + (done[l.id] ? '.on' : '')),
            h('div', h('strong', l.id + '  ' + l.title), h('div.small.muted', l.summary), h('div.tiny.muted', (l.minutes || '?') + ' min  |  ' + l.segments.reduce((a, s) => a + s.slides.length, 0) + ' slides  |  ' + l.segments.length + ' checks'))))))));
  };

  R.routes.lesson = function (main, args) {
    const L = LESSONS.find((l) => l.id === args[0]);
    if (!L) return R.go('#/lessons');
    // Flatten into a timeline: slides, with a check after each segment.
    const items = [];
    L.segments.forEach((seg, si) => { seg.slides.forEach((s) => items.push({ kind: 'slide', s, si })); if (seg.check) items.push({ kind: 'check', c: seg.check, si }); });
    const slideCount = items.filter((x) => x.kind === 'slide').length;
    let idx = 0, sent = 0, playing = false, utter = null, timer = null, token = 0;

    const stage = h('div.stage');
    const caption = h('div.caption');
    const bar = h('span');
    const progress = h('div.progress', { title: 'Jump', onclick: (e) => { const r = progress.getBoundingClientRect(); jump(Math.floor(((e.clientX - r.left) / r.width) * items.length)); } }, bar);
    const playBtn = h('button.btn.primary', { onclick: () => (playing ? pause() : play()) }, 'Play');
    const counter = h('span.small.muted');
    const voiceSel = h('select', { title: 'Voice', 'aria-label': 'Narration voice', onchange: (e) => { settings.name = e.target.value; settings.picked = true; R.save(); restartSentence(); } });
    const rateSel = h('select', { title: 'Speed', onchange: (e) => { settings.rate = +e.target.value; R.save(); restartSentence(); } },
      [0.8, 0.9, 1, 1.05, 1.15, 1.25, 1.4, 1.6, 1.8].map((r) => h('option', { value: r, selected: r === settings.rate }, r + 'x')));
    const capBox = h('input', { type: 'checkbox', checked: settings.captions, onchange: (e) => { settings.captions = e.target.checked; R.save(); caption.style.display = settings.captions ? '' : 'none'; } });
    caption.style.display = settings.captions ? '' : 'none';

    // Fill the voice picker. The browser hands over its voice list late (Chrome and Edge after the page
    // loads, Safari sometimes only after a short wait), so this runs now, on the voiceschanged event,
    // on a short retry timer, and again whenever you open the picker.
    const NICE = /natural|neural|online|google|premium|enhanced/i;
    function fillVoices() {
      if (!synth) return 0;
      const all = synth.getVoices();
      const vs = all.slice().sort((a, b) => (b.lang.startsWith('en') - a.lang.startsWith('en')) || (NICE.test(b.name) - NICE.test(a.name)) || a.name.localeCompare(b.name));
      // With no choice made yet, start on the most natural English voice this device has.
      if (!settings.picked && !settings.name && vs.length) {
        const best = vs.find((v) => v.lang.startsWith('en') && /natural|neural/i.test(v.name)) || vs.find((v) => v.lang.startsWith('en') && NICE.test(v.name));
        if (best) settings.name = best.name;
      }
      const had = voiceSel.value;
      voiceSel.replaceChildren(h('option', { value: '' }, 'Default voice'), ...vs.map((v) => h('option', { value: v.name }, v.name + ' (' + v.lang + ')')));
      voiceSel.value = vs.some((v) => v.name === settings.name) ? settings.name : '';
      if (voiceSel.value !== had && playing) restartSentence();
      return vs.length;
    }
    let voiceTries = 0, voiceTimer = null;
    const onVoices = () => fillVoices();
    if (synth) {
      if (synth.addEventListener) synth.addEventListener('voiceschanged', onVoices); else synth.onvoiceschanged = onVoices;
      (function retry() { if (fillVoices() || ++voiceTries > 20) return; voiceTimer = setTimeout(retry, 250); })();
      voiceSel.addEventListener('focus', onVoices);
      voiceSel.addEventListener('mousedown', () => { if (voiceSel.options.length < 2) fillVoices(); });
    }

    function slideView(s) {
      const kicker = h('div.kicker', 'Lesson ' + L.id + '  |  ' + L.title);
      let body;
      if (s.layout === 'big') body = [h('div.big', s.big), s.sub ? h('div.sub', s.sub) : null];
      else if (s.layout === 'compare') body = h('div.cmp', [s.left, s.right].map((c) => h('div', h('h4', c.label), h('ul', c.items.map((t, i) => h('li', { style: 'animation-delay:' + (0.3 + i * 0.25) + 's' }, t))))));
      else if (s.layout === 'flow') body = h('div.flow', s.steps.map((t, i) => h('div.step', { style: 'animation-delay:' + i * 0.35 + 's' }, h('b', 'STEP ' + (i + 1)), t)));
      else if (s.layout === 'example') body = [h('div.example', s.scenario), s.takeaway ? h('div.takeaway', s.takeaway) : null];
      else body = h('ul', (s.bullets || []).map((t, i) => h('li', { style: 'animation-delay:' + (0.2 + i * 0.45) + 's' }, t)));
      return h('div.slide', kicker, h('h2', s.title), body);
    }

    function checkView(c) {
      const perm = R.shuffle([0, 1, 2, 3]);
      const box = h('div.check-overlay');
      function drawCheck(pick) {
        box.innerHTML = '';
        box.append(h('div.kicker', { style: 'color:var(--amber)' }, 'Knowledge check'), h('div.stem', c.stem),
          h('div.opts', perm.map((o, i) => h('button.opt' + (pick != null ? (o === c.answer ? '.right' : o === pick ? '.wrong' : '') : ''), { disabled: pick != null, onclick: () => { drawCheck(o); } }, h('span.key', 'ABCD'[i]), h('span', c.options[o])))),
          pick != null ? h('div.explain' + (pick === c.answer ? '' : '.bad'), h('strong', pick === c.answer ? 'Correct. ' : 'Not quite. '), c.why) : null,
          pick != null ? h('button.btn.primary', { style: 'margin-top:12px', onclick: () => { idx++; sent = 0; render(); if (idx < items.length) play(); } }, idx + 1 < items.length ? 'Continue lesson' : 'Finish') : null);
        if (pick != null) speak(pick === c.answer ? 'Correct. ' + c.why : 'Not quite. ' + c.why, () => {});
      }
      drawCheck(null);
      return box;
    }

    function render() {
      stage.innerHTML = '';
      if (idx >= items.length) { finish(); return; }
      const it = items[idx];
      stage.append(it.kind === 'slide' ? slideView(it.s) : checkView(it.c), caption);
      bar.style.width = R.pct(idx, items.length) + '%';
      const slideNo = items.slice(0, idx + 1).filter((x) => x.kind === 'slide').length;
      counter.textContent = it.kind === 'slide' ? 'Slide ' + slideNo + ' of ' + slideCount : 'Knowledge check';
      caption.textContent = '';
    }

    function speak(text, onend) {
      const my = ++token;
      const readMs = Math.max(2500, text.split(' ').length * 380 / settings.rate);
      if (!synth) { // No speech engine: show the caption and advance on a reading timer.
        caption.textContent = text; timer = setTimeout(() => my === token && onend(), readMs); return;
      }
      synth.cancel();
      if (synth.paused) synth.resume(); // Chrome can be left stuck in a paused state, which silently swallows new speech.
      utter = new SpeechSynthesisUtterance(text); // kept in a variable so Chrome does not garbage-collect it and drop onend
      const v = synth.getVoices().find((x) => x.name === settings.name); if (v) utter.voice = v;
      utter.rate = settings.rate; utter.pitch = settings.pitch;
      let started = false, ended = false, keep = null, watch = null;
      const done = () => { clearInterval(keep); clearTimeout(watch); };
      const finish = () => { if (ended) return; ended = true; done(); if (my === token) onend(); };
      utter.onstart = () => { started = true; };
      utter.onend = finish;
      utter.onerror = (e) => {
        if (ended) return;
        ended = true; done();
        if (e.error === 'interrupted' || e.error === 'canceled') return;
        // Any other error (for example not-allowed or synthesis-failed): keep the caption up for a reading pause, then move on.
        if (my === token) timer = setTimeout(() => my === token && onend(), readMs);
      };
      // Chrome on a desktop stops its online "Google" voices after about 15 seconds without firing onend.
      // A pause and resume every 10 seconds keeps them talking. Not done on Android, where pause does not resume.
      if (/^Google/.test((utter.voice && utter.voice.name) || '') && !/Android/i.test(navigator.userAgent)) {
        keep = setInterval(() => { if (my !== token || ended) return done(); if (synth.speaking && !synth.paused) { synth.pause(); synth.resume(); } }, 10000);
      }
      // If speech never starts (no voices installed, or the browser blocked it), fall back to the reading timer so the lesson keeps moving.
      watch = setTimeout(() => {
        if (started || ended || my !== token) return;
        ended = true; synth.cancel();
        timer = setTimeout(() => my === token && onend(), Math.max(500, readMs - 6000));
      }, 6000);
      synth.speak(utter);
    }

    // Play the current slide sentence by sentence, then move on.
    function playSentence() {
      const it = items[idx];
      if (!it || it.kind !== 'slide') { playing = false; playBtn.textContent = 'Play'; return; }
      const parts = splitSentences(it.s.narration);
      if (sent >= parts.length) { timer = setTimeout(() => { idx++; sent = 0; render(); if (idx < items.length && items[idx].kind === 'slide') playSentence(); else pauseUI(); }, 700); return; }
      caption.textContent = parts[sent];
      speak(parts[sent], () => { sent++; if (playing) playSentence(); });
    }
    function pauseUI() { playing = false; playBtn.textContent = 'Play'; }
    function play() { if (idx >= items.length) { idx = 0; sent = 0; render(); } if (items[idx].kind !== 'slide') return; playing = true; playBtn.textContent = 'Pause'; playSentence(); }
    function pause() { token++; clearTimeout(timer); if (synth) synth.cancel(); pauseUI(); }
    function restartSentence() { if (playing) { pause(); play(); } }
    function jump(n) { pause(); idx = Math.max(0, Math.min(items.length - 1, n)); sent = 0; render(); }
    function finish() {
      pause(); S.lessons[L.id] = Date.now(); R.save();
      bar.style.width = '100%';
      const i = LESSONS.indexOf(L), next = LESSONS[i + 1];
      stage.append(h('div.slide', h('div.kicker', 'Lesson complete'), h('h2', L.id + ' ' + L.title),
        h('div.row', h('button.btn', { onclick: () => jump(0) }, 'Watch again'),
          h('button.btn', { onclick: () => R.runPractice('Subsection ' + L.id, R.Q.questions.filter((q) => q.sub === L.id).map((q) => q.id)) }, 'Drill ' + L.id + ' questions'),
          R.hasArena && R.hasArena(L.id) ? h('button.btn', { onclick: () => R.go('#/play/' + L.id) }, 'Play the ' + L.id + ' scenarios') : null,
          next ? h('button.btn.primary', { onclick: () => R.go('#/lesson/' + next.id) }, 'Next: ' + next.id) : null)));
    }

    main.append(h('div.spread', h('div', h('a.small', { href: '#/lessons' }, 'All lessons'), h('h1', L.id + '  ' + L.title)), R.chip(L.domain, 'Domain ' + L.domain)),
      h('div.player', stage, h('div.controls',
        h('button.btn', { title: 'Previous', onclick: () => jump(idx - 1) }, 'Prev'), playBtn, h('button.btn', { title: 'Next', onclick: () => jump(idx + 1) }, 'Next'),
        progress, counter)),
      h('div.panel.row', { style: 'margin-top:12px' }, h('span.small', 'Voice'), voiceSel, h('span.small', 'Speed'), rateSel, h('label.inline.small', capBox, 'Captions'),
        h('span.tiny.muted', synth ? 'Voices come from your device. Microsoft Edge offers the most natural ones (look for "Natural" or "Online" in the name); Chrome has "Google" voices.' : 'This browser has no speech engine, so slides advance on a reading timer with captions.')),
      h('details.panel', { style: 'margin-top:12px' }, h('summary', 'Read the full transcript'),
        L.segments.map((seg, i) => h('div', h('h3', 'Segment ' + (i + 1)), seg.slides.map((s) => h('p', h('strong', s.title + '. '), s.narration))))));
    render();
    document.onkeydown = (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (e.ctrlKey || e.metaKey || e.altKey || /^(SELECT|INPUT|TEXTAREA)$/.test(tag)) return;
      if (e.code === 'Space' && /^(BUTTON|A|SUMMARY)$/.test(tag)) return; // let Space press the focused control
      if (e.code === 'Space') { e.preventDefault(); playing ? pause() : play(); } if (e.key === 'ArrowRight') jump(idx + 1); if (e.key === 'ArrowLeft') jump(idx - 1); };
    R.cleanup = () => { pause(); document.onkeydown = null; clearTimeout(voiceTimer); if (synth && synth.removeEventListener) synth.removeEventListener('voiceschanged', onVoices); };
  };
})();
