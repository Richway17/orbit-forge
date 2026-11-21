'use strict';

const { DEFAULT_SHIFTS, outgoingIncoming, HOUR_MS, normalizeShifts, isLegacyDefaultShifts, sanitizeShifts } = require('./shifts');
const { requireProjectKey, normalizeProjectKey, normalizeVerdict, normalizeReason } = require('../lib/validate');
const { assembleBrief, issueRoleOnBrief } = require('./assemble');
const { searchProjectIssues } = require('../jira/client');
const { computeHandoffScore, combineHandoffScore } = require('./score');
const { batonKey, buildAcceptance, issueKeysFromBrief } = require('./baton');
const { addIssueComment, setIssueProperty, getMyself } = require('../jira/write');
const { computeProjectTax } = require('../tax/compute');
const { ensureDemoTaxHistories, syncDemoIssueCopy, slugFromLabels, DEMO_ISSUES, applyOrbitBrandingToFetched, applyOrbitBrandingToValue } = require('../jira/seed');
const { loadOvernight, summarizeOvernight } = require('../questions/queue');
const { ensureDemoQuestions } = require('../questions/demo');
const { enrichBrief, taxMissingLiveFields } = require('../tax/receipt');
const { knowledgeForBrief, routeBrief, refreshRouting, alignPeopleOnBrief } = require('../routing/suggest');
const { TREND_KEY, buildDemoTrend, summarizeTrend, mergeToday, ymd, recentWeekdays } = require('./trend');

const SHIFTS_KEY = 'shifts';
const WATCHED_KEY = 'watched-projects';
const BATON_PROPERTY = 'relay-baton';
const briefKey = (projectKey) => `brief:${String(projectKey).toUpperCase()}`;
// Bump this when cached briefs must be rebuilt on next load (both environments).
const BRIEF_SCHEMA = 4;
const compileStampKey = (projectKey, outgoing) =>
  `compiled:${String(projectKey).toUpperCase()}:${outgoing.id}:${outgoing.window.end.toISOString()}`;

function shiftIdsOf(shifts) {
  return Array.isArray(shifts) ? shifts.map((s) => s.id).join(',') : '';
}

async function loadShifts(kvs) {
  const stored = await kvs.get(SHIFTS_KEY);
  const shifts = normalizeShifts(stored);
  const migrated = isLegacyDefaultShifts(stored) || !Array.isArray(stored) || !stored.length;
  if (migrated && shiftIdsOf(stored) !== shiftIdsOf(shifts)) {
    await kvs.set(SHIFTS_KEY, shifts);
  }
  console.log(JSON.stringify({
    event: 'relay.loadShifts',
    stored: Array.isArray(stored) ? stored.map((s) => ({ id: s.id, name: s.name })) : stored || null,
    used: shifts.map((s) => ({ id: s.id, name: s.name })),
    migrated: Boolean(migrated && shiftIdsOf(stored) !== shiftIdsOf(shifts)),
  }));
  return shifts;
}

/**
 * A cached brief is stale when it was compiled against a different shift pair
 * (the v1 default trio left a London → Lagos brief in KVS).
 */
function briefShiftsAreStale(brief, shifts, now = new Date()) {
  if (!brief || !brief.outgoingShift || !brief.incomingShift) return { stale: true, reason: 'missing-shifts' };
  const configured = Array.isArray(shifts) ? shifts : [];
  const ids = new Set(configured.map((s) => s.id));
  const names = new Set(configured.map((s) => s.name));
  if (!ids.has(brief.outgoingShift.id) || !ids.has(brief.incomingShift.id)) {
    return { stale: true, reason: 'shift-id-not-configured', brief: [brief.outgoingShift.id, brief.incomingShift.id] };
  }
  if (
    (brief.outgoingShift.name && !names.has(brief.outgoingShift.name)) ||
    (brief.incomingShift.name && !names.has(brief.incomingShift.name))
  ) {
    return { stale: true, reason: 'shift-name-not-configured', brief: [brief.outgoingShift.name, brief.incomingShift.name] };
  }
  const pair = outgoingIncoming(configured, now);
  if (brief.outgoingShift.id !== pair.outgoing.id || brief.incomingShift.id !== pair.incoming.id) {
    return {
      stale: true,
      reason: 'outgoing-incoming-mismatch',
      brief: [brief.outgoingShift.id, brief.incomingShift.id],
      expected: [pair.outgoing.id, pair.incoming.id],
    };
  }
  return { stale: false, reason: null };
}

