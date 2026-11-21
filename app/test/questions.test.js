'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SHIFTS, LAGOS_SHIFT } = require('../src/brief/shifts');
const { answerQuestion } = require('../src/questions/answer');
const { nextWeekdayShiftStart, hoursUntil, summarizeOvernight, buildQuestion } = require('../src/questions/queue');
const { buildDemoQuestions } = require('../src/questions/demo');
const { suggestUnblocker, DEFAULT_PEOPLE } = require('../src/tax/compute');

const NOW = new Date('2026-11-20T22:00:00.000Z');

const brief = {
  projectKey: 'SUN',
  outgoingShift: { id: 'lagos', name: 'Lagos', timezone: 'Africa/Lagos', start: '09:00', end: '18:00' },
  incomingShift: { id: 'us-west', name: 'San Francisco', timezone: 'America/Los_Angeles', start: '09:00', end: '18:00' },
  doNotReopen: [
    { issueKey: 'SUN-5', summary: 'Pick an API version', quote: 'Decision: we are staying on API v2 — do not reopen.' },
    { issueKey: 'SUN-6', summary: 'Keep the dark brief theme', quote: 'Decision: the Orbit brief stays dark in both Jira themes — do not reopen.' },
  ],
  finishThese: [
    { key: 'SUN-2', summary: 'Typography tokens', reasons: ['Tolu: Almost there. Please finish these typography tokens first thing in San Francisco.'] },
  ],
  agedBlockers: [
    { key: 'SUN-7', summary: 'Waiting on copy from the client', reason: 'Blocked 14h' },
  ],
  first15: [],
};

describe('answerQuestion', () => {
  it('answers a locked decision with the issue key as a citation', () => {
    const result = answerQuestion('Is the v2 API final?', { brief });
    assert.equal(result.status, 'answered');
    assert.match(result.answer, /decided/i);
    assert.ok(result.citations.some((c) => c.key === 'SUN-5'));
  });

  it('answers the theme question from the locked decision', () => {
    const result = answerQuestion('Should the brief follow Jira’s light theme?', { brief });
    assert.equal(result.status, 'answered');
    assert.ok(result.citations.some((c) => c.key === 'SUN-6'));
  });

  it('answers an almost-done question from Finish these', () => {
    const result = answerQuestion('What’s left on typography tokens?', { brief });
    assert.equal(result.status, 'answered');
    assert.ok(result.citations.some((c) => c.key === 'SUN-2'));
  });

  it('queues a question with no evidence on the brief', () => {
    const result = answerQuestion('Has legal signed off on the terms of service?', { brief });
    assert.equal(result.status, 'queued');
    assert.equal(result.answer, null);
  });
});

describe('nextWeekdayShiftStart', () => {
  it('skips the weekend and lands on Monday morning in Lagos', () => {
    const start = nextWeekdayShiftStart(LAGOS_SHIFT, NOW);
    assert.equal(start.toISOString(), '2026-11-23T08:00:00.000Z');
  });
});

describe('demo overnight questions', () => {
  it('seeds three answered questions and one queued for Lagos morning', () => {
    const records = buildDemoQuestions(brief, { now: NOW, shifts: DEFAULT_SHIFTS });
    const answered = records.filter((item) => item.status === 'answered');
    const queued = records.filter((item) => item.status === 'queued');
    assert.equal(answered.length, 3);
    assert.equal(queued.length, 1);
    assert.equal(queued[0].waitingFor, 'Lagos');
    assert.match(queued[0].question, /legal/i);
    const summary = summarizeOvernight(records, { brief, shifts: DEFAULT_SHIFTS, now: NOW });
    assert.equal(summary.answeredCount, 3);
    assert.equal(summary.queuedCount, 1);
    assert.equal(summary.hoursSaved, 58 * 3);
    assert.match(summary.headline, /3 of 4 answered/);
    assert.match(summary.headline, /174 hours waiting hours saved|174 waiting hours saved/);
  });

  it('records hours saved only when a question is answered now', () => {
    const result = answerQuestion('Is the v2 API final?', { brief });
    const record = buildQuestion({
      id: 'q-test',
      projectKey: 'SUN',
      question: 'Is the v2 API final?',
      brief,
      shifts: DEFAULT_SHIFTS,
      now: NOW,
      result,
    });
    assert.equal(record.status, 'answered');
    assert.equal(record.hoursSaved, hoursUntil(nextWeekdayShiftStart(LAGOS_SHIFT, NOW), NOW));
    assert.equal(record.hoursSaved, 58);
  });
});

describe('suggestUnblocker', () => {
  it('marks Alex as awake now when waiting on San Francisco at 14:00 PT', () => {
    const suggestion = suggestUnblocker(
      { waitingOn: 'San Francisco' },
      { shifts: DEFAULT_SHIFTS, now: NOW, people: DEFAULT_PEOPLE }
    );
    assert.equal(suggestion.displayName, 'Alex Chen');
    assert.equal(suggestion.awake, true);
    assert.equal(suggestion.status, 'awake now');
  });

  it('marks Tolu as asleep when waiting on Lagos at 23:00 WAT', () => {
    const suggestion = suggestUnblocker(
      { waitingOn: 'Lagos' },
      { shifts: DEFAULT_SHIFTS, now: NOW, people: DEFAULT_PEOPLE }
    );
    assert.equal(suggestion.displayName, 'Tolu Adebayo');
    assert.equal(suggestion.awake, false);
    assert.equal(suggestion.status, 'asleep');
  });
});
