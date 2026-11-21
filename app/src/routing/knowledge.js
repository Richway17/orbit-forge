'use strict';

const STOP = new Set([
  'the', 'and', 'for', 'from', 'with', 'this', 'that', 'have', 'has', 'had',
  'are', 'was', 'were', 'been', 'being', 'into', 'onto', 'over', 'under',
  'waiting', 'wait', 'need', 'needs', 'please', 'just', 'not', 'off',
  'on', 'to', 'of', 'in', 'a', 'an', 'or', 'by', 'at', 'as', 'it',
  'is', 'be', 'do', 'did', 'does', 'should', 'would', 'could', 'about',
]);

function tokens(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((word) => word.length >= 3 && !STOP.has(word))
  );
}

function overlapCount(a, b) {
  let count = 0;
  for (const word of a) if (b.has(word)) count += 1;
  return count;
}

function isSimilar(summaryA, summaryB, min = 2) {
  return overlapCount(tokens(summaryA), tokens(summaryB)) >= min;
}

function personKey(person) {
  if (!person) return null;
  if (person.accountId) return `id:${person.accountId}`;
  if (person.displayName) return `name:${String(person.displayName).trim().toLowerCase()}`;
  return null;
}

function samePerson(a, b) {
  const left = personKey(a);
  const right = personKey(b);
  return Boolean(left && right && left === right);
}

function isDoneStatus(value) {
  const name = value && typeof value === 'object' ? value.name || value.key : value;
  return /^(done|closed|resolved|complete|cancelled|canceled)$/i.test(String(name || '').trim());
}

/**
 * Build a per-person knowledge index from live issues plus optional demo
 * closed tickets. Graph collaborators can be merged in via issue.collaborators.
 */
function buildKnowledgeIndex({ issues = [], extraClosed = [], people = [] } = {}) {
  const byKey = new Map();

  function ensure(person) {
    const key = personKey(person);
    if (!key) return null;
    if (!byKey.has(key)) {
      const roster = (people || []).find((row) => samePerson(row, person)) || {};
      byKey.set(key, {
        accountId: person.accountId || roster.accountId || null,
        displayName: person.displayName || roster.displayName,
        city: roster.city || person.city || null,
        shiftId: roster.shiftId || person.shiftId || null,
        timezone: roster.timezone || person.timezone || null,
        closed: [],
        commented: [],
        assigned: [],
        components: [],
      });
    }
    const row = byKey.get(key);
    if (person.displayName && !row.displayName) row.displayName = person.displayName;
    if (rosterFields(people, person)) Object.assign(row, rosterFields(people, person));
    return row;
  }

  for (const person of people || []) ensure(person);

  for (const issue of issues || []) {
    if (issue.assignee) {
      const row = ensure(issue.assignee);
      if (row) row.assigned.push({ key: issue.key, summary: issue.summary, status: issue.status });
    }
    for (const comment of issue.comments || []) {
      if (comment && comment.author) {
        const row = ensure(comment.author);
        if (row) row.commented.push({ key: issue.key, summary: issue.summary, at: comment.created });
      }
    }
    for (const event of issue.taxHistory && issue.taxHistory.events ? issue.taxHistory.events : issue.events || []) {
      if (event && event.actor) {
        const row = ensure({ displayName: event.actor, timezone: event.actorZone });
        if (row && issue.key) row.commented.push({ key: issue.key, summary: issue.summary, at: event.at });
      }
    }
    for (const person of issue.collaborators || []) {
      const row = ensure(person);
      if (row) row.commented.push({ key: issue.key, summary: issue.summary, at: null });
    }
    if (isDoneStatus(issue.status)) {
      const actors = new Map();
      if (issue.assignee) actors.set(personKey(issue.assignee), issue.assignee);
      for (const comment of issue.comments || []) {
        if (comment && comment.author) actors.set(personKey(comment.author), comment.author);
      }
      for (const person of actors.values()) {
        const row = ensure(person);
        if (row) row.closed.push({ key: issue.key, summary: issue.summary });
      }
    }
    for (const component of issue.components || []) {
      const lead = component.lead || component.assignee || null;
      if (lead) {
        const row = ensure({
          displayName: lead.displayName || lead,
          accountId: lead.accountId,
        });
        if (row) row.components.push(component.name || component);
      }
    }
  }

  for (const item of extraClosed || []) {
    const row = ensure(item.person || item);
    if (row) {
      const tickets = item.closed || item.tickets || [];
      for (const ticket of tickets) row.closed.push({ key: ticket.key, summary: ticket.summary });
    }
  }

  return [...byKey.values()].filter((row) => row.displayName);
}

function rosterFields(people, person) {
  const match = (people || []).find((row) => samePerson(row, person));
  if (!match) return null;
  return {
    city: match.city,
    shiftId: match.shiftId,
    timezone: match.timezone,
    displayName: match.displayName,
    accountId: match.accountId || person.accountId,
  };
}

function similarClosed(person, summary) {
  return (person.closed || []).filter((ticket) => isSimilar(summary, ticket.summary));
}

function knowledgeFor(person, subject, { comments = [], assignee = null, components = [] } = {}) {
  const reasons = [];
  let score = 0;
  const similar = similarClosed(person, subject);
  if (similar.length) {
    score += similar.length * 3;
    reasons.push({
      kind: 'similar',
      count: similar.length,
      copy:
        similar.length === 1
          ? 'closed 1 similar ticket'
          : `closed ${similar.length} similar tickets`,
      keys: similar.map((ticket) => ticket.key),
    });
  }
  if (assignee && samePerson(person, assignee)) {
    score += 5;
    reasons.push({ kind: 'assignee', copy: 'is the assignee' });
  }
  const commentsHere = (comments || []).filter((comment) => comment.author && samePerson(person, comment.author));
  if (commentsHere.length) {
    score += Math.min(6, commentsHere.length * 3);
    reasons.push({
      kind: 'commented',
      count: commentsHere.length,
      copy: commentsHere.length === 1 ? 'commented on this ticket' : `commented ${commentsHere.length} times on this ticket`,
    });
  }
  const owned = (components || [])
    .filter((component) => {
      const lead = component.lead || component.assignee;
      return lead && samePerson(person, { displayName: lead.displayName || lead, accountId: lead.accountId });
    })
    .map((component) => component.name || component);
  if (owned.length) {
    score += 4;
    reasons.push({ kind: 'component', copy: `owns ${owned[0]}` });
  }
  const worked = (person.commented || []).some((row) => row.summary && isSimilar(subject, row.summary) && row.key);
  if (!commentsHere.length && worked && !similar.length) {
    score += 1;
    reasons.push({ kind: 'related', copy: 'worked similar tickets' });
  }
  const top = reasons.sort((a, b) => {
    const rank = { similar: 0, assignee: 1, component: 2, commented: 3, related: 4 };
    return (rank[a.kind] || 9) - (rank[b.kind] || 9);
  })[0];
  return { score, reasons, reason: top ? top.copy : null, similarCount: similar.length };
}

module.exports = {
  tokens,
  isSimilar,
  personKey,
  samePerson,
  isDoneStatus,
  buildKnowledgeIndex,
  similarClosed,
  knowledgeFor,
};
