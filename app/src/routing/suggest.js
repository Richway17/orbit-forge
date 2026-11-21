'use strict';

const { isInShift, formatClock, DEFAULT_SHIFTS } = require('../brief/shifts');
const { findShift, otherShift, DEFAULT_PEOPLE, isWeekend } = require('../tax/compute');
const { nextWeekdayShiftStart } = require('../questions/queue');
const { formatSpan, firstName } = require('../tax/overlap');
const { buildKnowledgeIndex, knowledgeFor, personKey } = require('./knowledge');
const { DEMO_CLOSED, KNOWLEDGE_DISCLAIMER } = require('./demo');
const { replaceRelayBranding } = require('../lib/branding');

const TZ_ABBR = {
  'Africa/Lagos': 'WAT',
  'America/Los_Angeles': 'PT',
  'Europe/London': 'UK',
};

const AWAKE_KNOWLEDGE_MIN = 2;

function issueLooksLikeDemo(issue) {
  const labels = (issue && issue.labels) || [];
  return labels.includes('relay-demo') || labels.some((label) => String(label).startsWith('relay-slug-'));
}

function personOnWaitingSide(person, waitingOn, shifts = DEFAULT_SHIFTS) {
  if (!person || waitingOn == null || waitingOn === '') return true;
  const waiting = findShift(shifts, waitingOn);
  if (!waiting) {
    const needle = String(waitingOn).toLowerCase();
    return [person.city, person.shiftId, person.timezone].some(
      (value) => value && String(value).toLowerCase() === needle
    );
  }
  const personShift = findShift(shifts, person.shiftId || person.timezone || person.city);
  if (personShift) return personShift.id === waiting.id;
  return person.shiftId === waiting.id || person.city === waiting.name || person.timezone === waiting.timezone;
}

function waitingOnForItem(item, brief, issue) {
  const tickets = (brief && brief.timeZoneTax && brief.timeZoneTax.tickets) || [];
  const tax = item && item.key ? tickets.find((ticket) => ticket.key === item.key) : null;
  if (tax && (tax.waitingOnId || tax.waitingOn)) return tax.waitingOnId || tax.waitingOn;
  if (item && (item.waitingOnId || item.waitingOn)) return item.waitingOnId || item.waitingOn;
  if (issue && (issue.waitingOnId || issue.waitingOn)) return issue.waitingOnId || issue.waitingOn;
  return null;
}

function tzAbbr(timeZone) {
  return TZ_ABBR[timeZone] || timeZone;
}

function personAvailability(person, { shifts = DEFAULT_SHIFTS, now = new Date() } = {}) {
  if (!person) return null;
  const instant = now instanceof Date ? now : new Date(now);
  const shift = findShift(shifts, person.shiftId || person.timezone || person.city);
  if (!shift) {
    return { state: 'unknown', copy: null, person };
  }
  const name = firstName(person.displayName);
  if (isInShift(shift, instant) && !isWeekend(instant, shift.timezone)) {
    return {
      state: 'awake',
      copy: 'awake now',
      firstName: name,
      shiftId: shift.id,
      timezone: shift.timezone,
      wakesAt: null,
    };
  }
  const wakesAt = nextWeekdayShiftStart(shift, instant);
  if (!wakesAt) {
    return { state: 'asleep', copy: 'asleep', firstName: name, shiftId: shift.id, timezone: shift.timezone };
  }
  const ms = Math.max(0, wakesAt.getTime() - instant.getTime());
  const local = formatClock(wakesAt, shift.timezone);
  const abbr = tzAbbr(shift.timezone);
  return {
    state: 'asleep',
    copy: `wakes at ${local} ${abbr} (in ${formatSpan(ms)})`,
    firstName: name,
    shiftId: shift.id,
    timezone: shift.timezone,
    wakesAt: wakesAt.toISOString(),
    wakesLocal: `${local} ${abbr}`,
    minutesUntil: Math.round(ms / 60000),
  };
}

