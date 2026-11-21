'use strict';

const { asUser, route } = require('@forge/api');
const { kvs } = require('@forge/kvs');
const { searchProjectIssues } = require('./jira/client');
const { getOrCompileBrief, loadShifts } = require('./brief/service');
const { askOvernight } = require('./questions/ask');
const { normalizeProjectKey } = require('./lib/validate');
const { loadOvernight, summarizeOvernight } = require('./questions/queue');
const { replaceRelayBranding } = require('./lib/branding');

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
  // Always compile a current brief so the agent cannot quote a stale KVS snapshot.
  return getOrCompileBrief({ kvs, projectKey, clients: clients(), force: true, now: new Date() });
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
          headline: brief.timeZoneTax.headline,
          totalHours: brief.timeZoneTax.totalHours,
          ticketCount: brief.timeZoneTax.ticketCount,
          tickets: (brief.timeZoneTax.tickets || []).slice(0, 5).map((row) => ({
            key: row.key,
            summary: row.summary,
            hours: row.hours,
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
        }
      : null,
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

module.exports = {
  getLatestBrief,
  getAlmostDone,
  getDecisions,
  askOvernightQuestion,
  getOvernightAnswers,
  presentBriefForRovo,
  briefFor,
};
