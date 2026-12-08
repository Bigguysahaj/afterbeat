# Hear the difference before playing it

## Context
Before asking a drummer to play against a displaced bass (see 03), check they can hear it. `Afterbeat-listening-pair.wav` in the repo root is a hand-made version of the exercise: a four-click count-in, then two one-bar examples at 60 BPM, where bass lands on beat two in one and one sixteenth (250 ms) late in the other. This issue brings that exercise into the app as an interactive listening test.

(WAV facts for fixtures: 16 kHz, mono, 16-bit, 11.0 s; count-in clicks near 0.35, 1.35, 2.35, 3.35 s; the late example's bass onset about 250 ms after its click two, near 7.35 s → 7.60 s.)

## Goal
A short listening test that tells the drummer whether they can detect a late bass note, trains them with feedback, and records the result **separately** from drumming accuracy.

## Proposed behaviour
1. **Count-in:** four clicks.
2. **Trial:** two one-bar examples in random order, identical click, identical bass pitch/loudness/duration. In one the bass lands on beat two exactly; in the other it lands later by the current offset (default one sixteenth = `15000 / bpm` ms). The two examples must be indistinguishable apart from that onset (same total length, same envelope, same loudness).
3. **Question:** "Which was late?" with big A and B buttons (and keys A/B). No feedback until answered.
4. **Reveal:** show the answer; then **replay the pair with the count highlighted** so the drummer can see beat two and hear where the bass falls.
5. **Contrast:** next, an early-versus-late contrast (bass one sixteenth early on beat two vs one sixteenth late), clearly labelled, played with count highlighted.
6. **Reduce the offset:** after correct answers, step the offset down (e.g. 250 → 160 → 100 → 60 → 40 → 25 ms); after a miss, step back up. Run 10 trials; report the smallest offset heard correctly twice in a row, and the percentage correct at each level.
7. **Separate from drumming:** results are stored under their own key (`localStorage` `afterbeat.listening`), never in `latestTake`, `newSessionStats()` or the review's timing metrics. The listening screen has no mic and no strokes.

## Design notes
- Add a pure `buildExample({bpm, offsetMs, bassBeat:2})` that returns the event list `{t, voice, gain, dur}`. A/B equality: the two examples' event lists differ only in the bass event's `t`. Everything else is deep-equal.
- Randomisation: `shuffle(rand)` uses an injected RNG (default `Math.random`) and balances late-first/late-second across the 10 trials (5/5), shuffled, so position bias can't be learned.
- Scheduling on `audio.currentTime` (not `setTimeout`) so timing is exact; render with `OfflineAudioContext` in tests.
- Uses `sound()`/`note()` for voices; add a 'Bass' voice (shared with 03).
- Accessible: highlighted count is text ("Beat 2") not colour alone; works without a mic or permissions.

## Acceptance criteria
- [ ] The two examples' non-bass events are identical; the bass event differs by exactly the offset.
- [ ] Rendered audio (offline) of the two examples has equal duration and equal RMS within 0.1 dB over the click-only region and over the bass note.
- [ ] Late-first vs late-second is balanced over 10 trials; sequence differs between runs.
- [ ] The answer is not revealed before the response; the reveal and count-highlight replay follow every trial.
- [ ] The early/late contrast plays offsets of equal magnitude and opposite sign.
- [ ] Offset steps down after correct answers and up after a miss; never below 10 ms or above one sixteenth.
- [ ] Listening results never alter drumming stats, saved takes, or the Review metrics.
- [ ] Works at 35–240 BPM; at 240 BPM the sixteenth is 62.5 ms and is rendered at sample resolution, not rounded to rAF frames.
- [ ] Keyboard-only operable; screen-reader announces trial number and result.

## Test plan (automated, needs issue 00)
- `buildExample` deep-equality across examples apart from the bass `t`; offsets at 35, 60, 120, 240 BPM.
- Shuffle balance with seeded RNG over 1,000 runs: late-first proportion in `[0.45, 0.55]` per position, and 5/5 within each 10-trial block.
- Staircase logic as a pure function `nextOffset(history)`: monotone step down after 2 correct, up after 1 wrong, bounded.
- Golden fixture: analyse `Afterbeat-listening-pair.wav` with a simple envelope onset detector and assert the second example's bass lags click two by 250 ms ± 5 ms and the first by 0 ± 5 ms.
- Result persistence writes only to the listening key (spy on storage).

## Evals
- **Simulated-listener eval:** Model a listener with a known just-noticeable difference using a logistic psychometric curve (threshold `j` ms, chance 50%). Run the staircase 2,000 times for `j = 30, 60, 100` ms. The estimated threshold should be within ±20 ms of `j` for ≥ 90% of runs. If not, adjust step sizes or trial count.
- **Cue-leak eval:** Train a trivial classifier on spectral/loudness/duration features of rendered A vs B examples excluding the bass onset time; accuracy should be ≈ 50% (≤ 55%). Any higher means a non-timing cue leaks.
- **Human check (manual):** Five people take the test once with headphones. Report: completion time (target ≤ 3 min), whether anyone found the count-highlight replay confusing, and whether anyone detected a cue other than timing.

## Out of scope
Using different bass pitches, swing feel, or scoring drumming in the same screen.
