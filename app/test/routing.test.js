'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SHIFTS } = require('../src/brief/shifts');
const { DEFAULT_PEOPLE } = require('../src/tax/compute');
const { isSimilar, buildKnowledgeIndex, knowledgeFor } = require('../src/routing/knowledge');
const { DEMO_CLOSED } = require('../src/routing/demo');
const { knowledgeForBrief, routeSubject, routeBrief, personAvailability, refreshSuggestion, personOnWaitingSide } = require('../src/routing/suggest');
const { buildDemoTaxHistory } = require('../src/tax/demo');
const { getOrCompileBrief, BRIEF_SCHEMA } = require('../src/brief/service');
const { presentBriefForRovo } = require('../src/actions');
const { alignPeopleOnBrief } = require('../src/routing/suggest');

const NOW = new Date('2026-11-20T22:00:00.000Z');
const ALEX = DEFAULT_PEOPLE.find((p) => p.displayName === 'Alex Chen');
const TOLU = DEFAULT_PEOPLE.find((p) => p.displayName === 'Tolu Adebayo');

describe('isSimilar', () => {
  it('matches staging certificate tickets', () => {
    assert.equal(isSimilar('Staging certificate expired', 'Renew staging TLS certificate'), true);
    assert.equal(isSimilar('Typography tokens', 'Heading typography tokens'), true);
    assert.equal(isSimilar('Staging certificate expired', 'Pick an API version'), false);
  });
});

describe('personAvailability', () => {
  it('marks Alex awake at 14:00 PT Friday and Tolu asleep until Monday', () => {
    const alex = personAvailability(ALEX, { shifts: DEFAULT_SHIFTS, now: NOW });
    const tolu = personAvailability(TOLU, { shifts: DEFAULT_SHIFTS, now: NOW });
    assert.equal(alex.state, 'awake');
    assert.equal(alex.copy, 'awake now');
    assert.equal(tolu.state, 'asleep');
    assert.match(tolu.copy, /wakes at 09:00 WAT \(in 58 h\)/);
  });
});

describe('routeSubject', () => {
  const knowledge = knowledgeForBrief({ issues: [], simulated: true });

  it('asks Alex, who is awake and closed 3 similar cert tickets', () => {
    const suggestion = routeSubject('Staging certificate expired', {
      knowledge,
      people: DEFAULT_PEOPLE,
      shifts: DEFAULT_SHIFTS,
      now: NOW,
    });
    assert.equal(suggestion.displayName, 'Alex Chen');
    assert.equal(suggestion.state, 'awake');
    assert.equal(suggestion.copy, 'Ask Alex, awake now, closed 3 similar tickets');
    assert.equal(suggestion.similarCount, 3);
  });

  it('asks Alex about client copy because he closed similar tickets and is awake', () => {
    const suggestion = routeSubject('Waiting on copy from the client', {
      knowledge,
      people: DEFAULT_PEOPLE,
      shifts: DEFAULT_SHIFTS,
      now: NOW,
    });
    assert.equal(suggestion.displayName, 'Alex Chen');
    assert.equal(suggestion.copy, 'Ask Alex, awake now, closed 2 similar tickets');
  });

  it('falls back to Tolu waking Monday when no one awake has knowledge', () => {
    const suggestion = routeSubject('Has legal signed off on the terms of service?', {
      knowledge,
      people: DEFAULT_PEOPLE,
      shifts: DEFAULT_SHIFTS,
      now: NOW,
    });
    assert.equal(suggestion.displayName, 'Tolu Adebayo');
    assert.equal(suggestion.state, 'asleep');
    assert.match(suggestion.copy, /Ask Tolu, wakes at 09:00 WAT \(in 58 h\)/);
  });

  it('prefers an awake commenter over a sleeping typography expert', () => {
    const suggestion = routeSubject('Typography tokens', {
      knowledge,
      people: DEFAULT_PEOPLE,
      shifts: DEFAULT_SHIFTS,
      now: NOW,
      comments: [{ author: ALEX, created: NOW.toISOString() }],
    });
    assert.equal(suggestion.displayName, 'Alex Chen');
    assert.equal(suggestion.state, 'awake');
    assert.match(suggestion.copy, /Ask Alex, awake now, commented on this ticket/);
  });
});

