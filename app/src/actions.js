'use strict';

const { asUser, route } = require('@forge/api');
const { kvs } = require('@forge/kvs');
const { searchProjectIssues } = require('./jira/client');
const { getOrCompileBrief, loadShifts } = require('./brief/service');
const { askOvernight } = require('./questions/ask');
const { normalizeProjectKey } = require('./lib/validate');
const { loadOvernight, summarizeOvernight } = require('./questions/queue');
const { replaceRelayBranding } = require('./lib/branding');
const { NEXT_MOVE_KEY, normalizeNextMove, keysIn } = require('./ghost/nextMove');
const { postHandoff } = require('./handoff/draft');

function clients() {
  const client = asUser();
  const requestJira = client.requestJira.bind(client);
  return {
    requestJira,
    route,
    searchProjectIssues: (projectKey) =>
      searchProjectIssues(requestJira, route, projectKey).then((result) => ({
        ...result,
        source: 'jira',
      })),
  };
}

async function briefFor(payload) {
  const projectKey = normalizeProjectKey(payload && payload.projectKey);
  if (!projectKey) {
    return { error: 'Please provide a valid Jira project key, for example SUN or ENG.' };
  }
  // Same stored brief and freshness rule as the project page, so Rovo and the
  // page quote identical figures; anything older than 10 minutes is rebuilt.
  return getOrCompileBrief({ kvs, projectKey, clients: clients(), now: new Date() });
}

function sanitizeText(value) {
  return value == null ? value : replaceRelayBranding(value);
}

function presentBriefForRovo(brief) {
  const routingItems = ((brief.routing && brief.routing.items) || []).map((item) => ({
    key: item.key,
    kind: item.kind,
    summary: item.summary,
    suggestion: item.suggestion ? item.suggestion.copy : null,
    displayName: item.suggestion ? item.suggestion.displayName : null,
  }));
  const whoToAsk = routingItems
    .filter((item) => item.suggestion)
    .map((item) => ({
      key: item.key,
      kind: item.kind,
      ask: item.suggestion,
      displayName: item.displayName,
    }));
  const askByKey = new Map(whoToAsk.map((row) => [row.key, row.ask]));

  function askFor(row) {
    if (!row) return null;
    if (row.unblockedBy && row.unblockedBy.copy) return row.unblockedBy.copy;
    if (row.suggestion && row.suggestion.copy) return row.suggestion.copy;
    if (typeof row.suggestion === 'string') return row.suggestion;
    return askByKey.get(row.key) || null;
  }

  return {
    headline: brief.headline,
    outgoingShift: brief.outgoingShift,
    incomingShift: brief.incomingShift,
    whoToAsk,
    finishThese: brief.finishThese,
    doNotReopen: (brief.doNotReopen || []).map((lock) => ({
      ...lock,
      quote: sanitizeText(lock.quote),
    })),
    agedBlockers: (brief.agedBlockers || []).map((row) => ({
      key: row.key,
      summary: row.summary,
      ageHours: row.ageHours,
      blockedFor: row.ageLabel,
      blockedSince: row.sinceLabel || null,
      say: row.ageLabel ? `${row.ageLabel}${row.sinceLabel ? `, ${row.sinceLabel}` : ''}` : null,
      waitingOn: row.waitingOn,
      ask: askFor(row) || askByKey.get(row.key) || null,
    })),
    first15: (brief.first15 || []).map((item) => ({
      ...item,
      reason: sanitizeText(item.reason),
      action: sanitizeText(item.action),
    })),
    pingWhenAwake: brief.pingWhenAwake,
    generatedAt: brief.generatedAt,
    timeZoneTax: brief.timeZoneTax
      ? {
          measure: 'weekday hours tickets waited on a sleeping city this week (Monday 00:00 WAT to now); same total as the weekly receipt and the Full brief',
          hoursThisWeek: typeof brief.timeZoneTax.weekHours === 'number' ? brief.timeZoneTax.weekHours : brief.timeZoneTax.totalHours,
          ticketCount: typeof brief.timeZoneTax.weekTickets === 'number' ? brief.timeZoneTax.weekTickets : brief.timeZoneTax.ticketCount,
          ticketsListed: 'all tickets with hours this week, largest first',
          tickets: (brief.timeZoneTax.tickets || []).filter((row) => (typeof row.hoursThisWeek === 'number' ? row.hoursThisWeek : row.hours) > 0).map((row) => ({
            key: row.key,
            summary: row.summary,
            hoursThisWeek: typeof row.hoursThisWeek === 'number' ? row.hoursThisWeek : row.hours,
            waitingOn: row.waitingOn,
            ask: askFor(row) || askByKey.get(row.key) || null,
            overlap: row.overlap ? row.overlap.copy : null,
            nearMiss: row.nearMiss ? row.nearMiss.copy : null,
          })),
        }
      : null,
    overnight: brief.overnight || null,
    receipt: brief.receipt
      ? {
          weekLabel: brief.receipt.weekLabel,
          cityPair: brief.receipt.cityPair,
          hoursLost: brief.receipt.hoursLost,
          hoursSaved: brief.receipt.hoursSaved,
          headline: brief.receipt.headline,
          nearMisses: (brief.receipt.nearMisses || []).map((row) => ({
            key: row.key,
            copy: row.copy,
          })),
        }
      : null,
    routing: brief.routing
      ? {
          headline: brief.routing.headline,
          items: routingItems,
        }
      : null,
    handoffScore: brief.handoffScore
      ? {
          score: brief.handoffScore.score,
          label: brief.handoffScore.label,
          statusCopy: brief.handoffScore.statusCopy,
          validated: brief.handoffScore.validated,
          trend: brief.handoffScore.trend ? brief.handoffScore.trend.headline : null,
          weekly: brief.handoffScore.trend && brief.handoffScore.trend.weekly ? brief.handoffScore.trend.weekly.headline : null,
        }
      : null,
    handoffCost: presentCost(brief.handoffCost),
    dontWake: presentGuard(brief.wakeGuard),
  };
}