function suggestionCopy(person, availability, reason) {
  const name = firstName(person.displayName);
  const status = availability && availability.copy ? availability.copy : 'asleep';
  if (reason) return `Ask ${name}, ${status}, ${reason}`;
  return `Ask ${name}, ${status}`;
}

function rankCandidates(candidates, { now, shifts, waitingOn } = {}) {
  let scored = candidates
    .map((candidate) => {
      const availability = personAvailability(candidate.person, { shifts, now });
      return { ...candidate, availability };
    })
    .filter((row) => row.person && row.person.displayName);

  if (waitingOn != null && waitingOn !== '') {
    const onSide = scored.filter((row) => personOnWaitingSide(row.person, waitingOn, shifts));
    if (onSide.length) scored = onSide;
  }

  const awake = scored
    .filter((row) => row.availability && row.availability.state === 'awake' && row.knowledge.score >= AWAKE_KNOWLEDGE_MIN)
    .sort((a, b) => b.knowledge.score - a.knowledge.score || a.person.displayName.localeCompare(b.person.displayName));
  if (awake[0]) return awake[0];

  // Prefer the person who knows the work, not whoever in the roster wakes first.
  const waking = scored
    .filter((row) => row.knowledge.score > 0 && row.availability && row.availability.wakesAt)
    .sort((a, b) => b.knowledge.score - a.knowledge.score || new Date(a.availability.wakesAt) - new Date(b.availability.wakesAt));
  if (waking[0]) return waking[0];

  const nextUp = scored
    .filter((row) => row.availability && row.availability.wakesAt)
    .sort((a, b) => new Date(a.availability.wakesAt) - new Date(b.availability.wakesAt));
  if (nextUp[0]) return nextUp[0];

  return scored.sort((a, b) => b.knowledge.score - a.knowledge.score)[0] || null;
}

function toSuggestion(choice) {
  if (!choice) return null;
  const { person, availability, knowledge } = choice;
  return {
    displayName: person.displayName,
    firstName: firstName(person.displayName),
    accountId: person.accountId || null,
    city: person.city || (availability && availability.timezone),
    state: availability ? availability.state : 'unknown',
    wakesAt: availability && availability.wakesAt ? availability.wakesAt : null,
    wakesLocal: availability && availability.wakesLocal ? availability.wakesLocal : null,
    reason: knowledge && knowledge.reason,
    knowledgeScore: knowledge ? knowledge.score : 0,
    similarCount: knowledge ? knowledge.similarCount : 0,
    copy: suggestionCopy(person, availability, knowledge && knowledge.reason),
  };
}

function refreshSuggestion(suggestion, { people = DEFAULT_PEOPLE, shifts = DEFAULT_SHIFTS, now = new Date() } = {}) {
  if (!suggestion || !suggestion.displayName) return suggestion || null;
  const person =
    (people || []).find((row) => row.displayName === suggestion.displayName || row.accountId === suggestion.accountId) || {
      displayName: suggestion.displayName,
      accountId: suggestion.accountId,
      shiftId: suggestion.shiftId,
      timezone: suggestion.timezone || suggestion.city,
      city: suggestion.city,
    };
  const availability = personAvailability(person, { shifts, now });
  return {
    ...suggestion,
    state: availability ? availability.state : suggestion.state,
    wakesAt: availability && availability.wakesAt ? availability.wakesAt : suggestion.wakesAt,
    wakesLocal: availability && availability.wakesLocal ? availability.wakesLocal : suggestion.wakesLocal,
    copy: suggestionCopy(person, availability, suggestion.reason),
  };
}

function commentsFor(issue, commentsByIssue) {
  if (issue && issue.comments) return issue.comments;
  if (issue && issue.key && commentsByIssue) return commentsByIssue[issue.key] || [];
  return [];
}

