'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SHIFTS } = require('../src/brief/shifts');
const { shiftForZone, inferHandoffEvents } = require('../src/tax/infer');
const { computeProjectTax } = require('../src/tax/compute');
const { buildGhostHours, clipSlices } = require('../src/ghost/replay');
const { draftNextMove, normalizeNextMove, keysIn } = require('../src/ghost/nextMove');
const { captureWaits, liveHandoffCost, normalizeRate, saveCostRate, loadCostRate } = require('../src/handoff/cost');
const { wakeGuard } = require('../src/handoff/guard');
const { draftHandoff, pickTargets, postHandoff } = require('../src/handoff/draft');
const { weeklyScore } = require('../src/brief/trend');
const { changelogEventsFrom } = require('../src/jira/client');

const LAGOS = DEFAULT_SHIFTS.find((s) => s.timezone === 'Africa/Lagos');
const SF = DEFAULT_SHIFTS.find((s) => s.timezone === 'America/Los_Angeles');
const TOLU = { accountId: 't', displayName: 'Tolu Adebayo', timeZone: 'Africa/Lagos' };
const ALEX = { accountId: 'a', displayName: 'Alex Chen', timeZone: 'America/Los_Angeles' };

function memKvs() {
  const m = new Map();
  return { get: async (k) => m.get(k), set: async (k, v) => m.set(k, v), m };
}

// A real (non-demo) ticket: Tolu in Lagos hands to Alex in SF at 17:40 Lagos on a Thursday.
function realIssue() {
  return {
    key: 'ENG-7',
    summary: 'Payment webhook retries',
    status: { name: 'In Progress' },
    assignee: ALEX,
    created: '2026-11-19T08:00:00.000Z',
    changelogEvents: [],
    comments: [
      { id: '1', body: 'Retry logic is in. Can you finish the last test?', author: TOLU, created: '2026-11-19T16:40:00.000Z' },
    ],
  };
}

test('shiftForZone maps exact and nearby zones, rejects far ones', () => {
  assert.equal(shiftForZone(DEFAULT_SHIFTS, 'Africa/Lagos').id, LAGOS.id);
  assert.equal(shiftForZone(DEFAULT_SHIFTS, 'Europe/Paris', new Date('2026-11-19T12:00:00Z')).id, LAGOS.id);
  assert.equal(shiftForZone(DEFAULT_SHIFTS, 'America/Vancouver', new Date('2026-11-19T12:00:00Z')).id, SF.id);
  assert.equal(shiftForZone(DEFAULT_SHIFTS, 'Asia/Tokyo', new Date('2026-11-19T12:00:00Z')), null);
});

test('real comments become a handoff the tax engine can count', () => {
  const issue = realIssue();
  const events = inferHandoffEvents(issue, issue.comments, DEFAULT_SHIFTS);
  const comment = events.find((e) => e.type === 'comment');
  assert.equal(comment.waitingOn, SF.name);
  assert.equal(comment.actorZone, 'Africa/Lagos');
  const tax = computeProjectTax({ issues: [issue], shifts: DEFAULT_SHIFTS, now: new Date('2026-11-19T17:00:00Z') });
  assert.ok(tax.totalHours > 0, 'real Jira data yields time-zone tax');
  assert.equal(tax.simulated, false);
});

test('the owner working their own ticket is not a wait', () => {
  const issue = { ...realIssue(), assignee: TOLU };
  issue.comments = [{ id: '2', body: 'Pushed the fix.', author: TOLU, created: '2026-11-19T16:40:00.000Z' }];
  const events = inferHandoffEvents(issue, issue.comments, DEFAULT_SHIFTS);
  assert.equal(events.find((e) => e.type === 'comment').waitingOn, null);
});

test('changelog histories become status events with author zones', () => {
  const events = changelogEventsFrom({
    histories: [{ created: '2026-11-19T10:00:00.000Z', author: TOLU, items: [{ field: 'status', fromString: 'To Do', toString: 'In Review' }, { field: 'labels' }] }],
  });
  assert.equal(events.length, 1);
  assert.equal(events[0].to, 'In Review');
  assert.equal(events[0].actorTz, 'Africa/Lagos');
});

