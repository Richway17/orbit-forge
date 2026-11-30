'use strict';

const { outgoingIncoming, formatClock } = require('./shifts');
const { classifyIssues } = require('./classify');
const { computeHandoffScore } = require('./score');
const { formatBlockedAge } = require('./blockedSince');

const MAX_SECTION = 5;

function countWord(n, singular, plural) {
  const noun = n === 1 ? singular : plural || `${singular}s`;
  return `${n} ${noun}`;
}

function displayName(user) {
  if (!user) return null;
  if (typeof user === 'string') return user;
  return user.displayName || user.name || null;
}

function uniquePeople(items, pick) {
  const seen = new Set();
  const people = [];
  for (const item of items) {
    const person = pick(item);
    if (!person) continue;
    const id = person.accountId || person.displayName || String(person);
    if (seen.has(id)) continue;
    seen.add(id);
    people.push(
      typeof person === 'string'
        ? { displayName: person, accountId: null }
        : { displayName: displayName(person), accountId: person.accountId || null }
    );
  }
  return people;
}

function headlineFor(brief) {
  const parts = [];
  if (brief.finishThese.length) {
    parts.push(countWord(brief.finishThese.length, 'ticket') + ' almost finished');
  }
  if (brief.doNotReopen.length) {
    parts.push(
      countWord(brief.doNotReopen.length, 'decision') + ' you should not reopen'
    );
  }
  if (brief.agedBlockers.length) {
    parts.push(countWord(brief.agedBlockers.length, 'blocker') + ' aged overnight');
  }
  if (!parts.length) {
    return 'Quiet handoff. Nothing is nearly done, locked, or aging overnight.';
  }
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase() + parts[0].slice(1) + '.';
  const last = parts.pop();
  const head = parts.join('. ');
  return head.charAt(0).toUpperCase() + head.slice(1) + '. ' + last.charAt(0).toUpperCase() + last.slice(1) + '.';
}

function first15(classified, doNotReopen) {
  const plan = [];
  const finish = classified
    .filter((item) => item.role === 'finish')
    .sort((a, b) => b.almostDoneScore - a.almostDoneScore);
  for (const item of finish) {
    plan.push({
      key: item.key,
      summary: item.summary,
      action: 'Finish this — do not restart it.',
      reason: item.almostDoneReasons[0] || 'Almost done on the outgoing shift',
    });
  }
  const blockers = classified
    .filter((item) => item.isAgedBlocker)
    .sort((a, b) => b.blockerAgeHours - a.blockerAgeHours);
  for (const item of blockers) {
    if (plan.some((row) => row.key === item.key)) continue;
    plan.push({
      key: item.key,
      summary: item.summary,
      action: 'Unstick or ping the outgoing shift.',
      reason: `Blocked for ${Math.round(item.blockerAgeHours)} hours`,
    });
  }
  for (const lock of doNotReopen) {
    if (plan.some((row) => row.key === lock.issueKey)) continue;
    plan.push({
      key: lock.issueKey,
      summary: lock.summary,
      action: 'Read the locked decision. Do not reopen it.',
      reason: lock.quote || 'Marked as a locked decision',
    });
  }
  return plan.slice(0, MAX_SECTION);
}

/**
 * Build an Orbit brief from issues + comments + shift context.
 * Pure function: no Forge APIs.
 */
