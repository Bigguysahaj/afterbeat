# Can displaced bass pull my playing off the pulse?

## Context
Afterbeat measures when a drummer loses and regains the pulse. A practical question for ensemble playing is whether a bass line that sits *off* the beat drags the drummer with it. This is an experiment feature: a controlled, repeatable way to answer "does displaced bass move my timing?" with numbers the drummer can compare across conditions.

## Goal
Play the same bass phrase under separate conditions while the drummer's target (quarter notes) never changes, and compare signed timing offset, returns to beat one and recovery between conditions.

## Conditions
- **A. On the one:** bass phrase starts on beat one.
- **B. On the 'e':** the same phrase shifted by one sixteenth (slot 1, "1e").
- **C. Offset:** the same phrase shifted by an adjustable millisecond offset (e.g. −120 to +120 ms in 5 ms steps), as its own condition and never mixed into A or B.
The drummer's scoring grid is quarter notes (`slots()` = `[0,4,8,12]`) in every condition. The bass shifts; the target does not.

## Proposed behaviour
1. A 'Bass experiment' mode in the practice screen: choose conditions (default A then B), bars per condition (default 16), then play. A short click-only lead-in precedes each condition. Conditions run in the order chosen, with an option to randomise the order to reduce order effects.
2. Bass and drum are drawn in separate colours in the pigment (drum keeps the current palette; bass uses a distinct hue family) and labelled in a legend. Both sounds are audibly distinct (bass is a sustained low tone, not the kick voice).
3. At the end, a per-condition table: **signed mean offset** (ms, negative = early), **spread** (standard deviation), **beat-one returns** (see below), **recoveries / fumbles**, and on-time %.
4. A one-line, non-causal summary of the largest difference, e.g. "Beat-one timing was 18 ms later with bass on the 'e'." Never claim cause; state that results from one session are anecdotal.

## Definitions
- **Signed offset:** `error` as computed in `strike()` (negative early, positive late) for *every* non-duplicate stroke, not only mistakes. The current stats only count early/late on error strokes, so add `sumError`, `sumSqError`, `nError` counters to a per-condition stats object (counters, not a per-hit ledger).
- **Successful return to beat one:** the first stroke of a bar is `ok` *and* the previous bar contained at least one non-ok stroke or the bass was displaced in that bar. Track as `{attempts, successes}` per condition. Make the exact rule explicit in the review's 'How this is measured' text.
- **Recovery:** reuse the existing fumble/recovery/pause logic, scored per condition by calling `newSessionStats()` per condition (`take.conditions[label]`).

## Design notes
- Per-condition stats need `sessionHit` to be routed to the active condition's stats object; the session total stays the sum, so existing review behaviour is unchanged for normal sessions.
- Schedule bass notes on the audio clock (`audio.currentTime`) from the same `origin` as the drum grid; a pure `bassSchedule(bpm, phrase, condition, bars)` returns note times so tests do not need audio.
- The bass is not a mic input: it goes to `audio.destination` and `recordBus` only. With speakers it will bleed into the mic and fire false onsets, so the mode requires headphones and shows a prominent warning when mic is on.
- Persist the conditions summary with the take so Review can show it after reload.

## Acceptance criteria
- [ ] The drummer's target grid is identical in all conditions (assert `slots()` unchanged).
- [ ] Condition B's bass onsets are exactly one sixteenth (`15000 / bpm` ms) after condition A's for the same phrase; condition C's differ by exactly the chosen ms (±1 sample).
- [ ] Per-condition stats sum to the session totals (good, total, slips).
- [ ] Signed mean offset of a synthetic player with constant +20 ms bias is +20 ms (±1) in every condition.
- [ ] Beat-one return counts match hand-computed values on a scripted sequence.
- [ ] Bass and drum are visually distinguishable, including for colour-vision deficiency (distinct lightness or shape, not hue alone), and a legend is present.
- [ ] Offset control has min/max enforced, shows the current value in text, and is keyboard-operable.
- [ ] Review shows the table with ≥ 2 conditions and degrades gracefully for 1.

## Test plan (automated, needs issue 00)
- `bassSchedule` unit tests: A/B/C onsets at 40, 60 and 240 BPM; phrase wraps; bar count.
- Stats: scripted drummer sequences (steady, late-biased, dragged by bass in B only) → expected `meanOffset`, `returns`, `recovered` per condition.
- Counter invariants: sum of condition stats equals session stats.
- Randomised order is reproducible with an injected seed and always contains each condition exactly once.

## Evals
- **Simulated-drummer eval:** Model a drummer whose timing is pulled toward the bass by coupling `k` (`next_offset = (1−k)·noise + k·bass_displacement`), run 1,000 simulated sessions at `k = 0, 0.1, 0.3`. The reported B−A mean-offset difference should be ≈ `k × 250 ms` at 60 BPM (within the sampling error), and ≈ 0 for `k = 0`. The false-positive rate of the summary line (claiming a difference when `k = 0`) must be ≤ 5% with the threshold you choose. Document the threshold.
- **Bleed eval:** Mix the bass render into a mic fixture at −20, −30, −40 dB relative level. Report false-onset counts. Pass if headphones-mode warning shows whenever mic is on and false onsets at −30 dB or below don't corrupt stats (otherwise gate mic onsets within 30 ms of a scheduled bass note).

## Depends on
00 (test harness). Benefits from 02 (a reliable detector).

## Out of scope
Multiple bass phrases, harmony, tempo changes, any claim about causal effect.