function routeSubject(subject, { knowledge, people = DEFAULT_PEOPLE, shifts = DEFAULT_SHIFTS, now = new Date(), comments = [], assignee = null, components = [], waitingOn = null } = {}) {
  const roster = knowledge && knowledge.length ? knowledge : people;
  const candidates = roster.map((person) => ({
    person,
    knowledge: knowledgeFor(person, subject, { comments, assignee, components }),
  }));
  // Always consider configured shift people even if the index missed them.
  for (const person of people) {
    if (!candidates.some((row) => personKey(row.person) === personKey(person))) {
      candidates.push({ person, knowledge: knowledgeFor(person, subject, { comments, assignee, components }) });
    }
  }
  return toSuggestion(rankCandidates(candidates, { now, shifts, waitingOn }));
}

function uniqueItems(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const id = item.id || item.key;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(item);
  }
  return out;
}

function routeBrief(brief, {
  issues = [],
  commentsByIssue = {},
  knowledge,
  people = DEFAULT_PEOPLE,
  shifts = DEFAULT_SHIFTS,
  now = new Date(),
  simulated = false,
} = {}) {
  const issueMap = new Map((issues || []).map((issue) => [issue.key, issue]));
  const items = [];

  const blockers = (brief && brief.agedBlockers) || [];
  const queued = ((brief && brief.overnight && brief.overnight.questions) || []).filter((row) => row.status === 'queued');

  for (const blocker of blockers) {
    const issue = issueMap.get(blocker.key) || blocker;
    const suggestion = routeSubject(blocker.summary || issue.summary, {
      knowledge,
      people,
      shifts,
      now,
      comments: commentsFor(issue, commentsByIssue),
      assignee: issue.assignee || (blocker.assignee && typeof blocker.assignee === 'object' ? blocker.assignee : null),
      components: issue.components || [],
      waitingOn: waitingOnForItem(blocker, brief, issue),
    });
    items.push({
      id: blocker.key,
      key: blocker.key,
      kind: 'blocker',
      summary: blocker.summary || issue.summary || '',
      suggestion,
    });
  }

  for (const question of queued) {
    const askedFrom = question.askedFrom || question.from || null;
    const waitingOn = askedFrom && otherShift(shifts, askedFrom) ? otherShift(shifts, askedFrom).id : null;
    const suggestion = routeSubject(question.question, {
      knowledge,
      people,
      shifts,
      now,
      comments: [],
      assignee: null,
      components: [],
      waitingOn,
    });
    items.push({
      id: question.id || question.question,
      key: null,
      kind: 'question',
      summary: question.question,
      suggestion,
    });
  }

  const routed = uniqueItems(items).filter((item) => item.suggestion);
  const awakeCount = routed.filter((item) => item.suggestion.state === 'awake').length;
  const headline = routed.length
    ? `${awakeCount} of ${routed.length} can be asked now.`
    : 'No one to route right now.';

  return {
    headline,
    items: routed,
    simulated,
    disclaimer: simulated ? KNOWLEDGE_DISCLAIMER : null,
  };
}

function refreshRouting(routing, { people = DEFAULT_PEOPLE, shifts = DEFAULT_SHIFTS, now = new Date() } = {}) {
  if (!routing) return routing;
  const items = (routing.items || []).map((item) => ({
    ...item,
    suggestion: refreshSuggestion(item.suggestion, { people, shifts, now }),
  }));
  const awakeCount = items.filter((item) => item.suggestion && item.suggestion.state === 'awake').length;
  return {
    ...routing,
    items,
    headline: items.length ? `${awakeCount} of ${items.length} can be asked now.` : routing.headline,
  };
}


function rewriteNameInCopy(copy, fromName, toName) {
  if (!copy || !fromName || !toName || fromName === toName) return copy;
  const firstFrom = firstName(fromName);
  const firstTo = firstName(toName);
  return String(copy)
    .replace(new RegExp(`\\b${fromName}\\b`, 'g'), toName)
    .replace(new RegExp(`\\b${firstFrom}\\b`, 'g'), firstTo);
}

/**
 * Make every person suggestion on the brief use the same waiting-side
 * router as "Awake and knows", and strip leftover Relay wording from
 * locked-decision quotes.
 */
