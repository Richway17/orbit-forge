'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SHIFTS } = require('../src/brief/shifts');
const { assembleBrief, issueRoleOnBrief } = require('../src/brief/assemble');

const now = new Date('2026-11-20T17:10:00.000Z'); // just after Lagos close

const issues = [
  {
    key: 'REL-1',
    summary: 'Caption renderer polish',
    status: { name: 'In Review', statusCategory: { key: 'indeterminate' } },
    updated: '2026-11-20T16:00:00.000Z',
    labels: [],
    assignee: { displayName: 'Tolu', accountId: 'tolu' },
  },
  {
    key: 'REL-2',
    summary: 'Typography tokens',
    status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
    updated: '2026-11-20T15:30:00.000Z',
    labels: ['relay-finish'],
    assignee: { displayName: 'Tolu', accountId: 'tolu' },
  },
  {
    key: 'REL-8',
    summary: 'Pick an API version',
    status: { name: 'To Do', statusCategory: { key: 'new' } },
    updated: '2026-11-20T12:00:00.000Z',
    labels: [],
    assignee: { displayName: 'Tolu', accountId: 'tolu' },
  },
  {
    key: 'REL-5',
    summary: 'Waiting on copy from the client',
    status: { name: 'Blocked', statusCategory: { key: 'indeterminate' } },
    updated: '2026-11-20T04:00:00.000Z',
    labels: [],
    assignee: { displayName: 'Tolu', accountId: 'tolu' },
  },
  {
    key: 'REL-9',
    summary: 'A brand new idea',
    status: { name: 'To Do', statusCategory: { key: 'new' } },
    updated: '2026-11-20T16:50:00.000Z',
    labels: [],
  },
];

const commentsByIssue = {
  'REL-1': [{ created: '2026-11-20T16:30:00.000Z', body: 'Ready for Alex to merge.' }],
  'REL-8': [
    {
      created: '2026-11-20T12:05:00.000Z',
      author: { displayName: 'Tolu' },
      body: 'Decision: we are staying on API v2 — do not reopen.',
    },
  ],
};

describe('assembleBrief', () => {
  const brief = assembleBrief({
    projectKey: 'REL',
    issues,
    commentsByIssue,
    shifts: DEFAULT_SHIFTS,
    now,
    source: 'jira',
  });

  it('builds a four-section baton with a headline', () => {
    assert.equal(brief.projectKey, 'REL');
    assert.equal(brief.outgoingShift.id, 'lagos');
    assert.equal(brief.incomingShift.id, 'us-west');
    assert.ok(brief.finishThese.length >= 2);
    assert.ok(brief.doNotReopen.length >= 1);
    assert.ok(brief.agedBlockers.length >= 1);
    assert.ok(brief.first15.length >= 3);
    assert.match(brief.headline, /almost finished/i);
    assert.match(brief.headline, /should not reopen/i);
    assert.match(brief.headline, /aged overnight/i);
  });

  it('does not put a plain To Do ticket on Finish these', () => {
    assert.equal(brief.finishThese.some((item) => item.key === 'REL-9'), false);
  });

  it('quotes the locked decision', () => {
    const lock = brief.doNotReopen.find((item) => item.issueKey === 'REL-8');
    assert.ok(lock);
    assert.match(lock.quote, /API v2/);
  });

  it('lists Tolu once under ping when awake', () => {
    assert.equal(brief.pingWhenAwake.length, 1);
    assert.equal(brief.pingWhenAwake[0].displayName, 'Tolu');
  });

  it('starts the first 15 minutes with almost-done work', () => {
    assert.equal(brief.first15[0].action.includes('Finish this'), true);
  });

  it('returns a quiet headline when there is nothing to pass', () => {
    const quiet = assembleBrief({ projectKey: 'REL', issues: [], now, shifts: DEFAULT_SHIFTS });
    assert.match(quiet.headline, /Quiet handoff/);
    assert.equal(quiet.finishThese.length, 0);
  });
});

