# Add a zero-dependency test harness for the timing logic

## Context
Afterbeat has no tests. The session statistics in `dist/analysis.js` (fumble, recovery and pause detection) encode subtle rules that the "How this is measured" text in the review promises to the drummer. Every feature issue below changes or builds on that logic, and none can be verified without a harness. The README promises "no packages or build step", so the harness must not add dependencies to the app.

## Goal
`node --test` runs a fast, deterministic suite against the real `dist/analysis.js` without a browser and without `npm install`.

## Proposed change
- Add `test/` using Node's built-in `node:test` and `node:assert`. Node 20+ only; the app itself is unchanged.
- `analysis.js` is a classic script of globals. Load it in tests with `node:vm` (`vm.runInContext` on the file text) so the shipped file needs no `export`/`module.exports` edits.
- Add `test/helpers.js` with a small builder, e.g. `hits("quarter", 60, [0, 0, 0, +120, -140, 0])`, that returns hit objects shaped like the ones `strike()` passes to `sessionHit` (`{time, index, error, duplicate, ok, grid}`), using the same 'lenient window' rule (`min(210 ms, 0.28 × spacing)`).
- Add `package.json` containing only `{"scripts":{"test":"node --test"}}` and no dependencies.
- Add a CI workflow (`.github/workflows/test.yml`) running `node --test` on push and PR.

## Initial tests (characterise current behaviour; do not change it)
1. Eight on-time quarter notes at 60 BPM: `good === total === 8`, `slips === 0`, `firstSlip === null`, `longest` equals the span of the run.
2. Two consecutive errors start one fumble (`slips === 1`, `firstSlip` equals the *first* bad hit's time, not the second).
3. A single isolated error does not start a fumble.
4. Three consecutive on-time strokes after a fumble confirm recovery (`recovered === 1`, `recoveryTime` measured from fumble start); two do not.
5. After a fumble, two silent expected strokes produce `pausedAfter === 1` and a 'Pause confirmed' moment at the window close of the second silent slot.
6. Silence after *clean* playing never creates a fumble or a pause episode (the "Silence after clean playing alone does not count" rule in the review copy).
7. Paused time is excluded: playing resumes, `s.paused` clears, and no missed-slot counting occurs between pause and the next stroke.
8. Duplicate strokes (`h.duplicate`) never increment `early`/`late`.
9. `moments` never exceeds 8 entries.
10. Irregular sheet rhythm (`[0,3,6,10]`): `nextSlot` wraps across the barline correctly, and `missingUntil` uses the same window as the live matcher.
11. Replay parity: feeding the persisted legacy `rows` through the migration path in `session.js` (`storage().then`) produces the same stats as live scoring. If that path cannot be reached without a browser, extract it into a pure function as part of this issue.

## Acceptance criteria
- [ ] `node --test` passes locally and in CI in under 5 s.
- [ ] Zero runtime or dev dependencies; `dist/` runs unchanged via `python3 -m http.server`.
- [ ] Each rule in the "How this is measured" copy has at least one test that names the rule in its title.
- [ ] Mutating any threshold in `analysis.js` (2 bad to start, 3 good to recover, 2 silent to pause) makes at least one test fail. Check this once by hand and note it in the PR.
- [ ] `README.md` documents `npm test` / `node --test`.

## Evals
Not applicable beyond the mutation check above. This issue creates the base the other issues' evals depend on.

## Out of scope
Browser or audio tests (covered per-feature), a bundler, TypeScript, linting.
