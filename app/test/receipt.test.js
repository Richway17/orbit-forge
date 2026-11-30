'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SHIFTS } = require('../src/brief/shifts');
const { computeProjectTax } = require('../src/tax/compute');
const { buildDemoTaxHistory } = require('../src/tax/demo');
const { weekRange, enrichTax, computeWeeklyReceipt } = require('../src/tax/receipt');
const { summarizeOvernight, buildQuestion } = require('../src/questions/queue');
const { buildDemoQuestions } = require('../src/questions/demo');

const NOW = new Date('2026-11-20T22:00:00.000Z');

const SLUGS = [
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

function demoTax(now = NOW) {
  const issues = SLUGS.map((slug, i) => ({
    key: `SUN-${i + 1}`,
    summary: slug,
    taxHistory: buildDemoTaxHistory(slug, NOW),
    status: { name: 'In Progress' },
  }));
  return computeProjectTax({ issues, shifts: DEFAULT_SHIFTS, now });
}

describe('weekRange', () => {
  it('opens the week at Monday 00:00 Lagos and labels through today', () => {
    const week = weekRange(NOW, 'Africa/Lagos');
    assert.equal(week.start.toISOString(), '2026-11-15T23:00:00.000Z');
    assert.equal(week.label, '16–20 November 2026');
    assert.equal(week.through.toISOString(), NOW.toISOString());
  });
});

describe('computeWeeklyReceipt', () => {
  it('bills this week’s hours lost, overnight hours saved, and near-misses', () => {
    const tax = enrichTax(demoTax(NOW), { shifts: DEFAULT_SHIFTS, now: NOW });
    const brief = {
      projectKey: 'SUN',
      outgoingShift: DEFAULT_SHIFTS[0],
      incomingShift: DEFAULT_SHIFTS[1],
      doNotReopen: [
        { issueKey: 'SUN-5', summary: 'Pick an API version', quote: 'Decision: we are staying on API v2 — do not reopen.' },
        { issueKey: 'SUN-6', summary: 'Keep the dark brief theme', quote: 'Decision: the Orbit brief stays dark in both Jira themes — do not reopen.' },
      ],
      finishThese: [
        { key: 'SUN-2', summary: 'Typography tokens', reasons: ['Tolu: Almost there. Please finish these typography tokens first thing in San Francisco.'] },
      ],
    };
    const records = buildDemoQuestions(brief, { now: NOW, shifts: DEFAULT_SHIFTS });
    const overnight = summarizeOvernight(records, { brief, shifts: DEFAULT_SHIFTS, now: NOW });
    const receipt = computeWeeklyReceipt({ tax, overnight, shifts: DEFAULT_SHIFTS, now: NOW });

    assert.equal(receipt.weekLabel, '16–20 November 2026');
    assert.equal(receipt.cityPair, 'Lagos → San Francisco');
    assert.equal(receipt.hoursLost, 157.6);
    assert.equal(receipt.hoursLost, tax.weekHours);
    assert.equal(receipt.hoursSaved, 174);
    assert.match(receipt.headline, /157.6 h lost to the time-zone gap, 174 h saved by overnight answers/);
    assert.equal(receipt.simulated, true);
    assert.match(receipt.disclaimer, /Demo history is reconstructed/);

    const cert = receipt.nearMisses.find((row) => row.key === 'SUN-8');
    assert.ok(cert, 'expected a near-miss on the staging cert');
    assert.equal(cert.copy, 'Alex was online 80 min after the handoff');

    const tickets = tax.tickets;
    const sun8 = tickets.find((row) => row.key === 'SUN-8');
    assert.equal(sun8.overlap.copy, '4 h left to move SUN-8 while Alex is still awake');
    assert.ok(!Object.prototype.hasOwnProperty.call(sun8, 'slices'));
    assert.ok(!Object.prototype.hasOwnProperty.call(sun8, 'events'));
    assert.ok(Object.prototype.hasOwnProperty.call(sun8, 'handoffAt'));
  });
});

describe('buildQuestion hours saved remains clock-injectable', () => {
  it('still attributes Friday-night answers to Lagos Monday morning', () => {
    const question = buildQuestion({
      question: 'Is the v2 API final?',
      brief: { outgoingShift: DEFAULT_SHIFTS[0], incomingShift: DEFAULT_SHIFTS[1] },
      shifts: DEFAULT_SHIFTS,
      now: NOW,
      result: { status: 'answered', answer: 'Yes.', citations: [] },
    });
    assert.equal(question.hoursSaved, 58);
  });
});