test('Ghost Hours replays the sleeping city night and merges wait slices', () => {
  const issue = realIssue();
  const now = new Date('2026-11-20T18:00:00Z');
  const tax = computeProjectTax({ issues: [issue], shifts: DEFAULT_SHIFTS, now });
  const ghost = buildGhostHours({ issues: [issue], tax, shifts: DEFAULT_SHIFTS, incoming: SF, outgoing: LAGOS, now });
  assert.equal(ghost.window.sleeper, SF.name);
  assert.ok(ghost.events.some((e) => e.key === 'ENG-7' && e.kind === 'handoff'));
  assert.ok(ghost.lanes[0].waitedHours > 0);
  const merged = clipSlices(
    [
      { start: '2026-11-19T02:00:00Z', end: '2026-11-19T05:00:00Z', waitingOn: 'X' },
      { start: '2026-11-19T05:00:00Z', end: '2026-11-19T07:00:00Z', waitingOn: 'X' },
    ],
    new Date('2026-11-19T00:00:00Z'),
    new Date('2026-11-19T06:00:00Z'),
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].hours, 4);
});

test('next move cites keys and caps Rovo text', () => {
  const brief = {
    agedBlockers: [{ key: 'ENG-8', summary: 'Cert expired', ageLabel: 'Blocked 14h' }],
    finishThese: [{ key: 'ENG-7', summary: 'Retries', reasons: ['Marked for handoff'] }],
    doNotReopen: [{ issueKey: 'ENG-2', quote: 'Decision: v2' }],
    routing: { items: [{ key: 'ENG-8', suggestion: { displayName: 'Alex Chen', state: 'awake' } }] },
  };
  const move = draftNextMove(brief);
  assert.deepEqual(move.keys, ['ENG-8', 'ENG-7', 'ENG-2']);
  assert.match(move.text, /Unblock ENG-8 first/);
  assert.match(move.text, /Ask Alex, awake now/);
  assert.equal(normalizeNextMove(Array(80).fill('w').join(' ')).split(' ').length, 60);
  assert.deepEqual(keysIn('Do ENG-8 then FOO-1', ['ENG-8']), ['ENG-8']);
});

test('live cost prices waits and keeps running only while the waiting city sleeps', () => {
  const issue = realIssue();
  const compiledAt = new Date('2026-11-20T04:00:00Z'); // 20:00 PT, SF off shift
  const tax = computeProjectTax({ issues: [issue], shifts: DEFAULT_SHIFTS, now: compiledAt });
  const waits = captureWaits(tax);
  const later = new Date('2026-11-20T05:00:00Z');
  const asleep = liveHandoffCost({ tax, waits, compiledAt, asleep: () => true, rate: 40, now: later });
  assert.equal(asleep.waitingNow.length, 1);
  assert.equal(asleep.perHour, 40);
  assert.equal(asleep.hours, Math.round((tax.totalHours + 1) * 10) / 10);
  const awake = liveHandoffCost({ tax, waits, compiledAt, asleep: () => false, rate: 40, now: later });
  assert.equal(awake.waitingNow.length, 0);
  assert.equal(awake.amount, Math.round(tax.totalHours * 40));
  assert.equal(normalizeRate('0'), null);
  assert.equal(normalizeRate('75'), 75);
});

test('cost rate persists and rejects nonsense', async () => {
  const kvs = memKvs();
  assert.equal(await loadCostRate(kvs), 50);
  await saveCostRate(kvs, 80);
  assert.equal(await loadCostRate(kvs), 80);
  await assert.rejects(() => saveCostRate(kvs, 5000));
});

test('wake guard holds pings for an off-shift city', () => {
  const brief = {
    incomingShift: { name: SF.name },
    outgoingShift: { name: LAGOS.name },
    routing: { items: [{ key: 'ENG-8', suggestion: { displayName: 'Alex Chen', city: SF.name } }] },
    pingWhenAwake: [{ displayName: 'Tolu Adebayo' }],
  };
  // Thu 19 Nov 2026 23:00 Lagos = 14:00 PT
  const g = wakeGuard({ brief, shifts: DEFAULT_SHIFTS, now: new Date('2026-11-19T22:00:00Z') });
  const tolu = g.people.find((p) => p.displayName === 'Tolu Adebayo');
  const alex = g.people.find((p) => p.displayName === 'Alex Chen');
  assert.equal(tolu.verdict, 'hold');
  assert.equal(tolu.wakesLocal, '09:00');
  assert.equal(alex.verdict, 'ok');
  assert.equal(g.holds, 1);
});

