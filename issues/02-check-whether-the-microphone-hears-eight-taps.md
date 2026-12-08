# Check whether the microphone hears eight taps

## Context
Mic mode is the main route for acoustic pads, but detection is a hard-coded energy gate inside `frame()` in `studio.js` (`energy > max(.006, noiseFloor × 1.9)`, rise > `previous × 1.25 + .0015`, refractory `min(110, period × .13)` ms). If it misses strokes or fires on room noise, the drummer gets a bad score and cannot tell whether they or the microphone failed. There is no way to see what the detector hears before a session starts.

## Goal
Before scoring, let the drummer tap eight times and see exactly eight (or not) detected onsets, retry with a sensitivity adjustment, and start the session confident that detection works. Calibration must never leak into session statistics.

## Proposed behaviour
1. When the mic is on, a 'Check mic' action opens a calibration view. It is also offered once on first mic enable.
2. The drummer plays eight strokes at any pace. The view draws one dot per detected onset, in order, and shows the total ("6 of 8 heard").
3. Result states: **8 detected**: pass, offer 'Start session'. **Fewer**: suggest raising sensitivity and offer retry. **More than 8**: suggest lowering sensitivity (likely double triggers or room noise). Retry clears the dots.
4. A sensitivity control (three to five steps) changes the detector's threshold multiplier (currently 1.9) and persists locally (`localStorage`, same pattern as `afterbeat.bar`).
5. While calibrating: no scoring, no `strike()` side effects (clock start, status text, `lastIndex`, visuals may react), no `activeTake`, nothing written to IndexedDB. A calibration can't start while a session is recording.

## Design notes
- Extract the detector from `frame()` into a small pure function, e.g. `detectOnset(state, energy, ms, period) → {fired, state}`, so it can be tested without audio hardware. `frame()` keeps calling it with identical default parameters, so live behaviour doesn't change at default sensitivity.
- Add `mode = 'calibrate'`. `frame()` currently only listens when `mode === 'live'`, so route calibration onsets to a separate callback instead of `strike()`.
- The refractory period currently depends on `period` (tempo); use a fixed 110 ms during calibration, and show that value in the code comment so tuning is explicit.
- Show the live input level meter in the same view so a silent mic (permission granted, nothing arriving) is visible as 'no signal' rather than '0 of 8'.

## Acceptance criteria
- [ ] Eight clean taps → exactly eight dots and the pass state, at default sensitivity.
- [ ] Silence for 10 s with a typical room noise floor → zero dots.
- [ ] A flam (two hits < 110 ms apart) counts once; two hits > 110 ms apart count twice.
- [ ] Changing sensitivity changes detection monotonically: a lower threshold never detects fewer onsets than a higher one on the same input.
- [ ] Closing the calibration or retrying leaves `latestTake`, `activeTake`, `strike()` state and IndexedDB untouched. A session started right after has `stats.total === 0` before the first stroke.
- [ ] Denied/absent mic shows the existing 'Enable microphone access' guidance, not a broken view.
- [ ] Works with dialog open: note that `frame()` currently stops listening while any `dialog[open]`; calibration must work inside its own dialog.
- [ ] Dots and counts are available as text for screen readers ("5 of 8 heard").

## Test plan (automated, needs issue 00)
Feed `detectOnset` synthetic energy envelopes at 60 fps:
- 8 sharp transients (instant rise, 80 ms exponential decay), 500 ms apart → 8 fires.
- Same transients on top of a noise floor at 0.002, 0.01 and 0.03 RMS → fires where signal-to-noise ≥ 6 dB, none where noise alone is the input.
- Flam pair at 40, 80, 110 and 150 ms → 1, 1, 1 or 2 fires per the refractory rule.
- Slow swell (no rise) → no fire. Constant tone → no fire.
- Sensitivity sweep: fire count non-increasing as threshold increases.
- Adaptive floor: after a loud room noise burst ends, detection recovers within 1 s.

## Evals
- **Recorded-pad eval:** Gather 10 short recordings (practice pad, rubber pad, e-pad via speaker, snare, hands on a desk) of eight deliberate strokes, plus 3 recordings of room noise with no strokes. Store small mono WAVs under `test/fixtures/mic/`. Pass bar at default sensitivity: ≥ 9 of 10 stroke recordings give exactly 8, ≥ 1 sensitivity step rescues the rest, and 0 of 3 noise recordings give any fire. Record per-fixture counts in the PR.
- **Latency eval (informational):** Measure the offset between known transient times and detected `ms` (`rAF` timestamps give ~16 ms granularity). Report it. If worse than ±20 ms, open a follow-up; it affects the accuracy of timing labels.

## Out of scope
Per-surface presets, automatic sensitivity tuning, multi-pad separation, a visual waveform editor.
