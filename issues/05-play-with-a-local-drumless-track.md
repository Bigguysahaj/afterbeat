# Play with a local drumless track

## Context
Afterbeat scores against its own metronome. Drummers practise with music. This issue lets them load a drumless backing track from their device and be scored against its beat grid. The file stays on the device (consistent with 'the latest recording stays in the browser').

## Goal
Load local audio, set a steady BPM, mark the first downbeat, then play along with playback, optional click and scoring all driven by one clock. Mic-based scoring must judge only the drummer's input, not the backing music.

## Proposed behaviour
1. **Load:** choose an audio file (`accept="audio/*"`). Decode with `decodeAudioData`. Show name and duration. Failure to decode shows a clear message and keeps the app usable. No upload, network or persistence of the file in v1.
2. **Set BPM:** the existing tempo field (35–240), steady tempo only. Optional 'Tap tempo' is out of scope.
3. **Mark first downbeat:** play the track and press 'Mark downbeat' while listening, then fine-adjust with ±10 ms nudge buttons, and audition with the click. The downbeat is stored as a time within the file (seconds).
4. **Play:** 'Start session' starts playback so the track's downbeat lands on a grid origin; the optional click and the scoring grid are derived from that origin. The beat indicator shows beat in bar (1 2 3 4) relative to the marked downbeat.
5. **Headphones:** a notice when mic is on recommends headphones; backing audio goes to `audio.destination` (and optionally `recordBus`, user choice for the review recording) and never into the mic analyser.
6. **Controls:** pause/resume keeps the grid aligned; seeking is out of scope for v1 (restart only).

## Design notes
- The existing metronome (`clock()` in `studio.js`) uses `setTimeout` and `performance.now()`; mic onsets use `rAF` timestamps (also `performance.now()` domain) and `strike()` scores against `origin` in that domain. Playback runs on the audio clock. Map between them once at start using `audio.getOutputTimestamp()` (`{contextTime, performanceTime}`), and compensate `audio.baseLatency + audio.outputLatency` when available. Do not mix domains per event.
- The click must be scheduled on the audio clock with a look-ahead scheduler rather than `setTimeout`, otherwise the click can drift relative to the track.
- Set `origin` so that `origin + k × period` matches the downbeat positions of the track, then reuse the existing `strike()` matcher unchanged.
- Add `take.track = {name, bpm, downbeat}` (no audio data) so the review can show 'Played with track.mp3'.
- Large files: decode time and memory. Reject > 20 min or > 200 MB with a clear message.

## Acceptance criteria
- [ ] Track, click and scoring grid agree: for a 120 BPM click-track fixture, with downbeat marked at the first click, the app's click coincides with the track's clicks within ±3 ms for the first and the last beat of a 5-minute run (no cumulative drift).
- [ ] A stroke exactly on a track beat is scored `On the beat` (error within ±5 ms of 0) in tap mode.
- [ ] Mic mode: the backing track does not produce any detected onsets (feed the track alone into the mic path → zero `strike()` calls).
- [ ] Pause and resume keep the beat indicator aligned with the track.
- [ ] Changing BPM after loading re-derives the grid and is blocked or warned about during a session.
- [ ] Undecodable/oversized/empty file: error message, no crash, previous state intact.
- [ ] Nothing is uploaded; the file is not written to IndexedDB or localStorage.
- [ ] Without a loaded file the app behaves exactly as before.

## Test plan (automated, needs issue 00)
- Pure `gridFromTrack({downbeat, bpm, latency}) → origin/period/beatTimes` unit tests, including a 0 s downbeat, a downbeat later than one beat, nudge steps, and the 35 and 240 BPM limits.
- Look-ahead scheduler as a pure function `clicksDue(now, lookahead, origin, period, lastScheduled)`: no duplicates or gaps across calls, resumes correctly after pause.
- Clock mapping function `toPerfTime(contextTime, stamp)` and its inverse round-trip within 0.01 ms.
- Using `OfflineAudioContext` (node-web-audio-api or a headless browser in a later issue), render track + click and assert onset alignment within 1 ms.

## Evals
- **Drift eval:** Generate fixtures with a click on every beat at 60, 120 and 180 BPM for 5 minutes. Render app click + track offline; report max and median click-to-click misalignment. Pass if ≤ 3 ms with no trend over time.
- **Downbeat marking accuracy:** 10 trials by hand against the fixture, marking the first click. Report the mean and the worst error; pass if the worst case after nudge adjustment ≤ 10 ms.
- **Input independence eval:** With the mic fixture of a quiet room plus the backing music played through speakers at typical level, count false onsets in a 60 s clip. Expected 0 with headphones (backing not in the mic path); with speakers, report the rate and confirm the headphone notice shows.
- **Real-device latency note:** On one phone and one laptop, measure the delta between a tap and the audible click through `getOutputTimestamp` compensation, report ms. Informational; opens a follow-up for manual latency calibration if > 30 ms.

## Depends on
00 (tests). Benefits from 02 (reliable mic detection).

## Out of scope
Tempo detection, variable tempo/swing, stem separation, seeking/looping sections, streaming services, saving tracks.