function alignPeopleOnBrief(brief, { knowledge, people = DEFAULT_PEOPLE, shifts = DEFAULT_SHIFTS, now = new Date() } = {}) {
  if (!brief) return brief;
  const items = (brief.routing && brief.routing.items) || [];
  const byKey = new Map();
  for (const item of items) {
    if (item && item.key && item.suggestion) byKey.set(item.key, item.suggestion);
  }

  function suggestionFor(ticket) {
    if (!ticket) return null;
    if (ticket.key && byKey.has(ticket.key)) return byKey.get(ticket.key);
    const waitingOn = waitingOnForItem(ticket, brief, ticket);
    return routeSubject(ticket.summary || '', {
      knowledge,
      people,
      shifts,
      now,
      comments: commentsFor(ticket, null),
      assignee: ticket.assignee || null,
      components: ticket.components || [],
      waitingOn,
    });
  }

  if (brief.timeZoneTax && Array.isArray(brief.timeZoneTax.tickets)) {
    for (const ticket of brief.timeZoneTax.tickets) {
      const suggestion = suggestionFor(ticket);
      if (!suggestion) continue;
      ticket.unblockedBy = {
        displayName: suggestion.displayName,
        firstName: suggestion.firstName,
        city: suggestion.city,
        accountId: suggestion.accountId,
        awake: suggestion.state === 'awake',
        status: suggestion.state === 'awake' ? 'awake now' : suggestion.copy,
        copy: suggestion.copy,
      };
      if (ticket.overlap && ticket.overlap.personName && ticket.overlap.personName !== suggestion.displayName) {
        ticket.overlap = {
          ...ticket.overlap,
          personName: suggestion.displayName,
          firstName: suggestion.firstName,
          copy: rewriteNameInCopy(ticket.overlap.copy, ticket.overlap.personName, suggestion.displayName),
        };
      }
      if (ticket.nearMiss && ticket.nearMiss.personName && ticket.nearMiss.personName !== suggestion.displayName) {
        ticket.nearMiss = {
          ...ticket.nearMiss,
          personName: suggestion.displayName,
          firstName: suggestion.firstName,
          copy: rewriteNameInCopy(ticket.nearMiss.copy, ticket.nearMiss.personName, suggestion.displayName),
        };
      }
    }
  }

  if (Array.isArray(brief.agedBlockers)) {
    for (const blocker of brief.agedBlockers) {
      const suggestion = suggestionFor(blocker);
      if (suggestion) blocker.suggestion = suggestion;
    }
  }

  if (Array.isArray(brief.doNotReopen)) {
    brief.doNotReopen = brief.doNotReopen.map((lock) => ({
      ...lock,
      quote: lock && lock.quote ? replaceRelayBranding(lock.quote) : lock.quote,
    }));
  }

  if (Array.isArray(brief.first15)) {
    brief.first15 = brief.first15.map((item) => ({
      ...item,
      reason: item && item.reason ? replaceRelayBranding(item.reason) : item.reason,
      action: item && item.action ? replaceRelayBranding(item.action) : item.action,
    }));
  }

  return brief;
}

function knowledgeForBrief({ issues = [], people = DEFAULT_PEOPLE, simulated = false } = {}) {
  // Restore seeded closed-ticket knowledge whenever this looks like the
  // Lagos–SF demo, even if a rebuild dropped the simulated flag.
  const restoreDemo = Boolean(simulated || (issues || []).some(issueLooksLikeDemo));
  return buildKnowledgeIndex({
    issues,
    extraClosed: restoreDemo ? DEMO_CLOSED : [],
    people,
  });
}

module.exports = {
  tzAbbr,
  personAvailability,
  suggestionCopy,
  routeSubject,
  routeBrief,
  refreshRouting,
  refreshSuggestion,
  knowledgeForBrief,
  alignPeopleOnBrief,
  AWAKE_KNOWLEDGE_MIN,
  personOnWaitingSide,
  waitingOnForItem,
  issueLooksLikeDemo,
};