async function saveShifts(kvs, shifts) {
  const next = sanitizeShifts(shifts);
  await kvs.set(SHIFTS_KEY, next);
  return next;
}

async function watchProject(kvs, projectKey) {
  const key = normalizeProjectKey(projectKey);
  if (!key) return;
  const existing = (await kvs.get(WATCHED_KEY)) || [];
  if (existing.includes(key)) return existing;
  const next = [...existing, key];
  await kvs.set(WATCHED_KEY, next);
  return next;
}


function attachRouting(brief, { now = new Date(), shifts, issues = [], commentsByIssue = {} } = {}) {
  if (!brief) return brief;
  const simulated = Boolean((brief.timeZoneTax && brief.timeZoneTax.simulated) || (issues || []).some((issue) => (issue.labels || []).includes('relay-demo')));
  const knowledge = knowledgeForBrief({ issues, simulated });
  if (issues.length || !brief.routing) {
    brief.routing = routeBrief(brief, {
      issues,
      commentsByIssue,
      knowledge,
      shifts,
      now,
      simulated,
    });
  } else {
    brief.routing = refreshRouting(brief.routing, { shifts, now });
  }
  return alignPeopleOnBrief(brief, { knowledge, shifts, now });
}

function todayTrendPoint(combined, now, timeZone = 'Africa/Lagos') {
  const days = recentWeekdays(now, timeZone, 10);
  const today = days[days.length - 1] || { date: ymd(now, timeZone), label: ymd(now, timeZone) };
  return {
    date: today.date,
    label: today.label,
    score: combined.score,
    verdict: combined.verdict,
    validated: combined.validated,
    seeded: !combined.validated,
  };
}

async function attachScore(kvs, brief, { now = new Date(), timeZone = 'Africa/Lagos' } = {}) {
  if (!brief) return brief;
  const readiness =
    (brief.handoffScore && brief.handoffScore.readiness) ||
    brief.handoffScore ||
    computeHandoffScore({ brief, issues: [] });
  const combined = combineHandoffScore({
    readiness,
    receipt: brief.receipt,
    tax: brief.timeZoneTax,
    baton: brief.baton,
    incomingName: brief.incomingShift && brief.incomingShift.name,
  });
  const simulated = Boolean(brief.timeZoneTax && brief.timeZoneTax.simulated);
  let records = kvs && brief.projectKey ? await kvs.get(TREND_KEY(brief.projectKey)) : null;
  if ((!records || !records.length) && simulated) {
    records = buildDemoTrend({ now, timeZone, todayScore: combined.score, todayVerdict: combined.verdict });
    if (kvs && brief.projectKey) await kvs.set(TREND_KEY(brief.projectKey), records);
  } else if (Array.isArray(records) && records.length) {
    const existing = records.find((point) => point.date === ymd(now, timeZone));
    if (!(existing && existing.validated && !combined.validated)) {
      records = mergeToday(records, todayTrendPoint(combined, now, timeZone));
      if (kvs && brief.projectKey) await kvs.set(TREND_KEY(brief.projectKey), records);
    }
  }
  const seeded = Boolean(simulated || (records || []).some((point) => point.seeded));
  brief.handoffScore = {
    ...combined,
    trend: summarizeTrend(records || [], { simulated: seeded }),
  };
  return brief;
}

async function attachBaton(kvs, brief) {
  if (!brief) return brief;
  if (!brief.handoffScore) {
    brief.handoffScore = computeHandoffScore({ brief, issues: [] });
  }
  const endedAt = brief.outgoingShift && brief.outgoingShift.endedAt;
  const stored = await kvs.get(batonKey(brief.projectKey, endedAt));
  if (stored) brief.baton = stored;
  return brief;
}

