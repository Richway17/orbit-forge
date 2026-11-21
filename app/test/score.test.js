'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { computeHandoffScore, WEIGHTS } = require('../src/brief/score');
const { assembleBrief } = require('../src/brief/assemble');
const { DEFAULT_SHIFTS } = require('../src/brief/shifts');

describe('computeHandoffScore', () => {
  it('scores a quiet handoff at 100', () => {
    const result = computeHandoffScore({
      brief: { finishThese: [], doNotReopen: [], agedBlockers: [] },
      issues: [{ key: 'REL-9', summary: 'A brand new idea', statusCategory: 'new', labels: [] }],
    });
    assert.equal(result.score, 100);
    assert.equal(result.label, 'Strong');
    assert.equal(result.breakdown.length, 3);
    assert.equal(result.breakdown[0].points, WEIGHTS.blockersFlagged);
    assert.equal(result.breakdown[1].points, WEIGHTS.notesWritten);
    assert.equal(result.breakdown[2].points, WEIGHTS.staleItems);
  });

  it('gives full blocker points when every blocked issue is on the brief', () => {
    const result = computeHandoffScore({
      brief: {
        finishThese: [{ key: 'REL-1', reasons: ['Ready to merge'], score: 80 }],
        doNotReopen: [{ issueKey: 'REL-8', quote: 'stay on v2', source: 'comment' }],
        agedBlockers: [{ key: 'REL-5' }],
      },
      issues: [
        { key: 'REL-1', labels: ['relay-finish'] },
        { key: 'REL-5', labels: ['blocked', 'relay-aged'] },
      ],
    });
    const blockers = result.breakdown.find((row) => row.key === 'blockersFlagged');
    const notes = result.breakdown.find((row) => row.key === 'notesWritten');
    const stale = result.breakdown.find((row) => row.key === 'staleItems');
    assert.equal(blockers.points, 35);
    assert.equal(notes.points, 40);
    assert.equal(stale.points, 17);
    assert.equal(result.score, 92);
    assert.equal(result.label, 'Strong');
  });

  it('drops blocker points when a blocked issue is missing from the brief', () => {
    const result = computeHandoffScore({
      brief: { finishThese: [], doNotReopen: [], agedBlockers: [] },
      issues: [{ key: 'REL-5', labels: ['blocked'] }],
    });
    const blockers = result.breakdown.find((row) => row.key === 'blockersFlagged');
    assert.equal(blockers.points, 0);
    assert.match(blockers.detail, /0 of 1/);
  });

  it('is attached by assembleBrief', () => {
    const brief = assembleBrief({
      projectKey: 'SUN',
      issues: [],
      commentsByIssue: {},
      shifts: DEFAULT_SHIFTS,
      now: new Date('2026-11-20T17:10:00.000Z'),
    });
    assert.ok(brief.handoffScore);
    assert.equal(brief.handoffScore.score, 100);
    assert.equal(brief.outgoingShift.name, 'Lagos');
    assert.equal(brief.incomingShift.name, 'San Francisco');
  });
});
