// Loads the shipped classic script dist/analysis.js into a vm context so tests
// exercise the real file without any export/module edits.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadAnalysis() {
  const ctx = vm.createContext({});
  const file = path.join(__dirname, '..', 'dist', 'analysis.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  return ctx;
}

const PATTERNS = {
  quarter: [0, 4, 8, 12],
  quaver: [0, 2, 4, 6, 8, 10, 12, 14],
  semiquaver: [...Array(16).keys()],
};

// Same lenient window as strike() in studio.js: min(210 ms, 0.28 x neighbour spacing).
function windowFor(pattern, index, bpm) {
  const unit = 15000 / bpm, local = ((index % 16) + 16) % 16, i = pattern.indexOf(local);
  const next = pattern[(i + 1) % pattern.length], prev = pattern[(i + pattern.length - 1) % pattern.length];
  const spacing = Math.min((next - local + 16) % 16 || 16, (local - prev + 16) % 16 || 16) * unit;
  return Math.min(210, spacing * 0.28);
}

// Build a session object as studio.js does, then feed it hits.
// Each step is a number (error in ms for the next slot), or {skip:n} to leave n slots silent,
// or {dup:true} for an extra stroke on the previous slot. Step index counts pattern slots.
function play(ctx, { rhythm = 'quarter', pattern, bpm = 60, steps, duration, start = 0 }) {
  const pat = pattern || PATTERNS[rhythm];
  const t = { bpm, pattern: pat, stats: ctx.newSessionStats() };
  const unit = 15000 / bpm;
  let slot = 0, lastTime = 0, lastIndex = 0, lastGrid = 0;
  const slotIndex = n => Math.floor(n / pat.length) * 16 + pat[n % pat.length];
  for (const step of steps) {
    if (typeof step === 'object' && step.skip) { slot += step.skip; continue; }
    if (typeof step === 'object' && step.dup) {
      const time = lastGrid + (step.error ?? 20);
      ctx.sessionHit(t, { time: start + time, index: lastIndex, error: step.error ?? 20, duplicate: true, ok: false, grid: start + lastGrid });
      continue;
    }
    const error = step, index = slotIndex(slot), grid = start + index * unit;
    const ok = Math.abs(error) <= windowFor(pat, index, bpm);
    ctx.sessionHit(t, { time: grid + error, index, error, duplicate: false, ok, grid });
    lastIndex = index; lastGrid = grid; lastTime = grid + error; slot++;
  }
  t.duration = duration ?? lastTime + 100;
  ctx.endSession(t);
  return t;
}

module.exports = { loadAnalysis, play, windowFor, PATTERNS };
