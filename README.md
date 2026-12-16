# Redline: ISC2 AI Security pilot drills

A study site for the ISC2 AI Security Certification pilot exam (Jan 14, 2027). Plain HTML, CSS and JavaScript: no build step, no server code, no accounts, no API keys. It runs on GitHub Pages, or straight from your disk by double-clicking `index.html`.

## What's inside

| Section | What it does |
| --- | --- |
| Baseline and My path | A short diagnostic (18 or 30 questions, a few per domain, no feedback until the end) that scores each domain, then builds an ordered study pathway: weakest domains first by exam weight, strong domains on light review. The plan updates from every answer and ticks steps off as you work. |
| Lessons | 41 narrated slide lessons, one per official subsection (about 4 hours). Slides advance on their own while your browser's voice reads them, with captions, a voice picker, speed control and a knowledge check after each segment. |
| Practice | 332 original hard questions in the ISC2 "best / first / most" style, weighted to the outline. Domain quizzes, subsection drills, a mixed set, and an explanation for every option once you answer. |
| Hands-on | 42 drills: drag steps into order, match threats to controls, click the bad lines in configs and prompts, and branching incident simulations. |
| Injection lab | Three prompt injection scenarios with defenses you toggle on and off. Simulated by default; live against a local model if Ollama runs on your laptop. |
| Flashcards | 129 cards (NIST AI RMF, ISO/IEC 42001, EU AI Act, MITRE ATLAS, OWASP LLM Top 10 2025), each checked against an official source, with Leitner spaced repetition. |
| Mock exams | Two separate 160-question, 3-hour exams with no shared questions, weighted 16 / 27 / 30 / 29 / 31 / 27 like the real outline. |
| Weak spots | Accuracy by domain and subsection, plus a 20-question set built from your weakest areas. |
| Catch-up | When a subsection drill goes badly (under 70 percent), the results page and your pathway offer a catch-up for that section: the questions you missed, memory hooks, look-alike pairs, the traps the exam sets, a hands-on sorting exercise, then a fresh retry set. |
| Lesson extras | Inside every narrated lesson: a real-world story with an on-the-job angle, flow diagrams, memory hooks, a "write this down" line, a hands-on sort, an explain-it-back prompt, look-alike pairs, a worked exam question, a short "your call" scenario, a warm-up of questions you missed before, recall from earlier sections, and a one-screen cheat sheet (#/cheats). |
| Arena | Five interactive modes per section: you own AI risk at a company (approve, block or add controls and see what happens), red vs blue (break a system, then guard it), an incident postmortem with emails and logs, a boss fight against a skeptical executive, and a study buddy you argue out of trap answers. |
| Deep bank | A second question bank kept apart from the 332: knowledge checks, exam-tip questions and trap questions per subsection. Its answers don't change your main accuracy stats. |
| Cloud sync (optional) | Sign in with Google on your phone and your computer and the same progress, baseline and pathway show on both. Uses your own free Firebase project; without it, everything still saves in the browser. |

Progress saves in your browser (localStorage). Phone and laptop keep separate progress; use the Progress page to export and import it.

## Put it on GitHub Pages (no command line)

1. On your laptop, unzip `isc2-practice-site.zip`. You get a folder with `index.html`, `README.md` and the folders `css`, `js` and `data`.
2. Go to github.com, sign in, click the **+** at the top right, then **New repository**. Name it something like `ai-security-prep`, choose **Public** (free Pages needs public), and click **Create repository**.
3. On the new repo page, click **uploading an existing file** (or **Add file > Upload files**).
4. Open the unzipped folder, select everything inside it (not the folder itself), and drag it onto the upload box. Chrome and Edge keep the `css`, `js` and `data` folders intact. Wait until all files are listed, then click **Commit changes**.
5. Check the repo shows `index.html` at the top level next to the `css`, `js` and `data` folders. If the files landed inside an extra folder, delete and re-upload the contents only.
6. Go to **Settings > Pages**. Under **Build and deployment**, set Source to **Deploy from a branch**, Branch to **main**, folder **/ (root)**, then **Save**.
7. After a minute or two, the Pages screen shows your link: `https://YOUR-USERNAME.github.io/ai-security-prep/`. Open it on your laptop and your phone.

To update later: **Add file > Upload files** again and drop the changed files; GitHub replaces them.

## How the code is put together

```
index.html          The page shell: top navigation and a <main> area. Loads the data files, then the app files.
css/style.css       All styling: dark theme, domain colors, slide animations, the player bar, cards.
data/*.js           The content, as JavaScript objects: questions.js (332 questions and the two fixed mock lists),
                    lessons.js (41 lessons), handson.js (42 drills), flashcards.js (129 cards).
                    bank2.js (the deep bank) and catchup.js (catch-up modules) are generated from one source file
                    per section that is kept outside the site. arena.js is a small index of the scenarios; each
                    section's scenarios live in data/arena/<section>.js and load only when that section is opened.
js/core.js          Shared helpers: h() builds HTML elements, saved progress in localStorage, accuracy stats,
                    the weak-spot picker, and a tiny router that reads the part after # in the address.
js/quiz.js          Practice sessions with instant feedback, review missed, the weak-spot page, and the mock exams
                    (timer, flag for review, question grid, results by domain).
js/lessons.js       The lesson player. Splits narration into sentences and speaks each with the Web Speech API,
                    showing it as a caption. When a slide's last sentence ends, the next slide starts.
js/handson.js       The four drill types: order, match, flaw and sim.
js/flashcards.js    Leitner boxes: right answers move a card up a box, misses send it back to box 1.
js/sandbox.js       The injection lab: a pattern-based simulator plus the optional Ollama live mode.
js/path.js          The baseline exam, its results page and the study pathway built from them.
js/catchup.js       The catch-up page for a section (#/fix/2.2), the deep bank page (#/deep) and the retry sets.
js/lessonplus.js    The lesson extras: hands-on sorts, explain-it-back, worked examples, scenarios, spaced review, recall and cheat sheets.
                    Each lesson's extras live in data/plus/<section>.js (index in data/plus.js) and load when that lesson opens.
js/arena.js         The Arena hub (#/arena) and the five scenario modes for each section (#/play/2.2/officer and so on).
js/sync.js          Optional Firebase sync: Google sign-in, merging phone and computer progress, the Progress panel.
js/app.js           The home dashboard and progress page, then starts the router.
```

Why `.js` data files and not `.json`: browsers block `fetch()` of local files, so plain `<script>` tags let the site work from your disk as well as from GitHub Pages.

Each page is a function in `R.routes`. For example `#/practice` runs `R.routes.practice`, and `#/lesson/3.4` runs `R.routes.lesson` with `3.4` as its argument. Options are shuffled every time a question appears, which is why explanations never say "option B".

## Sync between your phone and computer (optional, Firebase)

Progress always saves in the browser. To share it across devices, connect your own Firebase project once:

1. In the Firebase console, create a project (Google Analytics can stay off).
2. Add a **Web app** (the `</>` icon on the project overview). Skip Firebase Hosting. Keep the `firebaseConfig` block it shows.
3. **Authentication > Sign-in method**: turn on **Google**.
4. **Authentication > Settings > Authorized domains**: add `cyber-griffith.github.io` (or your own Pages domain).
5. **Firestore Database > Create database**, production mode, any nearby location.
6. **Firestore > Rules**: paste the rules below and **Publish**.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Each person can only read and write their own progress document.
    match /redline/{uid} {
      allow get, delete: if request.auth != null && request.auth.uid == uid;
      allow create, update: if request.auth != null && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['state', 'updated', 'v'])
        && request.resource.data.state is string
        && request.resource.data.state.size() < 900000;
    }
  }
}
```

Then on the site, open **Progress**, paste the `firebaseConfig` block into **Sync across devices**, press **Save and connect**, and **Sign in with Google**. Press **Copy setup link for another device** and open that link on your other device, then sign in there with the same Google account.

How it works:
- The config is kept in each browser only. It is not added to the site code or the repo.
- The first sign-in on a device uploads what that device already has. Anything already in the cloud is merged in, so nothing is lost: answers keep the copy with more attempts, finished lessons, drills, mock results and baseline results from both devices are kept, and the newest baseline drives the pathway.
- After that, each save syncs a few seconds later, and coming back to the tab pulls the other device's progress.
- A mock or baseline that is still in progress stays on the device you started it on.
- Voice and other settings stay per device.

## Better narration voices

The voices come from your device, not the site. Microsoft Edge on Windows has the most natural ones (names with "Natural" or "Online"). Chrome offers "Google US English" and others. On iPhone, Settings > Accessibility > Spoken Content > Voices lets you download Enhanced or Premium voices, which then show up in the voice picker. Speed goes from 0.8x to 1.8x.

## Live mode with Ollama (optional, laptop only)

Simulated mode needs nothing and works on your phone. Live mode sends the lab scenarios to a real model running on your own laptop, so nothing leaves the machine.

1. Install Ollama from ollama.com and open it.
2. Open a terminal (PowerShell on Windows, Terminal on Mac) and run `ollama pull llama3.2`. That's a small Llama model, about 2 GB, and small models fall for injections more often, which suits practice.
3. Allow your Pages site to talk to Ollama. Browsers block a web page from calling a local server unless the server lists that site.
   - **Windows:** Start menu, search "environment variables", open **Edit environment variables for your account**, click **New**, name `OLLAMA_ORIGINS`, value `https://YOUR-USERNAME.github.io`. Then quit Ollama from the system tray and open it again.
   - **Mac:** run `launchctl setenv OLLAMA_ORIGINS "https://YOUR-USERNAME.github.io"` in Terminal, then quit and reopen the Ollama app.
