# Hear a recovery beside a pause

## Context
The session review lists up to eight 'moments' (`Fumble`, `Recovered`, `Pause confirmed`) and each seeks the recording to one second before that moment. The review's central teaching idea is the difference between a drummer who *recovers* from a slip and one who *stops*. Today those two outcomes can't be heard side by side, and a `Fumble` moment isn't linked to what happened next. With a mix of outcomes, the chips are an unlabelled list.

## Goal
From one finished session, let the drummer audition one fumble-then-recovery and one fumble-then-pause back to back, each starting one bar before the fumble, with an optional reference click aligned to the original grid.

## Proposed behaviour
1. After a session with at least one fumble that recovered **and** one that ended in a confirmed pause, the review shows a 'Compare' section with two clips: *Recovered* and *Paused*.
2. Each clip starts one bar (`4 × 60000 / bpm` ms; for a sheet rhythm the full 4/4 bar) before its fumble start and ends at its outcome plus one beat of tail.
3. A 'Reference click' toggle plays a click on the *original* grid under each clip (the grid the drummer was scored against, not a fresh grid anchored to the clip start).
4. The pause clip is labelled by its **detection time** ("Pause confirmed at 0:42.3"), not by the time the player stopped playing. This matches the pause-delay definition in the review copy.
5. If only one outcome type exists, show that clip alone with no empty placeholder. If neither exists, the section is hidden.
6. With several candidates per type, pick deterministically: the first of each type (stable, explainable). Do not add a picker in this issue.

## Design notes
- `analysis.js`: `moment()` only stores `{kind,time}` and caps at 8, so fumbles and outcomes can't be paired. Add a small `episodes` array (cap 8, 'representative passages' as the file header requires; never a per-hit ledger) with `{start, outcome: 'recovered'|'paused'|'open', end}`. Fill it where `episode` is set, cleared by recovery, or cleared by pause. An episode still open at `endSession` is `outcome: 'open'` and is not eligible for comparison.
- Grid anchoring: the recording's time zero is `take.start`, but the grid origin (`origin` in `studio.js`) is set at the first stroke or click. Store `take.gridOrigin = origin - take.start` (ms, may be positive or negative) and `take.beatMs` at start so the click can be scheduled as `gridOrigin + k × beatMs` on the clip's timeline. Sessions stored before this field exists fall back to the first stroke's `grid` and hide the click toggle when unknown.
- The click is not part of the recording (`note('click')` connects only to `audio.destination`), so the reference click must be synthesised at playback time with the existing `note('click')` voice, scheduled on `audio.currentTime` and kept in step with `player.currentTime` (re-sync on seek, pause and `ratechange`).
- Previous-take migration in `session.js` must keep working: takes without `episodes` simply show no comparison.

## Acceptance criteria
- [ ] A synthetic session containing one recovered fumble and one paused fumble yields exactly two eligible episodes with the right outcome and detection times.
- [ ] Each clip's start is exactly one bar before the fumble start (clamped to 0 at the recording start).
- [ ] Reference click ticks fall on the original grid: error ≤ 10 ms against `gridOrigin + k × beatMs` when playing from the middle of a recording.
- [ ] Single-outcome sessions show one clip; zero-outcome sessions show none; no console errors in any case.
- [ ] Pause label time equals the `Pause confirmed` moment time already shown in the chips.
- [ ] Click toggle state does not affect scoring, saved stats, or the stored take.
- [ ] Keyboard and screen-reader accessible: clips are buttons with labels like "Play recovery, fumble at 0:12.4"; focus stays in the dialog.

## Test plan (automated, needs issue 00)
- `analysis`: table-driven cases for episode pairing: (fumble, 3 good) → recovered; (fumble, 2 silent) → paused; (fumble, end of session) → open; back-to-back fumbles; cap at 8; sheet rhythm.
- Clip window maths as a pure function `clipWindow(episode, bpm, duration)`: start clamps at 0, end clamps at duration, bar length correct at 35, 60 and 240 BPM.
- Click schedule as a pure function `clicksInWindow(gridOrigin, beatMs, from, to)`: no off-by-one at window edges, negative `gridOrigin`, non-integer beat lengths.
- Legacy takes (no `episodes`, no `gridOrigin`) render without throwing (DOM-free by passing a stub).

## Evals
- **Grid alignment eval:** Render a synthetic 120 s take (clean 60 BPM quarter notes, mic-less) and play each clip via `OfflineAudioContext` with the reference click on. Cross-correlate click onsets with the recorded strokes in the clean section; median offset must be within ±5 ms.
- **Teaching-value check (manual, 5 min):** Play a deliberate fumble-recover and a fumble-stop in one session. A listener who has not seen the screen should correctly say which clip is the pause at least 9 of 10 times without the labels. Record results in the PR.

## Depends on
00 (test harness).

## Out of scope
Choosing among several candidate episodes, exporting clips, changing how fumbles/recoveries/pauses are detected.
