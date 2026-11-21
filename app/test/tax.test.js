'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SHIFTS } = require('../src/brief/shifts');
const { computeTicketTax, computeProjectTax, atLocal, formatHours } = require('../src/tax/compute');
const { buildDemoTaxHistory } = require('../src/tax/demo');

const NOW = new Date('2026-11-20T22:00:00.000Z');

describe('computeTicketTax', () => {
  it('counts only off-shift weekday hours while waiting on San Francisco', () => {
    // Lagos closed Thu 18:00 WAT (17:00 UTC). Ticket waits for SF until Fri 09:00 PT (17:00 UTC Friday).
    const result = computeTicketTax({
      events: [
        { at: '2026-11-19T17:00:00.000Z', type: 'comment', actorZone: 'Africa/Lagos', waitingOn: 'America/Los_Angeles', to: 'In Progress' },
      ],
      shifts: DEFAULT_SHIFTS,
      now: new Date('2026-11-20T17:00:00.000Z'),
    });
    assert.equal(result.hours, 15);
    assert.equal(result.waitingOn, 'San Francisco');
  });

  it('does not count hours the needed city was awake', () => {
    // Waiting during the SF shift only.
    const result = computeTicketTax({
      events: [
        { at: '2026-11-19T17:00:00.000Z', type: 'comment', waitingOn: 'America/Los_Angeles', to: 'In Progress' },
      ],
      shifts: DEFAULT_SHIFTS,
      now: new Date('2026-11-20T02:00:00.000Z'),
    });
    assert.equal(result.hours, 0);
  });

  it('excludes weekend hours from the tax', () => {
    const result = computeTicketTax({
      events: [
        { at: '2026-11-20T17:00:00.000Z', type: 'comment', actorZone: 'Africa/Lagos', waitingOn: 'America/Los_Angeles', to: 'In Progress' },
      ],
      shifts: DEFAULT_SHIFTS,
      now: new Date('2026-11-23T17:00:00.000Z'), // Monday 09:00 PT
    });
    // Fri 17:00–Sat 02:00 SF is awake (0). Sat–Sun excluded. Mon 02:00–17:00 SF off = 15h.
    assert.equal(result.hours, 15);
  });

  it('stops counting after a locked decision clears waitingOn', () => {
    const result = computeTicketTax({
      events: [
        { at: '2026-11-18T10:00:00.000Z', type: 'created', waitingOn: 'Africa/Lagos', to: 'In Progress' },
        { at: '2026-11-18T13:00:00.000Z', type: 'comment', waitingOn: null, to: 'To Do' },
      ],
      shifts: DEFAULT_SHIFTS,
      now: NOW,
    });
    assert.ok(result.hours < 5, `expected a short tax before the lock, got ${result.hours}`);
  });

  it('does not count a person’s own overnight as time-zone tax', () => {
    const result = computeTicketTax({
      events: [
        { at: '2026-11-18T08:30:00.000Z', type: 'created', actorZone: 'Africa/Lagos', to: 'In Progress' },
      ],
      shifts: DEFAULT_SHIFTS,
      now: NOW,
    });
    assert.equal(result.hours, 0);
  });

  it('does not count a done ticket after it is resolved', () => {
    const result = computeTicketTax({
      events: [
        { at: '2026-11-16T08:00:00.000Z', type: 'created', waitingOn: 'America/Los_Angeles', to: 'In Progress' },
        { at: '2026-11-16T18:00:00.000Z', type: 'status', to: 'Done' },
      ],
      shifts: DEFAULT_SHIFTS,
      now: NOW,
    });
    assert.ok(result.hours < 15);
  });
});

describe('demo tax histories', () => {
  it('gives the staging-cert ticket a multi-day tax around a working week', () => {
    const history = buildDemoTaxHistory('blocker-certs', NOW);
    assert.equal(history.source, 'demo');
    assert.match(history.disclaimer, /cannot backdate changelog/i);
    const result = computeTicketTax({ events: history.events, shifts: DEFAULT_SHIFTS, now: NOW });
    assert.ok(result.hours >= 24, `expected a substantial tax, got ${result.hours}`);
    assert.ok(result.hours >= 28 && result.hours <= 40, `expected ~31h, got ${result.hours}`);
    assert.equal(result.waitingOn, 'San Francisco');
  });

  it('rolls demo tickets into a project total with an honest disclaimer', () => {
    const slugs = [
      'almost-review',
      'almost-progress',
      'almost-queue',
      'almost-auth',
      'decision-api',
      'decision-theme',
      'blocker-copy',
      'blocker-certs',
      'quiet',
    ];
    const issues = slugs.map((slug, i) => ({
      key: `SUN-${i + 1}`,
      summary: slug,
      taxHistory: buildDemoTaxHistory(slug, NOW),
      status: { name: 'In Progress' },
    }));
    const tax = computeProjectTax({ issues, shifts: DEFAULT_SHIFTS, now: NOW });
    assert.equal(tax.simulated, true);
    assert.match(tax.disclaimer, /Demo history is reconstructed/);
    assert.ok(tax.totalHours >= 40, `expected a memorable team total, got ${tax.totalHours}`);
    assert.match(tax.headline, /lost \d+ hours to the time-zone gap/);
    const certs = tax.tickets.find((row) => row.key === 'SUN-8');
    assert.ok(certs);
    assert.ok(certs.days.length >= 3);
    assert.ok(certs.days.some((day) => day.tax.length));
    assert.equal(formatHours(1), '1 hour');
  });
});

describe('atLocal', () => {
  it('maps 18:00 Lagos to 17:00 UTC', () => {
    const instant = atLocal('Africa/Lagos', 2026, 11, 19, 18, 0);
    assert.equal(instant.toISOString(), '2026-11-19T17:00:00.000Z');
  });

  it('maps 09:00 San Francisco in November to 17:00 UTC', () => {
    const instant = atLocal('America/Los_Angeles', 2026, 11, 20, 9, 0);
    assert.equal(instant.toISOString(), '2026-11-20T17:00:00.000Z');
  });
});
