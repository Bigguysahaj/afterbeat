# Afterbeat
A browser-based drum practice instrument by Sahaj Singh (@Bigguysahaj). Sahaj conceived the colour-dispersion visual, directed the interaction design, and shaped the session review around how a drummer loses and recovers the pulse. Codex assisted with implementation.

## Run
From this extracted Afterbeat folder, run `python3 -m http.server 8000 --directory dist` and open http://localhost:8000. No packages or build step are required. For microphone use on a phone, serve dist over HTTPS.

## Play
Tap the pigment, press Space, or enable Mic for an acoustic pad. Use headphones with the metronome. Choose quarters, quavers, semiquavers or a manually confirmed single-bar sheet rhythm. Start a session to capture audio and see timing feedback as you play. Finish to review accuracy, time to first fumble, pauses and recovery. The latest recording stays in the browser on that device.

## Test
Run `npm test` (or `node --test`). Needs Node 20+, no packages. `tests/` loads the real `dist/analysis.js` and checks each rule in the review's "How this is measured" text.

## Continue development
dist/index.html contains the interface. studio.js handles sound, input and the pigment renderer. analysis.js calculates session statistics. session.js records audio and builds the review.

The issues directory contains a test-harness prerequisite (00) and five proposed features (01-05), each with acceptance criteria, an automated test plan and evals. They are filed in https://github.com/Bigguysahaj/afterbeat/issues. Suggested order: 00, then 01 and 02, then 04, 03 and 05. The WAV is a standalone listening exercise: compare the bass placement against click two in each example. The second example places the bass one sixteenth late at 60 BPM.