4. Reload the Injection lab page. If Ollama is found, a **Switch to live mode** button and a model picker appear.

Browser notes: Chrome, Edge and Firefox allow an https page to call `http://localhost`. Recent Chrome and Edge versions may ask for permission to reach devices on your local network: click **Allow**. Safari may block the call as mixed content, so use Chrome, Edge or Firefox for live mode. If live mode errors, open `http://localhost:11434` in a tab: it should say "Ollama is running".

## Notes on the content

- All questions, lessons and drills are original and written to be harder than recall quizzes. They are not real exam items. Not affiliated with or endorsed by ISC2.
- No question is marked medium confidence. Two flashcards are marked "not fully confirmed": ISO-24 (ISO 42001 does not equal EU AI Act compliance, which is reasoning, not a quote) and ATL-12 (where model extraction sits in ATLAS after the 2026.11 release, which is a reading of the technique text).
- MITRE ATLAS cards follow the 2026.11 data release, which renamed AI Attack Staging to AI Attack Adaptation, renamed AML.T0010 and AML.T0018, and moved membership inference and inversion to AML.T0137.
- Dec 14 review: independent reviewers checked every question, lesson, drill, flashcard and the code. No keyed answers were found wrong. Review findings and upgrade logs are kept with the source content, not in this site.
- The OWASP deck teaches the 2025 numbering. OWASP's site also shows a 2026 list with a different order; card OWA-25 mentions it. No question depends on a list number.
- EU AI Act dates follow Regulation (EU) 2026/1744 (Digital Omnibus on AI): high-risk obligations from 2 Dec 2027 (Annex III) and 2 Aug 2028 (Annex I).