async function attachOvernight(kvs, brief, opts = {}) {
  if (!brief) return brief;
  const now = opts.now || new Date();
  const usedShifts = opts.shifts || (await loadShifts(kvs));
  let records = await loadOvernight(kvs, brief.projectKey);
  if ((!records || !records.length) && brief.timeZoneTax && brief.timeZoneTax.simulated) {
    records = await ensureDemoQuestions(kvs, brief, { now, shifts: usedShifts });
  }
  applyOrbitBrandingToValue(records);
  brief.overnight = summarizeOvernight(records, { brief, shifts: usedShifts, now });
  applyOrbitBrandingToValue(brief.overnight);
  applyOrbitBrandingToValue(brief.doNotReopen);
  applyOrbitBrandingToValue(brief.first15);
  enrichBrief(brief, { shifts: usedShifts, now });
  attachRouting(brief, {
    now,
    shifts: usedShifts,
    issues: opts.issues || [],
    commentsByIssue: opts.commentsByIssue || {},
  });
  await attachScore(kvs, brief, { now });
  return brief;
}

async function loadBrief(kvs, projectKey, opts = {}) {
  projectKey = normalizeProjectKey(projectKey);
  if (!projectKey) return null;
  const brief = (await kvs.get(briefKey(projectKey))) || null;
  await attachBaton(kvs, brief);
  return attachOvernight(kvs, brief, opts);
}

/**
 * Compile an Orbit brief for a project.
 * `clients.searchProjectIssues(projectKey)` must return { issues, commentsByIssue }.
 */

function briefItemSummaries(brief) {
  const items = [
    ...((brief && brief.finishThese) || []),
    ...((brief && brief.doNotReopen) || []),
    ...((brief && brief.agedBlockers) || []),
    ...((brief && brief.timeZoneTax && brief.timeZoneTax.tickets) || []),
  ];
  return items.map((item) => item && item.summary).filter(Boolean);
}

/**
 * A production (or other) install can compile a 0-tax brief from the shared
 * Lagos–SF demo tickets before this environment has hydrated tax stamps,
 * overnight answers, or routing knowledge into its own KVS. Detect that
 * and force a recompile — no new scopes or public triggers.
 */
function needsDemoHydration(brief) {
  if (!brief) return false;
  if (brief.timeZoneTax && brief.timeZoneTax.simulated) return false;
  const summaries = new Set(DEMO_ISSUES.map((spec) => spec.summary));
  return briefItemSummaries(brief).some((summary) => summaries.has(summary));
}

async function compileBrief({ kvs, projectKey, clients, source = 'jira', now = new Date() }) {
  projectKey = requireProjectKey(projectKey);
  const shifts = await loadShifts(kvs);
  const fetched = await clients.searchProjectIssues(projectKey);
  let histories = fetched.taxHistories || {};
  if (clients && clients.requestJira && clients.route) {
    try {
      const stamped = await ensureDemoTaxHistories(clients.requestJira, clients.route, fetched.issues || [], now);
      histories = { ...histories, ...stamped };
    } catch (err) {
      console.log(JSON.stringify({ event: 'orbit.taxEnsureFailed', error: err && err.message }));
    }
    try {
      const demoIssues = (fetched.issues || [])
        .map((issue) => ({ key: issue.key, slug: issue.slug || slugFromLabels(issue.labels), summary: issue.summary, description: issue.description, comments: issue.comments }))
        .filter((row) => row.slug);
      if (demoIssues.length) {
        await syncDemoIssueCopy(clients.requestJira, clients.route, demoIssues);
      }
    } catch (err) {
      console.log(JSON.stringify({ event: 'orbit.syncDemoCopyFailed', error: err && err.message }));
    }
    applyOrbitBrandingToFetched(fetched);
  } else {
    applyOrbitBrandingToFetched(fetched);
  }
  const brief = assembleBrief({
    projectKey: String(projectKey).toUpperCase(),
    issues: fetched.issues || [],
    commentsByIssue: fetched.commentsByIssue || {},
    shifts,
    now,
    source: fetched.source || source,
  });
  brief.schema = BRIEF_SCHEMA;
  brief.timeZoneTax = computeProjectTax({
    issues: fetched.issues || [],
    commentsByIssue: fetched.commentsByIssue || {},
    histories,
    shifts,
    now,
  });
  await watchProject(kvs, projectKey);
  const { outgoing } = outgoingIncoming(shifts, now);
  await kvs.set(compileStampKey(projectKey, outgoing), brief.generatedAt);
  await attachBaton(kvs, brief);
  await attachOvernight(kvs, brief, { now, shifts, issues: fetched.issues || [], commentsByIssue: fetched.commentsByIssue || {} });
  await kvs.set(briefKey(projectKey), brief);
  return brief;
}

