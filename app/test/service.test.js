'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SHIFTS } = require('../src/brief/shifts');
const { shouldCompileForOutgoing, briefKey } = require('../src/brief/service');

describe('shouldCompileForOutgoing', () => {
  it('is due 10 minutes after Lagos closes', () => {
    const now = new Date('2026-11-20T17:10:00.000Z');
    const result = shouldCompileForOutgoing(DEFAULT_SHIFTS, now);
    assert.equal(result.outgoing.id, 'lagos');
    assert.equal(result.due, true);
  });

  it('is not due mid-morning in Lagos', () => {
    const now = new Date('2026-11-20T09:30:00.000Z');
    const result = shouldCompileForOutgoing(DEFAULT_SHIFTS, now);
    assert.equal(result.due, false);
  });
});

describe('briefKey', () => {
  it('normalises project keys', () => {
    assert.equal(briefKey('rel'), 'brief:REL');
  });
});

const { normalizeShifts, isLegacyDefaultShifts, LAGOS_SHIFT, LONDON_SHIFT, US_WEST_SHIFT } = require('../src/brief/shifts');
const { loadShifts } = require('../src/brief/service');

describe('loadShifts migrates the legacy trio', () => {
  it('writes the Lagos–SF pair back to KVS', async () => {
    const store = { shifts: [LAGOS_SHIFT, LONDON_SHIFT, US_WEST_SHIFT] };
    const kvs = {
      get: async (key) => store[key],
      set: async (key, value) => { store[key] = value; },
    };
    assert.equal(isLegacyDefaultShifts(store.shifts), true);
    const loaded = await loadShifts(kvs);
    assert.deepEqual(loaded.map((s) => s.id), ['lagos', 'us-west']);
    assert.deepEqual(store.shifts.map((s) => s.id), ['lagos', 'us-west']);
  });
});

const { briefShiftsAreStale, getOrCompileBrief } = require('../src/brief/service');

describe('briefShiftsAreStale', () => {
  const now = new Date('2026-11-20T22:19:00.000Z');

  it('flags a cached London → Lagos brief against the Lagos–SF defaults', () => {
    const check = briefShiftsAreStale({
      outgoingShift: { id: 'london', name: 'London' },
      incomingShift: { id: 'lagos', name: 'Lagos' },
    }, DEFAULT_SHIFTS, now);
    assert.equal(check.stale, true);
    assert.ok(check.reason);
  });

  it('keeps a Lagos → San Francisco brief', () => {
    const check = briefShiftsAreStale({
      outgoingShift: { id: 'lagos', name: 'Lagos' },
      incomingShift: { id: 'us-west', name: 'San Francisco' },
    }, DEFAULT_SHIFTS, now);
    assert.equal(check.stale, false);
  });
});

describe('getOrCompileBrief rebuilds stale cached briefs', () => {
  it('recompiles when KVS still has a London brief and demo tickets exist', async () => {
    const now = new Date('2026-11-20T22:19:00.000Z');
    const stale = {
      projectKey: 'SUN',
      outgoingShift: { id: 'london', name: 'London', endedAt: '2026-11-20T18:00:00.000Z', endedLocal: '18:00' },
      incomingShift: { id: 'lagos', name: 'Lagos', startsAt: '2026-11-20T08:00:00.000Z', startsLocal: '09:00' },
      finishThese: [],
      doNotReopen: [],
      agedBlockers: [],
      first15: [],
      headline: 'Quiet handoff. Nothing is nearly done, locked, or aging overnight.',
    };
    const store = { 'brief:SUN': stale };
    const kvs = {
      get: async (key) => store[key],
      set: async (key, value) => { store[key] = value; },
    };
    const issues = [
      {
        key: 'SUN-1',
        summary: 'Caption renderer polish',
        labels: ['relay-finish', 'relay-demo'],
        status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
        updated: now.toISOString(),
      },
      {
        key: 'SUN-7',
        summary: 'Waiting on copy from the client',
        labels: ['blocked', 'relay-aged', 'relay-demo'],
        status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
        updated: now.toISOString(),
      },
    ];
    const brief = await getOrCompileBrief({
      kvs,
      projectKey: 'SUN',
      now,
      clients: {
        searchProjectIssues: async () => ({ issues, commentsByIssue: {}, source: 'jira' }),
      },
    });
    assert.equal(brief.outgoingShift.name, 'Lagos');
    assert.equal(brief.incomingShift.name, 'San Francisco');
    assert.ok(brief.finishThese.some((item) => item.key === 'SUN-1'));
    assert.ok(brief.agedBlockers.some((item) => item.key === 'SUN-7'));
  });
});


const { needsDemoHydration, BRIEF_SCHEMA } = require('../src/brief/service');
const { buildDemoTaxHistory } = require('../src/tax/demo');

describe('needsDemoHydration', () => {
  it('detects a 0-tax cached brief built from Lagos–SF demo tickets', () => {
    const cached = {
      projectKey: 'SUN',
      outgoingShift: { id: 'lagos', name: 'Lagos' },
      incomingShift: { id: 'us-west', name: 'San Francisco' },
      agedBlockers: [{ key: 'SUN-8', summary: 'Staging certificate expired' }],
      timeZoneTax: { totalHours: 0, tickets: [], simulated: false },
    };
    assert.equal(needsDemoHydration(cached), true);
    assert.equal(needsDemoHydration({ ...cached, timeZoneTax: { totalHours: 158, simulated: true } }), false);
  });
});

