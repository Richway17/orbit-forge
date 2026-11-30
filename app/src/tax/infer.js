'use strict';

const { zonedParts, HOUR_MS } = require('../brief/shifts');
const { adfToText } = require('../brief/decisions');

/**
 * Real-project handoff inference. Demo tickets carry Orbit stamps with an
 * explicit `waitingOn`; real tickets do not. Here Orbit reads who acted
 * (comment and changelog authors, with their Jira time zones) and who owns
 * the ticket, and marks the moments a ticket started waiting on the other
 * city. The tax engine then counts only that city's off-shift weekday hours.
 */

const ASK_RE = /\?|\bblocked\b|\bwaiting\b|\bneed(s|ed)?\b|\bplease\b|\bcan you\b|\breview\b/i;
const WAIT_STATUS_RE = /review|blocked|waiting|hold|qa|test/i;
const MAX_OFFSET_GAP_MS = 2 * HOUR_MS;

function offsetAt(timeZone, date) {
  try {
    const p = zonedParts(date, timeZone);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - date.getTime();
  } catch {
    return null;
  }
}

/** Map a person's IANA zone to a configured shift: exact zone, else nearest UTC offset within 2h. */
function shiftForZone(shifts, timeZone, at = new Date()) {
  if (!timeZone || !Array.isArray(shifts)) return null;
  const exact = shifts.find((shift) => shift.timezone === timeZone);
  if (exact) return exact;
  const date = at instanceof Date ? at : new Date(at);
  const own = offsetAt(timeZone, date);
  if (own == null) return null;
  let best = null;
  let bestGap = Infinity;
  for (const shift of shifts) {
    const theirs = offsetAt(shift.timezone, date);
    if (theirs == null) continue;
    const gap = Math.abs(theirs - own);
    if (gap < bestGap) {
      best = shift;
      bestGap = gap;
    }
  }
  return bestGap <= MAX_OFFSET_GAP_MS ? best : null;
}

function snippet(text, max = 96) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

function rawEvents(issue, comments) {
  const events = [];
  if (issue.created) events.push({ at: issue.created, type: 'created', to: 'To Do', label: 'Created' });
  for (const event of issue.changelogEvents || []) events.push({ ...event });
  for (const comment of comments || []) {
    if (!comment || !comment.created) continue;
    const text = typeof comment.body === 'string' ? comment.body : adfToText(comment.body);
    events.push({
      at: comment.created,
      type: 'comment',
      actor: comment.author && comment.author.displayName,
      actorAccountId: comment.author && comment.author.accountId,
      actorTz: comment.author && comment.author.timeZone,
      text,
      label: snippet(text),
    });
  }
  return events
    .filter((event) => !Number.isNaN(new Date(event.at).getTime()))
    .sort((a, b) => new Date(a.at) - new Date(b.at));
}

/**
 * Events for one real ticket with `actorZone` and `waitingOn` filled in when
 * the people involved sit in different configured cities.
 */
function inferHandoffEvents(issue, comments, shifts) {
  const events = rawEvents(issue, comments);
  if (!events.length) return events;
  const assignee = issue.assignee || null;
  const assigneeShift = assignee ? shiftForZone(shifts, assignee.timeZone, new Date(events[events.length - 1].at)) : null;

  return events.map((event, index) => {
    const at = new Date(event.at);
    const actorShift = shiftForZone(shifts, event.actorTz, at);
    if (!actorShift) return event;
    const out = { ...event, actorZone: actorShift.timezone, actorCity: actorShift.name };
    const isOwner = Boolean(assignee && event.actorAccountId && assignee.accountId === event.actorAccountId);
    let counterpart = null;
    if (!isOwner && assigneeShift && assigneeShift.id !== actorShift.id) {
      counterpart = assigneeShift;
    } else {
      const asks = (event.type === 'comment' && ASK_RE.test(event.text || '')) ||
        (event.type === 'status' && WAIT_STATUS_RE.test(event.to || ''));
      if (asks) {
        const others = events
          .slice(0, index)
          .concat(events.slice(index + 1))
          .map((other) => shiftForZone(shifts, other.actorTz, new Date(other.at)))
          .filter((shift) => shift && shift.id !== actorShift.id);
        counterpart = others[others.length - 1] || null;
      }
    }
    out.waitingOn = counterpart ? counterpart.name : null;
    delete out.text;
    return out;
  });
}

function hasZoneSignal(issue, comments) {
  if (issue.assignee && issue.assignee.timeZone) return true;
  if ((comments || []).some((c) => c && c.author && c.author.timeZone)) return true;
  return (issue.changelogEvents || []).some((e) => e.actorTz);
}

module.exports = { shiftForZone, inferHandoffEvents, hasZoneSignal, snippet, rawEvents };