function zoneShort(tz) {
  if (tz === 'America/Los_Angeles') return 'PT';
  if (tz === 'Africa/Lagos') return 'WAT';
  return String(tz || '').split('/').pop().replace(/_/g, ' ');
}

function presentCost(cost) {
  if (!cost) return null;
  return {
    measure: cost.since ? 'hours tickets waited on a sleeping city since the start of last night (same window as Ghost Hours), including anything still waiting now' : 'hours tickets waited on a sleeping city',
    since: cost.since || null,
    hoursWaited: cost.hours,
    lastNightHours: cost.nightHours == null ? null : cost.nightHours,
    sinceLabel: cost.sinceLocal ? `since ${cost.sinceLocal} ${zoneShort(cost.sinceTz)}` : null,
    say: cost.sinceLocal && cost.nightHours != null
      ? `${cost.nightHours} h overnight; ${cost.hours} h since ${cost.sinceLocal} ${zoneShort(cost.sinceTz)} including tickets still waiting`
      : `${cost.hours} h waited on a sleeping city`,
    dollars: cost.amount,
    ratePerHour: cost.rate,
    runningPerHour: cost.perHour,
    waitingNow: (cost.waitingNow || []).map((row) => ({ key: row.key, waitingOn: row.waitingOn, hours: row.hours })),
    basis: cost.basis,
    simulated: cost.simulated,
  };
}

function presentGuard(guard) {
  if (!guard) return null;
  return {
    headline: guard.headline,
    people: (guard.people || []).map((p) => ({ name: p.displayName, city: p.city, verdict: p.verdict, copy: p.copy })),
    footer: guard.footer,
  };
}

function presentGhost(brief) {
  const ghost = brief.ghostHours;
  if (!ghost) return { headline: 'No Ghost Hours yet — compile a brief first.' };
  return {
    window: ghost.window,
    totals: ghost.totals,
    events: (ghost.events || []).map((e) => ({ at: e.at, key: e.key, actor: e.actor, city: e.city, kind: e.kind, label: sanitizeText(e.label) })),
    lanes: (ghost.lanes || []).map((l) => ({ key: l.key, summary: l.summary, waitedLastNightHours: l.waitedHours, stillWaitingOn: l.openOn || null })),
    currentNextMove: ghost.nextMove || null,
    finishThese: (brief.finishThese || []).slice(0, 3).map((i) => ({ key: i.key, summary: i.summary })),
    agedBlockers: (brief.agedBlockers || []).slice(0, 3).map((i) => ({ key: i.key, summary: i.summary, blockedFor: i.ageLabel, blockedSince: i.sinceLabel || null, say: i.ageLabel ? `${i.ageLabel}${i.sinceLabel ? `, ${i.sinceLabel}` : ''}` : null })),
    handoffCost: presentCost(brief.handoffCost),
    doNotReopen: (brief.doNotReopen || []).slice(0, 2).map((l) => ({ key: l.issueKey || l.key, quote: sanitizeText(l.quote) })),
    dontWake: presentGuard(brief.wakeGuard),
    simulated: ghost.simulated,
  };
}

