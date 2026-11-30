'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeProjectKey,
  requireProjectKey,
  normalizeIssueKey,
  requireIssueKey,
  requirePropertyKey,
  projectSearchJql,
  normalizeQuestion,
  normalizeVerdict,
  normalizeReason,
  QUESTION_MAX,
} = require('../src/lib/validate');
const { projectFrom } = require('../src/lib/context');
const { sanitizeShifts, DEFAULT_SHIFTS } = require('../src/brief/shifts');
const { askOvernight } = require('../src/questions/ask');
const { acceptBaton } = require('../src/brief/service');

describe('project and issue keys', () => {
  it('accepts standard Jira Cloud project keys and rejects JQL fragments', () => {
    assert.equal(normalizeProjectKey('sun'), 'SUN');
    assert.equal(normalizeProjectKey('  ENG10  '), 'ENG10');
    assert.equal(normalizeProjectKey('SUN OR project = ENG'), null);
    assert.equal(normalizeProjectKey("SUN\"; CREATE"), null);
    assert.equal(normalizeProjectKey('S'), null);
    assert.equal(normalizeProjectKey('THISISAKEYTOOLONG'), null);
    assert.throws(() => requireProjectKey('SUN OR assignee is not EMPTY'), /valid Jira project key/);
  });

  it('quotes a validated project key in JQL so it cannot change the query', () => {
    assert.equal(
      projectSearchJql('sun'),
      'project = "SUN" AND (updated >= -3d OR labels = "relay-demo") ORDER BY updated DESC'
    );
    assert.throws(() => projectSearchJql('SUN OR project = ENG'), /valid Jira project key/);
  });

  it('accepts issue keys and rejects path fragments', () => {
    assert.equal(normalizeIssueKey('sun-8'), 'SUN-8');
    assert.equal(normalizeIssueKey('SUN-8/comment'), null);
    assert.equal(normalizeIssueKey('../SUN-8'), null);
    assert.throws(() => requireIssueKey('not a key'), /valid Jira issue key/);
  });

  it('allows only simple issue property keys', () => {
    assert.equal(requirePropertyKey('orbit-tax-history'), 'orbit-tax-history');
    assert.equal(requirePropertyKey('relay-baton'), 'relay-baton');
    assert.throws(() => requirePropertyKey('../secret'), /Invalid issue property key/);
    assert.throws(() => requirePropertyKey('relay/baton'), /Invalid issue property key/);
  });
});

describe('projectFrom prefers Jira context over a crafted payload', () => {
  it('uses the context project when the payload tries to retarget or inject', () => {
    const req = {
      payload: { projectKey: 'SUN OR project = ENG', issueKey: 'HAK-1' },
      context: { extension: { project: { key: 'SUN' }, issue: { key: 'sun-8' } } },
    };
    const got = projectFrom(req);
    assert.equal(got.projectKey, 'SUN');
    assert.equal(got.issueKey, 'SUN-8');
    assert.equal(got.projectKeyRejected, false);
  });

  it('rejects a standalone invalid payload key', () => {
    const got = projectFrom({ payload: { projectKey: 'SUN OR project = ENG' } });
    assert.equal(got.projectKey, null);
    assert.equal(got.projectKeyRejected, true);
  });
});

describe('overnight questions and baton verdicts', () => {
  it('trims questions and rejects empty or oversized text', () => {
    assert.equal(normalizeQuestion('  Is v2 final?  ').text, 'Is v2 final?');
    assert.equal(normalizeQuestion('').error, 'Please enter a question.');
    assert.match(normalizeQuestion('x'.repeat(QUESTION_MAX + 1)).error, /500 characters/);
  });

  it('allowlists baton verdicts and caps the reason', () => {
    assert.equal(normalizeVerdict('flagged'), 'flagged');
    assert.equal(normalizeVerdict('confirmed'), 'confirmed');
    assert.equal(normalizeVerdict('delete-everything'), 'confirmed');
    assert.equal(normalizeReason('  late  '), 'late');
    assert.equal(normalizeReason('r'.repeat(500)).length, 400);
  });

  it('askOvernight refuses an oversized question before writing to storage', async () => {
    const store = {};
    const kvs = {
      async get(key) { return store[key] || null; },
      async set(key, value) { store[key] = value; },
    };
    const result = await askOvernight({
      kvs,
      projectKey: 'SUN',
      question: 'x'.repeat(QUESTION_MAX + 1),
      brief: { projectKey: 'SUN' },
    });
    assert.match(result.error, /500 characters/);
    assert.equal(Object.keys(store).length, 0);
  });

  it('acceptBaton stores confirmed when an unknown verdict is sent', async () => {
    const store = {};
    const kvs = {
      async get(key) { return store[key] || null; },
      async set(key, value) { store[key] = value; },
    };
    const brief = {
      projectKey: 'SUN',
      outgoingShift: { id: 'lagos', name: 'Lagos', endedAt: '2026-11-20T17:00:00.000Z' },
      incomingShift: { id: 'us-west', name: 'San Francisco' },
      finishThese: [],
      doNotReopen: [],
      agedBlockers: [],
      timeZoneTax: { totalHours: 0, tickets: [], simulated: true },
      overnight: { hoursSaved: 0, answered: [], queued: [] },
      receipt: { hoursLost: 0, hoursSaved: 0 },
    };
    const result = await acceptBaton({
      kvs,
      projectKey: 'SUN',
      brief,
      accountId: 'abc',
      displayName: 'Alex Chen',
      verdict: 'not-a-verdict',
      reason: 'x'.repeat(10),
      now: new Date('2026-11-20T22:00:00.000Z'),
    });
    assert.equal(result.baton.verdict, 'confirmed');
  });
});

describe('sanitizeShifts', () => {
  it('accepts the default Lagos–San Francisco pair', () => {
    assert.deepEqual(sanitizeShifts(DEFAULT_SHIFTS), DEFAULT_SHIFTS);
  });

  it('rejects missing fields, unknown time zones, and oversized payloads', () => {
    assert.throws(() => sanitizeShifts([]), /At least one shift/);
    assert.throws(
      () => sanitizeShifts([{ id: 'lagos', name: 'Lagos', timezone: 'Not/AZone', start: '09:00', end: '18:00' }]),
      /Unknown time zone/
    );
    assert.throws(
      () => sanitizeShifts([{ id: 'ok', name: 'X', timezone: 'Africa/Lagos', start: '25:00', end: '18:00' }]),
      /Invalid time/
    );
    assert.throws(
      () => sanitizeShifts([DEFAULT_SHIFTS[0], { id: '../x', name: 'Nope', timezone: 'Africa/Lagos', start: '09:00', end: '18:00' }]),
      /short id/
    );
  });
});
