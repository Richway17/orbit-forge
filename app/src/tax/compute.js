'use strict';

const { isInShift, zonedParts, HOUR_MS, DEFAULT_SHIFTS } = require('../brief/shifts');
const { inferHandoffEvents, hasZoneSignal } = require('./infer');

const WEEKEND = new Set(['Sat', 'Sun']);
const DONE_RE = /^(done|closed|resolved|complete|cancelled|canceled)$/i;

function statusName(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value.name || value.key || '';
}

function isDoneStatus(value) {
  return DONE_RE.test(statusName(value).trim());
}

function offsetMs(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - date.getTime();
}

function atLocal(timeZone, year, month, day, hour, minute) {
  const make = (offset) => new Date(Date.UTC(year, month - 1, day, hour, minute, 0) - offset);
  const first = make(offsetMs(new Date(Date.UTC(year, month - 1, day, hour, minute, 0)), timeZone));
  return make(offsetMs(first, timeZone));
}

function findShift(shifts, hint) {
  if (!hint) return null;
  const list = shifts || DEFAULT_SHIFTS;
  const needle = String(hint).toLowerCase();
  return (
    list.find((shift) => shift.timezone === hint || shift.id === hint || shift.name === hint) ||
    list.find((shift) => shift.timezone.toLowerCase() === needle || shift.id === needle || shift.name.toLowerCase() === needle) ||
    null
  );
}

function otherShift(shifts, hint) {
  const list = shifts || DEFAULT_SHIFTS;
  const found = findShift(list, hint);
  if (!found) return list[1] || list[0] || null;
  return list.find((shift) => shift.id !== found.id) || null;
}

function isWeekend(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  return WEEKEND.has(parts.weekday);
}

function parseHmParts(hm) {
  const [h, m] = String(hm || '09:00').split(':').map(Number);
  return { h: h || 0, m: m || 0 };
}

function collectBoundaries(start, end, shifts) {
  const times = new Set([start.getTime(), end.getTime()]);
  const cursorStop = end.getTime() + 36 * HOUR_MS;
  for (const shift of shifts || []) {
    let cursor = start.getTime() - 36 * HOUR_MS;
    while (cursor <= cursorStop) {
      const parts = zonedParts(new Date(cursor), shift.timezone);
      const marks = [shift.start, shift.end, '00:00'];
      for (const hm of marks) {
        const { h, m } = parseHmParts(hm);
        const instant = atLocal(shift.timezone, parts.year, parts.month, parts.day, h, m);
        const t = instant.getTime();
        if (t > start.getTime() && t < end.getTime()) times.add(t);
      }
      cursor += 12 * HOUR_MS;
    }
  }
  return [...times].sort((a, b) => a - b).map((t) => new Date(t));
}

function hoursBetween(a, b) {
  return (b.getTime() - a.getTime()) / HOUR_MS;
}

function roundHours(value) {
  return Math.round(value * 10) / 10;
}

function eventTime(event) {
  const at = event && (event.at || event.created);
  const date = at instanceof Date ? at : new Date(at);
  return Number.isNaN(date.getTime()) ? null : date;
}

function sortEvents(events) {
  return (events || [])
    .map((event) => ({ ...event, at: eventTime(event) }))
    .filter((event) => event.at)
    .sort((a, b) => a.at - b.at);
}

/**
 * Hours a ticket spent waiting for a city while that city was off-shift
 * on a weekday. Weekend hours are not counted as tax.
 */
