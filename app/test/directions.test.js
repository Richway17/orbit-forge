'use strict';

// Runs the real backend (scripts/preview-brief.js: demo tickets, compileBrief,
// loadBrief) at several times of day, in both directions, and checks that the
// page, the note, the next move and Rovo's payload all agree.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { presentBriefForRovo } = require('../src/actions');

const ZONE = { 'America/Los_Angeles': 'PT', 'Africa/Lagos': 'WAT' };

function briefAt(iso) {
  const out = path.join(os.tmpdir(), `orbit-dir-${Date.now()}-${Math.random()}.json`);
  execFileSync(process.execPath, [path.join(__dirname, '../scripts/preview-brief.js'), iso, out], { stdio: 'ignore' });
  const brief = JSON.parse(fs.readFileSync(out, 'utf8'));
  fs.unlinkSync(out);
  return brief;
}

const TIMES = [
  '2026-12-01T03:00:00Z', // Tue 04:00 WAT / Mon 19:00 PT
  '2026-12-01T08:30:00Z', // 09:30 WAT
  '2026-12-01T11:09:00Z', // 12:09 WAT / 03:09 PT (the live re-check)
  '2026-12-01T15:00:00Z', // 16:00 WAT / 07:00 PT
  '2026-12-01T17:20:00Z', // 18:20 WAT / 09:20 PT
  '2026-12-01T21:00:00Z', // 22:00 WAT / 13:00 PT
  '2026-12-02T01:30:00Z', // 02:30 WAT / 17:30 PT
];

for (const iso of TIMES) {
  test(`brief agrees with itself at ${iso}`, () => {
    const b = briefAt(iso);
    const dir = `${b.outgoingShift.name} → ${b.incomingShift.name}`;
    const g = b.ghostHours;
    const cost = b.handoffCost;

    // Full demo story in either direction.
    assert.ok(g.lanes.length >= 6, `${dir}: ${g.lanes.length} lanes`);
    assert.ok(b.finishThese.length >= 1, `${dir}: no Finish`);
    assert.ok(b.doNotReopen.length >= 1, `${dir}: no Leave closed`);
    assert.equal(b.agedBlockers.length, 2, `${dir}: blockers`);

    // The night belongs to the incoming city, labelled in its zone.
    assert.equal(g.window.sleeper, b.incomingShift.name);
    assert.equal(cost.sinceTz, b.incomingShift.timezone);
    const zone = ZONE[cost.sinceTz];

    // One figure for last night.
    assert.equal(cost.nightHours, g.totals.waitedHours);
    assert.ok(b.handoff.text.includes(`Since ${cost.sinceLocal} ${zone}: ${cost.hours} h waited`), b.handoff.text);

    // Blocker ages: same number on the card data, the note, the next move and Rovo.
    const top = b.agedBlockers[0];
    assert.match(top.sinceLabel, new RegExp(`^since \\d\\d:\\d\\d ${zone}$`));
    assert.ok(b.handoff.text.includes(`blocked ${top.ageHours}h, ${top.sinceLabel}`));
    assert.ok(g.nextMove.text.includes(`blocked ${top.ageHours}h`), g.nextMove.text);
    const rovo = presentBriefForRovo(b);
    assert.equal(rovo.agedBlockers[0].blockedFor, top.ageLabel);

    // One weekly total for the receipt, the tax card and Rovo.
    assert.equal(b.receipt.hoursLost, b.timeZoneTax.weekHours);
    assert.equal(rovo.timeZoneTax.hoursThisWeek, b.timeZoneTax.weekHours);
    assert.equal(rovo.handoffCost.hoursWaited, cost.hours);
    assert.equal(rovo.agedBlockers[0].say, `${top.ageLabel}, ${top.sinceLabel}`);
    assert.ok(rovo.handoffCost.say.includes(`${cost.nightHours} h overnight; ${cost.hours} h since ${cost.sinceLocal} ${zone}`));
    const weekRows = b.timeZoneTax.tickets.filter((t) => t.hoursThisWeek > 0).length;
    assert.equal(rovo.timeZoneTax.tickets.length, weekRows);
  });
}

test('both directions are covered', () => {
  const dirs = new Set(TIMES.map((iso) => briefAt(iso).incomingShift.name));
  assert.deepEqual([...dirs].sort(), ['Lagos', 'San Francisco']);
});