test('handoff draft cites keys; posting only reaches tickets on the brief', async () => {
  const brief = {
    projectKey: 'ENG',
    outgoingShift: { name: 'Lagos', endedAt: '2026-11-19T17:00:00.000Z' },
    incomingShift: { name: 'San Francisco' },
    finishThese: [{ key: 'ENG-7', summary: 'Retries', reasons: ['Status is In Review'] }],
    agedBlockers: [{ key: 'ENG-8', summary: 'Cert expired', ageLabel: 'Blocked 14h' }],
    doNotReopen: [],
  };
  const draft = draftHandoff(brief, { guard: { footer: 'For your 09:00 start in San Francisco — no reply needed tonight.' } });
  assert.match(draft.text, /Finish ENG-7: Retries/);
  assert.doesNotMatch(draft.text, /Status is/);
  assert.match(draft.text, /no reply needed tonight/);
  assert.deepEqual(pickTargets(brief, 'ENG-7, ENG-99, nope'), ['ENG-7']);
  const calls = [];
  const kvs = memKvs();
  const requestJira = async (path, opts) => {
    calls.push({ path: String(path), body: JSON.parse(opts.body) });
    return { ok: true, status: 201, text: async () => '{}' };
  };
  const route = (strings, ...vals) => strings.reduce((acc, s, i) => acc + s + (i < vals.length ? vals[i] : ''), '');
  const record = await postHandoff({ kvs, requestJira, route, projectKey: 'ENG', brief, text: 'Line one\nLine two', issueKeys: 'ENG-7,ENG-8' });
  assert.deepEqual(record.postedTo, ['ENG-7', 'ENG-8']);
  assert.equal(calls[0].body.body.content.length, 2, 'each line is its own ADF paragraph');
  await assert.rejects(() => postHandoff({ kvs, requestJira, route, projectKey: 'ENG', brief, text: '  ', issueKeys: 'ENG-7' }));
});

test('weekly score compares this week to last', () => {
  const w = weeklyScore([
    { date: '2026-11-09', label: 'Mon 9', score: 60 },
    { date: '2026-11-13', label: 'Fri 13', score: 70 },
    { date: '2026-11-16', label: 'Mon 16', score: 74 },
    { date: '2026-11-20', label: 'Fri 20', score: 90 },
  ]);
  assert.equal(w.weekOf, '2026-11-16');
  assert.equal(w.score, 82);
  assert.equal(w.previous, 65);
  assert.equal(w.delta, 17);
  assert.equal(w.best.label, 'Fri 20');
  assert.match(w.headline, /up 17/);
});

test('demo Ghost Hours stages last night with varied, honest bars', () => {
  const { demoNight } = require('../src/ghost/demoNight');
  const start = new Date('2026-11-30T02:00:00Z');
  const end = new Date('2026-11-30T17:00:00Z');
  const certs = demoNight('blocker-certs', { sleeper: SF, worker: LAGOS, start, end });
  const auth = demoNight('almost-auth', { sleeper: SF, worker: LAGOS, start, end });
  const theme = demoNight('decision-theme', { sleeper: SF, worker: LAGOS, start, end });
  const hours = (n) => n.waits.reduce((s, w) => s + w.hours, 0);
  assert.equal(hours(certs), 15, 'stuck all night');
  assert.ok(hours(auth) < 1, 'handed over minutes before SF woke');
  assert.equal(theme.waits[0].waitingOn, LAGOS.name, 'SF question waits only while Lagos sleeps');
  assert.equal(theme.waits[theme.waits.length - 1].end, '2026-11-30T08:00:00.000Z');
  assert.equal(demoNight('quiet', { sleeper: SF, worker: LAGOS, start, end }), null);
});

test('posted handoffs append to the handoff log, newest first, capped', async () => {
  const { loadHandoffLog } = require('../src/handoff/draft');
  const kvs = memKvs();
  const brief = {
    projectKey: 'ENG',
    outgoingShift: { name: 'Lagos', endedAt: 'x' },
    incomingShift: { name: 'San Francisco' },
    finishThese: [{ key: 'ENG-7', summary: 'Retries' }],
    agedBlockers: [],
    doNotReopen: [],
  };
  const ok = async () => ({ ok: true, status: 201, text: async () => '{}' });
  const route = (s, ...v) => s.reduce((a, x, i) => a + x + (i < v.length ? v[i] : ''), '');
  for (let i = 0; i < 22; i += 1) {
    await postHandoff({ kvs, requestJira: ok, route, projectKey: 'ENG', brief, text: `note ${i}`, issueKeys: 'ENG-7', now: new Date(Date.UTC(2026, 10, 1 + i)) });
  }
  const log = await loadHandoffLog(kvs, 'ENG');
  assert.equal(log.length, 20);
  assert.equal(log[0].text, 'note 21');
  assert.equal(log[0].from, 'Lagos');
});