function computeTicketTax({ events = [], shifts = DEFAULT_SHIFTS, now = new Date(), status: statusNow } = {}) {
  const sorted = sortEvents(events);
  const end = now instanceof Date ? now : new Date(now);
  let status = 'To Do';
  let waitingOn = null;
  let lastActorZone = null;
  const slices = [];

  const applyEvent = (event) => {
    if (event.to) status = event.to;
    if (event.type === 'status' && event.to) status = event.to;
    if (event.actorZone || event.actorTz) lastActorZone = event.actorZone || event.actorTz;
    if (Object.prototype.hasOwnProperty.call(event, 'waitingOn')) {
      waitingOn = event.waitingOn ? findShift(shifts, event.waitingOn) : null;
    }
  };

  const isCrossZoneWait = () => {
    if (!waitingOn || !lastActorZone) return false;
    const actorShift = findShift(shifts, lastActorZone);
    return !(actorShift && actorShift.id === waitingOn.id);
  };

  if (!sorted.length) {
    return { hours: 0, slices: [], events: [], waitingOn: null, status: statusNow || status };
  }

  if (sorted[0].to || sorted[0].type === 'created') {
    applyEvent(sorted[0]);
  }

  for (let i = 0; i < sorted.length; i += 1) {
    const event = sorted[i];
    applyEvent(event);
    const next = i + 1 < sorted.length ? sorted[i + 1].at : end;
    if (next <= event.at) continue;
    if (isDoneStatus(status) || !isCrossZoneWait()) continue;
    const bounds = collectBoundaries(event.at, next, shifts);
    for (let j = 0; j < bounds.length - 1; j += 1) {
      const from = bounds[j];
      const to = bounds[j + 1];
      if (to <= from) continue;
      const mid = new Date((from.getTime() + to.getTime()) / 2);
      if (isWeekend(mid, waitingOn.timezone)) continue;
      if (isInShift(waitingOn, mid)) continue;
      slices.push({
        start: from.toISOString(),
        end: to.toISOString(),
        hours: hoursBetween(from, to),
        waitingOn: waitingOn.name,
        waitingOnId: waitingOn.id,
      });
    }
  }

  const hours = roundHours(slices.reduce((sum, slice) => sum + slice.hours, 0));
  const lastWaiting = slices.length ? slices[slices.length - 1].waitingOn : waitingOn && waitingOn.name;
  return {
    hours,
    slices,
    events: sorted.map((event) => ({
      at: event.at.toISOString(),
      type: event.type || 'event',
      actor: event.actor || null,
      actorZone: event.actorZone || event.actorTz || null,
      label: event.label || event.type || '',
      to: event.to || null,
      waitingOn: event.waitingOn || null,
    })),
    waitingOn: lastWaiting || null,
    status: statusNow || status,
  };
}

function ymd(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

function dayLabel(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  return `${parts.weekday} ${Number(parts.day)}`;
}

function utcHours(date) {
  return date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
}

function splitUtcDay(startIso, endIso) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const segments = [];
  let cursor = start;
  while (cursor < end) {
    const dayStart = Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate());
    const nextDay = new Date(dayStart + 24 * HOUR_MS);
    const to = end < nextDay ? end : nextDay;
    const dateKey = cursor.toISOString().slice(0, 10);
    const startH = cursor.getTime() === dayStart ? 0 : utcHours(cursor);
    const endH = to.getTime() === nextDay.getTime() ? 24 : utcHours(to);
    if (endH > startH) segments.push({ date: dateKey, startUtc: startH, endUtc: endH });
    cursor = nextDay;
  }
  return segments;
}

function displayDays({ slices, events, now, days = 4, labelZone = 'UTC' }) {
  const end = now instanceof Date ? now : new Date(now);
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()) - (days - 1) * 24 * HOUR_MS);
  const byDate = new Map();
  for (let i = 0; i < days; i += 1) {
    const date = new Date(start.getTime() + i * 24 * HOUR_MS);
    const key = date.toISOString().slice(0, 10);
    byDate.set(key, {
      date: key,
      label: dayLabel(date, labelZone),
      tax: [],
      events: [],
    });
  }
  for (const slice of slices || []) {
    for (const part of splitUtcDay(slice.start, slice.end)) {
      const row = byDate.get(part.date);
      if (row) row.tax.push({ startUtc: part.startUtc, endUtc: part.endUtc, waitingOn: slice.waitingOn });
    }
  }
  for (const event of events || []) {
    const at = new Date(event.at);
    const key = at.toISOString().slice(0, 10);
    const row = byDate.get(key);
    if (row) {
      row.events.push({
        at: event.at,
        utcHours: utcHours(at),
        type: event.type,
        label: event.actor || event.label || event.type,
      });
    }
  }
  const list = [...byDate.values()];
  list.forEach((day, index) => {
    day.recency = list.length > 1 ? index / (list.length - 1) : 1;
  });
  return list;
}

function formatHours(hours) {
  const rounded = Math.round(Number(hours) || 0);
  return rounded === 1 ? '1 hour' : `${rounded} hours`;
}