describe('refreshSuggestion', () => {
  it('recomputes the wakes-in copy from an injected clock', () => {
    const knowledge = knowledgeForBrief({ issues: [], simulated: true });
    const suggestion = routeSubject('Has legal signed off on the terms of service?', {
      knowledge,
      people: DEFAULT_PEOPLE,
      shifts: DEFAULT_SHIFTS,
      now: NOW,
    });
    const later = refreshSuggestion(suggestion, {
      people: DEFAULT_PEOPLE,
      shifts: DEFAULT_SHIFTS,
      now: new Date('2026-11-23T07:00:00.000Z'),
    });
    assert.equal(later.state, 'asleep');
    assert.match(later.copy, /wakes at 09:00 WAT \(in 60 min\)/);
  });
});

describe('routeBrief', () => {
  it('routes aged blockers and a queued question', () => {
    const knowledge = knowledgeForBrief({ issues: [], simulated: true });
    const routing = routeBrief(
      {
        agedBlockers: [
          { key: 'SUN-8', summary: 'Staging certificate expired' },
          { key: 'SUN-7', summary: 'Waiting on copy from the client' },
        ],
        timeZoneTax: { tickets: [{ key: 'SUN-8', summary: 'Staging certificate expired', waitingOn: 'San Francisco' }] },
        overnight: {
          questions: [
            { id: 'q-legal', question: 'Has legal signed off on the terms of service?', status: 'queued' },
          ],
        },
      },
      { knowledge, people: DEFAULT_PEOPLE, shifts: DEFAULT_SHIFTS, now: NOW, simulated: true }
    );
    assert.match(routing.headline, /can be asked now/);
    assert.match(routing.disclaimer, /Demo knowledge is reconstructed/);
    const cert = routing.items.find((item) => item.key === 'SUN-8');
    const legal = routing.items.find((item) => item.kind === 'question');
    assert.equal(cert.suggestion.copy, 'Ask Alex, awake now, closed 3 similar tickets');
    assert.match(legal.suggestion.copy, /Ask Tolu, wakes at 09:00 WAT/);
    assert.equal(routing.items.filter((item) => item.key === 'SUN-8').length, 1);
  });
});

describe('buildKnowledgeIndex', () => {
  it('counts demo closed tickets for Alex', () => {
    const index = buildKnowledgeIndex({ extraClosed: DEMO_CLOSED, people: DEFAULT_PEOPLE });
    const alex = index.find((row) => row.displayName === 'Alex Chen');
    const info = knowledgeFor(alex, 'Staging certificate expired');
    assert.equal(info.similarCount, 3);
    assert.equal(info.reason, 'closed 3 similar tickets');
  });
});


const SATURDAY = new Date('2026-11-21T10:38:00.000Z'); // ~11:38 WAT / 02:38 PT Saturday

describe('personOnWaitingSide', () => {
  it('keeps Alex on a ticket waiting for San Francisco and excludes Tolu', () => {
    assert.equal(personOnWaitingSide(ALEX, 'San Francisco', DEFAULT_SHIFTS), true);
    assert.equal(personOnWaitingSide(ALEX, 'us-west', DEFAULT_SHIFTS), true);
    assert.equal(personOnWaitingSide(TOLU, 'San Francisco', DEFAULT_SHIFTS), false);
    assert.equal(personOnWaitingSide(TOLU, 'Lagos', DEFAULT_SHIFTS), true);
    assert.equal(personOnWaitingSide(ALEX, null, DEFAULT_SHIFTS), true);
  });
});