function assembleBrief({
  projectKey,
  issues = [],
  commentsByIssue = {},
  shifts,
  now = new Date(),
  source = 'jira',
} = {}) {
  const relay = outgoingIncoming(shifts, now);
  const classified = classifyIssues(issues, {
    outgoingWindow: relay.outgoing.window,
    now,
    commentsByIssue,
  });

  const finishThese = classified
    .filter((item) => item.role === 'finish' || item.almostDoneScore >= 40)
    .sort((a, b) => b.almostDoneScore - a.almostDoneScore)
    .slice(0, MAX_SECTION)
    .map((item) => ({
      key: item.key,
      summary: item.summary,
      assignee: item.assignee,
      status: item.status,
      reasons: item.almostDoneReasons,
      score: item.almostDoneScore,
    }));

  const doNotReopen = [];
  const seenLocks = new Set();
  for (const item of classified) {
    for (const lock of item.decisions) {
      if (!lock.issueKey || seenLocks.has(lock.issueKey)) continue;
      seenLocks.add(lock.issueKey);
      doNotReopen.push(lock);
    }
  }
  const limitedLocks = doNotReopen.slice(0, MAX_SECTION);

  const agedBlockers = classified
    .filter((item) => item.isAgedBlocker)
    .sort((a, b) => b.blockerAgeHours - a.blockerAgeHours)
    .slice(0, MAX_SECTION)
    .map((item) => ({
      key: item.key,
      summary: item.summary,
      assignee: item.assignee,
      status: item.status,
      ageHours: Math.round(item.blockerAgeHours),
      ageLabel: formatBlockedAge(item.blockerAgeHours),
      // Kept so the age can be recomputed from "now" on every load instead of freezing at compile time.
      blockedSince: Number.isFinite(item.blockerAgeHours)
        ? new Date((now instanceof Date ? now : new Date(now)).getTime() - item.blockerAgeHours * 3600000).toISOString()
        : null,
      reason: item.blockerAgeHours >= 8
        ? formatBlockedAge(item.blockerAgeHours)
        : 'Marked as aged for the handoff',
    }));

  const pingWhenAwake = uniquePeople(
    [...finishThese, ...agedBlockers],
    (item) => item.assignee
  );

  const brief = {
    projectKey: projectKey || null,
    generatedAt: (now instanceof Date ? now : new Date(now)).toISOString(),
    outgoingShift: {
      id: relay.outgoing.id,
      name: relay.outgoing.name,
      timezone: relay.outgoing.timezone,
      start: relay.outgoing.start,
      end: relay.outgoing.end,
      endedAt: relay.outgoing.window.end.toISOString(),
      endedLocal: formatClock(relay.outgoing.window.end, relay.outgoing.timezone),
    },
    incomingShift: {
      id: relay.incoming.id,
      name: relay.incoming.name,
      timezone: relay.incoming.timezone,
      start: relay.incoming.start,
      end: relay.incoming.end,
      startsAt: relay.incoming.window.start.toISOString(),
      startsLocal: formatClock(relay.incoming.window.start, relay.incoming.timezone),
    },
    finishThese,
    doNotReopen: limitedLocks,
    agedBlockers,
    first15: first15(classified, limitedLocks),
    pingWhenAwake,
    source,
    classifiedCount: classified.length,
  };
  brief.headline = headlineFor(brief);
  brief.handoffScore = computeHandoffScore({ brief, issues });
  return brief;
}

function issueRoleOnBrief(brief, issueKey) {
  if (!brief || !issueKey) return { role: 'none', reason: 'No brief yet.' };
  const finish = (brief.finishThese || []).find((item) => item.key === issueKey);
  if (finish) {
    return {
      role: 'finish',
      label: 'Finish this',
      reason: (finish.reasons && finish.reasons[0]) || 'Almost done on the outgoing shift',
    };
  }
  const lock = (brief.doNotReopen || []).find((item) => item.issueKey === issueKey);
  if (lock) {
    return {
      role: 'decision',
      label: 'Do not reopen',
      reason: lock.quote || 'Marked as a locked decision',
    };
  }
  const blocker = (brief.agedBlockers || []).find((item) => item.key === issueKey);
  if (blocker) {
    return {
      role: 'blocker',
      label: 'Aged blocker',
      reason: blocker.reason || `Blocked for ${blocker.ageHours} hours`,
    };
  }
  return { role: 'none', label: 'Not on tonight’s Orbit', reason: 'This ticket is not on the current brief.' };
}

module.exports = {
  assembleBrief,
  headlineFor,
  first15,
  issueRoleOnBrief,
  MAX_SECTION,
};