async function getLatestBrief(payload) {
  const brief = await briefFor(payload);
  if (brief.error) return brief;
  return presentBriefForRovo(brief);
}

async function getAlmostDone(payload) {
  const brief = await briefFor(payload);
  if (brief.error) return brief;
  return {
    headline: brief.headline,
    finishThese: brief.finishThese,
    first15: (brief.first15 || [])
      .filter((item) => item.action && item.action.startsWith('Finish'))
      .map((item) => ({
        ...item,
        reason: sanitizeText(item.reason),
        action: sanitizeText(item.action),
      })),
  };
}

async function getDecisions(payload) {
  const brief = await briefFor(payload);
  if (brief.error) return brief;
  return {
    doNotReopen: (brief.doNotReopen || []).map((lock) => ({
      ...lock,
      quote: sanitizeText(lock.quote),
    })),
  };
}


async function askOvernightQuestion(payload) {
  const brief = await briefFor(payload);
  if (brief.error) return brief;
  const question = payload && payload.question;
  if (!question) return { error: 'Please provide a question for the other city.' };
  const shifts = await loadShifts(kvs);
  return askOvernight({
    kvs,
    projectKey: brief.projectKey,
    question,
    brief,
    shifts,
    now: new Date(),
  });
}

async function getOvernightAnswers(payload) {
  const brief = await briefFor(payload);
  if (brief.error) return brief;
  if (brief.overnight) return brief.overnight;
  const shifts = await loadShifts(kvs);
  const records = await loadOvernight(kvs, brief.projectKey);
  return summarizeOvernight(records, { brief, shifts, now: new Date() });
}

async function getGhostHours(payload) {
  const brief = await briefFor(payload);
  if (brief.error) return brief;
  return presentGhost(brief);
}

async function saveNextMove(payload) {
  const brief = await briefFor(payload);
  if (brief.error) return brief;
  const ghost = brief.ghostHours;
  if (!ghost || !ghost.window) return { error: 'There is no Ghost Hours replay for this project yet.' };
  const text = normalizeNextMove(payload && payload.nextMove);
  if (!text) return { error: 'Please provide the next move text.' };
  const allowed = [...new Set((ghost.events || []).map((e) => e.key).concat((brief.finishThese || []).map((i) => i.key), (brief.agedBlockers || []).map((i) => i.key), (brief.doNotReopen || []).map((l) => l.issueKey || l.key)))];
  const record = { text, keys: keysIn(text, allowed), source: 'rovo', savedAt: new Date().toISOString() };
  await kvs.set(NEXT_MOVE_KEY(brief.projectKey, ghost.window.end), record);
  return { saved: true, nextMove: record, shownIn: 'the end of Ghost Hours on the Orbit project page' };
}

async function draftHandoffNote(payload) {
  const brief = await briefFor(payload);
  if (brief.error) return brief;
  const draft = brief.handoff || {};
  return {
    draft: draft.text,
    lines: draft.lines,
    suggestedTickets: draft.issueKeys,
    alreadyPosted: draft.posted ? { at: draft.posted.postedAt, tickets: draft.posted.postedTo } : null,
    dontWake: presentGuard(brief.wakeGuard),
    handoffCost: presentCost(brief.handoffCost),
  };
}

async function postHandoffNote(payload) {
  const brief = await briefFor(payload);
  if (brief.error) return brief;
  try {
    const client = asUser();
    const record = await postHandoff({
      kvs,
      requestJira: client.requestJira.bind(client),
      route,
      projectKey: brief.projectKey,
      brief,
      text: payload && payload.note,
      issueKeys: payload && payload.issueKeys,
      via: 'rovo',
    });
    return { posted: true, ...record };
  } catch (err) {
    return { error: (err && err.message) || 'Could not post the handoff note.' };
  }
}

module.exports = {
  getGhostHours,
  saveNextMove,
  draftHandoffNote,
  postHandoffNote,
  getLatestBrief,
  getAlmostDone,
  getDecisions,
  askOvernightQuestion,
  getOvernightAnswers,
  presentBriefForRovo,
  briefFor,
};
