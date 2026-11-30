'use strict';

const { isInShift, shiftWindowAround, formatClock, zonedParts, HOUR_MS } = require('../brief/shifts');

/**
 * "Don't wake them." Before Orbit or a teammate pings someone, check whether
 * that person's city is off-shift. Asleep means hold: no mention, no "urgent",
 * and the note is framed for their morning instead of their phone at 03:00.
 */

function isWeekendIn(timeZone, now) {
  return ['Sat', 'Sun'].includes(zonedParts(now, timeZone).weekday);
}

function cityState(shift, now) {
  const awake = isInShift(shift, now) && !isWeekendIn(shift.timezone, now);
  const w = shiftWindowAround(shift, now);
  const wakes = awake ? null : w.nextStart;
  return {
    id: shift.id,
    name: shift.name,
    timezone: shift.timezone,
    awake,
    local: formatClock(now, shift.timezone),
    wakesAt: wakes ? wakes.toISOString() : null,
    wakesLocal: wakes ? formatClock(wakes, shift.timezone) : null,
    inHours: wakes ? Math.max(0, Math.round(((wakes - now) / HOUR_MS) * 10) / 10) : 0,
  };
}

function firstName(name) {
  return String(name || '').split(/\s+/)[0] || 'They';
}

function recipientsFrom(brief) {
  const people = new Map();
  for (const item of (brief && brief.routing && brief.routing.items) || []) {
    const s = item.suggestion;
    if (s && s.displayName && s.city && !people.has(s.displayName)) people.set(s.displayName, { displayName: s.displayName, city: s.city });
  }
  const outgoing = brief && brief.outgoingShift && brief.outgoingShift.name;
  for (const person of (brief && brief.pingWhenAwake) || []) {
    const name = person.displayName || person.accountId;
    if (name && outgoing && !people.has(name)) people.set(name, { displayName: name, city: outgoing });
  }
  return [...people.values()];
}

function wakeGuard({ brief, shifts = [], now = new Date() } = {}) {
  const cities = shifts.map((shift) => cityState(shift, now));
  const byName = new Map(cities.map((c) => [c.name, c]));
  const people = recipientsFrom(brief).map((person) => {
    const city = byName.get(person.city);
    if (!city) return { ...person, verdict: 'unknown', copy: `${firstName(person.displayName)}: city unknown — ping with care.` };
    if (city.awake) return { ...person, verdict: 'ok', local: city.local, copy: `${firstName(person.displayName)} is on shift (${city.local} ${city.name}). Ping now.` };
    return {
      ...person,
      verdict: 'hold',
      local: city.local,
      wakesLocal: city.wakesLocal,
      inHours: city.inHours,
      copy: `${firstName(person.displayName)} is off shift (${city.local} ${city.name}). Hold until ${city.wakesLocal}.`,
    };
  });
  const holds = people.filter((p) => p.verdict === 'hold');
  const incoming = brief && brief.incomingShift && byName.get(brief.incomingShift.name);
  const footer = incoming && !incoming.awake
    ? `For your ${incoming.wakesLocal} start in ${incoming.name} — no reply needed tonight.`
    : null;
  return {
    cities,
    people,
    holds: holds.length,
    footer,
    headline: holds.length
      ? `${holds.length === 1 ? `${firstName(holds[0].displayName)} is` : `${holds.length} people are`} off shift. Orbit holds pings until they start.`
      : 'Everyone you would ping is on shift.',
  };
}

module.exports = { wakeGuard, cityState };