describe('SUN-8 routes to Alex on a Saturday production-like brief', () => {
  it('does not pick Tolu just because he wakes first and created the ticket', () => {
    const knowledge = knowledgeForBrief({ issues: [], simulated: true });
    const suggestion = routeSubject('Staging certificate expired', {
      knowledge,
      people: DEFAULT_PEOPLE,
      shifts: DEFAULT_SHIFTS,
      now: SATURDAY,
      waitingOn: 'San Francisco',
    });
    assert.equal(suggestion.displayName, 'Alex Chen');
    assert.equal(suggestion.state, 'asleep');
    assert.match(suggestion.copy, /Ask Alex, wakes at 09:00 PT \(in .+\)/);
    assert.match(suggestion.copy, /closed 3 similar tickets/);
    assert.doesNotMatch(suggestion.copy, /Tolu/);
  });

  it('still picks Alex when tax-history events give Tolu a “worked similar tickets” score', () => {
    const history = buildDemoTaxHistory('blocker-certs', SATURDAY);
    const issues = [
      {
        key: 'SUN-8',
        summary: 'Staging certificate expired',
        labels: ['blocked', 'relay-aged', 'relay-demo', 'relay-slug-blocker-certs'],
        taxHistory: history,
        comments: [],
      },
    ];
    const knowledge = knowledgeForBrief({ issues, simulated: true });
    const suggestion = routeSubject('Staging certificate expired', {
      knowledge,
      people: DEFAULT_PEOPLE,
      shifts: DEFAULT_SHIFTS,
      now: SATURDAY,
      waitingOn: 'America/Los_Angeles',
    });
    assert.equal(suggestion.displayName, 'Alex Chen');
    assert.match(suggestion.copy, /Ask Alex, wakes at 09:00 PT \(in .+\)/);
    assert.match(suggestion.copy, /closed 3 similar tickets/);
  });

  it('restores demo closed-ticket knowledge from demo labels even if simulated is false', () => {
    const knowledge = knowledgeForBrief({
      issues: [{ key: 'SUN-8', summary: 'Staging certificate expired', labels: ['relay-demo', 'relay-slug-blocker-certs'] }],
      simulated: false,
    });
    const alex = knowledge.find((row) => row.displayName === 'Alex Chen');
    const info = knowledgeFor(alex, 'Staging certificate expired');
    assert.equal(info.similarCount, 3);
  });

  it('routeBrief sends both SF-waiting blockers to Alex, not Tolu', () => {
    const knowledge = knowledgeForBrief({ issues: [], simulated: true });
    const routing = routeBrief(
      {
        agedBlockers: [
          { key: 'SUN-8', summary: 'Staging certificate expired' },
          { key: 'SUN-7', summary: 'Waiting on copy from the client' },
        ],
        timeZoneTax: {
          simulated: true,
          tickets: [
            { key: 'SUN-8', summary: 'Staging certificate expired', waitingOn: 'San Francisco', hours: 31 },
            { key: 'SUN-7', summary: 'Waiting on copy from the client', waitingOn: 'San Francisco', hours: 31 },
          ],
        },
      },
      { knowledge, people: DEFAULT_PEOPLE, shifts: DEFAULT_SHIFTS, now: SATURDAY, simulated: true }
    );
    const cert = routing.items.find((item) => item.key === 'SUN-8');
    const copy = routing.items.find((item) => item.key === 'SUN-7');
    assert.ok(cert && copy);
    assert.equal(cert.suggestion.displayName, 'Alex Chen');
    assert.equal(copy.suggestion.displayName, 'Alex Chen');
    assert.match(cert.suggestion.copy, /Ask Alex, wakes at 09:00 PT \(in .+\)/);
    assert.match(cert.suggestion.copy, /closed 3 similar tickets/);
    assert.doesNotMatch(cert.suggestion.copy, /Tolu/);
    assert.doesNotMatch(copy.suggestion.copy, /Tolu/);
  });
});