async function getOrCompileBrief(opts) {
  const now = opts.now || new Date();
  const shifts = await loadShifts(opts.kvs);
  if (!opts.force) {
    const existing = await loadBrief(opts.kvs, opts.projectKey, { now, shifts });
    if (existing) {
      const check = briefShiftsAreStale(existing, shifts, now);
      const missingLive = taxMissingLiveFields(existing.timeZoneTax);
      const missingRouting = !existing.routing;
      const missingScore = !(existing.handoffScore && existing.handoffScore.trend);
      const unhydratedDemo = needsDemoHydration(existing);
      const staleSchema = existing.schema !== BRIEF_SCHEMA;
      if (!check.stale && existing.timeZoneTax && !missingLive && !missingRouting && !missingScore && !unhydratedDemo && !staleSchema) {
        console.log(JSON.stringify({
          event: 'relay.getOrCompileBrief',
          projectKey: opts.projectKey,
          rebuilt: false,
          outgoing: existing.outgoingShift && existing.outgoingShift.id,
          incoming: existing.incomingShift && existing.incomingShift.id,
        }));
        return existing;
      }
      console.log(JSON.stringify({
        event: 'relay.getOrCompileBrief',
        projectKey: opts.projectKey,
        rebuilt: true,
        reason: check.stale ? check.reason : staleSchema ? 'schema' : unhydratedDemo ? 'unhydrated-demo' : missingLive ? 'missing-receipt' : missingRouting ? 'missing-routing' : missingScore ? 'missing-score' : 'missing-tax',
        brief: check.brief,
        expected: check.expected || null,
      }));
    }
  }
  return compileBrief(opts);
}

function shouldCompileForOutgoing(shifts, now = new Date(), maxAgeMs = 70 * 60 * 1000) {
  const { outgoing } = outgoingIncoming(shifts, now);
  const endedAgo = now.getTime() - outgoing.window.end.getTime();
  return {
    outgoing,
    due: endedAgo >= 0 && endedAgo <= maxAgeMs,
    endedAgo,
  };
}

async function compileDueBriefs({ kvs, clients, now = new Date() }) {
  const shifts = await loadShifts(kvs);
  const check = shouldCompileForOutgoing(shifts, now);
  if (!check.due) {
    return { skipped: true, reason: 'No shift ended in the last hour', outgoing: check.outgoing.id };
  }
  const projects = ((await kvs.get(WATCHED_KEY)) || []).map(normalizeProjectKey).filter(Boolean);
  const compiled = [];
  const skipped = [];
  for (const projectKey of projects) {
    const stamp = await kvs.get(compileStampKey(projectKey, check.outgoing));
    if (stamp) {
      skipped.push(projectKey);
      continue;
    }
    const brief = await compileBrief({ kvs, projectKey, clients, source: 'jira', now });
    compiled.push(brief.projectKey);
  }
  return { skipped: false, compiled, already: skipped, outgoing: check.outgoing.id };
}


async function writeBatonToIssues(requestJira, route, acceptance, issueKeys) {
  const written = [];
  const failures = [];
  if (!requestJira || !route) return { written, failures };
  for (const issueKey of issueKeys || []) {
    try {
      await setIssueProperty(requestJira, route, issueKey, BATON_PROPERTY, {
        acceptedAt: acceptance.acceptedAt,
        acceptedBy: acceptance.acceptedBy,
        outgoingShift: acceptance.outgoingShift,
        incomingShift: acceptance.incomingShift,
      });
      await addIssueComment(requestJira, route, issueKey, acceptance.comment);
      written.push(issueKey);
    } catch (err) {
      failures.push({ key: issueKey, error: err && err.message ? err.message : String(err) });
    }
  }
  return { written, failures };
}

