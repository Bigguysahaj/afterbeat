const test = require('node:test');
const assert = require('node:assert/strict');
const { loadAnalysis, play, windowFor, PATTERNS } = require('./helpers');

const ctx = loadAnalysis();
const snapshot = s => JSON.stringify(s);

// Feed hits one by one, keeping the session open (no endSession) so we can probe it live.
function open(rhythm, bpm, errors, pattern) {
  const pat = pattern || PATTERNS[rhythm];
  const t = { bpm, pattern: pat, stats: ctx.newSessionStats() };
  const unit = 15000 / bpm;
  errors.forEach((e, n) => {
    const index = Math.floor(n / pat.length) * 16 + pat[n % pat.length], grid = index * unit;
    ctx.sessionHit(t, { time: grid + e, index, error: e, duplicate: false, ok: Math.abs(e) <= windowFor(pat, index, bpm), grid });
  });
  return t;
}

test('stop delay: time from the slip to the last stroke before stopping', () => {
  // slip at 2300 (first bad), last stroke at 3300, then silence to the end
  const s = play(ctx, { steps: [0, 0, 300, 300], duration: 30000 }).stats;
  assert.equal(s.pausedAfter, 1);
  assert.equal(s.stopDelay, 1000);
});

test('stop delay: one stray error then stopping counts as stopping right away', () => {
  const s = play(ctx, { steps: [0, 0, 0, 300], duration: 30000 }).stats;
  assert.equal(s.pausedAfter, 1);
  assert.equal(s.stopDelay, 0);
});

test('pendingPause: null while playing cleanly, even after long silence', () => {
  const t = open('quarter', 60, [0, 0, 0, 0]);
  assert.equal(ctx.pendingPause(t, 60000), null);
});

test('pendingPause: null until silence passes the certainty point, then reports the slip', () => {
  const t = open('quarter', 60, [0, 300, 300]); // last stroke at slot 2 (grid 2000); slip at 1300
  // second silent slot = grid 4000, next slot 5000 -> midpoint 4500 ties to the earlier slot, so certain after it
  assert.equal(ctx.pendingPause(t, 4500), null);
  const p = ctx.pendingPause(t, 4501);
  assert.equal(p.slip, 1300);
  assert.equal(p.lastTime, 2300);
  assert.equal(p.stopDelay, 1000);
  assert.equal(p.deadline, 4210);
});

test('pendingPause never mutates session stats', () => {
  const t = open('quarter', 60, [0, 300, 300]);
  const before = snapshot(t.stats);
  for (const end of [0, 3000, 4500, 99999]) ctx.pendingPause(t, end);
  assert.equal(snapshot(t.stats), before);
});

test('pendingPause agrees with final scoring for any stroke after the certainty point', () => {
  const rhythms = [['quarter', 60], ['quaver', 90], ['semiquaver', 72], ['sheet', 120, [0, 3, 6, 10]]];
  for (const [rhythm, bpm, pattern] of rhythms) {
    for (const lead of [[300, 300], [0, 300], [0, 300, 300, 0], [-300, 0, 0, 300]]) {
      const t = open(rhythm, bpm, [0, 0, ...lead], pattern);
      const pat = t.pattern, unit = 15000 / bpm;
      // find the first certainty time
      let T = t.stats.lastTime;
      while (!ctx.pendingPause(t, T)) T += 1;
      const predicted = ctx.pendingPause(t, T);
      // a stroke anywhere from T to T + 2 bars must be matched (nearest slot) to a later index
      for (let at = T; at < T + 2 * 16 * unit; at += unit / 3) {
        const pos = at / unit; let best = Infinity, index = 0;
        for (let bar = Math.floor(pos / 16) - 1; bar <= Math.floor(pos / 16) + 1; bar++)
          for (const sl of pat) { const c = bar * 16 + sl; if (Math.abs(pos - c) < best) { best = Math.abs(pos - c); index = c; } }
        const copy = { ...t, stats: JSON.parse(JSON.stringify(t.stats)) };
        copy.stats.moments = [...t.stats.moments];
        const pausesBefore = copy.stats.pausedAfter;
        ctx.sessionHit(copy, { time: at, index, error: at - index * unit, duplicate: false, ok: false, grid: index * unit });
        assert.equal(copy.stats.pausedAfter, pausesBefore + 1, `${rhythm} lead ${lead} stroke at ${at.toFixed(0)}`);
        assert.equal(copy.stats.stopDelay, predicted.stopDelay);
      }
      // ending the session at or after T also confirms it
      const end = { ...t, stats: JSON.parse(JSON.stringify(t.stats)), duration: T };
      ctx.endSession(end);
      assert.equal(end.stats.pausedAfter, t.stats.pausedAfter + 1, `${rhythm} end`);
    }
  }
});

test('pendingPause: null once the pause has been scored and play resumed cleanly', () => {
  const t = open('quarter', 60, [0, 300, 300]);
  ctx.sessionHit(t, { time: 8000, index: 32, error: 0, duplicate: false, ok: true, grid: 8000 });
  assert.equal(t.stats.pausedAfter, 1);
  assert.equal(ctx.pendingPause(t, 60000), null);
});