describe('getOrCompileBrief Saturday prod-like check: SUN-8 → Alex', () => {
  it('recompiles a schema-2 cache and routes the cert blocker to Alex', async () => {
    const now = SATURDAY;
    const certHistory = buildDemoTaxHistory('blocker-certs', now);
    const copyHistory = buildDemoTaxHistory('blocker-copy', now);
    const cached = {
      projectKey: 'SUN',
      schema: 2,
      outgoingShift: { id: 'lagos', name: 'Lagos', endedAt: '2026-11-21T18:00:00.000Z', endedLocal: '18:00' },
      incomingShift: { id: 'us-west', name: 'San Francisco', startsAt: '2026-11-21T17:00:00.000Z', startsLocal: '09:00' },
      finishThese: [],
      doNotReopen: [],
      agedBlockers: [
        { key: 'SUN-8', summary: 'Staging certificate expired' },
        { key: 'SUN-7', summary: 'Waiting on copy from the client' },
      ],
      first15: [],
      timeZoneTax: { totalHours: 0, tickets: [], simulated: false },
      routing: {
        headline: '2 of 2 can be asked now.',
        items: [
          { key: 'SUN-8', suggestion: { displayName: 'Tolu Adebayo', copy: 'Ask Tolu, worked similar tickets' } },
        ],
      },
      handoffScore: { score: 90, trend: { points: [] } },
    };
    const store = { 'brief:SUN': cached };
    const kvs = {
      get: async (key) => store[key],
      set: async (key, value) => { store[key] = value; },
    };
    const issues = [
      {
        key: 'SUN-8',
        summary: 'Staging certificate expired',
        labels: ['blocked', 'relay-aged', 'relay-demo', 'relay-slug-blocker-certs'],
        status: { name: 'Blocked', statusCategory: { key: 'indeterminate' } },
        updated: now.toISOString(),
        taxHistory: certHistory,
      },
      {
        key: 'SUN-7',
        summary: 'Waiting on copy from the client',
        labels: ['blocked', 'relay-aged', 'relay-demo', 'relay-slug-blocker-copy'],
        status: { name: 'Blocked', statusCategory: { key: 'indeterminate' } },
        updated: now.toISOString(),
        taxHistory: copyHistory,
      },
    ];
    const brief = await getOrCompileBrief({
      kvs,
      projectKey: 'SUN',
      now,
      clients: {
        searchProjectIssues: async () => ({
          issues,
          commentsByIssue: {},
          taxHistories: { 'SUN-8': certHistory, 'SUN-7': copyHistory },
          source: 'jira',
        }),
      },
    });
    assert.equal(brief.schema, BRIEF_SCHEMA);
    assert.equal(brief.timeZoneTax.simulated, true);
    const cert = (brief.routing.items || []).find((item) => item.key === 'SUN-8');
    const copy = (brief.routing.items || []).find((item) => item.key === 'SUN-7');
    assert.ok(cert, 'SUN-8 should be routed');
    assert.equal(cert.suggestion.displayName, 'Alex Chen');
    assert.match(cert.suggestion.copy, /Ask Alex, wakes at 09:00 PT \(in .+\)/);
    assert.match(cert.suggestion.copy, /closed 3 similar tickets/);
    assert.doesNotMatch(cert.suggestion.copy, /Tolu/);
    assert.equal(copy.suggestion.displayName, 'Alex Chen');
  });
});

