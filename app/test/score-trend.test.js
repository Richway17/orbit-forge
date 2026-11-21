'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { computeHandoffScore, combineHandoffScore, taxQualityScore } = require('../src/brief/score');
const { recentWeekdays, buildDemoTrend, summarizeTrend } = require('../src/brief/trend');
const { acceptBaton, attachScore } = require('../src/brief/service');

const NOW = new Date('2026-11-20T22:00:00.000Z');

const readiness = {
  score: 84,
  label: 'Strong',
  breakdown: [
    { key: 'blockersFlagged', name: 'Blockers flagged', points: 35, max: 35 },
    { key: 'notesWritten', name: 'Notes written', points: 40, max: 40 },
    { key: 'staleItems', name: 'Stale items', points: 9, max: 25 },
  ],
};

const receipt = { hoursLost: 158, hoursSaved: 174 };

describe('taxQualityScore', () => {
  it('is 100 when overnight answers cover the week’s tax', () => {
    assert.equal(taxQualityScore({ receipt }), 100);
    assert.ok(taxQualityScore({ receipt: { hoursLost: 158, hoursSaved: 80 } }) < 100);
  });
});

describe('combineHandoffScore', () => {
  it('is provisional at 90 while awaiting the incoming shift', () => {
    const result = combineHandoffScore({
      readiness,
      receipt,
      incomingName: 'San Francisco',
    });
    assert.equal(result.score, 90);
    assert.equal(result.label, 'Strong');
    assert.equal(result.validated, false);
    assert.equal(result.statusCopy, 'Provisional — awaiting San Francisco');
    assert.equal(result.breakdown[0].points, 38);
    assert.equal(result.breakdown[1].points, 25);
  });

  it('rises to 93 when San Francisco confirms the baton', () => {
    const result = combineHandoffScore({
      readiness,
      receipt,
      baton: { verdict: 'confirmed', incomingShift: { name: 'San Francisco' } },
    });
    assert.equal(result.score, 93);
    assert.equal(result.validated, true);
    assert.equal(result.statusCopy, 'Validated by San Francisco');
  });

  it('drops when the incoming shift flags the handover', () => {
    const result = combineHandoffScore({
      readiness,
      receipt,
      baton: { verdict: 'flagged', incomingShift: { name: 'San Francisco' } },
    });
    assert.equal(result.score, 71);
    assert.equal(result.label, 'Steady');
    assert.equal(result.statusCopy, 'Flagged by San Francisco');
  });
});

describe('two-week trend', () => {
  it('lists 10 Lagos weekdays ending Friday 20 November and improves toward today', () => {
    const days = recentWeekdays(NOW, 'Africa/Lagos', 10);
    assert.equal(days.length, 10);
    assert.equal(days[0].date, '2026-11-09');
    assert.equal(days[days.length - 1].date, '2026-11-20');
    const points = buildDemoTrend({ now: NOW, todayScore: 90, todayVerdict: null });
    assert.equal(points[0].score, 62);
    assert.equal(points[points.length - 1].score, 90);
    assert.equal(points[points.length - 1].seeded, true);
    const summary = summarizeTrend(points, { simulated: true });
    assert.equal(summary.headline, 'Handoffs improving 62 → 90.');
    assert.match(summary.disclaimer, /Demo handoff scores are reconstructed/);
  });
});

describe('acceptBaton records a verdict on the score', () => {
  function memoryKvs(seed = {}) {
    const store = { ...seed };
    return {
      get: async (key) => (Object.prototype.hasOwnProperty.call(store, key) ? store[key] : undefined),
      set: async (key, value) => {
        store[key] = value;
      },
      _store: store,
    };
  }

  const brief = {
    projectKey: 'SUN',
    outgoingShift: { id: 'lagos', name: 'Lagos', endedAt: '2026-11-20T17:00:00.000Z' },
    incomingShift: { id: 'us-west', name: 'San Francisco' },
    finishThese: [{ key: 'SUN-1', reasons: ['Ready'] }],
    agedBlockers: [{ key: 'SUN-8' }],
    first15: [],
    doNotReopen: [],
    handoffScore: readiness,
    timeZoneTax: { simulated: true, totalHours: 157.6 },
    receipt: receipt,
  };

  it('stores confirmed on the baton and updates today’s trend', async () => {
    const kvs = memoryKvs({ 'brief:SUN': brief });
    const result = await acceptBaton({
      kvs,
      projectKey: 'SUN',
      brief: { ...brief },
      accountId: 'abc',
      displayName: 'Alex Chen',
      now: NOW,
      verdict: 'confirmed',
    });
    assert.equal(result.baton.verdict, 'confirmed');
    assert.equal(result.brief.handoffScore.score, 93);
    assert.equal(result.brief.handoffScore.validated, true);
    const trend = result.brief.handoffScore.trend;
    assert.equal(trend.points[trend.points.length - 1].score, 93);
    assert.equal(trend.points[trend.points.length - 1].verdict, 'confirmed');
  });
});
