'use strict';

const { isInShift, shiftWindowAround, zonedParts, HOUR_MS, DEFAULT_SHIFTS } = require('../brief/shifts');
const { findShift, suggestUnblocker, DEFAULT_PEOPLE, isWeekend } = require('./compute');

const WEEKEND = new Set(['Sat', 'Sun']);

function firstName(displayName) {
  const text = String(displayName || '').trim();
  return text.split(/\s+/)[0] || text;
}

function formatSpan(ms) {
  const minutes = Math.max(0, Math.round(Number(ms) / 60000));
  if (minutes < 120) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest} min`;
}

function lastHandoffAt(events) {
  let at = null;
  for (const event of events || []) {
    if (event && event.waitingOn) at = event.at;
  }
  return at ? new Date(at) : null;
}

function uniqueWindows(shift, cursor) {
  const w = shiftWindowAround(shift, cursor);
  const seen = new Map();
  for (const win of [
    w.lastStart && { start: w.lastStart, end: w.lastEnd },
    w.currentStart && { start: w.currentStart, end: w.currentEnd },
    w.nextStart && { start: w.nextStart, end: w.nextEnd },
  ].filter(Boolean)) {
    seen.set(win.start.getTime(), win);
  }
  return [...seen.values()].sort((a, b) => a.start - b.start);
}

/**
 * First weekday shift window that still had time after `afterDate`.
 */
function opportunityWindow(shift, afterDate) {
  if (!shift || !afterDate) return null;
  const origin = afterDate instanceof Date ? afterDate : new Date(afterDate);
  if (Number.isNaN(origin.getTime())) return null;
  let cursor = origin;
  for (let i = 0; i < 14; i += 1) {
    const list = uniqueWindows(shift, cursor);
    for (const win of list) {
      if (win.end <= origin) continue;
      const startParts = zonedParts(win.start, shift.timezone);
      if (WEEKEND.has(startParts.weekday)) continue;
      return win;
    }
    const last = list[list.length - 1];
    const advance = last ? last.end : new Date(cursor.getTime() + 12 * HOUR_MS);
    cursor = new Date(Math.max(advance.getTime(), cursor.getTime()) + 60 * 1000);
  }
  return null;
}

function neededShift(ticket, shifts, people = DEFAULT_PEOPLE) {
  if (!ticket || !ticket.waitingOn) return null;
  const person = suggestUnblocker(ticket, { shifts, people, now: new Date(0) });
  return (
    findShift(shifts, ticket.waitingOn) ||
    (person && findShift(shifts, person.shiftId || person.timezone || person.city)) ||
    null
  );
}

function wasPickedUp(events, handoffAt, windowEnd, needed, shifts) {
  if (!needed) return false;
  const start = new Date(handoffAt).getTime();
  const end = windowEnd.getTime();
  for (const event of events || []) {
    const at = new Date(event.at);
    if (Number.isNaN(at.getTime())) continue;
    const t = at.getTime();
    if (t <= start || t > end) continue;
    if (Object.prototype.hasOwnProperty.call(event, 'waitingOn') && !event.waitingOn) return true;
    if (event.waitingOn && findShift(shifts, event.waitingOn) && findShift(shifts, event.waitingOn).id !== needed.id) {
      return true;
    }
    const actorShift = findShift(shifts, event.actorZone);
    if (actorShift && actorShift.id === needed.id) return true;
  }
  return false;
}

/**
 * Historical near-miss: the needed city had a window after the handoff
 * that closed without a pickup.
 */
function findNearMiss(ticket, { shifts = DEFAULT_SHIFTS, now = new Date(), people = DEFAULT_PEOPLE } = {}) {
  if (!ticket) return null;
  const person = suggestUnblocker(ticket, { shifts, now, people });
  const shift = neededShift(ticket, shifts, people);
  if (!person || !shift) return null;
  const handoffAt = ticket.handoffAt ? new Date(ticket.handoffAt) : lastHandoffAt(ticket.events);
  if (!handoffAt || Number.isNaN(handoffAt.getTime())) return null;
  const window = opportunityWindow(shift, handoffAt);
  if (!window) return null;
  const instant = now instanceof Date ? now : new Date(now);
  if (instant < window.start) return null;
  if (wasPickedUp(ticket.events, handoffAt, window.end, shift, shifts)) return null;
  const name = firstName(person.displayName);
  let kind;
  let minutes;
  let copy;
  if (handoffAt < window.start) {
    kind = 'came-online-after';
    minutes = Math.round((window.start.getTime() - handoffAt.getTime()) / 60000);
    copy = `${name} was online ${formatSpan(window.start.getTime() - handoffAt.getTime())} after the handoff`;
  } else {
    kind = 'still-awake';
    minutes = Math.round((window.end.getTime() - handoffAt.getTime()) / 60000);
    copy = `${name} was still awake for ${formatSpan(window.end.getTime() - handoffAt.getTime())} after the handoff`;
  }
  return {
    key: ticket.key,
    summary: ticket.summary || '',
    personName: person.displayName,
    firstName: name,
    minutes,
    kind,
    copy,
    handoffAt: handoffAt.toISOString(),
    windowStart: window.start.toISOString(),
    windowEnd: window.end.toISOString(),
  };
}

/**
 * Live overlap / closing window for a ticket still waiting on the other city.
 * `now` is injectable so the result is deterministic in tests.
 */
function clockIn(date, tz) {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz }).format(date);
}

function zoneShort(tz) {
  if (tz === 'America/Los_Angeles') return 'PT';
  if (tz === 'Africa/Lagos') return 'WAT';
  return String(tz || '').split('/').pop().replace(/_/g, ' ');
}

function computeOverlap(ticket, { shifts = DEFAULT_SHIFTS, now = new Date(), people = DEFAULT_PEOPLE } = {}) {
  if (!ticket || !ticket.waitingOn) return null;
  const person = suggestUnblocker(ticket, { shifts, now, people });
  const shift = neededShift(ticket, shifts, people);
  if (!person || !shift) return null;
  const instant = now instanceof Date ? now : new Date(now);
  const name = firstName(person.displayName);
  const key = ticket.key;
  const handoffAt = ticket.handoffAt ? new Date(ticket.handoffAt) : lastHandoffAt(ticket.events);

  if (isInShift(shift, instant) && !isWeekend(instant, shift.timezone)) {
    const w = shiftWindowAround(shift, instant);
    const start = w.currentStart;
    const end = w.currentEnd;
    if (!end) return null;
    const ms = end.getTime() - instant.getTime();
    return {
      state: 'open',
      personName: person.displayName,
      firstName: name,
      key,
      windowStart: start ? start.toISOString() : null,
      windowEnd: end.toISOString(),
      timezone: shift.timezone,
      minutesLeft: Math.round(ms / 60000),
      copy: `${formatSpan(ms)} left to move ${key} while ${name} is still awake`,
    };
  }

  const w = shiftWindowAround(shift, instant);
  const lastEnd = w.lastEnd;
  if (lastEnd && lastEnd <= instant && (!handoffAt || lastEnd > handoffAt)) {
    const startParts = zonedParts(w.lastStart || lastEnd, shift.timezone);
    if (!WEEKEND.has(startParts.weekday) || (w.lastStart && lastEnd > handoffAt)) {
      const ms = instant.getTime() - lastEnd.getTime();
      let back = w.nextStart;
      if (back && isWeekend(back, shift.timezone)) {
        const later = opportunityWindow(shift, back);
        if (later) back = later.start;
      }
      // Fixed clock times, not a "missed by" figure that grows all day.
      const zone = zoneShort(shift.timezone);
      const copy = back
        ? `Missed ${name}: off shift since ${clockIn(lastEnd, shift.timezone)} ${zone}, back ${clockIn(back, shift.timezone)} ${zone}`
        : `Missed ${name}: off shift since ${clockIn(lastEnd, shift.timezone)} ${zone}`;
      return {
        state: 'missed',
        personName: person.displayName,
        firstName: name,
        key,
        windowStart: w.lastStart ? w.lastStart.toISOString() : null,
        windowEnd: lastEnd.toISOString(),
        nextStart: back ? back.toISOString() : null,
        minutesAgo: Math.round(ms / 60000),
        copy,
      };
    }
  }

  let nextStart = w.nextStart;
  let nextEnd = w.nextEnd;
  if (nextStart && isWeekend(nextStart, shift.timezone)) {
    const later = opportunityWindow(shift, nextStart);
    if (later) {
      nextStart = later.start;
      nextEnd = later.end;
    }
  }
  if (nextStart && nextStart > instant) {
    const ms = nextStart.getTime() - instant.getTime();
    return {
      state: 'upcoming',
      personName: person.displayName,
      firstName: name,
      key,
      windowStart: nextStart.toISOString(),
      windowEnd: nextEnd ? nextEnd.toISOString() : null,
      minutesUntilStart: Math.round(ms / 60000),
      copy: `${name} starts in ${formatSpan(ms)}`,
    };
  }
  return null;
}

function liveOverlap(overlap, now = new Date()) {
  if (!overlap) return null;
  const instant = now instanceof Date ? now : new Date(now);
  const start = overlap.windowStart ? new Date(overlap.windowStart) : null;
  const end = overlap.windowEnd ? new Date(overlap.windowEnd) : null;
  const name = overlap.firstName || firstName(overlap.personName);
  const key = overlap.key;
  if (start && !Number.isNaN(start.getTime()) && instant < start) {
    const ms = start.getTime() - instant.getTime();
    return {
      ...overlap,
      state: 'upcoming',
      firstName: name,
      minutesUntilStart: Math.round(ms / 60000),
      copy: `${name} starts in ${formatSpan(ms)}`,
    };
  }
  if (end && !Number.isNaN(end.getTime()) && instant < end) {
    const ms = end.getTime() - instant.getTime();
    return {
      ...overlap,
      state: 'open',
      firstName: name,
      minutesLeft: Math.round(ms / 60000),
      copy: `${formatSpan(ms)} left to move ${key} while ${name} is still awake`,
    };
  }
  if (end && !Number.isNaN(end.getTime()) && instant >= end) {
    const ms = instant.getTime() - end.getTime();
    return {
      ...overlap,
      state: 'missed',
      firstName: name,
      minutesAgo: Math.round(ms / 60000),
      copy: `Missed ${name}: off shift since ${overlap.timezone ? `${clockIn(end, overlap.timezone)} ${zoneShort(overlap.timezone)}` : `${clockIn(end, 'UTC')} UTC`}`,
    };
  }
  return overlap;
}

module.exports = {
  firstName,
  formatSpan,
  lastHandoffAt,
  opportunityWindow,
  findNearMiss,
  computeOverlap,
  liveOverlap,
};
