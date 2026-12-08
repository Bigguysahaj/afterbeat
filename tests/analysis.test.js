const test = require('node:test');
const assert = require('node:assert/strict');
const { loadAnalysis, play } = require('./helpers');

const ctx = loadAnalysis();
const S = opts => play(ctx, opts).stats;
const clean = n => Array(n).fill(0);

test('on-time quarter notes: all good, no fumble, longest run spans the session', () => {
  const s = S({ steps: clean(8) });
  assert.equal(s.good, 8); assert.equal(s.total, 8);
  assert.equal(s.slips, 0); assert.equal(s.firstSlip, null);
  assert.equal(s.longest, 7000); // first hit at 0 ms, last at 7000 ms
});

test('rule: two consecutive timing errors start one fumble, stamped at the FIRST bad hit', () => {
  const s = S({ steps: [0, 0, 300, 300, 0, 0, 0] });
  assert.equal(s.slips, 1);
  assert.equal(s.firstSlip, 2300); // slot 2 = 2000 ms grid + 300 ms error
  assert.deepEqual({ ...s.moments[0] }, { kind: 'Fumble', time: 2300 }); // spread: vm-realm object
});

test('rule: a single isolated error is not a fumble', () => {
  const s = S({ steps: [0, 0, 300, 0, 0, 0, 0] });
  assert.equal(s.slips, 0); assert.equal(s.firstSlip, null);
});

test('rule: three consecutive on-time strokes confirm recovery; two do not', () => {
  const three = S({ steps: [0, 300, 300, 0, 0, 0] });
  assert.equal(three.recovered, 1);
  assert.equal(three.recoveryTime, 5000 - 1300); // confirmed at 5000, fumble began at 1300
  const two = S({ steps: [0, 300, 300, 0, 0] });
  assert.equal(two.slips, 1); assert.equal(two.recovered, 0);
});

test('rule: two silent expected strokes after a fumble confirm a pause at the window close', () => {
  const s = S({ steps: [0, 300, 300, { skip: 3 }, 0], duration: 20000 });
  assert.equal(s.slips, 1);
  assert.equal(s.pausedAfter, 1);
  const m = s.moments.find(x => x.kind === 'Pause confirmed');
  assert.ok(m);
  // second silent slot is slot 4 (grid 4000 ms); deadline = grid + min(210, .28 * 1000 * 4)
  assert.equal(m.time, 4210);
  assert.equal(s.pauseDelay, 4210 - 1300);
});

test('rule: silence after clean playing never creates a fumble or pause episode', () => {
  const s = S({ steps: [0, 0, 0, 0, { skip: 6 }], duration: 30000 });
  assert.equal(s.slips, 0); assert.equal(s.pausedAfter, 0);
  assert.ok(!s.moments.some(m => m.kind === 'Fumble' || m.kind === 'Pause confirmed'));
});

test('rule: paused time is excluded until playing resumes', () => {
  const s = S({ steps: [0, 300, 300, { skip: 20 }, 0, 0, 0, 0] }); // default duration ends at the last stroke
  assert.equal(s.pausedAfter, 1);
  // 3 hits + 2 counted silent slots + 4 resumed hits; the other 18 silent slots are not counted
  assert.equal(s.total, 9);
  assert.equal(s.paused, false); // cleared by resuming
});

test('rule: extra (duplicate) strokes never count as early or late', () => {
  const s = S({ steps: [0, { dup: true, error: -60 }, { dup: true, error: 80 }, 0] });
  assert.equal(s.early, 0); assert.equal(s.late, 0);
});

test('rule: early and late strokes are tallied by sign', () => {
  const s = S({ steps: [-300, 0, 300, 0] });
  assert.equal(s.early, 1); assert.equal(s.late, 1);
});

test('accuracy includes missed strokes (missing slots count as bad)', () => {
  const s = S({ steps: [0, 0, { skip: 1 }, 0, 0], duration: 4500 });
  assert.equal(s.total, 5); assert.equal(s.good, 4);
});

test('moments never exceed 8 entries', () => {
  const steps = [];
  for (let i = 0; i < 10; i++) steps.push(300, 300, 0, 0, 0);
  const s = S({ steps });
  assert.equal(s.slips, 10);
  assert.equal(s.moments.length, 8);
});

test('sheet rhythm: nextSlot wraps across the barline', () => {
  const t = { pattern: [0, 3, 6, 10] };
  assert.equal(ctx.nextSlot(t, 0), 3);
  assert.equal(ctx.nextSlot(t, 10), 16);   // wraps to slot 0 of next bar
  assert.equal(ctx.nextSlot(t, 14), 16);
  assert.equal(ctx.nextSlot(t, 16), 19);
  assert.equal(ctx.nextSlot(t, -2), 0);    // negative index (before origin) still lands on a slot
});

test('sheet rhythm: pause detection uses the same lenient window as the live matcher', () => {
  const pattern = [0, 3, 6, 10];
  // BPM 60 -> 250 ms per sixteenth. Gaps are 3,3,4,6 sixteenths.
  const t = play(ctx, { pattern, steps: [0, 300, 300, { skip: 2 }, 0], duration: 20000 });
  assert.equal(t.stats.pausedAfter, 1);
  // silent slots are indices 10 (grid 2500) and 16 (grid 4000); the window is min(210, .28*unit*gap)
  // gap before 16 = min(next 3, prev 6) = 3 sixteenths -> .28*250*3 = 210
  const m = t.stats.moments.find(x => x.kind === 'Pause confirmed');
  assert.equal(m.time, 4000 + 210);
});

test('replayRows reproduces live scoring for stored legacy rows', () => {
  const live = play(ctx, { steps: [0, 0, 300, 300, 0, 0, 0] });
  const rows = [];
  // Reconstruct stored rows from the same session (time, index, ms, label) as old takes saved them.
  const t = { bpm: 60, pattern: live.pattern };
  const unit = 250, errors = [0, 0, 300, 300, 0, 0, 0];
  errors.forEach((e, n) => {
    const index = n * 4, grid = index * unit, ok = Math.abs(e) <= 210;
    rows.push({ time: grid + e, index, ms: e, label: ok ? 'On the beat' : e < 0 ? 'Early' : 'Late', duplicate: false });
  });
  const old = { rhythm: 'Quarter notes', bpm: 60, rows, duration: live.duration };
  assert.equal(ctx.replayRows(old), true);
  assert.deepEqual(JSON.parse(JSON.stringify(old.stats)), JSON.parse(JSON.stringify(live.stats)));
});

test('replayRows leaves sheet-rhythm legacy takes unscored', () => {
  const old = { rhythm: 'Sheet rhythm', rows: [], duration: 1000 };
  assert.equal(ctx.replayRows(old), false);
  assert.equal(old.stats, undefined);
});

test('rule: silence at the end after clean playing is not scored', () => {
  const s = S({ steps: clean(4), duration: 30000 });
  assert.equal(s.total, 4); assert.equal(s.good, 4);
  assert.equal(s.slips, 0); assert.equal(s.pausedAfter, 0);
});

test('rule: a fumble followed by silence to the end is still confirmed as a pause', () => {
  const s = S({ steps: [0, 0, 300, 300], duration: 30000 });
  assert.equal(s.slips, 1); assert.equal(s.pausedAfter, 1);
  assert.ok(s.moments.some(m => m.kind === 'Pause confirmed'));
});

test('rule: silence mid-session after clean playing is still scored (bounded to two checks)', () => {
  const s = S({ steps: [0, 0, { skip: 6 }, 0] });
  assert.equal(s.total, 5); assert.equal(s.good, 3);
});
