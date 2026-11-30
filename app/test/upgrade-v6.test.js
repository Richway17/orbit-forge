'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { DEFAULT_SHIFTS } = require('../src/brief/shifts');
const { nightHandoffCost } = require('../src/handoff/cost');

const SF = DEFAULT_SHIFTS.find((s) => s.timezone === 'America/Los_Angeles');
const LAGOS = DEFAULT_SHIFTS.find((s) => s.timezone === 'Africa/Lagos');

function briefAt(iso) {
  const out = path.join(os.tmpdir(), `orbit-v6-${Date.now()}-${Math.random()}.json`);
  execFileSync(process.execPath, [path.join(__dirname, '../scripts/preview-brief.js'), iso, out], { stdio: 'ignore' });
  const brief = JSON.parse(fs.readFileSync(out, 'utf8'));
  fs.unlinkSync(out);
  return brief;
}

test('night cost = Ghost Hours lanes + live tail for tickets still waiting on a sleeping city', () => {
  const ghost = {
    simulated: true,
    window: { start: '2026-12-01T02:00:00Z', end: '2026-12-01T07:00:00Z', startLocal: '18:00', sleeperTz: SF.timezone },
    lanes: [
      { key: 'A-1', waits: [{ hours: 3 }], openOn: SF.name },
      { key: 'A-2', waits: [{ hours: 1.5 }], openOn: null },
    ],
  };
  // 07:00Z -> 09:00Z: SF still off shift (Mon 23:00 – Tue 01:00 PT).
  const cost = nightHandoffCost({ ghost, shifts: DEFAULT_SHIFTS, rate: 40, now: new Date('2026-12-01T09:00:00Z') });
  assert.equal(cost.nightHours, 4.5);
  assert.equal(cost.hours, 6.5);
  assert.equal(cost.amount, 260);
  assert.deepEqual(cost.waitingNow.map((w) => w.key), ['A-1']);
  assert.equal(cost.sinceLocal, '18:00');
  void LAGOS;
});

test('cost, Ghost Hours, blocker ages, the note and the next move agree, and ages count from now', () => {
  const a = briefAt('2026-11-30T17:20:00Z');
  const b = briefAt('2026-11-30T19:20:00Z');
  for (const brief of [a, b]) {
    assert.equal(brief.handoffCost.nightHours, brief.ghostHours.totals.waitedHours);
    assert.ok(brief.handoffCost.hours >= brief.handoffCost.nightHours);
    assert.match(brief.handoff.text, new RegExp(`Since 18:00 PT: ${brief.handoffCost.hours} h waited`));
    const top = brief.agedBlockers[0];
    assert.match(brief.handoff.text, new RegExp(`${top.key}: .*blocked ${top.ageHours}h`));
    assert.ok(brief.ghostHours.nextMove.text.includes(`blocked ${top.ageHours}h`));
  }
  const ageA = a.agedBlockers.find((x) => x.key === 'SUN-8').ageHours;
  const ageB = b.agedBlockers.find((x) => x.key === 'SUN-8').ageHours;
  assert.equal(ageB - ageA, 2);
});

test('note leads with the oldest blocker and its start time; cost knows when each wait stops', () => {
  const brief = briefAt('2026-11-30T17:20:00Z');
  const lines = brief.handoff.text.split('\n').slice(1);
  assert.deepEqual(lines.map((l) => l.split(' ')[0]).slice(0, 5), ['Unblock', 'Unblock', 'Ask', 'Finish', 'Finish']);
  assert.match(lines[0], /^Unblock SUN-8: .* — blocked 16h, since 17:40 PT$/);
  assert.equal(brief.agedBlockers[0].sinceLabel, 'since 17:40 PT');
  assert.match(lines[3], /^Finish SUN-1: /);
  for (const w of brief.handoffCost.waitingNow) assert.ok(Date.parse(w.until) > Date.parse(brief.handoffCost.computedAt));
  // Lagos wakes 09:00 WAT Tuesday = 08:00Z.
  assert.equal(brief.handoffCost.waitingNow.find((w) => w.waitingOn === 'Lagos').until, '2026-12-01T08:00:00.000Z');
});

test('a board with no tickets compiles to a quiet brief with nothing to post', () => {
  const out = path.join(os.tmpdir(), `orbit-v7-empty-${Date.now()}.json`);
  execFileSync(process.execPath, [path.join(__dirname, '../scripts/preview-brief.js'), '2026-11-30T17:20:00Z', out, '--empty'], { stdio: 'ignore' });
  const brief = JSON.parse(fs.readFileSync(out, 'utf8'));
  fs.unlinkSync(out);
  assert.equal(brief.handoff.lines.length, 0);
  assert.equal(brief.ghostHours.lanes.length, 0);
  assert.equal(brief.handoffCost.hours, 0);
  assert.deepEqual(brief.ghostHours.nextMove.keys, []);
});

test('weekly receipt and tax card share one total; near-misses stay within the night', () => {
  const brief = briefAt('2026-11-30T17:20:00Z');
  const tax = brief.timeZoneTax;
  const rows = Math.round(tax.tickets.reduce((s, t) => s + (t.hoursThisWeek || 0), 0) * 10) / 10;
  assert.equal(tax.weekHours, rows);
  assert.equal(brief.receipt.hoursLost, tax.weekHours);
  assert.match(brief.receipt.headline, new RegExp(`${tax.weekHours} h lost`));
  for (const m of brief.receipt.nearMisses) assert.ok(m.minutes > 0 && m.minutes <= 240);
  for (const t of tax.tickets) if (t.nearMiss) assert.ok(t.nearMiss.minutes <= 240);
});
