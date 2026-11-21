'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { batonKey, issueKeysFromBrief, buildAcceptance } = require('../src/brief/baton');
const { acceptBaton } = require('../src/brief/service');

describe('baton records', () => {
  it('keys acceptance by project and outgoing end', () => {
    assert.equal(batonKey('sun', '2026-11-20T17:00:00.000Z'), 'baton:SUN:2026-11-20T17:00:00.000Z');
  });

  it('collects issue keys from every brief section', () => {
    const keys = issueKeysFromBrief({
      finishThese: [{ key: 'SUN-1' }],
      agedBlockers: [{ key: 'SUN-2' }],
      first15: [{ key: 'SUN-1' }, { key: 'SUN-3' }],
      doNotReopen: [{ issueKey: 'SUN-4' }],
    });
    assert.deepEqual(keys.sort(), ['SUN-1', 'SUN-2', 'SUN-3', 'SUN-4']);
  });

  it('builds a timestamped acceptance with a baton-pass comment', () => {
    const now = new Date('2026-11-21T00:04:00.000Z');
    const record = buildAcceptance({
      projectKey: 'sun',
      brief: {
        outgoingShift: { id: 'lagos', name: 'Lagos', endedAt: '2026-11-20T17:00:00.000Z' },
        incomingShift: { id: 'us-west', name: 'San Francisco', startsAt: '2026-11-20T17:00:00.000Z' },
        finishThese: [{ key: 'SUN-1' }],
      },
      accountId: 'abc',
      displayName: 'Alex',
      now,
    });
    assert.equal(record.acceptedAt, now.toISOString());
    assert.equal(record.acceptedBy.displayName, 'Alex');
    assert.match(record.comment, /San Francisco accepted the baton from Lagos/);
    assert.deepEqual(record.issueKeys, ['SUN-1']);
  });
});

describe('acceptBaton', () => {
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
    finishThese: [{ key: 'SUN-1' }],
    agedBlockers: [{ key: 'SUN-2' }],
    first15: [],
    doNotReopen: [],
  };

  it('writes a property and comment on brief issues, then stores the record', async () => {
    const calls = [];
    const requestJira = async (url, opts) => {
      calls.push({ url: String(url), method: opts.method, body: opts.body });
      return { ok: true, status: 200, text: async () => '{}', json: async () => ({}) };
    };
    const kvs = memoryKvs({ 'brief:SUN': brief });
    const result = await acceptBaton({
      kvs,
      requestJira,
      route: (strings, ...values) => strings.reduce((acc, s, i) => acc + s + (values[i] ?? ''), ''),
      projectKey: 'SUN',
      brief,
      accountId: 'abc',
      displayName: 'Alex',
      now: new Date('2026-11-21T00:04:00.000Z'),
    });
    assert.equal(result.already, false);
    assert.equal(result.baton.acceptedBy.displayName, 'Alex');
    assert.deepEqual(result.baton.writtenIssueKeys.sort(), ['SUN-1', 'SUN-2']);
    const propertyPuts = calls.filter((c) => c.url.includes('/properties/relay-baton'));
    const comments = calls.filter((c) => c.url.endsWith('/comment') && c.method === 'POST');
    assert.equal(propertyPuts.length, 2);
    assert.equal(comments.length, 2);
    const stored = await kvs.get('baton:SUN:2026-11-20T17:00:00.000Z');
    assert.equal(stored.acceptedAt, '2026-11-21T00:04:00.000Z');
  });

  it('is idempotent once the baton is already accepted and written', async () => {
    const existing = {
      acceptedAt: '2026-11-21T00:00:00.000Z',
      acceptedBy: { displayName: 'Alex' },
      writtenIssueKeys: ['SUN-1', 'SUN-2'],
      issueKeys: ['SUN-1', 'SUN-2'],
    };
    const kvs = memoryKvs({
      'brief:SUN': brief,
      'baton:SUN:2026-11-20T17:00:00.000Z': existing,
    });
    const result = await acceptBaton({
      kvs,
      requestJira: async () => {
        throw new Error('should not write again');
      },
      route: () => '',
      projectKey: 'SUN',
      brief,
      accountId: 'abc',
      displayName: 'Alex',
    });
    assert.equal(result.already, true);
    assert.equal(result.backfilled, false);
    assert.equal(result.baton.acceptedAt, existing.acceptedAt);
  });

  it('backfills comments when a prior accept happened on an empty brief', async () => {
    const existing = {
      acceptedAt: '2026-11-21T00:00:00.000Z',
      acceptedBy: { displayName: 'Alex' },
      comment: 'San Francisco accepted the baton from Lagos.',
      issueKeys: [],
      writtenIssueKeys: [],
      outgoingShift: { id: 'lagos', name: 'Lagos' },
      incomingShift: { id: 'us-west', name: 'San Francisco' },
    };
    const kvs = memoryKvs({
      'brief:SUN': brief,
      'baton:SUN:2026-11-20T17:00:00.000Z': existing,
    });
    const calls = [];
    const result = await acceptBaton({
      kvs,
      requestJira: async (url, opts) => {
        calls.push({ url: String(url), method: opts.method });
        return { ok: true, status: 200, text: async () => '{}', json: async () => ({}) };
      },
      route: (strings, ...values) => strings.reduce((acc, s, i) => acc + s + (values[i] ?? ''), ''),
      projectKey: 'SUN',
      brief,
      accountId: 'abc',
      displayName: 'Alex',
    });
    assert.equal(result.already, true);
    assert.equal(result.backfilled, true);
    assert.ok(result.baton.writtenIssueKeys.includes('SUN-1'));
    assert.ok(calls.some((c) => c.url.includes('/comment')));
  });
});
