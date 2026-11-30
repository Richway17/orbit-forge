'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SHIFTS } = require('../src/brief/shifts');
const { summarizeOvernight, buildQuestion } = require('../src/questions/queue');
const { buildDemoQuestions } = require('../src/questions/demo');

const brief = {
  projectKey: 'SUN',
  outgoingShift: { id: 'us-west', name: 'San Francisco', timezone: 'America/Los_Angeles', start: '09:00', end: '18:00' },
  incomingShift: { id: 'lagos', name: 'Lagos', timezone: 'Africa/Lagos', start: '09:00', end: '18:00' },
  doNotReopen: [
    { issueKey: 'SUN-5', summary: 'Pick an API version', quote: 'Decision: we are staying on API v2 — do not reopen.' },
    { issueKey: 'SUN-6', summary: 'Keep the dark brief theme', quote: 'Decision: the Orbit brief stays dark in both Jira themes — do not reopen.' },
  ],
  finishThese: [{ key: 'SUN-2', summary: 'Typography tokens', reasons: ['Marked for handoff'] }],
  agedBlockers: [],
  first15: [],
};

describe('seeded overnight answers use the current clock', () => {
  const seededAt = new Date('2026-11-28T11:00:00.000Z'); // Saturday: next SF weekday morning is Monday
  const monday = new Date('2026-11-30T11:18:00.000Z'); // Monday 12:18 WAT

  it('a weekend seed no longer credits the weekend on Monday', () => {
    const stale = buildDemoQuestions(brief, { now: seededAt, shifts: DEFAULT_SHIFTS });
    // simulate a record stored before the demo flag existed
    const legacy = stale.map(({ demo, ...rest }) => rest);
    const atSeed = summarizeOvernight(stale, { brief, shifts: DEFAULT_SHIFTS, now: seededAt });
    assert.ok(atSeed.hoursSaved > 100, `seed-time figure is weekend-sized (${atSeed.hoursSaved})`);

    const fresh = buildDemoQuestions(brief, { now: monday, shifts: DEFAULT_SHIFTS });
    const expected = summarizeOvernight(fresh, { brief, shifts: DEFAULT_SHIFTS, now: monday }).hoursSaved;
    for (const records of [stale, legacy]) {
      const live = summarizeOvernight(records, { brief, shifts: DEFAULT_SHIFTS, now: monday });
      assert.equal(live.hoursSaved, expected);
      assert.equal(live.hoursSaved, 17);
      assert.equal(live.headline, '3 of 4 answered, 17 waiting hours saved.');
      assert.ok(live.questions.every((q) => q.deliverAt === '2026-11-30T17:00:00.000Z'));
    }
  });

  it('a real question keeps the hours saved when it was answered', () => {
    const real = buildQuestion({
      id: 'q-real', projectKey: 'SUN', question: 'Is the v2 API final?', brief, shifts: DEFAULT_SHIFTS, now: seededAt,
      result: { status: 'answered', answer: 'Yes', citations: ['SUN-5'] },
    });
    const live = summarizeOvernight([real], { brief, shifts: DEFAULT_SHIFTS, now: monday });
    assert.equal(live.questions[0].hoursSaved, real.hoursSaved);
    assert.ok(real.hoursSaved > 40);
  });

  it('does not change stored records', () => {
    const stale = buildDemoQuestions(brief, { now: seededAt, shifts: DEFAULT_SHIFTS });
    const before = JSON.stringify(stale);
    summarizeOvernight(stale, { brief, shifts: DEFAULT_SHIFTS, now: monday });
    assert.equal(JSON.stringify(stale), before);
  });
});