describe('issueRoleOnBrief', () => {
  const brief = assembleBrief({ projectKey: 'REL', issues, commentsByIssue, shifts: DEFAULT_SHIFTS, now });

  it('marks an almost-done ticket as Finish this', () => {
    const role = issueRoleOnBrief(brief, 'REL-1');
    assert.equal(role.role, 'finish');
    assert.equal(role.label, 'Finish this');
  });

  it('marks a locked decision as Do not reopen', () => {
    const role = issueRoleOnBrief(brief, 'REL-8');
    assert.equal(role.role, 'decision');
  });

  it('marks a stale blocker', () => {
    const role = issueRoleOnBrief(brief, 'REL-5');
    assert.equal(role.role, 'blocker');
  });

  it('says when a ticket is not on the brief', () => {
    const role = issueRoleOnBrief(brief, 'REL-9');
    assert.equal(role.role, 'none');
  });
});

describe('assembleBrief handoff score and shift names', () => {
  it('names San Francisco as the incoming shift and includes a score', () => {
    const brief = assembleBrief({
      projectKey: 'REL',
      issues,
      commentsByIssue,
      shifts: DEFAULT_SHIFTS,
      now,
    });
    assert.equal(brief.incomingShift.name, 'San Francisco');
    assert.equal(brief.outgoingShift.name, 'Lagos');
    assert.ok(brief.handoffScore);
    assert.equal(typeof brief.handoffScore.score, 'number');
    assert.ok(Array.isArray(brief.handoffScore.breakdown));
  });
});

describe('doNotReopen and aged-blocker age', () => {
  it('lists each locked decision once when a label and a quote both exist', () => {
    const now = new Date('2026-11-20T22:19:00.000Z');
    const brief = assembleBrief({
      projectKey: 'SUN',
      issues: [
        {
          key: 'SUN-5',
          summary: 'Pick an API version',
          labels: ['do-not-reopen'],
          status: { name: 'To Do', statusCategory: { key: 'new' } },
          updated: now.toISOString(),
        },
        {
          key: 'SUN-6',
          summary: 'Keep the dark brief theme',
          labels: ['do-not-reopen'],
          status: { name: 'To Do', statusCategory: { key: 'new' } },
          updated: now.toISOString(),
        },
      ],
      commentsByIssue: {
        'SUN-5': [{ body: 'Decision: we are staying on API v2 — do not reopen.' }],
        'SUN-6': [{ body: 'Decision: the Orbit brief stays dark in both Jira themes — do not reopen.' }],
      },
      shifts: DEFAULT_SHIFTS,
      now,
    });
    const keys = brief.doNotReopen.map((row) => row.issueKey).sort();
    assert.deepEqual(keys, ['SUN-5', 'SUN-6']);
    assert.equal(brief.doNotReopen.length, 2);
    assert.ok(brief.doNotReopen.every((row) => row.quote));
  });

  it('reports Blocked 14h from a relay-blocked-since stamp, not the live updated time', () => {
    const now = new Date('2026-11-20T23:00:00.000Z');
    const brief = assembleBrief({
      projectKey: 'SUN',
      issues: [
        {
          key: 'SUN-7',
          summary: 'Waiting on copy from the client',
          labels: ['blocked', 'relay-aged'],
          status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
          updated: now.toISOString(),
        },
      ],
      commentsByIssue: {
        'SUN-7': [{ body: 'Blocked on client copy.\nrelay-blocked-since: 2026-11-20T09:00:00.000Z' }],
      },
      shifts: DEFAULT_SHIFTS,
      now,
    });
    assert.equal(brief.agedBlockers.length, 1);
    assert.equal(brief.agedBlockers[0].ageHours, 14);
    assert.equal(brief.agedBlockers[0].ageLabel, 'Blocked 14h');
    assert.equal(brief.agedBlockers[0].reason, 'Blocked 14h');
  });
});