async function backfillBatonWrites({ kvs, requestJira, route, projectKey, brief, acceptance, key }) {
  const keys = issueKeysFromBrief(brief);
  const already = new Set(acceptance.writtenIssueKeys || []);
  const missing = keys.filter((issueKey) => !already.has(issueKey));
  if (!missing.length || !requestJira) {
    brief.baton = acceptance;
    return { backfilled: false, baton: acceptance };
  }
  const result = await writeBatonToIssues(requestJira, route, acceptance, missing);
  acceptance.issueKeys = keys;
  acceptance.writtenIssueKeys = [...already, ...result.written];
  if (result.failures.length) {
    acceptance.failures = [...(acceptance.failures || []), ...result.failures];
  }
  await kvs.set(key, acceptance);
  brief.baton = acceptance;
  await kvs.set(briefKey(projectKey), brief);
  console.log(JSON.stringify({
    event: 'relay.batonBackfill',
    projectKey,
    written: result.written,
    failures: result.failures.length,
  }));
  return { backfilled: result.written.length > 0, baton: acceptance };
}

async function acceptBaton({
  kvs,
  requestJira,
  route,
  projectKey,
  brief,
  accountId,
  displayName,
  now = new Date(),
  verdict = 'confirmed',
  reason = null,
}) {
  projectKey = requireProjectKey(projectKey);
  verdict = normalizeVerdict(verdict);
  reason = normalizeReason(reason);
  let current = brief;
  if (!current) current = await loadBrief(kvs, projectKey);
  if (!current) throw new Error('Compile a brief before accepting the baton.');

  const endedAt = current.outgoingShift && current.outgoingShift.endedAt;
  const key = batonKey(projectKey, endedAt);
  const existing = await kvs.get(key);
  if (existing && existing.acceptedAt) {
    const synced = await backfillBatonWrites({
      kvs,
      requestJira,
      route,
      projectKey,
      brief: current,
      acceptance: existing,
      key,
    });
    return { already: true, backfilled: Boolean(synced.backfilled), baton: synced.baton, brief: current };
  }

  let name = displayName || null;
  let id = accountId || null;
  if (requestJira && route && !name) {
    try {
      const me = await getMyself(requestJira, route);
      name = (me && (me.displayName || me.publicName)) || name;
      id = (me && me.accountId) || id;
    } catch {
      // Still record acceptance with the account id from context.
    }
  }

  const acceptance = buildAcceptance({
    projectKey,
    brief: current,
    accountId: id,
    displayName: name,
    now,
    verdict,
    reason,
  });

  const written = [];
  const failures = [];
  if (requestJira && route) {
    for (const issueKey of acceptance.issueKeys) {
      try {
        await setIssueProperty(requestJira, route, issueKey, BATON_PROPERTY, {
          acceptedAt: acceptance.acceptedAt,
          acceptedBy: acceptance.acceptedBy,
          outgoingShift: acceptance.outgoingShift,
          incomingShift: acceptance.incomingShift,
        });
        await addIssueComment(requestJira, route, issueKey, acceptance.comment);
        written.push(issueKey);
      } catch (err) {
        failures.push({ key: issueKey, error: err && err.message ? err.message : String(err) });
      }
    }
  }
  acceptance.writtenIssueKeys = written;
  if (failures.length) acceptance.failures = failures;

  await kvs.set(key, acceptance);
  current.baton = acceptance;
  await attachScore(kvs, current, { now });
  await kvs.set(briefKey(projectKey), current);
  return { already: false, baton: acceptance, brief: current };
}

module.exports = {
  SHIFTS_KEY,
  WATCHED_KEY,
  BATON_PROPERTY,
  briefKey,
  BRIEF_SCHEMA,
  loadShifts,
  saveShifts,
  watchProject,
  loadBrief,
  compileBrief,
  getOrCompileBrief,
  needsDemoHydration,
  shouldCompileForOutgoing,
  compileDueBriefs,
  acceptBaton,
  attachBaton,
  attachOvernight,
  attachRouting,
  attachScore,
  enrichBrief,
  briefShiftsAreStale,
  backfillBatonWrites,
  issueRoleOnBrief,
  DEFAULT_SHIFTS,
  HOUR_MS,
  searchProjectIssues,
};