describe('Rovo action output matches page routing and current decisions', () => {
  it('aligns a stale Tolu unblockedBy to the waiting-side Alex suggestion', () => {
    const brief = {
      routing: {
        items: [
          {
            key: 'SUN-8',
            kind: 'blocker',
            summary: 'Staging certificate expired',
            suggestion: {
              displayName: 'Alex Chen',
              firstName: 'Alex',
              copy: 'Ask Alex, wakes at 09:00 PT (in 54 h 18 min), closed 3 similar tickets',
            },
          },
        ],
      },
      timeZoneTax: {
        tickets: [
          {
            key: 'SUN-8',
            summary: 'Staging certificate expired',
            waitingOn: 'San Francisco',
            hours: 31,
            unblockedBy: { displayName: 'Tolu Adebayo', status: 'asleep' },
          },
        ],
      },
      agedBlockers: [{ key: 'SUN-8', summary: 'Staging certificate expired' }],
      doNotReopen: [
        {
          issueKey: 'SUN-6',
          quote: 'Decision: the Relay brief stays dark in both Jira themes — do not reopen.',
        },
      ],
    };
    alignPeopleOnBrief(brief, { now: SATURDAY });
    assert.equal(brief.timeZoneTax.tickets[0].unblockedBy.displayName, 'Alex Chen');
    assert.match(brief.timeZoneTax.tickets[0].unblockedBy.copy, /Ask Alex/);
    assert.doesNotMatch(brief.doNotReopen[0].quote, /Relay/);
    assert.match(brief.doNotReopen[0].quote, /Orbit/);

    const payload = presentBriefForRovo(brief);
    const sun8 = payload.whoToAsk.find((item) => item.key === 'SUN-8');
    assert.ok(sun8);
    assert.equal(sun8.displayName, 'Alex Chen');
    assert.match(sun8.ask, /Ask Alex/);
    assert.doesNotMatch(sun8.ask, /Tolu/);
    const tax8 = payload.timeZoneTax.tickets.find((item) => item.key === 'SUN-8');
    assert.match(tax8.ask, /Ask Alex/);
    assert.doesNotMatch(tax8.ask, /Tolu/);
    assert.doesNotMatch(JSON.stringify(payload), /Relay/);
    assert.match(payload.doNotReopen[0].quote, /Orbit/);
  });

  it('forced compile brands stale Relay comments and Rovo output for SUN-8 names Alex', async () => {
    const now = SATURDAY;
    const certHistory = buildDemoTaxHistory('blocker-certs', now);
    const copyHistory = buildDemoTaxHistory('blocker-copy', now);
    const decisionComment = {
      body: 'Decision: the Relay brief stays dark in both Jira themes — do not reopen.',
      author: { displayName: 'Tolu Adebayo' },
      created: '2026-11-20T16:00:00.000Z',
    };
    const store = {};
    const kvs = {
      get: async (key) => store[key],
      set: async (key, value) => { store[key] = value; },
    };
    const issues = [
      {
        key: 'SUN-8',
        summary: 'Staging certificate expired',
        labels: ['blocked', 'relay-aged', 'relay-demo', 'relay-slug-blocker-certs'],
        status: { name: 'Blocked', statusCategory: { key: 'indeterminate' } },
        updated: now.toISOString(),
        taxHistory: certHistory,
      },
      {
        key: 'SUN-7',
        summary: 'Waiting on copy from the client',
        labels: ['blocked', 'relay-aged', 'relay-demo', 'relay-slug-blocker-copy'],
        status: { name: 'Blocked', statusCategory: { key: 'indeterminate' } },
        updated: now.toISOString(),
        taxHistory: copyHistory,
      },
      {
        key: 'SUN-6',
        summary: 'Keep the Orbit brief dark in both Jira themes',
        labels: ['decision', 'relay-decision', 'relay-demo', 'relay-slug-decision-theme'],
        comments: [decisionComment],
      },
    ];
    const brief = await getOrCompileBrief({
      kvs,
      projectKey: 'SUN',
      now,
      force: true,
      clients: {
        searchProjectIssues: async () => ({
          issues,
          commentsByIssue: { 'SUN-6': [decisionComment] },
          taxHistories: { 'SUN-8': certHistory, 'SUN-7': copyHistory },
          source: 'jira',
        }),
      },
    });
    const lock = (brief.doNotReopen || []).find((item) => item.issueKey === 'SUN-6');
    assert.ok(lock, 'SUN-6 should be a locked decision');
    assert.doesNotMatch(lock.quote || '', /Relay/);
    assert.match(lock.quote, /Orbit brief stays dark/);

    const payload = presentBriefForRovo(brief);
    const sun8 = (payload.whoToAsk || []).find((item) => item.key === 'SUN-8');
    const sun7 = (payload.whoToAsk || []).find((item) => item.key === 'SUN-7');
    assert.ok(sun8, 'Rovo payload should include SUN-8');
    assert.match(sun8.ask, /Ask Alex/);
    assert.doesNotMatch(sun8.ask, /Tolu/);
    assert.match(sun7.ask, /Ask Alex/);
    assert.doesNotMatch(JSON.stringify(payload.doNotReopen), /Relay/);
    const tax8 = payload.timeZoneTax.tickets.find((item) => item.key === 'SUN-8');
    assert.match(tax8.ask, /Ask Alex/);
  });
});
