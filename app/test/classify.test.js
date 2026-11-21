'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  almostDoneScore,
  isAlmostDone,
  isAgedBlocker,
  classifyIssue,
} = require('../src/brief/classify');

const outgoingWindow = {
  start: new Date('2026-11-20T08:00:00.000Z'),
  end: new Date('2026-11-20T17:00:00.000Z'),
};
const now = new Date('2026-11-20T17:10:00.000Z');

const inProgress = {
  key: 'REL-1',
  summary: 'Caption renderer polish',
  status: { name: 'In Review', statusCategory: { key: 'indeterminate' } },
  updated: '2026-11-20T16:00:00.000Z',
  labels: [],
  assignee: { displayName: 'Tolu', accountId: 'tolu' },
};

describe('almost done', () => {
  it('scores a ticket in review, updated on the outgoing shift, with a recent comment', () => {
    const { score, reasons } = almostDoneScore(inProgress, {
      outgoingWindow,
      now,
      comments: [{ created: '2026-11-20T16:30:00.000Z', body: 'Ready for you tomorrow.' }],
    });
    assert.ok(score >= 40, `score was ${score}`);
    assert.ok(reasons.length >= 2);
    assert.equal(isAlmostDone(inProgress, { outgoingWindow, now, comments: [{ created: '2026-11-20T16:30:00.000Z' }] }), true);
  });

  it('does not treat a To Do ticket as almost done', () => {
    const todo = {
      key: 'REL-2',
      summary: 'New idea',
      status: { name: 'To Do', statusCategory: { key: 'new' } },
      updated: '2026-11-20T16:00:00.000Z',
      labels: [],
    };
    assert.equal(isAlmostDone(todo, { outgoingWindow, now }), false);
    assert.equal(almostDoneScore(todo, { outgoingWindow, now }).score, 0);
  });

  it('does not treat a Done ticket as almost done', () => {
    const done = {
      ...inProgress,
      key: 'REL-3',
      status: { name: 'Done', statusCategory: { key: 'done' } },
    };
    assert.equal(isAlmostDone(done, { outgoingWindow, now }), false);
  });

  it('accepts an explicit handoff label even without a review status', () => {
    const ticket = {
      key: 'REL-4',
      summary: 'Wrap the typography',
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
      updated: '2026-11-19T10:00:00.000Z',
      labels: ['relay-finish'],
    };
    assert.equal(isAlmostDone(ticket, { outgoingWindow, now }), true);
  });
});

describe('aged blockers', () => {
  it('flags a blocked ticket stale for more than 8 hours', () => {
    const blocked = {
      key: 'REL-5',
      summary: 'Waiting on copy',
      status: { name: 'Blocked', statusCategory: { key: 'indeterminate' } },
      updated: '2026-11-20T04:00:00.000Z',
      labels: [],
    };
    assert.equal(isAgedBlocker(blocked, { now }), true);
  });

  it('does not flag a blocker updated an hour ago', () => {
    const blocked = {
      key: 'REL-6',
      summary: 'Waiting on copy',
      status: { name: 'Blocked', statusCategory: { key: 'indeterminate' } },
      updated: '2026-11-20T16:00:00.000Z',
      labels: ['blocked'],
    };
    assert.equal(isAgedBlocker(blocked, { now }), false);
  });

  it('ignores done issues even if they are labelled blocked', () => {
    const blocked = {
      key: 'REL-7',
      summary: 'Was blocked',
      status: { name: 'Done', statusCategory: { key: 'done' } },
      updated: '2026-11-19T04:00:00.000Z',
      labels: ['blocked'],
    };
    assert.equal(isAgedBlocker(blocked, { now }), false);
  });
});

describe('classifyIssue', () => {
  it('returns finish for a high-scoring review ticket', () => {
    const result = classifyIssue(inProgress, {
      outgoingWindow,
      now,
      comments: [{ created: '2026-11-20T16:30:00.000Z', body: 'nits only' }],
    });
    assert.equal(result.role, 'finish');
    assert.equal(result.key, 'REL-1');
  });

  it('returns decision when a comment locks a choice and the ticket is otherwise quiet', () => {
    const issue = {
      key: 'REL-8',
      summary: 'API version',
      status: { name: 'To Do', statusCategory: { key: 'new' } },
      updated: '2026-11-20T12:00:00.000Z',
      labels: [],
    };
    const result = classifyIssue(issue, {
      outgoingWindow,
      now,
      comments: [{ body: 'Decision: stay on API v2. Do not reopen.', created: '2026-11-20T12:00:00.000Z' }],
    });
    assert.equal(result.role, 'decision');
    assert.equal(result.decisions.length, 1);
  });
});

describe('relay-aged label', () => {
  it('treats a newly updated blocked ticket with relay-aged as an aged blocker', () => {
    const blocked = {
      key: 'REL-10',
      summary: 'Waiting on copy',
      status: { name: 'Blocked', statusCategory: { key: 'indeterminate' } },
      updated: now.toISOString(),
      labels: ['relay-aged', 'blocked'],
    };
    assert.equal(isAgedBlocker(blocked, { now }), true);
  });
});