const DEFAULT_PEOPLE = [
  { displayName: 'Tolu Adebayo', city: 'Lagos', shiftId: 'lagos', timezone: 'Africa/Lagos' },
  { displayName: 'Alex Chen', city: 'San Francisco', shiftId: 'us-west', timezone: 'America/Los_Angeles' },
];

/**
 * Waiting-side person for a tax ticket. AlignPeopleOnBrief later replaces
 * unblockedBy with the same routeSubject suggestion the page routing card uses.
 */
function suggestUnblocker(ticket, { shifts = DEFAULT_SHIFTS, now = new Date(), people = DEFAULT_PEOPLE } = {}) {
  if (!ticket || !ticket.waitingOn) return null;
  const waiting = findShift(shifts, ticket.waitingOn);
  const person =
    (people || []).find((p) => waiting && (p.shiftId === waiting.id || p.city === waiting.name || p.timezone === waiting.timezone)) ||
    (people || []).find((p) => p.city === ticket.waitingOn);
  if (!person) return null;
  const shift = findShift(shifts, person.shiftId || person.timezone || person.city) || waiting;
  const awake = Boolean(shift && isInShift(shift, now) && !isWeekend(now, shift.timezone));
  return {
    displayName: person.displayName,
    city: (shift && shift.name) || person.city,
    awake,
    status: awake ? 'awake now' : 'asleep',
  };
}

function computeProjectTax({
  issues = [],
  commentsByIssue = {},
  histories = {},
  shifts = DEFAULT_SHIFTS,
  now = new Date(),
} = {}) {
  const tickets = [];
  let simulated = false;
  for (const issue of issues) {
    const key = issue.key;
    if (!key) continue;
    const history = histories[key] || issue.taxHistory || null;
    const events = eventsForIssue(issue, commentsByIssue[key] || issue.comments || [], history, shifts);
    if (!events.length) continue;
    const result = computeTicketTax({
      events,
      shifts,
      now,
      status: issue.status,
    });
    if (history && history.source === 'demo') simulated = true;
    if (result.hours <= 0) continue;
    const days = displayDays({ slices: result.slices, events: result.events, now, days: 4, labelZone: 'UTC' });
    const lastHandoff = [...result.events].reverse().find((event) => event.waitingOn);
    const row = {
      key,
      summary: issue.summary || '',
      hours: result.hours,
      waitingOn: result.waitingOn,
      source: (history && history.source) || 'changelog',
      days,
      handoffAt: lastHandoff ? lastHandoff.at : null,
      slices: result.slices,
      events: result.events,
    };
    row.unblockedBy = suggestUnblocker(row, { shifts, now });
    tickets.push(row);
  }
  tickets.sort((a, b) => b.hours - a.hours);
  const totalHours = roundHours(tickets.reduce((sum, ticket) => sum + ticket.hours, 0));
  const counted = tickets.filter((ticket) => ticket.hours > 0);
  const headline = counted.length
    ? `This handoff lost ${formatHours(totalHours)} to the time-zone gap.`
    : 'No time-zone tax on this handoff.';
  return {
    totalHours,
    ticketCount: counted.length,
    simulated,
    disclaimer: simulated
      ? 'Demo history is reconstructed. Jira cannot backdate changelog entries, so these timelines come from Orbit demo stamps on each ticket.'
      : null,
    headline,
    tickets,
  };
}

function eventsForIssue(issue, comments, history, shifts) {
  if (history && Array.isArray(history.events) && history.events.length) {
    return history.events;
  }
  if (shifts && hasZoneSignal(issue, comments)) {
    return inferHandoffEvents(issue, comments, shifts);
  }
  const events = [];
  if (issue.created) {
    events.push({ at: issue.created, type: 'created', to: 'To Do' });
  }
  for (const event of issue.changelogEvents || []) events.push(event);
  for (const comment of comments || []) {
    if (!comment || !comment.created) continue;
    events.push({
      at: comment.created,
      type: 'comment',
      actor: comment.author && comment.author.displayName,
      actorZone: comment.author && comment.author.timeZone,
    });
  }
  return events;
}

module.exports = {
  HOUR_MS,
  atLocal,
  findShift,
  otherShift,
  isDoneStatus,
  isWeekend,
  computeTicketTax,
  computeProjectTax,
  displayDays,
  eventsForIssue,
  formatHours,
  roundHours,
  ymd,
  suggestUnblocker,
  DEFAULT_PEOPLE,
};
