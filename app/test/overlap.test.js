'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SHIFTS } = require('../src/brief/shifts');
const { computeProjectTax } = require('../src/tax/compute');
const { buildDemoTaxHistory } = require('../src/tax/demo');
const {
  formatSpan,
  computeOverlap,
  findNearMiss,
  liveOverlap,
} = require('../src/tax/overlap');

const NOW = new Date('2026-11-20T22:00:00.000Z');
const FORTY_SEVEN = new Date('2026-11-21T01:13:00.000Z');
const MISSED_80 = new Date('2026-11-21T03:20:00.000Z');

function certTicket(now = NOW) {
  const history = buildDemoTaxHistory('blocker-certs', NOW);
  const tax = computeProjectTax({
    issues: [{ key: 'SUN-8', summary: 'Staging certificate expired', taxHistory: history, status: { name: 'In Progress' } }],
    shifts: DEFAULT_SHIFTS,
    now,
  });
  return tax.tickets[0];
}

describe('formatSpan', () => {
  it('uses minutes under two hours and hours thereafter', () => {
    assert.equal(formatSpan(47 * 60 * 1000), '47 min');
    assert.equal(formatSpan(80 * 60 * 1000), '80 min');
    assert.equal(formatSpan(4 * 60 * 60 * 1000), '4 h');
    assert.equal(formatSpan((7 * 60 + 20) * 60 * 1000), '7 h 20 min');
  });
});

describe('computeOverlap', () => {
  it('counts down remaining awake time with an injected clock', () => {
    const ticket = certTicket(NOW);
    const atFour = computeOverlap(ticket, { shifts: DEFAULT_SHIFTS, now: NOW });
    assert.equal(atFour.state, 'open');
    assert.equal(atFour.copy, '4 h left to move SUN-8 while Alex is still awake');
    assert.equal(atFour.windowEnd, '2026-11-21T02:00:00.000Z');

    const atFortySeven = computeOverlap(ticket, { shifts: DEFAULT_SHIFTS, now: FORTY_SEVEN });
    assert.equal(atFortySeven.state, 'open');
    assert.equal(atFortySeven.copy, '47 min left to move SUN-8 while Alex is still awake');
    assert.equal(atFortySeven.minutesLeft, 47);
  });

  it('flips to a near-miss after the window closes', () => {
    const ticket = certTicket(NOW);
    const missed = computeOverlap(ticket, { shifts: DEFAULT_SHIFTS, now: MISSED_80 });
    assert.equal(missed.state, 'missed');
    assert.equal(missed.copy, 'Missed Alex: off shift since 18:00 PT, back 09:00 PT');
    assert.equal(missed.minutesAgo, 80);
  });

  it('reports a closed Lagos window as missed Tolu', () => {
    const history = buildDemoTaxHistory('almost-progress', NOW);
    const tax = computeProjectTax({
      issues: [{ key: 'SUN-2', summary: 'Typography tokens', taxHistory: history, status: { name: 'In Progress' } }],
      shifts: DEFAULT_SHIFTS,
      now: NOW,
    });
    const overlap = computeOverlap(tax.tickets[0], { shifts: DEFAULT_SHIFTS, now: NOW });
    assert.equal(overlap.state, 'missed');
    assert.equal(overlap.copy, 'Missed Tolu: off shift since 18:00 WAT, back 09:00 WAT');
  });
});

describe('liveOverlap', () => {
  it('recomputes copy from windowEnd as the injected clock moves', () => {
    const ticket = certTicket(NOW);
    const seed = computeOverlap(ticket, { shifts: DEFAULT_SHIFTS, now: NOW });
    const later = liveOverlap(seed, FORTY_SEVEN);
    assert.equal(later.state, 'open');
    assert.equal(later.copy, '47 min left to move SUN-8 while Alex is still awake');
    const closed = liveOverlap(seed, MISSED_80);
    assert.equal(closed.state, 'missed');
    assert.equal(closed.copy, 'Missed Alex: off shift since 18:00 PT');
  });
});

describe('findNearMiss', () => {
  it('records that Alex came online 80 min after the staging-cert handoff', () => {
    const ticket = certTicket(NOW);
    const miss = findNearMiss(ticket, { shifts: DEFAULT_SHIFTS, now: NOW });
    assert.ok(miss);
    assert.equal(miss.kind, 'came-online-after');
    assert.equal(miss.minutes, 80);
    assert.equal(miss.copy, 'Alex was online 80 min after the handoff');
    // Handoff Wed 16:40 WAT = 15:40 UTC; Alex starts 17:00 UTC.
    assert.equal(miss.handoffAt, '2026-11-18T15:40:00.000Z');
    assert.equal(miss.windowStart, '2026-11-18T17:00:00.000Z');
  });
});