describe('getOrCompileBrief hydrates an unseeded production brief', () => {
  it('recompiles when demo tickets are on the board but tax is not simulated', async () => {
    const now = new Date('2026-11-20T22:00:00.000Z');
    const stale = {
      projectKey: 'SUN',
      outgoingShift: { id: 'lagos', name: 'Lagos', endedAt: '2026-11-20T18:00:00.000Z', endedLocal: '18:00' },
      incomingShift: { id: 'us-west', name: 'San Francisco', startsAt: '2026-11-20T17:00:00.000Z', startsLocal: '09:00' },
      finishThese: [],
      doNotReopen: [],
      agedBlockers: [{ key: 'SUN-8', summary: 'Staging certificate expired' }],
      first15: [],
      headline: 'Blocked work is aging overnight.',
      timeZoneTax: { totalHours: 0, tickets: [], simulated: false, headline: 'No time-zone tax on this handoff.' },
      routing: { headline: 'No one to route right now.', items: [] },
      handoffScore: { score: 0, trend: { points: [] } },
    };
    const store = { 'brief:SUN': stale };
    const kvs = {
      get: async (key) => store[key],
      set: async (key, value) => { store[key] = value; },
    };
    const history = buildDemoTaxHistory('blocker-certs', now);
    const issues = [
      {
        key: 'SUN-8',
        summary: 'Staging certificate expired',
        labels: ['blocked', 'relay-aged', 'relay-demo', 'relay-slug-blocker-certs'],
        status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
        updated: now.toISOString(),
        taxHistory: history,
      },
    ];
    const brief = await getOrCompileBrief({
      kvs,
      projectKey: 'SUN',
      now,
      clients: {
        searchProjectIssues: async () => ({ issues, commentsByIssue: {}, taxHistories: { 'SUN-8': history }, source: 'jira' }),
      },
    });
    assert.equal(brief.timeZoneTax.simulated, true);
    assert.ok(brief.timeZoneTax.totalHours > 0);
    assert.ok(brief.agedBlockers.some((item) => item.key === 'SUN-8'));
    assert.ok(brief.routing);
    const cert = (brief.routing.items || []).find((item) => item.key === 'SUN-8');
    assert.ok(cert, 'SUN-8 should be routed');
    assert.match(cert.suggestion.copy, /Alex/);
  });
});


describe('BRIEF_SCHEMA forces a recompile', () => {
  it('is a positive integer', () => {
    assert.equal(typeof BRIEF_SCHEMA, 'number');
    assert.ok(BRIEF_SCHEMA >= 2);
  });

  it('recompiles a cached simulated brief from an older schema', async () => {
    const now = new Date('2026-11-20T22:00:00.000Z');
    const history = buildDemoTaxHistory('blocker-certs', now);
    const cached = {
      projectKey: 'SUN',
      schema: BRIEF_SCHEMA - 1,
      outgoingShift: { id: 'lagos', name: 'Lagos', endedAt: '2026-11-20T18:00:00.000Z', endedLocal: '18:00' },
      incomingShift: { id: 'us-west', name: 'San Francisco', startsAt: '2026-11-20T17:00:00.000Z', startsLocal: '09:00' },
      finishThese: [],
      doNotReopen: [],
      agedBlockers: [{ key: 'SUN-8', summary: 'Staging certificate expired' }],
      first15: [],
      timeZoneTax: { totalHours: 31, tickets: [{ key: 'SUN-8', summary: 'Staging certificate expired', hours: 31, handoffAt: now.toISOString() }], simulated: true },
      routing: { headline: '1 of 1 can be asked now.', items: [] },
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
        status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
        updated: now.toISOString(),
        taxHistory: history,
      },
    ];
    const brief = await getOrCompileBrief({
      kvs,
      projectKey: 'SUN',
      now,
      clients: {
        searchProjectIssues: async () => ({ issues, commentsByIssue: {}, taxHistories: { 'SUN-8': history }, source: 'jira' }),
      },
    });
    assert.equal(brief.schema, BRIEF_SCHEMA);
    assert.equal(store['brief:SUN'].schema, BRIEF_SCHEMA);
  });

  it('reuses a current-schema simulated brief', async () => {
    const now = new Date('2026-11-20T22:00:00.000Z');
    const cached = {
      projectKey: 'SUN',
      schema: BRIEF_SCHEMA,
      generatedAt: '2026-11-20T21:55:00.000Z',
      outgoingShift: { id: 'lagos', name: 'Lagos', endedAt: '2026-11-20T18:00:00.000Z', endedLocal: '18:00' },
      incomingShift: { id: 'us-west', name: 'San Francisco', startsAt: '2026-11-20T17:00:00.000Z', startsLocal: '09:00' },
      finishThese: [],
      doNotReopen: [],
      agedBlockers: [{ key: 'SUN-8', summary: 'Staging certificate expired' }],
      first15: [],
      timeZoneTax: { totalHours: 31, tickets: [{ key: 'SUN-8', summary: 'Staging certificate expired', hours: 31, handoffAt: now.toISOString() }], simulated: true },
      routing: { headline: '1 of 1 can be asked now.', items: [] },
      handoffScore: { score: 90, trend: { points: [] } },
    };
    let compiled = 0;
    const store = { 'brief:SUN': cached };
    const kvs = {
      get: async (key) => store[key],
      set: async (key, value) => { store[key] = value; },
    };
    const brief = await getOrCompileBrief({
      kvs,
      projectKey: 'SUN',
      now,
      clients: {
        searchProjectIssues: async () => {
          compiled += 1;
          return { issues: [], commentsByIssue: {}, source: 'jira' };
        },
      },
    });
    assert.equal(compiled, 0);
    assert.equal(brief.schema, BRIEF_SCHEMA);
    assert.equal(brief.timeZoneTax.totalHours, 31);
  });
});
